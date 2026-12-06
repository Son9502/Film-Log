# Film Log Privacy Policy

_Last updated December 5, 2026_

This policy covers the Film Log app and website (filmlog-theta.vercel.app). The same text is shown in the app at Settings → Privacy Policy and at [/privacy](https://filmlog-theta.vercel.app/privacy).

## In short

- Film Log keeps your film log for you. It has no ads, no analytics and no tracking, and your data is never sold.
- Your log is private to your account. Nobody else can see it.
- You can export your data, wipe it, or delete your account at any time from Settings.

## What Film Log stores

- Your account: your email address and password. The password is stored hashed by the sign-in service, never in plain text.
- Your log: rolls and frames with their exposure settings, notes, tags, ratings, subjects and place names.
- Locations: the GPS position of a frame or roll, only when you log it with location access allowed.
- Your gear and darkroom: cameras, lenses, film stocks, development batches, chemicals, lab drop-offs, film purchases (including any price you enter) and location journals.
- Scans: a smaller JPEG preview of each scan you import. The full-size original stays on your device or computer and is not uploaded.
- Settings such as text size and colours, which stay on your device.

## Where it is kept

Film Log works offline, so a copy of your log is kept on your device. When you are signed in, it is also saved to your account with Supabase, which provides the sign-in, the database and the file storage. Database rules let only your account read or change your rows.

Scan previews are kept in private storage. The app shows them through links that expire after an hour.

The website is hosted by Vercel, which, like any web host, may keep short-lived server logs such as IP addresses.

## Location

Film Log asks for location access to tag frames with where they were taken. It reads your position only while you log a frame or edit a roll, never in the background. You can say no and type place names instead.

When you type a place name to show it on the map, the text is turned into coordinates by your phone's built-in map service (Apple or Google). On the website, the text you typed is sent to OpenStreetMap's Nominatim service instead. No account details are sent with it.

Maps on the website are drawn from OpenStreetMap's map images. To show the area around your frames, your browser asks OpenStreetMap for the pictures of that area, so it can tell which area is being viewed. No account details or frame information are sent. Maps in the phone app come from Apple or Google.

## Who else sees your data

Only the services above, and only to run Film Log for you. Film Log has no public profiles or sharing features in this version.

Public pages (only if you publish one): a project you publish can be opened by anyone with its link or QR code. It shows the project's title and description, its scans, and each frame's film, camera, lens, ISO, shutter and aperture. Never GPS, notes, places, subjects, lab details or prices. You can turn a page off (the link then says it's no longer shared), make a new link, and choose whether visitors may download the photos. Reports sent from a page's Report link are kept with the reason only, nothing about who sent them.

Feedback sent from Help & Feedback opens a GitHub issue, which is public. Please don't include personal details there.

Film advisor (only if you turn it on): each question you ask, the conversation so far and a summary of your log are sent through Film Log's server to Anthropic, whose Claude AI model writes the answer. The summary covers your film stocks, gear, exposures, development and ratings, and your notes only if you allow it. It never includes scans, GPS, place names, roll names, subjects, prices or your email. Film Log's server doesn't keep the conversation; it keeps only a count of how many questions you asked each day, to apply the daily limit.

## Your choices

- Export: Settings lets you download your scan previews and a snapshot of your log.
- Factory reset: Settings → Reset removes all your rolls, frames, gear and scans, here and in the cloud, and keeps your account.
- Delete account: Settings → Delete account removes your account and everything in it, including scans and your profile photo. It happens straight away and cannot be undone. Copies may remain in the service providers' backups for a limited time before they are overwritten.
- Location: you can turn location access off at any time in your device settings.
- Public pages: Share → Public page on a project turns its page on or off. Deleting the project's page or your account removes it.
- Film advisor: off until you turn it on; Settings → Film Advisor turns it off again, and its note sharing is a separate switch.

## Children

Film Log is not meant for children under 13, and does not knowingly collect their data.

## Changes

If this policy changes, the new version will be posted here with a new date.

## Contact

Email sotout02@gmail.com with questions about this policy or your data.
