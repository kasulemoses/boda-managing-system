"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { homePathFor, useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { isStaffLoginEmail } from "@/lib/auth/identity";
import { createOrganization } from "@/lib/data/organizations";
import { createOrganizationSchema } from "@/lib/validation/organization";

export function OnboardingForm() {
  const auth = useAuth();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const hasParking =
    auth.status === "signedIn" && !!auth.memberships?.some((m) => m.status === "active");

  useEffect(() => {
    if (auth.status === "signedOut") router.replace("/login?mode=signup");
    if (
      auth.status === "signedIn" &&
      auth.memberships &&
      (hasParking || isStaffLoginEmail(auth.user.email))
    ) {
      router.replace(hasParking ? homePathFor(auth.memberships) : "/start");
    }
  }, [auth, hasParking, router]);

  if (auth.status !== "signedIn" || auth.memberships === null || hasParking) {
    return <div className="h-[32rem] animate-pulse rounded-2xl bg-surface-muted" />;
  }
  const user = auth.user;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createOrganizationSchema.safeParse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setErrors({});
    setFormError(null);
    setPending(true);
    try {
      const orgId = await createOrganization(user, parsed.data);
      router.replace(`/o/${orgId}/dashboard`);
    } catch (err) {
      console.error(err);
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Tell us about your parking</h1>
      <p className="mt-1 text-sm text-muted">
        You can change all of this later in Settings. Prices are set in the next step.
      </p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        {formError && <Alert>{formError}</Alert>}

        <Field
          label="Parking business name"
          name="orgName"
          required
          placeholder="e.g. Kasule Boda Parking"
          error={errors.orgName}
        />
        <Field
          label="First branch / location name"
          name="branchName"
          required
          placeholder="e.g. Kireka Stage"
          hint="If you have one parking, use its area name."
          error={errors.branchName}
        />
        <Field
          label="Location / landmark"
          name="location"
          placeholder="e.g. Opposite Kireka market"
          error={errors.location}
        />
        <Field
          label="Your name"
          name="ownerName"
          required
          defaultValue={user.displayName ?? ""}
          autoComplete="name"
          error={errors.ownerName}
        />
        <Field
          label="Business phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07XX XXX XXX"
          error={errors.phone}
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
