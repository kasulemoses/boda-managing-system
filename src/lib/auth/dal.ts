import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import type { Member, Organization } from "@/types/models";
import { can, isRole, type Permission } from "./roles";
import { SESSION_COOKIE } from "./session-constants";

/**
 * Data Access Layer: the single place server code learns who the user is
 * and what they may do. Every Server Action / Route Handler must call one of
 * these — never trust the client.
 */

export type SessionUser = {
  uid: string;
  email: string | null;
  name: string | null;
};

/** Verifies the session cookie (including revocation). Deduped per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Verification checks expiry against the clock, so it must run per request.
  await connection();
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  try {
    const decoded = await adminAuth().verifySessionCookie(cookie, true);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: (decoded.name as string | undefined) ?? null,
    };
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export type OrgContext = {
  user: SessionUser;
  org: Organization;
  member: Member;
};

const loadOrgContext = cache(async (orgId: string, uid: string) => {
  const db = adminDb();
  const orgRef = db.collection("organizations").doc(orgId);
  const [orgSnap, memberSnap] = await Promise.all([
    orgRef.get(),
    orgRef.collection("members").doc(uid).get(),
  ]);
  if (!orgSnap.exists || !memberSnap.exists) return null;

  const memberData = memberSnap.data()!;
  if (!isRole(memberData.role) || memberData.status !== "active") return null;

  const orgData = orgSnap.data()!;
  const org: Organization = {
    id: orgSnap.id,
    name: orgData.name,
    phone: orgData.phone ?? null,
    plan: orgData.plan ?? "free",
    settings: orgData.settings,
    createdBy: orgData.createdBy,
    createdAt: orgData.createdAt?.toDate?.() ?? new Date(0),
    updatedAt: orgData.updatedAt?.toDate?.() ?? new Date(0),
  };
  const member: Member = {
    uid,
    role: memberData.role,
    status: memberData.status,
    displayName: memberData.displayName ?? "",
    email: memberData.email ?? null,
    phone: memberData.phone ?? null,
    branchIds: memberData.branchIds ?? [],
    joinedAt: memberData.joinedAt?.toDate?.() ?? new Date(0),
  };
  return { org, member };
});

/**
 * Ensures the signed-in user is an active member of `orgId` and, optionally,
 * holds `permission`. Non-members get a 404 so org IDs can't be probed.
 */
export async function requireOrgMember(
  orgId: string,
  permission?: Permission,
): Promise<OrgContext> {
  const user = await requireUser();
  const ctx = await loadOrgContext(orgId, user.uid);
  if (!ctx) notFound();
  if (permission && !can(ctx.member.role, permission)) notFound();
  return { user, ...ctx };
}

/** Where to send a user right after sign-in. */
export async function homePathFor(uid: string): Promise<string> {
  const snap = await adminDb().collection("users").doc(uid).get();
  const data = snap.data();
  const orgId: string | undefined = data?.defaultOrgId ?? data?.orgIds?.[0];
  return orgId ? `/o/${orgId}/dashboard` : "/onboarding";
}
