"use client";

import { Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/types/models";

/** Cash / MTN MoMo / Airtel Money picker, with the transaction ID for mobile money. */
export function PaymentFields({
  method,
  setMethod,
  reference,
  setReference,
  error,
}: {
  method: PaymentMethod;
  setMethod: (m: PaymentMethod) => void;
  reference: string;
  setReference: (r: string) => void;
  error?: string;
}) {
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-3 gap-2">
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={method === m}
            onClick={() => setMethod(m)}
            className={cn(
              "min-h-12 rounded-xl border px-2 text-sm font-semibold",
              method === m
                ? "border-brand bg-brand-soft text-brand-strong"
                : "border-border text-muted",
            )}
          >
            {PAYMENT_METHOD_LABELS[m]}
          </button>
        ))}
      </div>
      {method !== "cash" && (
        <Field
          label="Transaction ID"
          value={reference}
          onChange={(e) => setReference(e.target.value.toUpperCase())}
          placeholder="From the payment SMS"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={40}
          required
          error={error}
        />
      )}
    </div>
  );
}
