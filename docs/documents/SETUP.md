# Film Log: setup and internals

The technical reference, for people **working on the code**: running it locally, every database script and what it does, the server functions, how sync works, and how the project is organised. The [README](../../README.md) is the overview.

**Just want to use Film Log?** Follow [Run your own Film Log](SELF_HOSTING.md) instead: the same setup as step-by-step instructions with no programming, plus how to get updates.

## Getting started in detail

### 1. Install dependencies

```bash
cd filmlog
npm install
```

### 2. Add Supabase credentials

Copy the example env file and fill in your project values (Supabase Dashboard → Project Settings → API):

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

Optionally add `EXPO_PUBLIC_WEB_URL=https://<your live site>`. Passwords are always reset on the web, so a reset email requested from the phone opens this address (without it, Supabase uses its Site URL).

`.env` is gitignored. Only use the **publishable / anon** key here: `EXPO_PUBLIC_*` values are bundled into the client, and Row Level Security is what protects the data. Never use the `service_role` key.

### 3. Run

```bash
npm run web        # browser
npm start          # Expo dev menu — press w for web, i for iOS, a for Android
```

If you change `.env`, restart with a cleared cache: `npx expo start -c`.

> See [ARCHITECTURE.md](ARCHITECTURE.md) for how the app is structured, how offline sync works, and known limitations.

> **Upgrading from the paused build?** Run `supabase/13`–`18` (see [Supabase Setup](#supabase-setup)), then reload the web app and restart Expo Go on every device. Rolls and frames then sync with conflict protection; Settings → Sync shows status and anything that needs your choice.

## Supabase Setup

Run everything below in Supabase Dashboard → SQL Editor, **in this order**:

1. [`supabase/00_base.sql`](../../supabase/00_base.sql): the base schema (the first five tables, their row-level security, and the private `scans` bucket with its policies)
2. [`supabase/01_walks.sql`](../../supabase/01_walks.sql): walk tables, RLS, Realtime, counter RPCs
3. [`supabase/02_realtime_creator_notifications.sql`](../../supabase/02_realtime_creator_notifications.sql)
4. [`supabase/03_walk_edit_policies.sql`](../../supabase/03_walk_edit_policies.sql)
5. [`supabase/04_roll_visibility.sql`](../../supabase/04_roll_visibility.sql)
6. [`supabase/05_profiles_avatars.sql`](../../supabase/05_profiles_avatars.sql): profiles table + public `avatars` bucket
7. [`supabase/06_security_hardening.sql`](../../supabase/06_security_hardening.sql): private profiles, walk policy cleanup, counter triggers (required)
8. [`supabase/07_film_purchases.sql`](../../supabase/07_film_purchases.sql): film inventory
9. [`supabase/08_lab_dropoffs.sql`](../../supabase/08_lab_dropoffs.sql): lab drop-offs and roll status details
10. [`supabase/09_scan_backup.sql`](../../supabase/09_scan_backup.sql): scan backup confirmation
11. [`supabase/10_chemical_sets_batches.sql`](../../supabase/10_chemical_sets_batches.sql): chemical sets and development batches
12. [`supabase/11_roll_realtime.sql`](../../supabase/11_roll_realtime.sql): Realtime notifications for new rolls
13. [`supabase/12_shot_metadata_columns.sql`](../../supabase/12_shot_metadata_columns.sql): ensure optional frame metadata columns exist
14. [`supabase/13_roll_revision_tracking.sql`](../../supabase/13_roll_revision_tracking.sql), [`14_guarded_roll_writes.sql`](../../supabase/14_guarded_roll_writes.sql) and [`15_guarded_deletions.sql`](../../supabase/15_guarded_deletions.sql): conflict-safe roll/frame sync (run all three, in order)
15. [`supabase/16_location_journals.sql`](../../supabase/16_location_journals.sql): location journals table
16. [`supabase/17_batch_details.sql`](../../supabase/17_batch_details.sql): fixer, wetting agent and solution volume on batches; minimum concentrate on chemical sets
17. [`supabase/18_frame_realtime.sql`](../../supabase/18_frame_realtime.sql): live frame updates across devices
18. [`supabase/19_film_stock_process.sql`](../../supabase/19_film_stock_process.sql): development process (B&W, C-41, E-6, ECN-2) on custom film stocks
19. [`supabase/20_roll_expiry.sql`](../../supabase/20_roll_expiry.sql): film expiry date and extra exposure for age on rolls (rolls with these details stay on the device until it runs)
20. [`supabase/21_privacy_and_scans.sql`](../../supabase/21_privacy_and_scans.sql): turns off public reads of rolls, frames and journals until v2 (they exposed frame locations), keeps the `scans` bucket private with server-side limits (50 MB, images only), and adds the scan UPDATE policy that re-uploads need (required)
21. [`supabase/22_lenses.sql`](../../supabase/22_lenses.sql): a lens list in Gear and a lens on rolls and frames (until it runs, lenses stay on the device, and rolls or frames with a lens wait there too); `supabase/tests/lenses.sql` checks lenses are private to their owner
22. [`supabase/23_lens_cameras.sql`](../../supabase/23_lens_cameras.sql): the cameras a lens is used with, and a camera's usual or built-in lens (until it runs, these details stay on the device)
23. [`supabase/24_account_deletion.sql`](../../supabase/24_account_deletion.sql): makes rolls, frames, cameras and film stocks follow a deleted user (`ON DELETE CASCADE`), so deleting a user in the dashboard works
24. [`supabase/25_projects.sql`](../../supabase/25_projects.sql): projects, private collections of frames (until it runs, projects stay on the device and upload at the next sync); `supabase/tests/projects.sql` checks they're private to their owner.
25. [`supabase/26_advisor.sql`](../../supabase/26_advisor.sql): the film advisor's daily question count (only the server can add to it); `supabase/tests/advisor.sql` checks the limit and that users can't reset their own count.
26. [`supabase/27_two_factor.sql`](../../supabase/27_two_factor.sql): optional two-factor sign-in. First switch on Authentication → Sign In / Providers → Multi-Factor Authentication → **TOTP** in the dashboard. Then for users who turn it on (Settings → Two-factor sign-in), a password-only session can't read or change their data, scans or account; `supabase/tests/two_factor.sql` checks it. If someone loses their authenticator, remove their factor in Authentication → Users → the user → MFA factors.
27. [`supabase/28_public_pages.sql`](../../supabase/28_public_pages.sql): public project pages and visitor reports (owner-only; visitors read pages only through the `public-page` function). Then deploy that function so it works without signing in: `npx supabase functions deploy public-page --no-verify-jwt`. Reports land in the `page_reports` table; check it now and then. `supabase/tests/public_pages.sql`.

### Account deletion (Edge Function)

Settings → Delete my account calls the `delete-account` Edge Function, which deletes the user's scans, rows and account with the service role key (which never goes in the app). Deploy it once with the Supabase CLI (no install needed with `npx`):

```bash
npx supabase login                                   # opens the browser
npx supabase link --project-ref <your-project-ref>   # Settings → General → Reference ID
npx supabase functions deploy delete-account
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to the function automatically. Until it's deployed, the button explains that account deletion isn't set up and deletes nothing.

### Film advisor (Edge Function)

A step-by-step version for first-timers, with costs and troubleshooting, is in [docs/ADVISOR_SETUP.md](ADVISOR_SETUP.md).

The advisor calls Claude through the `film-advisor` Edge Function, which holds your Anthropic API key (never put it in `.env` or the app). Get a key at [console.anthropic.com](https://console.anthropic.com) → API Keys, and set a monthly spend limit there too. Then, after running `supabase/26_advisor.sql`:

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # the key, stored on Supabase only
npx supabase secrets set ADVISOR_DAILY_LIMIT=20            # optional: questions per user per day (default 20)
npx supabase functions deploy film-advisor
```

Users choose **Quick** (Claude Haiku 5.5) or **Thorough** (Claude Opus 5.5); the function maps those two names to models and refuses anything else, so the app can't pick another model. Rough cost per question: under a cent on Quick, about 2¢ on Thorough. A failed answer doesn't count towards the limit. Until it's deployed, the advisor says it isn't set up.

`01_walks.sql` creates the walk tables with their (stricter) policies; the walks feature stays hidden behind `SOCIAL_ENABLED`. See [ARCHITECTURE.md §8](ARCHITECTURE.md#8-security-model--known-limitations).

### Roll sync

Rolls and frames sync through revision-checked database functions instead of direct table writes:

- Every roll and frame row has a `sync_revision` that the database bumps on each write (13).
- Clients can't write `rolls`/`shots` directly. They call `guarded_roll_write` / `guarded_shot_write`, which only save if the caller's expected revision still matches (14). An out-of-date app gets a permission error instead of overwriting newer data, so reload every device after running 14.
- Deletes are revision-checked too, and leave hidden tombstones so other devices learn about them (15).

The app keeps, per roll and frame, the cloud version it last synced. It pushes only what changed locally and merges cloud changes field by field (see `src/utils/rollMerge.ts`). The first sync after upgrading compares each device's copy with the cloud: values missing on one side are filled from the other, and real differences appear in Settings → Sync for you to choose. Back up the database (or export a local snapshot on each device) before running 13–15.

SQL tests for 13–15 are in [`supabase/tests/`](../../supabase/tests). They need a disposable project with two users and roll back their changes.

### Base schema and legacy migrations

The first tables, their row-level security and the `scans` bucket are in [`supabase/00_base.sql`](../../supabase/00_base.sql) (they used to be SQL blocks here). It only creates what's missing, so it's safe to run on an existing project too. Projects created before the numbered scripts may also need the old "Phase 5–8" column additions; every later script adds what it needs with `if not exists`.

### Database tests

`supabase/tests/*.sql` check row-level security and the server functions. CI builds a database from nothing on every PR (job **Database tests**): it starts a local Supabase, applies `00` … `NN` in order, adds two fixture users and runs every test (`scripts/sql-tests.sh`). To run them yourself you need Docker:

```bash
npx supabase start          # local database, auth and storage (supabase/config.jsonc)
scripts/sql-tests.sh        # applies the scripts and runs the tests
npx supabase stop
```

Never run the tests against the hosted project: they create fixture users and change the request identity.

### Storage bucket

`00_base.sql` creates the private `scans` bucket and its first policies; `supabase/21_privacy_and_scans.sql` then sets its limits and the full policy set (including UPDATE, which re-uploading a scan needs).

Scans are stored at `{userId}/{rollId}/{shotId}.{ext}` and served via signed URLs (1-hour expiry).

The app rejects scans over 50 MB, which is Supabase's per-file limit on the free plan. On a paid plan, raise the bucket's limit (Storage → scans → Edit) and `MAX_SCAN_MB` in `src/utils/scanUploadSafety.ts` to match.

---

## Deployment (web)

1. Build the static site: `npx expo export --platform web`. The output goes to `dist/`.
2. Host `dist/` on Vercel, Netlify or Cloudflare Pages. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the host's environment settings, because they're built into the bundle. For a personal site, also set `EXPO_PUBLIC_SIGNUPS=closed` and turn off **Allow new users to sign up** in Supabase → Authentication (step-by-step: [docs/SELF_HOSTING.md](SELF_HOSTING.md)).
3. Send every path to `index.html` (a single-page-app rewrite) so links like `/roll/abc` work when opened or refreshed.
4. In Supabase → Authentication → URL Configuration, set **Site URL** to the live address and add `https://<live address>/**` and `filmlog://**` to **Redirect URLs**, so sign-up and password-reset emails link to the live site and the phone app.

The phone app runs through Expo Go; a standalone build (EAS, TestFlight) comes later.

---

## Project Structure

```
filmlog/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx           # Rolls list (home)
│   │   ├── inventory.tsx       # Film Stash (inventory)
│   │   ├── develop.tsx         # Develop tab: chemical sets, batches, calculator link
│   │   ├── journal.tsx         # Location journals tab (List / Map toggle)
│   │   ├── walks.tsx           # Photo walks tab (hidden in v1: SOCIAL_ENABLED = false)
│   │   └── settings.tsx        # Settings tab
│   ├── calculator.tsx          # Development calculator
│   ├── batch/
│   │   └── new.tsx             # Develop a batch of rolls
│   ├── auth/
│   │   ├── login.tsx           # Sign in + forgot password
│   │   ├── signup.tsx          # Create account
│   │   └── reset-password.tsx  # Password reset (deep-linked from email)
│   ├── journal/
│   │   └── [label].tsx         # Location journal detail + frame timeline
│   ├── walks/
│   │   ├── [id].tsx            # Walk detail — stops, completion, review (hidden in v1)
│   │   └── new.tsx             # Create / edit walk with stop builder
│   ├── roll/
│   │   ├── [id].tsx            # Roll detail, frame list, scan attachment, film strip, shot map
│   │   ├── new.tsx             # New roll form
│   │   ├── import.tsx          # Bulk scan import from Photos or Files, incl. ZIPs (iOS/Android)
│   │   └── import.web.tsx      # Bulk scan import from images or ZIPs (web)
│   ├── profile/
│   │   └── [userId].tsx        # Public photographer profile
│   ├── settings/
│   │   ├── gear.tsx            # Camera + film stock management
│   │   ├── profile.tsx         # Edit handle, display name, bio, avatar, visibility
│   │   └── stats.tsx           # Stats dashboard + badges
│   └── _layout.tsx             # Root layout, session bootstrap, auth gate, Realtime
├── src/
│   ├── components/
│   │   ├── BadgeToast.tsx      # Badge / notification toasts
│   │   ├── Dropdown.tsx        # Shared dropdown
│   │   ├── LabDropoffModal.tsx # Lab drop-off form
│   │   └── ShotMap.tsx         # Map of shot locations
│   ├── constants/              # COLORS theme, default gear, film stocks, filter/weather options, badges
│   ├── mocks/                  # Web stubs for native-only packages
│   ├── services/
│   │   └── supabase.ts         # Supabase client, auth helpers, storage helpers
│   ├── store/
│   │   └── index.ts            # Zustand store (rolls, shots, gear, journals, walks, profiles, sync)
│   ├── types/
│   │   └── index.ts            # TypeScript interfaces
│   └── utils/
│       ├── index.ts            # uid, formatDate, rollProgress, validators
│       ├── badges.ts           # Badge stats + notification engine
│       ├── devCalc.ts          # Development time calculator
│       ├── chemistry.ts        # Shelf-life/capacity checks, batch mapping
│       ├── summary.ts          # This-month / all-time stats
│       ├── rollFilter.ts       # Roll search and filters
│       ├── exportXlsx.ts       # Roll/frame spreadsheet export
│       ├── exportFiles.ts      # Platform-specific save/share helpers
│       ├── exportZip.ts        # Scan archive and JPEG EXIF metadata
│       └── units.ts            # Metric storage and display conversions
├── supabase/                   # Incremental SQL scripts (run in numeric order)
├── metro.config.js             # Stubs react-native-maps on web
├── .env.example                # Required environment variables
├── ARCHITECTURE.md             # System design & data flow
└── package.json
```

---

## Default Gear

### Cameras
Nikon FE · Nikon L35AD2 · Unknown camera. These appear only once a roll uses them; new accounts start with no cameras.

### Film Stocks (17 included)
Kodak Portra 160/400/800, Gold 200, ColorPlus 200, Ektar 100, UltraMax 400, Tri-X 400
Fuji Superia 400, Pro 400H, Velvia 50, Provia 100F
Ilford HP5 Plus, Delta 100, Delta 3200, FP4 Plus
Rollei RPX 400

Custom cameras and stocks can be added per-user and sync to Supabase.

---

## Developer Notes

- All domain types live in `src/types/index.ts` — add there first
- Store actions follow the pattern: update local state → `persist()` → background Supabase write
- Frame count reductions must go through `validateFrameCountChange()` in `src/utils/index.ts`
- Only the last logged frame can be deleted (film can't be un-exposed)
- `Alert.alert` does not work on web — use inline confirm state pattern instead
- Calculator reference data in `src/constants/devData.generated.ts` is generated from a workbook; edit the generator, not the file
- Run the unit tests with `npm test`
- `react-native-maps` is stubbed on web via `metro.config.js`
- Supabase processes password-reset tokens before React mounts on web — the reset screen uses both `getSession()` and `onAuthStateChange` in parallel to handle the race condition
- Tags stored in DB as JSON string (`text` column); parse on hydration with try/catch guard
- Badges are computed client-side from store data — no DB table required
- Supabase config is read from `.env` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`); the app throws a clear error at startup if either is missing
- New schema changes go in a new numbered file under `supabase/`
