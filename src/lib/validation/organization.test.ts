import { describe, expect, it } from "vitest";
import { createOrganizationSchema, phoneSchema, ticketPrefixFor } from "./organization";

describe("phoneSchema", () => {
  it.each(["0772 123 456", "+256772123456", "256772123456", "0701-234-567"])(
    "accepts %s",
    (input) => {
      expect(phoneSchema.safeParse(input).success).toBe(true);
    },
  );

  it("strips spaces and dashes", () => {
    expect(phoneSchema.parse("0772 123-456")).toBe("0772123456");
  });

  it.each(["123", "07721234", "phone"])("rejects %s", (input) => {
    expect(phoneSchema.safeParse(input).success).toBe(false);
  });
});

describe("createOrganizationSchema", () => {
  const valid = { orgName: "Kasule Parking", branchName: "Kireka", ownerName: "Moses" };

  it("applies Uganda defaults", () => {
    const parsed = createOrganizationSchema.parse(valid);
    expect(parsed.currency).toBe("UGX");
    expect(parsed.timezone).toBe("Africa/Kampala");
    expect(parsed.phone).toBe("");
  });

  it("requires a parking name", () => {
    expect(createOrganizationSchema.safeParse({ ...valid, orgName: " " }).success).toBe(false);
  });
});

describe("ticketPrefixFor", () => {
  it("uses the first letter of the branch name", () => {
    expect(ticketPrefixFor("kireka stage")).toBe("K");
    expect(ticketPrefixFor("  2nd Street")).toBe("N");
    expect(ticketPrefixFor("123")).toBe("A");
  });
});
