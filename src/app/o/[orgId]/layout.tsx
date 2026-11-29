import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { requireOrgMember } from "@/lib/auth/dal";

export default function OrgLayout({ children, params }: LayoutProps<"/o/[orgId]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <OrgShell params={params}>{children}</OrgShell>
    </Suspense>
  );
}

async function OrgShell({
  params,
  children,
}: {
  params: LayoutProps<"/o/[orgId]">["params"];
  children: React.ReactNode;
}) {
  const { orgId } = await params;
  const { org, member, user } = await requireOrgMember(orgId);

  return (
    <AppShell
      orgId={org.id}
      orgName={org.name}
      userName={member.displayName || user.name || user.email || "Staff"}
      role={member.role}
    >
      {children}
    </AppShell>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-1 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="hidden w-64 border-r border-border bg-surface md:block" />
      <div className="flex-1">
        <div className="h-16 border-b border-border bg-surface" />
        <div className="space-y-4 p-6">
          <div className="h-8 w-48 rounded-lg bg-surface-muted" />
          <div className="h-32 rounded-2xl bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
