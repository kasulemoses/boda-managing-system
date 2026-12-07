"use client";

import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { authErrorMessage } from "@/lib/auth/client-session";
import { cn } from "@/lib/cn";
import { expenseFromSnap } from "@/lib/data/converters";
import { recordExpense } from "@/lib/data/expenses";
import { branchesFor, useBranches } from "@/lib/data/use-branches";
import { useMyShift } from "@/lib/data/use-money";
import { getClientFirebase } from "@/lib/firebase/client";
import { formatMoney } from "@/lib/format";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_LABELS,
  type Expense,
  type ExpenseCategory,
} from "@/types/models";

export default function ExpensesPage() {
  const { org, member, can } = useOrg();
  const seeAll = can("reports.view");
  const [expenses, setExpenses] = useState<Expense[] | null>(null);

  useEffect(() => {
    const { db } = getClientFirebase();
    const col = collection(db, "organizations", org.id, "expenses");
    const q = seeAll
      ? query(col, orderBy("at", "desc"), limit(50))
      : query(col, where("recordedBy", "==", member.uid), orderBy("at", "desc"), limit(20));
    return onSnapshot(
      q,
      (snap) => setExpenses(snap.docs.map(expenseFromSnap).filter((e): e is Expense => !!e)),
      () => setExpenses([]),
    );
  }, [org.id, member.uid, seeAll]);

  const fmt = (d: Date | null) =>
    d?.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" }) ?? "—";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <title>{`Expenses · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Expenses</h1>
      <p className="mt-1 text-muted">
        Money paid out. Expenses paid from the till are subtracted from your expected cash at
        cash-up.
      </p>

      <ExpenseForm />

      <section className="mt-8" aria-label="Recent expenses">
        <h2 className="font-semibold">{seeAll ? "Recent expenses" : "My recent expenses"}</h2>
        <Card className="mt-3 p-0">
          {expenses === null ? (
            <div className="m-5 h-12 animate-pulse rounded-xl bg-surface-muted" />
          ) : expenses.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">No expenses recorded.</p>
          ) : (
            <ul className="divide-y divide-border">
              {expenses.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {EXPENSE_LABELS[e.category]}
                      {e.note && <span className="font-normal text-muted"> — {e.note}</span>}
                    </span>
                    <span className="block text-xs text-muted">
                      {fmt(e.at)} · {e.paidFrom === "till" ? "From till" : "Paid by owner"} ·{" "}
                      {e.recordedByName}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(e.amount, org.settings.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}

function ExpenseForm() {
  const { org, member, can } = useOrg();
  const shift = useMyShift(org.id, member.uid);
  const allBranches = useBranches(org.id);
  const branches = useMemo(
    () => (allBranches ? branchesFor(member, allBranches) : null),
    [allBranches, member],
  );
  const canOwner = can("reports.view");
  const [paidFrom, setPaidFrom] = useState<"till" | "owner">(canOwner ? "owner" : "till");
  const [category, setCategory] = useState<ExpenseCategory>("cleaning");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount || "0");
    if (value <= 0) {
      setError("Enter the amount paid.");
      return;
    }
    if (paidFrom === "till" && !shift) {
      setError("Start your shift first — till expenses belong to a shift.");
      return;
    }
    const branchId = branches?.[0]?.id;
    if (paidFrom === "owner" && !branchId) {
      setError("This parking has no active branch.");
      return;
    }
    setPending(true);
    setError(null);
    setSaved(null);
    try {
      await recordExpense(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        paidFrom === "till"
          ? { paidFrom, shift: shift!, category, amount: value, note: note.trim() || null }
          : { paidFrom, branchId: branchId!, category, amount: value, note: note.trim() || null },
      );
      setSaved(`${EXPENSE_LABELS[category]}: ${formatMoney(value, org.settings.currency)} saved.`);
      setAmount("");
      setNote("");
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="mt-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {canOwner && (
          <div role="radiogroup" aria-label="Paid from" className="grid grid-cols-2 gap-2">
            {(
              [
                ["owner", "Paid by owner", "Rent, wages, fees…"],
                ["till", "From the till", "Cash from the gate"],
              ] as const
            ).map(([value, title, desc]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={paidFrom === value}
                onClick={() => setPaidFrom(value)}
                className={cn(
                  "min-h-14 rounded-xl border px-3 py-2 text-left",
                  paidFrom === value ? "border-brand bg-brand-soft" : "border-border",
                )}
              >
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-muted">{desc}</span>
              </button>
            ))}
          </div>
        )}
        {paidFrom === "till" && shift === null && (
          <Alert tone="warning">Start your shift before recording a till expense.</Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="What for"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_LABELS[c]}
              </option>
            ))}
          </Select>
          <Field
            label={`Amount (${org.settings.currency})`}
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
            required
          />
        </div>
        <Field
          label="Note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="e.g. November rent, Kireka landlord"
        />
        {error && <Alert>{error}</Alert>}
        {saved && <Alert tone="info">{saved}</Alert>}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Record expense"}
        </Button>
      </form>
    </Card>
  );
}
