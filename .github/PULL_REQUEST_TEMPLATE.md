<!-- Thanks for contributing! Link the issue this PR comes from. Security fixes: see SECURITY.md first. -->

Closes #

## What and why

<!-- What changes for the user, and why. Screenshots for anything visible. -->

## Checklist

- [ ] One feature or fix, based on an issue a maintainer has replied to
- [ ] `npx tsc --noEmit`, `npm test` and `npx expo export --platform web` pass; new logic in `src/utils/` has tests (the Vercel check fails on forks until a maintainer authorizes it; that's expected)
- [ ] No `.env`, keys or credentials anywhere in the diff
- [ ] New or changed tables: row-level security, owner-only policies, `anon` revoked, a test in `supabase/tests/`, and a new numbered script (no edits to released ones)
- [ ] No new outside service, or the privacy policy is updated and it was agreed in the issue
- [ ] Docs updated (FEATURES, SETUP, ARCHITECTURE, ROADMAP, MANUAL_TESTS) where behaviour changed
- [ ] Checked by hand on the website or a phone (say which)
