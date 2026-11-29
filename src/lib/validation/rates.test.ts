import { describe, expect, it } from "vitest";
import { DEFAULT_RATE, rateSchema } from "./rates";

const valid = { category: "motorcycle", ...DEFAULT_RATE };

describe("rateSchema", () => {
  it("accepts the defaults", () => {
    expect(rateSchema.safeParse(valid).success).toBe(true);
  });

  it("turns form strings into whole numbers", () => {
    const r = rateSchema.parse({ ...valid, nightAmount: "1500", graceMinutes: "10" });
    expect(r.nightAmount).toBe(1500);
    expect(r.graceMinutes).toBe(10);
  });

  it.each([
    ["negative price", { nightAmount: -100 }],
    ["fractional price", { dayAmount: 10.5 }],
    ["bad time", { nightStart: "7pm" }],
    ["same start and end", { nightStart: "19:00", nightEnd: "19:00" }],
    ["grace too long", { graceMinutes: 500 }],
    ["unknown vehicle", { category: "lorry" }],
  ])("rejects %s", (_label, change) => {
    expect(rateSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});
