"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Branch, Member } from "@/types/models";
import { branchFromSnap } from "./converters";

/** Live list of the parking's branches. null while loading. */
export function useBranches(orgId: string): Branch[] | null {
  const [branches, setBranches] = useState<Branch[] | null>(null);
  useEffect(() => {
    const { db } = getClientFirebase();
    return onSnapshot(
      query(collection(db, "organizations", orgId, "branches"), orderBy("createdAt")),
      (snap) => setBranches(snap.docs.map(branchFromSnap).filter((b): b is Branch => !!b)),
      () => setBranches([]),
    );
  }, [orgId]);
  return branches;
}

/** Branches this member works at (admins: all active branches). */
export function branchesFor(member: Member, branches: Branch[]): Branch[] {
  const active = branches.filter((b) => b.active);
  if (member.role === "admin" || member.branchIds.length === 0) return active;
  const mine = active.filter((b) => member.branchIds.includes(b.id));
  return mine.length > 0 ? mine : active;
}
