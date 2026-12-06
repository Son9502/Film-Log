-- Public pages: a project published at a random link that anyone can open (and a QR code
-- for it). The row is a snapshot of only the fields chosen for visitors: frame numbers,
-- film, camera, lens, ISO, shutter, aperture and the scan's storage path. Never GPS,
-- notes, places, lab details or prices. Visitors never read this table: the public-page
-- Edge Function serves published pages with short-lived image links. Safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.public_pages (
  id               TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]{10,32}$'),  -- the random link
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id       TEXT NOT NULL,
  title            TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  blurb            TEXT CHECK (blurb IS NULL OR length(blurb) <= 2000),
  frames           JSONB NOT NULL DEFAULT '[]'
                   CHECK (jsonb_typeof(frames) = 'array' AND jsonb_array_length(frames) <= 500),
  allow_downloads  BOOLEAN NOT NULL DEFAULT false,
  published        BOOLEAN NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One live page per project; "New link" replaces the row (old links then show "no longer shared").
CREATE UNIQUE INDEX IF NOT EXISTS public_pages_one_per_project ON public.public_pages (user_id, project_id);

ALTER TABLE public.public_pages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_pages_own" ON public.public_pages;
CREATE POLICY "public_pages_own"
  ON public.public_pages FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Visitors get nothing directly; the Edge Function reads published rows with the service role.
REVOKE ALL ON public.public_pages FROM anon;

-- With two-factor on (supabase/27), password-only sessions can't publish either.
DO $$
BEGIN
  IF to_regprocedure('public.mfa_ok()') IS NOT NULL THEN
    DROP POLICY IF EXISTS require_two_factor ON public.public_pages;
    CREATE POLICY require_two_factor ON public.public_pages AS RESTRICTIVE FOR ALL TO authenticated
      USING (public.mfa_ok()) WITH CHECK (public.mfa_ok());
  END IF;
END
$$;

-- Reports from visitors ("Report this page"). Written only by the Edge Function; read them
-- in the Table Editor. No visitor details are kept.
CREATE TABLE IF NOT EXISTS public.page_reports (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id     TEXT NOT NULL,
  reason      TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_reports_page_idx ON public.page_reports (page_id, created_at);
ALTER TABLE public.page_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.page_reports FROM anon, authenticated;

COMMIT;
