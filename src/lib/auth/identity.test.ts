import { describe, expect, it } from "vitest";
import {
  formatPhone,
  isStaffLoginEmail,
  loginEmailFor,
  normalizePhone,
  staffLoginEmail,
} from "./identity";

describe("normalizePhone", () => {
  it.each([
    ["0772 123 456", "256772123456"],
    ["0772-123-456", "256772123456"],
    ["+256772123456", "256772123456"],
    ["256772123456", "256772123456"],
    ["772123456", "256772123456"],
  ])("%s → %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "123", "07721234", "phone"])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("staff login identity", () => {
  it("maps any format of the same phone to the same login", () => {
    expect(staffLoginEmail("0772 123 456")).toBe(staffLoginEmail("+256772123456"));
    expect(isStaffLoginEmail(staffLoginEmail("0772123456"))).toBe(true);
  });

  it("uses real emails as-is and phones as staff logins", () => {
    expect(loginEmailFor(" Admin@Example.com ")).toBe("admin@example.com");
    expect(loginEmailFor("0772123456")).toBe("256772123456@staff.parkezzy.app");
    expect(loginEmailFor("not a phone")).toBeNull();
    expect(isStaffLoginEmail("admin@example.com")).toBe(false);
  });

  it("formats phones for display", () => {
    expect(formatPhone("256772123456")).toBe("0772 123 456");
    expect(formatPhone(null)).toBe("");
  });
});
