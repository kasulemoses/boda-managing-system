import { describe, expect, it } from "vitest";
import { parseTimeOfDay, zonedInstant } from "@/lib/pricing/time";
import type { Expense, ParkingSession, Payment, Shift } from "@/types/models";
import { buildReport, customRange, rangeFor, toCsv } from "./reports";

const TZ = "Africa/Kampala";
const at = (day: number, hhmm: string, month = 12) =>
  zonedInstant({ year: 2026, month, day }, parseTimeOfDay(hhmm), TZ);

describe("rangeFor", () => {
  const now = at(3, "10:00"); // Thursday 3 Dec 2026

  it("today and yesterday are Kampala calendar days", () => {
    expect(rangeFor("today", now, TZ)).toEqual({ start: at(3, "00:00"), end: at(4, "00:00") });
    expect(rangeFor("yesterday", now, TZ)).toEqual({ start: at(2, "00:00"), end: at(3, "00:00") });
  });

  it("weeks start on Monday", () => {
    expect(rangeFor("thisWeek", now, TZ).start).toEqual(at(30, "00:00", 11)); // Mon 30 Nov
  });

  it("this month and last month (including year rollover)", () => {
    expect(rangeFor("thisMonth", now, TZ).start).toEqual(at(1, "00:00"));
    expect(rangeFor("lastMonth", now, TZ)).toEqual({
      start: at(1, "00:00", 11),
      end: at(1, "00:00"),
    });
    const jan = zonedInstant({ year: 2027, month: 1, day: 15 }, 600, TZ);
    expect(rangeFor("lastMonth", jan, TZ).start).toEqual(at(1, "00:00"));
  });

  it("custom ranges include the end day; reversed ranges are invalid", () => {
    expect(customRange("2026-12-01", "2026-12-02", TZ)).toEqual({
      start: at(1, "00:00"),
      end: at(3, "00:00"),
    });
    expect(customRange("2026-12-05", "2026-12-01", TZ)).toBeNull();
    expect(customRange("bad", "2026-12-01", TZ)).toBeNull();
  });
});

describe("buildReport", () => {
  const payment = (o: Partial<Payment>): Payment => ({
    id: Math.random().toString(),
    sessionId: "s",
    branchId: "b",
    plateKey: "UEK123A",
    customerId: "c",
    amount: 1000,
    method: "cash",
    reference: null,
    stage: "checkout",
    shiftId: "sh",
    receivedBy: "u1",
    receivedByName: "Peter",
    at: at(1, "08:00"),
    ...o,
  });
  const expense = (o: Partial<Expense>): Expense => ({
    id: Math.random().toString(),
    category: "cleaning",
    amount: 500,
    note: null,
    paidFrom: "till",
    shiftId: "sh",
    branchId: "b",
    recordedBy: "u1",
    recordedByName: "Peter",
    at: at(1, "09:00"),
    ...o,
  });
  const session = (o: Partial<ParkingSession>): ParkingSession =>
    ({
      id: Math.random().toString(),
      status: "released",
      checkInAt: at(1, "20:00"),
      checkOutAt: at(2, "07:00"),
      creditAmount: null,
      ...o,
    }) as ParkingSession;

  const range = { start: at(1, "00:00"), end: at(3, "00:00") };
  const report = buildReport({
    range,
    timeZone: TZ,
    payments: [
      payment({}),
      payment({
        method: "mtn",
        amount: 1500,
        at: at(2, "07:00"),
        receivedBy: "u2",
        receivedByName: "Sarah",
      }),
      payment({ stage: "debt", amount: 400 }),
      payment({ amount: 9999, at: at(5, "08:00") }), // outside range
    ],
    expenses: [
      expense({}),
      expense({
        category: "rent",
        amount: 3000,
        paidFrom: "owner",
        shiftId: null,
        at: at(2, "12:00"),
      }),
    ],
    sessions: [
      session({}),
      session({ checkInAt: at(1, "21:00"), creditAmount: 1000 }),
      session({ status: "void", checkInAt: at(2, "10:00"), checkOutAt: at(2, "10:05") }),
      session({ status: "parked", checkInAt: at(2, "20:30"), checkOutAt: null }),
    ],
    shifts: [
      {
        staffId: "u1",
        staffName: "Peter",
        status: "closed",
        closedAt: at(1, "18:00"),
        cashVariance: -200,
      } as Shift,
      {
        staffId: "u1",
        staffName: "Peter",
        status: "closed",
        closedAt: at(2, "18:00"),
        cashVariance: -300,
      } as Shift,
      {
        staffId: "u2",
        staffName: "Sarah",
        status: "closed",
        closedAt: at(2, "18:00"),
        cashVariance: 100,
      } as Shift,
    ],
  });

  it("totals money in, by method and by kind", () => {
    expect(report.revenue).toBe(2900);
    expect(report.byMethod).toEqual({ cash: 1400, mtn: 1500, airtel: 0 });
    expect(report.parkingRevenue).toBe(2500);
    expect(report.debtCollected).toBe(400);
  });

  it("totals expenses and profit", () => {
    expect(report.expenses).toBe(3500);
    expect(report.tillExpenses).toBe(500);
    expect(report.ownerExpenses).toBe(3000);
    expect(report.expensesByCategory[0]).toEqual({ category: "rent", amount: 3000 });
    expect(report.profit).toBe(-600);
  });

  it("counts bikes, credit and voids", () => {
    expect(report.bikesIn).toBe(3); // the void is not counted
    expect(report.bikesOut).toBe(2);
    expect(report.creditGiven).toBe(1000);
    expect(report.voided).toBe(1);
  });

  it("builds one row per day and check-ins by hour", () => {
    expect(report.days.map((d) => d.key)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(report.days[0]).toMatchObject({ revenue: 1400, expenses: 500, bikesIn: 2 });
    expect(report.days[1]).toMatchObject({ revenue: 1500, expenses: 3000, bikesIn: 1 });
    expect(report.checkInsByHour[20]).toBe(2);
    expect(report.checkInsByHour[21]).toBe(1);
  });

  it("ranks staff takings and sums shortages (overs ignored)", () => {
    expect(report.staff[0]).toMatchObject({ name: "Sarah", revenue: 1500 });
    expect(report.shortages).toEqual([{ name: "Peter", amount: 500 }]);
    expect(report.shortageTotal).toBe(500);
  });
});

describe("toCsv", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(
      toCsv([
        ["a", 1, null],
        ['say "hi", ok', "x\ny", 2],
      ]),
    ).toBe('a,1,\r\n"say ""hi"", ok","x\ny",2');
  });
});
