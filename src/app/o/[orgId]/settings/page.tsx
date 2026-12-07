"use client";

import { ChevronRight, Clock, Tag, UserCog } from "lucide-react";
import Link from "next/link";
import { useOrg } from "@/components/auth/org-provider";
import { BranchesCard } from "@/components/settings/branches-card";
import { OrganisationCard } from "@/components/settings/organisation-card";
import { useRates } from "@/lib/data/use-rates";
import { formatMoney } from "@/lib/format";

export default function SettingsPage() {
  const { org, can } = useOrg();
  const rates = useRates(org.id);
  const boda = rates?.motorcycle;

  if (!can("org.settings")) {
    return <p className="text-muted">Only admins can view settings.</p>;
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`Settings · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Settings</h1>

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
            className="flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-raised"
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
        className="mt-3 flex min-h-16 items-center gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-raised"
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
        <OrganisationCard />
        <BranchesCard />
      </div>
    </div>
  );
}
