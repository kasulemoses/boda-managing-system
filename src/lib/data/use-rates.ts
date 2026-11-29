"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Rate, VehicleCategory } from "@/types/models";
import { rateFromSnap } from "./converters";

/** Live price plans for a parking, keyed by vehicle type. null while loading. */
export function useRates(orgId: string): Partial<Record<VehicleCategory, Rate>> | null {
  const [rates, setRates] = useState<Partial<Record<VehicleCategory, Rate>> | null>(null);

  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      collection(db, "organizations", orgId, "rates"),
      (snap) => {
        const next: Partial<Record<VehicleCategory, Rate>> = {};
        for (const d of snap.docs) {
          const rate = rateFromSnap(d);
          if (rate) next[rate.category] = rate;
        }
        setRates(next);
      },
      () => setRates({}),
    );
  }, [orgId]);

  return rates;
}
