"use server";

import { FieldValue } from "firebase-admin/firestore";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { adminDb } from "@/lib/firebase/admin";
import { createOrganizationSchema, ticketPrefixFor } from "@/lib/validation/organization";

export type OnboardingState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

/**
 * Creates a new parking organisation with the signed-in user as Owner,
 * a first branch, and an audit entry — all in one transaction.
 */
export async function createOrganization(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const user = await requireUser();

  const parsed = createOrganizationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const input = parsed.data;

  const db = adminDb();
  const userRef = db.collection("users").doc(user.uid);
  const orgRef = db.collection("organizations").doc();
  const memberRef = orgRef.collection("members").doc(user.uid);
  const branchRef = orgRef.collection("branches").doc();
  const auditRef = orgRef.collection("auditLogs").doc();
  const now = FieldValue.serverTimestamp();

  try {
    await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      // Phase 0: one organisation per owner account (multi-org comes later).
      if ((userSnap.data()?.orgIds ?? []).length > 0) {
        throw new Error("ALREADY_HAS_ORG");
      }

      tx.set(orgRef, {
        name: input.orgName,
        phone: input.phone || null,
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

      tx.set(memberRef, {
        uid: user.uid,
        role: "owner",
        status: "active",
        displayName: input.ownerName,
        email: user.email,
        phone: input.phone || null,
        branchIds: [branchRef.id],
        joinedAt: now,
      });

      tx.set(branchRef, {
        name: input.branchName,
        location: input.location || null,
        capacity: null,
        ticketPrefix: ticketPrefixFor(input.branchName),
        active: true,
        createdAt: now,
      });

      tx.set(
        userRef,
        {
          uid: user.uid,
          displayName: input.ownerName,
          email: user.email,
          phone: input.phone || null,
          orgIds: FieldValue.arrayUnion(orgRef.id),
          defaultOrgId: orgRef.id,
          ...(userSnap.exists ? {} : { createdAt: now }),
        },
        { merge: true },
      );

      tx.set(auditRef, {
        actorId: user.uid,
        actorName: input.ownerName,
        action: "organization.created",
        targetPath: orgRef.path,
        details: { orgName: input.orgName, branchName: input.branchName },
        at: now,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ALREADY_HAS_ORG") {
      const existing = (await userRef.get()).data()?.defaultOrgId;
      if (existing) redirect(`/o/${existing}/dashboard`);
    }
    console.error("createOrganization failed", error);
    return { error: "Could not create your parking. Please try again." };
  }

  redirect(`/o/${orgRef.id}/dashboard`);
}
