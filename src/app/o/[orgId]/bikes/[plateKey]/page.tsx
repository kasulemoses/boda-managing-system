"use client";

import { collection, doc, documentId, onSnapshot, query, where } from "firebase/firestore";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Pencil,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { use, useEffect, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { BIKE_FIELDS, BikeFields, pick } from "@/components/riders/form-fields";
import { PhotoEditor } from "@/components/photos/photo-editor";
import { VisitHistory } from "@/components/sessions/visit-history";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone } from "@/lib/auth/identity";
import { customerFromSnap, motorcycleFromSnap } from "@/lib/data/converters";
import { setBikePhoto, setWatchlist, updateBike } from "@/lib/data/riders";
import { getClientFirebase } from "@/lib/firebase/client";
import { bikeSchema, fieldErrors } from "@/lib/validation/riders";
import { VEHICLE_LABELS, type Customer, type Motorcycle } from "@/types/models";

type Actor = { uid: string; displayName: string };

export default function BikePage({ params }: PageProps<"/o/[orgId]/bikes/[plateKey]">) {
  const { plateKey } = use(params);
  const { org, member, can } = useOrg();
  const [bike, setBike] = useState<Motorcycle | null | undefined>(undefined);
  const [riders, setRiders] = useState<Customer[]>([]);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const actor = { uid: member.uid, displayName: member.displayName };
  const riderIdsKey = bike?.riderIds.join(",") ?? "";

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      doc(db, "organizations", org.id, "motorcycles", plateKey),
      (snap) => setBike(motorcycleFromSnap(snap)),
      () => setBike(null),
    );
  }, [org.id, plateKey]);

  useEffect(() => {
    const ids = riderIdsKey ? riderIdsKey.split(",").slice(0, 30) : [];
    if (ids.length === 0) return;
    const { db } = getClientFirebase();
    return onSnapshot(
      query(collection(db, "organizations", org.id, "customers"), where(documentId(), "in", ids)),
      (snap) => setRiders(snap.docs.map(customerFromSnap).filter((c): c is Customer => !!c)),
    );
  }, [org.id, riderIdsKey]);

  // With no linked riders there's nothing to load; ignore any stale list.
  const linkedRiders = riderIdsKey ? riders : [];

  if (bike === undefined) {
    return <div className="mx-auto h-64 max-w-4xl animate-pulse rounded-2xl bg-surface-muted" />;
  }
  if (bike === null) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-muted">No bike with plate {plateKey} is registered.</p>
        <Link href={`/o/${org.id}/customers`} className="mt-2 inline-block text-brand">
          Back to riders
        </Link>
      </div>
    );
  }

  const details: [string, string | null][] = [
    ["Type", VEHICLE_LABELS[bike.category]],
    ["Make / model", [bike.make, bike.model].filter(Boolean).join(" ") || null],
    ["Colour", bike.colour],
    ["Chassis number", bike.chassisNo],
    ["Engine number", bike.engineNo],
    [
      "Owner",
      [bike.ownerName, formatPhone(bike.ownerPhone)].filter(Boolean).join(" · ") || "Same as rider",
    ],
  ];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`${bike.plate} · ${org.name}`}</title>
      <Link
        href={`/o/${org.id}/customers`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Riders & bikes
      </Link>
      <h1 className="font-mono text-3xl font-bold tracking-tight">{bike.plate}</h1>

      {bike.watchlist.flagged && (
        <div
          role="alert"
          className="mt-4 flex gap-3 rounded-2xl border border-danger/40 bg-danger-soft p-4 text-danger"
        >
          <AlertTriangle className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">On the watchlist</p>
            <p className="text-sm">{bike.watchlist.reason || "No reason given."}</p>
            {bike.watchlist.at && (
              <p className="mt-1 text-xs opacity-80">
                Flagged{" "}
                {bike.watchlist.at.toLocaleString("en-UG", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-4">
          <Alert tone="info">{notice}</Alert>
        </div>
      )}

      {editing ? (
        <EditBike
          orgId={org.id}
          actor={actor}
          bike={bike}
          onDone={(msg) => {
            setEditing(false);
            if (msg) setNotice(msg);
          }}
        />
      ) : (
        <Card className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Details</h2>
            <Button variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden="true" />
              Edit
            </Button>
          </div>
          <dl className="mt-2 divide-y divide-border text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium break-words">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      <div className="mt-6">
        <PhotoEditor
          kind="bike"
          title="Bike photo"
          path={bike.photoPath}
          onSave={(photo) => setBikePhoto(org.id, actor, bike.plateKey, photo)}
        />
      </div>

      <section className="mt-6" aria-label="Riders">
        <h2 className="font-semibold">Riders who use this bike</h2>
        <Card className="mt-3 p-0">
          {linkedRiders.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">No riders linked.</p>
          ) : (
            <ul className="divide-y divide-border">
              {linkedRiders.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/o/${org.id}/customers/${r.id}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.name}</span>
                      <span className="block text-sm text-muted">{formatPhone(r.phone)}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <VisitHistory field="plateKey" value={bike.plateKey} />

      {can("watchlist.manage") && (
        <WatchlistControl
          orgId={org.id}
          actor={actor}
          bike={bike}
          onDone={(msg) => setNotice(msg)}
        />
      )}
    </div>
  );
}

function EditBike({
  orgId,
  actor,
  bike,
  onDone,
}: {
  orgId: string;
  actor: Actor;
  bike: Motorcycle;
  onDone: (message: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = bikeSchema.safeParse(pick(new FormData(event.currentTarget), BIKE_FIELDS));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const { plate: _plate, ...rest } = parsed.data;
      void _plate;
      await updateBike(orgId, actor, bike.plateKey, rest);
      onDone("Bike details saved.");
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="mb-1 font-semibold">Edit bike</h2>
      <p className="mb-4 text-sm text-muted">The plate can&apos;t be changed.</p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {formError && <Alert>{formError}</Alert>}
        <BikeFields errors={errors} defaults={bike} plateLocked />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => onDone("")} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function WatchlistControl({
  orgId,
  actor,
  bike,
  onDone,
}: {
  orgId: string;
  actor: Actor;
  bike: Motorcycle;
  onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const flagged = bike.watchlist.flagged;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!flagged && reason.trim().length < 3) {
      setError("Say why this bike is flagged (e.g. reported stolen).");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await setWatchlist(orgId, actor, bike.plateKey, !flagged, flagged ? null : reason.trim());
      setReason("");
      onDone(
        flagged
          ? "Removed from the watchlist."
          : "Added to the watchlist. Staff will see an alert.",
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="flex items-center gap-2 font-semibold">
        {flagged ? (
          <ShieldCheck className="size-5 text-brand" aria-hidden="true" />
        ) : (
          <ShieldAlert className="size-5 text-danger" aria-hidden="true" />
        )}
        Watchlist
      </h2>
      <p className="mt-1 text-sm text-muted">
        {flagged
          ? "Clear the flag once the issue is resolved."
          : "Flag a bike that is reported stolen, banned, or must not be released. Staff will see a red alert."}
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        {!flagged && (
          <div className="flex-1">
            <Field
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Reported stolen, police case 123/2026"
              maxLength={200}
              required
              error={error ?? undefined}
            />
          </div>
        )}
        <Button type="submit" variant={flagged ? "secondary" : "danger"} disabled={pending}>
          {pending ? "Saving…" : flagged ? "Clear flag" : "Flag this bike"}
        </Button>
      </form>
      {flagged && error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Card>
  );
}
