import type { FirebaseOptions } from "firebase/app";

/**
 * Public Firebase web config. `NEXT_PUBLIC_*` values are inlined at build time,
 * so each variable must be referenced literally (no dynamic `process.env[key]`).
 */
export const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const useEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";

/** Ports must match `firebase.json` → emulators. */
export const EMULATOR_PORTS = {
  auth: 9099,
  firestore: 8080,
  storage: 9199,
} as const;

export function assertFirebaseConfig(): void {
  const missing = Object.entries(firebaseConfig)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0 && !useEmulators) {
    throw new Error(
      `Firebase is not configured. Missing: ${missing.join(", ")}. ` +
        "Copy .env.example to .env.local and fill in your Firebase web app config.",
    );
  }
}
