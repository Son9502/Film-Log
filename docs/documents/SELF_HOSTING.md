# Run your own Film Log

Film Log is free and open source. The site at filmlog-theta.vercel.app is the maintainer's personal copy and isn't taking new accounts, but you can run your own. You get your own private database and scan storage, a website you can open on any computer or phone, and your data is yours alone.

**What it costs:** nothing for one person or a household on the free plans of Supabase (database and storage) and Vercel (the website). Supabase's free plan includes about 1 GB of file storage (roughly 90 rolls of scan previews) and 5 GB of downloads a month; [check their pricing](https://supabase.com/pricing) for current limits. The optional film advisor costs a little per question on your own Anthropic account.

(Changing the code rather than using it? The technical reference is [SETUP.md](SETUP.md).)

**What you need:** a GitHub account, about an hour, and a computer with [Node.js](https://nodejs.org) (version 22) for one step. No programming.

---

## 1. Copy the project

On [github.com/Son9502/Film-Log](https://github.com/Son9502/Film-Log), press **Fork** (top right) and create the fork under your account. A fork keeps a link to the original, which is how you get updates later (§7).

## 2. Create your Supabase project

1. Sign up at [supabase.com](https://supabase.com) and create a **new project** (any name, a region near you). Note the **database password** somewhere safe.
2. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key**. (Never use the `service_role` key anywhere in step 5: it bypasses all security.)

## 3. Set up the database

In your project: **SQL Editor → New query**. In your fork on GitHub, open the [`supabase/`](../../supabase) folder and run each numbered script **in order**, starting with `00_base.sql`: open the file, copy all of it, paste it into the editor, press **Run**, check it says "Success", then the next one. Every script is safe to run again if you're unsure whether one ran.

Before `27_two_factor.sql`: **Authentication → Sign In / Providers → Multi-Factor Authentication** → make sure **TOTP** is enabled.

## 4. Server functions (optional, but recommended)

These need the Supabase command line, run from a copy of your fork on your computer:

```bash
git clone https://github.com/YOUR-NAME/Film-Log.git
cd Film-Log
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF     # Project Settings → General → Reference ID
npx supabase functions deploy delete-account           # lets you delete your account from Settings
npx supabase functions deploy public-page --no-verify-jwt   # public project pages and QR codes
```

The **film advisor** is separate and needs an Anthropic API key (it costs per question): follow [ADVISOR_SETUP.md](ADVISOR_SETUP.md). Without these functions the app still works; those three features say they aren't set up.

## 5. Put the website online

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account → **Add New → Project** → import your **Film-Log** fork.
2. Settings:
   - **Build command:** `npx expo export --platform web`
   - **Output directory:** `dist`
   - **Environment variables:**
     - `EXPO_PUBLIC_SUPABASE_URL`: your Project URL (step 2)
     - `EXPO_PUBLIC_SUPABASE_ANON_KEY`: your anon key (step 2)
     - `EXPO_PUBLIC_WEB_URL`: your site's address once you know it (e.g. `https://film-log-yourname.vercel.app`)
3. **Deploy.** The repository's `vercel.json` already sends every page to the app.
4. Back in Supabase → **Authentication → URL Configuration**: set **Site URL** to your site's address, and add `https://YOUR-SITE/**` and `filmlog://**` to **Redirect URLs** (so password-reset emails link back to your site).

## 6. Make your account, then lock the door

1. Open your site → **Create account** → sign in. Everything you log is stored in your project.
2. Stop strangers from making accounts on your site:
   - Supabase → **Authentication → Sign In / Providers** → turn off **Allow new users to sign up**. This is the real lock.
   - Vercel → your project → **Settings → Environment Variables** → add `EXPO_PUBLIC_SIGNUPS` = `closed`, then **Redeploy**. The sign-in screen then hides "Create account".
3. Letting someone in later (a partner, a friend): Supabase → **Authentication → Users → Add user** or **Invite user**.

**On your phone:** open your site in the phone's browser and sign in with the same account; it syncs with your computer. Add it to the home screen (Share → *Add to Home Screen* on iPhone) to open it like an app. A standalone phone app is planned (see [ROADMAP.md](ROADMAP.md), V4).

---

## 7. Getting updates

When Film Log gets new features or fixes, your copy doesn't change by itself. To update:

1. **Sync your fork:** on your fork's GitHub page, press **Sync fork → Update branch**. Vercel notices and rebuilds your site within a few minutes. (On the command line instead: `git remote add upstream https://github.com/Son9502/Film-Log.git` once, then `git pull upstream main` and `git push` each time.)
2. **Do the upgrade steps:** open [CHANGELOG.md](../../CHANGELOG.md) and follow **Upgrade steps** for every entry since you last updated. Usually that's:
   - **new SQL scripts**: run any numbered `supabase/NN_*.sql` you haven't run yet, in order (they're all safe to run again);
   - **server functions**: redeploy the ones listed, with the same commands as §4;
   - **new settings**: add any new `EXPO_PUBLIC_*` variables to Vercel, then redeploy.
3. Open your site and check it works. The app tells you if it needs a script that hasn't run ("run supabase/NN_….sql").

Updates never delete your data: scripts only add tables, columns and rules. If you've changed the code yourself, syncing may report a conflict; keep your changes small, or ask in an issue.

**Stay notified:** on the original repository, **Watch → Custom → Releases** emails you when a new version is published.

## Help

Something not working? Open an issue on the original repository with the *Bug report* form (say you're self-hosting, and leave out keys and passwords). Full technical details: [SETUP.md](SETUP.md).
