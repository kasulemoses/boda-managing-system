"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage, signInWithEmail, signUpWithEmail } from "@/lib/auth/client-session";

type Mode = "signin" | "signup";

/** Only follow same-site, in-app paths after login (prevents open redirects). */
function safeNext(next: string | null): string | null {
  if (!next || !next.startsWith("/o/") || next.startsWith("//")) return null;
  return next;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(
    searchParams.get("mode") === "signup" ? "signup" : "signin",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "");

    setPending(true);
    setError(null);
    try {
      const redirectTo =
        mode === "signup"
          ? await signUpWithEmail(name, email, password)
          : await signInWithEmail(email, password);
      const next = safeNext(searchParams.get("next"));
      router.replace(redirectTo === "/onboarding" ? redirectTo : (next ?? redirectTo));
      router.refresh();
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  const isSignup = mode === "signup";

  return (
    <Card className="p-5 sm:p-6">
      <h1 className="text-2xl font-bold tracking-tight">
        {isSignup ? "Set up your parking" : "Welcome back"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {isSignup
          ? "Create the owner account. You'll add your staff after this."
          : "Sign in to manage your parking."}
      </p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate={false}>
        {error && <Alert>{error}</Alert>}

        {isSignup && (
          <Field
            label="Your name"
            name="name"
            autoComplete="name"
            required
            minLength={2}
            placeholder="e.g. Moses Kasule"
          />
        )}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          placeholder="you@example.com"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
          minLength={6}
          hint={isSignup ? "At least 6 characters." : undefined}
        />

        <Button type="submit" size="lg" fullWidth disabled={pending}>
          {pending ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        {isSignup ? "Already have an account?" : "New parking owner?"}{" "}
        <button
          type="button"
          className="font-semibold text-brand hover:underline"
          onClick={() => {
            setMode(isSignup ? "signin" : "signup");
            setError(null);
          }}
        >
          {isSignup ? "Sign in" : "Create an account"}
        </button>
      </p>
      {!isSignup && (
        <p className="mt-2 text-center text-xs text-muted">
          Staff: use the login your parking owner gave you.
        </p>
      )}
    </Card>
  );
}
