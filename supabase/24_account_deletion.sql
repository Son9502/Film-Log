-- Account deletion. The four oldest tables (rolls, shots, cameras, film_stocks) were made
-- without ON DELETE CASCADE, so deleting a user in the dashboard failed while they had
-- rolls. This makes their user_id follow auth.users like every newer table. The
-- delete-account Edge Function deletes rows itself and doesn't depend on this script;
-- it's for deletions from the dashboard. Safe to re-run.

BEGIN;

DO $$
DECLARE
  t text;
  c record;
BEGIN
  FOREACH t IN ARRAY ARRAY['rolls', 'shots', 'cameras', 'film_stocks'] LOOP
    -- Drop whatever foreign key(s) currently tie user_id to auth.users...
    FOR c IN
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
      WHERE con.contype = 'f'
        AND con.conrelid = format('public.%I', t)::regclass
        AND con.confrelid = 'auth.users'::regclass
        AND att.attname = 'user_id'
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, c.conname);
    END LOOP;
    -- ...and add one that deletes the rows with the user.
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE',
      t, t || '_user_id_fkey');
  END LOOP;
END
$$;

COMMIT;
