# Contributing to Film Log

Thanks for wanting to help. Film Log is a small, personal project kept by one maintainer, so changes go through a short, predictable flow, and a few rules protect the people whose film logs live in it.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). **Found a security problem? Don't open an issue:** see [SECURITY.md](SECURITY.md) to report it privately.

## Proposing a change

1. **Open an issue first** ([new issue](https://github.com/Son9502/Film-Log/issues/new/choose)): a bug, an idea, or a recipe or data submission. Say what you'd like to change and why. Wait for a reply before starting anything bigger than a typo, so your time isn't spent on something that won't be merged.
2. **Fork** the repository to your own account.
3. **Branch** from `main` with a short, descriptive name: `fix/frame-search-apertures`, `feat/roll-status-button`, `docs/setup-typo`.
4. **Make the change**, with tests (below), and run the checks.
5. **Open a pull request** into `main`, link the issue (`Closes #123`), and fill in the template. CI runs the type-check, the unit tests, a dependency audit and the database tests ([Checks on your pull request](#checks-on-your-pull-request)). A maintainer reviews every PR before it's merged; nothing is merged automatically.

Small, focused PRs are reviewed fastest. One feature or fix per PR.

**Good places to start:** issues labelled [`good first issue`](https://github.com/Son9502/Film-Log/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Setting up

Follow **[SETUP.md](docs/documents/SETUP.md)**: install, your own Supabase project (the SQL scripts to run, in order), `.env`, and running the app on the web or a phone. Use **your own** Supabase project for development, never someone else's.

Before opening a PR:

```bash
npx tsc --noEmit                  # type-check
npm test                          # unit tests (Jest)
npx expo export --platform web    # the web build (what the live site is built from)
```

Database tests (`supabase/tests/`) run in CI; to run them yourself you need Docker: `npx supabase start`, then `scripts/sql-tests.sh` (SETUP.md → Database tests).

### Checks on your pull request

- **From a fork?** GitHub waits for a maintainer to approve each CI run, so the checks may show as pending for a while.
- **What has to pass:** **CI / Type-check and tests** and **CI / Database tests**.
- **The Vercel check will fail on PRs from forks** with "Authorization required to deploy". That's expected and isn't something you need to fix: Vercel only builds a preview once a maintainer has reviewed the change and authorized it.

## Rules that keep users' data safe

These are checked in review. A PR that breaks one won't be merged, however good the rest is.

- **Never commit `.env`, keys or credentials.** Only the Supabase **anon / publishable** key belongs in the app, and it lives in your local `.env` (ignored by git). The `service_role` key, Anthropic API keys and any other secret only ever go into Supabase secrets for Edge Functions. If you commit a secret by mistake, say so in the PR straight away: it has to be revoked, not just deleted.
- **Every new table needs row-level security.** Enable RLS, add owner-only policies (`auth.uid() = user_id`), revoke `anon`, and add a test in `supabase/tests/` showing another user can't read or change the rows. Database changes go in a new numbered script (`supabase/NN_name.sql`) that's safe to re-run; never edit a script that's already been released.
- **The server enforces the rules.** Checks in the app are for convenience; access, sizes and types are enforced by row-level security, bucket settings, database functions and Edge Functions.
- **Private by default.** Nothing becomes visible to other people unless the user publishes it, and published things never include GPS, notes, places or prices.
- **No new outside services without discussion.** Anything that sends users' data somewhere new (analytics, an API, a CDN) needs an issue first and a change to the [privacy policy](docs/documents/PRIVACY.md) (`src/content/privacy.ts`, kept in step with `PRIVACY.md`).

## Code

- **TypeScript**, React Native with Expo Router. Logic goes in `src/utils/` as plain functions **with Jest tests**; screens stay thin. Roll-page features go in their own component under `src/components/roll/`.
- Styles use `themedStyles` (so Settings → Appearance applies), not `StyleSheet.create`.
- Buttons and inputs need accessibility labels, and touch targets at least 44 px.
- **Update the docs in the same PR** when behaviour changes: [FEATURES.md](docs/documents/FEATURES.md), [ARCHITECTURE.md](docs/documents/ARCHITECTURE.md), [SETUP.md](docs/documents/SETUP.md), [ROADMAP.md](docs/documents/ROADMAP.md), and [MANUAL_TESTS.md](docs/documents/MANUAL_TESTS.md) for anything that needs checking by hand.
- Commit messages: a short summary line (`fix(search): …`, `feat(projects): …`), then why.

## Recipes and other reference data

Development recipes, film stocks and developers are reference data that people develop real film with, so they must be accurate and traceable.

- **Submit them as an issue** with the *Recipe or data submission* form, not as a PR: the data is generated from a maintained spreadsheet (`src/constants/devData.generated.ts`), so edits to that file are overwritten.
- **Every value needs a source**: the manufacturer's datasheet (a link or the document name, its date or version, and the page or table). Recipes copied from third-party charts (such as the Massive Dev Chart) can't be accepted: their data is copyrighted, and second-hand numbers can't be checked.
- **Format** for a recipe: film stock, developer, dilution, the ISO it was exposed at (box speed, push or pull), temperature (°C), time (minutes:seconds), agitation, and the source. Say whether it's for 35 mm or 120 if the datasheet differs.
- Times are starting points; the app says so. Personal results ("I give HP5 at 1600 an extra minute") are welcome in the issue's notes, but only datasheet values go into the reference data.

## Questions

Open an issue with the *Question or idea* form. For anything private (a security problem, a conduct concern), see [SECURITY.md](SECURITY.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
