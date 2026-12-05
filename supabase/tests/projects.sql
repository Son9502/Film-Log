-- Disposable database only, after migration 25. Requires two fixture users.
-- Checks that projects are private to their owner and that the limits hold.
BEGIN;

DO $$
DECLARE
  v_owner uuid;
  v_other uuid;
  v_id text := 'project-test-' || md5(random()::text || clock_timestamp()::text);
  n integer;
BEGIN
  SELECT id INTO v_owner FROM auth.users ORDER BY id LIMIT 1;
  SELECT id INTO v_other FROM auth.users ORDER BY id OFFSET 1 LIMIT 1;
  IF v_owner IS NULL OR v_other IS NULL THEN RAISE EXCEPTION 'Project tests require two fixture users'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.projects (id, user_id, title, shot_ids) VALUES (v_id, v_owner, 'Lisbon', ARRAY['a', 'b']);
  SELECT count(*) INTO n FROM public.projects WHERE id = v_id;
  IF n <> 1 THEN RAISE EXCEPTION 'Owner should read their project'; END IF;

  BEGIN
    INSERT INTO public.projects (id, user_id, title) VALUES (v_id || '-x', v_other, 'Planted');
    RAISE EXCEPTION 'Inserted a project for another user';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.projects (id, user_id, title) VALUES (v_id || '-blank', v_owner, '   ');
    RAISE EXCEPTION 'Saved a project with a blank title';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.projects (id, user_id, title, smart) VALUES (v_id || '-smart', v_owner, 'Bad', '"text"');
    RAISE EXCEPTION 'Saved a smart query that is not an object';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', v_other::text, true);
  SELECT count(*) INTO n FROM public.projects WHERE id = v_id;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user read a project'; END IF;
  UPDATE public.projects SET title = 'changed' WHERE id = v_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user renamed a project'; END IF;
  DELETE FROM public.projects WHERE id = v_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user deleted a project'; END IF;

  RESET ROLE;
  IF has_table_privilege('anon', 'public.projects', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous role can read projects';
  END IF;

  RAISE NOTICE 'Project tests passed';
END;
$$;

ROLLBACK;
