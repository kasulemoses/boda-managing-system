"use client";

import { Pencil, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { cn } from "@/lib/cn";
import { saveBranch, setBranchActive } from "@/lib/data/organizations";
import { useBranches } from "@/lib/data/use-branches";
import { branchSchema, ticketPrefixFor } from "@/lib/validation/organization";
import type { Branch } from "@/types/models";

export function BranchesCard() {
  const { org, member } = useOrg();
  const branches = useBranches(org.id);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actor = { uid: member.uid, displayName: member.displayName };
  const activeCount = branches?.filter((b) => b.active).length ?? 0;

  async function toggle(branch: Branch) {
    if (branch.active && activeCount <= 1) {
      setError("You need at least one active branch.");
      return;
    }
    setError(null);
    try {
      await setBranchActive(org.id, actor, branch.id, !branch.active);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Branches</h2>
        {editing !== "new" && (
          <Button variant="ghost" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" />
            Add branch
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">
        Each branch has its own ticket numbers. Staff choose their branch when starting a shift.
      </p>
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}

      {editing === "new" && (
        <BranchForm
          taken={branches?.map((b) => b.ticketPrefix) ?? []}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            await saveBranch(org.id, actor, input);
            setEditing(null);
          }}
        />
      )}

      {branches === null ? (
        <div className="mt-4 h-10 animate-pulse rounded-lg bg-surface-muted" />
      ) : (
        <ul className="mt-3 divide-y divide-border text-sm">
          {branches.map((b) =>
            editing === b.id ? (
              <li key={b.id} className="py-2">
                <BranchForm
                  branch={b}
                  taken={branches.filter((x) => x.id !== b.id).map((x) => x.ticketPrefix)}
                  onCancel={() => setEditing(null)}
                  onSave={async (input) => {
                    await saveBranch(org.id, actor, input, b.id);
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li
                key={b.id}
                className={cn("flex flex-wrap items-center gap-3 py-3", !b.active && "opacity-60")}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {b.name}
                    {!b.active && (
                      <span className="ml-2 text-xs font-normal text-muted">(off)</span>
                    )}
                  </p>
                  <p className="truncate text-muted">
                    {[b.location, b.capacity ? `${b.capacity} spaces` : null]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-surface-muted px-2 py-1 font-mono text-xs">
                  {b.ticketPrefix}-0001
                </span>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    onClick={() => setEditing(b.id)}
                    aria-label={`Edit ${b.name}`}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" onClick={() => toggle(b)}>
                    {b.active ? "Turn off" : "Turn on"}
                  </Button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}

function BranchForm({
  branch,
  taken,
  onCancel,
  onSave,
}: {
  branch?: Branch;
  taken: string[];
  onCancel: () => void;
  onSave: (input: ReturnType<typeof branchSchema.parse>) => Promise<void>;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [prefix, setPrefix] = useState(branch?.ticketPrefix ?? "");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = branchSchema.safeParse({
      name: String(form.get("name") ?? ""),
      location: String(form.get("location") ?? ""),
      ticketPrefix: prefix || ticketPrefixFor(String(form.get("name") ?? "")),
      capacity: String(form.get("capacity") ?? ""),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    if (taken.includes(parsed.data.ticketPrefix)) {
      setErrors({ ticketPrefix: "Another branch already uses this prefix." });
      return;
    }
    setErrors({});
    setPending(true);
    setFormError(null);
    try {
      await onSave(parsed.data);
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-3 flex flex-col gap-3 rounded-xl border border-border p-4"
      noValidate
    >
      {formError && <Alert>{formError}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Branch name"
          name="name"
          required
          defaultValue={branch?.name}
          error={errors.name}
        />
        <Field
          label="Location / landmark"
          name="location"
          defaultValue={branch?.location ?? ""}
          error={errors.location}
        />
        <Field
          label="Ticket prefix"
          value={prefix}
          onChange={(e) =>
            setPrefix(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, 3),
            )
          }
          placeholder="e.g. N"
          hint="Tickets look like N-0001. Leave empty to use the first letter."
          error={errors.ticketPrefix}
        />
        <Field
          label="Spaces (capacity)"
          name="capacity"
          inputMode="numeric"
          defaultValue={branch?.capacity ? String(branch.capacity) : ""}
          error={errors.capacity}
        />
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : branch ? "Save branch" : "Add branch"}
        </Button>
      </div>
    </form>
  );
}
