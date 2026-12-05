-- Two-factor sign-in (optional, per user). Once someone turns it on in Settings, their
-- password alone is no longer enough to reach their data: every table, their scans and
-- the sync functions require a session that also passed the authenticator code ("aal2").
-- Users without two-factor are unaffected. Safe to re-run.
--
-- Turn on TOTP first: Supabase Dashboard → Authentication → Sign In / Providers →
-- Multi-Factor Authentication → TOTP (app authenticator) enabled.

BEGIN;

-- True when this session may see the user's data: two-factor isn't on for them, or the
-- session passed it. SECURITY DEFINER so it can read auth.mfa_factors.
CREATE OR REPLACE FUNCTION public.mfa_ok()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f
        WHERE f.user_id = auth.uid() AND f.status = 'verified'
      );
$$;
REVOKE ALL ON FUNCTION public.mfa_ok() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_ok() TO authenticated, service_role;

-- A restrictive policy on every table with user data: it's added to (ANDed with) the
-- existing owner-only policies, so it can only take access away.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'rolls', 'shots', 'cameras', 'film_stocks', 'lenses', 'projects', 'film_purchases',
    'lab_dropoffs', 'chemical_sets', 'dev_batches', 'location_journals', 'profiles',
    'advisor_usage', 'walks', 'walk_stops', 'walk_completions', 'walk_reviews'
  ] LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN CONTINUE; END IF;  -- script not run
    EXECUTE format('DROP POLICY IF EXISTS require_two_factor ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY require_two_factor ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.mfa_ok()) WITH CHECK (public.mfa_ok())',
      t);
  END LOOP;
END
$$;

-- Scans: the same rule for the private scans bucket (other buckets unaffected).
DROP POLICY IF EXISTS "scans require two-factor" ON storage.objects;
CREATE POLICY "scans require two-factor" ON storage.objects
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (bucket_id <> 'scans' OR public.mfa_ok())
  WITH CHECK (bucket_id <> 'scans' OR public.mfa_ok());

-- The sync functions run with the owner's rights (they bypass the policies above), so
-- each checks for itself. Their bodies are unchanged apart from that one line.

-- guarded_roll_write: as in 22_lenses.sql, plus the two-factor check.
CREATE OR REPLACE FUNCTION public.guarded_roll_write(p_id text, p_expected_revision integer, p_fields jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  owner_id uuid := auth.uid();
  payload public.rolls%ROWTYPE;
  new_revision integer;
  allowed constant text[] := ARRAY[
    'name', 'film_stock_id', 'camera_id', 'lens_id', 'iso', 'frame_count', 'status', 'loaded_at',
    'lab_at', 'lab_dropoff_id', 'backed_up_at', 'backed_up_count', 'developed_at',
    'notes', 'location_label', 'developer', 'dilution', 'dev_time', 'dev_temp',
    'push_pull', 'fixer', 'photo_flo', 'expires_at', 'expiry_comp_stops',
    'is_public', 'created_at', 'updated_at'
  ];
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'Two-factor code required' USING ERRCODE = '42501'; END IF;
  IF p_id IS NULL OR btrim(p_id) = '' OR p_fields IS NULL OR jsonb_typeof(p_fields) <> 'object'
     OR (p_expected_revision IS NOT NULL AND p_expected_revision < 1)
     OR p_fields - allowed <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Invalid roll write arguments' USING ERRCODE = '22023';
  END IF;

  IF p_expected_revision IS NULL THEN
    payload := jsonb_populate_record(NULL::public.rolls, p_fields);
    INSERT INTO public.rolls
      (id, user_id, name, film_stock_id, camera_id, lens_id, iso, frame_count, status, loaded_at,
       lab_at, lab_dropoff_id, backed_up_at, backed_up_count, developed_at, notes,
       location_label, developer, dilution, dev_time, dev_temp, push_pull, fixer,
       photo_flo, expires_at, expiry_comp_stops, is_public, created_at, updated_at)
    VALUES
      (p_id, owner_id, payload.name, payload.film_stock_id, payload.camera_id, payload.lens_id, payload.iso,
       payload.frame_count, payload.status, payload.loaded_at, payload.lab_at, payload.lab_dropoff_id,
       payload.backed_up_at, payload.backed_up_count, payload.developed_at, payload.notes,
       payload.location_label, payload.developer, payload.dilution, payload.dev_time, payload.dev_temp,
       payload.push_pull, payload.fixer, payload.photo_flo, payload.expires_at, payload.expiry_comp_stops,
       COALESCE(payload.is_public, false), payload.created_at, payload.updated_at)
    ON CONFLICT (id) DO NOTHING RETURNING sync_revision INTO new_revision;
  ELSE
    UPDATE public.rolls AS r SET
      (name, film_stock_id, camera_id, lens_id, iso, frame_count, status, loaded_at, lab_at,
       lab_dropoff_id, backed_up_at, backed_up_count, developed_at, notes, location_label,
       developer, dilution, dev_time, dev_temp, push_pull, fixer, photo_flo,
       expires_at, expiry_comp_stops, is_public, created_at, updated_at) =
      (SELECT v.name, v.film_stock_id, v.camera_id, v.lens_id, v.iso, v.frame_count, v.status, v.loaded_at, v.lab_at,
       v.lab_dropoff_id, v.backed_up_at, v.backed_up_count, v.developed_at, v.notes, v.location_label,
       v.developer, v.dilution, v.dev_time, v.dev_temp, v.push_pull, v.fixer, v.photo_flo,
       v.expires_at, v.expiry_comp_stops, v.is_public, v.created_at, v.updated_at
       FROM jsonb_populate_record(r, p_fields) AS v)
    WHERE r.id = p_id AND r.user_id = owner_id AND r.sync_revision = p_expected_revision
      AND r.sync_deleted_at IS NULL
    RETURNING r.sync_revision INTO new_revision;
  END IF;

  IF new_revision IS NULL THEN RETURN jsonb_build_object('status', 'conflict'); END IF;
  RETURN jsonb_build_object('status', 'saved', 'revision', new_revision);
END;
$$;

-- guarded_shot_write: as in 22_lenses.sql, plus the two-factor check.
CREATE OR REPLACE FUNCTION public.guarded_shot_write(p_id text, p_roll_id text, p_expected_revision integer, p_fields jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  owner_id uuid := auth.uid();
  payload public.shots%ROWTYPE;
  new_revision integer;
  allowed constant text[] := ARRAY[
    'frame', 'shutter', 'aperture', 'lighting', 'subject', 'notes', 'location_label',
    'latitude', 'longitude', 'scan_uri', 'timestamp', 'flash', 'filter', 'weather', 'rating', 'tags', 'lens_id'
  ];
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'Two-factor code required' USING ERRCODE = '42501'; END IF;
  IF p_id IS NULL OR btrim(p_id) = '' OR p_roll_id IS NULL OR btrim(p_roll_id) = ''
     OR p_fields IS NULL OR jsonb_typeof(p_fields) <> 'object'
     OR (p_expected_revision IS NOT NULL AND p_expected_revision < 1)
     OR p_fields - allowed <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Invalid frame write arguments' USING ERRCODE = '22023';
  END IF;

  -- The parent must belong to the caller, even when it is publicly readable.
  PERFORM 1 FROM public.rolls WHERE id = p_roll_id AND user_id = owner_id AND sync_deleted_at IS NULL FOR KEY SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'conflict'); END IF;

  IF p_expected_revision IS NULL THEN
    payload := jsonb_populate_record(NULL::public.shots, p_fields);
    INSERT INTO public.shots
      (id, roll_id, user_id, frame, shutter, aperture, lighting, subject, notes, location_label,
       latitude, longitude, scan_uri, "timestamp", flash, filter, weather, rating, tags, lens_id)
    VALUES
      (p_id, p_roll_id, owner_id, payload.frame, payload.shutter, payload.aperture, payload.lighting,
       payload.subject, payload.notes, payload.location_label, payload.latitude, payload.longitude,
       payload.scan_uri, payload."timestamp", payload.flash, payload.filter, payload.weather, payload.rating, payload.tags, payload.lens_id)
    ON CONFLICT (id) DO NOTHING RETURNING sync_revision INTO new_revision;
  ELSE
    UPDATE public.shots AS s SET
      (frame, shutter, aperture, lighting, subject, notes, location_label, latitude, longitude,
       scan_uri, "timestamp", flash, filter, weather, rating, tags, lens_id) =
      (SELECT v.frame, v.shutter, v.aperture, v.lighting, v.subject, v.notes, v.location_label,
       v.latitude, v.longitude, v.scan_uri, v."timestamp", v.flash, v.filter, v.weather, v.rating, v.tags, v.lens_id
       FROM jsonb_populate_record(s, p_fields) AS v)
    WHERE s.id = p_id AND s.roll_id = p_roll_id AND s.user_id = owner_id AND s.sync_deleted_at IS NULL
      AND s.sync_revision = p_expected_revision
    RETURNING s.sync_revision INTO new_revision;
  END IF;

  IF new_revision IS NULL THEN RETURN jsonb_build_object('status', 'conflict'); END IF;
  RETURN jsonb_build_object('status', 'saved', 'revision', new_revision);
END;
$$;

-- guarded_roll_delete: as in 15_guarded_deletions.sql, plus the two-factor check.
CREATE OR REPLACE FUNCTION public.guarded_roll_delete(p_id text, p_expected_revision integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  owner_id uuid := auth.uid();
  current_revision integer;
  new_revision integer;
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'Two-factor code required' USING ERRCODE = '42501'; END IF;
  IF p_id IS NULL OR btrim(p_id) = '' OR p_expected_revision IS NULL OR p_expected_revision < 1 THEN
    RAISE EXCEPTION 'Invalid roll deletion arguments' USING ERRCODE = '22023';
  END IF;

  SELECT sync_revision INTO current_revision FROM public.rolls
  WHERE id = p_id AND user_id = owner_id AND sync_deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND OR current_revision <> p_expected_revision THEN
    RETURN jsonb_build_object('status', 'conflict');
  END IF;
  IF EXISTS (SELECT 1 FROM public.shots WHERE roll_id = p_id AND sync_deleted_at IS NULL) THEN
    RETURN jsonb_build_object('status', 'has_frames');
  END IF;

  UPDATE public.rolls SET sync_deleted_at = clock_timestamp()
  WHERE id = p_id RETURNING sync_revision INTO new_revision;
  RETURN jsonb_build_object('status', 'deleted', 'revision', new_revision);
END;
$$;

-- guarded_shot_delete: as in 15_guarded_deletions.sql, plus the two-factor check.
CREATE OR REPLACE FUNCTION public.guarded_shot_delete(p_id text, p_roll_id text, p_expected_revision integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  owner_id uuid := auth.uid();
  new_revision integer;
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'Two-factor code required' USING ERRCODE = '42501'; END IF;
  IF p_id IS NULL OR btrim(p_id) = '' OR p_roll_id IS NULL OR btrim(p_roll_id) = ''
     OR p_expected_revision IS NULL OR p_expected_revision < 1 THEN
    RAISE EXCEPTION 'Invalid frame deletion arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.rolls
  WHERE id = p_roll_id AND user_id = owner_id AND sync_deleted_at IS NULL FOR KEY SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'conflict'); END IF;

  UPDATE public.shots SET sync_deleted_at = clock_timestamp()
  WHERE id = p_id AND roll_id = p_roll_id AND user_id = owner_id
    AND sync_revision = p_expected_revision AND sync_deleted_at IS NULL
  RETURNING sync_revision INTO new_revision;
  IF new_revision IS NULL THEN RETURN jsonb_build_object('status', 'conflict'); END IF;
  RETURN jsonb_build_object('status', 'deleted', 'revision', new_revision);
END;
$$;

-- roll_sync_tombstones: as in 15_guarded_deletions.sql, plus the two-factor check.
CREATE OR REPLACE FUNCTION public.roll_sync_tombstones()
RETURNS TABLE (kind text, id text, roll_id text, revision integer, deleted_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  owner_id uuid := auth.uid();
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'Two-factor code required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT 'roll'::text, r.id, r.id, r.sync_revision, r.sync_deleted_at
    FROM public.rolls r WHERE r.user_id = owner_id AND r.sync_deleted_at IS NOT NULL
    UNION ALL
    SELECT 'frame'::text, s.id, s.roll_id, s.sync_revision, s.sync_deleted_at
    FROM public.shots s WHERE s.user_id = owner_id AND s.sync_deleted_at IS NOT NULL;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
