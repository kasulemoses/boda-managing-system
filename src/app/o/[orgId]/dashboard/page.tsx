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
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { Card } from "@/components/ui/misc";
import { useTodayStats } from "@/lib/data/use-dashboard";
import { useMyShift, usePendingApprovals } from "@/lib/data/use-money";
import { useRates } from "@/lib/data/use-rates";
import { useParkedSessions } from "@/lib/data/use-sessions";
import { formatMoney } from "@/lib/format";

export default function DashboardPage() {
  const { org, member, can } = useOrg();
  const currency = org.settings.currency;
  const rates = useRates(org.id);
  const pricesSet = !!rates?.motorcycle;

  const parked = useParkedSessions(org.id);
  const shift = useMyShift(org.id, member.uid);
  const pendingApprovals = usePendingApprovals(org.id, can("approvals.decide"));
  const today = useTodayStats(org.id, org.settings.timezone, member.uid, can("reports.view"));
  const show = (n: number | null) => (n === null ? "…" : String(n));

  const stats = [
    {
      label: "Inside now",
      value: show(parked?.length ?? null),
      icon: Bike,
      href: `/o/${org.id}/yard`,
    },
    { label: "Brought in today", value: show(today.broughtIn), icon: ArrowDownToLine },
    { label: "Collected today", value: show(today.collected), icon: ArrowUpFromLine },
    {
      label: can("reports.view") ? "Money today" : "My takings today",
      value: today.money === null ? "…" : formatMoney(today.money, currency),
      icon: Banknote,
    },
  ];

  const roadmap = [
    { label: "Admin account & parking created", done: true },
    { label: "Add your staff", done: false, href: `/o/${org.id}/staff` },
    {
      label: "Set your prices (night rate, hours, grace period)",
      done: pricesSet,
      href: pricesSet ? undefined : `/o/${org.id}/settings/rates`,
    },
    {
      label: "Bring in your first bike",
      done: (parked?.length ?? 0) > 0 || (today.broughtIn ?? 0) > 0,
      href: `/o/${org.id}/check-in`,
    },
    { label: "Close your first shift with cash-up", done: false, href: `/o/${org.id}/shift` },
  ];

  const firstName = member.displayName.split(" ")[0] || "there";

  return (
    <div className="mx-auto w-full max-w-6xl">
      <title>{`Home · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
        Hello, {firstName}
      </h1>
      <p className="mt-1 text-muted">Here&apos;s {org.name} today.</p>

      <InstallPrompt />

      {(pendingApprovals?.length ?? 0) > 0 && (
        <Link
          href={`/o/${org.id}/approvals`}
          className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-warning-soft px-5 py-4 text-sm font-semibold transition-colors hover:border-accent/60"
        >
          <span>
            {pendingApprovals!.length} request{pendingApprovals!.length === 1 ? "" : "s"} waiting
            for your approval
          </span>
          <span className="text-brand">Review →</span>
        </Link>
      )}

      <Link
        href={`/o/${org.id}/shift`}
        className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-4 shadow-card transition-[border-color,box-shadow] hover:border-brand/40 hover:shadow-raised"
      >
        <span className="min-w-0">
          <span className="block font-semibold">
            {shift === undefined
              ? "Shift…"
              : shift
                ? "Your shift is open"
                : "You haven't started a shift"}
          </span>
          <span className="block truncate text-sm text-muted">
            {shift
              ? `Since ${shift.openedAt?.toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) ?? "—"} · close it at the end with a cash-up`
              : "Start a shift before taking money"}
          </span>
        </span>
        <span className="shrink-0 font-semibold text-brand">{shift ? "Open →" : "Start →"}</span>
      </Link>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, href }) => {
          const body = (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-muted sm:text-sm">{label}</p>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                {value}
              </p>
            </>
          );
          return href ? (
            <Link
              key={label}
              href={href}
              className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Card className="h-full p-4 transition-[border-color,box-shadow] group-hover:border-brand/40 group-hover:shadow-raised sm:p-5">
                {body}
              </Card>
            </Link>
          ) : (
            <Card key={label} className="p-4 sm:p-5">
              {body}
            </Card>
          );
        })}
      </div>

      {member.role === "admin" && (
        <Card className="mt-4">
          <h2 className="font-semibold">Getting started</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {roadmap.map(({ label, done, href }) => (
              <li key={label} className="flex items-start gap-3 text-sm">
                {done ? (
                  <CircleCheck className="size-5 shrink-0 text-brand" aria-label="Done" />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted" aria-label="To do" />
                )}
                {href && !done ? (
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
