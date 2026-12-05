-- Disposable database only, after migration 26. Requires one fixture user.
-- Checks the daily limit, refunds, and that signed-in users can't change their own count.
BEGIN;

DO $$
DECLARE
  v_user uuid;
  left_ integer;
  n integer;
BEGIN
  SELECT id INTO v_user FROM auth.users ORDER BY id LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Advisor tests require a fixture user'; END IF;
  DELETE FROM public.advisor_usage WHERE user_id = v_user;

  -- As the server: three questions allowed, the fourth refused.
  left_ := public.advisor_take_question(v_user, 3); IF left_ <> 2 THEN RAISE EXCEPTION 'first: %', left_; END IF;
  left_ := public.advisor_take_question(v_user, 3); IF left_ <> 1 THEN RAISE EXCEPTION 'second: %', left_; END IF;
  left_ := public.advisor_take_question(v_user, 3); IF left_ <> 0 THEN RAISE EXCEPTION 'third: %', left_; END IF;
  left_ := public.advisor_take_question(v_user, 3); IF left_ <> -1 THEN RAISE EXCEPTION 'over the limit: %', left_; END IF;
  SELECT questions INTO n FROM public.advisor_usage WHERE user_id = v_user;
  IF n <> 3 THEN RAISE EXCEPTION 'A refused question was counted: %', n; END IF;

  -- A failed call gives one back.
  PERFORM public.advisor_refund_question(v_user);
  left_ := public.advisor_take_question(v_user, 3); IF left_ <> 0 THEN RAISE EXCEPTION 'after refund: %', left_; END IF;

  -- Signed in as the user: can read the count, can't change it or call the functions.
  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.advisor_usage WHERE user_id = v_user;
  IF n <> 1 THEN RAISE EXCEPTION 'User should read their own count'; END IF;
  BEGIN
    UPDATE public.advisor_usage SET questions = 0 WHERE user_id = v_user;
    RAISE EXCEPTION 'User reset their own count';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.advisor_take_question(v_user, 1000);
    RAISE EXCEPTION 'User called advisor_take_question';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RESET ROLE;

  RAISE NOTICE 'Advisor tests passed';
END;
$$;

ROLLBACK;
