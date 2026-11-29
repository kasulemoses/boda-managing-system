import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";

describe("formatMoney", () => {
  it("formats UGX without decimals", () => {
    expect(formatMoney(1500)).toBe("UGX 1,500");
    expect(formatMoney(0)).toBe("UGX 0");
  });
});

describe("formatDuration", () => {
  it("formats minutes, hours and days", async () => {
    const { formatDuration } = await import("./format");
    expect(formatDuration(50)).toBe("50m");
    expect(formatDuration(755)).toBe("12h 35m");
    expect(formatDuration(3000)).toBe("2d 2h");
    expect(formatDuration(-5)).toBe("0m");
  });
});
