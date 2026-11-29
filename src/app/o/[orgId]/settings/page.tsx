import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card } from "@/components/ui/misc";
import { requireOrgMember } from "@/lib/auth/dal";
import { adminDb } from "@/lib/firebase/admin";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage({ params }: PageProps<"/o/[orgId]/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent params={params} />
    </Suspense>
  );
}

async function SettingsContent({ params }: { params: PageProps<"/o/[orgId]/settings">["params"] }) {
  const { orgId } = await params;
  const { org } = await requireOrgMember(orgId, "org.settings");

  const branchesSnap = await adminDb()
    .collection("organizations")
    .doc(orgId)
    .collection("branches")
    .orderBy("createdAt")
    .get();
  const branches = branchesSnap.docs.map((d) => ({
    id: d.id,
    name: String(d.get("name")),
    location: (d.get("location") as string | null) ?? null,
    ticketPrefix: String(d.get("ticketPrefix")),
  }));

  const rows: [string, string][] = [
    ["Business name", org.name],
    ["Phone", org.phone ?? "—"],
    ["Currency", org.settings.currency],
    ["Time zone", org.settings.timezone],
    ["Plan", "Free"],
  ];

  return (
    <div className="mx-auto w-full max-w-4xl">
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
        </Card>
      </div>

      <p className="mt-6 text-sm text-muted">
        Editing settings, prices (rate plans) and staff comes in Phase 1.
      </p>
    </div>
  );
}
