import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Bike,
  CircleCheck,
  Circle,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/misc";
import { requireOrgMember } from "@/lib/auth/dal";
import { can } from "@/lib/auth/roles";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Home" };

const ROADMAP = [
  { label: "Owner account & parking created", done: true },
  { label: "Set your prices (night rate, hours, grace period)", done: false },
  { label: "Add your staff", done: false },
  { label: "Bring in your first bike", done: false },
  { label: "Close your first shift with cash-up", done: false },
];

export default function DashboardPage({ params }: PageProps<"/o/[orgId]/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent params={params} />
    </Suspense>
  );
}

async function DashboardContent({
  params,
}: {
  params: PageProps<"/o/[orgId]/dashboard">["params"];
}) {
  const { orgId } = await params;
  const { org, member } = await requireOrgMember(orgId);
  const showMoney = can(member.role, "reports.view");
  const currency = org.settings.currency;

  // Phase 1 will replace these with live figures for today.
  const stats = [
    { label: "Inside now", value: "0", icon: Bike },
    { label: "Brought in today", value: "0", icon: ArrowDownToLine },
    { label: "Collected today", value: "0", icon: ArrowUpFromLine },
    ...(showMoney
      ? [{ label: "Money today", value: formatMoney(0, currency), icon: Banknote }]
      : []),
  ];

  const firstName = member.displayName.split(" ")[0] || "there";

  return (
    <div className="mx-auto w-full max-w-6xl">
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

      {member.role === "owner" && (
        <Card className="mt-6">
          <h2 className="font-semibold">Getting started</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {ROADMAP.map(({ label, done }) => (
              <li key={label} className="flex items-start gap-3 text-sm">
                {done ? (
                  <CircleCheck className="size-5 shrink-0 text-brand" aria-label="Done" />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted" aria-label="To do" />
                )}
                <span className={done ? "text-muted line-through" : undefined}>{label}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
