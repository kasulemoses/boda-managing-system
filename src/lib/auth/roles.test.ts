import { describe, expect, it } from "vitest";
import { can, isRole, PERMISSIONS, ROLES } from "./roles";

describe("roles", () => {
  it("recognises valid roles only", () => {
    for (const role of ROLES) expect(isRole(role)).toBe(true);
    expect(isRole("owner")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it("lets every role operate the gate", () => {
    for (const role of ROLES) expect(can(role, "parking.operate")).toBe(true);
  });

  it("keeps money-critical powers with the admin", () => {
    expect(can("admin", "approvals.decide")).toBe(true);
    expect(can("manager", "approvals.decide")).toBe(false);
    expect(can("staff", "approvals.decide")).toBe(false);
    expect(can("staff", "rates.manage")).toBe(false);
    expect(can("staff", "staff.manage")).toBe(false);
    expect(can("staff", "reports.view")).toBe(false);
  });

  it("denies everything without a role", () => {
    for (const permission of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) {
      expect(can(null, permission)).toBe(false);
    }
  });
});
