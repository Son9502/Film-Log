-- Lenses and cameras: the cameras a lens is used with (lens pickers offer those lenses
-- first), and a camera's usual or built-in lens (new rolls on it start with that lens).
-- Run after 22_lenses.sql. Until it runs, these details stay on the device; everything
-- else about cameras and lenses keeps syncing. Safe to re-run.
--
-- Both are plain references, like camera_id and lens_id elsewhere: deleting a camera or
-- lens leaves them pointing at it, and the app ignores ids it doesn't know. The tables'
-- owner-only access rules are unchanged.

BEGIN;

ALTER TABLE public.lenses ADD COLUMN IF NOT EXISTS camera_ids TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.cameras ADD COLUMN IF NOT EXISTS lens_id TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lenses_camera_ids_size') THEN
    ALTER TABLE public.lenses ADD CONSTRAINT lenses_camera_ids_size CHECK (cardinality(camera_ids) <= 50);
  END IF;
END
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
