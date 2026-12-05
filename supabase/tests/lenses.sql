-- Disposable database only, after migrations 13-15, 20 and 22. Requires two fixture users.
-- Checks that lenses are private to their owner, and that rolls and frames accept lens_id.
-- One block, so it works however the SQL Editor splits or highlights the script.
BEGIN;

DO $$
DECLARE
  v_owner uuid;
  v_other uuid;
  v_lens text := 'lens-test-' || md5(random()::text || clock_timestamp()::text);
  v_roll text := 'lens-roll-' || md5(random()::text || clock_timestamp()::text);
  v_shot text := 'lens-shot-' || md5(random()::text || clock_timestamp()::text);
  result jsonb;
  n integer;
BEGIN
  -- Read the fixture users before dropping to the app's role (it can't see auth.users).
  SELECT id INTO v_owner FROM auth.users ORDER BY id LIMIT 1;
  SELECT id INTO v_other FROM auth.users ORDER BY id OFFSET 1 LIMIT 1;
  IF v_owner IS NULL OR v_other IS NULL THEN
    RAISE EXCEPTION 'Lens tests require two fixture users';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  SET LOCAL ROLE authenticated;

  -- The owner can add and read a lens.
  INSERT INTO public.lenses (id, user_id, name) VALUES (v_lens, v_owner, 'Nikkor 50mm f/1.4');
  SELECT count(*) INTO n FROM public.lenses WHERE id = v_lens;
  IF n <> 1 THEN RAISE EXCEPTION 'Owner should read their lens, got % rows', n; END IF;

  -- A lens can't be added for someone else.
  BEGIN
    INSERT INTO public.lenses (id, user_id, name) VALUES (v_lens || '-other', v_other, 'Planted');
    RAISE EXCEPTION 'Inserted a lens for another user';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Rolls and frames accept a lens through the guarded writes.
  result := public.guarded_roll_write(v_roll, NULL, jsonb_build_object(
    'name', 'lens roll', 'film_stock_id', 'stock', 'camera_id', 'camera', 'lens_id', v_lens, 'iso', '400',
    'frame_count', 36, 'status', 'Shooting', 'loaded_at', '2026-01-01',
    'created_at', '2026-01-01T00:00:00.000Z', 'updated_at', '2026-01-01T00:00:00.000Z'));
  IF result <> '{"status":"saved","revision":1}'::jsonb THEN RAISE EXCEPTION 'Roll with lens: %', result; END IF;
  result := public.guarded_shot_write(v_shot, v_roll, NULL, jsonb_build_object('frame', 1, 'lens_id', v_lens || '-28'));
  IF result <> '{"status":"saved","revision":1}'::jsonb THEN RAISE EXCEPTION 'Frame with lens: %', result; END IF;
  result := public.guarded_roll_write(v_roll, 1, '{"lens_id":null}');
  IF result <> '{"status":"saved","revision":2}'::jsonb THEN RAISE EXCEPTION 'Clear roll lens: %', result; END IF;

  SELECT count(*) INTO n FROM public.shots WHERE id = v_shot AND lens_id = v_lens || '-28';
  IF n <> 1 THEN RAISE EXCEPTION 'Frame lens was not saved'; END IF;
  SELECT count(*) INTO n FROM public.rolls WHERE id = v_roll AND lens_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'Roll lens was not cleared'; END IF;

  -- Another user can't see, change or delete the lens.
  PERFORM set_config('request.jwt.claim.sub', v_other::text, true);
  SELECT count(*) INTO n FROM public.lenses WHERE id = v_lens;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user read a lens'; END IF;
  UPDATE public.lenses SET name = 'changed' WHERE id = v_lens;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user renamed a lens'; END IF;
  DELETE FROM public.lenses WHERE id = v_lens;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user deleted a lens'; END IF;

  RESET ROLE;
  SELECT count(*) INTO n FROM public.lenses WHERE id = v_lens AND name = 'Nikkor 50mm f/1.4';
  IF n <> 1 THEN RAISE EXCEPTION 'The lens changed under another user'; END IF;
  IF has_table_privilege('anon', 'public.lenses', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous role can read lenses';
  END IF;

  RAISE NOTICE 'Lens tests passed';
END;
$$;

ROLLBACK;
