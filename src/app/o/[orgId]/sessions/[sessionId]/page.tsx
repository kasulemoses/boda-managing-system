"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { AlertTriangle, ArrowLeft, CircleCheck, LogOut, Phone } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useMemo, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { PaymentFields } from "@/components/sessions/payment-fields";
import { PhotoCheck } from "@/components/sessions/photo-check";
import { ShiftGate } from "@/components/shifts/shift-gate";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone } from "@/lib/auth/identity";
import { motorcycleFromSnap, sessionFromSnap } from "@/lib/data/converters";
import { decideApproval, requestApproval } from "@/lib/data/approvals";
import { releaseBike } from "@/lib/data/sessions";
import { useApproval } from "@/lib/data/use-money";
import { useNow } from "@/lib/data/use-sessions";
import { getClientFirebase } from "@/lib/firebase/client";
import { formatDuration, formatMoney } from "@/lib/format";
import { calculateFee, describeFee } from "@/lib/pricing/fee";
import type { Motorcycle, ParkingSession, PaymentMethod, Shift } from "@/types/models";

export default function SessionPage({ params }: PageProps<"/o/[orgId]/sessions/[sessionId]">) {
  const { sessionId } = use(params);
  const { org } = useOrg();
  const [session, setSession] = useState<ParkingSession | null | undefined>(undefined);
  const [bike, setBike] = useState<Motorcycle | null>(null);
  const plateKey = session?.plateKey;

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      doc(db, "organizations", org.id, "sessions", sessionId),
      (snap) => setSession(sessionFromSnap(snap)),
      () => setSession(null),
    );
  }, [org.id, sessionId]);

  useEffect(() => {
    if (!plateKey) return;
    const { db } = getClientFirebase();
    return onSnapshot(doc(db, "organizations", org.id, "motorcycles", plateKey), (snap) =>
      setBike(motorcycleFromSnap(snap)),
    );
  }, [org.id, plateKey]);

  if (session === undefined) {
    return <div className="mx-auto h-64 max-w-2xl animate-pulse rounded-2xl bg-surface-muted" />;
  }
  if (session === null) {
    return (
      <div className="mx-auto max-w-2xl">
        <p className="text-muted">This ticket doesn&apos;t exist.</p>
        <Link href={`/o/${org.id}/yard`} className="mt-2 inline-block text-brand">
          Back to the yard
        </Link>
      </div>
    );
  }

  const fmt = (d: Date | null) =>
    d?.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" }) ?? "—";
  const currency = org.settings.currency;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <title>{`${session.ticketNo} · ${session.plate}`}</title>
      <Link
        href={`/o/${org.id}/yard`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        In yard
      </Link>

      <Card className="mt-2 text-center">
        <p className="text-sm font-medium text-muted">Ticket</p>
        <p className="font-mono text-4xl font-bold tracking-wider">{session.ticketNo}</p>
        <Link
          href={`/o/${org.id}/bikes/${session.plateKey}`}
          className="mt-1 inline-block font-mono text-xl hover:underline"
        >
          {session.plate}
        </Link>
        <p className="mt-2">
          <StatusBadge status={session.status} />
        </p>
      </Card>

      <Card className="mt-4">
        <dl className="divide-y divide-border text-sm">
          <Row label="Rider">
            <Link href={`/o/${org.id}/customers/${session.customerId}`} className="hover:underline">
              {session.customerName}
            </Link>
            <a
              href={`tel:+${session.customerPhone}`}
              className="ml-2 inline-flex items-center gap-1 text-brand"
            >
              <Phone className="size-3.5" aria-hidden="true" />
              {formatPhone(session.customerPhone)}
            </a>
          </Row>
          <Row label="Brought in">
            {fmt(session.checkInAt)} · {session.checkInByName}
          </Row>
          {(session.status === "released" || session.status === "void") && (
            <Row label={session.status === "void" ? "Cancelled" : "Released"}>
              {fmt(session.checkOutAt)} · {session.checkOutByName}
            </Row>
          )}
          <Row label="Left with the bike">
            <span className="capitalize">
              {[...session.belongings, session.belongingsNote].filter(Boolean).join(", ") ||
                "Nothing"}
            </span>
          </Row>
          {session.amountPaid > 0 && (
            <Row label={session.status === "released" ? "Paid" : "Paid so far"}>
              {formatMoney(session.amountPaid, currency)}
            </Row>
          )}
          {session.status === "released" && session.fee !== null && (
            <Row label="Total fee">{formatMoney(session.fee, currency)}</Row>
          )}
          {(session.creditAmount ?? 0) > 0 && (
            <Row label="On credit (rider's debt)">
              <span className="text-accent">{formatMoney(session.creditAmount!, currency)}</span>
            </Row>
          )}
        </dl>
      </Card>

      <PhotoCheck session={session} bike={bike} />

      {session.status === "parked" && (
        <ShiftGate>
          {(shift) => <ReleasePanel session={session} bike={bike} shift={shift} />}
        </ShiftGate>
      )}
      {session.status === "pending_approval" && <PendingApprovalPanel session={session} />}
      {session.status === "released" && (
        <div className="mt-4">
          <Alert tone={(session.creditAmount ?? 0) > 0 ? "warning" : "info"}>
            <span className="flex items-center gap-2">
              <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              {(session.creditAmount ?? 0) > 0
                ? `Released on credit (approved). ${formatMoney(session.creditAmount!, currency)} added to the rider's debt.`
                : "Released and fully paid."}
              {session.belongings.length > 0 &&
                (session.belongingsReturned
                  ? " Belongings returned."
                  : " Belongings NOT returned.")}
            </span>
          </Alert>
        </div>
      )}
      {session.status === "void" && (
        <div className="mt-4">
          <Alert tone="warning">This entry was cancelled (void) with admin approval.</Alert>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function ReleasePanel({
  session,
  bike,
  shift,
}: {
  session: ParkingSession;
  bike: Motorcycle | null;
  shift: Shift;
}) {
  const { org, member, can } = useOrg();
  const now = useNow(15_000);
  const [verified, setVerified] = useState(false);
  const [returned, setReturned] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = org.settings.currency;

  const fee = useMemo(
    () =>
      calculateFee({
        checkIn: session.checkInAt ?? now,
        checkOut: now,
        plan: session.rate,
        timeZone: session.timeZone,
      }),
    [session, now],
  );
  const due = Math.max(0, fee.total - session.amountPaid);
  const flagged = bike?.watchlist.flagged ?? session.flaggedAtCheckIn;
  const blocked = flagged && !can("watchlist.manage");
  const hasBelongings = session.belongings.length > 0 || !!session.belongingsNote;

  async function onRelease(event: FormEvent) {
    event.preventDefault();
    if (!verified) {
      setError("Confirm the ticket slip and the rider first.");
      return;
    }
    if (hasBelongings && !returned) {
      setError("Tick that the belongings were returned.");
      return;
    }
    if (due > 0 && method !== "cash" && reference.trim().length < 4) {
      setError("Enter the mobile money transaction ID.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      // Recalculate at the moment of release.
      const at = new Date();
      const finalFee = calculateFee({
        checkIn: session.checkInAt ?? at,
        checkOut: at,
        plan: session.rate,
        timeZone: session.timeZone,
      }).total;
      const finalDue = Math.max(0, finalFee - session.amountPaid);
      await releaseBike(org.id, { uid: member.uid, displayName: member.displayName }, session, {
        fee: finalFee,
        belongingsReturned: hasBelongings ? returned : true,
        payment:
          finalDue > 0
            ? {
                amount: finalDue,
                method,
                reference: method === "cash" ? null : reference.trim(),
                shiftId: shift.id,
              }
            : null,
      });
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={onRelease} className="mt-4 flex flex-col gap-4" noValidate>
        {flagged && (
          <div
            role="alert"
            className="rounded-2xl border border-danger/40 bg-danger-soft p-4 text-danger"
          >
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="size-5" aria-hidden="true" />
              On the watchlist
            </p>
            <p className="mt-1 text-sm">{bike?.watchlist.reason ?? "This bike was flagged."}</p>
            {blocked && (
              <p className="mt-2 text-sm font-semibold">
                Only an admin or manager can release this bike. Call your admin.
              </p>
            )}
          </div>
        )}

        <Card>
          <p className="text-sm text-muted">
            Parked {formatDuration(fee.minutesParked)} · {describeFee(fee)}
          </p>
          <p className="mt-1 text-sm text-muted">
            Fee {formatMoney(fee.total, currency)}
            {session.amountPaid > 0 && ` − paid ${formatMoney(session.amountPaid, currency)}`}
          </p>
          <p className="mt-2 text-sm font-medium">{due > 0 ? "To pay now" : "Nothing to pay"}</p>
          <p className="text-4xl font-bold tabular-nums">{formatMoney(due, currency)}</p>
          {due > 0 && (
            <PaymentFields
              method={method}
              setMethod={setMethod}
              reference={reference}
              setReference={setReference}
            />
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              className="mt-1 size-5 shrink-0 accent-[var(--brand)]"
            />
            <span>
              The slip shows ticket <strong className="font-mono">{session.ticketNo}</strong> and
              the person collecting is <strong>{session.customerName}</strong> (or someone they
              sent, confirmed by phone).
            </span>
          </label>
          {hasBelongings && (
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={returned}
                onChange={(e) => setReturned(e.target.checked)}
                className="mt-1 size-5 shrink-0 accent-[var(--brand)]"
              />
              <span>
                Returned:{" "}
                <strong className="capitalize">
                  {[...session.belongings, session.belongingsNote].filter(Boolean).join(", ")}
                </strong>
              </span>
            </label>
          )}
        </Card>

        {error && <Alert>{error}</Alert>}

        <Button type="submit" size="lg" fullWidth disabled={pending || blocked}>
          <LogOut className="size-5" aria-hidden="true" />
          {pending
            ? "Releasing…"
            : due > 0
              ? `Take ${formatMoney(due, currency)} & release`
              : "Release bike"}
        </Button>
      </form>
      <div className="mt-4">
        <RequestActions session={session} due={due} />
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: ParkingSession["status"] }) {
  const styles: Record<ParkingSession["status"], [string, string]> = {
    parked: ["Inside", "bg-brand-soft text-brand-strong"],
    pending_approval: ["Waiting for admin", "bg-warning-soft text-foreground"],
    released: ["Released", "bg-surface-muted text-muted"],
    void: ["Cancelled", "bg-danger-soft text-danger"],
  };
  const [label, cls] = styles[status];
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{label}</span>;
}

/** "Rider can't pay" (credit) and "Entered by mistake" (void) requests. */
function RequestActions({ session, due }: { session: ParkingSession; due: number }) {
  const { org, member } = useOrg();
  const [kind, setKind] = useState<"credit" | "void" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const canCredit = due > 0 && org.settings.allowCreditRelease;
  const canVoid = session.amountPaid === 0;
  if (!canCredit && !canVoid) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!kind) return;
    if (reason.trim().length < 3) {
      setError("Give a short reason for the admin.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await requestApproval(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        session,
        kind,
        kind === "credit" ? due : 0,
        reason.trim(),
      );
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  if (!kind) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
        {canCredit && (
          <Button variant="secondary" onClick={() => setKind("credit")}>
            Rider can&apos;t pay — ask admin
          </Button>
        )}
        {canVoid && (
          <Button variant="ghost" onClick={() => setKind("void")}>
            Entered by mistake — cancel
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <h2 className="font-semibold">
          {kind === "credit"
            ? "Ask the admin to release on credit"
            : "Ask the admin to cancel this entry"}
        </h2>
        <p className="text-sm text-muted">
          {kind === "credit"
            ? `The bike stays inside until the admin approves. If approved, ${formatMoney(due, org.settings.currency)} (or the fee at that time) becomes the rider's debt.`
            : "Use this only for a mistaken entry (wrong plate, double entry). The bike is removed from the yard if approved."}
        </p>
        <Field
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={200}
          required
          placeholder={
            kind === "credit" ? "e.g. Will pay tomorrow morning" : "e.g. Typed the wrong plate"
          }
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setKind(null)} disabled={pending}>
            Back
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Sending…" : "Send request"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** While a request is open: staff wait; the admin approves or rejects here. */
function PendingApprovalPanel({ session }: { session: ParkingSession }) {
  const { org, member, can } = useOrg();
  const approval = useApproval(org.id, session.pendingApprovalId);
  const now = useNow(15_000);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = org.settings.currency;
  const fee = calculateFee({
    checkIn: session.checkInAt ?? now,
    checkOut: now,
    plan: session.rate,
    timeZone: session.timeZone,
  }).total;
  const credit = Math.max(0, fee - session.amountPaid);

  async function decide(approve: boolean) {
    if (!approval) return;
    setPending(true);
    setError(null);
    try {
      const at = new Date();
      const finalFee = calculateFee({
        checkIn: session.checkInAt ?? at,
        checkOut: at,
        plan: session.rate,
        timeZone: session.timeZone,
      }).total;
      await decideApproval(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        approval,
        session,
        { approve, fee: finalFee },
      );
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="mt-4 border-accent/50">
      <p className="text-sm font-semibold text-accent">Waiting for admin approval</p>
      {approval ? (
        <>
          <h2 className="mt-1 text-lg font-bold">
            {approval.kind === "credit" ? "Release on credit" : "Cancel this entry (void)"}
          </h2>
          <p className="mt-1 text-sm">
            &ldquo;{approval.reason}&rdquo; — {approval.requestedByName}
          </p>
          {approval.kind === "credit" && (
            <p className="mt-2 text-sm text-muted">
              If approved now: fee {formatMoney(fee, currency)}, paid{" "}
              {formatMoney(session.amountPaid, currency)},{" "}
              <strong>{formatMoney(credit, currency)}</strong> becomes the rider&apos;s debt.
            </p>
          )}
        </>
      ) : (
        <div className="mt-2 h-10 animate-pulse rounded-lg bg-surface-muted" />
      )}
      {can("approvals.decide") ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button onClick={() => decide(true)} disabled={pending || !approval} fullWidth>
            Approve
          </Button>
          <Button
            variant="secondary"
            onClick={() => decide(false)}
            disabled={pending || !approval}
            fullWidth
          >
            Reject
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Keep the bike until the admin decides. You&apos;ll see the result here.
        </p>
      )}
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
    </Card>
  );
}
