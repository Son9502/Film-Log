-- Lenses. Gear gets a lens list (owner-only, like cameras); a roll has a default lens and
-- a frame can name a different one (a mid-roll swap). Run after 20_roll_expiry.sql.
-- This replaces guarded_roll_write and guarded_shot_write with versions that accept
-- lens_id. Until it runs, lenses stay on the device and rolls/frames without a lens still
-- sync; a roll or frame with a lens waits on the device. Safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.lenses (
  id      TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name    TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120)
);

ALTER TABLE public.lenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lenses_own" ON public.lenses;
CREATE POLICY "lenses_own"
  ON public.lenses FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Anonymous visitors get nothing, even with a guessed id.
REVOKE ALL ON public.lenses FROM anon;

-- A lens id, like camera_id, is a plain reference: deleting a lens leaves rolls and frames
-- pointing at it, and the app shows them as "Deleted lens".
ALTER TABLE public.rolls ADD COLUMN IF NOT EXISTS lens_id TEXT;
ALTER TABLE public.shots ADD COLUMN IF NOT EXISTS lens_id TEXT;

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

COMMIT;

NOTIFY pgrst, 'reload schema';
