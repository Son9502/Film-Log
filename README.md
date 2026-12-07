# Film Log

**A logbook for film photographers.** Track every roll from purchase to scan, log each
exposure as you shoot it, work out development times, and import your scans onto the right
frames, on your phone or the web, synced between them.

### ▶ [See it: filmlog-theta.vercel.app](https://filmlog-theta.vercel.app)

That site is the maintainer's personal copy and isn't taking new accounts. **[Run your own Film Log](docs/documents/SELF_HOSTING.md)**: it's free, about an hour, no programming, with your own private storage on the web and your phone.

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
- **Places:** a map of every shot, on the phone and the website, and a journal for each location.
- **Gear:** cameras, film stocks and **lenses**, with a lens per roll and mid-roll swaps per frame.
- **Made to read:** IBM Plex type, and **Settings → Appearance** for text size, font and accent colour.
  On a computer, a sidebar and the roll list beside the open roll.
- **Offline-first sync:** works without a connection; rolls and frames merge field by field
  across devices, and real conflicts wait for you to choose.
- **Projects:** collections of frames from any rolls, hand-picked or filled by a saved search.
- **Sharing:** send scans to other apps with location removed, or publish a project as a
  public page with a **QR code** (only film, camera and exposure are shown, never GPS or notes).
- **Film advisor:** ask about film, exposure and development; Claude answers from a summary of
  your own log (opt-in, advice only, never sees scans or locations).
- **Private and secure:** optional two-factor sign-in enforced by the database, account
  deletion, a privacy policy, and scans kept as small private previews.
- **Stats, 28 badges and exports:** a spreadsheet of rolls and frames, scan ZIPs with EXIF.
  New here? Help & Feedback → **Try a sample roll**.

Every feature in detail: [FEATURES.md](docs/documents/FEATURES.md). How it's built: [ARCHITECTURE.md](docs/documents/ARCHITECTURE.md).

## Documents

| For | Document |
|---|---|
| Using Film Log | [Run your own](docs/documents/SELF_HOSTING.md) · [Film advisor setup](docs/documents/ADVISOR_SETUP.md) · [Every feature](docs/documents/FEATURES.md) · [Privacy policy](docs/documents/PRIVACY.md) · [Changelog](CHANGELOG.md) |
| Working on the code | [Contributing](CONTRIBUTING.md) · [Setup and internals](docs/documents/SETUP.md) · [Architecture](docs/documents/ARCHITECTURE.md) · [Roadmap](docs/documents/ROADMAP.md) · [Manual tests](docs/documents/MANUAL_TESTS.md) |
| Community | [Code of Conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md) |

## Contributing

Ideas, bug reports and recipe submissions are welcome. Read **[CONTRIBUTING.md](CONTRIBUTING.md)** first (open an issue → fork → branch → pull request), and the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems: please report them privately, see [SECURITY.md](SECURITY.md).

## Tech stack

| Layer | Tool |
|---|---|
| App | React Native + **Expo** SDK 58 (iOS, Android and web), Expo Router, TypeScript |
| State | Zustand + AsyncStorage (offline-first) |
| Backend | **Supabase**: auth, PostgreSQL with row-level security, private storage for scans |
| Sync | Revision-checked database functions, field-by-field merge, tombstones for deletes |
| Maps and places | react-native-maps (phone), Leaflet with OpenStreetMap tiles (web), expo-location, Nominatim geocoding |
| Server functions | Supabase Edge Functions (Deno): account deletion, the film advisor (Claude API), public pages |
| AI | Claude (Haiku for quick answers, Opus for thorough ones), called only from the server |
| Zip import | fflate (web and native) |
| Hosting | Vercel (web) |

## Running it

To **use** Film Log, follow **[docs/SELF_HOSTING.md](docs/documents/SELF_HOSTING.md)** (setup, then how to get updates; each version's upgrade steps are in [CHANGELOG.md](CHANGELOG.md)). To **work on the code**:

```bash
cd filmlog
npm install
cp .env.example .env      # your Supabase URL and anon (publishable) key
npm run web               # or: npm start, then i / a for iOS / Android
```

Only the **anon / publishable** key belongs in `.env`; row-level security is what protects
the data, and the `service_role` key never goes in the app. Setting up your own Supabase
project (the SQL to run, in order), deploying the web app, and the project's structure are
in **[SETUP.md](docs/documents/SETUP.md)**. Unit tests: `npm test`.
Manual checks to run by hand are in **[MANUAL_TESTS.md](docs/documents/MANUAL_TESTS.md)**.

## Roadmap

v1 (the darkroom workflow) is done and live; v2 (polish, the film advisor, projects, sharing and security) is nearly done; V3 brings scan editing and V4 the standalone phone app, voice logging and negative conversion. The plan, what's built and what's left: **[ROADMAP.md](docs/documents/ROADMAP.md)**.

## License

[MIT](LICENSE): free to use, change and share, including in your own copy of Film Log.
