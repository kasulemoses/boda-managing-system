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

ParkEzzy uses **only the Firebase client SDK**: no Admin SDK and no service-account key.

1. Firebase console → **Project settings → Your apps → Web app**: copy the config values into
   the `NEXT_PUBLIC_FIREBASE_*` variables in `.env.local`.
2. **Authentication → Get started → Sign-in method**: enable **Email/Password**.
3. **Firestore Database**: create the database in production mode. Pick a location close to your
   users (for example `africa-south1`); it can't be changed later.
4. Check the setup, then deploy the security rules and indexes:
   ```bash
   npm run check:firebase
   npx firebase login
   npm run deploy:rules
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
    login/                   sign in (email or phone) / admin sign up
    start/                   sends each person to their parking after sign-in
    onboarding/              create a parking (organisation + first branch)
    o/[orgId]/               the app, per organisation (dashboard, yard, check-in, riders, staff, settings)
  components/                auth/ (auth + org providers), ui/ (buttons, fields…), layout/ (responsive app shell)
  lib/
    auth/                    roles & permissions, phone-login identity, sign-in helpers
    data/                    Firestore reads/writes (create parking, add staff, change roles)
    firebase/                client SDK (offline cache)
    validation/              Zod schemas shared by forms and server actions
firestore.rules              tenant isolation + role checks (tested in tests/rules)
storage.rules                photo uploads, members only, images ≤ 2 MB
```

## How security works

- The browser talks to Firestore directly, so **`firestore.rules` is the security boundary**.
  Every rule is covered by tests in `tests/rules/` (`npm run test:rules`).
- All business data lives under `organizations/{orgId}`. Each person's role (Admin, Manager or
  Staff) and status (active or disabled) is stored in `organizations/{orgId}/members/{uid}`, and the
  rules check it on every request, so disabling someone takes effect immediately.
- Admins sign in with email. Staff sign in with **phone number + password**, which the admin
  sets on the Staff page.
- Staff can create records but never delete them. Only admins can change prices, staff and
  settings. Nobody can change their own role.

## Responsive design

- **Phones (under 768px):** top bar plus a bottom tab bar with a raised "Bring in" button. Tested
  down to 320px wide.
- **Tablets (768–1023px):** a compact icon rail on the left.
- **Laptops and desktops (1024px and up):** a full sidebar, with content capped at a readable
  width on large monitors.
- Dark mode follows the device setting, which helps night-shift staff.
