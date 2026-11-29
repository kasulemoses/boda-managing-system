"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { collectionGroup, onSnapshot, query, where } from "firebase/firestore";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { memberFromData } from "@/lib/data/converters";
import { getClientFirebase } from "@/lib/firebase/client";
import type { Member } from "@/types/models";

export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | {
      status: "signedIn";
      user: User;
      /** Every parking this person belongs to (any status). null while loading. */
      memberships: Member[] | null;
      membershipError: string | null;
    };

const AuthContext = createContext<AuthState | null>(null);

/**
 * Tracks the signed-in Firebase user and, live, their memberships across all
 * parkings (`members` documents where uid == me). Role or status changes made
 * by an admin reach the staff member's screen immediately.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    const { auth, db } = getClientFirebase();
    let unsubscribeMembers: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeMembers?.();
      unsubscribeMembers = undefined;

      if (!user) {
        setState({ status: "signedOut" });
        return;
      }

      setState({ status: "signedIn", user, memberships: null, membershipError: null });
      const membersQuery = query(collectionGroup(db, "members"), where("uid", "==", user.uid));
      unsubscribeMembers = onSnapshot(
        membersQuery,
        (snap) => {
          const memberships = snap.docs
            .map((d) => memberFromData(d.data()))
            .filter((m): m is Member => m !== null);
          setState({ status: "signedIn", user, memberships, membershipError: null });
        },
        (error) => {
          console.error("Failed to load memberships", error);
          setState({
            status: "signedIn",
            user,
            memberships: [],
            membershipError: "Could not load your parkings. Check your connection.",
          });
        },
      );
    });

    return () => {
      unsubscribeMembers?.();
      unsubscribeAuth();
    };
  }, []);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Where a signed-in person should land. */
export function homePathFor(memberships: Member[]): string {
  const active = memberships.filter((m) => m.status === "active");
  return active.length > 0 ? `/o/${active[0].orgId}/dashboard` : "/onboarding";
}
