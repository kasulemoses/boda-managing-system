"use client";

import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import { commitWrite, isOnline } from "./commit";
import { uploadPhoto } from "./photos";
import { bikePhotoPath, extensionFor, riderPhotoPath } from "@/lib/photos";
import { formatPlate, plateKey } from "@/lib/plates";
import { searchTokensFor } from "@/lib/search";
import type { BikeInput, RiderInput } from "@/lib/validation/riders";

type Actor = { uid: string; displayName: string };

function db() {
  return getClientFirebase().db;
}

function audit(
  batch: WriteBatch,
  orgId: string,
  actor: Actor,
  action: string,
  targetPath: string,
  details: Record<string, unknown>,
) {
  batch.set(doc(collection(db(), "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action,
    targetPath,
    details,
    at: serverTimestamp(),
  });
}

function riderFields(rider: RiderInput) {
  const { nin: _nin, ...fields } = rider;
  void _nin;
  return {
    ...fields,
    searchTokens: searchTokensFor(rider.name, [rider.phone, rider.altPhone]),
  };
}

function writeKyc(batch: WriteBatch, orgId: string, customerId: string, actor: Actor, nin: string) {
  batch.set(doc(db(), "organizations", orgId, "customers", customerId, "private", "kyc"), {
    nin,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
}

/**
 * Adds a bike to a batch: creates it if new, or links the rider to an
 * existing bike with the same plate. Returns what happened, for messages.
 */
async function addBike(
  batch: WriteBatch,
  orgId: string,
  actor: Actor,
  customerId: string,
  bike: BikeInput,
  photo: Blob | null = null,
): Promise<{ plateKey: string; linkedExisting: boolean }> {
  const key = plateKey(bike.plate);
  if (!key) throw new Error("Enter a valid number plate.");
  const ref = doc(db(), "organizations", orgId, "motorcycles", key);
  // Offline, an uncached bike can't be looked up; treat it as new.
  const existing = await getDoc(ref).catch(() => null);
  const now = serverTimestamp();

  if (existing?.exists()) {
    batch.update(ref, {
      riderIds: arrayUnion(customerId),
      updatedAt: now,
      updatedBy: actor.uid,
    });
    audit(batch, orgId, actor, "motorcycle.riderLinked", ref.path, { plate: key, customerId });
    return { plateKey: key, linkedExisting: true };
  }

  const { plate: _plate, ...details } = bike;
  void _plate;
  const photoPath = photo
    ? await uploadPhoto(bikePhotoPath(orgId, key, extensionFor(photo.type)), photo)
    : null;
  batch.set(ref, {
    ...details,
    photoPath,
    plateKey: key,
    plate: formatPlate(key),
    riderIds: [customerId],
    watchlist: { flagged: false, reason: null, by: null, at: null },
    createdAt: now,
    createdBy: actor.uid,
    updatedAt: now,
    updatedBy: actor.uid,
  });
  audit(batch, orgId, actor, "motorcycle.created", ref.path, { plate: key });
  return { plateKey: key, linkedExisting: false };
}

/** Register a new rider, optionally with their (first) bike, in one batch. */
export async function registerRider(
  orgId: string,
  actor: Actor,
  rider: RiderInput,
  bike: BikeInput | null,
  photos: { rider?: Blob | null; bike?: Blob | null } = {},
) {
  const batch = writeBatch(db());
  const ref = doc(collection(db(), "organizations", orgId, "customers"));
  const now = serverTimestamp();
  // Photos need internet; without it the rider is still saved (photo can be added later).
  const photosSkipped = !isOnline() && !!(photos.rider || photos.bike);
  const photoPath = photos.rider
    ? await uploadPhoto(
        riderPhotoPath(orgId, ref.id, extensionFor(photos.rider.type)),
        photos.rider,
      )
    : null;

  batch.set(ref, {
    ...riderFields(rider),
    photoPath,
    balance: 0,
    createdAt: now,
    createdBy: actor.uid,
    updatedAt: now,
    updatedBy: actor.uid,
  });
  if (rider.nin) writeKyc(batch, orgId, ref.id, actor, rider.nin);
  audit(batch, orgId, actor, "customer.created", ref.path, { name: rider.name });

  const bikeResult = bike
    ? await addBike(batch, orgId, actor, ref.id, bike, photos.bike ?? null)
    : null;
  await commitWrite(batch);
  return { customerId: ref.id, bike: bikeResult, photosSkipped };
}

/** Edit a rider. `canEditNin` is true for admins/managers only. */
export async function updateRider(
  orgId: string,
  actor: Actor,
  customerId: string,
  rider: RiderInput,
  canEditNin: boolean,
) {
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "customers", customerId);
  batch.update(ref, { ...riderFields(rider), updatedAt: serverTimestamp(), updatedBy: actor.uid });
  if (canEditNin && rider.nin) writeKyc(batch, orgId, customerId, actor, rider.nin);
  audit(batch, orgId, actor, "customer.updated", ref.path, { name: rider.name });
  await commitWrite(batch);
}

/** Add another bike to an existing rider. */
export async function addBikeToRider(
  orgId: string,
  actor: Actor,
  customerId: string,
  bike: BikeInput,
) {
  const batch = writeBatch(db());
  const result = await addBike(batch, orgId, actor, customerId, bike);
  await commitWrite(batch);
  return result;
}

/** Edit a bike's details (the plate itself can't change — it's the ID). */
export async function updateBike(
  orgId: string,
  actor: Actor,
  key: string,
  bike: Omit<BikeInput, "plate">,
) {
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "motorcycles", key);
  batch.update(ref, { ...bike, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  audit(batch, orgId, actor, "motorcycle.updated", ref.path, { plate: key });
  await commitWrite(batch);
}

/** Flag or clear a bike on the watchlist (admins and managers only). */
export async function setWatchlist(
  orgId: string,
  actor: Actor,
  key: string,
  flagged: boolean,
  reason: string | null,
) {
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "motorcycles", key);
  batch.update(ref, {
    watchlist: flagged
      ? { flagged: true, reason, by: actor.uid, at: serverTimestamp() }
      : { flagged: false, reason: null, by: null, at: null },
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  audit(batch, orgId, actor, flagged ? "motorcycle.flagged" : "motorcycle.unflagged", ref.path, {
    plate: key,
    reason,
  });
  await commitWrite(batch);
}

/** Upload a new rider photo and point the rider at it. Needs internet. */
export async function setRiderPhoto(orgId: string, actor: Actor, customerId: string, photo: Blob) {
  const path = await uploadPhoto(
    riderPhotoPath(orgId, customerId, extensionFor(photo.type)),
    photo,
  );
  if (!path) throw new Error("Photos need internet. Try again when you're online.");
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "customers", customerId);
  batch.update(ref, { photoPath: path, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  audit(batch, orgId, actor, "customer.photoChanged", ref.path, {});
  await commitWrite(batch);
}

/** Upload a new bike photo and point the bike at it. Needs internet. */
export async function setBikePhoto(orgId: string, actor: Actor, key: string, photo: Blob) {
  const path = await uploadPhoto(bikePhotoPath(orgId, key, extensionFor(photo.type)), photo);
  if (!path) throw new Error("Photos need internet. Try again when you're online.");
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "motorcycles", key);
  batch.update(ref, { photoPath: path, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  audit(batch, orgId, actor, "motorcycle.photoChanged", ref.path, { plate: key });
  await commitWrite(batch);
}
