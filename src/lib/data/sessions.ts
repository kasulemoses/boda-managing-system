"use client";

import { FirebaseError } from "firebase/app";
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Transaction,
  type WriteBatch,
} from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Motorcycle, ParkingSession, PaymentMethod, Rate, RateSnapshot } from "@/types/models";
import { commitWrite, isOnline } from "./commit";
import { uploadPhoto } from "./photos";
import { conditionPhotoPath, extensionFor, MAX_CONDITION_PHOTOS } from "@/lib/photos";

type Actor = { uid: string; displayName: string };
/** The two write calls a Transaction and a WriteBatch have in common. */
type Writer = {
  set(ref: DocumentReference, data: DocumentData): unknown;
  update(ref: DocumentReference, data: DocumentData): unknown;
};

function writerOf(w: Transaction | WriteBatch): Writer {
  return {
    set: (ref, data) => (w as WriteBatch).set(ref, data),
    update: (ref, data) => (w as WriteBatch).update(ref, data),
  };
}

export type PaymentInput = {
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  /** The receiver's open shift. */
  shiftId: string;
};

export class AlreadyParkedError extends Error {
  constructor(public sessionId: string) {
    super("This bike is already inside the yard.");
  }
}

function db() {
  return getClientFirebase().db;
}

export function formatTicket(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, "0")}`;
}

/** Ticket for a check-in made with no internet, e.g. "K-X7Q2". */
export function offlineTicket(prefix: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 3; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-X${code}`;
}

export function rateSnapshot(rate: Rate): RateSnapshot {
  return {
    category: rate.category,
    nightAmount: rate.nightAmount,
    dayAmount: rate.dayAmount,
    nightStart: rate.nightStart,
    nightEnd: rate.nightEnd,
    graceMinutes: rate.graceMinutes,
  };
}

export type CheckInInput = {
  branch: { id: string; ticketPrefix: string };
  bike: Motorcycle;
  customer: { id: string; name: string; phone: string };
  rate: Rate;
  timeZone: string;
  belongings: string[];
  belongingsNote: string | null;
  prepay: PaymentInput | null;
  /** Condition photos (already compressed), uploaded before the session is saved. */
  photos?: Blob[];
};

function writeCheckIn(
  w: Writer,
  orgId: string,
  actor: Actor,
  input: CheckInInput,
  sessionRef: DocumentReference,
  ticketNo: string,
  offline: boolean,
  photoPaths: string[],
) {
  const now = serverTimestamp();
  const bikeRef = doc(db(), "organizations", orgId, "motorcycles", input.bike.plateKey);

  w.set(sessionRef, {
    ticketNo,
    offlineTicket: offline,
    branchId: input.branch.id,
    plateKey: input.bike.plateKey,
    plate: input.bike.plate,
    category: input.bike.category,
    customerId: input.customer.id,
    customerName: input.customer.name,
    customerPhone: input.customer.phone,
    rate: rateSnapshot(input.rate),
    timeZone: input.timeZone,
    belongings: input.belongings,
    belongingsNote: input.belongingsNote,
    photos: photoPaths,
    flaggedAtCheckIn: input.bike.watchlist.flagged,
    status: "parked",
    checkInAt: now,
    checkInBy: actor.uid,
    checkInByName: actor.displayName,
    checkOutAt: null,
    checkOutBy: null,
    checkOutByName: null,
    fee: null,
    amountPaid: input.prepay?.amount ?? 0,
    creditAmount: null,
    pendingApprovalId: null,
    belongingsReturned: null,
  });
  w.update(bikeRef, { parkedSessionId: sessionRef.id, updatedAt: now, updatedBy: actor.uid });

  if (input.prepay && input.prepay.amount > 0) {
    w.set(doc(collection(db(), "organizations", orgId, "payments")), {
      sessionId: sessionRef.id,
      branchId: input.branch.id,
      plateKey: input.bike.plateKey,
      customerId: input.customer.id,
      amount: input.prepay.amount,
      method: input.prepay.method,
      reference: input.prepay.reference,
      stage: "checkin",
      shiftId: input.prepay.shiftId,
      receivedBy: actor.uid,
      receivedByName: actor.displayName,
      at: now,
    });
  }

  w.set(doc(collection(db(), "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "session.checkedIn",
    targetPath: sessionRef.path,
    details: {
      ticketNo,
      plate: input.bike.plateKey,
      prepaid: input.prepay?.amount ?? 0,
      flagged: input.bike.watchlist.flagged,
    },
    at: now,
  });
}

/**
 * Bring a bike in. Online, the ticket number comes from the branch's counter
 * inside a transaction (so two phones can never issue the same number and a
 * bike can't be checked in twice). Offline, a temporary "X" ticket is issued
 * and everything syncs later.
 */
export async function checkInBike(
  orgId: string,
  actor: Actor,
  input: CheckInInput,
): Promise<{ sessionId: string; ticketNo: string; offline: boolean; photosSkipped: boolean }> {
  const sessionRef = doc(collection(db(), "organizations", orgId, "sessions"));

  // Condition photos go up first (they need internet); the session stores their paths.
  const photoPaths: string[] = [];
  if (isOnline()) {
    for (const photo of (input.photos ?? []).slice(0, MAX_CONDITION_PHOTOS)) {
      const path = await uploadPhoto(
        conditionPhotoPath(orgId, sessionRef.id, extensionFor(photo.type)),
        photo,
      );
      if (path) photoPaths.push(path);
    }
  }
  const photosSkipped = (input.photos?.length ?? 0) > photoPaths.length;

  if (isOnline()) {
    try {
      const ticketNo = await runTransaction(db(), async (tx) => {
        const counterRef = doc(db(), "organizations", orgId, "counters", input.branch.id);
        const bikeRef = doc(db(), "organizations", orgId, "motorcycles", input.bike.plateKey);
        const [counterSnap, bikeSnap] = await Promise.all([tx.get(counterRef), tx.get(bikeRef)]);
        const parked = bikeSnap.get("parkedSessionId") as string | null | undefined;
        if (parked) throw new AlreadyParkedError(parked);

        const seq = Number(counterSnap.get("value") ?? 0) + 1;
        tx.set(counterRef, { value: seq, updatedAt: serverTimestamp() });
        const ticket = formatTicket(input.branch.ticketPrefix, seq);
        writeCheckIn(writerOf(tx), orgId, actor, input, sessionRef, ticket, false, photoPaths);
        return ticket;
      });
      return { sessionId: sessionRef.id, ticketNo, offline: false, photosSkipped };
    } catch (error) {
      const offlineError =
        error instanceof FirebaseError &&
        (error.code === "unavailable" || error.code === "deadline-exceeded");
      if (!offlineError) throw error;
    }
  }

  if (input.bike.parkedSessionId) throw new AlreadyParkedError(input.bike.parkedSessionId);
  const ticketNo = offlineTicket(input.branch.ticketPrefix);
  const batch = writeBatch(db());
  writeCheckIn(writerOf(batch), orgId, actor, input, sessionRef, ticketNo, true, photoPaths);
  await commitWrite(batch);
  return { sessionId: sessionRef.id, ticketNo, offline: true, photosSkipped };
}

/** Release a bike: final fee, payment of what's left, belongings check. */
export async function releaseBike(
  orgId: string,
  actor: Actor,
  session: ParkingSession,
  release: { fee: number; payment: PaymentInput | null; belongingsReturned: boolean },
) {
  const batch = writeBatch(db());
  const now = serverTimestamp();
  const sessionRef = doc(db(), "organizations", orgId, "sessions", session.id);
  const paid = release.payment?.amount ?? 0;

  batch.update(sessionRef, {
    status: "released",
    checkOutAt: now,
    checkOutBy: actor.uid,
    checkOutByName: actor.displayName,
    fee: release.fee,
    amountPaid: session.amountPaid + paid,
    belongingsReturned: release.belongingsReturned,
  });
  batch.update(doc(db(), "organizations", orgId, "motorcycles", session.plateKey), {
    parkedSessionId: null,
    updatedAt: now,
    updatedBy: actor.uid,
  });
  if (release.payment && paid > 0) {
    batch.set(doc(collection(db(), "organizations", orgId, "payments")), {
      sessionId: session.id,
      branchId: session.branchId,
      plateKey: session.plateKey,
      customerId: session.customerId,
      amount: paid,
      method: release.payment.method,
      reference: release.payment.reference,
      stage: "checkout",
      shiftId: release.payment.shiftId,
      receivedBy: actor.uid,
      receivedByName: actor.displayName,
      at: now,
    });
  }
  batch.set(doc(collection(db(), "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "session.released",
    targetPath: sessionRef.path,
    details: { ticketNo: session.ticketNo, plate: session.plateKey, fee: release.fee, paid },
    at: now,
  });
  return commitWrite(batch);
}
