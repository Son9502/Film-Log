# Film Log roadmap

Where Film Log has been, where it is, and what comes next. Live at [filmlog-theta.vercel.app](https://filmlog-theta.vercel.app). Every feature in detail: [FEATURES.md](FEATURES.md). How it's built: [ARCHITECTURE.md](ARCHITECTURE.md).

_This file replaces `MVP.md` (the v1 plan), `V2.md` (the v2 plan) and the phase table that was in the README. Last updated 2026-12-05._

| Version | Focus | Status |
|---|---|---|
| **v1** | The darkroom workflow: rolls from purchase to scan, development calculator, chemistry, batches, lab drop-offs, inventory, phone and web | ✅ Done, live since November 2026 |
| **v2** | Workflow polish, the AI film advisor, projects, sharing and public pages, security | ✅ Nearly done: see [what's left](#whats-left-in-v2) |
| **V3** | Editing scans (crop, rotate, straighten) | Planned |
| **V4** | The standalone phone app, voice logging, negative conversion | Planned |

**Direction:** Film Log's edge is the darkroom side (development, chemistry, batches, scans), which sharing apps like Lomography don't cover. Each version deepens that first, and only then opens the app up to sharing.

**Contents:** [How work is done](#1-how-work-is-done) · [v1](#2-v1-the-darkroom-workflow) · [v2](#3-v2) · [Later versions](#4-later-versions) · [Not planned](#5-not-planned) · [Early build phases](#6-early-build-phases)

---

## 1. How work is done

- **One feature per branch and PR**, into `main`. Logic goes in `src/utils/` with Jest tests; screens stay thin. CI runs `tsc`, the tests and a dependency audit on every PR.
- **Database changes go in a new numbered `supabase/` script**, safe to re-run, with a test in `supabase/tests/` when it touches access rules.
- **Private by default.** Every table gets owner-only row-level security. Anything shareable is published one item at a time, with locations and notes removed.
- **The server enforces the rules.** Checks in the app are for convenience; access, sizes and types are enforced by RLS, bucket settings, database functions and Edge Functions.
- **No secrets in the app.** Only the anon key ships. Anything needing a private key (the film advisor, account deletion, public pages) runs in a Supabase Edge Function.
- **Unfinished social features stay behind `SOCIAL_ENABLED`.**
- **Keep the roll page split:** new roll features go in their own component under `src/components/roll/`.
- **Update the docs in the same PR** (README, FEATURES, ARCHITECTURE, SETUP, this file, MANUAL_TESTS).

---

## 2. v1: the darkroom workflow

**One line:** Film Log follows a roll of film through its whole life: buying it, loading it, shooting it, developing it (at home or at a lab), scanning it, and archiving the scans in the cloud, on the web and on a phone, synced through Supabase.

v1 changed direction from the first plan: social features (walks, public profiles, badges) were already built but stayed hidden, and the new work went into the development workflow and running on a phone.

### 2.1 What v1 delivered

| Area | Status |
|---|---|
| Rolls and frames: film stock, camera, ISO shot at, dates, notes, development fields | ✅ |
| Bulk scan import (Photos, Files, images, ZIPs) with upload checks, timeouts and retries | ✅ |
| Gallery by roll, GPS shot locations, scans in cloud storage | ✅ |
| Status flow with lab drop-offs (§2.2) | ✅ `supabase/08` |
| Scan backup check (cloud availability; export and open scans before deleting originals) | ✅ |
| Reference data, development calculator, step-by-step instructions (B&W, C-41, E-6, ECN-2) | ✅ |
| Chemical sets (shelf life, capacity) and batches | ✅ `supabase/10`, `17` |
| Film inventory, expired-film flag and compensation | ✅ `supabase/07`, `20` |
| Stats card, search and filters, units (°C/°F, km/mi) | ✅ |
| Export: one spreadsheet, and a ZIP of scans with EXIF | ✅ |
| Phone (Expo Go) and web, with conflict-safe sync | ✅ `supabase/13`–`15`, `18` |
| Database security fixes, Jest and SQL tests | ✅ `supabase/06`, `supabase/tests/` |
| Public deployment (Vercel) and public repo | ✅ |

**v1 was done when** it had been used end to end on real rolls (buy, load, shoot, develop or drop off, scan, import, delete local copies safely), ran on the web and a phone with sync, passed its tests, had the security fixes applied, and was deployed. All true.

### 2.2 Roll status flow

**Shooting → To Develop → In Development → In Lab → In Scanning → Archived**

Not every roll visits every status. It depends on who develops and who scans:

| Develop | Scan | Path |
|---|---|---|
| Me | Me | Shooting → To Develop → In Development → In Scanning → Archived |
| Lab | Me | Shooting → To Develop → In Lab → In Scanning → Archived |
| Me | Lab | Shooting → To Develop → In Development → In Lab → Archived |
| Lab | Lab | Shooting → To Develop → In Lab → Archived |

The rules live in `NEXT_STATUSES` (`src/constants`) and `nextStatusOptions` (`src/utils/rollStatus.ts`); `rollStatus.test.ts` checks every path above and rejects invalid moves. Since v2, a new roll can also start at any stage (#33).

- **Finish a roll:** Shooting → To Develop. "Develop myself" → In Development, where it waits for a batch.
- **Drop off at a lab:** from To Develop or In Development; tick Develop and/or Scan per roll. Records the lab, date and cost.
- **Finish a batch:** every roll in it moves to In Scanning.
- **Pick up from the lab:** rolls the lab only developed → In Scanning; rolls it scanned → Archived once their scans are imported.
- **Finish scanning:** "Mark as archived" → Archived.

Unshot film isn't a roll: it lives in the inventory, and loading it creates a roll in Shooting.

<details>
<summary>v1 data model as first designed (the current schema is in ARCHITECTURE.md)</summary>

```sql
-- Reference data: shared and read-only, except custom stocks
film_stocks (id, user_id, name, brand, format, process, box_iso, has_remjet boolean, notes)
developers (id, name, process, kind, dilutions text[], default_temp_c,
            capacity_rolls_per_liter, shelf_life_days, exhaustion_rule)
dev_recipes (id, film_stock_id, developer_id, dilution, format, exposure_iso,
             temp_c, time_seconds, agitation, source)
temp_compensation (id, process, temp_c, time_factor)
process_steps (id, process, step_order, name, temp_c, default_time_seconds,
               instructions, only_if_remjet boolean)

-- Your data (row-level security per user)
film_purchases (id, user_id, film_stock_id, quantity, quantity_loaded, price, purchased_at, expires_at)
chemical_sets  (id, user_id, developer_id, dilution, volume_ml, mixed_at, rolls_used, notes)
batches        (id, user_id, chemical_set_id, process, actual_temp_c, actual_time_seconds,
                developed_at, status, notes)
lab_dropoffs   (id, user_id, lab_name, dropped_off_at, picked_up_at, cost, notes)
rolls          (..., film_stock_id, purchase_id, shot_at_iso, status, lab_develops boolean,
                lab_scans boolean, lab_dropoff_id, batch_id, ...)
```

Reference data was entered by hand from manufacturers' datasheets (not scraped from third-party charts, whose data is copyrighted).
</details>

---

## 3. v2

Started 2026-11-15, after v1 went live. Workflow first, then the AI helpers, then sharing, with a security track alongside.

### 3.1 Before v2 started

Public rolls off and the `scans` bucket private with server-side limits (`supabase/21`, `supabase/tests/privacy.sql`) · Help & Feedback, inline "?" hints, first-run intro · two-factor sign-in on the Supabase, GitHub and Vercel admin accounts · the real app icon · README screenshots · v1 used on real rolls. All ✅.

### 3.2 From using v1

| Change | PR |
|---|---|
| Calculator warns in red about unsafe temperatures, very short times and guessed push/pull times; real app icon | #7 |
| Select and delete several frames at once | #8 |
| Redesign: IBM Plex type and line icons (#9); soft cards and consistent buttons (#10); a sidebar, roll list beside the open roll and a contact sheet on wide windows (#11) | #9–#11 |
| One photo viewer, stacked frame editor on phones, sidebar sign-out, tab-overlap fix | #12 |
| Settings → Appearance (text size, font, accent colour); no text below 11 px | #13 |
| Pick the stage when adding a roll | #33 |
| Drag and drop scans, folders or ZIPs on the website | #34 |
| Desktop: tab titles on the left | #32 |
| Feedback round: share from the film strip viewer, lab details for a new roll at a lab, projects Select and cover hints, Appearance preview, Location switch, Help answers | #43 |
| Real maps on the website (Shot Map and Journal) | #45 |
| Roll covers in the Rolls list (Thumbnail / Cover strip / No photos) | #46 |
| Try a sample roll (device-only demo) | #48 |

**Leftover:** the roll page's main button should follow the roll's status (log a frame while shooting, import scans while scanning, film strip when archived).

### 3.3 Phase A: workflow

| Feature | Status |
|---|---|
| **CI** | ✅ #15: `tsc`, tests and a dependency audit on every PR |
| **Lens** | ✅ A lens list in Gear, a default lens per roll and per-frame swaps (`supabase/22`, `23`) |
| **Frame search** | ✅ Rolls tab → Frames: one search across every frame |
| **Give rating a job** | ✅ Keepers (4★+) and best-first |
| **Frame order from file names** | ✅ Scanner and lab naming (`R1-07`, `000123450007`) |
| **Split the roll screen** | ✅ `RollDetail.tsx` down from 2,800 to about 900 lines |
| **Privacy policy** | ✅ `PRIVACY.md` and `/privacy`, readable signed out |
| **Account deletion** | ✅ Settings → Delete account, through the `delete-account` Edge Function (`supabase/24`) |
| **Storage decision** | ✅ The cloud keeps a JPEG preview of each scan; originals stay with you; Settings → Shrink old scans; signed links reused so scans aren't re-downloaded (#30) |
| **Share sheet** | ✅ Share copies with metadata stripped, film details optional, GPS only when switched on, notes never |
| **Resumable uploads with progress** | ✅ Built, parked: branch `feat/resumable-uploads` (files over 6 MB on the website upload in resumable 6 MB chunks with progress). Low priority now that scans upload as small previews; open its PR whenever wanted |

### 3.4 Phase B: AI helpers

| Feature | Status |
|---|---|
| **Film advisor** | ✅ Rolls tab → Advisor. Quick (Claude Haiku) or Thorough (Claude Opus), chosen by name and mapped to models on the server; advice only, no tools; a daily limit per user; a summary built on the device that leaves out GPS, places, roll names, subjects and prices (`supabase/26`, `film-advisor` function; setup: [docs/ADVISOR_SETUP.md](docs/ADVISOR_SETUP.md)) |
| **Voice logging** | Moved to V4 (needs the standalone app) |

### 3.5 Projects

✅ Rolls tab → Projects (`supabase/25`): private collections of frames from any rolls, hand-picked (with a picker built on frame search) or **smart** (filled by a saved search). Select to delete several.

### 3.6 Phase C: sharing

- ✅ **Public project pages with QR codes** (#49; `supabase/28`, `public-page` function): a snapshot of only the public fields at a random link, one-hour image links signed only for the owner's own scans, "no longer shared" for links that are off, New link to retire printed codes, downloads opt-in, Report this page.
- Later, if wanted: public roll pages (same mechanism), an Instagram-ready export, and walks/articles behind `SOCIAL_ENABLED`. Before any public listing or profiles: blocking, moderation tools and storage costs for public images.

### 3.7 Security track

Proportionate zero trust: never trust the app or the network; check every request where the data lives.

- ✅ RLS on every table; sync through field-whitelisted database functions; anon key only; one-hour signed scan links.
- ✅ `supabase/21`: private bucket, server-side size and type limits.
- ✅ Two-factor sign-in on the admin accounts.
- ✅ Optional two-factor sign-in for app users, enforced by the database (`supabase/27`, `mfa_ok()`).
- ✅ Dependabot, a CI audit that fails on critical vulnerabilities, `npm audit fix`.
- ✅ The SQL tests run in CI on a database built from nothing (`supabase/00_base.sql`, `scripts/sql-tests.sh`, job "Database tests"; #51).
- ❌ Switches only the owner can flip: GitHub secret scanning and push protection (Settings → Code security); Supabase leaked-password protection (Pro plan).
- ❌ Glance at Supabase's auth and storage logs each month.

### What's left in v2

- The two security switches above.
- README screenshots of the v2 features.
- The roll page's main button following the roll's status.
- Optional: open the resumable uploads PR; public roll pages.

---

## 4. Later versions

- **V3, editing:** crop, rotate and straighten scans first (cheap, and what scans need most). Brightness and colour only if there's demand: dedicated editors already do them well. Edits are stored separately; the original scan is never changed.
- **V4, the phone app and negative conversion:**
  - **Standalone phone app** (moved from v2): everything is prepared (`eas.json`, App Store settings, [TESTFLIGHT.md](TESTFLIGHT.md)); it needs the $99/year Apple Developer account. Also brings sending several photos individually from the share sheet and saving QR images on the phone.
  - **Voice logging** (moved from v2): speak a frame's settings ("f8, 125th, overcast"); speech is recognised on the device, only the text is kept and parsed into fields locally, audio is never stored or uploaded.
  - **Negative conversion:** turn a phone or camera photo of a negative into a positive. Black-and-white inversion first; colour negatives (removing the orange mask, balancing per film stock) are a research project.

## 5. Not planned

- AI analysis of scan images.
- A separate scan-processing service (Go or AWS).
- Buying recommendations beyond simple stats.
- An in-app development timer with background alerts (revisit with the standalone app).
- A choice of storage backends for scans.

---

## 6. Early build phases

How the first version came together, before the v1 plan.

| Phase | Status | What it covered |
|---|---|---|
| 1. Core UI | ✅ | Rolls, frames, gear, statuses, navigation |
| 2. Auth and sync | ✅ | Supabase auth, cloud sync, offline-first, password reset |
| 3. Scans | ✅ | Per-frame scans, ZIP import, film strip |
| 4. GPS and location | ✅ | Auto-GPS on frames, Shot Map, place labels, geocoding |
| 5. Frame metadata | ✅ | Timestamp, flash, filter, weather; development details; quick log ⚡ |
| 6. Location journals | ✅ | Journal tab grouping shot places, notes and a timeline per place |
| 7. Gamification | ✅ | Ratings and tags, stats, 28 badges |
| 8. Photo walks | ✅ Built, hidden | Personal and community walks, stops, completions, reviews (behind `SOCIAL_ENABLED`) |
| 9. Public profiles | Partly built, hidden | Handle, bio, avatar, public/private; superseded by public project pages (§3.6) |
| 10. AI helpers | ✅ / V4 | Film advisor done; voice logging in V4; frame order from file names done |
| 11. Sharing and export | ✅ | Spreadsheet and scan ZIP exports, share sheet, public pages |
