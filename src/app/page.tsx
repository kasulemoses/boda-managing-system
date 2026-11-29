import { Banknote, ClipboardCheck, ShieldCheck, Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/misc";

const features = [
  {
    icon: ClipboardCheck,
    title: "Every bike recorded",
    body: "Check bikes in and out in seconds, day or night. No more paper books.",
  },
  {
    icon: Banknote,
    title: "Every shilling counted",
    body: "Cash and mobile money per shift, with cash-up that shows shortages.",
  },
  {
    icon: ShieldCheck,
    title: "Right bike, right rider",
    body: "Ticket and phone checks before release. Flag stolen or banned bikes.",
  },
  {
    icon: Users,
    title: "You stay in control",
    body: "Staff can record, never delete. You approve voids and credit.",
  },
];

export default function LandingPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <header className="flex items-center justify-between">
        <Logo className="text-xl" />
        <ButtonLink href="/login" variant="ghost">
          Sign in
        </ButtonLink>
      </header>

      <section className="flex flex-col items-start gap-6 py-14 sm:py-20">
        <p className="rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand-strong">
          Built for boda boda parkings
        </p>
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-balance min-[380px]:text-4xl sm:text-5xl lg:text-6xl">
          Run your parking from your phone.
        </h1>
        <p className="max-w-xl text-lg text-muted">
          ParkEzzy records every motorcycle in and out, collects and reconciles every payment, and
          makes sure the right bike goes home with the right rider.
        </p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href="/login?mode=signup" size="lg">
            Set up my parking
          </ButtonLink>
          <ButtonLink href="/login" size="lg" variant="secondary">
            I already have an account
          </ButtonLink>
        </div>
      </section>

      <section className="grid gap-4 pb-10 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-2xl border border-border bg-surface p-5">
            <Icon className="mb-3 size-6 text-brand" aria-hidden="true" />
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
