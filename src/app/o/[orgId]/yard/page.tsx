"use client";

import { AlertTriangle, ChevronRight, Clock, PlusCircle, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { useNow, useParkedSessions } from "@/lib/data/use-sessions";
import { formatDuration, formatMoney } from "@/lib/format";
import { calculateFee } from "@/lib/pricing/fee";

const LONG_STAY_MINUTES = 24 * 60;

export default function YardPage() {
  const { org } = useOrg();
  const sessions = useParkedSessions(org.id);
  const now = useNow();
  const [filter, setFilter] = useState("");
  const currency = org.settings.currency;

  const rows = useMemo(() => {
    if (!sessions) return null;
    const f = filter.trim().toUpperCase().replace(/\s+/g, "");
    return sessions
      .filter(
        (s) =>
          !f ||
          s.plateKey.includes(f) ||
          s.ticketNo.toUpperCase().replace(/[\s-]/g, "").includes(f.replace(/-/g, "")) ||
          s.customerName.toUpperCase().replace(/\s+/g, "").includes(f),
      )
      .map((s) => {
        const checkIn = s.checkInAt ?? now;
        const minutes = (now.getTime() - checkIn.getTime()) / 60_000;
        let due = 0;
        try {
          const fee = calculateFee({ checkIn, checkOut: now, plan: s.rate, timeZone: s.timeZone });
          due = Math.max(0, fee.total - s.amountPaid);
        } catch {
          due = 0;
        }
        return { s, minutes, due };
      });
  }, [sessions, filter, now]);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`In yard · ${org.name}`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">In the yard</h1>
          <p className="mt-1 text-muted" aria-live="polite">
            {sessions === null
              ? "Loading…"
              : `${sessions.length} bike${sessions.length === 1 ? "" : "s"} inside now`}
          </p>
        </div>
        <ButtonLink href={`/o/${org.id}/check-in`}>
          <PlusCircle className="size-4" aria-hidden="true" />
          Bring in
        </ButtonLink>
      </div>

      <div className="relative mt-6">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Plate, ticket or rider name"
          aria-label="Filter bikes in the yard"
          autoComplete="off"
          className="min-h-13 w-full rounded-xl border border-border bg-surface pr-3.5 pl-11 text-base focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
        />
      </div>

      <Card className="mt-4 p-0">
        {rows === null ? (
          <div className="m-5 h-20 animate-pulse rounded-xl bg-surface-muted" />
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium">{filter ? "No bike matches." : "The yard is empty."}</p>
            <p className="mt-1 text-sm text-muted">Bikes you bring in appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ s, minutes, due }) => {
              const longStay = minutes >= LONG_STAY_MINUTES;
              return (
                <li key={s.id}>
                  <Link
                    href={`/o/${org.id}/sessions/${s.id}`}
                    className="flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-lg font-bold">{s.plate}</span>
                        <span className="rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-xs">
                          {s.ticketNo}
                        </span>
                        {s.flaggedAtCheckIn && (
                          <span className="flex items-center gap-1 rounded-md bg-danger-soft px-1.5 py-0.5 text-xs font-semibold text-danger">
                            <AlertTriangle className="size-3" aria-hidden="true" />
                            Flagged
                          </span>
                        )}
                        {s.status === "pending_approval" && (
                          <span className="rounded-md bg-warning-soft px-1.5 py-0.5 text-xs font-semibold">
                            Waiting for admin
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-muted">
                        {s.customerName}
                      </span>
                      <span
                        className={
                          longStay
                            ? "mt-0.5 flex items-center gap-1 text-xs font-semibold text-accent"
                            : "mt-0.5 flex items-center gap-1 text-xs text-muted"
                        }
                      >
                        <Clock className="size-3" aria-hidden="true" />
                        {formatDuration(minutes)}
                        {longStay && " · long stay"}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs text-muted">
                        {due > 0 ? "Due" : s.amountPaid > 0 ? "Paid" : "Nothing due"}
                      </span>
                      <span
                        className={
                          due > 0
                            ? "block font-semibold tabular-nums"
                            : "block font-semibold text-brand tabular-nums"
                        }
                      >
                        {formatMoney(due > 0 ? due : s.amountPaid, currency)}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
