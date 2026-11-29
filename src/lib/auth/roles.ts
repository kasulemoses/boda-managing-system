/**
 * Roles and permissions — shared by the whole app.
 *
 * The UI uses `can()` to show/hide things. The real enforcement is in
 * `firestore.rules`, which every read/write passes through (the app talks to
 * Firestore directly from the browser — there is no backend server).
 * Keep the two in sync when changing permissions.
 */

export const ROLES = ["admin", "manager", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  manager: "Manager",
  staff: "Staff",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Full control: prices, staff, settings, approvals and all reports.",
  manager: "Runs the gate and sees reports. Cannot change prices or staff.",
  staff: "Brings bikes in and out and takes payments. Cannot delete or see totals.",
};

export const PERMISSIONS = {
  /** Check bikes in/out, take payments, register riders & bikes. */
  "parking.operate": ["admin", "manager", "staff"],
  /** Open/close own shift and cash-up. */
  "shift.own": ["admin", "manager", "staff"],
  /** See business-wide money totals and reports. */
  "reports.view": ["admin", "manager"],
  /** Approve voids, refunds, discounts above limit, release on credit. */
  "approvals.decide": ["admin"],
  /** Edit prices / rate plans. */
  "rates.manage": ["admin"],
  /** Add staff, change roles, disable accounts. */
  "staff.manage": ["admin"],
  /** Organisation & branch settings. */
  "org.settings": ["admin"],
  /** See riders' national ID numbers. */
  "kyc.view": ["admin", "manager"],
  /** Flag or clear a bike on the watchlist (stolen, banned, unpaid…). */
  "watchlist.manage": ["admin", "manager"],
  /** Read the audit log. */
  "audit.view": ["admin", "manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
