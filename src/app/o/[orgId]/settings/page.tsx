"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Card } from "@/components/ui/misc";
import { formatPhone } from "@/lib/auth/identity";
import { branchFromSnap } from "@/lib/data/converters";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Branch } from "@/types/models";

export default function SettingsPage() {
  const { org, can } = useOrg();
  const [branches, setBranches] = useState<Branch[] | null>(null);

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
        Editing settings and prices (rate plans) comes in Phase 1.
      </p>
    </div>
  );
}
