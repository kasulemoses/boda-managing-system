"use client";

import {
  collection,
  doc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Customer, Expense, Payment, PaymentMethod, Shift } from "@/types/models";
import { commitWrite } from "./commit";
import { paymentFromSnap } from "./converters";

type Actor = { uid: string; displayName: string };

function db() {
  return getClientFirebase().db;
}

function auditRef(orgId: string) {
  return doc(collection(db(), "organizations", orgId, "auditLogs"));
}

export async function openShift(
  orgId: string,
  actor: Actor,
  branchId: string,
  openingFloat: number,
) {
  const batch = writeBatch(db());
  const ref = doc(collection(db(), "organizations", orgId, "shifts"));
  batch.set(ref, {
    staffId: actor.uid,
    staffName: actor.displayName,
    branchId,
    status: "open",
    openedAt: serverTimestamp(),
    openingFloat,
    closedAt: null,
    expectedCash: null,
    expectedMobile: null,
    countedCash: null,
    cashVariance: null,
    closeNote: null,
  });
  batch.set(auditRef(orgId), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "shift.opened",
    targetPath: ref.path,
    details: { openingFloat },
    at: serverTimestamp(),
  });
  await commitWrite(batch);
  return ref.id;
}

/** Money a staff member took during a shift (they can only read their own). */
export async function shiftPayments(orgId: string, shift: Shift): Promise<Payment[]> {
  const snap = await getDocs(
    query(
      collection(db(), "organizations", orgId, "payments"),
      where("shiftId", "==", shift.id),
      where("receivedBy", "==", shift.staffId),
    ),
  );
  return snap.docs.map(paymentFromSnap).filter((p): p is Payment => p !== null);
}

export type ShiftTotals = {
  cash: number;
  mobile: number;
  tillExpenses: number;
  expectedCash: number;
  count: number;
};

/** Expected cash = starting cash + cash taken − expenses paid from the till. */
export function shiftTotals(
  shift: Shift,
  payments: Payment[],
  expenses: Expense[] = [],
): ShiftTotals {
  const cash = payments.filter((p) => p.method === "cash").reduce((t, p) => t + p.amount, 0);
  const mobile = payments.filter((p) => p.method !== "cash").reduce((t, p) => t + p.amount, 0);
  const tillExpenses = expenses
    .filter((e) => e.paidFrom === "till" && e.shiftId === shift.id)
    .reduce((t, e) => t + e.amount, 0);
  return {
    cash,
    mobile,
    tillExpenses,
    expectedCash: shift.openingFloat + cash - tillExpenses,
    count: payments.length,
  };
}

export async function closeShift(
  orgId: string,
  actor: Actor,
  shift: Shift,
  totals: ShiftTotals,
  countedCash: number,
  note: string | null,
) {
  const batch = writeBatch(db());
  const ref = doc(db(), "organizations", orgId, "shifts", shift.id);
  const variance = countedCash - totals.expectedCash;
  batch.update(ref, {
    status: "closed",
    closedAt: serverTimestamp(),
    expectedCash: totals.expectedCash,
    expectedMobile: totals.mobile,
    tillExpenses: totals.tillExpenses,
    countedCash,
    cashVariance: variance,
    closeNote: note,
  });
  batch.set(auditRef(orgId), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "shift.closed",
    targetPath: ref.path,
    details: { expectedCash: totals.expectedCash, countedCash, variance, mobile: totals.mobile },
    at: serverTimestamp(),
  });
  await commitWrite(batch);
  return variance;
}

/**
 * Take a payment towards what a rider owes. The payment and the balance
 * decrease are written together; the rules check they match.
 */
export async function collectDebt(
  orgId: string,
  actor: Actor,
  shift: Shift,
  customer: Customer,
  payment: { amount: number; method: PaymentMethod; reference: string | null },
) {
  const batch = writeBatch(db());
  const paymentRef = doc(collection(db(), "organizations", orgId, "payments"));
  const customerRef = doc(db(), "organizations", orgId, "customers", customer.id);
  batch.set(paymentRef, {
    sessionId: null,
    branchId: shift.branchId,
    plateKey: "",
    customerId: customer.id,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    stage: "debt",
    shiftId: shift.id,
    receivedBy: actor.uid,
    receivedByName: actor.displayName,
    at: serverTimestamp(),
  });
  batch.update(customerRef, {
    balance: increment(-payment.amount),
    lastDebtPaymentId: paymentRef.id,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  batch.set(auditRef(orgId), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "customer.debtPaid",
    targetPath: customerRef.path,
    details: { amount: payment.amount, name: customer.name },
    at: serverTimestamp(),
  });
  await commitWrite(batch);
}
