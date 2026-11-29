import { describe, expect, it } from "vitest";
import { calculateFee, describeFee, type RatePlan } from "./fee";
import { formatTimeOfDay, parseTimeOfDay, zonedInstant } from "./time";

const TZ = "Africa/Kampala"; // UTC+3, no daylight saving

/** Kampala wall-clock time → instant. Day 1 = 1 Dec 2026. */
const at = (day: number, hhmm: string) =>
  zonedInstant({ year: 2026, month: 12, day }, parseTimeOfDay(hhmm), TZ);

const plan: RatePlan = {
  nightAmount: 1000,
  dayAmount: 500,
  nightStart: "19:00",
  nightEnd: "07:00",
  graceMinutes: 15,
};

const fee = (inDay: number, inTime: string, outDay: number, outTime: string, p = plan) =>
  calculateFee({
    checkIn: at(inDay, inTime),
    checkOut: at(outDay, outTime),
    plan: p,
    timeZone: TZ,
  });

describe("time helpers", () => {
  it("converts Kampala wall-clock time to the right instant", () => {
    expect(at(1, "19:00").toISOString()).toBe("2026-12-01T16:00:00.000Z");
    expect(at(2, "00:30").toISOString()).toBe("2026-12-01T21:30:00.000Z");
  });

  it("parses and formats HH:MM", () => {
    expect(parseTimeOfDay("07:05")).toBe(425);
    expect(formatTimeOfDay(1140)).toBe("19:00");
    expect(() => parseTimeOfDay("7pm")).toThrow();
    expect(() => parseTimeOfDay("24:00")).toThrow();
  });
});

describe("calculateFee — day/night pricing", () => {
  it("one ordinary night", () => {
    const r = fee(1, "20:00", 2, "06:30");
    expect(r.total).toBe(1000);
    expect(describeFee(r)).toBe("1 night");
  });

  it("night then collected mid-morning = night + day", () => {
    const r = fee(1, "20:00", 2, "10:00");
    expect(r.total).toBe(1500);
    expect(describeFee(r)).toBe("1 night + 1 day");
  });

  it("collected within the grace period after night ends = night only", () => {
    expect(fee(1, "20:00", 2, "07:15").total).toBe(1000);
    expect(fee(1, "20:00", 2, "07:16").total).toBe(1500);
  });

  it("arriving just before night starts counts as night only", () => {
    const r = fee(1, "18:50", 2, "06:00");
    expect(r.total).toBe(1000);
    expect(r.lines.find((l) => l.kind === "day")?.reason).toBe("grace");
  });

  it("daytime only", () => {
    expect(fee(1, "09:00", 1, "17:00").total).toBe(500);
  });

  it("day into night = day + night", () => {
    expect(fee(1, "10:00", 1, "21:00").total).toBe(1500);
  });

  it("two full nights with the day between", () => {
    const r = fee(1, "20:00", 3, "06:00");
    expect(describeFee(r)).toBe("2 nights + 1 day");
    expect(r.total).toBe(2500);
  });

  it("a very short stay still pays the minimum (the window it arrived in)", () => {
    expect(fee(1, "12:00", 1, "12:05").total).toBe(500);
    expect(fee(1, "22:00", 1, "22:01").total).toBe(1000);
    expect(fee(1, "12:00", 1, "12:00").total).toBe(500);
  });

  it("free daytime parking when the day price is 0", () => {
    const freeDay = { ...plan, dayAmount: 0 };
    expect(fee(1, "20:00", 2, "12:00", freeDay).total).toBe(1000);
    expect(fee(1, "09:00", 1, "12:00", freeDay).total).toBe(0);
  });

  it("supports a night window that does not cross midnight", () => {
    const earlyNight = { ...plan, nightStart: "00:00", nightEnd: "06:00" };
    expect(fee(1, "23:00", 2, "05:00", earlyNight).total).toBe(1500); // day(23-24) + night
    expect(fee(1, "00:30", 1, "05:30", earlyNight).total).toBe(1000);
  });

  it("grace 0 charges every window touched", () => {
    const strict = { ...plan, graceMinutes: 0 };
    expect(fee(1, "18:59", 2, "07:01", strict).total).toBe(2000); // day + night + day
  });

  it("long stays (abandoned bikes) keep counting", () => {
    const r = fee(1, "20:00", 11, "06:00");
    expect(r.nightsCharged).toBe(10);
    expect(r.daysCharged).toBe(9);
    expect(r.total).toBe(10 * 1000 + 9 * 500);
  });

  it("reports total minutes parked", () => {
    expect(fee(1, "20:00", 2, "06:30").minutesParked).toBe(630);
  });

  it("rejects check-out before check-in and invalid plans", () => {
    expect(() => fee(2, "06:00", 1, "20:00")).toThrow(/before check-in/);
    expect(() => fee(1, "20:00", 2, "06:00", { ...plan, nightEnd: "19:00" })).toThrow();
    expect(() => fee(1, "20:00", 2, "06:00", { ...plan, nightAmount: -1 })).toThrow();
    expect(() => fee(1, "20:00", 2, "06:00", { ...plan, dayAmount: 1.5 })).toThrow();
  });
});
