"use client";

import { useOrg } from "@/components/auth/org-provider";
import { ShiftTable } from "@/components/shifts/shift-table";
import { useRecentShifts } from "@/lib/data/use-money";
import { formatMoney } from "@/lib/format";

/** Cash-up report for every staff member (admins and managers). */
export default function ShiftsReportPage() {
  const { org, member, can } = useOrg();
  const allowed = can("reports.view");
  const shifts = useRecentShifts(org.id, member.uid, allowed);

  if (!allowed) return <p className="text-muted">Only admins and managers can see all shifts.</p>;

  const closed = shifts?.filter((s) => s.status === "closed") ?? [];
  const totalShort = closed
    .filter((s) => (s.cashVariance ?? 0) < 0)
    .reduce((t, s) => t + (s.cashVariance ?? 0), 0);
  const open = shifts?.filter((s) => s.status === "open") ?? [];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`Shifts · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Staff shifts</h1>
      <p className="mt-1 text-muted">
        The last 30 shifts. Shortages:{" "}
        <strong className={totalShort < 0 ? "text-danger" : undefined}>
          {formatMoney(Math.abs(totalShort), org.settings.currency)}
        </strong>
        .
      </p>

      {shifts === null ? (
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-surface-muted" />
      ) : (
        <>
          {open.length > 0 && (
            <section className="mt-6" aria-label="Open shifts">
              <h2 className="font-semibold">Open now</h2>
              <ShiftTable shifts={open} currency={org.settings.currency} showStaff />
            </section>
          )}
          <section className="mt-6" aria-label="Closed shifts">
            <h2 className="font-semibold">Closed</h2>
            {closed.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No closed shifts yet.</p>
            ) : (
              <ShiftTable shifts={closed} currency={org.settings.currency} showStaff />
            )}
          </section>
        </>
      )}
    </div>
  );
}
