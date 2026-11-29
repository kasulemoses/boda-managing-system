"use client";

import { collection, onSnapshot, orderBy, query, where, type Query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import { localDateOf, zonedInstant } from "@/lib/pricing/time";
import { paymentFromSnap } from "./converters";

/** Midnight today in the parking's time zone. */
export function startOfLocalDay(now: Date, timeZone: string): Date {
  return zonedInstant(localDateOf(now, timeZone), 0, timeZone);
}

function useLiveCount(q: Query | null): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!q) return;
    return onSnapshot(
      q,
      (snap) => setCount(snap.size),
      () => setCount(0),
    );
  }, [q]);
  return count;
}

function useLiveSum(q: Query | null): number | null {
  const [sum, setSum] = useState<number | null>(null);
  useEffect(() => {
    if (!q) return;
    return onSnapshot(
      q,
      (snap) =>
        setSum(snap.docs.reduce((total, d) => total + (paymentFromSnap(d)?.amount ?? 0), 0)),
      () => setSum(0),
    );
  }, [q]);
  return sum;
}

/**
 * Today's figures for the dashboard, live. `allMoney` (admins/managers) sums
 * every payment; otherwise only what this staff member took themselves.
 */
export function useTodayStats(orgId: string, timeZone: string, uid: string, allMoney: boolean) {
  // Recompute "today" when the date changes (checked every minute).
  const [dayKey, setDayKey] = useState(() => startOfLocalDay(new Date(), timeZone).getTime());
  useEffect(() => {
    const id = setInterval(
      () => setDayKey(startOfLocalDay(new Date(), timeZone).getTime()),
      60_000,
    );
    return () => clearInterval(id);
  }, [timeZone]);

  const queries = useMemo(() => {
    const { db } = getClientFirebase();
    const dayStart = new Date(dayKey);
    const sessions = collection(db, "organizations", orgId, "sessions");
    const payments = collection(db, "organizations", orgId, "payments");
    return {
      broughtIn: query(sessions, where("checkInAt", ">=", dayStart)),
      collected: query(sessions, where("checkOutAt", ">=", dayStart)),
      money: allMoney
        ? query(payments, where("at", ">=", dayStart))
        : query(
            payments,
            where("receivedBy", "==", uid),
            where("at", ">=", dayStart),
            orderBy("at", "desc"),
          ),
    };
  }, [orgId, uid, allMoney, dayKey]);

  return {
    broughtIn: useLiveCount(queries.broughtIn),
    collected: useLiveCount(queries.collected),
    money: useLiveSum(queries.money),
  };
}
