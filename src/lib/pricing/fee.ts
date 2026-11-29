import { addDays, localDateOf, parseTimeOfDay, zonedInstant, type LocalDate } from "./time";

/**
 * ParkEzzy fee engine — pure and deterministic, so it can be unit-tested and
 * re-run anywhere (gate phone, receipt, reports) with identical results.
 *
 * Model ("day/night" pricing, the common boda-parking scheme):
 * - The clock is split into alternating NIGHT windows (e.g. 19:00 → 07:00)
 *   and DAY windows (07:00 → 19:00), in the parking's local time zone.
 * - Each window the bike is parked in is charged once, at that window's flat
 *   price. So 20:00 → 06:30 is one night; 20:00 → 10:00 is one night + one day.
 * - Grace period: a window the bike only touches for `graceMinutes` or less is
 *   free (arrive 18:50 for a 19:00 night → night only; collect at 07:10 → no day).
 * - Minimum charge: the window the bike arrived in is always charged, even for
 *   a very short stay.
 */

export type RatePlan = {
  /** Flat price per night window, in the currency's smallest unit (UGX). */
  nightAmount: number;
  /** Flat price per day window. 0 = daytime parking is free. */
  dayAmount: number;
  /** Local time the night window starts, "HH:MM" 24-hour (e.g. "19:00"). */
  nightStart: string;
  /** Local time the night window ends (e.g. "07:00"). */
  nightEnd: string;
  /** Minutes inside a window that are not charged. */
  graceMinutes: number;
};

export type FeeLine = {
  kind: "night" | "day";
  /** Window boundaries (instants). */
  windowStart: Date;
  windowEnd: Date;
  /** Minutes the bike was parked inside this window. */
  minutesParked: number;
  charged: boolean;
  /** Why the window was free, if it was. */
  reason?: "grace";
  amount: number;
};

export type FeeResult = {
  total: number;
  minutesParked: number;
  /** Every window the stay touched, in time order. */
  lines: FeeLine[];
  nightsCharged: number;
  daysCharged: number;
};

type Window = { kind: "night" | "day"; start: Date; end: Date };

const MINUTE = 60_000;

function windowsForDate(
  date: LocalDate,
  nightStart: number,
  nightEnd: number,
  timeZone: string,
): Window[] {
  const at = (d: LocalDate, minutes: number) => zonedInstant(d, minutes, timeZone);
  const next = addDays(date, 1);
  if (nightStart > nightEnd) {
    // Night crosses midnight, e.g. 19:00 → 07:00.
    return [
      { kind: "day", start: at(date, nightEnd), end: at(date, nightStart) },
      { kind: "night", start: at(date, nightStart), end: at(next, nightEnd) },
    ];
  }
  // Night inside one calendar day, e.g. 00:00 → 06:00.
  return [
    { kind: "night", start: at(date, nightStart), end: at(date, nightEnd) },
    { kind: "day", start: at(date, nightEnd), end: at(next, nightStart) },
  ];
}

export function validateRatePlan(plan: RatePlan): void {
  const start = parseTimeOfDay(plan.nightStart);
  const end = parseTimeOfDay(plan.nightEnd);
  if (start === end) throw new Error("Night start and end must be different times");
  for (const [name, value] of [
    ["nightAmount", plan.nightAmount],
    ["dayAmount", plan.dayAmount],
    ["graceMinutes", plan.graceMinutes],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`${name} must be a whole number of 0 or more`);
    }
  }
}

export function calculateFee({
  checkIn,
  checkOut,
  plan,
  timeZone,
}: {
  checkIn: Date;
  checkOut: Date;
  plan: RatePlan;
  timeZone: string;
}): FeeResult {
  validateRatePlan(plan);
  if (checkOut.getTime() < checkIn.getTime()) {
    throw new Error("Check-out time is before check-in time");
  }

  const nightStart = parseTimeOfDay(plan.nightStart);
  const nightEnd = parseTimeOfDay(plan.nightEnd);

  // Build every window that could overlap the stay (one day of margin each side).
  const windows: Window[] = [];
  const last = addDays(localDateOf(checkOut, timeZone), 1);
  for (
    let d = addDays(localDateOf(checkIn, timeZone), -1);
    Date.UTC(d.year, d.month - 1, d.day) <= Date.UTC(last.year, last.month - 1, last.day);
    d = addDays(d, 1)
  ) {
    windows.push(...windowsForDate(d, nightStart, nightEnd, timeZone));
  }
  windows.sort((a, b) => a.start.getTime() - b.start.getTime());

  const inMs = checkIn.getTime();
  const outMs = checkOut.getTime();
  const lines: FeeLine[] = [];

  for (const w of windows) {
    const s = w.start.getTime();
    const e = w.end.getTime();
    const containsCheckIn = inMs >= s && inMs < e;
    const overlapMs = Math.max(0, Math.min(e, outMs) - Math.max(s, inMs));
    if (overlapMs <= 0 && !containsCheckIn) continue;

    const minutesParked = Math.round(overlapMs / MINUTE);
    const price = w.kind === "night" ? plan.nightAmount : plan.dayAmount;
    const charged = minutesParked > plan.graceMinutes;
    lines.push({
      kind: w.kind,
      windowStart: w.start,
      windowEnd: w.end,
      minutesParked,
      charged,
      reason: charged ? undefined : "grace",
      amount: charged ? price : 0,
    });
  }

  // Minimum charge: if every window fell inside the grace period, charge the
  // window the bike arrived in.
  if (!lines.some((l) => l.charged)) {
    const arrival = lines.find(
      (l) => inMs >= l.windowStart.getTime() && inMs < l.windowEnd.getTime(),
    );
    if (arrival) {
      arrival.charged = true;
      arrival.reason = undefined;
      arrival.amount = arrival.kind === "night" ? plan.nightAmount : plan.dayAmount;
    }
  }

  const charged = lines.filter((l) => l.charged);
  return {
    total: charged.reduce((sum, l) => sum + l.amount, 0),
    minutesParked: Math.round((outMs - inMs) / MINUTE),
    lines,
    nightsCharged: charged.filter((l) => l.kind === "night").length,
    daysCharged: charged.filter((l) => l.kind === "day").length,
  };
}

/** Human summary, e.g. "1 night + 1 day". */
export function describeFee(result: FeeResult): string {
  const parts: string[] = [];
  if (result.nightsCharged) {
    parts.push(`${result.nightsCharged} night${result.nightsCharged > 1 ? "s" : ""}`);
  }
  if (result.daysCharged) {
    parts.push(`${result.daysCharged} day${result.daysCharged > 1 ? "s" : ""}`);
  }
  return parts.join(" + ") || "No charge";
}
