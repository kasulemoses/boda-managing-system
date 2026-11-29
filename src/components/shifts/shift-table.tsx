"use client";

import { Card } from "@/components/ui/misc";
import { formatMoney } from "@/lib/format";
import type { Shift } from "@/types/models";

/** List of shifts with their cash-up result. */
export function ShiftTable({
  shifts,
  currency,
  showStaff,
}: {
  shifts: Shift[];
  currency: string;
  showStaff: boolean;
}) {
  const fmt = (d: Date | null) =>
    d?.toLocaleString("en-UG", { dateStyle: "short", timeStyle: "short" }) ?? "—";
  return (
    <Card className="mt-3 p-0">
      <ul className="divide-y divide-border">
        {shifts.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1">
              {showStaff && <span className="block font-semibold">{s.staffName}</span>}
              <span className="block text-muted">
                {fmt(s.openedAt)} → {s.status === "open" ? "now (open)" : fmt(s.closedAt)}
              </span>
            </span>
            {s.status === "closed" && (
              <span className="text-right">
                <span className="block text-xs text-muted">
                  Cash {formatMoney(s.countedCash ?? 0, currency)} · Mobile{" "}
                  {formatMoney(s.expectedMobile ?? 0, currency)}
                </span>
                <span
                  className={
                    (s.cashVariance ?? 0) < 0
                      ? "block font-semibold text-danger"
                      : (s.cashVariance ?? 0) > 0
                        ? "block font-semibold text-accent"
                        : "block font-semibold text-brand"
                  }
                >
                  {(s.cashVariance ?? 0) === 0
                    ? "Exact"
                    : `${(s.cashVariance ?? 0) < 0 ? "Short" : "Over"} ${formatMoney(Math.abs(s.cashVariance ?? 0), currency)}`}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
