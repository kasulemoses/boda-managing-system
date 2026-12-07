"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { BarChart } from "@/components/reports/bar-chart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { formatPhone } from "@/lib/auth/identity";
import { cn } from "@/lib/cn";
import { useReportData, type ReportData } from "@/lib/data/use-report-data";
import { formatMoney } from "@/lib/format";
import { localParts } from "@/lib/pricing/time";
import {
  buildReport,
  customRange,
  RANGE_LABELS,
  RANGE_PRESETS,
  rangeFor,
  toCsv,
  type DateRange,
  type RangePreset,
  type Report,
} from "@/lib/reports";
import { EXPENSE_LABELS, PAYMENT_METHOD_LABELS } from "@/types/models";

export default function ReportsPage() {
  const { org, can } = useOrg();
  const tz = org.settings.timezone;
  const [preset, setPreset] = useState<RangePreset | "custom">("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [now] = useState(() => new Date());

  const range: DateRange | null = useMemo(
    () => (preset === "custom" ? customRange(from, to, tz) : rangeFor(preset, now, tz)),
    [preset, from, to, tz, now],
  );
  const { data, loading, error } = useReportData(org.id, can("reports.view") ? range : null);
  const report = useMemo(
    () => (data && range ? buildReport({ ...data, range, timeZone: tz }) : null),
    [data, range, tz],
  );

  if (!can("reports.view")) {
    return <p className="text-muted">Only admins and managers can see reports.</p>;
  }

  const money = (n: number) => formatMoney(n, org.settings.currency);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <title>{`Reports · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Reports</h1>

      {/* Filters: one row above everything they control */}
      <div className="mt-4 flex flex-wrap items-end gap-2" role="group" aria-label="Date range">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={preset === p}
            onClick={() => setPreset(p)}
            className={cn(
              "min-h-11 rounded-xl border px-3 text-sm font-medium",
              preset === p
                ? "border-brand bg-brand-soft text-brand-strong"
                : "border-border bg-surface text-muted hover:text-foreground",
            )}
          >
            {RANGE_LABELS[p]}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={preset === "custom"}
          onClick={() => setPreset("custom")}
          className={cn(
            "min-h-11 rounded-xl border px-3 text-sm font-medium",
            preset === "custom"
              ? "border-brand bg-brand-soft text-brand-strong"
              : "border-border bg-surface text-muted hover:text-foreground",
          )}
        >
          Custom…
        </button>
        {preset === "custom" && (
          <span className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="From"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="min-h-11 rounded-xl border border-border bg-surface px-3 text-sm"
            />
            <span className="text-muted">to</span>
            <input
              type="date"
              aria-label="To"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="min-h-11 rounded-xl border border-border bg-surface px-3 text-sm"
            />
          </span>
        )}
      </div>

      {preset === "custom" && !range ? (
        <p className="mt-6 text-muted">Pick a start and end date.</p>
      ) : error ? (
        <p className="mt-6 text-danger">{error}</p>
      ) : !report || loading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-surface-muted" />
          ))}
        </div>
      ) : (
        <ReportBody
          report={report}
          data={data!}
          money={money}
          tz={tz}
          rangeName={rangeName(preset, from, to)}
        />
      )}
    </div>
  );
}

function rangeName(preset: RangePreset | "custom", from: string, to: string) {
  return preset === "custom" ? `${from}_to_${to}` : preset;
}

function ReportBody({
  report,
  data,
  money,
  tz,
  rangeName,
}: {
  report: Report;
  data: ReportData;
  money: (n: number) => string;
  tz: string;
  rangeName: string;
}) {
  const { org } = useOrg();
  const multiDay = report.days.length > 1;

  const tiles = [
    { label: "Money in", value: money(report.revenue), tone: "" },
    { label: "Expenses", value: money(report.expenses), tone: "" },
    {
      label: "Profit",
      value: money(report.profit),
      tone: report.profit < 0 ? "text-danger" : "text-brand",
    },
    { label: "Bikes brought in", value: String(report.bikesIn), tone: "" },
  ];

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4 sm:p-5">
            <p className="text-xs text-muted sm:text-sm">{t.label}</p>
            <p
              className={cn(
                "mt-1 text-lg font-bold whitespace-nowrap tabular-nums sm:text-xl 2xl:text-2xl",
                t.tone,
              )}
            >
              {t.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {[
          [PAYMENT_METHOD_LABELS.cash, money(report.byMethod.cash)],
          [PAYMENT_METHOD_LABELS.mtn, money(report.byMethod.mtn)],
          [PAYMENT_METHOD_LABELS.airtel, money(report.byMethod.airtel)],
          ["Debt collected", money(report.debtCollected)],
          ["Credit given", money(report.creditGiven)],
          ["Cash shortages", money(report.shortageTotal)],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-border bg-surface px-3.5 py-3 shadow-card"
          >
            <p className="text-xs text-muted">{label}</p>
            <p className="font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {multiDay && (
          <Card>
            <h2 className="font-semibold">Money in per day</h2>
            <div className="mt-3">
              <BarChart
                title="Money in per day"
                bars={report.days.map((d) => ({
                  key: d.key,
                  label: d.label.split(" ").slice(1).join(" "),
                  value: d.revenue,
                  tooltip: `${d.label}: ${money(d.revenue)}`,
                }))}
                formatAxis={money}
                showEveryNthLabel={report.days.length > 14 ? 7 : 1}
              />
            </div>
          </Card>
        )}
        <Card>
          <h2 className="font-semibold">Bikes brought in, by hour of day</h2>
          <p className="text-xs text-muted">Busiest times — plan staff around the peaks.</p>
          <div className="mt-3">
            <BarChart
              title="Bikes brought in by hour of day"
              bars={report.checkInsByHour.map((count, hour) => ({
                key: String(hour),
                label: String(hour).padStart(2, "0"),
                value: count,
                tooltip: `${String(hour).padStart(2, "0")}:00–${String(hour).padStart(2, "0")}:59 — ${count} bike${count === 1 ? "" : "s"}`,
              }))}
              formatAxis={(v) => `${v} bike${v === 1 ? "" : "s"}`}
              showEveryNthLabel={3}
            />
          </div>
        </Card>
      </div>

      {multiDay && (
        <Card className="mt-6 overflow-x-auto p-0">
          <table className="w-full min-w-[28rem] text-sm">
            <caption className="px-5 pt-5 text-left font-semibold">Day by day</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="px-5 py-2 font-medium">
                  Day
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Money in
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Expenses
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Bikes in
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.days.map((d) => (
                <tr key={d.key}>
                  <th scope="row" className="px-5 py-2 text-left font-medium">
                    {d.label}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">{money(d.revenue)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(d.expenses)}</td>
                  <td className="px-5 py-2 text-right tabular-nums">{d.bikesIn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <ListCard
          title="Expenses by category"
          empty="No expenses in this period."
          rows={report.expensesByCategory.map((e) => [EXPENSE_LABELS[e.category], money(e.amount)])}
        />
        <ListCard
          title="Money taken per staff member"
          empty="No payments in this period."
          rows={report.staff.map((s) => [`${s.name} (${s.payments})`, money(s.revenue)])}
        />
        <ListCard
          title="Cash shortages"
          empty="No shortages. 👍"
          rows={report.shortages.map((s) => [s.name, money(s.amount)])}
          danger
        />
      </div>

      <Card className="mt-6 p-0">
        <h2 className="px-5 pt-5 font-semibold">Top debtors (now)</h2>
        {data.debtors.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">Nobody owes money.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {data.debtors.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/o/${org.id}/customers/${c.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-surface-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block text-xs text-muted">{formatPhone(c.phone)}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{money(c.balance)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" onClick={() => downloadPayments(data, tz, org.name, rangeName)}>
          <Download className="size-4" aria-hidden="true" />
          Payments (CSV)
        </Button>
        <Button variant="secondary" onClick={() => downloadExpenses(data, tz, org.name, rangeName)}>
          <Download className="size-4" aria-hidden="true" />
          Expenses (CSV)
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">CSV files open in Excel or Google Sheets.</p>
    </>
  );
}

function ListCard({
  title,
  rows,
  empty,
  danger,
}: {
  title: string;
  rows: [string, string][];
  empty: string;
  danger?: boolean;
}) {
  return (
    <Card className="p-0">
      <h2 className="px-5 pt-5 font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {rows.map(([label, value]) => (
            <li key={label} className="flex justify-between gap-3 px-5 py-2.5 text-sm">
              <span className="min-w-0 truncate">{label}</span>
              <span className={cn("shrink-0 font-semibold tabular-nums", danger && "text-danger")}>
                {value}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function stamp(d: Date | null, tz: string): string {
  if (!d) return "";
  const p = localParts(d, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}

function download(filename: string, csv: string) {
  // BOM so Excel reads UTF-8 names correctly.
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

function downloadPayments(data: ReportData, tz: string, orgName: string, range: string) {
  const rows = [...data.payments]
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
    .map((p) => [
      stamp(p.at, tz),
      p.amount,
      PAYMENT_METHOD_LABELS[p.method],
      p.reference,
      p.stage === "debt"
        ? "Debt payment"
        : p.stage === "checkin"
          ? "Paid at bring-in"
          : "Paid at release",
      p.plateKey,
      p.receivedByName,
    ]);
  download(
    `${slug(orgName)}-payments-${range}.csv`,
    toCsv([
      ["Date/time", "Amount", "Method", "Transaction ID", "Type", "Plate", "Received by"],
      ...rows,
    ]),
  );
}

function downloadExpenses(data: ReportData, tz: string, orgName: string, range: string) {
  const rows = [...data.expenses]
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
    .map((e) => [
      stamp(e.at, tz),
      e.amount,
      EXPENSE_LABELS[e.category],
      e.paidFrom === "till" ? "From till" : "Paid by owner",
      e.note,
      e.recordedByName,
    ]);
  download(
    `${slug(orgName)}-expenses-${range}.csv`,
    toCsv([["Date/time", "Amount", "Category", "Paid from", "Note", "Recorded by"], ...rows]),
  );
}
