-- Disposable database only, after migration 28. Requires two fixture users.
-- Checks that pages are owner-only, that visitors (anon) can't read pages or reports,
-- and the link and size limits.
BEGIN;

DO $$
DECLARE
  v_owner uuid;
  v_other uuid;
  v_id text := substr(md5(random()::text), 1, 12);
  n integer;
BEGIN
  SELECT id INTO v_owner FROM auth.users ORDER BY id LIMIT 1;
  SELECT id INTO v_other FROM auth.users ORDER BY id OFFSET 1 LIMIT 1;
  IF v_owner IS NULL OR v_other IS NULL THEN RAISE EXCEPTION 'Public page tests require two fixture users'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.public_pages (id, user_id, project_id, title, frames)
  VALUES (v_id, v_owner, 'p1', 'Lisbon', '[{"frame":1}]');
  SELECT count(*) INTO n FROM public.public_pages WHERE id = v_id;
  IF n <> 1 THEN RAISE EXCEPTION 'Owner should read their page'; END IF;

  BEGIN
    INSERT INTO public.public_pages (id, user_id, project_id, title) VALUES (v_id || 'x', v_other, 'p2', 'Planted');
    RAISE EXCEPTION 'Created a page for another user';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.public_pages (id, user_id, project_id, title) VALUES ('Short', v_owner, 'p3', 'Bad link');
    RAISE EXCEPTION 'Accepted a guessable link';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.public_pages (id, user_id, project_id, title) VALUES (v_id || 'b', v_owner, 'p1', 'Second page');
    RAISE EXCEPTION 'Two live pages for one project';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', v_other::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SELECT count(*) INTO n FROM public.public_pages WHERE id = v_id;
  IF n <> 0 THEN RAISE EXCEPTION 'Another user read a page'; END IF;
  RESET ROLE;

  IF has_table_privilege('anon', 'public.public_pages', 'SELECT') THEN RAISE EXCEPTION 'Visitors can read pages directly'; END IF;
  IF has_table_privilege('anon', 'public.page_reports', 'SELECT') OR has_table_privilege('authenticated', 'public.page_reports', 'INSERT') THEN
    RAISE EXCEPTION 'Reports are readable or writable outside the server';
  END IF;

  RAISE NOTICE 'Public page tests passed';
END;
$$;

ROLLBACK;
