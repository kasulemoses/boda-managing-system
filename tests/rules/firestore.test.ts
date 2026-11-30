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
    for (const uid of ["admin", "manager", "staff"]) {
      await setDoc(doc(db, `organizations/${ORG}/shifts/shift-${uid}`), {
        staffId: uid,
        status: "open",
        openingFloat: 0,
      });
    }
    await setDoc(doc(db, `organizations/${ORG}/shifts/shift-closed`), {
      staffId: "staff",
      status: "closed",
      openingFloat: 0,
    });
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
  const branch = (overrides: Record<string, unknown> = {}) => ({
    name: "Ntinda",
    location: null,
    capacity: 80,
    ticketPrefix: "N",
    active: true,
    createdAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (uid: string, id: string) => doc(as(uid), `organizations/${ORG}/branches/${id}`);

  it("only admins add branches, and none can be deleted", async () => {
    await assertSucceeds(setDoc(ref("admin", "b2"), branch()));
    await assertFails(setDoc(ref("manager", "b3"), branch()));
    await assertFails(setDoc(ref("staff", "b3"), branch()));
    await assertFails(deleteDoc(ref("admin", "b1")));
  });

  it.each([
    ["a lowercase prefix", { ticketPrefix: "n" }],
    ["a long prefix", { ticketPrefix: "NTND" }],
    ["zero capacity", { capacity: 0 }],
    ["an extra field", { manager: "x" }],
  ])("rejects a branch with %s", async (_label, change) => {
    await assertFails(setDoc(ref("admin", "b4"), branch(change)));
  });

  it("admins edit and deactivate branches", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/branches/b5`), {
        ...branch(),
        createdAt: new Date("2026-01-01"),
      });
    });
    const edit = (uid: string, change: Record<string, unknown>) =>
      updateDoc(ref(uid, "b5"), { ...change, updatedAt: serverTimestamp() });
    await assertSucceeds(edit("admin", { name: "Ntinda Stage", ticketPrefix: "NT" }));
    await assertSucceeds(edit("admin", { active: false }));
    await assertFails(edit("manager", { active: true }));
    await assertFails(edit("admin", { createdAt: new Date() }));
  });
});

describe("organisation edits", () => {
  async function seedSettings() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `organizations/${ORG}`), {
        settings: {
          currency: "UGX",
          timezone: "Africa/Kampala",
          allowCreditRelease: true,
          receiptFooter: "Thanks",
        },
      });
    });
  }
  const edit = (uid: string, change: Record<string, unknown>) =>
    updateDoc(doc(as(uid), `organizations/${ORG}`), { ...change, updatedAt: serverTimestamp() });

  it("admin can change name, phone, credit setting and receipt footer", async () => {
    await seedSettings();
    await assertSucceeds(
      edit("admin", {
        name: "Kasule Parking Ltd",
        phone: "256772123456",
        settings: {
          currency: "UGX",
          timezone: "Africa/Kampala",
          allowCreditRelease: false,
          receiptFooter: "Webale nnyo!",
        },
      }),
    );
  });

  it("currency and time zone can't be changed", async () => {
    await seedSettings();
    await assertFails(
      edit("admin", {
        settings: {
          currency: "KES",
          timezone: "Africa/Kampala",
          allowCreditRelease: true,
          receiptFooter: "",
        },
      }),
    );
    await assertFails(
      edit("admin", {
        settings: {
          currency: "UGX",
          timezone: "Africa/Nairobi",
          allowCreditRelease: true,
          receiptFooter: "",
        },
      }),
    );
  });

  it("rejects a bad phone or empty name", async () => {
    await seedSettings();
    await assertFails(edit("admin", { phone: "123" }));
    await assertFails(edit("admin", { name: "" }));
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

  it("a rider's photo must be stored in that rider's own folder", async () => {
    const photo = (path: string) => setDoc(ref("staff"), rider("staff", { photoPath: path }));
    await assertSucceeds(photo(`orgs/${ORG}/customers/c1/1700-ab12.webp`));
    await assertFails(photo(`orgs/${ORG}/customers/c2/1700-ab12.webp`));
    await assertFails(photo(`orgs/other/customers/c1/1700-ab12.webp`));
    await assertFails(photo(`orgs/${ORG}/customers/c1/../x.webp`));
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

describe("check-in, release and payments", () => {
  const sessionData = (uid: string, overrides: Record<string, unknown> = {}) => ({
    ticketNo: "K-0001",
    offlineTicket: false,
    branchId: "b1",
    plateKey: "UEK123A",
    plate: "UEK 123A",
    category: "motorcycle",
    customerId: "c1",
    customerName: "Moses",
    customerPhone: "256772123456",
    rate: {
      category: "motorcycle",
      nightAmount: 1000,
      dayAmount: 500,
      nightStart: "19:00",
      nightEnd: "07:00",
      graceMinutes: 15,
    },
    timeZone: "Africa/Kampala",
    belongings: ["helmet"],
    belongingsNote: null,
    flaggedAtCheckIn: false,
    status: "parked",
    checkInAt: serverTimestamp(),
    checkInBy: uid,
    checkInByName: uid,
    checkOutAt: null,
    checkOutBy: null,
    checkOutByName: null,
    fee: null,
    amountPaid: 0,
    creditAmount: null,
    pendingApprovalId: null,
    belongingsReturned: null,
    ...overrides,
  });
  const paymentData = (uid: string, overrides: Record<string, unknown> = {}) => ({
    sessionId: "s1",
    branchId: "b1",
    plateKey: "UEK123A",
    customerId: "c1",
    amount: 1000,
    method: "cash",
    reference: null,
    stage: "checkout",
    shiftId: `shift-${uid}`,
    receivedBy: uid,
    receivedByName: uid,
    at: serverTimestamp(),
    ...overrides,
  });
  const release = (uid: string, overrides: Record<string, unknown> = {}) => ({
    status: "released",
    checkOutAt: serverTimestamp(),
    checkOutBy: uid,
    checkOutByName: uid,
    fee: 1000,
    amountPaid: 1000,
    belongingsReturned: true,
    ...overrides,
  });

  async function seed({ flagged = false, parked = false } = {}) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `organizations/${ORG}/motorcycles/UEK123A`), {
        plateKey: "UEK123A",
        plate: "UEK 123A",
        category: "motorcycle",
        make: null,
        model: null,
        colour: null,
        chassisNo: null,
        engineNo: null,
        ownerName: null,
        ownerPhone: null,
        riderIds: ["c1"],
        watchlist: { flagged, reason: flagged ? "stolen" : null, by: null, at: null },
        parkedSessionId: parked ? "s1" : null,
        createdBy: "staff",
        createdAt: new Date("2026-01-01"),
        updatedBy: "staff",
        updatedAt: new Date("2026-01-01"),
      });
      if (parked) {
        await setDoc(doc(db, `organizations/${ORG}/sessions/s1`), {
          ...sessionData("staff"),
          checkInAt: new Date("2026-01-01"),
        });
      }
    });
  }

  it("staff check in a bike: counter, session, bike and payment in one transaction", async () => {
    await seed();
    const db = as("staff");
    const batch = writeBatch(db as never);
    batch.set(doc(db, `organizations/${ORG}/counters/b1`), {
      value: 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, `organizations/${ORG}/sessions/s1`),
      sessionData("staff", { amountPaid: 1000 }),
    );
    batch.update(doc(db, `organizations/${ORG}/motorcycles/UEK123A`), {
      parkedSessionId: "s1",
      updatedBy: "staff",
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, `organizations/${ORG}/payments/p1`),
      paymentData("staff", { stage: "checkin" }),
    );
    await assertSucceeds(batch.commit());
  });

  it("condition photos must be in the session's own folder (max 3)", async () => {
    const create = (id: string, photos: string[]) =>
      setDoc(
        doc(as("staff"), `organizations/${ORG}/sessions/${id}`),
        sessionData("staff", { photos }),
      );
    const inFolder = (id: string, n: number) => `orgs/${ORG}/sessions/${id}/1700-ab1${n}.webp`;
    await assertSucceeds(create("s7", [inFolder("s7", 1), inFolder("s7", 2)]));
    await assertFails(create("s8", [inFolder("s8", 1), inFolder("s9", 1)]));
    await assertFails(
      create(
        "s10",
        [1, 2, 3, 4].map((n) => inFolder("s10", n)),
      ),
    );
    await assertSucceeds(
      create(
        "s11",
        [1, 2, 3].map((n) => inFolder("s11", n)),
      ),
    );
  });

  it("ticket counters only go up by one", async () => {
    const ref = doc(as("staff"), `organizations/${ORG}/counters/b1`);
    await assertFails(setDoc(ref, { value: 5, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { value: 1, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { value: 1, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { value: 3, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { value: 2, updatedAt: serverTimestamp() }));
  });

  it("a bike already inside can't be checked in again", async () => {
    await seed({ parked: true });
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}/motorcycles/UEK123A`), {
        parkedSessionId: "s2",
        updatedBy: "staff",
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it.each([
    ["already released", { status: "released" }],
    ["a pre-set fee", { fee: 500 }],
    ["another staff member as checker", { checkInBy: "admin" }],
    ["a bad phone", { customerPhone: "123" }],
    ["an extra field", { discount: 100 }],
  ])("rejects a new session with %s", async (_label, change) => {
    await assertFails(
      setDoc(doc(as("staff"), `organizations/${ORG}/sessions/s9`), sessionData("staff", change)),
    );
  });

  it("outsiders can't check bikes in", async () => {
    await assertFails(
      setDoc(doc(as("stranger"), `organizations/${ORG}/sessions/s9`), sessionData("stranger")),
    );
  });

  it("staff release a bike once; it can't be changed afterwards", async () => {
    await seed({ parked: true });
    const ref = doc(as("staff"), `organizations/${ORG}/sessions/s1`);
    await assertSucceeds(updateDoc(ref, release("staff")));
    await assertFails(updateDoc(ref, release("staff", { fee: 0 })));
    await assertFails(deleteDoc(ref));
  });

  it("release can't lower what was already paid or touch other fields", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/sessions/s1`), {
        ...sessionData("staff", { amountPaid: 1000 }),
        checkInAt: new Date("2026-01-01"),
      });
    });
    const ref = doc(as("staff"), `organizations/${ORG}/sessions/s1`);
    await assertFails(updateDoc(ref, release("staff", { amountPaid: 0 })));
    await assertFails(updateDoc(ref, { ...release("staff"), ticketNo: "K-9999" }));
  });

  it("only admins or managers can release a flagged bike", async () => {
    await seed({ flagged: true, parked: true });
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}/sessions/s1`), release("staff")),
    );
    await assertSucceeds(
      updateDoc(doc(as("manager"), `organizations/${ORG}/sessions/s1`), release("manager")),
    );
  });

  it("payments: valid only, never edited, mobile money needs a transaction ID", async () => {
    const pay = (id: string, overrides: Record<string, unknown> = {}) =>
      setDoc(
        doc(as("staff"), `organizations/${ORG}/payments/${id}`),
        paymentData("staff", overrides),
      );
    await assertSucceeds(pay("p1"));
    await assertSucceeds(pay("p2", { method: "mtn", reference: "MP123456" }));
    await assertFails(pay("p3", { method: "mtn", reference: null }));
    await assertFails(pay("p4", { amount: 0 }));
    await assertFails(pay("p5", { amount: 10.5 }));
    await assertFails(pay("p6", { receivedBy: "admin" }));
    await assertFails(
      updateDoc(doc(as("staff"), `organizations/${ORG}/payments/p1`), { amount: 1 }),
    );
    await assertFails(deleteDoc(doc(as("admin"), `organizations/${ORG}/payments/p1`)));
  });

  it("staff see only payments they took; admins and managers see all", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/payments/mine`), {
        ...paymentData("staff"),
        at: new Date(),
      });
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/payments/theirs`), {
        ...paymentData("manager"),
        at: new Date(),
      });
    });
    await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}/payments/mine`)));
    await assertFails(getDoc(doc(as("staff"), `organizations/${ORG}/payments/theirs`)));
    await assertFails(getDocs(collection(as("staff"), `organizations/${ORG}/payments`)));
    await assertSucceeds(
      getDocs(
        query(
          collection(as("staff"), `organizations/${ORG}/payments`),
          where("receivedBy", "==", "staff"),
        ),
      ),
    );
    await assertSucceeds(getDocs(collection(as("admin"), `organizations/${ORG}/payments`)));
  });

  it("payments must go into the receiver's own open shift", async () => {
    const pay = (id: string, shiftId: string) =>
      setDoc(
        doc(as("staff"), `organizations/${ORG}/payments/${id}`),
        paymentData("staff", { shiftId }),
      );
    await assertSucceeds(pay("ok", "shift-staff"));
    await assertFails(pay("other", "shift-manager"));
    await assertFails(pay("closed", "shift-closed"));
    await assertFails(pay("missing", "shift-nope"));
  });

  it("shifts: open your own, close with a correct variance", async () => {
    const shift = (uid: string, overrides: Record<string, unknown> = {}) => ({
      staffId: uid,
      staffName: uid,
      branchId: "b1",
      status: "open",
      openedAt: serverTimestamp(),
      openingFloat: 5000,
      closedAt: null,
      expectedCash: null,
      expectedMobile: null,
      countedCash: null,
      cashVariance: null,
      closeNote: null,
      ...overrides,
    });
    const ref = (uid: string, id: string) => doc(as(uid), `organizations/${ORG}/shifts/${id}`);
    await assertSucceeds(setDoc(ref("staff", "new1"), shift("staff")));
    await assertFails(setDoc(ref("staff", "new2"), shift("manager")));
    await assertFails(setDoc(ref("staff", "new3"), shift("staff", { status: "closed" })));

    const close = (uid: string, overrides: Record<string, unknown> = {}) =>
      updateDoc(ref(uid, "new1"), {
        status: "closed",
        closedAt: serverTimestamp(),
        expectedCash: 7000,
        expectedMobile: 1000,
        countedCash: 6500,
        cashVariance: -500,
        closeNote: null,
        ...overrides,
      });
    await assertFails(close("staff", { cashVariance: 0 })); // must equal counted − expected
    await assertFails(close("gone"));
    await assertSucceeds(close("staff"));
    await assertFails(close("staff")); // already closed
  });

  it("staff see their own shifts; admins and managers see all", async () => {
    await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}/shifts/shift-staff`)));
    await assertFails(getDoc(doc(as("staff"), `organizations/${ORG}/shifts/shift-manager`)));
    await assertSucceeds(getDoc(doc(as("manager"), `organizations/${ORG}/shifts/shift-staff`)));
  });

  describe("approvals: credit and void", () => {
    const approval = (uid: string, overrides: Record<string, unknown> = {}) => ({
      kind: "credit",
      status: "pending",
      sessionId: "s1",
      ticketNo: "K-0001",
      plateKey: "UEK123A",
      plate: "UEK 123A",
      customerId: "c1",
      customerName: "Moses",
      amount: 1000,
      reason: "Rider has no money today",
      requestedBy: uid,
      requestedByName: uid,
      requestedAt: serverTimestamp(),
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      ...overrides,
    });

    function requestBatch(uid: string, kind = "credit") {
      const db = as(uid);
      const batch = writeBatch(db as never);
      batch.set(doc(db, `organizations/${ORG}/approvals/a1`), approval(uid, { kind }));
      batch.update(doc(db, `organizations/${ORG}/sessions/s1`), {
        status: "pending_approval",
        pendingApprovalId: "a1",
      });
      return batch;
    }

    async function seedPending(kind = "credit", amountPaid = 0) {
      await seed({ parked: true });
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, `organizations/${ORG}/sessions/s1`), {
          ...sessionData("staff", { amountPaid }),
          checkInAt: new Date("2026-01-01"),
          status: "pending_approval",
          pendingApprovalId: "a1",
        });
        await setDoc(doc(db, `organizations/${ORG}/approvals/a1`), {
          ...approval("staff", { kind }),
          requestedAt: new Date("2026-01-01"),
        });
        await setDoc(doc(db, `organizations/${ORG}/customers/c1`), {
          name: "Moses",
          phone: "256772123456",
          balance: 0,
        });
      });
    }

    function decideBatch(uid: string, decision: "approved" | "rejected", kind = "credit") {
      const db = as(uid);
      const batch = writeBatch(db as never);
      batch.update(doc(db, `organizations/${ORG}/approvals/a1`), {
        status: decision,
        decidedBy: uid,
        decidedByName: uid,
        decidedAt: serverTimestamp(),
      });
      const session = doc(db, `organizations/${ORG}/sessions/s1`);
      if (decision === "rejected") {
        batch.update(session, { status: "parked", pendingApprovalId: null });
      } else if (kind === "credit") {
        batch.update(session, {
          status: "released",
          pendingApprovalId: null,
          checkOutAt: serverTimestamp(),
          checkOutBy: uid,
          checkOutByName: uid,
          fee: 1500,
          creditAmount: 1500,
          belongingsReturned: true,
        });
        batch.update(doc(db, `organizations/${ORG}/customers/c1`), {
          balance: 1500,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      } else {
        batch.update(session, {
          status: "void",
          pendingApprovalId: null,
          checkOutAt: serverTimestamp(),
          checkOutBy: uid,
          checkOutByName: uid,
          fee: 0,
        });
      }
      return batch;
    }

    it("staff can request credit for a parked bike", async () => {
      await seed({ parked: true });
      await assertSucceeds(requestBatch("staff").commit());
    });

    it("a void can't be requested once money was paid", async () => {
      await seed({ parked: true });
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `organizations/${ORG}/sessions/s1`), {
          amountPaid: 1000,
        });
      });
      await assertFails(requestBatch("staff", "void").commit());
      await assertSucceeds(requestBatch("staff", "credit").commit());
    });

    it("staff can't release a bike that is waiting for approval", async () => {
      await seedPending();
      await assertFails(
        updateDoc(doc(as("staff"), `organizations/${ORG}/sessions/s1`), release("staff")),
      );
    });

    it("only the admin approves credit, and the debt matches the unpaid fee", async () => {
      await seedPending();
      await assertFails(decideBatch("manager", "approved").commit());
      await assertFails(decideBatch("staff", "approved").commit());
      await assertSucceeds(decideBatch("admin", "approved").commit());
    });

    it("credit amount must equal fee minus what was paid", async () => {
      await seedPending("credit", 500);
      const db = as("admin");
      const batch = writeBatch(db as never);
      batch.update(doc(db, `organizations/${ORG}/approvals/a1`), {
        status: "approved",
        decidedBy: "admin",
        decidedByName: "admin",
        decidedAt: serverTimestamp(),
      });
      batch.update(doc(db, `organizations/${ORG}/sessions/s1`), {
        status: "released",
        pendingApprovalId: null,
        checkOutAt: serverTimestamp(),
        checkOutBy: "admin",
        checkOutByName: "admin",
        fee: 1500,
        creditAmount: 1500, // should be 1000
        belongingsReturned: true,
      });
      await assertFails(batch.commit());
    });

    it("admin can reject (bike goes back inside) or approve a void", async () => {
      await seedPending();
      await assertSucceeds(decideBatch("admin", "rejected").commit());
      await seedPending("void");
      await assertSucceeds(decideBatch("admin", "approved", "void").commit());
    });

    it("staff see only their own requests; can't decide them", async () => {
      await seedPending();
      await assertSucceeds(getDoc(doc(as("staff"), `organizations/${ORG}/approvals/a1`)));
      await assertFails(getDoc(doc(as("stranger"), `organizations/${ORG}/approvals/a1`)));
      await assertFails(
        updateDoc(doc(as("staff"), `organizations/${ORG}/approvals/a1`), {
          status: "approved",
          decidedBy: "staff",
          decidedByName: "staff",
          decidedAt: serverTimestamp(),
        }),
      );
    });
  });

  describe("rider debt", () => {
    async function seedDebt(balance = 3000) {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `organizations/${ORG}/customers/c1`), {
          name: "Moses",
          phone: "256772123456",
          balance,
          createdBy: "staff",
          createdAt: new Date("2026-01-01"),
        });
      });
    }

    function payDebt(uid: string, paymentId: string, amount: number, newBalance: number) {
      const db = as(uid);
      const batch = writeBatch(db as never);
      batch.set(
        doc(db, `organizations/${ORG}/payments/${paymentId}`),
        paymentData(uid, { sessionId: null, stage: "debt", amount, plateKey: "" }),
      );
      batch.update(doc(db, `organizations/${ORG}/customers/c1`), {
        balance: newBalance,
        lastDebtPaymentId: paymentId,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      return batch;
    }

    it("staff reduce a debt by exactly the payment they record", async () => {
      await seedDebt();
      await assertSucceeds(payDebt("staff", "d1", 1000, 2000).commit());
    });

    it("can't reduce more than was paid, or below zero", async () => {
      await seedDebt();
      await assertFails(payDebt("staff", "d2", 1000, 0).commit());
      await assertFails(payDebt("staff", "d3", 4000, -1000).commit());
    });

    it("can't reuse an old payment to reduce the debt again", async () => {
      await seedDebt();
      await assertSucceeds(payDebt("staff", "d4", 1000, 2000).commit());
      await assertFails(
        updateDoc(doc(as("staff"), `organizations/${ORG}/customers/c1`), {
          balance: 1000,
          lastDebtPaymentId: "d4",
          updatedAt: serverTimestamp(),
          updatedBy: "staff",
        }),
      );
    });

    it("only an admin can increase a debt", async () => {
      await seedDebt();
      const raise = (uid: string) =>
        updateDoc(doc(as(uid), `organizations/${ORG}/customers/c1`), {
          balance: 5000,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      await assertFails(raise("staff"));
      await assertFails(raise("manager"));
      await assertSucceeds(raise("admin"));
    });
  });
});

describe("expenses", () => {
  const expense = (uid: string, overrides: Record<string, unknown> = {}) => ({
    category: "cleaning",
    amount: 2000,
    note: null,
    paidFrom: "till",
    shiftId: `shift-${uid}`,
    branchId: "b1",
    recordedBy: uid,
    recordedByName: uid,
    at: serverTimestamp(),
    ...overrides,
  });
  const ref = (uid: string, id: string) => doc(as(uid), `organizations/${ORG}/expenses/${id}`);

  it("anyone on shift can record a till expense in their own open shift", async () => {
    await assertSucceeds(setDoc(ref("staff", "e1"), expense("staff")));
    await assertFails(setDoc(ref("staff", "e2"), expense("staff", { shiftId: "shift-manager" })));
    await assertFails(setDoc(ref("staff", "e3"), expense("staff", { shiftId: "shift-closed" })));
    await assertFails(setDoc(ref("gone", "e4"), expense("gone")));
  });

  it("only admins and managers record owner-paid expenses", async () => {
    const owner = (uid: string) =>
      expense(uid, { paidFrom: "owner", shiftId: null, category: "rent" });
    await assertFails(setDoc(ref("staff", "e5"), owner("staff")));
    await assertSucceeds(setDoc(ref("manager", "e6"), owner("manager")));
    await assertSucceeds(setDoc(ref("admin", "e7"), owner("admin")));
  });

  it.each([
    ["zero amount", { amount: 0 }],
    ["fractional amount", { amount: 10.5 }],
    ["unknown category", { category: "party" }],
    ["someone else as recorder", { recordedBy: "admin" }],
    ["an extra field", { approved: true }],
  ])("rejects an expense with %s", async (_label, change) => {
    await assertFails(setDoc(ref("staff", "e8"), expense("staff", change)));
  });

  it("expenses can't be edited or deleted; staff read only their own", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `organizations/${ORG}/expenses/x1`), {
        ...expense("manager"),
        at: new Date(),
      });
    });
    await assertFails(updateDoc(ref("admin", "x1"), { amount: 1 }));
    await assertFails(deleteDoc(ref("admin", "x1")));
    await assertFails(getDoc(ref("staff", "x1")));
    await assertSucceeds(getDoc(ref("admin", "x1")));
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
