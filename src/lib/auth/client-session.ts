"use client";

import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import { getClientFirebase } from "@/lib/firebase/client";
import { loginEmailFor } from "./identity";

/** Sign in with an email (admins) or a phone number (staff) plus password. */
export async function signIn(identifier: string, password: string): Promise<void> {
  const email = loginEmailFor(identifier);
  if (!email) throw new Error("Enter your email or phone number.");
  const { auth } = getClientFirebase();
  await signInWithEmailAndPassword(auth, email, password);
}

/** Create an admin (parking owner) account with a real email. */
export async function signUpAdmin(name: string, email: string, password: string): Promise<void> {
  const { auth } = getClientFirebase();
  const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  // Refresh so listeners see the display name.
  await cred.user.reload();
}

/**
 * Sign in (or sign up) with Google — for admins. Uses a popup, falling back to
 * a full-page redirect where popups are blocked (common on phones).
 */
export async function signInWithGoogle(): Promise<void> {
  const { auth } = getClientFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      (error.code === "auth/popup-blocked" ||
        error.code === "auth/operation-not-supported-in-this-environment")
    ) {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw error;
  }
}

export async function signOut(): Promise<void> {
  const { auth } = getClientFirebase();
  await firebaseSignOut(auth);
}

/** Human-friendly messages for common Firebase errors. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Wrong email/phone or password.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Sign in instead.";
      case "auth/weak-password":
        return "Password must be at least 6 characters.";
      case "auth/invalid-email":
        return "Enter a valid email address or phone number.";
      case "auth/too-many-requests":
        return "Too many attempts. Wait a few minutes and try again.";
      case "auth/network-request-failed":
        return "No internet connection. Check your data and try again.";
      case "auth/user-disabled":
        return "This account has been disabled. Contact your admin.";
      case "auth/operation-not-allowed":
        return "This sign-in method is not turned on in Firebase yet (Authentication → Sign-in method).";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Google sign-in was cancelled.";
      case "auth/account-exists-with-different-credential":
        return "This email already uses a password. Sign in with email and password instead.";
      case "auth/unauthorized-domain": {
        const host =
          typeof window === "undefined" ? "this website" : `"${window.location.hostname}"`;
        return `Google sign-in isn't allowed on ${host} yet. Add ${host} under Authentication → Settings → Authorized domains in Firebase, or open the app at localhost.`;
      }
      case "permission-denied":
        return "You don't have permission to do that.";
      case "unavailable":
        return "Can't reach the server. Check your internet connection.";
    }
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
