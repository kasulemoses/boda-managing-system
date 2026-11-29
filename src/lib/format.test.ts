import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";

describe("formatMoney", () => {
  it("formats UGX without decimals", () => {
    expect(formatMoney(1500)).toBe("UGX 1,500");
    expect(formatMoney(0)).toBe("UGX 0");
  });
});
