# Film Log: every feature

The full list (the [README](README.md) has the highlights).

## Features

- **Help** — Settings → Help & Feedback has the intro, answers to common questions and a feedback link; "?" buttons explain statuses, push/pull, developer temperature and expired film where they appear
- **First-run intro** — new accounts see seven short cards on how the app works (gear, loading a roll, logging frames, developing, importing scans, exporting); Settings → Help & Feedback opens them again
- **Roll tracking** — log every roll from purchase through development across the statuses Shooting → To Develop → In Development / In Lab → In Scanning → Archived
- **Roll names** — optional names are labels, not identifiers. The app warns about an existing name (ignoring case and surrounding spaces) when creating or editing a roll, but allows separate rolls to share it. The warning reflects rolls currently on the device; it is not a cloud-wide uniqueness guarantee.
- **Frame logging** — record shutter speed, aperture, lighting condition, subject, notes, location, timestamp, flash used, filter (UV/polarizer/ND/colour), weather condition, star rating, and free-form tags per frame
- **Quick log** — tap ⚡ to instantly log a frame with GPS only; fill in the rest after developing
- **Deleting frames** — tap Select on a roll's frames to delete several at once; the remaining frames keep their numbers, so they still match the negatives
- **Development records** — track developer, dilution, dev time, dev temperature, push/pull stops, fixer, and Photo-Flo per roll
- **Scan attachment** — attach a scan to a frame, or bulk-import scans. On a phone, choose **Import from Photos** (tap order is kept) or **Import from Files** (one image, several, or ZIPs; Files also reaches iCloud Drive and Google Drive). Scans keep full quality and go to the Supabase `scans` bucket.
- **Upload checks** — each file is checked before upload: it must really be a JPEG, PNG, TIFF or HEIC (judged by its contents, not its name), at most 50 MB per scan and 500 MB per ZIP. Uploads time out if they stall, retry once on a network error, and failed files can be retried from the import screen. The screen stays on while scans upload, so the phone locking doesn't stop them.
- **Backfill scans** — when an import has more photos than logged frames, the missing frames are created for you.
- **Scan import progress** — bulk uploads show the current file, elapsed wait, number of scans processed, and any failures; the bar advances per file, not by transferred bytes. Elapsed time does not confirm the connection is active. Keep the import screen open and verify the frame attachments on another device before deleting originals.
- **Scan import filenames** — selected files with matching names are assigned independently. On native, ZIP images in different folders can have the same basename without overwriting each other.
- **Film strip view** — visualise a roll as a film negative strip with sprocket holes; portrait scans rotate 90° clockwise to fit the landscape strip, while landscape and square scans stay upright. Images fit without cropping. The rotation is only a strip preview; saved scans and the opened image are unchanged. Tap any frame to open it.
- **Photo viewer** — from the film strip or a frame's thumbnail: swipe (or use the arrow keys) between scans, and tap or click outside the photo to close
- **Scan preview orientation** — the frame editor sizes the preview using the loaded image's dimensions; portrait, square and landscape scans fit without cropping. Rotation controls are temporary preview adjustments and do not modify saved scans or exports.
- **GPS & location** — auto-captures GPS coordinates when logging a frame (if permitted); manual text location with geocoding (address → lat/lng); Shot Map (a Map view on the Journal tab, in the phone app) pins all frames on a map
- **Location journals** — every unique location label becomes a journal entry: write notes about the place, browse all frames shot there in a chronological timeline; serves as a living trip report
- **Gear management** — manage cameras, lenses and film stocks; 17 stocks included. New accounts start with no cameras: add your own in Gear or while creating a roll
- **Lenses** — give a roll its lens when you load it; a frame can name another for a mid-roll swap (the next frames carry it on). The lens appears on the roll and on swapped frames, in the spreadsheet export, and as EXIF LensModel in exported JPEGs
- **Film inventory** — log film purchases (stock, quantity, price, expiry as YYYY-MM-DD or YYYY-MM), see what is expired, and load a roll straight from the inventory. Loading expired film suggests extra exposure (about +1 stop per decade, adjusted for storage, speed and slide film), and development treats that as box speed rather than a pull
- **Lab drop-offs** — drop several rolls at a lab at once, choosing per roll whether the lab develops, scans or both; record cost and pick-up
- **Development calculator** — times for B&W (38 developer/film recipes), C-41, E-6 and ECN-2, with push/pull, temperature compensation and a step-by-step process list; warns in red when a B&W temperature can damage the film or the time is a guess (too cold, too warm, under 5 minutes, or a push/pull past the reference data); save the result to a roll
- **Chemical sets & batches** — on the Develop tab, track shelf life and capacity of mixed chemistry and develop a batch of rolls at once; the app suggests the time per roll and blocks mixes that can't share a tank (remjet with non-remjet, different processes, different push/pull)
- **Scan backup check** — checks whether attached cloud scans respond to a HEAD request. Before deleting originals, export the scans and open the downloaded files to verify their contents; the check alone does not download them.
- **Search & filters** — search rolls by name, film, camera and notes; filter by status, film stock, camera, location and date range
- **Frame search** — Rolls tab → Frames: one search across every frame on every roll. Type exposure (`f/2.8` however it's written, `1/250`), lens, film, camera, lighting, weather, place, subject, notes or `#tag`; every word must match. **Keepers** shows frames rated 4★ or more, **Has scan** only scanned frames, sorted newest or **best first**. Tapping a result opens that frame's editor on its roll
- **Best first** — a roll's frames can be shown best-rated first (frame numbers don't change)
- **Stats card & export** — this-month and all-time rolls, frames, most-shot stocks and spending; export rolls and frames to one spreadsheet (a sheet per roll, linked from a Rolls sheet), plus scan ZIPs with JPEG EXIF metadata
- **Local snapshot export** — Settings or the signed-out login screen can export the current device's local data as JSON for safekeeping before sync changes. It may contain private notes, locations and account ID; keep it private. The snapshot contains scan references, not image files, and there is no in-app restore yet. Export scans separately and verify both files. Repeat on each device because their local data may differ.
- **Conflict-safe roll sync** — rolls and frames sync between phone and web. Edits to different fields on two devices merge automatically; the same field changed differently on both is held back until you choose in Settings → Sync. Deletions sync too, and a roll changed elsewhere after you deleted it is restored instead of lost.
- **Units** — choose °C/°F and km/mi; values are stored in Celsius and kilometers
- **Appearance** — Settings → Appearance sets text size (Small to Extra large), font (IBM Plex, your device's system font, or the original Typewriter look) and accent colour (amber, safelight red, cyanotype blue, darkroom green); saved on each device
- **Stats & badges** — overview dashboard (rolls, frames, stocks, cameras, locations); badge system for milestones and achievements
- **Cloud sync** — rolls and frames use revision-checked sync (above); other data (inventory, drop-offs, chemical sets, batches, gear, journals) uses simple last-write-wins sync.
- **Password security** — signup enforces min 8 chars, uppercase, number, and symbol with a live strength indicator; forgot/reset password flow via email link
- **Web + mobile** — runs in browser (Expo web) and on iOS/Android. On a wide browser window (1024 px and up) the tabs become a sidebar, and the Rolls tab shows your rolls beside the open roll with its frames as a contact sheet
