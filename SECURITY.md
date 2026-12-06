# Security policy

Film Log holds people's film logs, scans and locations, so security problems are taken seriously. Thank you for reporting them responsibly.

## Reporting a vulnerability

**Please don't open a public issue, pull request or discussion for a security problem.** Report it privately instead:

1. **GitHub (preferred):** the repository's **Security** tab → **Report a vulnerability**. Only you and the maintainer can see the report.
2. **Email:** sotout02@gmail.com, with "Film Log security" in the subject.

Please include:

- what the problem is and what someone could do with it (read another user's data, upload as someone else, bypass two-factor, …);
- how to reproduce it: the steps, requests or SQL, on your **own** test account or your own Supabase project;
- the version or commit, or the URL if it's on the live site.

What to expect: an acknowledgement within a week, then updates as it's investigated and fixed. Film Log is maintained by one person, so this is best effort, but security reports come first. Once it's fixed you'll be credited in the fix if you'd like.

## Scope

In scope: this repository and the live site, [filmlog-theta.vercel.app](https://filmlog-theta.vercel.app), including:

- row-level security and the database functions in `supabase/` (one account reading or changing another's rolls, frames, scans, projects or other rows);
- the Edge Functions in `supabase/functions/` (account deletion, the film advisor, public pages);
- public pages showing anything beyond what their owner published, or scans from another account;
- two-factor sign-in being bypassed;
- secrets exposed in the app, the repository or its history.

Out of scope: problems in Supabase, Vercel or Anthropic themselves (report those to them), denial of service and load testing, social engineering, and findings that need a compromised device.

## Testing rules

- Only test against **accounts you own**, ideally on **your own Supabase project** set up from [SETUP.md](docs/documents/SETUP.md). Never access, change or delete other people's data, even to prove a point: stop at the smallest proof that the problem exists.
- Don't run automated scanners or heavy traffic against the live site.
- Give a reasonable time to fix the problem before talking about it publicly.

## Supported versions

Only the latest `main` (which is what the live site runs) gets security fixes.

## For contributors

- Never commit `.env`, keys or credentials; the service role key and API keys belong only in Supabase secrets. A secret committed by mistake must be **revoked**, not just deleted from the history.
- Every new table needs row-level security and a test in `supabase/tests/`; see [CONTRIBUTING.md](CONTRIBUTING.md).
