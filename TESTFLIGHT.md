# Putting Film Log on TestFlight

How to turn Film Log into a real iPhone app and send it to testers through TestFlight. Everything up to step 3 is free. From step 3 on you need a paid Apple Developer account.

## What it costs

| Item | Cost | Needed for |
|---|---|---|
| Apple Developer Program | $99 a year | Any build that installs from TestFlight or the App Store, or that lasts more than 7 days on a phone |
| TestFlight | Free | Sending builds to up to 10,000 testers |
| Expo (EAS) account | Free tier | Cloud builds. The free tier has a monthly build limit and a slower queue, which is enough for TestFlight |
| Google Play (later) | $25 once | Android |

**Free ways to try it first:** Expo Go and the website need nothing. On a Mac with Xcode, a free Apple ID can install a build on your own phone, but it stops opening after 7 days (see [Without paying](#without-paying)).

## 1. Before the first build

- [ ] Merge the account deletion PR (#26) and the privacy policy PR (#27). Apple requires in-app account deletion for any app with sign-up, and a privacy policy URL.
- [ ] Run `supabase/23_lens_cameras.sql` and `supabase/24_account_deletion.sql` in the SQL Editor.
- [ ] Deploy the delete-account function ([SETUP.md](SETUP.md), "Account deletion"), then try deleting a throwaway account on the website.
- [ ] Fill in `PRIVACY_CONTACT` in `src/content/privacy.ts` and the Contact line in `PRIVACY.md`.
- [ ] Decide the version. `version` in `app.json` (now `0.1.0`) is what testers see. Build numbers are counted by EAS automatically.

## 2. Expo account and project (free)

```bash
npx eas-cli login          # create a free account at expo.dev first
npx eas-cli init           # links this folder to an Expo project; adds extra.eas.projectId and owner to app.json
```

Commit the `app.json` change `eas init` makes.

Cloud builds don't see your `.env`, because it isn't committed. Give EAS the same three values for the `production` and `preview` environments:

```bash
npx eas-cli env:create --environment production --environment preview --visibility plaintext \
  --name EXPO_PUBLIC_SUPABASE_URL --value https://<your-project-ref>.supabase.co
npx eas-cli env:create --environment production --environment preview --visibility plaintext \
  --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <publishable or anon key>
npx eas-cli env:create --environment production --environment preview --visibility plaintext \
  --name EXPO_PUBLIC_WEB_URL --value https://filmlog-theta.vercel.app
```

Only the publishable (anon) key goes in. It ends up in the app, as it does on the website. **Never add the service role key.**

## 3. Apple Developer account ($99/year)

Enrol at [developer.apple.com/programs](https://developer.apple.com/programs/enroll/) as an individual. Approval can take a day or two.

Then, in [App Store Connect](https://appstoreconnect.apple.com) → Apps → **+** → New App:

- Platform: iOS. Name: "Film Log" (if it's taken, try something like "Film Log: Roll Notes"; the name on the home screen stays "Film Log").
- Bundle ID: `com.sotieojo.filmlog` (it's in `app.json`; register it when asked). SKU: anything, e.g. `filmlog`.

You can skip this and let `eas submit` create the app for you, but doing it by hand lets you pick the name.

## 4. Build

```bash
npx eas-cli build --platform ios --profile production
```

EAS asks you to sign in with your Apple ID and creates the signing certificate and provisioning profile itself. Say yes to each. The build runs in the cloud (10–30 minutes, longer in the free queue) and gives you a link.

Profiles in [eas.json](eas.json):

| Profile | What it makes |
|---|---|
| `production` | The build for TestFlight and the App Store. Build number goes up by one each time. |
| `preview` | A build that installs straight onto registered phones without TestFlight (`npx eas-cli device:create` registers one). Also needs the paid account. |

## 5. Send it to TestFlight

```bash
npx eas-cli submit --platform ios --latest
```

It uploads the build to App Store Connect. Apple processes it for 10–30 minutes, then it appears under TestFlight.

- **Internal testing** (up to 100 people on your App Store Connect team): no review. Add yourself, install the TestFlight app on your phone, accept the invite.
- **External testing** (anyone with an email or a public link): the first build of each version goes through Beta App Review, usually about a day. Apple asks for:
  - a short description of what to test,
  - a feedback email,
  - a **sign-in for the reviewer**. Make a new account just for them (not Tester or your own), with a couple of rolls in it.

## 6. App Privacy answers

App Store Connect → your app → App Privacy. Answers that match [PRIVACY.md](PRIVACY.md):

- **Do you or your third-party partners collect data?** Yes.
- **Used for tracking?** No, for every type.
- **Linked to the user?** Yes, for every type (it's all stored in their account).
- **Purpose:** App Functionality only, for every type.

| Data type | Why |
|---|---|
| Contact Info → Email Address | Sign-in |
| Location → Precise Location | GPS on frames, when allowed |
| User Content → Photos or Videos | Scan previews |
| User Content → Other User Content | Notes, tags, ratings, place names, gear, purchases |
| Identifiers → User ID | The account ID the data is stored under |

Not collected: analytics, crash data, diagnostics, advertising data, payment info.

**Privacy Policy URL:** `https://filmlog-theta.vercel.app/privacy` (works without signing in).

## 7. Later builds

1. Merge the changes into `main`.
2. Raise `version` in `app.json` if testers should see a new version number (e.g. `0.2.0`).
3. `npx eas-cli build -p ios --profile production`, then `npx eas-cli submit -p ios --latest`.

Builds for the same version go straight to external testers without another review.

## What's set up in the repo

- `eas.json`: the `preview` and `production` profiles. Build numbers are kept by EAS (`appVersionSource: remote`).
- `app.json`:
  - `ITSAppUsesNonExemptEncryption: false`. Film Log only uses standard HTTPS, so App Store Connect stops asking about export compliance on every build.
  - Permissions trimmed to what the app uses: location while in use, and the photo library.
  - The unused camera, microphone, background ("Always") location, motion and precise-location prompts are turned off, so App Review doesn't ask why they're there.

## Without paying

To try a real build on your own iPhone for free (it stops opening after 7 days; re-run to renew):

1. Install Xcode from the Mac App Store, open it once, and add your Apple ID under Settings → Accounts.
2. Plug in the iPhone and turn on Developer Mode (Settings → Privacy & Security).
3. Run `npx expo run:ios --device --configuration Release`. This creates the `ios/` folder, which is git-ignored and safe to delete.
4. If Xcode reports a signing error, open `ios/FilmLog.xcworkspace`. Under Signing & Capabilities, pick your "Personal Team", then run again.

It reads `.env` like the dev server does.
