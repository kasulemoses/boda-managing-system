"use client";

import { ChevronRight, Inbox } from "lucide-react";
import Link from "next/link";
import { useOrg } from "@/components/auth/org-provider";
import { Card } from "@/components/ui/misc";
import { usePendingApprovals } from "@/lib/data/use-money";
import { formatMoney } from "@/lib/format";

/** Requests from staff waiting for the admin: release on credit, or void. */
export default function ApprovalsPage() {
  const { org, can } = useOrg();
  const allowed = can("approvals.decide") || can("reports.view");
  const approvals = usePendingApprovals(org.id, allowed);

  if (!allowed) return <p className="text-muted">Only admins can approve requests.</p>;

  const fmt = (d: Date | null) =>
    d?.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" }) ?? "—";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <title>{`Approvals · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Approvals</h1>
      <p className="mt-1 text-muted">
        Staff requests waiting for you. Open one to approve or reject it.
      </p>

      <Card className="mt-6 p-0">
        {approvals === null ? (
          <div className="m-5 h-16 animate-pulse rounded-xl bg-surface-muted" />
        ) : approvals.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <Inbox className="size-8 text-muted" aria-hidden="true" />
            <p className="font-medium">Nothing waiting.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {approvals.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/o/${org.id}/sessions/${a.sessionId}`}
                  className="flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          a.kind === "credit"
                            ? "rounded-md bg-warning-soft px-1.5 py-0.5 text-xs font-semibold"
                            : "rounded-md bg-danger-soft px-1.5 py-0.5 text-xs font-semibold text-danger"
                        }
                      >
                        {a.kind === "credit" ? "Credit" : "Void"}
                      </span>
                      <span className="font-mono font-semibold">{a.plate}</span>
                      <span className="font-mono text-xs text-muted">{a.ticketNo}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm">
                      {a.customerName} — &ldquo;{a.reason}&rdquo;
                    </span>
                    <span className="block text-xs text-muted">
                      {a.requestedByName} · {fmt(a.requestedAt)}
                    </span>
                  </span>
                  {a.kind === "credit" && (
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatMoney(a.amount, org.settings.currency)}
                    </span>
                  )}
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
