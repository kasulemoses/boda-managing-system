"use client";

import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getClientFirebase } from "@/lib/firebase/client";

/** Exchange the Firebase ID token for a server session cookie. Returns the next path. */
export async function startServerSession(user: User): Promise<string> {
  const idToken = await user.getIdToken(true);
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const body = (await res.json().catch(() => ({}))) as { redirectTo?: string; error?: string };
  if (!res.ok || !body.redirectTo) {
    throw new Error(body.error ?? "Could not sign you in");
  }
  return body.redirectTo;
}

export async function signInWithEmail(email: string, password: string): Promise<string> {
  const { auth } = getClientFirebase();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return startServerSession(cred.user);
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<string> {
  const { auth } = getClientFirebase();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  return startServerSession(cred.user);
}

export async function signOut(): Promise<void> {
  const { auth } = getClientFirebase();
  await Promise.allSettled([
    fetch("/api/auth/session", { method: "DELETE" }),
    firebaseSignOut(auth),
  ]);
}

/** Human-friendly messages for common Firebase Auth errors. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Wrong email or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Sign in instead.";
      case "auth/weak-password":
        return "Password must be at least 6 characters.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/too-many-requests":
        return "Too many attempts. Wait a few minutes and try again.";
      case "auth/network-request-failed":
        return "No internet connection. Check your data and try again.";
      case "auth/user-disabled":
        return "This account has been disabled. Contact the parking owner.";
    }
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
