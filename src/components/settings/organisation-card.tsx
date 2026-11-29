"use client";

import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone } from "@/lib/auth/identity";
import { updateOrganization } from "@/lib/data/organizations";
import { orgUpdateSchema } from "@/lib/validation/organization";

export function OrganisationCard() {
  const { org, member } = useOrg();
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);

  const rows: [string, string][] = [
    ["Business name", org.name],
    ["Phone", formatPhone(org.phone) || "—"],
    [
      "Release on credit",
      org.settings.allowCreditRelease ? "Allowed (with your approval)" : "Not allowed",
    ],
    ["Receipt message", org.settings.receiptFooter || "—"],
    ["Currency", org.settings.currency],
    ["Time zone", org.settings.timezone],
  ];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = orgUpdateSchema.safeParse({
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      receiptFooter: String(form.get("receiptFooter") ?? ""),
      allowCreditRelease: form.get("allowCreditRelease") === "on",
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setFormError(null);
    setPending(true);
    try {
      await updateOrganization(
        org,
        { uid: member.uid, displayName: member.displayName },
        parsed.data,
      );
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setFormError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Organisation</h2>
        {!editing && (
          <Button
            variant="ghost"
            onClick={() => {
              setEditing(true);
              setSaved(false);
            }}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </Button>
        )}
      </div>

      {saved && !editing && (
        <div className="mt-3">
          <Alert tone="info">Saved.</Alert>
        </div>
      )}

      {editing ? (
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4" noValidate>
          {formError && <Alert>{formError}</Alert>}
          <Field
            label="Business name"
            name="name"
            required
            defaultValue={org.name}
            error={errors.name}
          />
          <Field
            label="Business phone"
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={formatPhone(org.phone)}
            error={errors.phone}
          />
          <Field
            label="Message on receipts"
            name="receiptFooter"
            defaultValue={org.settings.receiptFooter}
            maxLength={200}
            error={errors.receiptFooter}
          />
          <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">Allow release on credit</span>
              <span className="block text-sm text-muted">
                Staff can ask you to release a bike when the rider can&apos;t pay. You approve each
                one.
              </span>
            </span>
            <input
              type="checkbox"
              name="allowCreditRelease"
              defaultChecked={org.settings.allowCreditRelease}
              className="mt-1 size-6 shrink-0 accent-[var(--brand)]"
            />
          </label>
          <p className="text-xs text-muted">
            Currency ({org.settings.currency}) and time zone ({org.settings.timezone}) can&apos;t be
            changed, because prices and history depend on them.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="mt-2 divide-y divide-border text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
