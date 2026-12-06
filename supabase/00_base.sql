-- The base schema: the first five tables, their row-level security, and the private
-- `scans` bucket. Run this first on a new project, then 01, 02, … in order (docs/documents/SETUP.md).
-- It used to live as SQL blocks in SETUP.md (docs/documents/); it's a script now so CI can build a database
-- from nothing and run supabase/tests. Safe to re-run: it only creates what's missing.
-- (Later scripts add columns, guarded writes, cascades and tighter policies.)

BEGIN;

CREATE TABLE IF NOT EXISTS public.rolls (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  name text,
  film_stock_id text NOT NULL,
  camera_id text NOT NULL,
  iso text NOT NULL,
  frame_count integer NOT NULL,
  status text NOT NULL,
  loaded_at text NOT NULL,
  lab_at text,
  developed_at text,
  notes text,
  location_label text,
  developer text,
  dilution text,
  dev_time text,
  dev_temp text,
  push_pull text,
  fixer text,
  photo_flo boolean,
  created_at text NOT NULL,
  updated_at text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.shots (
  id text PRIMARY KEY,
  roll_id text REFERENCES public.rolls NOT NULL,
  user_id uuid REFERENCES auth.users NOT NULL,
  frame integer NOT NULL,
  shutter text,
  aperture text,
  lighting text,
  subject text,
  notes text,
  location_label text,
  latitude double precision,
  longitude double precision,
  scan_uri text,
  "timestamp" text,
  flash boolean,
  filter text,
  weather text,
  rating integer,
  tags text
);

CREATE TABLE IF NOT EXISTS public.cameras (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.film_stocks (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  name text NOT NULL,
  iso integer NOT NULL
);

CREATE TABLE IF NOT EXISTS public.location_journals (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  location_label text NOT NULL,
  body text,
  latitude double precision,
  longitude double precision,
  created_at text NOT NULL,
  updated_at text NOT NULL
);

-- Owner-only access (01_walks.sql sets up the walk tables and their policies).
ALTER TABLE public.rolls             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shots             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cameras           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.film_stocks       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_journals ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['rolls', 'shots', 'cameras', 'film_stocks', 'location_journals'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'own rows') THEN
      EXECUTE format('CREATE POLICY "own rows" ON public.%I FOR ALL USING (auth.uid() = user_id)', t);
    END IF;
  END LOOP;
END
$$;

-- The private scans bucket (21_privacy_and_scans.sql sets its limits and the full policy set).
INSERT INTO storage.buckets (id, name, public)
VALUES ('scans', 'scans', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "upload own scans" ON storage.objects;
CREATE POLICY "upload own scans" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'scans' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "read own scans" ON storage.objects;
CREATE POLICY "read own scans" ON storage.objects
  FOR SELECT USING (bucket_id = 'scans' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "delete own scans" ON storage.objects;
CREATE POLICY "delete own scans" ON storage.objects
  FOR DELETE USING (bucket_id = 'scans' AND auth.uid()::text = (storage.foldername(name))[1]);

COMMIT;
