#!/usr/bin/env bash
# Builds the database from nothing (supabase/00 … NN in order) on a disposable local
# Supabase, adds two fixture users, and runs every supabase/tests/*.sql. Each test rolls
# back and raises an error on failure, which stops this script.
#
# Locally:  npx supabase start   then   scripts/sql-tests.sh
# CI:       .github/workflows/ci.yml (job "Database tests")
set -euo pipefail

DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
run() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q -X "$@"; }

echo "== Applying migrations"
for f in $(ls supabase/[0-9][0-9]_*.sql | sort); do
  echo "   $f"
  run -f "$f"
done

echo "== Fixture users"
run <<'SQL'
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
VALUES
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'fixture-a@example.com', '', now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'fixture-b@example.com', '', now(), now(), now(), '{}', '{}')
ON CONFLICT (id) DO NOTHING;
SQL

failed=0
for t in supabase/tests/*.sql; do
  echo "== $t"
  if ! run -f "$t" 2>&1 | sed 's/^/   /'; then failed=1; fi
done
if [ "$failed" -ne 0 ]; then echo "Some database tests failed."; exit 1; fi
echo "All database tests passed."
