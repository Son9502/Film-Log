-- Film advisor: counts each user's questions per day so the film-advisor Edge Function can
-- enforce a daily limit (the API costs money per question). Users can read their own count;
-- only the server (service role) can add to it. Safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.advisor_usage (
  user_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day       DATE NOT NULL,
  questions INTEGER NOT NULL DEFAULT 0 CHECK (questions >= 0),
  PRIMARY KEY (user_id, day)
);

ALTER TABLE public.advisor_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "advisor_usage_read_own" ON public.advisor_usage;
CREATE POLICY "advisor_usage_read_own"
  ON public.advisor_usage FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Nobody but the server writes counts.
REVOKE ALL ON public.advisor_usage FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.advisor_usage FROM authenticated;

-- Takes one question from today's allowance (UTC day). Returns how many are left, or -1
-- when the limit is already reached (nothing is counted then). Atomic, so two questions
-- sent at once can't both slip past the limit.
CREATE OR REPLACE FUNCTION public.advisor_take_question(p_user uuid, p_limit integer)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  used integer;
BEGIN
  IF p_user IS NULL OR p_limit IS NULL OR p_limit < 1 THEN
    RAISE EXCEPTION 'Invalid arguments' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.advisor_usage AS u (user_id, day, questions)
  VALUES (p_user, (now() AT TIME ZONE 'utc')::date, 1)
  ON CONFLICT (user_id, day) DO UPDATE
    SET questions = u.questions + 1
    WHERE u.questions < p_limit
  RETURNING questions INTO used;
  IF used IS NULL THEN RETURN -1; END IF;  -- the WHERE refused: limit reached
  RETURN p_limit - used;
END;
$$;

-- Only the Edge Function (service role) may call it; signed-in users can't top themselves up.
REVOKE ALL ON FUNCTION public.advisor_take_question(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advisor_take_question(uuid, integer) TO service_role;

-- Gives a question back when the AI call failed, so errors don't use up the allowance.
CREATE OR REPLACE FUNCTION public.advisor_refund_question(p_user uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  UPDATE public.advisor_usage SET questions = greatest(questions - 1, 0)
  WHERE user_id = p_user AND day = (now() AT TIME ZONE 'utc')::date;
$$;
REVOKE ALL ON FUNCTION public.advisor_refund_question(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advisor_refund_question(uuid) TO service_role;

COMMIT;
