"use client";

import { Banknote } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { PaymentFields } from "@/components/sessions/payment-fields";
import { ShiftGate } from "@/components/shifts/shift-gate";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { collectDebt } from "@/lib/data/shifts";
import { formatMoney } from "@/lib/format";
import type { Customer, PaymentMethod, Shift } from "@/types/models";

/** Take a payment towards what a rider owes (full or part). */
export function CollectDebt({ rider }: { rider: Customer }) {
  const [open, setOpen] = useState(false);
  const { org } = useOrg();
  if (rider.balance <= 0) return null;

  return (
    <Card className="mt-6 border-accent/50 bg-warning-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Owes</p>
          <p className="text-2xl font-bold tabular-nums">
            {formatMoney(rider.balance, org.settings.currency)}
          </p>
        </div>
        {!open && (
          <Button onClick={() => setOpen(true)}>
            <Banknote className="size-4" aria-hidden="true" />
            Collect payment
          </Button>
        )}
      </div>
      {open && (
        <ShiftGate>
          {(shift) => <DebtForm rider={rider} shift={shift} onDone={() => setOpen(false)} />}
        </ShiftGate>
      )}
    </Card>
  );
}

function DebtForm({ rider, shift, onDone }: { rider: Customer; shift: Shift; onDone: () => void }) {
  const { org, member } = useOrg();
  const [amount, setAmount] = useState(String(rider.balance));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = org.settings.currency;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount || "0");
    if (!Number.isInteger(value) || value <= 0) {
      setError("Enter the amount received.");
      return;
    }
    if (value > rider.balance) {
      setError(`That's more than the rider owes (${formatMoney(rider.balance, currency)}).`);
      return;
    }
    if (method !== "cash" && reference.trim().length < 4) {
      setError("Enter the mobile money transaction ID.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await collectDebt(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        shift,
        rider,
        {
          amount: value,
          method,
          reference: method === "cash" ? null : reference.trim(),
        },
      );
      onDone();
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3" noValidate>
      <Field
        label={`Amount received (${currency})`}
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
        hint="Can be part of the debt."
      />
      <PaymentFields
        method={method}
        setMethod={setMethod}
        reference={reference}
        setReference={setReference}
      />
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : `Take ${formatMoney(Number(amount || "0"), currency)}`}
        </Button>
      </div>
    </form>
  );
}
