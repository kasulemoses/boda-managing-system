"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/misc";
import { can, type Permission } from "@/lib/auth/roles";
import { organizationFromSnap } from "@/lib/data/converters";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Member, Organization } from "@/types/models";
import { useAuth } from "./auth-provider";
import { SignOutButton } from "./sign-out-button";

export type OrgContextValue = {
  org: Organization;
  member: Member;
  can: (permission: Permission) => boolean;
};

const OrgContext = createContext<OrgContextValue | null>(null);

/**
 * Gate for every page under /o/[orgId]: requires sign-in and an *active*
 * membership in this parking, then provides the org and the user's role.
 */
export function OrgProvider({
  orgId,
  fallback,
  children,
}: {
  orgId: string;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const auth = useAuth();
  const router = useRouter();
  const [org, setOrg] = useState<Organization | null>(null);
  const [orgError, setOrgError] = useState(false);

  const member =
    auth.status === "signedIn" ? (auth.memberships?.find((m) => m.orgId === orgId) ?? null) : null;
  const isActiveMember = member?.status === "active";

  useEffect(() => {
    if (auth.status === "signedOut") {
      router.replace("/login");
    }
  }, [auth.status, router]);

  useEffect(() => {
    if (!isActiveMember) return;
    const { db } = getClientFirebase();
    return onSnapshot(
      doc(db, "organizations", orgId),
      (snap) => {
        setOrg(organizationFromSnap(snap));
        setOrgError(false);
      },
      () => setOrgError(true),
    );
  }, [orgId, isActiveMember]);

  if (auth.status !== "signedIn" || auth.memberships === null) return fallback;

  if (!member || !isActiveMember || orgError) {
    return <NoAccess disabled={member?.status === "disabled"} />;
  }
  if (!org) return fallback;

  const value: OrgContextValue = {
    org,
    member,
    can: (permission) => can(member.role, permission),
  };
  return <OrgContext value={value}>{children}</OrgContext>;
}

export function useOrg(): OrgContextValue {
  const ctx = use(OrgContext);
  if (!ctx) throw new Error("useOrg must be used inside <OrgProvider>");
  return ctx;
}

function NoAccess({ disabled }: { disabled: boolean }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <Logo className="text-xl" />
      <h1 className="text-2xl font-semibold tracking-tight">
        {disabled ? "Your account is disabled" : "No access to this parking"}
      </h1>
      <p className="text-muted">
        {disabled
          ? "Your admin has turned off your access. Contact them if you think this is a mistake."
          : "This parking doesn't exist, or you are not one of its members."}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <ButtonLink href="/start" variant="secondary">
          Go to my parking
        </ButtonLink>
        <SignOutButton />
      </div>
    </main>
  );
}
