import { addDays, localDateOf, localParts, zonedInstant, type LocalDate } from "@/lib/pricing/time";
import type {
  Expense,
  ExpenseCategory,
  ParkingSession,
  Payment,
  PaymentMethod,
  Shift,
} from "@/types/models";

/** A half-open time range [start, end). */
export type DateRange = { start: Date; end: Date };

export const RANGE_PRESETS = [
  "today",
  "yesterday",
  "thisWeek",
  "thisMonth",
  "lastMonth",
  "last30",
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  thisWeek: "This week",
  thisMonth: "This month",
  lastMonth: "Last month",
  last30: "Last 30 days",
};

const midnight = (d: LocalDate, tz: string) => zonedInstant(d, 0, tz);

/** Calendar ranges in the parking's time zone. Weeks start on Monday. */
export function rangeFor(preset: RangePreset, now: Date, tz: string): DateRange {
  const today = localDateOf(now, tz);
  const tomorrow = addDays(today, 1);
  switch (preset) {
    case "today":
      return { start: midnight(today, tz), end: midnight(tomorrow, tz) };
    case "yesterday":
      return { start: midnight(addDays(today, -1), tz), end: midnight(today, tz) };
    case "thisWeek": {
      const weekday = new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay();
      const sinceMonday = (weekday + 6) % 7;
      return { start: midnight(addDays(today, -sinceMonday), tz), end: midnight(tomorrow, tz) };
    }
    case "thisMonth":
      return {
        start: midnight({ ...today, day: 1 }, tz),
        end: midnight(tomorrow, tz),
      };
    case "lastMonth": {
      const firstThis = { ...today, day: 1 };
      const firstLast =
        today.month === 1
          ? { year: today.year - 1, month: 12, day: 1 }
          : { year: today.year, month: today.month - 1, day: 1 };
      return { start: midnight(firstLast, tz), end: midnight(firstThis, tz) };
    }
    case "last30":
      return { start: midnight(addDays(today, -29), tz), end: midnight(tomorrow, tz) };
  }
}

/** Custom range from two "YYYY-MM-DD" dates, inclusive of the end day. */
export function customRange(from: string, to: string, tz: string): DateRange | null {
  const parse = (v: string): LocalDate | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? { year: +m[1], month: +m[2], day: +m[3] } : null;
  };
  const a = parse(from);
  const b = parse(to);
  if (!a || !b) return null;
  const start = midnight(a, tz);
  const end = midnight(addDays(b, 1), tz);
  return end > start ? { start, end } : null;
}

const inRange = (d: Date | null, r: DateRange) => !!d && d >= r.start && d < r.end;
const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);

export type DayRow = {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  bikesIn: number;
};

export type Report = {
  revenue: number;
  byMethod: Record<PaymentMethod, number>;
  parkingRevenue: number;
  debtCollected: number;
  expenses: number;
  tillExpenses: number;
  ownerExpenses: number;
  expensesByCategory: { category: ExpenseCategory; amount: number }[];
  profit: number;
  bikesIn: number;
  bikesOut: number;
  creditGiven: number;
  voided: number;
  days: DayRow[];
  checkInsByHour: number[];
  staff: { name: string; revenue: number; payments: number }[];
  shortages: { name: string; amount: number }[];
  shortageTotal: number;
};

function dayKey(d: Date, tz: string): string {
  const p = localParts(d, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Everything the Reports page shows, computed from raw records in one pass. */
export function buildReport({
  range,
  timeZone,
  payments,
  expenses,
  sessions,
  shifts,
}: {
  range: DateRange;
  timeZone: string;
  payments: Payment[];
  expenses: Expense[];
  sessions: ParkingSession[];
  shifts: Shift[];
}): Report {
  const pays = payments.filter((p) => inRange(p.at, range));
  const exps = expenses.filter((e) => inRange(e.at, range));
  const checkedIn = sessions.filter((s) => inRange(s.checkInAt, range) && s.status !== "void");
  const checkedOut = sessions.filter(
    (s) => s.status === "released" && inRange(s.checkOutAt, range),
  );
  const voided = sessions.filter((s) => s.status === "void" && inRange(s.checkOutAt, range));

  const byMethod: Record<PaymentMethod, number> = { cash: 0, mtn: 0, airtel: 0 };
  for (const p of pays) byMethod[p.method] += p.amount;
  const revenue = sum(pays.map((p) => p.amount));
  const expenseTotal = sum(exps.map((e) => e.amount));

  const categoryTotals = new Map<ExpenseCategory, number>();
  for (const e of exps)
    categoryTotals.set(e.category, (categoryTotals.get(e.category) ?? 0) + e.amount);

  // Day rows for every calendar day in the range (capped at 92 days).
  const days: DayRow[] = [];
  const index = new Map<string, DayRow>();
  for (let d = localDateOf(range.start, timeZone), i = 0; i < 92; d = addDays(d, 1), i++) {
    const startOfDay = zonedInstant(d, 0, timeZone);
    if (startOfDay >= range.end) break;
    const row: DayRow = {
      key: dayKey(startOfDay, timeZone),
      label: startOfDay.toLocaleDateString("en-UG", {
        timeZone,
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      revenue: 0,
      expenses: 0,
      bikesIn: 0,
    };
    days.push(row);
    index.set(row.key, row);
  }
  for (const p of pays) {
    const row = index.get(dayKey(p.at!, timeZone));
    if (row) row.revenue += p.amount;
  }
  for (const e of exps) {
    const row = index.get(dayKey(e.at!, timeZone));
    if (row) row.expenses += e.amount;
  }
  const checkInsByHour = Array.from({ length: 24 }, () => 0);
  for (const s of checkedIn) {
    const row = index.get(dayKey(s.checkInAt!, timeZone));
    if (row) row.bikesIn += 1;
    checkInsByHour[localParts(s.checkInAt!, timeZone).hour] += 1;
  }

  const staffMap = new Map<string, { name: string; revenue: number; payments: number }>();
  for (const p of pays) {
    const entry = staffMap.get(p.receivedBy) ?? { name: p.receivedByName, revenue: 0, payments: 0 };
    entry.revenue += p.amount;
    entry.payments += 1;
    staffMap.set(p.receivedBy, entry);
  }

  const shortageMap = new Map<string, { name: string; amount: number }>();
  for (const s of shifts) {
    if (s.status !== "closed" || !inRange(s.closedAt, range) || (s.cashVariance ?? 0) >= 0)
      continue;
    const entry = shortageMap.get(s.staffId) ?? { name: s.staffName, amount: 0 };
    entry.amount += -(s.cashVariance ?? 0);
    shortageMap.set(s.staffId, entry);
  }
  const shortages = [...shortageMap.values()].sort((a, b) => b.amount - a.amount);

  return {
    revenue,
    byMethod,
    parkingRevenue: sum(pays.filter((p) => p.stage !== "debt").map((p) => p.amount)),
    debtCollected: sum(pays.filter((p) => p.stage === "debt").map((p) => p.amount)),
    expenses: expenseTotal,
    tillExpenses: sum(exps.filter((e) => e.paidFrom === "till").map((e) => e.amount)),
    ownerExpenses: sum(exps.filter((e) => e.paidFrom === "owner").map((e) => e.amount)),
    expensesByCategory: [...categoryTotals.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
    profit: revenue - expenseTotal,
    bikesIn: checkedIn.length,
    bikesOut: checkedOut.length,
    creditGiven: sum(checkedOut.map((s) => s.creditAmount ?? 0)),
    voided: voided.length,
    days,
    checkInsByHour,
    staff: [...staffMap.values()].sort((a, b) => b.revenue - a.revenue),
    shortages,
    shortageTotal: sum(shortages.map((s) => s.amount)),
  };
}

/** RFC 4180 CSV (Excel-friendly). */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
