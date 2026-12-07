"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage, signIn, signInWithGoogle, signUpAdmin } from "@/lib/auth/client-session";

type Mode = "signin" | "signup";

/** Only follow in-app paths after login (prevents open redirects). */
function safeNext(next: string | null): string | null {
  if (!next || !next.startsWith("/o/") || next.startsWith("//")) return null;
  return next;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>(
    searchParams.get("mode") === "signup" ? "signup" : "signin",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Already signed in (or just signed in): continue into the app.
  useEffect(() => {
    if (auth.status === "signedIn") {
      router.replace(safeNext(searchParams.get("next")) ?? "/start");
    }
  }, [auth.status, router, searchParams]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const identifier = String(form.get("identifier") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "");

    setPending(true);
    setError(null);
    try {
      if (mode === "signup") await signUpAdmin(name, identifier, password);
      else await signIn(identifier, password);
      // The effect above redirects once Firebase reports the signed-in user.
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  async function onGoogle() {
    setPending(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(authErrorMessage(err));
      setPending(false);
    }
  }

  const isSignup = mode === "signup";

  return (
    <Card className="p-5 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isSignup ? "Set up your parking" : "Welcome back"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {isSignup
          ? "Create the admin account. You'll add your staff after this."
          : "Admins: Google or email. Staff: your phone number and password."}
      </p>

      {error && (
        <div className="mt-6">
          <Alert>{error}</Alert>
        </div>
      )}

      <Button
        variant="secondary"
        size="lg"
        fullWidth
        className="mt-6"
        disabled={pending || auth.status === "signedIn"}
        onClick={onGoogle}
      >
        <GoogleIcon />
        {isSignup ? "Sign up with Google" : "Continue with Google"}
      </Button>

      <div className="my-5 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        {isSignup ? "or use email" : "or use email / phone"}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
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
          key={mode}
          label={isSignup ? "Email" : "Email or phone number"}
          name="identifier"
          type={isSignup ? "email" : "text"}
          autoComplete={isSignup ? "email" : "username"}
          autoCapitalize="none"
          required
          placeholder={isSignup ? "you@example.com" : "you@example.com or 07XX XXX XXX"}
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

        <Button type="submit" size="lg" fullWidth disabled={pending || auth.status === "signedIn"}>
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
          Forgot your password? Staff: ask your admin. Admins: contact support.
        </p>
      )}
    </Card>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"
      />
    </svg>
  );
}
