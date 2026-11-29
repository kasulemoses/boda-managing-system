"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Bike,
  Circle,
  CircleCheck,
} from "lucide-react";
import Link from "next/link";
import { useOrg } from "@/components/auth/org-provider";
import { Card } from "@/components/ui/misc";
import { useRates } from "@/lib/data/use-rates";
import { formatMoney } from "@/lib/format";

export default function DashboardPage() {
  const { org, member, can } = useOrg();
  const currency = org.settings.currency;
  const rates = useRates(org.id);
  const pricesSet = !!rates?.motorcycle;

  // Phase 1 will replace these with live figures for today.
  const stats = [
    { label: "Inside now", value: "0", icon: Bike },
    { label: "Brought in today", value: "0", icon: ArrowDownToLine },
    { label: "Collected today", value: "0", icon: ArrowUpFromLine },
    ...(can("reports.view")
      ? [{ label: "Money today", value: formatMoney(0, currency), icon: Banknote }]
      : []),
  ];

  const roadmap = [
    { label: "Admin account & parking created", done: true },
    { label: "Add your staff", done: false, href: `/o/${org.id}/staff` },
    {
      label: "Set your prices (night rate, hours, grace period)",
      done: pricesSet,
      href: pricesSet ? undefined : `/o/${org.id}/settings/rates`,
    },
    { label: "Bring in your first bike", done: false },
    { label: "Close your first shift with cash-up", done: false },
  ];

  const firstName = member.displayName.split(" ")[0] || "there";

  return (
    <div className="mx-auto w-full max-w-6xl">
      <title>{`Home · ${org.name}`}</title>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Hello, {firstName}</h1>
      <p className="mt-1 text-muted">Here&apos;s {org.name} today.</p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-4 sm:p-5">
            <Icon className="size-5 text-brand" aria-hidden="true" />
            <p className="mt-3 text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
            <p className="text-xs text-muted sm:text-sm">{label}</p>
          </Card>
        ))}
      </div>

      {member.role === "admin" && (
        <Card className="mt-6">
          <h2 className="font-semibold">Getting started</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {roadmap.map(({ label, done, href }) => (
              <li key={label} className="flex items-start gap-3 text-sm">
                {done ? (
                  <CircleCheck className="size-5 shrink-0 text-brand" aria-label="Done" />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted" aria-label="To do" />
                )}
                {href ? (
                  <Link href={href} className="font-medium text-brand hover:underline">
                    {label}
                  </Link>
                ) : (
                  <span className={done ? "text-muted line-through" : undefined}>{label}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
