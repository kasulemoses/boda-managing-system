import { Suspense } from "react";
import { OrgProvider } from "@/components/auth/org-provider";
import { AppShell } from "@/components/layout/app-shell";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";

export default function OrgLayout({ children, params }: LayoutProps<"/o/[orgId]">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <OrgGate params={params}>{children}</OrgGate>
    </Suspense>
  );
}

async function OrgGate({
  params,
  children,
}: {
  params: LayoutProps<"/o/[orgId]">["params"];
  children: React.ReactNode;
}) {
  const { orgId } = await params;
  return (
    <OrgProvider orgId={orgId} fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </OrgProvider>
  );
}
