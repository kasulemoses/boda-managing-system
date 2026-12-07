"use client";

import { ArrowLeft, Calculator, Check } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { cn } from "@/lib/cn";
import { saveRate } from "@/lib/data/rates";
import { useRates } from "@/lib/data/use-rates";
import { formatMoney } from "@/lib/format";
import { calculateFee, describeFee } from "@/lib/pricing/fee";
import { localParts, parseTimeOfDay, zonedInstant } from "@/lib/pricing/time";
import { DEFAULT_RATE, rateSchema, type RateInput } from "@/lib/validation/rates";
import {
  VEHICLE_CATEGORIES,
  VEHICLE_LABELS,
  type Rate,
  type VehicleCategory,
} from "@/types/models";

export default function RatesPage() {
  const { org, can } = useOrg();
  const rates = useRates(org.id);
  const [selected, setSelected] = useState<VehicleCategory>("motorcycle");

  if (!can("rates.manage")) {
    return <p className="text-muted">Only admins can change prices.</p>;
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <title>{`Prices · ${org.name}`}</title>
      <Link
        href={`/o/${org.id}/settings`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Settings
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Prices</h1>
      <p className="mt-1 text-muted">
        Set what each vehicle type pays. Changes apply to bikes brought in after you save; bikes
        already inside keep the price they came in with.
      </p>

      {/* Vehicle type tabs — scroll sideways on small phones */}
      <div
        role="tablist"
        aria-label="Vehicle type"
        className="-mx-3 mt-6 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0"
      >
        {VEHICLE_CATEGORIES.map((c) => {
          const rate = rates?.[c];
          return (
            <button
              key={c}
              role="tab"
              type="button"
              aria-selected={selected === c}
              onClick={() => setSelected(c)}
              className={cn(
                "flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium",
                selected === c
                  ? "border-brand bg-brand-soft text-brand-strong"
                  : "border-border bg-surface text-muted hover:text-foreground",
              )}
            >
              {VEHICLE_LABELS[c].replace(" (motorcycle)", "")}
              {rate?.active && <Check className="size-4 text-brand" aria-label="(on)" />}
            </button>
          );
        })}
      </div>

      {rates === null ? (
        <div className="mt-6 h-96 animate-pulse rounded-2xl bg-surface-muted" />
      ) : (
        <RateEditor key={selected} category={selected} saved={rates[selected] ?? null} />
      )}
    </div>
  );
}

function initialValues(category: VehicleCategory, saved: Rate | null): RateInput {
  if (saved) {
    return {
      category: saved.category,
      active: saved.active,
      nightAmount: saved.nightAmount,
      dayAmount: saved.dayAmount,
      nightStart: saved.nightStart,
      nightEnd: saved.nightEnd,
      graceMinutes: saved.graceMinutes,
      payTiming: saved.payTiming,
    };
  }
  // Bodas are on by default; other vehicle types start switched off.
  return { category, ...DEFAULT_RATE, active: category === "motorcycle" };
}

function RateEditor({ category, saved }: { category: VehicleCategory; saved: Rate | null }) {
  const { org, member } = useOrg();
  const [values, setValues] = useState<RateInput>(() => initialValues(category, saved));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const currency = org.settings.currency;

  const set = <K extends keyof RateInput>(key: K, value: RateInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setStatus("idle");
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = rateSchema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setFormError(null);
    setStatus("saving");
    try {
      await saveRate(org.id, { uid: member.uid, displayName: member.displayName }, parsed.data);
      setStatus("saved");
    } catch (err) {
      setFormError(authErrorMessage(err));
      setStatus("idle");
    }
  }

  const label = VEHICLE_LABELS[category];

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          {!saved && (
            <Alert tone="warning">
              Not saved yet. These are suggested prices — change them and press Save.
            </Alert>
          )}
          {formError && <Alert>{formError}</Alert>}

          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="block font-semibold">Accept {label.toLowerCase()}</span>
              <span className="block text-sm text-muted">
                Turn off if your parking doesn&apos;t take this vehicle type.
              </span>
            </span>
            <input
              type="checkbox"
              checked={values.active}
              onChange={(e) => set("active", e.target.checked)}
              className="size-6 shrink-0 accent-[var(--brand)]"
            />
          </label>

          <fieldset disabled={!values.active} className="flex flex-col gap-5 disabled:opacity-50">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={`Night price (${currency})`}
                inputMode="numeric"
                required
                value={String(values.nightAmount)}
                onChange={(e) => set("nightAmount", toInt(e.target.value))}
                error={errors.nightAmount}
              />
              <Field
                label={`Day price (${currency})`}
                inputMode="numeric"
                required
                value={String(values.dayAmount)}
                onChange={(e) => set("dayAmount", toInt(e.target.value))}
                hint="Use 0 if daytime parking is free."
                error={errors.dayAmount}
              />
              <Field
                label="Night starts at"
                type="time"
                required
                value={values.nightStart}
                onChange={(e) => set("nightStart", e.target.value)}
                error={errors.nightStart}
              />
              <Field
                label="Night ends at"
                type="time"
                required
                value={values.nightEnd}
                onChange={(e) => set("nightEnd", e.target.value)}
                hint="Day is the time between night end and night start."
                error={errors.nightEnd}
              />
              <Field
                label="Grace period (minutes)"
                inputMode="numeric"
                required
                value={String(values.graceMinutes)}
                onChange={(e) => set("graceMinutes", toInt(e.target.value))}
                hint="Minutes in a day or night that are not charged."
                error={errors.graceMinutes}
              />
            </div>

            <fieldset>
              <legend className="text-sm font-medium">Riders usually pay</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["checkout", "When collecting", "Pay for the time parked."],
                    ["checkin", "When bringing in", "Pay the night price up front."],
                  ] as const
                ).map(([value, title, desc]) => (
                  <label
                    key={value}
                    className={cn(
                      "flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3",
                      values.payTiming === value ? "border-brand bg-brand-soft" : "border-border",
                    )}
                  >
                    <input
                      type="radio"
                      name="payTiming"
                      value={value}
                      checked={values.payTiming === value}
                      onChange={() => set("payTiming", value)}
                      className="mt-1 accent-[var(--brand)]"
                    />
                    <span>
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="block text-xs text-muted">{desc}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Staff can still choose for each bike.</p>
            </fieldset>
          </fieldset>

          <div className="flex items-center justify-end gap-3">
            {status === "saved" && (
              <span className="flex items-center gap-1 text-sm text-brand" role="status">
                <Check className="size-4" aria-hidden="true" /> Saved
              </span>
            )}
            <Button type="submit" size="lg" disabled={status === "saving"}>
              {status === "saving" ? "Saving…" : "Save prices"}
            </Button>
          </div>
        </form>
      </Card>

      <PricePreview values={values} timeZone={org.settings.timezone} currency={currency} />
    </div>
  );
}

function toInt(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits === "" ? 0 : Number(digits);
}

/** "2026-12-01T19:30" in the parking's time zone → instant */
function fromLocalInput(value: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/.exec(value);
  if (!m) return null;
  return zonedInstant(
    { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) },
    parseTimeOfDay(m[4]),
    timeZone,
  );
}

function toLocalInput(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

function PricePreview({
  values,
  timeZone,
  currency,
}: {
  values: RateInput;
  timeZone: string;
  currency: string;
}) {
  // Default example: brought in at 20:00 today, collected 08:00 tomorrow.
  const [range, setRange] = useState(() => {
    const now = new Date();
    const today = toLocalInput(now, timeZone).slice(0, 10);
    const t = new Date(fromLocalInput(`${today}T12:00`, timeZone)!.getTime() + 86_400_000);
    const tomorrow = toLocalInput(t, timeZone).slice(0, 10);
    return { in: `${today}T20:00`, out: `${tomorrow}T08:00` };
  });

  const result = useMemo(() => {
    const checkIn = fromLocalInput(range.in, timeZone);
    const checkOut = fromLocalInput(range.out, timeZone);
    if (!checkIn || !checkOut) return { error: "Pick both times." };
    try {
      return { fee: calculateFee({ checkIn, checkOut, plan: values, timeZone }) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Can't calculate" };
    }
  }, [range, values, timeZone]);

  const timeFmt = new Intl.DateTimeFormat("en-UG", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  return (
    <Card className="h-fit lg:sticky lg:top-20">
      <h2 className="flex items-center gap-2 font-semibold">
        <Calculator className="size-5 text-brand" aria-hidden="true" />
        Try it: what would a rider pay?
      </h2>
      <div className="mt-4 grid gap-3">
        <Field
          label="Brought in"
          type="datetime-local"
          required
          value={range.in}
          onChange={(e) => setRange((r) => ({ ...r, in: e.target.value }))}
        />
        <Field
          label="Collected"
          type="datetime-local"
          required
          value={range.out}
          onChange={(e) => setRange((r) => ({ ...r, out: e.target.value }))}
        />
      </div>

      <div className="mt-5 rounded-xl bg-surface-muted p-4" aria-live="polite">
        {"error" in result ? (
          <p className="text-sm text-danger">{result.error}</p>
        ) : (
          <>
            <p className="text-sm text-muted">{describeFee(result.fee!)}</p>
            <p className="text-3xl font-bold tabular-nums">
              {formatMoney(result.fee!.total, currency)}
            </p>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {result.fee!.lines.map((l) => (
                <li key={l.windowStart.toISOString()} className="flex justify-between gap-3">
                  <span className={l.charged ? undefined : "text-muted"}>
                    {l.kind === "night" ? "Night" : "Day"} {timeFmt.format(l.windowStart)}
                    {!l.charged && ` — free (${l.minutesParked} min, within grace)`}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {l.charged ? formatMoney(l.amount, currency) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}
