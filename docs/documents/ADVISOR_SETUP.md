# Setting up the film advisor

The film advisor (Rolls tab → **Advisor**) answers questions using Claude, an AI model made by Anthropic. The app doesn't hold the Anthropic key. A small server function on Supabase (`film-advisor`) holds it and makes the calls. This guide sets that up once. It takes about 15 minutes.

**What it costs:** Anthropic charges per question, roughly under 1¢ on **Quick** and about 2¢ on **Thorough**. Each user gets 20 questions a day (you can change that), and you set a monthly spending cap in step 1, so you can't be billed more than you choose. Supabase's free plan covers the server function.

You'll need a terminal in the Film Log folder (VS Code → Terminal → New Terminal). Commands start with `npx`, which runs a tool without installing it.

---

## 1. Get an Anthropic API key

1. Go to [console.anthropic.com](https://console.anthropic.com) and sign up (or sign in).
2. **Billing** → add a payment method and buy a small amount of credit (for example $5). The API only runs while there's credit.
3. **Limits** → set a **monthly spend limit** (for example $10). This is your safety net.
4. **API Keys** → **Create Key** → name it `film-log-advisor` → copy it. It starts with `sk-ant-` and is shown only once, so paste it somewhere safe for the next few minutes.

Keep the key secret: anyone with it can spend your credit. Never put it in `.env`, the app, a commit, or a chat message.

## 2. Run the database script

In the [Supabase dashboard](https://supabase.com/dashboard) → your project → **SQL Editor** → **New query**:

1. Open [`supabase/26_advisor.sql`](../../supabase/26_advisor.sql) in VS Code, copy all of it, paste it into the editor and click **Run**. You should see "Success. No rows returned".
2. If you haven't yet, do the same with [`supabase/27_two_factor.sql`](../../supabase/27_two_factor.sql).

This creates the table that counts each person's questions per day. Only the server can add to it.

## 3. Connect the Supabase command line to your project

In the terminal, from the Film Log folder:

```bash
npx supabase login
```

It opens a browser to sign in to Supabase. Then link this folder to your project:

```bash
npx supabase link --project-ref YOUR-PROJECT-REF
```

`YOUR-PROJECT-REF` is in the dashboard under **Project Settings → General → Reference ID** (also the part before `.supabase.co` in your project URL). If it asks for the database password, it's the one you set when creating the project. You can reset it under Project Settings → Database.

You only do this step once per computer.

## 4. Give the server your key

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-your-key-here
```

Optional, to change the daily limit per person (the default is 20):

```bash
npx supabase secrets set ADVISOR_DAILY_LIMIT=10
```

The key is now stored on Supabase only. You can check it's there (it shows a fingerprint, never the key) with `npx supabase secrets list`.

## 5. Deploy the advisor

```bash
npx supabase functions deploy film-advisor
```

You should see "Deployed Function film-advisor". While you're here, redeploy account deletion too, since it gained the two-factor check:

```bash
npx supabase functions deploy delete-account
```

## 6. Try it

1. Open the website (or the app) and sign in.
2. Rolls tab → **Advisor** → read the page → **Turn on advisor**.
3. Tap a suggested question. An answer should appear in a few seconds, naming your rolls ("Roll 3…").
4. Switch to **Thorough** and ask a follow-up.

In the Anthropic console, **Usage** shows the questions within a few minutes. In Supabase, **Table Editor → advisor_usage** shows today's count for your account. No conversation text is stored anywhere.

## If something's wrong

| The advisor says… | What to do |
|---|---|
| "isn't set up on the server yet (the film-advisor function isn't deployed)" or "Couldn't reach the film advisor" | Step 5 hasn't run, or ran against another project. Run `npx supabase functions list` to check it's there. |
| "isn't set up on the server yet (no API key)" | Step 4: set `ANTHROPIC_API_KEY`, then deploy again (step 5). |
| "isn't set up on the server yet (run supabase/26_advisor.sql)" | Step 2. |
| "The advisor's API key on the server isn't valid" | The key was copied wrong or deleted in the console. Make a new one (step 1.4) and set it again (step 4). |
| "The advisor is busy right now" | Anthropic's rate limit, or your credit ran out / you hit your spend limit. Check Billing in the console. |
| "That's today's N questions" | The daily limit. It resets at midnight UTC. Raise it with `ADVISOR_DAILY_LIMIT` (step 4) and deploy again. |
| "Enter your two-factor code first" | Two-factor is on for that account and this session hasn't entered the code. Sign out and in again. |

Logs for each call (errors only, never the questions) are in the dashboard under **Edge Functions → film-advisor → Logs**.

## Later

- **Change the key** (for example if it leaked): make a new key in the console, run step 4 with it, then delete the old key in the console. No redeploy is needed for secrets.
- **Turn the advisor off for everyone**: `npx supabase secrets unset ANTHROPIC_API_KEY`. The app then says it isn't set up. Users can also switch it off for themselves in Settings → Film Advisor.
- **Which models**: Quick is Claude Haiku 5.5, Thorough is Claude Opus 5.5. They're set in `supabase/functions/film-advisor/index.ts` (`MODELS`). The app can only ask for "quick" or "thorough", never name a model itself.
