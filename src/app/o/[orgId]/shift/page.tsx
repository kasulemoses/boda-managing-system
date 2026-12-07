"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { StartShiftForm } from "@/components/shifts/shift-gate";
import { ShiftTable } from "@/components/shifts/shift-table";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { closeShift, shiftTotals } from "@/lib/data/shifts";
import {
  useMyShift,
  useRecentShifts,
  useShiftExpenses,
  useShiftPayments,
} from "@/lib/data/use-money";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, type Shift } from "@/types/models";

export default function ShiftPage() {
  const { org, member, can } = useOrg();
  const shift = useMyShift(org.id, member.uid);
  const [closed, setClosed] = useState<{ variance: number } | null>(null);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <title>{`My shift · ${org.name}`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">My shift</h1>
        {can("reports.view") && (
          <Link href={`/o/${org.id}/shifts`} className="text-sm font-semibold text-brand">
            All staff shifts →
          </Link>
        )}
      </div>

      {closed && (
        <div className="mt-6">
          <VarianceResult variance={closed.variance} currency={org.settings.currency} />
        </div>
      )}

      <div className="mt-6">
        {shift === undefined ? (
          <div className="h-40 animate-pulse rounded-2xl bg-surface-muted" />
        ) : shift === null ? (
          <StartShiftForm />
        ) : (
          <OpenShift shift={shift} onClosed={(variance) => setClosed({ variance })} />
        )}
      </div>

      <MyRecentShifts />
    </div>
  );
}

function VarianceResult({ variance, currency }: { variance: number; currency: string }) {
  if (variance === 0) {
    return (
      <Alert tone="info">
        <span className="flex items-center gap-2 font-semibold">
          <CircleCheck className="size-4" aria-hidden="true" />
          Shift closed. Cash is exactly right.
        </span>
      </Alert>
    );
  }
  return (
    <Alert tone={variance < 0 ? "danger" : "warning"}>
      <span className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="size-4" aria-hidden="true" />
        Shift closed. Cash is {variance < 0 ? "SHORT" : "OVER"} by{" "}
        {formatMoney(Math.abs(variance), currency)}. Your admin can see this.
      </span>
    </Alert>
  );
}

function OpenShift({ shift, onClosed }: { shift: Shift; onClosed: (variance: number) => void }) {
  const { org, member } = useOrg();
  const payments = useShiftPayments(org.id, shift);
  const expenses = useShiftExpenses(org.id, shift);
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = org.settings.currency;
  const totals = payments && expenses ? shiftTotals(shift, payments, expenses) : null;

  async function onClose(event: FormEvent) {
    event.preventDefault();
    if (!totals) return;
    if (counted.trim() === "") {
      setError("Count the cash in the till and enter the total.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const variance = await closeShift(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        shift,
        totals,
        Number(counted),
        note.trim() || null,
      );
      onClosed(variance);
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  const fmtTime = (d: Date | null) =>
    d?.toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) ?? "—";

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="text-sm text-muted">
          Open since{" "}
          {shift.openedAt?.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ["Starting cash", shift.openingFloat],
            ["Cash taken", totals?.cash ?? null],
            ["Till expenses", totals ? -totals.tillExpenses : null],
            ["Cash expected", totals?.expectedCash ?? null],
            ["Mobile money", totals?.mobile ?? null],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-xl bg-surface-muted p-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-semibold tabular-nums">
                {value === null ? "…" : formatMoney(value as number, currency)}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="p-0">
        <h2 className="px-5 pt-5 font-semibold">Money taken this shift</h2>
        {payments === null ? (
          <div className="m-5 h-12 animate-pulse rounded-xl bg-surface-muted" />
        ) : payments.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Nothing yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {p.stage === "debt" ? "Debt payment" : p.plateKey || "Parking"}
                  </span>
                  <span className="block text-xs text-muted">
                    {fmtTime(p.at)} · {PAYMENT_METHOD_LABELS[p.method]}
                    {p.reference && ` · ${p.reference}`}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatMoney(p.amount, currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Close shift (cash-up)</h2>
        <p className="mt-1 text-sm text-muted">
          Count all the cash in the till, including the starting cash. Mobile money is checked
          separately. Paid something from the till?{" "}
          <Link href={`/o/${org.id}/expenses`} className="font-semibold text-brand">
            Record the expense first
          </Link>
          .
        </p>
        <form onSubmit={onClose} className="mt-4 flex flex-col gap-3" noValidate>
          <Field
            label={`Cash counted (${currency})`}
            inputMode="numeric"
            value={counted}
            onChange={(e) => setCounted(e.target.value.replace(/[^\d]/g, ""))}
            required
          />
          <Field
            label="Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="e.g. Gave 2,000 change to the night guard"
          />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="lg" disabled={pending || !totals}>
            {pending ? "Closing…" : "Close shift"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

function MyRecentShifts() {
  const { org, member } = useOrg();
  const shifts = useRecentShifts(org.id, member.uid, false);
  const closed = shifts?.filter((s) => s.status === "closed") ?? [];
  if (closed.length === 0) return null;
  return (
    <section className="mt-8" aria-label="My recent shifts">
      <h2 className="font-semibold">My recent shifts</h2>
      <ShiftTable shifts={closed} currency={org.settings.currency} showStaff={false} />
    </section>
  );
}
