import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/misc";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <Logo className="text-xl" />
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-muted">
        This page doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <ButtonLink href="/login">Go to sign in</ButtonLink>
    </main>
  );
}
