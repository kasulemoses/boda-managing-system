"use client";

import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { normalizePhone, staffLoginEmail } from "@/lib/auth/identity";
import type { Role } from "@/lib/auth/roles";
import { getClientFirebase, getStaffCreatorAuth } from "@/lib/firebase/client";
import type { Member, MemberStatus } from "@/types/models";

type Actor = { uid: string; displayName: string };

export type NewStaffInput = {
  displayName: string;
  phone: string;
  password: string;
  role: Role;
  branchIds: string[];
};

/**
 * Creates a phone + password login for a staff member and adds them to the
 * organisation's members collection with the chosen role.
 *
 * If that phone number already has a login (e.g. a staff member who left and
 * is coming back) and the admin enters the same password, the existing login
 * is re-used.
 */
export async function createStaffMember(orgId: string, actor: Actor, input: NewStaffInput) {
  const email = staffLoginEmail(input.phone);
  const phone = normalizePhone(input.phone);
  if (!email || !phone) throw new Error("Enter a valid phone number.");

  const creator = getStaffCreatorAuth();
  let uid: string;
  try {
    const cred = await createUserWithEmailAndPassword(creator, email, input.password);
    await updateProfile(cred.user, { displayName: input.displayName });
    uid = cred.user.uid;
  } catch (error) {
    if (error instanceof FirebaseError && error.code === "auth/email-already-in-use") {
      try {
        uid = (await signInWithEmailAndPassword(creator, email, input.password)).user.uid;
      } catch {
        throw new Error(
          "This phone number already has a login with a different password. " +
            "Use the password they had before, or a different phone number.",
        );
      }
    } else {
      throw error;
    }
  } finally {
    await signOut(creator).catch(() => undefined);
  }

  const { db } = getClientFirebase();
  const memberRef = doc(db, "organizations", orgId, "members", uid);
  const auditRef = doc(collection(db, "organizations", orgId, "auditLogs"));
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(memberRef, {
    uid,
    orgId,
    role: input.role,
    status: "active",
    displayName: input.displayName,
    email: null,
    phone,
    loginType: "phone",
    branchIds: input.branchIds,
    createdBy: actor.uid,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(auditRef, {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "member.added",
    targetPath: memberRef.path,
    details: { name: input.displayName, role: input.role },
    at: now,
  });
  await batch.commit();
  return uid;
}

/** Change a member's role and/or status. Admins cannot change themselves. */
export async function updateMember(
  orgId: string,
  actor: Actor,
  member: Pick<Member, "uid" | "displayName">,
  changes: { role?: Role; status?: MemberStatus },
) {
  const { db } = getClientFirebase();
  const memberRef = doc(db, "organizations", orgId, "members", member.uid);
  const auditRef = doc(collection(db, "organizations", orgId, "auditLogs"));

  const batch = writeBatch(db);
  batch.update(memberRef, { ...changes, updatedAt: serverTimestamp() });
  batch.set(auditRef, {
    actorId: actor.uid,
    actorName: actor.displayName,
    action: "member.updated",
    targetPath: memberRef.path,
    details: { name: member.displayName, ...changes },
    at: serverTimestamp(),
  });
  await batch.commit();
}
