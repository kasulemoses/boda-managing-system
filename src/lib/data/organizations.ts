"use client";

import type { User } from "firebase/auth";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { normalizePhone } from "@/lib/auth/identity";
import { getClientFirebase } from "@/lib/firebase/client";
import { ticketPrefixFor, type CreateOrganizationInput } from "@/lib/validation/organization";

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
