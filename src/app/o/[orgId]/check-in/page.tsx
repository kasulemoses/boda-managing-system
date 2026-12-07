"use client";

import { collection, doc, documentId, getDoc, getDocs, query, where } from "firebase/firestore";
import { AlertTriangle, ArrowLeft, Check, CircleCheck, Plus, Ticket, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { PaymentFields } from "@/components/sessions/payment-fields";
import { PhotoPicker, usePhotoPicker } from "@/components/photos/photo-picker";
import { ShiftGate } from "@/components/shifts/shift-gate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone, normalizePhone } from "@/lib/auth/identity";
import { cn } from "@/lib/cn";
import { customerFromSnap, motorcycleFromSnap } from "@/lib/data/converters";
import { registerRider } from "@/lib/data/riders";
import { AlreadyParkedError, checkInBike } from "@/lib/data/sessions";
import { branchesFor, useBranches } from "@/lib/data/use-branches";
import { useRates } from "@/lib/data/use-rates";
import { getClientFirebase } from "@/lib/firebase/client";
import { formatMoney } from "@/lib/format";
import { formatPlate, plateKey } from "@/lib/plates";
import { MAX_CONDITION_PHOTOS } from "@/lib/photos";
import { calculateFee } from "@/lib/pricing/fee";
import {
  BELONGINGS,
  VEHICLE_CATEGORIES,
  VEHICLE_LABELS,
  type Customer,
  type Motorcycle,
  type PaymentMethod,
  type Shift,
  type VehicleCategory,
} from "@/types/models";

type Lookup = {
  key: string;
  bike: Motorcycle | null;
  riders: Customer[];
};

type Done = {
  ticketNo: string;
  plate: string;
  offline: boolean;
  sessionId: string;
  photosSkipped?: boolean;
};

export default function CheckInPage() {
  const { org } = useOrg();
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  if (done) {
    return (
      <TicketIssued
        done={done}
        orgId={org.id}
        onAnother={() => {
          setDone(null);
          setLookup(null);
        }}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <title>{`Bring in · ${org.name}`}</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Bring a bike in</h1>
      <ShiftGate>
        {(shift) =>
          lookup ? (
            <CheckInDetails
              lookup={lookup}
              shift={shift}
              onBack={() => setLookup(null)}
              onDone={setDone}
            />
          ) : (
            <PlateStep onFound={setLookup} />
          )
        }
      </ShiftGate>
    </div>
  );
}

function PlateStep({ onFound }: { onFound: (lookup: Lookup) => void }) {
  const { org } = useOrg();
  const [plate, setPlate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [parked, setParked] = useState<{ sessionId: string; plate: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const key = plateKey(plate);
    setParked(null);
    if (!key) {
      setError("Enter a valid number plate, e.g. UEK 123A");
      return;
    }
    setError(null);
    setPending(true);
    const { db } = getClientFirebase();
    const snap = await getDoc(doc(db, "organizations", org.id, "motorcycles", key)).catch(
      () => null,
    );
    const bike = snap ? motorcycleFromSnap(snap) : null;

    if (bike?.parkedSessionId) {
      setParked({ sessionId: bike.parkedSessionId, plate: bike.plate });
      setPending(false);
      return;
    }

    let riders: Customer[] = [];
    if (bike && bike.riderIds.length > 0) {
      const riderSnap = await getDocs(
        query(
          collection(db, "organizations", org.id, "customers"),
          where(documentId(), "in", bike.riderIds.slice(0, 30)),
        ),
      ).catch(() => null);
      riders = riderSnap
        ? riderSnap.docs.map(customerFromSnap).filter((c): c is Customer => !!c)
        : [];
    }
    setPending(false);
    onFound({ key, bike, riders });
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
      <Card>
        <label htmlFor="plate" className="text-sm font-medium">
          Number plate
        </label>
        <input
          id="plate"
          value={plate}
          onChange={(e) => setPlate(e.target.value)}
          placeholder="UEK 123A"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          className="mt-2 min-h-16 w-full rounded-xl border border-border bg-surface px-4 text-center font-mono text-3xl font-bold tracking-wider uppercase shadow-card transition-[border-color,box-shadow] placeholder:text-muted/35 hover:border-border-strong focus:border-brand focus:ring-4 focus:ring-brand/15 focus:outline-none"
        />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" fullWidth className="mt-4" disabled={pending}>
          {pending ? "Checking…" : "Continue"}
        </Button>
      </Card>
      {parked && (
        <Alert tone="warning">
          <p className="font-semibold">{parked.plate} is already inside the yard.</p>
          <Link
            href={`/o/${org.id}/sessions/${parked.sessionId}`}
            className="mt-1 inline-block font-semibold text-brand underline"
          >
            Open its ticket to release it
          </Link>
        </Alert>
      )}
    </form>
  );
}

function CheckInDetails({
  lookup,
  shift,
  onBack,
  onDone,
}: {
  lookup: Lookup;
  shift: Shift;
  onBack: () => void;
  onDone: (done: Done) => void;
}) {
  const { org, member } = useOrg();
  const rates = useRates(org.id);
  const allBranches = useBranches(org.id);
  const branches = useMemo(
    () => (allBranches ? branchesFor(member, allBranches) : null),
    [allBranches, member],
  );

  const { bike, riders } = lookup;
  const [riderChoice, setRiderChoice] = useState<string>(riders[0]?.id ?? "new");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [category, setCategory] = useState<VehicleCategory>(bike?.category ?? "motorcycle");
  const [branchId, setBranchId] = useState<string | null>(null);
  const [belongings, setBelongings] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [alertSeen, setAlertSeen] = useState(false);
  const [payNow, setPayNow] = useState<boolean | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const conditionPhotos = usePhotoPicker("condition", MAX_CONDITION_PHOTOS);
  // A new rider saved by an earlier attempt whose check-in then failed, so a
  // retry doesn't register the same person twice.
  const [registered, setRegistered] = useState<{
    fingerprint: string;
    customerId: string;
  } | null>(null);

  const rate = rates?.[category];
  const branch = branches?.find((b) => b.id === branchId) ?? branches?.[0] ?? null;
  const flagged = bike?.watchlist.flagged ?? false;
  const prepay = payNow ?? rate?.payTiming === "checkin";
  const prepayAmount = useMemo(() => {
    if (!rate) return 0;
    const now = new Date();
    return calculateFee({
      checkIn: now,
      checkOut: now,
      plan: rate,
      timeZone: org.settings.timezone,
    }).total;
  }, [rate, org.settings.timezone]);
  const currency = org.settings.currency;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (riderChoice === "new") {
      if (newName.trim().length < 2) nextErrors.newName = "Enter the rider's name";
      if (!normalizePhone(newPhone)) nextErrors.newPhone = "Enter a valid phone number";
    }
    if (prepay && method !== "cash" && reference.trim().length < 4) {
      nextErrors.reference = "Enter the mobile money transaction ID";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!rate || !rate.active) {
      setFormError(`No price is set for ${VEHICLE_LABELS[category].toLowerCase()}. Ask an admin.`);
      return;
    }
    if (!branch) {
      setFormError("This parking has no active branch.");
      return;
    }
    if (flagged && !alertSeen) {
      setFormError("Confirm you've seen the watchlist alert first.");
      return;
    }

    setFormError(null);
    setPending(true);
    const actor = { uid: member.uid, displayName: member.displayName };

    async function registerNewRider(phone: string, fingerprint: string) {
      const result = await registerRider(
        org.id,
        actor,
        {
          name: newName.trim(),
          phone,
          altPhone: null,
          nextOfKinName: null,
          nextOfKinPhone: null,
          stage: null,
          notes: null,
          nin: null,
        },
        {
          plate: lookup.key,
          category,
          make: null,
          model: null,
          colour: null,
          chassisNo: null,
          engineNo: null,
          ownerName: null,
          ownerPhone: null,
        },
      );
      setRegistered({ fingerprint, customerId: result.customerId });
      return result.customerId;
    }
    try {
      let customer: { id: string; name: string; phone: string };
      let theBike: Motorcycle;

      if (riderChoice === "new") {
        const phone = normalizePhone(newPhone)!;
        const fingerprint = `${newName.trim()}|${phone}|${category}`;
        const customerId =
          registered?.fingerprint === fingerprint
            ? registered.customerId
            : await registerNewRider(phone, fingerprint);
        customer = { id: customerId, name: newName.trim(), phone };
        theBike = bike
          ? { ...bike, riderIds: [...bike.riderIds, customerId] }
          : {
              plateKey: lookup.key,
              plate: formatPlate(lookup.key),
              category,
              make: null,
              model: null,
              colour: null,
              chassisNo: null,
              engineNo: null,
              ownerName: null,
              ownerPhone: null,
              riderIds: [customerId],
              watchlist: { flagged: false, reason: null, by: null, at: null },
              parkedSessionId: null,
              photoPath: null,
              createdAt: null,
              createdBy: member.uid,
              updatedAt: null,
            };
      } else {
        const rider = riders.find((r) => r.id === riderChoice)!;
        customer = { id: rider.id, name: rider.name, phone: rider.phone };
        theBike = bike!;
      }

      const result = await checkInBike(org.id, actor, {
        branch: { id: branch.id, ticketPrefix: branch.ticketPrefix },
        bike: theBike,
        customer,
        rate,
        timeZone: org.settings.timezone,
        belongings,
        belongingsNote: note.trim() || null,
        photos: conditionPhotos.photos.map((p) => p.blob),
        prepay:
          prepay && prepayAmount > 0
            ? {
                amount: prepayAmount,
                method,
                reference: method === "cash" ? null : reference.trim(),
                shiftId: shift.id,
              }
            : null,
      });
      onDone({ ...result, plate: theBike.plate });
    } catch (err) {
      setFormError(err instanceof AlreadyParkedError ? err.message : authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-5" noValidate>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Change plate
      </button>

      <Card className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-2xl font-bold">{bike?.plate ?? formatPlate(lookup.key)}</p>
          <p className="text-sm text-muted">
            {bike
              ? [bike.make, bike.model, bike.colour].filter(Boolean).join(" · ") ||
                "Registered bike"
              : "New bike — it will be registered now"}
          </p>
        </div>
        {!bike && (
          <span className="rounded-lg bg-brand-soft px-2 py-1 text-xs font-semibold text-brand-strong">
            New
          </span>
        )}
      </Card>

      {flagged && bike && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/40 bg-danger-soft p-4 text-danger"
        >
          <p className="flex items-center gap-2 text-lg font-bold">
            <AlertTriangle className="size-6" aria-hidden="true" />
            Watchlist alert
          </p>
          <p className="mt-1">{bike.watchlist.reason || "This bike is flagged."}</p>
          <p className="mt-2 text-sm">
            You can keep the bike, but only an admin or manager can release it. Inform your admin
            now.
          </p>
          <label className="mt-3 flex min-h-11 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={alertSeen}
              onChange={(e) => setAlertSeen(e.target.checked)}
              className="size-5 accent-[var(--danger)]"
            />
            I&apos;ve seen this alert
          </label>
        </div>
      )}

      <Card>
        <h2 className="font-semibold">Who brought it?</h2>
        <div className="mt-3 flex flex-col gap-2">
          {riders.map((r) => (
            <label
              key={r.id}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3",
                riderChoice === r.id ? "border-brand bg-brand-soft" : "border-border",
              )}
            >
              <input
                type="radio"
                name="rider"
                checked={riderChoice === r.id}
                onChange={() => setRiderChoice(r.id)}
                className="accent-[var(--brand)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block text-sm text-muted">{formatPhone(r.phone)}</span>
              </span>
              {r.balance > 0 && (
                <span className="shrink-0 rounded-lg bg-warning-soft px-2 py-1 text-xs font-semibold">
                  Owes {formatMoney(r.balance, currency)}
                </span>
              )}
            </label>
          ))}
          <label
            className={cn(
              "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3",
              riderChoice === "new" ? "border-brand bg-brand-soft" : "border-border",
            )}
          >
            <input
              type="radio"
              name="rider"
              checked={riderChoice === "new"}
              onChange={() => setRiderChoice("new")}
              className="accent-[var(--brand)]"
            />
            <UserPlus className="size-5 text-muted" aria-hidden="true" />
            <span className="font-semibold">
              {riders.length ? "Someone else (new rider)" : "New rider"}
            </span>
          </label>
        </div>
        {riderChoice === "new" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Rider's name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoComplete="off"
              error={errors.newName}
            />
            <Field
              label="Rider's phone"
              type="tel"
              inputMode="tel"
              required
              placeholder="07XX XXX XXX"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              autoComplete="off"
              error={errors.newPhone}
            />
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {!bike && (
            <Select
              label="Vehicle type"
              value={category}
              onChange={(e) => setCategory(e.target.value as VehicleCategory)}
            >
              {VEHICLE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {VEHICLE_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
          {branches && branches.length > 1 && (
            <Select
              label="Branch"
              value={branch?.id ?? ""}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Left with the bike</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {BELONGINGS.map((item) => {
              const on = belongings.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setBelongings((list) => (on ? list.filter((i) => i !== item) : [...list, item]))
                  }
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium capitalize",
                    on
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-border text-muted",
                  )}
                >
                  {on ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    <Plus className="size-4" aria-hidden="true" />
                  )}
                  {item}
                </button>
              );
            })}
          </div>
          <div className="mt-3">
            <Field
              label="Other items / notes"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              autoComplete="off"
            />
          </div>
        </fieldset>

        <PhotoPicker
          picker={conditionPhotos}
          label="Condition photos"
          hint="Scratches, broken mirror, missing parts — protects you if the rider complains later."
        />
      </Card>

      <Card>
        {rates === null ? (
          <div className="h-12 animate-pulse rounded-xl bg-surface-muted" />
        ) : !rate || !rate.active ? (
          <Alert>
            No price is set for {VEHICLE_LABELS[category].toLowerCase()}. An admin must set it in
            Settings → Prices first.
          </Alert>
        ) : (
          <>
            <p className="text-sm text-muted">
              Night {formatMoney(rate.nightAmount, currency)} ({rate.nightStart}–{rate.nightEnd}) ·
              Day {formatMoney(rate.dayAmount, currency)}
            </p>
            <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="block font-semibold">Pay now</span>
                <span className="block text-sm text-muted">
                  {formatMoney(prepayAmount, currency)} for the{" "}
                  {prepayAmount === rate.nightAmount && rate.nightAmount !== rate.dayAmount
                    ? "night"
                    : "current period"}
                  . Any extra time is paid when collecting.
                </span>
              </span>
              <input
                type="checkbox"
                checked={prepay}
                onChange={(e) => setPayNow(e.target.checked)}
                className="size-6 shrink-0 accent-[var(--brand)]"
              />
            </label>
            {prepay && prepayAmount > 0 && (
              <PaymentFields
                method={method}
                setMethod={setMethod}
                reference={reference}
                setReference={setReference}
                error={errors.reference}
              />
            )}
          </>
        )}
      </Card>

      {formError && <Alert>{formError}</Alert>}

      <Button
        type="submit"
        size="lg"
        fullWidth
        disabled={pending || !rate?.active || conditionPhotos.busy}
      >
        <Ticket className="size-5" aria-hidden="true" />
        {pending
          ? "Saving…"
          : prepay && prepayAmount > 0
            ? `Take ${formatMoney(prepayAmount, currency)} & issue ticket`
            : "Issue ticket"}
      </Button>
    </form>
  );
}

function TicketIssued({
  done,
  orgId,
  onAnother,
}: {
  done: Done;
  orgId: string;
  onAnother: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
      <CircleCheck className="size-14 text-brand" aria-hidden="true" />
      <h1 className="mt-3 text-2xl font-bold">Bike is in</h1>
      <p className="mt-1 text-muted">
        Write this ticket number on the slip and give it to the rider.
      </p>
      <Card className="mt-6 w-full py-8">
        <p className="text-sm font-medium text-muted">Ticket</p>
        <p className="font-mono text-5xl font-bold tracking-wider sm:text-6xl" aria-live="polite">
          {done.ticketNo}
        </p>
        <p className="mt-3 font-mono text-xl">{done.plate}</p>
        <p className="mt-1 text-sm text-muted">
          {new Date().toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}
        </p>
      </Card>
      {done.photosSkipped && (
        <div className="mt-4 w-full">
          <Alert tone="warning">
            No internet: the condition photos were not saved. The bike is checked in.
          </Alert>
        </div>
      )}
      {done.offline && (
        <div className="mt-4 w-full">
          <Alert tone="warning">
            No internet: this is a temporary ticket. It will sync when the phone is back online.
          </Alert>
        </div>
      )}
      <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
        <Button size="lg" fullWidth onClick={onAnother}>
          Bring in another
        </Button>
        <ButtonLink href={`/o/${orgId}/yard`} size="lg" variant="secondary" fullWidth>
          View yard
        </ButtonLink>
      </div>
    </div>
  );
}
