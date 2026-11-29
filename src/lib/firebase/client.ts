"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { assertFirebaseConfig, EMULATOR_PORTS, firebaseConfig, useEmulators } from "./config";

type ClientFirebase = {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
};

let instance: ClientFirebase | null = null;

/**
 * Lazily initialise the Firebase client SDK in the browser.
 *
 * Firestore uses a persistent IndexedDB cache so the gate keeps working with
 * no network: writes queue locally and sync when the phone is back online.
 * Call this only from event handlers / effects (never during server render).
 */
export function getClientFirebase(): ClientFirebase {
  if (instance) return instance;
  if (typeof window === "undefined") {
    throw new Error("getClientFirebase() must only be called in the browser.");
  }
  assertFirebaseConfig();

  const alreadyInitialised = getApps().length > 0;
  const app = alreadyInitialised ? getApp() : initializeApp(firebaseConfig);

  const auth = getAuth(app);
  const db = alreadyInitialised
    ? getFirestore(app)
    : initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      });
  const storage = getStorage(app);

  if (useEmulators && !alreadyInitialised) {
    connectAuthEmulator(auth, `http://127.0.0.1:${EMULATOR_PORTS.auth}`, {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", EMULATOR_PORTS.firestore);
    connectStorageEmulator(storage, "127.0.0.1", EMULATOR_PORTS.storage);
  }

  instance = { app, auth, db, storage };
  return instance;
}
