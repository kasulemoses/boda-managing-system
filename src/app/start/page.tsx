"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homePathFor, useAuth } from "@/components/auth/auth-provider";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Logo } from "@/components/ui/misc";
import { isStaffLoginEmail } from "@/lib/auth/identity";

/** Sends a signed-in person to their parking, onboarding, or login. */
export default function StartPage() {
  const auth = useAuth();
  const router = useRouter();

  const isOrphanStaff =
    auth.status === "signedIn" &&
    auth.memberships !== null &&
    !auth.memberships.some((m) => m.status === "active") &&
    isStaffLoginEmail(auth.user.email);

  useEffect(() => {
    if (auth.status === "signedOut") router.replace("/login");
    if (auth.status === "signedIn" && auth.memberships !== null && !isOrphanStaff) {
      router.replace(homePathFor(auth.memberships));
    }
  }, [auth, isOrphanStaff, router]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <Logo className="text-xl" />
      {isOrphanStaff ? (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">No active parking</h1>
          <p className="text-muted">
            Your account isn&apos;t active at any parking. Ask your admin to enable you.
          </p>
          <SignOutButton />
        </>
      ) : (
        <p className="animate-pulse text-muted" aria-live="polite">
          Opening your parking…
        </p>
      )}
    </main>
  );
}
