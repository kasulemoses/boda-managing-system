import type { Permission } from "@/lib/auth/roles";

export type NavIconName =
  | "home"
  | "yard"
  | "checkin"
  | "customers"
  | "shift"
  | "expenses"
  | "reports"
  | "approvals"
  | "staff"
  | "settings";

export type NavItem = {
  segment: string;
  label: string;
  icon: NavIconName;
  permission: Permission;
  /** Highlighted primary action in the mobile bottom bar. */
  primary?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { segment: "dashboard", label: "Home", icon: "home", permission: "parking.operate" },
  { segment: "yard", label: "In yard", icon: "yard", permission: "parking.operate" },
  {
    segment: "check-in",
    label: "Bring in",
    icon: "checkin",
    permission: "parking.operate",
    primary: true,
  },
  { segment: "customers", label: "Riders", icon: "customers", permission: "parking.operate" },
  { segment: "shift", label: "My shift", icon: "shift", permission: "shift.own" },
  { segment: "expenses", label: "Expenses", icon: "expenses", permission: "shift.own" },
  { segment: "reports", label: "Reports", icon: "reports", permission: "reports.view" },
  { segment: "approvals", label: "Approvals", icon: "approvals", permission: "approvals.decide" },
  { segment: "staff", label: "Staff", icon: "staff", permission: "staff.manage" },
  { segment: "settings", label: "Settings", icon: "settings", permission: "org.settings" },
];
