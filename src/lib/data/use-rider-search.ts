"use client";

import { collection, documentId, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import { matchesRest, parseSearch } from "@/lib/search";
import type { Customer, Motorcycle } from "@/types/models";
import { customerFromSnap, motorcycleFromSnap } from "./converters";

export type RiderSearchResult = {
  loading: boolean;
  riders: Customer[];
  bikes: Motorcycle[];
  error: string | null;
};

/**
 * Search riders by name or phone and bikes by plate (prefix), debounced.
 * With nothing typed, shows the most recently registered riders.
 */
export function useRiderSearch(orgId: string, text: string): RiderSearchResult {
  const [result, setResult] = useState<RiderSearchResult>({
    loading: true,
    riders: [],
    bikes: [],
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setResult((r) => ({ ...r, loading: true }));
      const { db } = getClientFirebase();
      const customers = collection(db, "organizations", orgId, "customers");
      const motorcycles = collection(db, "organizations", orgId, "motorcycles");
      try {
        const q = parseSearch(text);
        const plateKeyPrefix = text.toUpperCase().replace(/[^A-Z0-9]/g, "");

        const ridersPromise =
          q.kind === "empty"
            ? getDocs(query(customers, orderBy("createdAt", "desc"), limit(20)))
            : getDocs(
                query(customers, where("searchTokens", "array-contains", q.token), limit(25)),
              );

        const bikesPromise =
          // Any non-phone text may be the start of a plate ("UEK", "UEK 12").
          q.kind !== "phone" && plateKeyPrefix.length >= 2 && plateKeyPrefix.length <= 10
            ? getDocs(
                query(
                  motorcycles,
                  orderBy(documentId()),
                  where(documentId(), ">=", plateKeyPrefix),
                  where(documentId(), "<", `${plateKeyPrefix}`),
                  limit(10),
                ),
              )
            : null;

        const [riderSnap, bikeSnap] = await Promise.all([ridersPromise, bikesPromise]);
        if (cancelled) return;

        let riders = riderSnap.docs.map(customerFromSnap).filter((c): c is Customer => !!c);
        if (q.kind === "name" && q.rest.length) {
          riders = riders.filter((r) => matchesRest(r.name, q.rest));
        }
        const bikes = bikeSnap
          ? bikeSnap.docs.map(motorcycleFromSnap).filter((m): m is Motorcycle => !!m)
          : [];
        setResult({ loading: false, riders, bikes, error: null });
      } catch (err) {
        console.error("Rider search failed", err);
        if (!cancelled) {
          setResult({ loading: false, riders: [], bikes: [], error: "Search failed. Try again." });
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orgId, text]);

  return result;
}
