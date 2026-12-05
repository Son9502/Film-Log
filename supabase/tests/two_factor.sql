-- Disposable database only, after migrations 13-15, 20, 22 and 27. Requires one fixture user
-- without two-factor. Checks that turning two-factor on hides data from password-only
-- sessions and that the sync functions refuse them, and that passing it restores access.
BEGIN;

DO $$
DECLARE
  v_user uuid;
  v_roll text := 'mfa-roll-' || md5(random()::text || clock_timestamp()::text);
  n integer;
  result jsonb;
BEGIN
  SELECT u.id INTO v_user FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status = 'verified')
  ORDER BY u.id LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Two-factor tests require a user without two-factor'; END IF;

  -- A password-only session (aal1) for a user without two-factor: everything works.
  PERFORM set_config('request.jwt.claim.sub', v_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SET LOCAL ROLE authenticated;
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'mfa_ok should be true without two-factor'; END IF;
  result := public.guarded_roll_write(v_roll, NULL, jsonb_build_object(
    'name', 'mfa roll', 'film_stock_id', 'stock', 'camera_id', 'camera', 'iso', '400',
    'frame_count', 36, 'status', 'Shooting', 'loaded_at', '2026-01-01',
    'created_at', '2026-01-01T00:00:00.000Z', 'updated_at', '2026-01-01T00:00:00.000Z'));
  IF result ->> 'status' <> 'saved' THEN RAISE EXCEPTION 'Roll write without two-factor: %', result; END IF;
  RESET ROLE;

  -- Turn two-factor on for them.
  INSERT INTO auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
  VALUES (gen_random_uuid(), v_user, 'test-' || md5(random()::text), 'totp', 'verified', now(), now(), 'TESTSECRET');

  -- Same password-only session: data hidden, writes and sync refused.
  SET LOCAL ROLE authenticated;
  IF public.mfa_ok() THEN RAISE EXCEPTION 'mfa_ok should be false for aal1 once two-factor is on'; END IF;
  SELECT count(*) INTO n FROM public.rolls WHERE id = v_roll;
  IF n <> 0 THEN RAISE EXCEPTION 'A password-only session read a roll'; END IF;
  BEGIN
    PERFORM public.guarded_roll_write(v_roll, 1, '{"name":"changed"}');
    RAISE EXCEPTION 'A password-only session wrote a roll';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM * FROM public.roll_sync_tombstones();
    RAISE EXCEPTION 'A password-only session read tombstones';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- After the code (aal2): access is back.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'mfa_ok should be true for aal2'; END IF;
  SELECT count(*) INTO n FROM public.rolls WHERE id = v_roll;
  IF n <> 1 THEN RAISE EXCEPTION 'aal2 session should read the roll'; END IF;
  result := public.guarded_roll_write(v_roll, 1, '{"name":"changed"}');
  IF result ->> 'status' <> 'saved' THEN RAISE EXCEPTION 'aal2 roll write: %', result; END IF;
  RESET ROLE;

  RAISE NOTICE 'Two-factor tests passed';
END;
$$;

ROLLBACK;
