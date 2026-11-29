"use client";

import { collection, doc, increment, serverTimestamp, writeBatch } from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Approval, ApprovalKind, ParkingSession } from "@/types/models";
import { commitWrite } from "./commit";

type Actor = { uid: string; displayName: string };

function db() {
  return getClientFirebase().db;
}

/** Staff ask the admin to release on credit, or to void a mistaken entry. */
export async function requestApproval(
  orgId: string,
  actor: Actor,
  session: ParkingSession,
  kind: ApprovalKind,
  amount: number,
  reason: string,
) {
  const batch = writeBatch(db());
  const approvalRef = doc(collection(db(), "organizations", orgId, "approvals"));
  const sessionRef = doc(db(), "organizations", orgId, "sessions", session.id);
  batch.set(approvalRef, {
    kind,
    status: "pending",
    sessionId: session.id,
    ticketNo: session.ticketNo,
    plateKey: session.plateKey,
    plate: session.plate,
    customerId: session.customerId,
    customerName: session.customerName,
    amount,
    reason,
    requestedBy: actor.uid,
    requestedByName: actor.displayName,
    requestedAt: serverTimestamp(),
    decidedBy: null,
    decidedByName: null,
    decidedAt: null,
  });
  batch.update(sessionRef, { status: "pending_approval", pendingApprovalId: approvalRef.id });
  batch.set(doc(collection(db(), "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: `approval.requested.${kind}`,
    targetPath: approvalRef.path,
    details: { ticketNo: session.ticketNo, plate: session.plateKey, amount, reason },
    at: serverTimestamp(),
  });
  await commitWrite(batch);
}

/**
 * Admin decision. Approving credit releases the bike and adds the unpaid fee
 * (recalculated now) to the rider's debt. Approving a void cancels the entry.
 * Rejecting puts the bike back to "inside" so staff collect payment.
 */
export async function decideApproval(
  orgId: string,
  actor: Actor,
  approval: Approval,
  session: ParkingSession,
  decision: { approve: boolean; fee: number },
) {
  const batch = writeBatch(db());
  const now = serverTimestamp();
  const approvalRef = doc(db(), "organizations", orgId, "approvals", approval.id);
  const sessionRef = doc(db(), "organizations", orgId, "sessions", session.id);
  const bikeRef = doc(db(), "organizations", orgId, "motorcycles", session.plateKey);
  const credit = Math.max(0, decision.fee - session.amountPaid);

  batch.update(approvalRef, {
    status: decision.approve ? "approved" : "rejected",
    decidedBy: actor.uid,
    decidedByName: actor.displayName,
    decidedAt: now,
    ...(decision.approve && approval.kind === "credit" ? { amount: credit } : {}),
  });

  if (!decision.approve) {
    batch.update(sessionRef, { status: "parked", pendingApprovalId: null });
  } else if (approval.kind === "credit") {
    batch.update(sessionRef, {
      status: "released",
      pendingApprovalId: null,
      checkOutAt: now,
      checkOutBy: actor.uid,
      checkOutByName: actor.displayName,
      fee: decision.fee,
      creditAmount: credit,
      belongingsReturned: true,
    });
    batch.update(doc(db(), "organizations", orgId, "customers", session.customerId), {
      balance: increment(credit),
      updatedAt: now,
      updatedBy: actor.uid,
    });
    batch.update(bikeRef, { parkedSessionId: null, updatedAt: now, updatedBy: actor.uid });
  } else {
    batch.update(sessionRef, {
      status: "void",
      pendingApprovalId: null,
      checkOutAt: now,
      checkOutBy: actor.uid,
      checkOutByName: actor.displayName,
      fee: 0,
    });
    batch.update(bikeRef, { parkedSessionId: null, updatedAt: now, updatedBy: actor.uid });
  }

  batch.set(doc(collection(db(), "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: `approval.${decision.approve ? "approved" : "rejected"}.${approval.kind}`,
    targetPath: approvalRef.path,
    details: { ticketNo: session.ticketNo, plate: session.plateKey, credit, fee: decision.fee },
    at: now,
  });
  await commitWrite(batch);
}
