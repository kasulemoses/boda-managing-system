/**
 * Roles and permissions — shared by server code and UI.
 *
 * The UI uses `can()` only to hide things; the real enforcement happens in
 * Firestore Security Rules and in server code (see `src/lib/auth/dal.ts`).
 */

export const ROLES = ["owner", "manager", "attendant"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  attendant: "Attendant",
};

export const PERMISSIONS = {
  /** Check bikes in/out, take payments, register riders & bikes. */
  "parking.operate": ["owner", "manager", "attendant"],
  /** Open/close own shift and cash-up. */
  "shift.own": ["owner", "manager", "attendant"],
  /** See business-wide money totals and reports. */
  "reports.view": ["owner", "manager"],
  /** Approve voids, refunds, discounts above limit, release on credit. */
  "approvals.decide": ["owner"],
  /** Edit prices / rate plans. */
  "rates.manage": ["owner"],
  /** Invite, deactivate and change roles of staff. */
  "staff.manage": ["owner"],
  /** Organisation & branch settings. */
  "org.settings": ["owner"],
  /** Read the audit log. */
  "audit.view": ["owner", "manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
