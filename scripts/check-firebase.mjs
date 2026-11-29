// Checks that .env.local has your Firebase web config and that the project is
// ready: Email/Password sign-in turned on and the Firestore database created.
// Usage: npm run check:firebase   (prints no secret values)

const ok = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => {
  console.log(`  ✗ ${msg}`);
  process.exitCode = 1;
};

console.log("\nParkEzzy · Firebase connection check\n");

const keys = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];

console.log("Web app config (.env.local)");
for (const key of keys) {
  if (process.env[key]) ok(key);
  else fail(`${key} is empty`);
}
if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true") {
  fail("NEXT_PUBLIC_USE_FIREBASE_EMULATORS is true — set it to false to use your real project");
} else {
  ok("Emulators off (using your real project)");
}
if (process.env.FIREBASE_ADMIN_PRIVATE_KEY) {
  console.log(
    "  ! FIREBASE_ADMIN_PRIVATE_KEY is set but no longer used — delete it from .env.local and revoke the key",
  );
}

if (process.exitCode) {
  console.log("\nFix the items above, then run this again.\n");
  process.exit();
}

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

console.log(`\nProject ${projectId}`);

// Email/Password sign-in: a sign-in attempt for a made-up user tells us whether
// the provider is enabled (EMAIL_NOT_FOUND / INVALID_LOGIN_CREDENTIALS) or not.
try {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "connection-check@example.invalid",
        password: "not-a-real-password",
        returnSecureToken: false,
      }),
    },
  );
  const message = (await res.json())?.error?.message ?? "";
  if (res.ok || /EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(message)) {
    ok("Email/Password sign-in is turned on");
  } else if (/OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED/.test(message)) {
    fail("Email/Password sign-in is off (Authentication → Sign-in method → Email/Password)");
  } else if (/CONFIGURATION_NOT_FOUND/.test(message)) {
    fail("Authentication not set up (Firebase console → Authentication → Get started)");
  } else if (/API key not valid/i.test(message)) {
    fail("NEXT_PUBLIC_FIREBASE_API_KEY is not valid");
  } else {
    fail(`Unexpected Auth response: ${message || res.status}`);
  }
} catch (error) {
  fail(`Could not reach Firebase Auth: ${error.message}`);
}

// Firestore: an unauthenticated read is refused by the rules (403) when the
// database exists, and returns 404 when it hasn't been created.
try {
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/organizations/connection-check?key=${apiKey}`,
  );
  const body = await res.json().catch(() => ({}));
  const message = body?.error?.message ?? "";
  if (/has not been used|is disabled|SERVICE_DISABLED/i.test(message)) {
    fail("Cloud Firestore API is not enabled yet (create the database in the console)");
  } else if (res.status === 404 && /database/i.test(message)) {
    fail("Firestore database not created yet (Firestore Database → Create database)");
  } else if (res.status === 403 || res.status === 200 || res.status === 404) {
    ok("Firestore database exists");
  } else {
    fail(`Unexpected Firestore response: ${res.status} ${message}`);
  }
} catch (error) {
  fail(`Could not reach Firestore: ${error.message}`);
}

console.log(
  process.exitCode
    ? "\nSome checks failed — see above.\n"
    : "\nAll good. After changing firestore.rules, deploy with: npm run deploy:rules\n",
);
