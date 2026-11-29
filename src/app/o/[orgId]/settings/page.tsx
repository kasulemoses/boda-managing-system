"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { ChevronRight, Clock, Tag, UserCog } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Card } from "@/components/ui/misc";
import { formatPhone } from "@/lib/auth/identity";
import { branchFromSnap } from "@/lib/data/converters";
import { useRates } from "@/lib/data/use-rates";
import { formatMoney } from "@/lib/format";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Branch } from "@/types/models";

export default function SettingsPage() {
  const { org, can } = useOrg();
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const rates = useRates(org.id);
  const boda = rates?.motorcycle;

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      query(collection(db, "organizations", org.id, "branches"), orderBy("createdAt")),
      (snap) => setBranches(snap.docs.map(branchFromSnap).filter((b): b is Branch => b !== null)),
    );
  }, [org.id]);

  if (!can("org.settings")) {
    return <p className="text-muted">Only admins can view settings.</p>;
  }

  const rows: [string, string][] = [
    ["Business name", org.name],
    ["Phone", formatPhone(org.phone) || "—"],
    ["Currency", org.settings.currency],
    ["Time zone", org.settings.timezone],
    ["Plan", "Free"],
  ];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`Settings · ${org.name}`}</title>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {[
          {
            href: `/o/${org.id}/staff`,
            icon: UserCog,
            title: "Staff",
            text: "Add staff, roles, disable",
          },
          {
            href: `/o/${org.id}/shifts`,
            icon: Clock,
            title: "Staff shifts",
            text: "Cash-ups and shortages",
          },
        ].map(({ href, icon: Icon, title, text }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface p-5 shadow-sm hover:border-brand"
          >
            <Icon className="size-6 shrink-0 text-brand" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{title}</span>
              <span className="block truncate text-sm text-muted">{text}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <Link
        href={`/o/${org.id}/settings/rates`}
        className="mt-3 flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface p-5 shadow-sm hover:border-brand"
      >
        <Tag className="size-6 shrink-0 text-brand" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Prices</span>
          <span className="block truncate text-sm text-muted">
            {rates === null
              ? "Loading…"
              : boda
                ? `Boda: ${formatMoney(boda.nightAmount, org.settings.currency)} per night (${boda.nightStart}–${boda.nightEnd}), ${formatMoney(boda.dayAmount, org.settings.currency)} per day`
                : "Not set yet — set your night and day prices"}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Organisation</h2>
          <dl className="mt-4 divide-y divide-border text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <h2 className="font-semibold">Branches</h2>
          {branches === null ? (
            <div className="mt-4 h-10 animate-pulse rounded-lg bg-surface-muted" />
          ) : (
            <ul className="mt-4 divide-y divide-border text-sm">
              {branches.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.name}</p>
                    {b.location && <p className="truncate text-muted">{b.location}</p>}
                  </div>
                  <span className="shrink-0 rounded-lg bg-surface-muted px-2 py-1 font-mono text-xs">
                    Tickets {b.ticketPrefix}-0001
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className="mt-6 text-sm text-muted">
        Editing the organisation details and branches is coming soon.
      </p>
    </div>
  );
}
