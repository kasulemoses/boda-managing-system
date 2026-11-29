"use client";

import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import type { DateRange } from "@/lib/reports";
import type { Customer, Expense, ParkingSession, Payment, Shift } from "@/types/models";
import {
  customerFromSnap,
  expenseFromSnap,
  paymentFromSnap,
  sessionFromSnap,
  shiftFromSnap,
} from "./converters";

export type ReportData = {
  payments: Payment[];
  expenses: Expense[];
  sessions: ParkingSession[];
  shifts: Shift[];
  debtors: Customer[];
};

function each<T>(docs: QueryDocumentSnapshot[], fn: (d: QueryDocumentSnapshot) => T | null): T[] {
  return docs.map(fn).filter((x): x is T => x !== null);
}

/**
 * Loads the raw records for a date range (once, not live — reports are a
 * snapshot). Admins/managers only; the rules refuse anyone else.
 */
export function useReportData(orgId: string, range: DateRange | null) {
  // Results are tagged with the range they belong to; "loading" is simply
  // "the latest result isn't for the current range yet".
  const [result, setResult] = useState<{
    key: string;
    data: ReportData | null;
    error: string | null;
  } | null>(null);
  const startMs = range?.start.getTime();
  const endMs = range?.end.getTime();
  const key = `${startMs}-${endMs}`;

  useEffect(() => {
    if (startMs === undefined || endMs === undefined) return;
    let cancelled = false;
    const start = new Date(startMs);
    const end = new Date(endMs);
    const { db } = getClientFirebase();
    const col = (name: string) => collection(db, "organizations", orgId, name);
    const between = (field: string) => [where(field, ">=", start), where(field, "<", end)];

    Promise.all([
      getDocs(query(col("payments"), ...between("at"))),
      getDocs(query(col("expenses"), ...between("at"))),
      getDocs(query(col("sessions"), ...between("checkInAt"))),
      getDocs(query(col("sessions"), ...between("checkOutAt"))),
      getDocs(query(col("shifts"), ...between("closedAt"))),
      getDocs(
        query(col("customers"), where("balance", ">", 0), orderBy("balance", "desc"), limit(10)),
      ),
    ])
      .then(([pay, exp, sIn, sOut, sh, debt]) => {
        if (cancelled) return;
        const sessions = new Map<string, ParkingSession>();
        for (const s of [...each(sIn.docs, sessionFromSnap), ...each(sOut.docs, sessionFromSnap)]) {
          sessions.set(s.id, s);
        }
        setResult({
          key: `${startMs}-${endMs}`,
          error: null,
          data: {
            payments: each(pay.docs, paymentFromSnap),
            expenses: each(exp.docs, expenseFromSnap),
            sessions: [...sessions.values()],
            shifts: each(sh.docs, shiftFromSnap),
            debtors: each(debt.docs, customerFromSnap),
          },
        });
      })
      .catch((error) => {
        console.error("Report load failed", error);
        if (!cancelled) {
          setResult({
            key: `${startMs}-${endMs}`,
            data: null,
            error: "Couldn't load the report. Try again.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, startMs, endMs]);

  const current = result?.key === key ? result : null;
  return {
    data: current?.data ?? null,
    loading: current === null,
    error: current?.error ?? null,
  };
}
