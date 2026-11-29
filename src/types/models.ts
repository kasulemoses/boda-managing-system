import type { Role } from "@/lib/auth/roles";

/**
 * Firestore document shapes. Paths are documented in docs/PLAN.md §5.3.
 *
 * Conventions:
 * - Money is an integer in the org's smallest currency unit (UGX has no cents).
 * - Timestamps are Firestore server timestamps; typed here as `Date` after conversion.
 * - All business data lives under `organizations/{orgId}` for tenant isolation.
 */

export type MemberStatus = "active" | "disabled";

/** `users/{uid}` — written by the server only. */
export interface UserProfile {
  uid: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  orgIds: string[];
  defaultOrgId: string | null;
  createdAt: Date;
}

export interface OrganizationSettings {
  /** ISO 4217, e.g. "UGX". */
  currency: string;
  /** IANA time zone, e.g. "Africa/Kampala". Used for day/night rate windows. */
  timezone: string;
  /** Allow releasing a bike with an unpaid balance (always needs owner approval). */
  allowCreditRelease: boolean;
  receiptFooter: string;
}

/** `organizations/{orgId}` */
export interface Organization {
  id: string;
  name: string;
  phone: string | null;
  plan: "free";
  settings: OrganizationSettings;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** `organizations/{orgId}/members/{uid}` — written by the server only. */
export interface Member {
  uid: string;
  role: Role;
  status: MemberStatus;
  displayName: string;
  email: string | null;
  phone: string | null;
  /** Branches this member may work at. Owners implicitly have all. */
  branchIds: string[];
  joinedAt: Date;
}

/** `organizations/{orgId}/branches/{branchId}` */
export interface Branch {
  id: string;
  name: string;
  location: string | null;
  /** Max bikes the yard can hold; null = not tracked. */
  capacity: number | null;
  /** Prefix for ticket numbers, e.g. "A" → A-0142. */
  ticketPrefix: string;
  active: boolean;
  createdAt: Date;
}

/** `organizations/{orgId}/auditLogs/{logId}` — create-only, never edited. */
export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetPath: string | null;
  details: Record<string, unknown>;
  at: Date;
}
