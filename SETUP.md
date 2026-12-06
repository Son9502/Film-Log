# Film Log: setup and internals

Everything needed to run your own copy, plus how the project is organised. The [README](README.md) is the overview.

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

1. **Database tables**, **RLS**, and **Storage bucket** sections below (base schema)
2. [`supabase/01_walks.sql`](supabase/01_walks.sql): walk tables, RLS, Realtime, counter RPCs
3. [`supabase/02_realtime_creator_notifications.sql`](supabase/02_realtime_creator_notifications.sql)
4. [`supabase/03_walk_edit_policies.sql`](supabase/03_walk_edit_policies.sql)
5. [`supabase/04_roll_visibility.sql`](supabase/04_roll_visibility.sql)
6. [`supabase/05_profiles_avatars.sql`](supabase/05_profiles_avatars.sql): profiles table + public `avatars` bucket
7. [`supabase/06_security_hardening.sql`](supabase/06_security_hardening.sql): private profiles, walk policy cleanup, counter triggers (required)
8. [`supabase/07_film_purchases.sql`](supabase/07_film_purchases.sql): film inventory
9. [`supabase/08_lab_dropoffs.sql`](supabase/08_lab_dropoffs.sql): lab drop-offs and roll status details
10. [`supabase/09_scan_backup.sql`](supabase/09_scan_backup.sql): scan backup confirmation
11. [`supabase/10_chemical_sets_batches.sql`](supabase/10_chemical_sets_batches.sql): chemical sets and development batches
12. [`supabase/11_roll_realtime.sql`](supabase/11_roll_realtime.sql): Realtime notifications for new rolls
13. [`supabase/12_shot_metadata_columns.sql`](supabase/12_shot_metadata_columns.sql): ensure optional frame metadata columns exist
14. [`supabase/13_roll_revision_tracking.sql`](supabase/13_roll_revision_tracking.sql), [`14_guarded_roll_writes.sql`](supabase/14_guarded_roll_writes.sql) and [`15_guarded_deletions.sql`](supabase/15_guarded_deletions.sql): conflict-safe roll/frame sync (run all three, in order)
15. [`supabase/16_location_journals.sql`](supabase/16_location_journals.sql): location journals table
16. [`supabase/17_batch_details.sql`](supabase/17_batch_details.sql): fixer, wetting agent and solution volume on batches; minimum concentrate on chemical sets
17. [`supabase/18_frame_realtime.sql`](supabase/18_frame_realtime.sql): live frame updates across devices
18. [`supabase/19_film_stock_process.sql`](supabase/19_film_stock_process.sql): development process (B&W, C-41, E-6, ECN-2) on custom film stocks
19. [`supabase/20_roll_expiry.sql`](supabase/20_roll_expiry.sql): film expiry date and extra exposure for age on rolls (rolls with these details stay on the device until it runs)
20. [`supabase/21_privacy_and_scans.sql`](supabase/21_privacy_and_scans.sql): turns off public reads of rolls, frames and journals until v2 (they exposed frame locations), keeps the `scans` bucket private with server-side limits (50 MB, images only), and adds the scan UPDATE policy that re-uploads need (required)
21. [`supabase/22_lenses.sql`](supabase/22_lenses.sql): a lens list in Gear and a lens on rolls and frames (until it runs, lenses stay on the device, and rolls or frames with a lens wait there too); `supabase/tests/lenses.sql` checks lenses are private to their owner
22. [`supabase/23_lens_cameras.sql`](supabase/23_lens_cameras.sql): the cameras a lens is used with, and a camera's usual or built-in lens (until it runs, these details stay on the device)
23. [`supabase/24_account_deletion.sql`](supabase/24_account_deletion.sql): makes rolls, frames, cameras and film stocks follow a deleted user (`ON DELETE CASCADE`), so deleting a user in the dashboard works
24. [`supabase/25_projects.sql`](supabase/25_projects.sql): projects, private collections of frames (until it runs, projects stay on the device and upload at the next sync); `supabase/tests/projects.sql` checks they're private to their owner.
25. [`supabase/26_advisor.sql`](supabase/26_advisor.sql): the film advisor's daily question count (only the server can add to it); `supabase/tests/advisor.sql` checks the limit and that users can't reset their own count.
26. [`supabase/27_two_factor.sql`](supabase/27_two_factor.sql): optional two-factor sign-in. First switch on Authentication → Sign In / Providers → Multi-Factor Authentication → **TOTP** in the dashboard. Then for users who turn it on (Settings → Two-factor sign-in), a password-only session can't read or change their data, scans or account; `supabase/tests/two_factor.sql` checks it. If someone loses their authenticator, remove their factor in Authentication → Users → the user → MFA factors.
27. [`supabase/28_public_pages.sql`](supabase/28_public_pages.sql): public project pages and visitor reports (owner-only; visitors read pages only through the `public-page` function). Then deploy that function so it works without signing in: `npx supabase functions deploy public-page --no-verify-jwt`. Reports land in the `page_reports` table; check it now and then. `supabase/tests/public_pages.sql`.

### Account deletion (Edge Function)

Settings → Delete my account calls the `delete-account` Edge Function, which deletes the user's scans, rows and account with the service role key (which never goes in the app). Deploy it once with the Supabase CLI (no install needed with `npx`):

```bash
npx supabase login                                   # opens the browser
npx supabase link --project-ref <your-project-ref>   # Settings → General → Reference ID
npx supabase functions deploy delete-account
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to the function automatically. Until it's deployed, the button explains that account deletion isn't set up and deletes nothing.

### Film advisor (Edge Function)

A step-by-step version for first-timers, with costs and troubleshooting, is in [docs/ADVISOR_SETUP.md](docs/ADVISOR_SETUP.md).

The advisor calls Claude through the `film-advisor` Edge Function, which holds your Anthropic API key (never put it in `.env` or the app). Get a key at [console.anthropic.com](https://console.anthropic.com) → API Keys, and set a monthly spend limit there too. Then, after running `supabase/26_advisor.sql`:

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # the key, stored on Supabase only
npx supabase secrets set ADVISOR_DAILY_LIMIT=20            # optional: questions per user per day (default 20)
npx supabase functions deploy film-advisor
```

Users choose **Quick** (Claude Haiku 5.5) or **Thorough** (Claude Opus 5.5); the function maps those two names to models and refuses anything else, so the app can't pick another model. Rough cost per question: under a cent on Quick, about 2¢ on Thorough. A failed answer doesn't count towards the limit. Until it's deployed, the advisor says it isn't set up.

On a fresh project, skip the *Phase 8* walk block in **Migrations** and the walk policies in **RLS**: `01_walks.sql` replaces them with stricter policies. See [ARCHITECTURE.md §8](ARCHITECTURE.md#8-security-model--known-limitations).

### Roll sync

Rolls and frames sync through revision-checked database functions instead of direct table writes:

- Every roll and frame row has a `sync_revision` that the database bumps on each write (13).
- Clients can't write `rolls`/`shots` directly. They call `guarded_roll_write` / `guarded_shot_write`, which only save if the caller's expected revision still matches (14). An out-of-date app gets a permission error instead of overwriting newer data, so reload every device after running 14.
- Deletes are revision-checked too, and leave hidden tombstones so other devices learn about them (15).

The app keeps, per roll and frame, the cloud version it last synced. It pushes only what changed locally and merges cloud changes field by field (see `src/utils/rollMerge.ts`). The first sync after upgrading compares each device's copy with the cloud: values missing on one side are filled from the other, and real differences appear in Settings → Sync for you to choose. Back up the database (or export a local snapshot on each device) before running 13–15.

SQL tests for 13–15 are in [`supabase/tests/`](supabase/tests/). They need a disposable project with two users and roll back their changes.

### Database tables

```sql
create table rolls (
  id text primary key,
  user_id uuid references auth.users not null,
  name text,
  film_stock_id text not null,
  camera_id text not null,
  iso text not null,
  frame_count integer not null,
  status text not null,
  loaded_at text not null,
  lab_at text,
  developed_at text,
  notes text,
  location_label text,
  developer text,
  dilution text,
  dev_time text,
  dev_temp text,
  push_pull text,
  fixer text,
  photo_flo boolean,
  created_at text not null,
  updated_at text not null
);

create table shots (
  id text primary key,
  roll_id text references rolls not null,
  user_id uuid references auth.users not null,
  frame integer not null,
  shutter text,
  aperture text,
  lighting text,
  subject text,
  notes text,
  location_label text,
  latitude double precision,
  longitude double precision,
  scan_uri text,
  timestamp text,
  flash boolean,
  filter text,
  weather text,
  rating integer,
  tags text
);

create table cameras (
  id text primary key,
  user_id uuid references auth.users not null,
  name text not null
);

create table film_stocks (
  id text primary key,
  user_id uuid references auth.users not null,
  name text not null,
  iso integer not null
);

create table location_journals (
  id text primary key,
  user_id uuid references auth.users not null,
  location_label text not null,
  body text,
  latitude double precision,
  longitude double precision,
  created_at text not null,
  updated_at text not null
);
```

### Migrations (if tables already exist)

```sql
-- Phase 5: frame metadata + dev details
alter table shots add column if not exists timestamp text;
alter table shots add column if not exists flash boolean;
alter table shots add column if not exists filter text;
alter table shots add column if not exists weather text;
alter table rolls add column if not exists developer text;
alter table rolls add column if not exists dilution text;
alter table rolls add column if not exists dev_time text;
alter table rolls add column if not exists dev_temp text;

-- Phase 5 additions: push/pull, fixer, Photo-Flo
alter table rolls add column if not exists push_pull text;
alter table rolls add column if not exists fixer text;
alter table rolls add column if not exists photo_flo boolean;

-- Phase 6: location journals
create table if not exists location_journals (
  id text primary key,
  user_id uuid references auth.users not null,
  location_label text not null,
  body text,
  latitude double precision,
  longitude double precision,
  created_at text not null,
  updated_at text not null
);

-- Phase 7: star ratings + tags
alter table shots add column if not exists rating integer;
alter table shots add column if not exists tags text;

-- Phase 8: photo / art walks
create table if not exists walks (
  id text primary key,
  title text not null,
  description text,
  city text,
  tags text,
  estimated_minutes integer,
  distance_km double precision,
  difficulty text,
  is_public boolean not null default false,
  is_featured boolean not null default false,
  created_by_user_id uuid references auth.users,
  completion_count integer not null default 0,
  avg_rating double precision,
  created_at text not null,
  updated_at text not null
);

create table if not exists walk_stops (
  id text primary key,
  walk_id text references walks not null,
  user_id uuid references auth.users not null,
  order_index integer not null,
  title text not null,
  description text,
  location_label text,
  latitude double precision,
  longitude double precision
);

create table if not exists walk_completions (
  id text primary key,
  walk_id text references walks not null,
  user_id uuid references auth.users not null,
  completed_at text not null
);

create table if not exists walk_reviews (
  id text primary key,
  walk_id text references walks not null,
  user_id uuid references auth.users not null,
  rating integer not null,
  body text,
  created_at text not null
);

-- Helper RPCs used by the app to keep denormalized counts in sync
create or replace function increment_walk_completion(walk_id text)
returns void language sql as $$
  update walks set completion_count = completion_count + 1 where id = walk_id;
$$;

create or replace function decrement_walk_completion(walk_id text)
returns void language sql as $$
  update walks set completion_count = greatest(0, completion_count - 1) where id = walk_id;
$$;

create or replace function refresh_walk_avg_rating(walk_id text)
returns void language sql as $$
  update walks set avg_rating = (
    select avg(rating)::double precision from walk_reviews where walk_reviews.walk_id = walks.id
  ) where id = walk_id;
$$;
```

### Row Level Security (RLS)

```sql
alter table rolls             enable row level security;
alter table shots             enable row level security;
alter table cameras           enable row level security;
alter table film_stocks       enable row level security;
alter table location_journals enable row level security;
alter table walks             enable row level security;
alter table walk_stops        enable row level security;
alter table walk_completions  enable row level security;
alter table walk_reviews      enable row level security;

create policy "own rows" on rolls             for all using (auth.uid() = user_id);
create policy "own rows" on shots             for all using (auth.uid() = user_id);
create policy "own rows" on cameras          for all using (auth.uid() = user_id);
create policy "own rows" on film_stocks      for all using (auth.uid() = user_id);
create policy "own rows" on location_journals for all using (auth.uid() = user_id);

-- Walks: owners can do anything; anyone can read public walks
create policy "own walks"    on walks for all    using (auth.uid() = created_by_user_id);
create policy "read public"  on walks for select using (is_public = true);
create policy "own stops"    on walk_stops for all    using (auth.uid() = user_id);
create policy "read pub stops" on walk_stops for select using (
  exists (select 1 from walks where walks.id = walk_stops.walk_id and walks.is_public = true)
);
create policy "own completions" on walk_completions for all using (auth.uid() = user_id);
create policy "own reviews"     on walk_reviews for all    using (auth.uid() = user_id);
create policy "read reviews"    on walk_reviews for select using (true);
```

### Storage bucket

Create the bucket here, then run `supabase/21_privacy_and_scans.sql`, which sets its limits and replaces the policies below with the full set (including UPDATE, which re-uploading a scan needs).

1. Supabase Dashboard → Storage → New bucket
2. Name: `scans`, set to **Private**
3. Add RLS policies:

```sql
create policy "upload own scans" on storage.objects
  for insert with check (
    bucket_id = 'scans' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "read own scans" on storage.objects
  for select using (
    bucket_id = 'scans' and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "delete own scans" on storage.objects
  for delete using (
    bucket_id = 'scans' and auth.uid()::text = (storage.foldername(name))[1]
  );
```

Scans are stored at `{userId}/{rollId}/{shotId}.{ext}` and served via signed URLs (1-hour expiry).

The app rejects scans over 50 MB, which is Supabase's per-file limit on the free plan. On a paid plan, raise the bucket's limit (Storage → scans → Edit) and `MAX_SCAN_MB` in `src/utils/scanUploadSafety.ts` to match.

---

## Deployment (web)

1. Build the static site: `npx expo export --platform web`. The output goes to `dist/`.
2. Host `dist/` on Vercel, Netlify or Cloudflare Pages. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the host's environment settings, because they're built into the bundle.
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
