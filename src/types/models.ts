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
  /** Storage path of the rider's photo (shown at release to confirm identity). */
  photoPath: string | null;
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
  /** The open parking session while the bike is inside; null otherwise. */
  parkedSessionId: string | null;
  /** Storage path of the bike's photo. */
  photoPath: string | null;
  createdAt: Date | null;
  createdBy: string;
  updatedAt: Date | null;
}

export const BELONGINGS = [
  "helmet",
  "second helmet",
  "reflector jacket",
  "raincoat",
  "bag",
  "phone charger",
] as const;

export const PAYMENT_METHODS = ["cash", "mtn", "airtel"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mtn: "MTN MoMo",
  airtel: "Airtel Money",
};

/**
 * parked → released (paid in full) · parked → pending_approval (credit or void
 * requested) → released (credit approved) | void (void approved) | parked (rejected).
 */
export type SessionStatus = "parked" | "pending_approval" | "released" | "void";

/** Price plan copied onto a session at check-in, so later price changes don't affect it. */
export type RateSnapshot = {
  category: VehicleCategory;
  nightAmount: number;
  dayAmount: number;
  nightStart: string;
  nightEnd: string;
  graceMinutes: number;
};

/** `organizations/{orgId}/sessions/{sessionId}` — one stay of one bike. */
export interface ParkingSession {
  id: string;
  /** Written on the paper slip, e.g. "K-0042" (or "K-X7Q2" if issued offline). */
  ticketNo: string;
  offlineTicket: boolean;
  branchId: string;
  plateKey: string;
  plate: string;
  category: VehicleCategory;
  customerId: string;
  customerName: string;
  customerPhone: string;
  rate: RateSnapshot;
  timeZone: string;
  belongings: string[];
  belongingsNote: string | null;
  /** Storage paths of condition photos taken at check-in (max 3). */
  photos: string[];
  flaggedAtCheckIn: boolean;
  status: SessionStatus;
  checkInAt: Date | null;
  checkInBy: string;
  checkInByName: string;
  checkOutAt: Date | null;
  checkOutBy: string | null;
  checkOutByName: string | null;
  /** Final fee, set at release. */
  fee: number | null;
  amountPaid: number;
  /** Unpaid amount released on credit (added to the rider's debt). */
  creditAmount: number | null;
  /** The approval request while status is "pending_approval". */
  pendingApprovalId: string | null;
  belongingsReturned: boolean | null;
}

/** `organizations/{orgId}/payments/{paymentId}` — append-only money record. */
export interface Payment {
  id: string;
  /** null for debt payments. */
  sessionId: string | null;
  branchId: string;
  plateKey: string;
  customerId: string;
  amount: number;
  method: PaymentMethod;
  /** Mobile-money transaction ID. */
  reference: string | null;
  /** checkin/checkout: parking fee; debt: paying off what the rider owes. */
  stage: "checkin" | "checkout" | "debt";
  /** The receiver's open shift — every shilling belongs to a shift. */
  shiftId: string;
  receivedBy: string;
  receivedByName: string;
  at: Date | null;
}

/** `organizations/{orgId}/shifts/{shiftId}` — one staff member's working period. */
export interface Shift {
  id: string;
  staffId: string;
  staffName: string;
  branchId: string;
  status: "open" | "closed";
  openedAt: Date | null;
  /** Cash in the till at the start. */
  openingFloat: number;
  closedAt: Date | null;
  /** openingFloat + cash taken. */
  expectedCash: number | null;
  /** MTN + Airtel taken. */
  expectedMobile: number | null;
  /** Expenses paid from the till during the shift. */
  tillExpenses: number | null;
  countedCash: number | null;
  /** countedCash − expectedCash (negative = short). */
  cashVariance: number | null;
  closeNote: string | null;
}

export type ApprovalKind = "credit" | "void";
export type ApprovalStatus = "pending" | "approved" | "rejected";

/** `organizations/{orgId}/approvals/{id}` — a request staff send to the admin. */
export interface Approval {
  id: string;
  kind: ApprovalKind;
  status: ApprovalStatus;
  sessionId: string;
  ticketNo: string;
  plateKey: string;
  plate: string;
  customerId: string;
  customerName: string;
  /** Credit: the unpaid amount at the time of the request. */
  amount: number;
  reason: string;
  requestedBy: string;
  requestedByName: string;
  requestedAt: Date | null;
  decidedBy: string | null;
  decidedByName: string | null;
  decidedAt: Date | null;
}

export const EXPENSE_CATEGORIES = [
  "rent",
  "wages",
  "security",
  "electricity",
  "fees",
  "repairs",
  "cleaning",
  "transport",
  "airtime",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  rent: "Rent",
  wages: "Wages / salaries",
  security: "Security / guard",
  electricity: "Electricity / lighting",
  fees: "KCCA / municipal fees",
  repairs: "Repairs",
  cleaning: "Cleaning",
  transport: "Transport",
  airtime: "Airtime / data",
  other: "Other",
};

/**
 * `organizations/{orgId}/expenses/{id}` — append-only.
 * "till": paid from the gate cash by whoever is on shift (reduces expected cash).
 * "owner": paid by the owner outside the till (admins/managers record these).
 */
export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  paidFrom: "till" | "owner";
  shiftId: string | null;
  branchId: string;
  recordedBy: string;
  recordedByName: string;
  at: Date | null;
}
