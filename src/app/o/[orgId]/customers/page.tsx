"use client";

import { AlertTriangle, Bike, ChevronRight, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { formatPhone } from "@/lib/auth/identity";
import { useRiderSearch } from "@/lib/data/use-rider-search";
import { formatMoney } from "@/lib/format";
import { VEHICLE_LABELS } from "@/types/models";

export default function RidersPage() {
  const { org } = useOrg();
  const [text, setText] = useState("");
  const { loading, riders, bikes, error } = useRiderSearch(org.id, text);
  const base = `/o/${org.id}`;
  const searching = text.trim().length > 0;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`Riders · ${org.name}`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
            Riders & bikes
          </h1>
          <p className="mt-1 text-muted">Find a rider by name or phone, or a bike by its plate.</p>
        </div>
        <ButtonLink href={`${base}/customers/new`}>
          <UserPlus className="size-4" aria-hidden="true" />
          Add rider
        </ButtonLink>
      </div>

      <div className="relative mt-6">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="UEK 123A, Moses, 0772…"
          aria-label="Search riders and bikes"
          autoComplete="off"
          autoCapitalize="none"
          className="min-h-13 w-full rounded-xl border border-border bg-surface pr-3.5 pl-11 text-base focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
        />
      </div>

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {bikes.length > 0 && (
        <section className="mt-6" aria-label="Bikes">
          <h2 className="text-sm font-semibold text-muted">Bikes</h2>
          <Card className="mt-2 p-0">
            <ul className="divide-y divide-border">
              {bikes.map((b) => (
                <li key={b.plateKey}>
                  <Link
                    href={`${base}/bikes/${b.plateKey}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                  >
                    <Bike className="size-5 shrink-0 text-brand" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono font-semibold">{b.plate}</span>
                      <span className="block truncate text-sm text-muted">
                        {[b.make, b.model, b.colour].filter(Boolean).join(" · ") ||
                          VEHICLE_LABELS[b.category]}
                      </span>
                    </span>
                    {b.watchlist.flagged && (
                      <span className="flex shrink-0 items-center gap-1 rounded-lg bg-danger-soft px-2 py-1 text-xs font-semibold text-danger">
                        <AlertTriangle className="size-3.5" aria-hidden="true" />
                        Flagged
                      </span>
                    )}
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {!(searching && !loading && riders.length === 0 && bikes.length > 0) && (
        <section className="mt-6" aria-label="Riders" aria-busy={loading}>
          <h2 className="text-sm font-semibold text-muted">
            {searching ? "Riders" : "Recently added riders"}
          </h2>
          <Card className="mt-2 p-0">
            {loading && riders.length === 0 ? (
              <div className="m-5 h-16 animate-pulse rounded-xl bg-surface-muted" />
            ) : riders.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="font-medium">
                  {searching ? "No riders match that search." : "No riders yet."}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {searching
                    ? "Check the spelling, or add them as a new rider."
                    : "Riders you add will appear here."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {riders.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`${base}/customers/${r.id}`}
                      className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand-strong"
                      >
                        {r.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{r.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {formatPhone(r.phone)}
                          {r.stage && ` · ${r.stage}`}
                        </span>
                      </span>
                      {r.balance > 0 && (
                        <span className="shrink-0 rounded-lg bg-warning-soft px-2 py-1 text-xs font-semibold">
                          Owes {formatMoney(r.balance, org.settings.currency)}
                        </span>
                      )}
                      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
