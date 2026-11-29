import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const ORG = "org1";
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-parkezzy-rules",
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `organizations/${ORG}`), { name: "Kasule Parking", settings: {} });
    await setDoc(doc(db, `organizations/${ORG}/members/owner`), {
      role: "owner",
      status: "active",
    });
    await setDoc(doc(db, `organizations/${ORG}/members/staff`), {
      role: "attendant",
      status: "active",
    });
    await setDoc(doc(db, `organizations/${ORG}/members/gone`), {
      role: "attendant",
      status: "disabled",
    });
    await setDoc(doc(db, `organizations/${ORG}/branches/b1`), {
      name: "Kireka",
      ticketPrefix: "K",
      active: true,
    });
    await setDoc(doc(db, `organizations/${ORG}/auditLogs/l1`), { action: "x", actorId: "owner" });
    await setDoc(doc(db, "users/owner"), { orgIds: [ORG] });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();

describe("organization isolation", () => {
  it("active members can read their org", async () => {
    await assertSucceeds(getDoc(doc(as("owner"), `organizations/${ORG}`)));
    await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}`)));
  });

  it("outsiders, anonymous users and disabled staff cannot", async () => {
    await assertFails(getDoc(doc(as("stranger"), `organizations/${ORG}`)));
    await assertFails(
      getDoc(doc(env.unauthenticatedContext().firestore(), `organizations/${ORG}`)),
    );
    await assertFails(getDoc(doc(as("gone"), `organizations/${ORG}`)));
  });

  it("nobody can create or delete organizations from the client", async () => {
    await assertFails(setDoc(doc(as("owner"), "organizations/new"), { name: "x" }));
    await assertFails(deleteDoc(doc(as("owner"), `organizations/${ORG}`)));
  });
});

describe("organization settings", () => {
  it("owner can rename the org", async () => {
    await assertSucceeds(
      updateDoc(doc(as("owner"), `organizations/${ORG}`), {
        name: "New name",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("owner cannot change protected fields", async () => {
    await assertFails(
      updateDoc(doc(as("owner"), `organizations/${ORG}`), {
        plan: "pro",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("attendant cannot edit settings", async () => {
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}`), {
        name: "Hacked",
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe("members", () => {
  it("members can see the staff list but nobody writes it from the client", async () => {
    await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}/members/owner`)));
    await assertFails(
      setDoc(doc(as("owner"), `organizations/${ORG}/members/new`), {
        role: "owner",
        status: "active",
      }),
    );
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}/members/staff`), { role: "owner" }),
    );
  });
});

describe("branches", () => {
  it("only the owner can add branches, and none can be deleted", async () => {
    const branch = { name: "Ntinda", ticketPrefix: "N", active: true };
    await assertSucceeds(setDoc(doc(as("owner"), `organizations/${ORG}/branches/b2`), branch));
    await assertFails(setDoc(doc(as("staff"), `organizations/${ORG}/branches/b3`), branch));
    await assertFails(deleteDoc(doc(as("owner"), `organizations/${ORG}/branches/b1`)));
  });
});

describe("audit log", () => {
  it("members append entries as themselves only", async () => {
    const logs = collection(as("staff"), `organizations/${ORG}/auditLogs`);
    await assertSucceeds(addDoc(logs, { actorId: "staff", action: "test", at: serverTimestamp() }));
    await assertFails(addDoc(logs, { actorId: "owner", action: "test", at: serverTimestamp() }));
  });

  it("entries can never be edited or deleted", async () => {
    const entry = doc(as("owner"), `organizations/${ORG}/auditLogs/l1`);
    await assertFails(updateDoc(entry, { action: "changed" }));
    await assertFails(deleteDoc(entry));
  });

  it("attendants cannot read the audit log", async () => {
    await assertFails(getDoc(doc(as("staff"), `organizations/${ORG}/auditLogs/l1`)));
    await assertSucceeds(getDoc(doc(as("owner"), `organizations/${ORG}/auditLogs/l1`)));
  });
});

describe("user profiles", () => {
  it("users read only their own profile and never write it", async () => {
    await assertSucceeds(getDoc(doc(as("owner"), "users/owner")));
    await assertFails(getDoc(doc(as("staff"), "users/owner")));
    await assertFails(setDoc(doc(as("owner"), "users/owner"), { orgIds: ["other"] }));
  });
});
