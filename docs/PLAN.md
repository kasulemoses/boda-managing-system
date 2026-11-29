# Boda Boda Parking Management System — Product & Technical Plan

> Status: v0.3 (2026-11-29). Owner decisions are in §7. Phase 0 is built; the app uses the Firebase client SDK only.
> Stack: Next.js (App Router) · TypeScript · Tailwind CSS · Firebase Auth · Cloud Firestore · Firebase Storage
> Product name: **ParkEzzy**

---

## 1. The problem we are solving

A boda boda parking ("stage parking", "night parking", "garage") takes in motorcycles
for a few hours (day parking) or overnight (night parking). Today most parkings run on
**paper books, cardboard/metal tokens and cash in a pocket**. That causes:

| Pain                                                                          | Who feels it                |
| ----------------------------------------------------------------------------- | --------------------------- |
| Owner can't see how many bikes came in or how much money was really collected | Owner                       |
| Cash "leaks" — staff under-record bikes or pocket payments                    | Owner                       |
| Wrong person collects a bike (theft, fake token, lost token)                  | Customer, owner (liability) |
| Disputes: "I paid yesterday", "my mirror was not broken", "I left my helmet"  | Everyone                    |
| Customers who owe money (credit / "deni") are forgotten                       | Owner                       |
| Bikes abandoned for weeks, no record of who brought them                      | Owner, police               |
| Book gets wet, torn, lost — all history gone                                  | Owner                       |

**Goal:** a phone-first system that any parking — one gate with one attendant, or a big
yard with many staff and branches — can use to **record every bike in and out, collect
and reconcile every shilling, and hand the right bike to the right person.**

---

## 2. Who uses it (roles)

The system is **multi-tenant**: each parking business is an _Organization_. Your parking is
the first one; other parkings can sign up later.

| Role                                 | Who                     | Can do                                                                                                                                     |
| ------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Platform Admin**                   | Us (software owner)     | Manage all organizations, subscriptions, support. Not visible to parkings.                                                                 |
| **Admin**                            | Parking owner (you)     | Everything in their org: branches, staff, prices, reports, approve voids/refunds/discounts, see all money.                                 |
| **Manager** _(optional)_             | Supervisor at a branch  | Day-to-day ops + approve some actions, close shifts, see branch reports.                                                                   |
| **Staff**                            | Gate staff, guards      | Check-in, check-out, take payments, register customers, open/close own shift. **Cannot delete, edit prices, or see business-wide totals.** |
| **Customer (rider)** _(later phase)_ | Boda rider / bike owner | Receive SMS tickets/receipts; later: view history, balance, buy monthly pass.                                                              |

Principle: **staff can create, never destroy.** Mistakes are fixed by a _void request_
that the owner approves, and everything is in the audit log.

---

## 3. Feature research — full catalogue

Legend: **P1** = MVP (first release), **P2** = next, **P3** = later / SaaS growth.

### 3.1 Core parking operations

| #   | Feature                                   | Notes                                                                                                                                                                                               | Phase                            |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | **Check-in (bring bike)**                 | Search plate → if known, auto-fill rider & bike; else quick-register. Pick parking type (day / night / 24h / pass). Generates **ticket number** + timestamp + staff name. Target: under 20 seconds. | P1                               |
| 2   | **Check-out (collect bike)**              | Search by plate, ticket no., rider phone or scan QR. System **calculates the fee** from time parked + rate rules, shows balance, takes payment, records who released it.                            | P1                               |
| 3   | **Ticket / token**                        | Ticket number (e.g. `A-0142`) written on a reusable physical tag/token number, and/or **SMS ticket**, and/or printed QR slip (P2). Tag number links the physical token to the record.               | P1 (tag+number) / P2 (QR, print) |
| 4   | **Currently parked list ("in the yard")** | Live list of bikes inside, with time-in, type, amount due so far, overstay flags.                                                                                                                   | P1                               |
| 5   | **Belongings left**                       | Checkboxes: helmet(s), reflector jacket, rain coat, bag, phone charger, other + notes. Shown at checkout so they are returned.                                                                      | P1                               |
| 6   | **Condition photos at check-in**          | 1–3 photos of the bike (protects against "you broke my mirror"). Compressed before upload.                                                                                                          | P2                               |
| 7   | **Bay / slot / row**                      | Optional slot label (Row B, Slot 12) so staff find the bike fast. Capacity counter "86 / 120".                                                                                                      | P2                               |
| 8   | **Re-entry / in-and-out on same ticket**  | For riders who come and go during the day on a day ticket or monthly pass.                                                                                                                          | P2                               |
| 9   | **Transfer between branches**             | Move a bike record to another branch.                                                                                                                                                               | P3                               |

### 3.2 Pricing & rates (must be flexible — every parking prices differently)

| #   | Feature                             | Notes                                                                                                                            | Phase                      |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 10  | **Rate plans**                      | Owner defines: Day rate (e.g. 06:00–19:00), Night rate (e.g. 19:00–08:00), 24-hour rate, hourly rate, per-calendar-day rate.     | P1                         |
| 11  | **Rule engine**                     | Grace period (e.g. 15 min free), night cut-off time, "night that crosses into day = night + day", max daily cap, minimum charge. | P1 (basic) / P2 (advanced) |
| 12  | **Vehicle categories**              | Motorcycle, tuk-tuk/bajaji, bicycle, car — each with own rates (lets non-boda parkings use it too).                              | P1 (categories)            |
| 13  | **Passes / subscriptions**          | Weekly / monthly pass for regulars: pay once, park unlimited nights. Expiry reminders.                                           | P2                         |
| 14  | **Prepaid wallet / credit balance** | Rider deposits money, nightly fee auto-deducted.                                                                                 | P2                         |
| 15  | **Discounts**                       | Fixed or %, needs reason; above a limit needs owner approval.                                                                    | P1                         |
| 16  | **Extra charges**                   | Helmet storage, washing, lost-token fee, overstay penalty, battery charging.                                                     | P1 (lost token, extras)    |
| 17  | **Price history**                   | Old sessions keep the price that applied at that time.                                                                           | P1                         |

### 3.3 Payments & money

| #   | Feature                               | Notes                                                                                                                                   | Phase                    |
| --- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| 18  | **Cash payments**                     | Pay at check-in (prepaid) or at check-out (postpaid) — owner chooses default per rate.                                                  | P1                       |
| 19  | **Mobile money (manual record)**      | Record MTN MoMo / Airtel Money payment with transaction ID (staff types it).                                                            | P1                       |
| 20  | **Mobile money (automatic)**          | Push payment prompt to rider phone via an aggregator (e.g. Flutterwave, Pesapal, Yo! Payments, MTN MoMo API) and confirm by webhook.    | P3                       |
| 21  | **Partial payments & debts ("deni")** | Rider can owe; debt follows the rider/bike; warning at next check-in; debtor list; optionally block release until paid (owner setting). | P1                       |
| 22  | **Receipts**                          | Digital receipt (screen + SMS); printable receipt (P2, Bluetooth 58mm thermal printer).                                                 | P1 screen / P2 SMS+print |
| 23  | **Void / refund with approval**       | Staff requests, owner approves on their phone. Reason required.                                                                         | P1                       |
| 24  | **Money stored as integers (UGX)**    | No decimals → no rounding bugs. Currency configurable per org for other countries.                                                      | P1                       |

### 3.4 Staff, shifts & cash control (anti-leakage — the owner's #1 need)

| #   | Feature                                  | Notes                                                                                                                                               | Phase |
| --- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 25  | **Staff accounts**                       | Owner invites staff by phone/email; assign role + branch; deactivate instantly when staff leaves.                                                   | P1    |
| 26  | **Shifts**                               | Staff opens shift (with opening float) → works → closes shift. Every transaction belongs to a shift.                                                | P1    |
| 27  | **Cash-up / reconciliation**             | At close: system shows **expected cash** and **expected MoMo**; staff enters **counted cash**; difference (short/over) recorded and shown to owner. | P1    |
| 28  | **Handover**                             | Night staff hands to day staff: list of bikes inside is confirmed (head-count).                                                                     | P2    |
| 29  | **Audit log**                            | Every create/update/void/approval: who, what, when, from which device. Read-only, cannot be deleted.                                                | P1    |
| 30  | **Staff performance**                    | Bikes handled, money collected, shortages history, voids requested.                                                                                 | P2    |
| 31  | **Staff attendance & salaries/advances** | Clock-in, salary owed, advances given.                                                                                                              | P3    |
| 32  | **Yard count / spot check**              | Owner (or manager) does a physical count; system compares to "currently parked" list and flags missing records (catches unrecorded bikes).          | P2    |

### 3.5 Security & release control (protects against theft)

| #   | Feature                    | Notes                                                                                                                                                                                                                   | Phase                           |
| --- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 33  | **Release verification**   | At checkout staff must confirm: token/ticket matches **and** rider's face/phone matches. Show rider photo + bike photo on screen.                                                                                       | P1 (ticket+phone) / P2 (photos) |
| 34  | **OTP release**            | Lost token → system sends a code by SMS to the registered phone; release only with code + lost-token fee.                                                                                                               | P2                              |
| 35  | **Authorized collectors**  | Rider can name another person allowed to collect (name, phone, NIN).                                                                                                                                                    | P2                              |
| 36  | **Watchlist / blacklist**  | Flag plate/chassis (reported stolen, unpaid debts, banned). Big red alert on check-in.                                                                                                                                  | P1 (flag)                       |
| 37  | **Rider & bike KYC**       | Rider: name, phone(s), NIN (optional), photo, next of kin, stage/SACCO. Bike: plate, make/model, colour, chassis & engine no. (optional), owner if different from rider (many riders work bikes owned by someone else). | P1 (basic) / P2 (photos, owner) |
| 38  | **Incidents**              | Record damage, theft attempt, police visit, dispute; attach photos; status open/closed.                                                                                                                                 | P2                              |
| 39  | **Abandoned bike process** | Bikes past N days auto-flagged; accumulate charges; notice SMS; record handover to police/owner.                                                                                                                        | P2                              |

### 3.6 Expenses & business finance

| #   | Feature         | Notes                                                                                                                                                     | Phase      |
| --- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 40  | **Expenses**    | Rent, security guard, electricity/lights, KCCA/municipal fees, repairs, salaries. Staff can record small expenses paid from the till (counts in cash-up). | P1 (basic) |
| 41  | **Profit view** | Income − expenses per day/week/month per branch.                                                                                                          | P2         |

### 3.7 Reports & dashboard

| #   | Feature                                   | Notes                                                                                                                            | Phase                        |
| --- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 42  | **Owner dashboard**                       | Today: bikes in, bikes out, inside now, money collected (cash/MoMo), debts, shortages, alerts.                                   | P1                           |
| 43  | **Reports**                               | Daily/weekly/monthly revenue, occupancy by hour (busiest times), day vs night mix, top customers, debtors, shift reports, voids. | P1 (daily/shift) / P2 (rest) |
| 44  | **Export**                                | CSV / PDF export, print daily summary.                                                                                           | P2                           |
| 45  | **Daily summary SMS / WhatsApp to owner** | Auto-sent at closing time.                                                                                                       | P2                           |

### 3.8 Customer-facing (CRM)

| #   | Feature                        | Notes                                                                                                            | Phase |
| --- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ----- |
| 46  | **Customer profile & history** | Every visit, payment, debt, incidents.                                                                           | P1    |
| 47  | **SMS notifications**          | Check-in ticket, check-out receipt, pass expiry, debt reminder. Via Africa's Talking (works across UG/KE/TZ/RW). | P2    |
| 48  | **Loyalty**                    | e.g. every 10th night free; referral.                                                                            | P3    |
| 49  | **Rider self-service portal**  | Phone login → see balance, history, buy pass.                                                                    | P3    |

### 3.9 Platform / SaaS (so other parkings can use it)

| #   | Feature                                   | Notes                                                                                       | Phase                                   |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------- |
| 50  | **Multi-organization (tenant isolation)** | Built in from day 1 in the data model — cheap now, very expensive later.                    | P1 (model)                              |
| 51  | **Multi-branch per organization**         | One owner, several parkings.                                                                | P1 (model) / P2 (UI)                    |
| 52  | **Onboarding wizard**                     | New parking signs up → name, location, capacity, rates, invite staff → ready in 10 minutes. | P2                                      |
| 53  | **Subscription billing for parkings**     | Free tier (1 branch, 2 staff) → paid tiers.                                                 | P3                                      |
| 54  | **Languages**                             | English first; Luganda & Swahili translations (i18n ready from day 1).                      | P1 (i18n structure) / P2 (translations) |
| 55  | **Org settings**                          | Logo, currency, time zone, receipt footer, opening hours, policies.                         | P1                                      |

### 3.10 Non-functional requirements (as important as features)

- **Responsive on every screen size** — phones from 320px wide get a bottom tab bar; tablets get an icon rail; laptops and desktops get a full sidebar; large monitors cap content at a readable width.
- **Mobile-first, works on cheap Android phones** — big buttons, few taps, readable in sunlight, dark mode for night shift.
- **Works offline / poor network** — Firestore offline persistence + installable **PWA**. Check-in/out must work with no data bundle and sync later. (Ticket numbers designed so two offline phones cannot collide — see §5.4.)
- **Fast** — check-in and check-out each under ~20 seconds of staff time.
- **Low data cost** — compress photos, paginate lists, avoid big real-time listeners.
- **Secure** — Firestore Security Rules enforce org + role on every read/write; privileged money operations run server-side.
- **Trustworthy money** — totals computed server-side, records immutable once a shift closes.
- **Privacy** — NIN and phone numbers visible only to roles that need them; data stays per organization.

---

## 4. Key user flows

### 4.1 Check-in (attendant)

1. Tap **Bring In** → type plate (e.g. `UEK 123A`) — plate is normalized (uppercase, no spaces) for search.
2. Known bike → rider + debt + watchlist status shown. Unknown → quick form (plate, rider name, phone; rest optional).
3. Choose type: Day / Night / 24h / Pass. Select belongings. Optional photo.
4. If rate is prepaid → take payment (cash / MoMo + txn ID).
5. Enter/confirm the physical **tag number** → Save → ticket shown (and SMS in P2).

### 4.2 Check-out (attendant)

1. Tap **Release** → search plate / ticket / tag / phone (or scan QR in P2).
2. Screen shows: rider photo/name, bike, time in, duration, **amount due** (with breakdown), belongings to return, debts.
3. Verify token + rider. Take payment (or record debt if allowed). Confirm release.
4. Session closed; receipt shown.

### 4.3 Shift

Open shift (float) → work → Close shift: count cash → system shows expected vs counted → submit → owner sees report & any shortage.

### 4.4 Owner approvals

Push/in-app notification: "Peter requests void of ticket A-0142 (reason: wrong plate)" → Approve / Reject.

---

## 5. Technical architecture

### 5.1 Stack

- **Next.js (latest, App Router)**, React Server Components where useful, **Server Actions / Route Handlers** for privileged writes.
- **TypeScript** strict mode; **Zod** for validating every form and server input (shared schemas client+server).
- **Tailwind CSS** + a small component kit (shadcn/ui style, Radix primitives) for accessible inputs/dialogs.
- **Firebase Auth**: email + password for admins. Staff sign in with **phone number + password**, which the app maps to an internal login email, so there are no SMS costs. Roles are stored in `organizations/{orgId}/members/{uid}`, not in custom claims.
- **Cloud Firestore**: primary database, offline persistence enabled on the client.
- **Firebase Storage**: rider/bike/condition photos (compressed client-side).
- **Client SDK only (owner decision, 2026-11-29)**: the browser reads and writes Firestore directly, and there is **no Admin SDK and no service-account key**. Firestore Security Rules are the only enforcement layer. Anything that must never be trusted to a phone (for example, a cross-device ticket counter or a scheduled job) can later move to Cloud Functions without changing the data model.
- **Cloud Functions (P2)**: scheduled jobs (overstay/abandoned flags, daily summary SMS, pass expiry), aggregates.
- **Hosting**: Vercel or Firebase App Hosting (both support Next.js App Router).
- **Testing**: Vitest (fee calculator & rules — the most critical logic), Firebase Emulator Suite for security-rules tests, Playwright for main flows.

### 5.2 Folder structure (proposed)

```
src/
  app/
    (auth)/login, (auth)/invite/[token]
    (app)/[orgSlug]/
      dashboard/        # owner/manager
      yard/             # currently parked
      check-in/  check-out/
      customers/  motorcycles/
      payments/  shifts/  expenses/
      reports/  approvals/  incidents/
      settings/ (org, branches, rates, staff)
    api/                # webhooks (SMS, mobile money) later
  components/  (ui/, forms/, layout/)
  lib/
    firebase/ (client.ts, admin.ts)
    pricing/  (fee engine — pure functions, heavily tested)
    validation/ (zod schemas)
    auth/ (session, role guards)
  types/
firestore.rules  storage.rules  firestore.indexes.json
```

### 5.3 Firestore data model (multi-tenant)

All business data lives **under the organization** so security rules are simple and
tenants can never see each other.

```
users/{uid}                         profile, orgIds[], defaultOrg
organizations/{orgId}               name, slug, currency, timezone, plan, settings
  members/{uid}                     role, branchIds[], status, displayName, phone
  branches/{branchId}               name, location, capacity, ticketPrefix
  rates/{rateId}                    category, type(day|night|24h|hourly|pass), amount,
                                    windows, graceMinutes, prepaid, active, version
  customers/{customerId}            name, phones[], nin?, photoUrl, nextOfKin,
                                    balance (debt/credit), flags, searchKeys[]
  motorcycles/{motoId}              plate, plateNormalized, make, model, colour,
                                    chassisNo?, engineNo?, ownerName?, customerIds[],
                                    photoUrl, watchlist{flag, reason}
  sessions/{sessionId}              ticketNo, tagNo, branchId, motoId, customerId,
                                    plate (denormalized), type, rateSnapshot,
                                    checkInAt, checkInBy, checkOutAt?, checkOutBy?,
                                    belongings[], photos[], status(active|closed|void),
                                    amountDue, amountPaid, shiftIdIn, shiftIdOut
  payments/{paymentId}              sessionId?, customerId, amount, method(cash|mtn|airtel),
                                    txnRef?, shiftId, staffId, createdAt, status
  shifts/{shiftId}                  staffId, branchId, openedAt, openingFloat, closedAt,
                                    expectedCash, expectedMomo, countedCash, variance
  expenses/{expenseId}              category, amount, paidFrom(till|owner), shiftId?, note
  approvals/{approvalId}            kind(void|refund|discount), targetRef, requestedBy,
                                    reason, status, decidedBy
  incidents/{incidentId}            sessionId?, type, description, photos[], status
  auditLogs/{logId}                 actor, action, target, before?, after?, at (write-once)
  counters/{branchId_yyyymmdd}      daily ticket sequence (server-side)
```

Rules of thumb:

- **Denormalize** plate/rider name onto `sessions` so lists load in one query.
- `rateSnapshot` copied into each session → changing prices never alters history.
- Composite indexes: `sessions(branchId, status, checkInAt)`, `payments(shiftId, createdAt)`, `motorcycles(plateNormalized)`.

### 5.4 Ticket numbers & offline

Sequential numbers need a server transaction, which fails offline. Plan:

- Online: server action increments `counters/…` → `A-0142`.
- Offline: device issues a provisional code `A-<deviceCode>-<seq>`; the **physical tag number** is the primary handle at the gate anyway, so operations never block.

### 5.5 Security model (as built)

- **Sign-in:** Firebase Auth runs in the browser. Pages under `/o/[orgId]` are guarded on the client by `OrgProvider`, which requires an **active** membership in that parking.
- **Roles live in `members`:** `organizations/{orgId}/members/{uid}` stores `role` (admin, manager or staff) and `status` (active or disabled). The rules read it on every request, so disabling someone locks them out immediately. Each person finds their own parkings with a collection-group query (`members` where `uid == me`).
- **Creating a parking:** a single batch writes the organisation, its founding admin member, the first branch, the user profile and an audit entry. The rules accept this only when the creator is making themselves admin of a brand-new organisation.
- **Adding staff:** an admin creates a phone + password login using a second, in-memory Auth instance, so the admin stays signed in, then writes the staff member's `members` document. Only active admins can add members or change a role or status. Nobody can change their own membership, so a parking always keeps at least one admin. Members are never deleted, only disabled.
- **What staff can do:** staff may **create** records but **cannot change amounts or delete**. `auditLogs` are create-only and must be written as yourself with the server time. Prices, staff and settings are admin-only.
- **Known limits of client-only:** an admin cannot reset a staff member's password; they disable the account and add the person again with a new phone number. Money totals must be designed so that the rules can validate them (for example, payments are append-only records and totals are derived from them).
- **Tests:** `npm run test:rules` covers every rule against the emulator, and CI runs it on every push.

### 5.6 Fee engine (heart of the system)

A pure TypeScript function: `calculateFee(checkInAt, checkOutAt, rateSnapshot, orgTimezone) → { total, breakdown[] }`.
Handles day/night windows, crossing midnight, grace period, daily caps, multiple nights,
passes, extras. 100% unit tested with real scenarios from your parking.

---

## 6. Roadmap

### Phase 0 — Foundation (setup)

Next.js + TS + Tailwind scaffold, lint/format, Firebase project (dev + prod), emulators,
auth, org/role model, security rules skeleton, app shell (mobile nav), CI.

### Phase 1 — MVP: "run my parking on it"

Org settings & one branch · staff invite & roles · rates & fee engine · customers & motorcycles ·
check-in / check-out / yard list · belongings · cash + manual MoMo payments · debts ·
discounts & extras · void/refund approvals · shifts & cash-up · basic expenses ·
watchlist flag · owner dashboard + daily & shift report · audit log · PWA + offline.

**Success test:** your parking runs a full week with no paper book, and the owner
dashboard matches the cash counted every day.

### Phase 2 — Trust & convenience

Photos (rider, bike, condition) · SMS tickets/receipts/OTP release (Africa's Talking) ·
QR tickets & Bluetooth receipt printing · passes & prepaid wallet · slots/capacity ·
handover & yard count · incidents & abandoned bikes · advanced reports, CSV/PDF ·
daily summary to owner · multi-branch UI · Luganda/Swahili · onboarding wizard for new parkings.

### Phase 3 — Scale to other parkings (SaaS)

Self-signup & subscription billing · automatic mobile-money collection · rider self-service
portal · loyalty · staff attendance & payroll · platform admin console · analytics across branches.

---

## 7. Owner decisions (answered 2026-11-29)

| Topic                  | Decision                                                                             | What it means for the build                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name**               | **ParkEzzy**                                                                         | Used in the app, PWA manifest and receipts.                                                                                                                                                                                                 |
| **Pay timing**         | **Both** — prepaid at check-in _or_ postpaid at check-out                            | Every session supports payment at either point; the rate plan sets the default and staff can switch per session. A session can carry partial payments.                                                                                      |
| **Pricing**            | Flat night rate, **amount and night hours fully configurable by the owner**          | No hard-coded prices or times. Owner sets amount, night start/end, grace period per vehicle category in Settings → Rates. Day, hourly and pass rates use the same engine, so they can be switched on later without code changes.            |
| **Tokens**             | Paper slips today                                                                    | P1: system issues a short **ticket number** for the staff to write on the slip (or read from the screen). P2: printable/SMS ticket with QR so paper slips can be dropped. Lost slip → lost-ticket flow (phone verification + optional fee). |
| **Debts**              | **Owner approval needed** to release an unpaid bike                                  | Unpaid check-out creates an _approval request_ ("release on credit"); bike stays "awaiting approval" until the owner approves on their phone; approved amount becomes a customer debt shown on every future check-in.                       |
| **Devices**            | Staff will use smartphones (own or owner-bought); a shared tablet must also work     | Mobile-first responsive UI that also works on a tablet. Staff log in personally with phone number + password, so on a **shared device** there is a quick **switch-user** so every action is attributed to the right person.                 |
| **Rider info**         | Name & phone, **NIN**, **photo**, **next of kin**, **bike owner** (if not the rider) | Name + phone + plate required; NIN, photos, next of kin, bike owner captured in P1 forms (optional fields so check-in is never blocked). Photos therefore move from P2 into **P1**. NIN visible only to owner/manager.                      |
| **Firebase**           | Project already created                                                              | Project **BPMS** (`bpms-11fd4`), web app **BodaParkEzzy**. Only the public web config goes in `.env.local`; **no admin/service-account key** (client SDK only).                                                                             |
| **Country / currency** | Uganda / UGX (assumed default)                                                       | Currency and time zone (Africa/Kampala) are org settings so other countries can use it.                                                                                                                                                     |

Still open (not blocking Phase 0): SMS budget for Phase 2, logo/colours.

## 8. Working agreement

- Code lives at `https://github.com/kasulemoses/boda-managing-system` (branch `main`, feature branches + PRs).
- We build phase by phase; each feature lands with tests for its business rules.
- This document is the single source of truth — we update it as decisions are made.
