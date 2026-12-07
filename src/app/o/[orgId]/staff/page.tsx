"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { UserPlus } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone, normalizePhone } from "@/lib/auth/identity";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES, type Role } from "@/lib/auth/roles";
import { cn } from "@/lib/cn";
import { memberFromData } from "@/lib/data/converters";
import { createStaffMember, updateMember } from "@/lib/data/staff";
import { getClientFirebase } from "@/lib/firebase/client";
import { newStaffSchema } from "@/lib/validation/staff";
import type { Member } from "@/types/models";

export default function StaffPage() {
  const { org, member: me, can } = useOrg();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(collection(db, "organizations", org.id, "members"), (snap) => {
      const list = snap.docs
        .map((d) => memberFromData(d.data()))
        .filter((m): m is Member => m !== null)
        .sort(
          (a, b) =>
            ROLES.indexOf(a.role) - ROLES.indexOf(b.role) ||
            a.displayName.localeCompare(b.displayName),
        );
      setMembers(list);
    });
  }, [org.id]);

  if (!can("staff.manage")) {
    return <p className="text-muted">Only admins can manage staff.</p>;
  }

  const actor = { uid: me.uid, displayName: me.displayName };

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`Staff · ${org.name}`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Staff</h1>
          <p className="mt-1 text-muted">Who can sign in to {org.name}, and what they can do.</p>
        </div>
        {!showForm && (
          <Button onClick={() => setShowForm(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            Add staff
          </Button>
        )}
      </div>

      {notice && (
        <div className="mt-4">
          <Alert tone="info">{notice}</Alert>
        </div>
      )}

      {showForm && (
        <AddStaffForm
          orgId={org.id}
          actor={actor}
          existing={members ?? []}
          onCancel={() => setShowForm(false)}
          onAdded={(name, phone) => {
            setShowForm(false);
            setNotice(
              `${name} can now sign in with phone ${formatPhone(normalizePhone(phone))} and the password you set.`,
            );
          }}
        />
      )}

      <Card className="mt-6 p-0">
        {members === null ? (
          <div className="m-5 h-24 animate-pulse rounded-xl bg-surface-muted" />
        ) : (
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <MemberRow
                key={m.uid}
                orgId={org.id}
                actor={actor}
                member={m}
                isMe={m.uid === me.uid}
              />
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">What each role can do</h2>
        <dl className="mt-3 flex flex-col gap-3 text-sm">
          {ROLES.map((role) => (
            <div key={role}>
              <dt className="font-medium">{ROLE_LABELS[role]}</dt>
              <dd className="text-muted">{ROLE_DESCRIPTIONS[role]}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

function MemberRow({
  orgId,
  actor,
  member,
  isMe,
}: {
  orgId: string;
  actor: { uid: string; displayName: string };
  member: Member;
  isMe: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const disabled = member.status === "disabled";

  async function change(changes: { role?: Role; status?: Member["status"] }) {
    setPending(true);
    setError(null);
    try {
      await updateMember(orgId, actor, member, changes);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <li
      className={cn(
        "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5",
        disabled && "opacity-60",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {member.displayName || "Unnamed"}
          {isMe && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}
        </p>
        <p className="truncate text-sm text-muted">
          {member.loginType === "phone" ? formatPhone(member.phone) : member.email}
          {disabled && " · Disabled"}
        </p>
        {error && <p className="mt-1 text-sm text-danger">{error}</p>}
      </div>

      {isMe ? (
        <span className="self-start rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-medium text-brand-strong sm:self-center">
          {ROLE_LABELS[member.role]}
        </span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`role-${member.uid}`}>
            Role for {member.displayName}
          </label>
          <select
            id={`role-${member.uid}`}
            value={member.role}
            disabled={pending}
            onChange={(e) => change({ role: e.target.value as Role })}
            className="min-h-11 rounded-xl border border-border bg-surface px-3 text-sm"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <Button
            variant={disabled ? "secondary" : "ghost"}
            disabled={pending}
            onClick={() => change({ status: disabled ? "active" : "disabled" })}
            className={disabled ? undefined : "text-danger"}
          >
            {disabled ? "Enable" : "Disable"}
          </Button>
        </div>
      )}
    </li>
  );
}

function AddStaffForm({
  orgId,
  actor,
  existing,
  onCancel,
  onAdded,
}: {
  orgId: string;
  actor: { uid: string; displayName: string };
  existing: Member[];
  onCancel: () => void;
  onAdded: (name: string, phone: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const existingPhones = useMemo(() => new Set(existing.map((m) => m.phone)), [existing]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = newStaffSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    const input = parsed.data;
    if (existingPhones.has(normalizePhone(input.phone))) {
      setErrors({ phone: "This phone number is already on your staff list." });
      return;
    }

    setPending(true);
    setFormError(null);
    try {
      await createStaffMember(orgId, actor, { ...input, branchIds: [] });
      onAdded(input.displayName, input.phone);
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="font-semibold">Add a staff member</h2>
      <p className="mt-1 text-sm text-muted">
        They will sign in with their phone number and the password you set here. Tell them the
        password in person.
      </p>
      <form onSubmit={onSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
        {formError && (
          <div className="sm:col-span-2">
            <Alert>{formError}</Alert>
          </div>
        )}
        <Field
          label="Full name"
          name="displayName"
          required
          autoComplete="off"
          error={errors.displayName}
        />
        <Field
          label="Phone number"
          name="phone"
          type="tel"
          inputMode="tel"
          required
          placeholder="07XX XXX XXX"
          autoComplete="off"
          error={errors.phone}
        />
        <Field
          label="Password"
          name="password"
          type="text"
          required
          minLength={6}
          autoComplete="new-password"
          hint="At least 6 characters."
          error={errors.password}
        />
        <Select label="Role" name="role" defaultValue="staff" error={errors.role}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add staff member"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
