"use client";

import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import type { RateInput } from "@/lib/validation/rates";

type Actor = { uid: string; displayName: string };

/** Save the price plan for one vehicle type (admin only — enforced by rules). */
export async function saveRate(orgId: string, actor: Actor, input: RateInput) {
  const { db } = getClientFirebase();
  const rateRef = doc(db, "organizations", orgId, "rates", input.category);
  const auditRef = doc(collection(db, "organizations", orgId, "auditLogs"));

  const batch = writeBatch(db);
  batch.set(rateRef, { ...input, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  batch.set(auditRef, {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "rate.updated",
    targetPath: rateRef.path,
    details: { ...input },
    at: serverTimestamp(),
  });
  await batch.commit();
}
