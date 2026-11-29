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
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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

function memberData(uid: string, role: string, status = "active", createdBy = "admin") {
  return {
    uid,
    orgId: ORG,
    role,
    status,
    displayName: uid,
    email: null,
    phone: null,
    loginType: "phone",
    branchIds: [],
    createdBy,
  };
}

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `organizations/${ORG}`), {
      name: "Kasule Parking",
      plan: "free",
      createdBy: "admin",
      settings: {},
    });
    await setDoc(doc(db, `organizations/${ORG}/members/admin`), memberData("admin", "admin"));
    await setDoc(doc(db, `organizations/${ORG}/members/manager`), memberData("manager", "manager"));
    await setDoc(doc(db, `organizations/${ORG}/members/staff`), memberData("staff", "staff"));
    await setDoc(
      doc(db, `organizations/${ORG}/members/gone`),
      memberData("gone", "staff", "disabled"),
    );
    await setDoc(doc(db, `organizations/${ORG}/branches/b1`), {
      name: "Kireka",
      ticketPrefix: "K",
      active: true,
    });
    await setDoc(doc(db, `organizations/${ORG}/auditLogs/l1`), { action: "x", actorId: "admin" });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();

/** The onboarding batch the app sends when someone creates a parking. */
function onboardingBatch(
  db: ReturnType<typeof as>,
  uid: string,
  orgId: string,
  overrides: Record<string, unknown> = {},
) {
  // The test SDK returns a compat Firestore; the modular helpers accept it at runtime.
  const batch = writeBatch(db as never);
  batch.set(doc(db, `organizations/${orgId}`), {
    name: "New Parking",
    phone: null,
    plan: "free",
    settings: {},
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  });
  batch.set(doc(db, `organizations/${orgId}/members/${uid}`), {
    uid,
    orgId,
    role: "admin",
    status: "active",
    displayName: "New Admin",
    email: "new@example.com",
    phone: null,
    loginType: "email",
    branchIds: ["b"],
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, `organizations/${orgId}/branches/b`), {
    name: "Main",
    location: null,
    capacity: null,
    ticketPrefix: "M",
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, `organizations/${orgId}/auditLogs/a`), {
    actorId: uid,
    actorName: "New Admin",
    action: "organization.created",
    at: serverTimestamp(),
  });
  batch.set(doc(db, `users/${uid}`), {
    displayName: "New Admin",
    email: "new@example.com",
    defaultOrgId: orgId,
    updatedAt: serverTimestamp(),
  });
  return batch;
}

describe("creating a parking (onboarding)", () => {
  it("a new user can create a parking with themselves as admin", async () => {
    await assertSucceeds(onboardingBatch(as("newbie"), "newbie", "org2").commit());
  });

  it("cannot create a parking on behalf of someone else", async () => {
    await assertFails(
      onboardingBatch(as("newbie"), "newbie", "org2", { createdBy: "someone" }).commit(),
    );
  });

  it("cannot create a parking without becoming its admin in the same batch", async () => {
    const db = as("newbie");
    await assertFails(
      setDoc(doc(db, "organizations/org3"), {
        name: "Solo",
        plan: "free",
        createdBy: "newbie",
        createdAt: serverTimestamp(),
      }),
    );
  });

  it("cannot sneak into an existing parking as admin", async () => {
    const db = as("intruder");
    await assertFails(
      setDoc(doc(db, `organizations/${ORG}/members/intruder`), {
        ...memberData("intruder", "admin", "active", "intruder"),
        createdAt: serverTimestamp(),
      }),
    );
  });
});

describe("organisation isolation", () => {
  it("active members can read their parking", async () => {
    await assertSucceeds(getDoc(doc(as("admin"), `organizations/${ORG}`)));
    await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}`)));
  });

  it("outsiders, anonymous users and disabled staff cannot", async () => {
    await assertFails(getDoc(doc(as("stranger"), `organizations/${ORG}`)));
    await assertFails(
      getDoc(doc(env.unauthenticatedContext().firestore(), `organizations/${ORG}`)),
    );
    await assertFails(getDoc(doc(as("gone"), `organizations/${ORG}`)));
  });

  it("nobody can delete a parking", async () => {
    await assertFails(deleteDoc(doc(as("admin"), `organizations/${ORG}`)));
  });
});

describe("organisation settings", () => {
  it("admin can rename the parking", async () => {
    await assertSucceeds(
      updateDoc(doc(as("admin"), `organizations/${ORG}`), {
        name: "New name",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("admin cannot change protected fields", async () => {
    await assertFails(
      updateDoc(doc(as("admin"), `organizations/${ORG}`), {
        plan: "pro",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("managers and staff cannot edit settings", async () => {
    for (const uid of ["manager", "staff"]) {
      await assertFails(
        updateDoc(doc(as(uid), `organizations/${ORG}`), {
          name: "Hacked",
          updatedAt: serverTimestamp(),
        }),
      );
    }
  });
});

describe("members: admins and staff", () => {
  const newStaff = () => ({
    ...memberData("newstaff", "staff", "active", "admin"),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  it("everyone can find their own memberships with a collection-group query", async () => {
    const q = (uid: string) => query(collectionGroup(as(uid), "members"), where("uid", "==", uid));
    await assertSucceeds(getDocs(q("staff")));
    await assertSucceeds(getDocs(q("gone"))); // disabled staff see why they're locked out
    await assertSucceeds(getDocs(q("stranger")));
  });

  it("nobody can list other people's memberships across parkings", async () => {
    await assertFails(getDocs(query(collectionGroup(as("stranger"), "members"))));
    await assertFails(
      getDocs(query(collectionGroup(as("stranger"), "members"), where("uid", "==", "admin"))),
    );
  });

  it("members see the staff list; outsiders don't", async () => {
    await assertSucceeds(getDocs(collection(as("staff"), `organizations/${ORG}/members`)));
    await assertFails(getDocs(collection(as("stranger"), `organizations/${ORG}/members`)));
  });

  it("admin can add staff", async () => {
    await assertSucceeds(
      setDoc(doc(as("admin"), `organizations/${ORG}/members/newstaff`), newStaff()),
    );
  });

  it("admin cannot add a member with an invalid role", async () => {
    await assertFails(
      setDoc(doc(as("admin"), `organizations/${ORG}/members/newstaff`), {
        ...newStaff(),
        role: "superuser",
      }),
    );
  });

  it("managers, staff and disabled admins cannot add members", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), `organizations/${ORG}/members/exadmin`),
        memberData("exadmin", "admin", "disabled"),
      );
    });
    for (const uid of ["manager", "staff", "exadmin"]) {
      await assertFails(
        setDoc(doc(as(uid), `organizations/${ORG}/members/newstaff`), {
          ...newStaff(),
          createdBy: uid,
        }),
      );
    }
  });

  it("admin can change a staff member's role and disable them", async () => {
    const ref = doc(as("admin"), `organizations/${ORG}/members/staff`);
    await assertSucceeds(updateDoc(ref, { role: "manager", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref, { status: "disabled", updatedAt: serverTimestamp() }));
  });

  it("admin cannot change their own membership", async () => {
    await assertFails(
      updateDoc(doc(as("admin"), `organizations/${ORG}/members/admin`), {
        status: "disabled",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("staff cannot promote themselves or others", async () => {
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}/members/staff`), {
        role: "admin",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("manager"), `organizations/${ORG}/members/staff`), {
        role: "admin",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("members can never be deleted (disable instead)", async () => {
    await assertFails(deleteDoc(doc(as("admin"), `organizations/${ORG}/members/staff`)));
  });
});

describe("branches", () => {
  it("only admins add branches, and none can be deleted", async () => {
    const branch = { name: "Ntinda", ticketPrefix: "N", active: true };
    await assertSucceeds(setDoc(doc(as("admin"), `organizations/${ORG}/branches/b2`), branch));
    await assertFails(setDoc(doc(as("manager"), `organizations/${ORG}/branches/b3`), branch));
    await assertFails(setDoc(doc(as("staff"), `organizations/${ORG}/branches/b3`), branch));
    await assertFails(deleteDoc(doc(as("admin"), `organizations/${ORG}/branches/b1`)));
  });
});

describe("rates (prices)", () => {
  const rate = (uid: string, overrides: Record<string, unknown> = {}) => ({
    category: "motorcycle",
    active: true,
    nightAmount: 1000,
    dayAmount: 500,
    nightStart: "19:00",
    nightEnd: "07:00",
    graceMinutes: 15,
    payTiming: "checkout",
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (uid: string, category = "motorcycle") =>
    doc(as(uid), `organizations/${ORG}/rates/${category}`);

  it("admin can set prices", async () => {
    await assertSucceeds(setDoc(ref("admin"), rate("admin")));
  });

  it("managers, staff and outsiders cannot change prices", async () => {
    for (const uid of ["manager", "staff", "gone", "stranger"]) {
      await assertFails(setDoc(ref(uid), rate(uid)));
    }
  });

  it("everyone at the parking can read prices; outsiders can't", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/rates/motorcycle`), {
        category: "motorcycle",
      });
    });
    await assertSucceeds(getDoc(ref("staff")));
    await assertFails(getDoc(ref("stranger")));
  });

  it.each([
    ["negative price", { nightAmount: -1 }],
    ["fractional price", { dayAmount: 10.5 }],
    ["price as text", { nightAmount: "1000" }],
    ["bad time", { nightStart: "7pm" }],
    ["same start and end", { nightEnd: "19:00" }],
    ["grace too long", { graceMinutes: 500 }],
    ["unknown pay timing", { payTiming: "never" }],
    ["extra field", { discount: 100 }],
    ["category mismatch", { category: "car" }],
    ["someone else as updater", { updatedBy: "staff" }],
  ])("rejects %s", async (_label, change) => {
    await assertFails(setDoc(ref("admin"), rate("admin", change)));
  });

  it("rejects unknown vehicle types and deletes", async () => {
    await assertFails(setDoc(ref("admin", "lorry"), rate("admin", { category: "lorry" })));
    await assertFails(deleteDoc(ref("admin")));
  });
});

describe("riders (customers)", () => {
  const rider = (uid: string, overrides: Record<string, unknown> = {}) => ({
    name: "Moses Kasule",
    phone: "256772123456",
    altPhone: null,
    nextOfKinName: null,
    nextOfKinPhone: null,
    stage: null,
    notes: null,
    balance: 0,
    searchTokens: ["mo", "mos"],
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (uid: string, id = "c1") => doc(as(uid), `organizations/${ORG}/customers/${id}`);

  async function seedRider() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `organizations/${ORG}/customers/c1`), {
        ...rider("staff"),
        balance: 3000,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
      });
      await setDoc(doc(db, `organizations/${ORG}/customers/c1/private/kyc`), {
        nin: "CM90012345ABCD",
      });
    });
  }

  it("any active member can register a rider", async () => {
    await assertSucceeds(setDoc(ref("staff"), rider("staff")));
  });

  it("outsiders and disabled staff cannot", async () => {
    await assertFails(setDoc(ref("stranger"), rider("stranger")));
    await assertFails(setDoc(ref("gone"), rider("gone")));
  });

  it.each([
    ["a starting debt", { balance: 5000 }],
    ["a bad phone", { phone: "0772" }],
    ["a one-letter name", { name: "M" }],
    ["an extra field", { isVip: true }],
    ["someone else as creator", { createdBy: "admin" }],
  ])("rejects a rider with %s", async (_label, change) => {
    await assertFails(setDoc(ref("staff"), rider("staff", change)));
  });

  it("staff can edit details but never the balance", async () => {
    await seedRider();
    await assertSucceeds(
      updateDoc(ref("staff"), {
        stage: "Kireka",
        updatedBy: "staff",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(ref("staff"), { balance: 0, updatedBy: "staff", updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(ref("admin"), { balance: 0, updatedBy: "admin", updatedAt: serverTimestamp() }),
    );
    await assertFails(deleteDoc(ref("admin")));
  });

  it("national ID: staff can record it but only admins/managers can read or change it", async () => {
    const kyc = (uid: string, id = "c2") =>
      doc(as(uid), `organizations/${ORG}/customers/${id}/private/kyc`);
    const nin = (uid: string, value = "CM90012345ABCD") => ({
      nin: value,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(setDoc(kyc("staff"), nin("staff")));
    await assertFails(setDoc(kyc("staff", "c3"), nin("staff", "SHORT")));

    await seedRider();
    await assertFails(getDoc(kyc("staff", "c1")));
    await assertSucceeds(getDoc(kyc("manager", "c1")));
    await assertSucceeds(getDoc(kyc("admin", "c1")));
    await assertFails(setDoc(kyc("staff", "c1"), nin("staff", "CF11111111AAAA")));
    await assertSucceeds(setDoc(kyc("manager", "c1"), nin("manager", "CF11111111AAAA")));
    await assertFails(
      setDoc(doc(as("staff"), `organizations/${ORG}/customers/c1/private/other`), nin("staff")),
    );
  });
});

describe("motorcycles", () => {
  const bike = (uid: string, key = "UEK123A", overrides: Record<string, unknown> = {}) => ({
    plateKey: key,
    plate: "UEK 123A",
    category: "motorcycle",
    make: "Bajaj",
    model: "Boxer",
    colour: null,
    chassisNo: null,
    engineNo: null,
    ownerName: null,
    ownerPhone: null,
    riderIds: ["c1"],
    watchlist: { flagged: false, reason: null, by: null, at: null },
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (uid: string, key = "UEK123A") =>
    doc(as(uid), `organizations/${ORG}/motorcycles/${key}`);

  async function seedBike() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/motorcycles/UEK123A`), {
        ...bike("staff"),
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
      });
    });
  }

  it("staff can register a bike under its normalised plate", async () => {
    await assertSucceeds(setDoc(ref("staff"), bike("staff")));
  });

  it("the document ID must match the plate key", async () => {
    await assertFails(setDoc(ref("staff", "UBA999X"), bike("staff")));
    await assertFails(setDoc(ref("staff", "uek123a"), bike("staff", "uek123a")));
  });

  it("a new bike cannot start on the watchlist", async () => {
    await assertFails(
      setDoc(
        ref("staff"),
        bike("staff", "UEK123A", {
          watchlist: { flagged: true, reason: "x", by: "staff", at: null },
        }),
      ),
    );
  });

  it("re-registering an existing plate is an update, not a duplicate", async () => {
    await seedBike();
    // Staff can link another rider to the bike...
    await assertSucceeds(
      updateDoc(ref("staff"), {
        riderIds: ["c1", "c2"],
        updatedBy: "staff",
        updatedAt: serverTimestamp(),
      }),
    );
    // ...but can't change the plate or delete the bike.
    await assertFails(
      updateDoc(ref("staff"), {
        plate: "UEK 999Z",
        updatedBy: "staff",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(ref("admin")));
  });

  it("only admins and managers can flag a bike", async () => {
    await seedBike();
    const flag = (uid: string) =>
      updateDoc(ref(uid), {
        watchlist: { flagged: true, reason: "Reported stolen", by: uid, at: serverTimestamp() },
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    await assertFails(flag("staff"));
    await assertSucceeds(flag("manager"));
    await assertSucceeds(flag("admin"));
  });
});

describe("audit log", () => {
  it("members append entries as themselves only", async () => {
    const logs = collection(as("staff"), `organizations/${ORG}/auditLogs`);
    await assertSucceeds(addDoc(logs, { actorId: "staff", action: "test", at: serverTimestamp() }));
    await assertFails(addDoc(logs, { actorId: "admin", action: "test", at: serverTimestamp() }));
  });

  it("disabled staff cannot write entries", async () => {
    const logs = collection(as("gone"), `organizations/${ORG}/auditLogs`);
    await assertFails(addDoc(logs, { actorId: "gone", action: "test", at: serverTimestamp() }));
  });

  it("entries can never be edited or deleted", async () => {
    const entry = doc(as("admin"), `organizations/${ORG}/auditLogs/l1`);
    await assertFails(updateDoc(entry, { action: "changed" }));
    await assertFails(deleteDoc(entry));
  });

  it("staff cannot read the audit log; admins and managers can", async () => {
    await assertFails(getDoc(doc(as("staff"), `organizations/${ORG}/auditLogs/l1`)));
    await assertSucceeds(getDoc(doc(as("manager"), `organizations/${ORG}/auditLogs/l1`)));
    await assertSucceeds(getDoc(doc(as("admin"), `organizations/${ORG}/auditLogs/l1`)));
  });
});

describe("user profiles", () => {
  it("users manage only their own profile, with allowed fields only", async () => {
    const own = doc(as("staff"), "users/staff");
    await assertSucceeds(setDoc(own, { displayName: "Me", updatedAt: serverTimestamp() }));
    await assertSucceeds(getDoc(own));
    await assertFails(setDoc(own, { displayName: "Me", role: "admin" }));
    await assertFails(getDoc(doc(as("staff"), "users/admin")));
    await assertFails(setDoc(doc(as("staff"), "users/admin"), { displayName: "x" }));
  });
});
