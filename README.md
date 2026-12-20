# BloodConnect — Mandya, Karnataka

End-to-end blood donation coordination platform built with **Next.js App Router, React, TypeScript, Tailwind CSS**, **Firebase** (Admin SDK, Auth, Cloud Firestore, private Storage, Cloud Messaging), **Leaflet + OpenStreetMap**, **pdf-lib**, and **Vercel** deployment configuration.

> **Important pilot notice:** In demo mode (`DEMO_MODE=true`), all institutions, blood stock counts, requests, and user profiles are **fictional simulated records** for Mandya pilot evaluation. Clinical screening rules, red cell compatibility references, privacy retention policies, and institutional partnerships require formal medical officer and legal review before admitting real users.

---

## Key Features Implemented

- **Public pages (no sign-in required):** Homepage matching PRD v2.0 layout & palette (`#F7F5F2`, `#19283E`, `#BE2142`, `#751D29`, `#D99A36`, `#18834B`), `/find-blood` (all 8 blood groups, Mandya locality & GPS search, Leaflet map + accessible list fallback, freshness states: available / unavailable / outdated / unreported / unverified), `/blood-banks`, `/how-it-works`, `/eligibility`, `/awareness`, `/about`, `/faq`, `/contact`, `/privacy`, `/terms`, `/offline`.
- **Bilingual Education & Pre-check (`/eligibility`):** ~40s illustrated English/Kannada guide (English narration fallback, English captions, optional Kannada subtitles, pause/replay/mute/skip) honestly marked as awaiting clinician-recorded audio, followed by a one-question-per-screen bilingual pre-check with conditional follow-ups and `"Not sure"`.
- **Polished Auth (`/login`, `/register`, `/forgot-password`, `/onboarding`):** Split desktop layout (`<=1040px`) removing photo below `768px`, single form for all roles, Show/Hide keeping focus, inline accessible errors (`aria-live="assertive"`), password reset with neutral messaging, optional Google Sign-In shown **only when configured**, no demo role switcher inside `/login`.
- **Role-Based Workspaces (server-enforced authorization):**
  - `/dashboard/patient` — Create request (idempotency key, map pin confirmation, duplicate check offering reopen or admin review), active vs history lists.
  - `/requests/[id]` — Single status, `5 → 10 → 25 km` radius circle map, response counts, nearby stock fallback, strict contact redaction before donor consent and after closure.
  - `/dashboard/donor` — 24h availability confirm/pause, private decline, explicit consent modal before acceptance, donation logging with duplicate prevention, `1 / 3 / 5 / 10` donation badges, `"You Made a Difference!"` in green, downloadable PDF certificates (`/api/certificates/[id]/pdf`) excluding medical details.
  - `/dashboard/institution` — Verification-pending gate blocking stock edits & clinical actions server-side until admin approval; atomic 8-group stock table with optimistic version checking (`409 Conflict` refresh); incoming request fulfillment; donation verification queue.
  - `/dashboard/admin` — Real computed metrics, flagged duplicate review queue, institution verification & clinical permissions (with private evidence download), suspension/reinstatement, audit logs, manual escalation/expiry trigger.
- **PWA:** `public/manifest.webmanifest` + `public/sw.js` (caches static shell & `/offline` only — **never** caches `/api/*` blood stock so offline views cannot imply current availability).

---

## Local Setup

```bash
npm install
cp .env.example .env.local
# Keep DEMO_MODE=true for the separate fictional demo store (no browser localStorage DB!)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Fictional Demo Accounts (only when `DEMO_MODE=true`)

| Role | Email | Password |
| :--- | :--- | :--- |
| Patient / Caregiver | `asha@example.com` | `Patient@2026!` |
| Donor (~3.7 km, O−) | `ananya@example.com` | `Donor@2026!` |
| Hospital (Verified, clinical) | `staff.pes@example.com` | `Hospital@2026!` |
| Blood Bank (Verified, clinical) | `bank.mandya@example.com` | `Bank@2026!` |
| Hospital (Pending Verification) | `pending.kaveri@example.com` | `Pending@2026!` |
| Admin (Privately provisioned) | `admin@bloodconnect.demo` | `Admin@2026!` |

---

## Switching to Production Firebase

1. Create **two separate Firebase projects**: one for Demo, one for Production.
2. Enable **Firebase Authentication** (Email/Password; optionally Google), **Cloud Firestore**, **Cloud Storage**, and **Cloud Messaging**.
3. Deploy rules and indexes from this repository:
   - `firestore.rules`
   - `storage.rules`
   - `firestore.indexes.json`
4. Set environment variables in Vercel (see `.env.example`):
   - `DATA_BACKEND=firebase`
   - `DEMO_MODE=false`
   - `SESSION_SECRET=<random 32+ char secret>`
   - `CRON_SECRET=<random secret>`
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET`
   - Optional Google Sign-In: `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` + `NEXT_PUBLIC_FIREBASE_*` keys.

---

## Deploying to Vercel

1. Push this repository to GitHub and import it into Vercel.
2. Add the environment variables above (for an initial fictional preview deployment, set `DATA_BACKEND=demo`, `DEMO_MODE=true`, `SESSION_SECRET`, and `CRON_SECRET`).
   - *Note:* Serverless `/tmp` demo storage is ephemeral per instance; attach **Firebase Firestore** for durable multi-instance persistence in production.
3. `vercel.json` schedules `/api/cron/escalate`. *(Vercel Hobby plans run crons once daily; Vercel Pro supports more frequent intervals. Admins can also trigger escalation & expiry from `/dashboard/admin`.)*

---

## Running Acceptance Tests

```bash
npm test
npm run lint
npm run build
```

See [tests/acceptance.test.ts](tests/acceptance.test.ts) for all 7 PRD Page 8 acceptance checks.
