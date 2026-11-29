# ParkEzzy

Boda boda parking management: record every motorcycle in and out, collect and reconcile every
payment, and release the right bike to the right rider. Built to work for any boda parking, from
one gate with one attendant to many branches.

The full product plan, feature catalogue and roadmap are in [docs/PLAN.md](docs/PLAN.md).

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS v4 · Firebase
Auth · Cloud Firestore (offline cache) · Firebase Storage · Zod · Vitest

## Getting started

Requirements: Node.js 24+, and Java 21+ for the Firebase emulators.

```bash
npm install
cp .env.example .env.local   # then fill in your Firebase config (see below)
npm run dev
```

Open http://localhost:3000.

### Connect your Firebase project

1. Firebase console → **Project settings → Your apps → Web app**: copy the config values into
   the `NEXT_PUBLIC_FIREBASE_*` variables in `.env.local`.
2. **Project settings → Service accounts → Generate new private key**: copy `client_email` into
   `FIREBASE_ADMIN_CLIENT_EMAIL` and `private_key` into `FIREBASE_ADMIN_PRIVATE_KEY` (one line,
   in double quotes, keep the `\n`s). Never commit this key.
3. **Authentication → Sign-in method**: enable **Email/Password**.
4. **Firestore Database**: create the database (production mode), region close to your users
   (e.g. `africa-south1` or `europe-west1`).
5. Point the Firebase CLI at your project and deploy the security rules:
   ```bash
   npx firebase login
   npx firebase use --add        # choose your project, alias "default"
   npx firebase deploy --only firestore:rules,firestore:indexes,storage
   ```

### Develop offline with the emulators (no real project needed)

Set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-parkezzy`
in `.env.local` (other `NEXT_PUBLIC_FIREBASE_*` values can be any placeholder), then in two
terminals:

```bash
npm run emulators   # Emulator UI on http://localhost:4000
npm run dev
```

## Scripts

| Command              | What it does                                     |
| -------------------- | ------------------------------------------------ |
| `npm run dev`        | Start the dev server                             |
| `npm run build`      | Production build                                 |
| `npm run lint`       | ESLint                                           |
| `npm run typecheck`  | TypeScript check                                 |
| `npm run format`     | Format with Prettier                             |
| `npm test`           | Unit tests                                       |
| `npm run test:rules` | Firestore security-rules tests (starts emulator) |
| `npm run emulators`  | Run Auth/Firestore/Storage emulators with UI     |

## Project structure

```
src/
  app/
    page.tsx                 landing page
    login/                   sign in / owner sign up
    onboarding/              create a parking (organisation + first branch)
    o/[orgId]/               the app, per organisation (dashboard, yard, check-in, riders, settings)
    api/auth/session/        exchanges a Firebase ID token for an httpOnly session cookie
  components/                ui/ (buttons, fields…) and layout/ (responsive app shell)
  lib/
    auth/                    roles & permissions, server data-access layer, client session helpers
    firebase/                client SDK (offline cache) and Admin SDK
    validation/              Zod schemas shared by forms and server actions
  proxy.ts                   redirects signed-out visitors away from app pages
firestore.rules              tenant isolation + role checks (tested in tests/rules)
storage.rules                photo uploads, members only, images ≤ 2 MB
```

## How security works

- Signing in with Firebase Auth gives the browser an ID token. The server swaps it for an
  httpOnly `__session` cookie (5 days), which is checked, including revocation, on every request
  in `src/lib/auth/dal.ts`.
- All business data lives under `organizations/{orgId}`. Firestore rules check the user's
  `members/{uid}` document on every request, so disabling a staff member takes effect at once.
- Staff can create records but never delete them. Money-critical changes (roles, approvals,
  shift totals) run only in server code with the Admin SDK.

## Responsive design

- **Phones (under 768px):** top bar plus a bottom tab bar with a raised "Bring in" button. Tested
  down to 320px wide.
- **Tablets (768–1023px):** a compact icon rail on the left.
- **Laptops and desktops (1024px and up):** a full sidebar, with content capped at a readable
  width on large monitors.
- Dark mode follows the device setting, which helps night-shift staff.
