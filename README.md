# Film Log

**A logbook for film photographers.** Track every roll from purchase to scan, log each
exposure as you shoot it, work out development times, and import your scans onto the right
frames, on your phone or the web, synced between them.

### ▶ [See it: filmlog-theta.vercel.app](https://filmlog-theta.vercel.app)

That site is the maintainer's personal copy and isn't taking new accounts. **[Run your own Film Log](docs/SELF_HOSTING.md)**: it's free, about an hour, no programming, with your own private storage on the web and your phone.

<p>
  <img src="docs/screenshots/rolls.png" width="250" alt="Rolls tab: rolls in different statuses with frame counts">
  <img src="docs/screenshots/calculator.png" width="250" alt="Development calculator warning that 27°C is too warm for HP5 Plus">
  <img src="docs/screenshots/film-stash.png" width="250" alt="Film stash with prices and an expired roll">
</p>
<p>
  <img src="docs/screenshots/batch.png" width="250" alt="Developing two rolls of Tri-X in one batch">
  <img src="docs/screenshots/appearance.png" width="250" alt="Settings: text size, font and accent colour">
</p>

On a wide browser window, the tabs become a sidebar and the Rolls tab shows the open roll beside the list, with its frames as a contact sheet:

<img src="docs/screenshots/desktop.png" width="760" alt="Desktop layout: sidebar, roll list and the open roll with a frame contact sheet">

## Highlights

- **Rolls and frames:** a roll's life from Shooting to Archived; per-frame shutter, aperture,
  lighting, GPS location, flash, filter, weather, rating and tags. **Quick log** (⚡) saves a
  frame with just its location, to fill in later.
- **Scans on the right frames:** import from Photos, Files, iCloud or Google Drive, or ZIPs,
  in bulk; files are checked by content and size, uploads retry, and a **film strip** view
  shows the roll as a negative.
- **The darkroom:** a development calculator (38 B&W recipes, C-41, E-6, ECN-2, push/pull,
  temperature), chemical sets with shelf life and capacity, batch development, lab drop-offs.
- **Film inventory:** what you have, what's expired, and how much extra exposure old film
  needs.
- **Frame search:** one search across every frame on every roll (`f/2.8`, `golden hour`, `#street`,
  a lens or a place), with **Keepers** (4★+) and best-first.
- **Places:** a map of every shot (in the phone app) and a journal for each location.
- **Gear:** cameras, film stocks and **lenses**, with a lens per roll and mid-roll swaps per frame.
- **Made to read:** IBM Plex type, and **Settings → Appearance** for text size, font and accent colour.
  On a computer, a sidebar and the roll list beside the open roll.
- **Offline-first sync:** works without a connection; rolls and frames merge field by field
  across devices, and real conflicts wait for you to choose.
- **Stats, 28 badges and exports:** a spreadsheet of rolls and frames, scan ZIPs with EXIF.

Every feature in detail: [FEATURES.md](FEATURES.md). How it's built: [ARCHITECTURE.md](ARCHITECTURE.md).

## Tech stack

| Layer | Tool |
|---|---|
| App | React Native + **Expo** SDK 58 (iOS, Android and web), Expo Router, TypeScript |
| State | Zustand + AsyncStorage (offline-first) |
| Backend | **Supabase**: auth, PostgreSQL with row-level security, private storage for scans |
| Sync | Revision-checked database functions, field-by-field merge, tombstones for deletes |
| Maps and places | react-native-maps, expo-location, Nominatim geocoding on the web |
| Zip import | fflate (web and native) |
| Hosting | Vercel (web) |

## Running it

To **use** Film Log, follow **[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)** (setup, then how to get updates; each version's upgrade steps are in [CHANGELOG.md](CHANGELOG.md)). To **work on the code**:

```bash
cd filmlog
npm install
cp .env.example .env      # your Supabase URL and anon (publishable) key
npm run web               # or: npm start, then i / a for iOS / Android
```

Only the **anon / publishable** key belongs in `.env`; row-level security is what protects
the data, and the `service_role` key never goes in the app. Setting up your own Supabase
project (the SQL to run, in order), deploying the web app, and the project's structure are
in **[SETUP.md](SETUP.md)**. Unit tests: `npm test`.

## Roadmap

> **v1 target:** see [MVP.md](MVP.md) for the v1 scope (development workflow, inventory, lab drop-offs, mobile), what is built so far, and the build order.
>
> **v2:** see [V2.md](V2.md) for the plan: workflow first, then the AI helpers, then sharing, with a security track alongside.

| Phase | Status | Description |
|---|---|---|
| 1 — Core UI | ✅ Done | Rolls, frames, gear, five-status workflow, navigation |
| 2 — Auth & Sync | ✅ Done | Supabase auth, cloud sync, offline-first, forgot/reset password |
| 3 — Scans | ✅ Done | Per-frame scan attachment, ZIP bulk import, film strip view |
| 4 — GPS & Location | ✅ Done | Auto-GPS on frame log, per-roll Shot Map, manual location labels on rolls and frames, text-to-coords geocoding |
| 5 — Frame Metadata | ✅ Done | Per-frame timestamp, flash, filter (UV/polarizer/ND/colour), weather condition; development details (developer, dilution, time, temperature, push/pull, fixer, Photo-Flo); quick-log ⚡ FAB |
| 6 — Location Journals | ✅ Done | Location tab grouping all shot places; per-location notes editor; chronological frame timeline per location; full Supabase sync |
| 7 — Gamification | ✅ Done | Star ratings (1–5) and free-form tags per frame; stats dashboard with 15 metrics; badge system with 28 achievements across volume, craft, darkroom, scanning, and rating categories |
| 8 — Photo / Art Walks | ✅ Built, hidden in v1 | Curated walking routes for photographers: personal walks (private, saved to profile), community walks (public, discoverable by city), and recommended/featured walks; stop-by-stop waypoints with location description and shooting tips; completion tracking; star ratings and short reviews; Shot Map overlay showing the walk route; auto-link stops to Location Journals; 4 new walk-specific badges (First Walk, Walker ×5, Trail Blazer, Walk Critic) |
| 9 — Public Profiles | 🚧 In progress | Opt-in public photographer profile. **Done:** handle, display name, bio, avatar upload, public/private toggle, public rolls, public walks (`supabase/04`, `05`). **Remaining:** badges and stats on the profile, completed walks, curated favourite shots, full technical cards per frame |
| 10 — AI helpers | 🔜 Planned (v2) | **Film advisor:** advice only, using the user's roll history (which film for a situation, what to improve, shot ideas); it never edits data. **Voice logging:** speak a frame's settings; speech is recognised on the device and recordings are never stored or uploaded. **Frame order from file names:** match scans to frames using the scanner's naming convention |
| 11 — Sharing & Export | 🚧 In progress | **Done:** spreadsheet export of rolls and frames; ZIP export of scans with JPEG EXIF metadata. **Remaining:** share journals, rolls and shots via share sheet |
| Auth Polish | 🔜 Planned | Google/Yahoo OAuth, custom Supabase email templates |
