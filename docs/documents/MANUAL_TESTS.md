# Manual tests

Checks to run on the website (and on a phone where noted) after merging. Each line is something to do, then what you should see. Tick them off as you go.

Use a **throwaway account** for anything that deletes data. Make one at sign-up with any email you can receive, and add a couple of rolls and scans.

## 0. Before you start

- [ ] All PRs are merged and Vercel has finished deploying (the site shows the newest changes after a refresh).
- [ ] In the Supabase SQL Editor, run any scripts you haven't yet, in order: `23`, `24`, `25_projects.sql`, `26_advisor.sql`, `27_two_factor.sql` (switch on TOTP under Authentication → Multi-Factor first). Each ends with "Success".
- [ ] Edge Functions are deployed: `delete-account` and `film-advisor` (SETUP.md → Account deletion / Film advisor).
- [ ] `ANTHROPIC_API_KEY` is set as a Supabase secret, and a monthly spend limit is set in the Anthropic console.

## 1. Privacy policy

- [ ] Signed out, the login screen has a **Privacy Policy** link at the bottom. → It opens the policy without asking you to sign in.
- [ ] Go straight to `/privacy` in a private window. → The policy shows; you aren't sent to sign-in.
- [ ] Settings → **Privacy Policy**. → Same page. The Contact section shows your email (if `PRIVACY_CONTACT` is filled in).
- [ ] The policy mentions the film advisor under "Who else sees your data".

## 2. Desktop layout

- [ ] On a wide window (laptop), open Film Stash, Develop, Journal and Settings. → Each title sits on the left, next to the sidebar, in line with "Rolls".
- [ ] The content of those tabs stays in a centred column, and switching tabs never shows two tabs overlapping.

## 3. New roll: stage

- [ ] Rolls → **+**. → A **Stage** section lists Shooting, To develop, Developing, At a lab, Scanning, Done. Shooting is picked.
- [ ] Pick **At a lab** and type a future date in "Loaded on". → A warning appears, and Add Roll does nothing.
- [ ] Fix the date to last month and add the roll. → The roll shows as **In Lab**, loaded on that date.
- [ ] Add another roll left on **Shooting**. → It shows as Shooting, loaded today. Loading from the stash still says "Load Roll".

## 4. Projects

- [ ] Rolls → **Projects** → **+ New project**, title "Test", Hand-picked → **Create and add frames**. → The frame picker opens.
- [ ] Turn on **Keepers 4★+** and **Has scan**, tick 3 frames → **Add 3 frames**. → The project shows them, with a cover.
- [ ] **Arrange**: move a frame later, star another as cover, take one out → **Done**. → The order, cover and count update.
- [ ] **Slideshow**. → Full-screen viewer; swipe or use the arrows; click outside to close.
- [ ] Make a **Smart** project with search `#street` (or a tag you use). → It shows the matching frames, best first, with no Add frames button.
- [ ] Publish a project's public page (share sheet → Public page → on). → On Rolls → Projects the card shows a **LIVE** badge next to the title; turning the page off removes it.
- [ ] Sign in on another browser. → The projects are there (after `25_projects.sql`).
- [ ] Delete the "Test" project. → It's gone, and its frames are still on their rolls.

## 5. Drag and drop scans (website)

- [ ] Open a roll → **Import Scans**. → There's a "Drag scans here" box.
- [ ] Drag a few JPEGs from your desktop over the page. → The box highlights: "Drop to check and import".
- [ ] Drop them. → You land on "Assign Scans to Frames", with files matched to frames (by number in the name, e.g. `R1-07`, or in name order).
- [ ] Drop a **folder** of scans (with a subfolder inside). → All images inside are found.
- [ ] Drop a mix: a scan, a `.txt` file, and a text file renamed to `.jpg`. → The scan is kept; the other two are listed as "left out" with a reason.
- [ ] Drop a **ZIP** of scans. → Its images appear for assignment.
- [ ] Press **Upload**. → Scans upload and show on their frames. Nothing uploads before you press it.

## 6. Share sheet

- [ ] Roll with scans → **Share Scans**. → A sheet with **Film details** (on) and **Include location** (off).
- [ ] **Prepare** → **Share** (or **Download** in a browser that can't share). → Safari or a phone browser opens the share menu; Chrome on a laptop may download a ZIP or JPEG.
- [ ] Open a shared or downloaded JPEG's info (on a Mac: Preview → Tools → Show Inspector → EXIF). → Camera, film and exposure are there; **no GPS**.
- [ ] Share again with **Include location** on. → The new copy has GPS (for a frame that has a location).
- [ ] Open a scan full screen → the share icon (top right). → It shares just that frame.
- [ ] Project page → **Share**. → It shares the project's scans.

## 6b. Public page: Report this page

- [ ] Open a published page in a private window → **Report this page**, type a reason → **Send report**. → "Thanks: the report was sent."
- [ ] Again with the network off (browser dev tools → Network → Offline) → **Send report**. → "Couldn't reach Film Log. Check your connection and try again.", and the button reads **Try again**.
- [ ] Turn the network back on → **Try again**. → The report is sent.
- [ ] Double-click **Send report** quickly (or set Network → Slow 3G first). → It shows "Sending…", Cancel is greyed out, and only one report arrives.

## 7. Film advisor

- [ ] Rolls tab → **Advisor** (top right). → The opt-in page lists what it sees and what's never sent. Notes are off.
- [ ] **Turn on advisor**, then tap a suggested question on **Quick**. → An answer in a few seconds that mentions your rolls ("Roll 3…").
- [ ] Switch to **Thorough** and ask a follow-up. → A longer answer; it remembers the earlier question.
- [ ] Ask something unrelated ("write me a poem about cats"). → It steers back to photography.
- [ ] **New** (top right). → The conversation clears.
- [ ] Settings → **Film Advisor** switch off. → Opening Advisor shows the opt-in page again.
- [ ] Limit: set `ADVISOR_DAILY_LIMIT=2`, redeploy, and ask 3 questions. → The third says you've used today's questions. Set it back afterwards.
- [ ] Privacy: with notes off, ask "What do my notes say?". → It says it can't see notes. Turn notes on and ask again. → It can.
- [ ] Supabase → Table Editor → `advisor_usage`. → One row for today with your question count. No conversation text is stored anywhere.

## 7b. Two-factor sign-in (throwaway account; after `27_two_factor.sql`)

- [ ] Settings → **Two-factor sign-in** → Turn on. → A QR code (website) or "Open authenticator app" (phone), and a key.
- [ ] Scan it, enter the code → **Turn on**. → "Two-factor sign-in is on".
- [ ] Sign out and in. → After the password, a code screen. A wrong code says it didn't work; the right one opens your data.
- [ ] Reload the page on the code screen. → Still the code screen, not the app.
- [ ] Settings → Two-factor → **Turn off…** → Turn off. → The next sign-in asks for no code.

## 8. Cloud storage

- [ ] Settings → **Cloud storage** → **Shrink old scans** on an account with older full-size scans. → It says how many and how big. **Shrink**, then check the scans still show on their frames.
- [ ] Supabase → Usage → Egress over the next days. → It grows much more slowly than before.

## 9. Deleting things (throwaway account only)

- [ ] Settings → Reset → type RESET. → Rolls, scans, projects, stash and gear are gone; the account still signs in.
- [ ] Settings → Delete account → type DELETE. → You're signed out and can't sign in again. In Supabase, the user, their rows (projects and advisor counts included) and their scan folder are gone.

## On a phone (Expo Go or a build)

- [ ] Share a single scan from the photo viewer. → The system share menu opens with the photo (Messages, AirDrop, Save Image).
- [ ] Share a roll's scans. → It shares one ZIP (phones send several as a ZIP for now).
- [ ] Advisor works the same as on the website.
