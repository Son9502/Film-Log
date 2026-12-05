-- Projects: private collections of frames from any rolls (like an album). Owner-only, like
-- lenses. A project is either hand-picked (shot_ids, in the owner's order) or "smart"
-- (a saved frame search in `smart`). Frame ids are plain references: deleting a frame or
-- roll leaves its id here, and the app skips it. Safe to re-run.
-- Until this runs, projects stay on the device and are uploaded at the next sync.

BEGIN;

CREATE TABLE IF NOT EXISTS public.projects (
  id             TEXT PRIMARY KEY,
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title          TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  blurb          TEXT CHECK (blurb IS NULL OR length(blurb) <= 2000),
  shot_ids       TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(shot_ids) <= 2000),
  cover_shot_id  TEXT,
  smart          JSONB CHECK (smart IS NULL OR (jsonb_typeof(smart) = 'object' AND length(smart::text) <= 1000)),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS projects_user_id_idx ON public.projects (user_id);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "projects_own" ON public.projects;
CREATE POLICY "projects_own"
  ON public.projects FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Anonymous visitors get nothing. Publishing a project (later) goes through a view of
-- chosen fields, never by opening this table.
REVOKE ALL ON public.projects FROM anon;

COMMIT;
