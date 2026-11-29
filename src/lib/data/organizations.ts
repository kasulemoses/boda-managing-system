"use client";

import type { User } from "firebase/auth";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { normalizePhone } from "@/lib/auth/identity";
import { getClientFirebase } from "@/lib/firebase/client";
import {
  ticketPrefixFor,
  type BranchInput,
  type CreateOrganizationInput,
  type OrgUpdateInput,
} from "@/lib/validation/organization";
import type { Organization } from "@/types/models";
import { commitWrite } from "./commit";

/**
 * Creates a parking (organisation) with the signed-in user as its Admin, the
 * first branch, the user's profile and an audit entry — in one atomic batch.
 * Firestore rules only accept this when the creator makes themselves the
 * Admin of a brand-new organisation (see firestore.rules).
 */
export async function createOrganization(user: User, input: CreateOrganizationInput) {
  const { db } = getClientFirebase();
  const orgRef = doc(collection(db, "organizations"));
  const memberRef = doc(db, "organizations", orgRef.id, "members", user.uid);
  const branchRef = doc(collection(db, "organizations", orgRef.id, "branches"));
  const auditRef = doc(collection(db, "organizations", orgRef.id, "auditLogs"));
  const userRef = doc(db, "users", user.uid);
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(orgRef, {
    name: input.orgName,
    phone,
    plan: "free",
    settings: {
      currency: input.currency,
      timezone: input.timezone,
      allowCreditRelease: true,
      receiptFooter: "Thank you for parking with us.",
    },
    createdBy: user.uid,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(memberRef, {
    uid: user.uid,
    orgId: orgRef.id,
    role: "admin",
    status: "active",
    displayName: input.ownerName,
    email: user.email,
    phone,
    loginType: "email",
    branchIds: [branchRef.id],
    createdBy: user.uid,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(branchRef, {
    name: input.branchName,
    location: input.location || null,
    capacity: null,
    ticketPrefix: ticketPrefixFor(input.branchName),
    active: true,
    createdAt: now,
  });
  batch.set(
    userRef,
    { displayName: input.ownerName, email: user.email, defaultOrgId: orgRef.id, updatedAt: now },
    { merge: true },
  );
  batch.set(auditRef, {
    actorId: user.uid,
    actorName: input.ownerName,
    action: "organization.created",
    targetPath: orgRef.path,
    details: { orgName: input.orgName, branchName: input.branchName },
    at: now,
  });

  await batch.commit();
  return orgRef.id;
}

type Actor = { uid: string; displayName: string };

function audit(orgId: string, actor: Actor, action: string, targetPath: string, details: object) {
  const { db } = getClientFirebase();
  return {
    ref: doc(collection(db, "organizations", orgId, "auditLogs")),
    data: {
      actorId: actor.uid,
      actorName: actor.displayName,
      action,
      targetPath,
      details,
      at: serverTimestamp(),
    },
  };
}

/** Edit the parking's name, phone and settings (admins only — enforced by rules). */
export async function updateOrganization(org: Organization, actor: Actor, input: OrgUpdateInput) {
  const { db } = getClientFirebase();
  const ref = doc(db, "organizations", org.id);
  const batch = writeBatch(db);
  batch.update(ref, {
    name: input.name,
    phone: input.phone ? normalizePhone(input.phone) : null,
    settings: {
      ...org.settings,
      receiptFooter: input.receiptFooter,
      allowCreditRelease: input.allowCreditRelease,
    },
    updatedAt: serverTimestamp(),
  });
  const log = audit(org.id, actor, "organization.updated", ref.path, { name: input.name });
  batch.set(log.ref, log.data);
  await commitWrite(batch);
}

/** Create a branch, or update one when `branchId` is given. */
export async function saveBranch(
  orgId: string,
  actor: Actor,
  input: BranchInput,
  branchId?: string,
) {
  const { db } = getClientFirebase();
  const batch = writeBatch(db);
  const ref = branchId
    ? doc(db, "organizations", orgId, "branches", branchId)
    : doc(collection(db, "organizations", orgId, "branches"));
  if (branchId) {
    batch.update(ref, { ...input, updatedAt: serverTimestamp() });
  } else {
    batch.set(ref, { ...input, active: true, createdAt: serverTimestamp() });
  }
  const log = audit(orgId, actor, branchId ? "branch.updated" : "branch.created", ref.path, {
    name: input.name,
  });
  batch.set(log.ref, log.data);
  await commitWrite(batch);
  return ref.id;
}

/** Switch a branch on or off (branches are never deleted). */
export async function setBranchActive(
  orgId: string,
  actor: Actor,
  branchId: string,
  active: boolean,
) {
  const { db } = getClientFirebase();
  const ref = doc(db, "organizations", orgId, "branches", branchId);
  const batch = writeBatch(db);
  batch.update(ref, { active, updatedAt: serverTimestamp() });
  const log = audit(orgId, actor, active ? "branch.activated" : "branch.deactivated", ref.path, {});
  batch.set(log.ref, log.data);
  await commitWrite(batch);
}
