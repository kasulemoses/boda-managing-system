"use client";

import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Approval, Expense, Payment, Shift } from "@/types/models";
import { approvalFromSnap, expenseFromSnap, paymentFromSnap, shiftFromSnap } from "./converters";

function db() {
  return getClientFirebase().db;
}

/** The signed-in person's open shift: undefined while loading, null if none. */
export function useMyShift(orgId: string, uid: string): Shift | null | undefined {
  const [shift, setShift] = useState<Shift | null | undefined>(undefined);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(db(), "organizations", orgId, "shifts"),
          where("staffId", "==", uid),
          where("status", "==", "open"),
          limit(1),
        ),
        (snap) => setShift(snap.empty ? null : shiftFromSnap(snap.docs[0])),
        () => setShift(null),
      ),
    [orgId, uid],
  );
  return shift;
}

/** Payments taken in a shift, live (receiver's own). */
export function useShiftPayments(orgId: string, shift: Shift | null | undefined): Payment[] | null {
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const shiftId = shift?.id;
  const staffId = shift?.staffId;
  useEffect(() => {
    if (!shiftId || !staffId) return;
    return onSnapshot(
      query(
        collection(db(), "organizations", orgId, "payments"),
        where("shiftId", "==", shiftId),
        where("receivedBy", "==", staffId),
      ),
      (snap) =>
        setPayments(
          snap.docs
            .map(paymentFromSnap)
            .filter((p): p is Payment => p !== null)
            .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)),
        ),
      () => setPayments([]),
    );
  }, [orgId, shiftId, staffId]);
  return shiftId ? payments : null;
}

/** Recent shifts: everyone's (admins/managers) or just mine. */
export function useRecentShifts(orgId: string, uid: string, all: boolean): Shift[] | null {
  const [shifts, setShifts] = useState<Shift[] | null>(null);
  useEffect(() => {
    const shifts = collection(db(), "organizations", orgId, "shifts");
    const q = all
      ? query(shifts, orderBy("openedAt", "desc"), limit(30))
      : query(shifts, where("staffId", "==", uid), orderBy("openedAt", "desc"), limit(10));
    return onSnapshot(
      q,
      (snap) => setShifts(snap.docs.map(shiftFromSnap).filter((s): s is Shift => s !== null)),
      () => setShifts([]),
    );
  }, [orgId, uid, all]);
  return shifts;
}

/** Pending approval requests (admins/managers). */
export function usePendingApprovals(orgId: string, enabled: boolean): Approval[] | null {
  const [approvals, setApprovals] = useState<Approval[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(
        collection(db(), "organizations", orgId, "approvals"),
        where("status", "==", "pending"),
        orderBy("requestedAt", "desc"),
      ),
      (snap) =>
        setApprovals(snap.docs.map(approvalFromSnap).filter((a): a is Approval => a !== null)),
      () => setApprovals([]),
    );
  }, [orgId, enabled]);
  return enabled ? approvals : [];
}

/** One approval request, live. */
export function useApproval(orgId: string, approvalId: string | null): Approval | null {
  const [approval, setApproval] = useState<Approval | null>(null);
  useEffect(() => {
    if (!approvalId) return;
    return onSnapshot(
      doc(db(), "organizations", orgId, "approvals", approvalId),
      (snap) => setApproval(approvalFromSnap(snap)),
      () => setApproval(null),
    );
  }, [orgId, approvalId]);
  return approvalId ? approval : null;
}

/** Expenses paid from the till in a shift, live (recorder's own). */
export function useShiftExpenses(orgId: string, shift: Shift | null | undefined): Expense[] | null {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const shiftId = shift?.id;
  const staffId = shift?.staffId;
  useEffect(() => {
    if (!shiftId || !staffId) return;
    return onSnapshot(
      query(
        collection(db(), "organizations", orgId, "expenses"),
        where("shiftId", "==", shiftId),
        where("recordedBy", "==", staffId),
      ),
      (snap) => setExpenses(snap.docs.map(expenseFromSnap).filter((e): e is Expense => e !== null)),
      () => setExpenses([]),
    );
  }, [orgId, shiftId, staffId]);
  return shiftId ? expenses : null;
}
