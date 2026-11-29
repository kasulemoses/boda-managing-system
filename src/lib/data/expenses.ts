"use client";

import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { getClientFirebase } from "@/lib/firebase/client";
import type { ExpenseCategory, Shift } from "@/types/models";
import { commitWrite } from "./commit";

type Actor = { uid: string; displayName: string };

export type ExpenseInput = {
  category: ExpenseCategory;
  amount: number;
  note: string | null;
} & ({ paidFrom: "till"; shift: Shift } | { paidFrom: "owner"; branchId: string });

/** Record an expense (append-only; mistakes are corrected with a note on a new entry). */
export async function recordExpense(orgId: string, actor: Actor, input: ExpenseInput) {
  const { db } = getClientFirebase();
  const batch = writeBatch(db);
  const ref = doc(collection(db, "organizations", orgId, "expenses"));
  batch.set(ref, {
    category: input.category,
    amount: input.amount,
    note: input.note,
    paidFrom: input.paidFrom,
    shiftId: input.paidFrom === "till" ? input.shift.id : null,
    branchId: input.paidFrom === "till" ? input.shift.branchId : input.branchId,
    recordedBy: actor.uid,
    recordedByName: actor.displayName,
    at: serverTimestamp(),
  });
  batch.set(doc(collection(db, "organizations", orgId, "auditLogs")), {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "expense.recorded",
    targetPath: ref.path,
    details: { category: input.category, amount: input.amount, paidFrom: input.paidFrom },
    at: serverTimestamp(),
  });
  await commitWrite(batch);
}
