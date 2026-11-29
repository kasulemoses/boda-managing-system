"use client";

import type { WriteBatch } from "firebase/firestore";

export function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/**
 * Commit a batch in an offline-friendly way.
 *
 * Firestore applies the write to the phone's local cache immediately, but the
 * commit promise only resolves when the server confirms. Online we wait, so
 * rule rejections show up as errors. Offline we don't wait — the write is
 * already visible in the app and will sync when the network returns.
 */
export async function commitWrite(batch: WriteBatch): Promise<{ queued: boolean }> {
  const pending = batch.commit();
  if (isOnline()) {
    await pending;
    return { queued: false };
  }
  pending.catch((error) => console.error("Offline write was rejected when it synced", error));
  return { queued: true };
}
