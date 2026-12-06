# Changelog

What changed in each version of Film Log, and what to do after updating a copy you run yourself ([docs/SELF_HOSTING.md](docs/documents/SELF_HOSTING.md) → Getting updates). Newest first.

Each entry's **Upgrade steps** are what your copy needs beyond syncing the code: SQL scripts to run (in order, all safe to re-run), server functions to deploy, and settings to add.

---

## v2.0, December 2026

The second version: workflow polish, projects, sharing and public pages, the film advisor, and security. The plan behind it is in [ROADMAP.md](docs/documents/ROADMAP.md).

### Upgrade steps (from v1, November 2026)

1. **SQL scripts:** run in order whichever of these you haven't yet:
   `22_lenses.sql`, `23_lens_cameras.sql`, `24_account_deletion.sql`, `25_projects.sql`, `26_advisor.sql`, `27_two_factor.sql` (switch on TOTP under Authentication → Multi-Factor first), `28_public_pages.sql`.
   New projects also start from `00_base.sql` (the base schema, formerly in SETUP.md); an existing project doesn't need it.
2. **Server functions** (`npx supabase functions deploy …`, see SELF_HOSTING §4):
   - `delete-account`: new (Settings → Delete account);
   - `public-page --no-verify-jwt`: new (public project pages);
   - `film-advisor`: new and optional, needs `ANTHROPIC_API_KEY` set as a secret ([docs/ADVISOR_SETUP.md](docs/documents/ADVISOR_SETUP.md)).
3. **Settings:** optional `EXPO_PUBLIC_SIGNUPS=closed` for a personal site (and turn off sign-ups in Supabase).
4. **Old scans:** Settings → Cloud storage → **Shrink old scans** turns full-size scans uploaded under v1 into small previews (it saves storage and download allowance).

### Added

- **Projects:** collections of frames from any rolls, hand-picked or filled by a saved search.
- **Sharing:** send scans to other apps with location removed; **public project pages with QR codes**, with downloads opt-in and a Report link.
- **Film advisor:** ask about film, exposure and development; answered by Claude from a summary of your log (opt-in, advice only).
- **Frame search** across every roll, **lenses** (per roll and per frame), keepers and best-first.
- **Roll covers** in the Rolls list (Thumbnail, Cover strip or No photos), and **maps on the website**.
- New rolls can start at any **stage** (with lab details for a roll at a lab).
- **Drag and drop** scans, folders or ZIPs on the website; scan file names put scans on the right frames.
- **Try a sample roll** (device-only) from Help & Feedback.
- **Two-factor sign-in** (authenticator apps), enforced by the database.
- **Account deletion**, a **privacy policy** page, and a Location switch.
- Settings → Appearance: **Light, Dark or Auto** (follows your device), text size, font, colour, with a live preview.

### Changed

- Scans are stored in the cloud as **previews** (about 2,000 px, a few hundred KB); your full-size originals stay where you keep them.
- Scan links are reused, so scans aren't downloaded again on every screen (much less download allowance).
- A new look: IBM Plex type, a sidebar and contact sheet on wide windows.
- Phone polish: Safari's bars match the app (no white strips), the camera, film stock and frame pickers scroll, the intro can be swiped, changing font or colour keeps your place in Settings, roll card options show what each looks like, and button text is no longer stretched out.
- The project's plans are in one [ROADMAP.md](docs/documents/ROADMAP.md) (MVP.md and V2.md are gone).

### For contributors

- CI runs the SQL tests against a database built from nothing; Dependabot; a contributing guide, code of conduct and security policy.

---

## v1.0, November 2026

The first version: rolls from purchase to scan, the development calculator, chemical sets and batches, lab drop-offs, the film stash, scan import, exports, and phone and web with sync. Setup: [SETUP.md](docs/documents/SETUP.md).
