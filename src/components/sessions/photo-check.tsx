"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { StoredPhoto } from "@/components/photos/photo";
import { Card } from "@/components/ui/misc";
import { formatPhone } from "@/lib/auth/identity";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Motorcycle, ParkingSession } from "@/types/models";

/**
 * Photos to compare at the gate: the rider's face (is this the right person?),
 * the registered bike, and the condition photos taken when it came in
 * (settles "you scratched my bike" disputes).
 */
export function PhotoCheck({
  session,
  bike,
}: {
  session: ParkingSession;
  bike: Motorcycle | null;
}) {
  const { org } = useOrg();
  const [riderPhoto, setRiderPhoto] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      doc(db, "organizations", org.id, "customers", session.customerId),
      (snap) => setRiderPhoto((snap.get("photoPath") as string | undefined) ?? null),
      () => setRiderPhoto(null),
    );
  }, [org.id, session.customerId]);

  const inside = session.status === "parked" || session.status === "pending_approval";
  const hasAnything = riderPhoto || bike?.photoPath || session.photos.length > 0;
  if (!inside && session.photos.length === 0) return null;
  if (!hasAnything && riderPhoto !== undefined) {
    return inside ? (
      <p className="mt-4 text-sm text-muted">
        No photos for this rider or bike yet — add them on the rider and bike pages.
      </p>
    ) : null;
  }

  return (
    <Card className="mt-4">
      <h2 className="font-semibold">{inside ? "Check before you release" : "Condition photos"}</h2>
      {inside && (
        <div className="mt-3 flex flex-wrap gap-4">
          <figure className="flex items-center gap-3">
            <StoredPhoto
              path={riderPhoto}
              alt={`Photo of ${session.customerName}`}
              fallback="rider"
              className="size-24 rounded-2xl sm:size-28"
              zoomable
            />
            <figcaption className="text-sm">
              <span className="block font-semibold">{session.customerName}</span>
              <span className="block text-muted">{formatPhone(session.customerPhone)}</span>
              <span className="mt-1 block text-xs text-muted">Is this the person collecting?</span>
            </figcaption>
          </figure>
          {bike?.photoPath && (
            <figure className="flex items-center gap-3">
              <StoredPhoto
                path={bike.photoPath}
                alt={`Photo of ${session.plate}`}
                fallback="bike"
                className="size-24 rounded-2xl sm:size-28"
                zoomable
              />
              <figcaption className="text-sm">
                <span className="block font-mono font-semibold">{session.plate}</span>
                <span className="block text-xs text-muted">Registered bike photo</span>
              </figcaption>
            </figure>
          )}
        </div>
      )}
      {session.photos.length > 0 && (
        <div className={inside ? "mt-4" : "mt-3"}>
          {inside && (
            <p className="text-sm font-medium">Condition when it came in — compare now:</p>
          )}
          <div className="mt-2 grid grid-cols-3 gap-2 sm:max-w-md">
            {session.photos.map((path, i) => (
              <StoredPhoto
                key={path}
                path={path}
                alt={`Condition photo ${i + 1} of ${session.plate}`}
                className="aspect-square w-full rounded-xl"
                zoomable
              />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
