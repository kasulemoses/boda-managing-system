import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/ui/misc";
import { homePathFor, requireUser } from "@/lib/auth/dal";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your parking" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6 sm:px-5 sm:py-10">
      <Logo className="mb-8 text-xl" />
      <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-2xl bg-surface-muted" />}>
        <Onboarding />
      </Suspense>
    </main>
  );
}

async function Onboarding() {
  const user = await requireUser();
  const home = await homePathFor(user.uid);
  if (home !== "/onboarding") redirect(home);

  return <OnboardingForm defaultOwnerName={user.name ?? ""} />;
}
