"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useOrg } from "@/components/auth/org-provider";
import { Card } from "@/components/ui/misc";
import { useSessionHistory } from "@/lib/data/use-sessions";
import { formatMoney } from "@/lib/format";

/** Last visits of a rider (by customerId) or a bike (by plateKey). */
export function VisitHistory({
  field,
  value,
}: {
  field: "customerId" | "plateKey";
  value: string;
}) {
  const { org } = useOrg();
  const sessions = useSessionHistory(org.id, field, value);
  const fmt = (d: Date | null) =>
    d?.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" }) ?? "—";

  return (
    <section className="mt-6" aria-label="Recent visits">
      <h2 className="font-semibold">Recent visits</h2>
      <Card className="mt-3 p-0">
        {sessions === null ? (
          <div className="m-5 h-12 animate-pulse rounded-xl bg-surface-muted" />
        ) : sessions.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">No visits yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/o/${org.id}/sessions/${s.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold">
                        {field === "customerId" ? s.plate : s.ticketNo}
                      </span>
                      {s.status === "parked" ? (
                        <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand-strong">
                          Inside
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {fmt(s.checkInAt)}
                      {field === "plateKey" && ` · ${s.customerName}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {s.fee !== null ? formatMoney(s.fee, org.settings.currency) : ""}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
