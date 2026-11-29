import type { Metadata } from "next";
import { Logo } from "@/components/ui/misc";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your parking" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6 sm:px-5 sm:py-10">
      <Logo className="mb-8 text-xl" />
      <OnboardingForm />
    </main>
  );
}
