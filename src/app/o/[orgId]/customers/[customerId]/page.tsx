"use client";

import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { AlertTriangle, ArrowLeft, Bike, ChevronRight, Pencil, Phone, Plus } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import {
  BIKE_FIELDS,
  BikeFields,
  pick,
  RIDER_FIELDS,
  RiderFields,
} from "@/components/riders/form-fields";
import { StoredPhoto } from "@/components/photos/photo";
import { PhotoEditor } from "@/components/photos/photo-editor";
import { CollectDebt } from "@/components/sessions/collect-debt";
import { VisitHistory } from "@/components/sessions/visit-history";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { formatPhone } from "@/lib/auth/identity";
import { customerFromSnap, motorcycleFromSnap } from "@/lib/data/converters";
import { addBikeToRider, setRiderPhoto, updateRider } from "@/lib/data/riders";
import { getClientFirebase } from "@/lib/firebase/client";
import { formatMoney } from "@/lib/format";
import { bikeSchema, fieldErrors, riderSchema } from "@/lib/validation/riders";
import { VEHICLE_LABELS, type Customer, type Motorcycle } from "@/types/models";

export default function RiderPage({ params }: PageProps<"/o/[orgId]/customers/[customerId]">) {
  const { customerId } = use(params);
  const { org, member, can } = useOrg();
  const [rider, setRider] = useState<Customer | null | undefined>(undefined);
  const [bikes, setBikes] = useState<Motorcycle[]>([]);
  const [nin, setNin] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "addBike">("view");
  const [notice, setNotice] = useState<string | null>(null);
  const canSeeKyc = can("kyc.view");
  const actor = { uid: member.uid, displayName: member.displayName };

  useEffect(() => {
    const { db } = getClientFirebase();
    const unsubRider = onSnapshot(
      doc(db, "organizations", org.id, "customers", customerId),
      (snap) => setRider(customerFromSnap(snap)),
      () => setRider(null),
    );
    const unsubBikes = onSnapshot(
      query(
        collection(db, "organizations", org.id, "motorcycles"),
        where("riderIds", "array-contains", customerId),
      ),
      (snap) =>
        setBikes(snap.docs.map(motorcycleFromSnap).filter((m): m is Motorcycle => m !== null)),
    );
    return () => {
      unsubRider();
      unsubBikes();
    };
  }, [org.id, customerId]);

  useEffect(() => {
    if (!canSeeKyc) return;
    const { db } = getClientFirebase();
    getDoc(doc(db, "organizations", org.id, "customers", customerId, "private", "kyc"))
      .then((snap) => setNin((snap.get("nin") as string | undefined) ?? null))
      .catch(() => setNin(null));
  }, [org.id, customerId, canSeeKyc, rider?.updatedAt]);

  if (rider === undefined) {
    return <div className="mx-auto h-64 max-w-4xl animate-pulse rounded-2xl bg-surface-muted" />;
  }
  if (rider === null) {
    return (
      <div className="mx-auto max-w-4xl">
        <p className="text-muted">This rider doesn&apos;t exist.</p>
        <Link href={`/o/${org.id}/customers`} className="mt-2 inline-block text-brand">
          Back to riders
        </Link>
      </div>
    );
  }

  const details: [string, string | null][] = [
    ["Second phone", rider.altPhone ? formatPhone(rider.altPhone) : null],
    ["Stage / SACCO", rider.stage],
    [
      "Next of kin",
      [rider.nextOfKinName, formatPhone(rider.nextOfKinPhone)].filter(Boolean).join(" · ") || null,
    ],
    ...(canSeeKyc ? ([["National ID (NIN)", nin]] as [string, string | null][]) : []),
    ["Notes", rider.notes],
    ["Registered", rider.createdAt?.toLocaleDateString("en-UG", { dateStyle: "medium" }) ?? null],
  ];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <title>{`${rider.name} · ${org.name}`}</title>
      <Link
        href={`/o/${org.id}/customers`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Riders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <StoredPhoto
            path={rider.photoPath}
            alt={`Photo of ${rider.name}`}
            fallback="rider"
            className="size-16 shrink-0 rounded-full sm:size-20"
            zoomable
          />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
              {rider.name}
            </h1>
            <a
              href={`tel:+${rider.phone}`}
              className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-brand hover:underline"
            >
              <Phone className="size-4" aria-hidden="true" />
              {formatPhone(rider.phone)}
            </a>
          </div>
        </div>
        {rider.balance > 0 && (
          <span className="rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold">
            Owes {formatMoney(rider.balance, org.settings.currency)}
          </span>
        )}
      </div>

      {notice && (
        <div className="mt-4">
          <Alert tone="info">{notice}</Alert>
        </div>
      )}

      <CollectDebt rider={rider} />

      {mode === "edit" ? (
        <EditRider
          orgId={org.id}
          actor={actor}
          rider={rider}
          canSeeKyc={canSeeKyc}
          nin={nin}
          onDone={(msg) => {
            setMode("view");
            setNotice(msg);
          }}
        />
      ) : (
        <Card className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Details</h2>
            <Button variant="ghost" onClick={() => setMode("edit")}>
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

      <section className="mt-6" aria-label="Bikes">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Bikes</h2>
          {mode !== "addBike" && (
            <Button variant="secondary" onClick={() => setMode("addBike")}>
              <Plus className="size-4" aria-hidden="true" />
              Add bike
            </Button>
          )}
        </div>

        {mode === "addBike" && (
          <AddBike
            orgId={org.id}
            actor={actor}
            customerId={rider.id}
            onCancel={() => setMode("view")}
            onDone={(msg) => {
              setMode("view");
              setNotice(msg);
            }}
          />
        )}

        <Card className="mt-3 p-0">
          {bikes.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">No bikes linked yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {bikes.map((b) => (
                <li key={b.plateKey}>
                  <Link
                    href={`/o/${org.id}/bikes/${b.plateKey}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
                  >
                    <Bike className="size-5 shrink-0 text-brand" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono font-semibold">{b.plate}</span>
                      <span className="block truncate text-sm text-muted">
                        {[b.make, b.model, b.colour].filter(Boolean).join(" · ") ||
                          VEHICLE_LABELS[b.category]}
                        {b.ownerName && ` · Owner: ${b.ownerName}`}
                      </span>
                    </span>
                    {b.watchlist.flagged && (
                      <span className="flex shrink-0 items-center gap-1 rounded-lg bg-danger-soft px-2 py-1 text-xs font-semibold text-danger">
                        <AlertTriangle className="size-3.5" aria-hidden="true" />
                        Flagged
                      </span>
                    )}
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <div className="mt-6">
        <PhotoEditor
          kind="rider"
          title="Rider's photo"
          path={rider.photoPath}
          onSave={(photo) => setRiderPhoto(org.id, actor, rider.id, photo)}
        />
      </div>

      <VisitHistory field="customerId" value={rider.id} />
    </div>
  );
}

type Actor = { uid: string; displayName: string };

function EditRider({
  orgId,
  actor,
  rider,
  canSeeKyc,
  nin,
  onDone,
}: {
  orgId: string;
  actor: Actor;
  rider: Customer;
  canSeeKyc: boolean;
  nin: string | null;
  onDone: (message: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = riderSchema.safeParse(pick(new FormData(event.currentTarget), RIDER_FIELDS));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await updateRider(orgId, actor, rider.id, parsed.data, canSeeKyc);
      onDone("Rider details saved.");
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="mt-6">
      <h2 className="mb-4 font-semibold">Edit details</h2>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {formError && <Alert>{formError}</Alert>}
        <RiderFields errors={errors} defaults={rider} showNin={canSeeKyc} ninDefault={nin} />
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

function AddBike({
  orgId,
  actor,
  customerId,
  onCancel,
  onDone,
}: {
  orgId: string;
  actor: Actor;
  customerId: string;
  onCancel: () => void;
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
      const result = await addBikeToRider(orgId, actor, customerId, parsed.data);
      onDone(
        result.linkedExisting
          ? "That plate was already registered — this rider has been added to it."
          : "Bike added.",
      );
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <Card className="mt-3">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {formError && <Alert>{formError}</Alert>}
        <BikeFields errors={errors} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Add bike"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
