"use client";

import { Clock } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { authErrorMessage } from "@/lib/auth/client-session";
import { openShift } from "@/lib/data/shifts";
import { branchesFor, useBranches } from "@/lib/data/use-branches";
import { useMyShift } from "@/lib/data/use-money";
import type { Shift } from "@/types/models";

/** Form to start a shift with the cash already in the till. */
export function StartShiftForm({ compact = false }: { compact?: boolean }) {
  const { org, member } = useOrg();
  const all = useBranches(org.id);
  const branches = useMemo(() => (all ? branchesFor(member, all) : null), [all, member]);
  const [float, setFloat] = useState("0");
  const [branchId, setBranchId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const branch = branches?.find((b) => b.id === branchId) ?? branches?.[0] ?? null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const amount = Number(float.replace(/[^\d]/g, "") || "0");
    if (!branch) {
      setError("This parking has no active branch.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await openShift(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        branch.id,
        amount,
      );
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className={compact ? "border-accent/50 bg-warning-soft" : undefined}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Clock className="size-5 text-accent" aria-hidden="true" />
        Start your shift
      </h2>
      <p className="mt-1 text-sm text-muted">
        All money you take is recorded in your shift. At closing you count the cash and the system
        shows any shortage.
      </p>
      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field
            label={`Cash already in the till (${org.settings.currency})`}
            inputMode="numeric"
            value={float}
            onChange={(e) => setFloat(e.target.value.replace(/[^\d]/g, ""))}
            hint="Change money you start with. Use 0 if none."
          />
        </div>
        {branches && branches.length > 1 && (
          <div className="flex-1">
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
          </div>
        )}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Starting…" : "Start shift"}
        </Button>
      </form>
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
    </Card>
  );
}

/** Renders `children(shift)` only while the user has an open shift. */
export function ShiftGate({ children }: { children: (shift: Shift) => ReactNode }) {
  const { org, member } = useOrg();
  const shift = useMyShift(org.id, member.uid);
  if (shift === undefined) {
    return <div className="mt-6 h-40 animate-pulse rounded-2xl bg-surface-muted" />;
  }
  if (shift === null) {
    return (
      <div className="mt-6">
        <StartShiftForm compact />
      </div>
    );
  }
  return <>{children(shift)}</>;
}
