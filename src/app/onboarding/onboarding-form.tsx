"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { createOrganization, type OnboardingState } from "./actions";

export function OnboardingForm({ defaultOwnerName }: { defaultOwnerName: string }) {
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(
    createOrganization,
    {},
  );
  const err = state.fieldErrors ?? {};

  return (
    <Card className="p-5 sm:p-6">
      <h1 className="text-2xl font-bold tracking-tight">Tell us about your parking</h1>
      <p className="mt-1 text-sm text-muted">
        You can change all of this later in Settings. Prices are set in the next step.
      </p>

      <form action={formAction} className="mt-6 flex flex-col gap-4">
        {state.error && <Alert>{state.error}</Alert>}

        <Field
          label="Parking business name"
          name="orgName"
          required
          placeholder="e.g. Kasule Boda Parking"
          error={err.orgName}
        />
        <Field
          label="First branch / location name"
          name="branchName"
          required
          placeholder="e.g. Kireka Stage"
          hint="If you have one parking, use its area name."
          error={err.branchName}
        />
        <Field
          label="Location / landmark"
          name="location"
          placeholder="e.g. Opposite Kireka market"
          error={err.location}
        />
        <Field
          label="Your name"
          name="ownerName"
          required
          defaultValue={defaultOwnerName}
          autoComplete="name"
          error={err.ownerName}
        />
        <Field
          label="Business phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07XX XXX XXX"
          error={err.phone}
        />
        <input type="hidden" name="currency" value="UGX" />
        <input type="hidden" name="timezone" value="Africa/Kampala" />

        <Button type="submit" size="lg" fullWidth disabled={pending}>
          {pending ? "Creating…" : "Create my parking"}
        </Button>
      </form>
    </Card>
  );
}
