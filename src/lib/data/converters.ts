import type { DocumentData, DocumentSnapshot } from "firebase/firestore";
import { isRole } from "@/lib/auth/roles";
import type { Branch, Member, Organization } from "@/types/models";

type TimestampLike = { toDate: () => Date } | null | undefined;

export function toDate(value: unknown): Date | null {
  const ts = value as TimestampLike;
  return ts && typeof ts.toDate === "function" ? ts.toDate() : null;
}

export function memberFromData(data: DocumentData): Member | null {
  if (!isRole(data.role) || typeof data.uid !== "string" || typeof data.orgId !== "string") {
    return null;
  }
  return {
    uid: data.uid,
    orgId: data.orgId,
    role: data.role,
    status: data.status === "active" ? "active" : "disabled",
    displayName: data.displayName ?? "",
    email: data.email ?? null,
    phone: data.phone ?? null,
    loginType: data.loginType === "phone" ? "phone" : "email",
    branchIds: Array.isArray(data.branchIds) ? data.branchIds : [],
    createdBy: data.createdBy ?? "",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function organizationFromSnap(snap: DocumentSnapshot): Organization | null {
  const data = snap.data();
  if (!data) return null;
  return {
    id: snap.id,
    name: data.name ?? "",
    phone: data.phone ?? null,
    plan: "free",
    settings: {
      currency: data.settings?.currency ?? "UGX",
      timezone: data.settings?.timezone ?? "Africa/Kampala",
      allowCreditRelease: data.settings?.allowCreditRelease ?? true,
      receiptFooter: data.settings?.receiptFooter ?? "",
    },
    createdBy: data.createdBy ?? "",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function branchFromSnap(snap: DocumentSnapshot): Branch | null {
  const data = snap.data();
  if (!data) return null;
  return {
    id: snap.id,
    name: data.name ?? "",
    location: data.location ?? null,
    capacity: data.capacity ?? null,
    ticketPrefix: data.ticketPrefix ?? "A",
    active: data.active !== false,
    createdAt: toDate(data.createdAt),
  };
}
