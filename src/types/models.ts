import type { Role } from "@/lib/auth/roles";

/**
 * Firestore document shapes. Paths are documented in docs/PLAN.md §5.3.
 *
 * Conventions:
 * - Money is an integer in the org's smallest currency unit (UGX has no cents).
 * - Timestamps are Firestore server timestamps; typed here as `Date | null`
 *   (null while a pending offline write has not reached the server yet).
 * - All business data lives under `organizations/{orgId}` for tenant isolation.
 */

export type MemberStatus = "active" | "disabled";

export interface OrganizationSettings {
  /** ISO 4217, e.g. "UGX". */
  currency: string;
  /** IANA time zone, e.g. "Africa/Kampala". Used for day/night rate windows. */
  timezone: string;
  /** Allow releasing a bike with an unpaid balance (always needs admin approval). */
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
  createdAt: Date | null;
  updatedAt: Date | null;
}

/**
 * `organizations/{orgId}/members/{uid}` — the list of admins and staff of a
 * parking and their roles. This collection decides who can do what.
 */
export interface Member {
  uid: string;
  orgId: string;
  role: Role;
  status: MemberStatus;
  displayName: string;
  /** Real email for admins; null for phone-login staff. */
  email: string | null;
  /** International digits, e.g. "256772123456". */
  phone: string | null;
  /** How this person signs in. */
  loginType: "email" | "phone";
  /** Branches this member works at. Admins implicitly have all. */
  branchIds: string[];
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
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
  createdAt: Date | null;
}

/** `organizations/{orgId}/auditLogs/{logId}` — create-only, never edited. */
export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetPath: string | null;
  details: Record<string, unknown>;
  at: Date | null;
}

export const VEHICLE_CATEGORIES = ["motorcycle", "tuktuk", "bicycle", "car"] as const;
export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export const VEHICLE_LABELS: Record<VehicleCategory, string> = {
  motorcycle: "Boda boda (motorcycle)",
  tuktuk: "Tuk-tuk",
  bicycle: "Bicycle",
  car: "Car",
};

/** When the rider normally pays. Staff can still choose per bike. */
export type PayTiming = "checkin" | "checkout";

/**
 * `organizations/{orgId}/rates/{category}` — one price plan per vehicle type.
 * A copy is stored on each parking session, so changing prices never changes
 * what past or current bikes owe.
 */
export interface Rate {
  category: VehicleCategory;
  /** Whether this vehicle type is accepted. */
  active: boolean;
  nightAmount: number;
  dayAmount: number;
  /** "HH:MM" local time. */
  nightStart: string;
  nightEnd: string;
  graceMinutes: number;
  payTiming: PayTiming;
  updatedAt: Date | null;
  updatedBy: string;
}

/**
 * `organizations/{orgId}/customers/{customerId}` — a rider.
 * The national ID number is NOT here: it lives in
 * `customers/{customerId}/private/kyc`, readable only by admins and managers.
 */
export interface Customer {
  id: string;
  name: string;
  /** International digits, e.g. "256772123456". */
  phone: string;
  altPhone: string | null;
  nextOfKinName: string | null;
  nextOfKinPhone: string | null;
  /** Boda stage or SACCO the rider belongs to. */
  stage: string | null;
  notes: string | null;
  /** What the rider owes (positive) — changed only by payments, never edited directly. */
  balance: number;
  createdAt: Date | null;
  createdBy: string;
  updatedAt: Date | null;
}

export interface Watchlist {
  flagged: boolean;
  reason: string | null;
  by: string | null;
  at: Date | null;
}

/** `organizations/{orgId}/motorcycles/{plateKey}` — document ID is the normalised plate. */
export interface Motorcycle {
  plateKey: string;
  /** Display form, e.g. "UEK 123A". */
  plate: string;
  category: VehicleCategory;
  make: string | null;
  model: string | null;
  colour: string | null;
  chassisNo: string | null;
  engineNo: string | null;
  /** The bike's owner when it isn't the rider (common for "weekly" bikes). */
  ownerName: string | null;
  ownerPhone: string | null;
  /** Riders allowed to bring and collect this bike. */
  riderIds: string[];
  watchlist: Watchlist;
  createdAt: Date | null;
  createdBy: string;
  updatedAt: Date | null;
}
