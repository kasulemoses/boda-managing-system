"use client";

import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useOrg } from "@/components/auth/org-provider";
import {
  BIKE_FIELDS,
  BikeFields,
  pick,
  RIDER_FIELDS,
  RiderFields,
} from "@/components/riders/form-fields";
import { PhotoPicker, usePhotoPicker } from "@/components/photos/photo-picker";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import { motorcycleFromSnap } from "@/lib/data/converters";
import { registerRider } from "@/lib/data/riders";
import { getClientFirebase } from "@/lib/firebase/client";
import { plateKey } from "@/lib/plates";
import { bikeSchema, fieldErrors, riderSchema } from "@/lib/validation/riders";

export default function NewRiderPage() {
  const { org, member } = useOrg();
  const router = useRouter();
  const [withBike, setWithBike] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [plateNotice, setPlateNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const riderPhoto = usePhotoPicker("rider");
  const bikePhoto = usePhotoPicker("bike");

  async function checkPlate(plate: string) {
    setPlateNotice(null);
    const key = plateKey(plate);
    if (!key) return;
    const { db } = getClientFirebase();
    const snap = await getDoc(doc(db, "organizations", org.id, "motorcycles", key)).catch(
      () => null,
    );
    const bike = snap ? motorcycleFromSnap(snap) : null;
    if (bike) {
      setPlateNotice(
        `${bike.plate} is already registered${bike.watchlist.flagged ? " and is FLAGGED on the watchlist" : ""}. ` +
          "Saving will add this rider to that bike; its details won't change.",
      );
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const rider = riderSchema.safeParse(pick(form, RIDER_FIELDS));
    const bike = withBike ? bikeSchema.safeParse(pick(form, BIKE_FIELDS)) : null;

    const nextErrors = {
      ...(rider.success ? {} : fieldErrors(rider.error)),
      ...(bike && !bike.success ? fieldErrors(bike.error) : {}),
    };
    setErrors(nextErrors);
    if (!rider.success || (bike && !bike.success)) {
      setFormError("Please fix the highlighted fields.");
      return;
    }

    setFormError(null);
    setPending(true);
    try {
      const result = await registerRider(
        org.id,
        { uid: member.uid, displayName: member.displayName },
        rider.data,
        bike?.success ? bike.data : null,
        { rider: riderPhoto.photos[0]?.blob, bike: bikePhoto.photos[0]?.blob },
      );
      router.replace(`/o/${org.id}/customers/${result.customerId}`);
    } catch (err) {
      setFormError(authErrorMessage(err));
      setPending(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <title>{`Add rider · ${org.name}`}</title>
      <Link
        href={`/o/${org.id}/customers`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Riders
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Add a rider</h1>
      <p className="mt-1 text-muted">Only name and phone are required. Add more any time.</p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-6" noValidate>
        {formError && <Alert>{formError}</Alert>}

        <Card>
          <h2 className="mb-4 font-semibold">Rider</h2>
          <RiderFields errors={errors} showNin />
          <div className="mt-4">
            <PhotoPicker
              picker={riderPhoto}
              label="Rider's photo"
              hint="A clear face photo. Shown at release so staff can confirm who is collecting."
            />
          </div>
        </Card>

        <Card>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
            <span className="font-semibold">Add their bike now</span>
            <input
              type="checkbox"
              checked={withBike}
              onChange={(e) => setWithBike(e.target.checked)}
              className="size-6 accent-[var(--brand)]"
            />
          </label>
          {withBike && (
            <div className="mt-4 flex flex-col gap-4">
              {plateNotice && <Alert tone="warning">{plateNotice}</Alert>}
              <BikeFields errors={errors} onPlateBlur={checkPlate} />
              <PhotoPicker
                picker={bikePhoto}
                label="Bike photo"
                hint="Whole bike with the plate visible."
              />
            </div>
          )}
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link
            href={`/o/${org.id}/customers`}
            className="flex min-h-13 items-center justify-center rounded-xl px-5 font-semibold text-muted hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <Button type="submit" size="lg" disabled={pending || riderPhoto.busy || bikePhoto.busy}>
            {pending
              ? riderPhoto.photos.length || bikePhoto.photos.length
                ? "Uploading photos…"
                : "Saving…"
              : "Save rider"}
          </Button>
        </div>
      </form>
    </div>
  );
}
