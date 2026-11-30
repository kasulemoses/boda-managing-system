import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { doc, setDoc } from "firebase/firestore";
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
    storage: {
      rules: readFileSync(resolve(__dirname, "../../storage.rules"), "utf8"),
      host: "127.0.0.1",
      port: 9199,
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `organizations/${ORG}/members/staff`), {
      role: "staff",
      status: "active",
    });
    await setDoc(doc(db, `organizations/${ORG}/members/gone`), {
      role: "staff",
      status: "disabled",
    });
    await ctx
      .storage()
      .ref(`orgs/${ORG}/customers/c1/existing.webp`)
      .put(new Uint8Array(100), { contentType: "image/webp" });
  });
});

const bytes = (n: number) => new Uint8Array(n);
/** UploadTask is "thenable" but not a real Promise; wrap it for assertSucceeds/Fails. */
const put = (uid: string, path: string, size = 50_000, contentType = "image/webp") =>
  new Promise<unknown>((resolve, reject) =>
    env
      .authenticatedContext(uid)
      .storage()
      .ref(path)
      .put(bytes(size), { contentType })
      .then(resolve, reject),
  );

describe("photo storage", () => {
  it("staff upload small photos into the parking's folders", async () => {
    await assertSucceeds(put("staff", `orgs/${ORG}/customers/c1/1700-ab12.webp`));
    await assertSucceeds(
      put("staff", `orgs/${ORG}/motorcycles/UEK123A/1700-ab12.jpg`, 90_000, "image/jpeg"),
    );
    await assertSucceeds(put("staff", `orgs/${ORG}/sessions/s1/1700-ab12.webp`));
  });

  it("outsiders and disabled staff can't upload or view", async () => {
    await assertFails(put("stranger", `orgs/${ORG}/customers/c1/1700-ab12.webp`));
    await assertFails(put("gone", `orgs/${ORG}/customers/c1/1700-ab12.webp`));
    await assertFails(
      env
        .authenticatedContext("stranger")
        .storage()
        .ref(`orgs/${ORG}/customers/c1/existing.webp`)
        .getDownloadURL(),
    );
    await assertFails(
      env
        .unauthenticatedContext()
        .storage()
        .ref(`orgs/${ORG}/customers/c1/existing.webp`)
        .getDownloadURL(),
    );
  });

  it("members can view photos", async () => {
    await assertSucceeds(
      env
        .authenticatedContext("staff")
        .storage()
        .ref(`orgs/${ORG}/customers/c1/existing.webp`)
        .getDownloadURL(),
    );
  });

  it("rejects big files, non-images and unknown folders", async () => {
    await assertFails(put("staff", `orgs/${ORG}/customers/c1/big.webp`, 1_100_000));
    await assertFails(put("staff", `orgs/${ORG}/customers/c1/doc.webp`, 1000, "application/pdf"));
    await assertFails(put("staff", `orgs/${ORG}/customers/c1/pic.png`, 1000, "image/png"));
    await assertFails(put("staff", `orgs/${ORG}/payments/p1/1700-ab12.webp`));
    await assertFails(put("staff", `orgs/${ORG}/1700-ab12.webp`));
  });

  it("photos can't be replaced or deleted", async () => {
    await assertFails(put("staff", `orgs/${ORG}/customers/c1/existing.webp`));
    await assertFails(
      env
        .authenticatedContext("staff")
        .storage()
        .ref(`orgs/${ORG}/customers/c1/existing.webp`)
        .delete(),
    );
  });
});
