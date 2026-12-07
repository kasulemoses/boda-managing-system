"use client";

import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import type { ParkingSession } from "@/types/models";
import { sessionFromSnap } from "./converters";

function useSessionsQuery(orgId: string, constraints: QueryConstraint[], key: string) {
  const [sessions, setSessions] = useState<ParkingSession[] | null>(null);
  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      query(collection(db, "organizations", orgId, "sessions"), ...constraints),
      (snap) => setSessions(snap.docs.map(sessionFromSnap).filter((s): s is ParkingSession => !!s)),
      (error) => {
        console.error("Sessions query failed", error);
        setSessions([]);
      },
    );
    // `key` captures the constraints; they are rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, key]);
  return sessions;
}

/**
 * Every bike currently inside, newest first. Live. Includes bikes waiting for
 * an admin decision (credit/void request): they are still physically inside.
 */
export function useParkedSessions(orgId: string) {
  return useSessionsQuery(
    orgId,
    [where("status", "in", ["parked", "pending_approval"]), orderBy("checkInAt", "desc")],
    "inside",
  );
}

/** Recent visits of a rider or a bike. */
export function useSessionHistory(
  orgId: string,
  field: "customerId" | "plateKey",
  value: string,
  max = 10,
) {
  return useSessionsQuery(
    orgId,
    [where(field, "==", value), orderBy("checkInAt", "desc"), limit(max)],
    `${field}:${value}:${max}`,
  );
}

/** Current time, refreshed every `intervalMs` (for live fees and durations). */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
