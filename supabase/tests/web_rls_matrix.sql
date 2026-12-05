-- Access matrix for the web_ data model. Runs the same way on PGlite and on
-- the live database (through the Management API, as the postgres role).
--
-- It creates throw-away users, modules (exam numbers 91+), subscriptions and
-- grants, then for each launch state and each user switches to that user's
-- role and records what they can see and do. It ends by raising an exception
-- that carries the results, so the whole transaction is rolled back: nothing
-- it created stays in the database. The caller (web_rls_matrix.mjs) checks
-- the results against the rules.
do $matrix$
declare
  users jsonb := '[
    {"k":"unverified",        "n":1,  "confirmed":false, "tester":true},
    {"k":"free_tester",       "n":2,  "confirmed":true,  "tester":true},
    {"k":"free_public",       "n":3,  "confirmed":true,  "tester":false},
    {"k":"sub_b2_tester",     "n":4,  "confirmed":true,  "tester":true},
    {"k":"sub_b2_public",     "n":5,  "confirmed":true,  "tester":false},
    {"k":"sub_all",           "n":6,  "confirmed":true,  "tester":true},
    {"k":"trialing",          "n":7,  "confirmed":true,  "tester":true},
    {"k":"expired",           "n":8,  "confirmed":true,  "tester":true},
    {"k":"past_due_grace",    "n":9,  "confirmed":true,  "tester":true},
    {"k":"past_due_over",     "n":10, "confirmed":true,  "tester":true},
    {"k":"cancel_scheduled",  "n":11, "confirmed":true,  "tester":true},
    {"k":"paused",            "n":12, "confirmed":true,  "tester":true},
    {"k":"manual_b2",         "n":13, "confirmed":true,  "tester":true},
    {"k":"manual_expired",    "n":14, "confirmed":true,  "tester":true},
    {"k":"manual_c1",         "n":15, "confirmed":true,  "tester":true},
    {"k":"goethe_all",        "n":16, "confirmed":true,  "tester":false},
    {"k":"active_in_leeway",  "n":17, "confirmed":true,  "tester":true},
    {"k":"active_stale",      "n":18, "confirmed":true,  "tester":true}
  ]';
  u jsonb;
  uid uuid;
  other_uid uuid := 'ffffffff-0000-4000-8000-0000000000ff';
  res jsonb := '{}'::jsonb;
  obs jsonb;
  phase_launched boolean;
  m_free uuid; m_free2 uuid; m_locked uuid; m_unpub uuid; m_c1 uuid;
  att uuid;
  n int;
  arr jsonb;
  st text;
begin
  -- ------------------------------------------------------------ fixtures
  for u in select * from jsonb_array_elements(users) loop
    uid := ('ffffffff-0000-4000-8000-' || lpad((u->>'n'), 12, '0'))::uuid;
    insert into auth.users (id, email, email_confirmed_at, aud, role)
    values (uid, 'rls-' || (u->>'k') || '@example.invalid',
            case when (u->>'confirmed')::boolean then now() end, 'authenticated', 'authenticated');
    if (u->>'tester')::boolean then
      insert into public.web_testers (email, note) values ('rls-' || (u->>'k') || '@example.invalid', 'rls matrix');
    end if;
  end loop;
  insert into auth.users (id, email, email_confirmed_at, aud, role)
  values (other_uid, 'rls-other@example.invalid', now(), 'authenticated', 'authenticated');

  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('goethe', 'b2', 91, 'lesen', true, true, '{"tasks":"free lesen"}') returning id into m_free;
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('goethe', 'b2', 91, 'hoeren', true, true, '{"tasks":"free hoeren"}') returning id into m_free2;
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('goethe', 'b2', 91, 'schreiben', false, true, '{"tasks":"paid"}') returning id into m_locked;
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('goethe', 'b2', 92, 'lesen', true, false, '{"tasks":"unpublished"}') returning id into m_unpub;
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('goethe', 'c1', 91, 'lesen', false, true, '{"tasks":"c1"}') returning id into m_c1;
  insert into public.web_solutions (module_id, solutions)
  select id, '{"answers":["secret"]}' from public.web_exam_modules where exam_number >= 91;

  -- Content with an answer key at the top level is refused.
  begin
    insert into public.web_exam_modules (provider, level, exam_number, module, content)
    values ('goethe', 'b2', 93, 'lesen', '{"answers":[1]}');
    res := res || '{"guard_content_answers":"accepted"}';
  exception when check_violation then
    res := res || '{"guard_content_answers":"rejected"}';
  end;

  insert into public.web_subscriptions (user_id, paddle_subscription_id, product, status, current_period_end, scheduled_cancel_at, past_due_since, grace_until)
  values
    ('ffffffff-0000-4000-8000-000000000004', 'rls_sub_4',  'goethe_b2', 'active',   now() + interval '20 days', null, null, null),
    ('ffffffff-0000-4000-8000-000000000005', 'rls_sub_5',  'goethe_b2', 'active',   now() + interval '20 days', null, null, null),
    ('ffffffff-0000-4000-8000-000000000006', 'rls_sub_6',  'all',       'active',   now() + interval '20 days', null, null, null),
    ('ffffffff-0000-4000-8000-000000000007', 'rls_sub_7',  'goethe_b2', 'trialing', now() + interval '5 days',  null, null, null),
    ('ffffffff-0000-4000-8000-000000000008', 'rls_sub_8',  'goethe_b2', 'canceled', now() - interval '2 days',  now() - interval '2 days', null, null),
    ('ffffffff-0000-4000-8000-000000000009', 'rls_sub_9',  'goethe_b2', 'past_due', now() - interval '1 day',   null, now() - interval '1 day', now() + interval '6 days'),
    ('ffffffff-0000-4000-8000-000000000010', 'rls_sub_10', 'goethe_b2', 'past_due', now() - interval '9 days',  null, now() - interval '9 days', now() - interval '2 days'),
    ('ffffffff-0000-4000-8000-000000000011', 'rls_sub_11', 'goethe_b2', 'canceled', now() + interval '3 days',  now() + interval '3 days', null, null),
    ('ffffffff-0000-4000-8000-000000000012', 'rls_sub_12', 'goethe_b2', 'paused',   now() + interval '3 days',  null, null, null),
    ('ffffffff-0000-4000-8000-000000000016', 'rls_sub_16', 'goethe_all','active',   now() + interval '20 days', null, null, null),
    ('ffffffff-0000-4000-8000-000000000017', 'rls_sub_17', 'goethe_b2', 'active',   now() - interval '1 day',   null, null, null),
    ('ffffffff-0000-4000-8000-000000000018', 'rls_sub_18', 'goethe_b2', 'active',   now() - interval '4 days',  null, null, null),
    (other_uid,                              'rls_sub_ff', 'all',       'active',   now() + interval '20 days', null, null, null);

  -- Grants by email, before/without a user id (the trigger fills it in).
  insert into public.web_manual_grants (email, product, expires_at, note) values
    ('rls-manual_b2@example.invalid',      'goethe_b2', now() + interval '10 days', 'rls matrix'),
    ('rls-manual_expired@example.invalid', 'goethe_b2', now() - interval '1 day',   'rls matrix'),
    ('rls-manual_c1@example.invalid',      'goethe_c1', null,                       'rls matrix');
  select count(*) into n from public.web_manual_grants where note = 'rls matrix' and user_id is not null;
  res := res || jsonb_build_object('grant_user_ids_filled', n);

  insert into public.web_usage (user_id, day, evaluations) values
    ('ffffffff-0000-4000-8000-000000000002', current_date, 1),
    (other_uid, current_date, 5);
  insert into public.web_attempts (user_id, module_id, answers) values (other_uid, m_free, '{"x":1}');
  -- A scored attempt from when the 'expired' user still had access.
  insert into public.web_attempts (user_id, module_id, answers, status, score, submitted_at)
  values ('ffffffff-0000-4000-8000-000000000008', m_locked, '{"q":"old"}', 'scored', 42, now() - interval '30 days');

  -- ------------------------------------------------------------ anonymous
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  obs := '{}'::jsonb;
  begin select count(*) into n from public.web_exam_modules; obs := obs || jsonb_build_object('modules', n);
  exception when others then obs := obs || jsonb_build_object('modules', sqlstate); end;
  begin perform * from public.web_catalog(); obs := obs || '{"catalog":"ok"}';
  exception when others then obs := obs || jsonb_build_object('catalog', sqlstate); end;
  begin select count(*) into n from public.web_solutions; obs := obs || jsonb_build_object('solutions', n);
  exception when others then obs := obs || jsonb_build_object('solutions', sqlstate); end;
  begin select count(*) into n from public.web_attempts; obs := obs || jsonb_build_object('attempts', n);
  exception when others then obs := obs || jsonb_build_object('attempts', sqlstate); end;
  begin select count(*) into n from public.web_subscriptions; obs := obs || jsonb_build_object('subscriptions', n);
  exception when others then obs := obs || jsonb_build_object('subscriptions', sqlstate); end;
  execute 'reset role';
  res := res || jsonb_build_object('anon', obs);

  -- ------------------------------------------------------------ each user × launch state
  foreach phase_launched in array array[false, true] loop
    update public.web_config set value = to_jsonb(phase_launched) where key = 'launched';
    for u in select * from jsonb_array_elements(users) loop
      uid := ('ffffffff-0000-4000-8000-' || lpad((u->>'n'), 12, '0'))::uuid;
      obs := '{}'::jsonb;
      begin  -- everything this user does is undone at the end of the block
        perform set_config('request.jwt.claims',
          json_build_object('sub', uid, 'role', 'authenticated')::text, true);
        execute 'set local role authenticated';

        select coalesce(jsonb_agg(level || ':' || exam_number || ':' || module order by level, exam_number, module), '[]')
          into arr from public.web_exam_modules where exam_number >= 91;
        obs := obs || jsonb_build_object('modules', arr);

        select coalesce(jsonb_agg(c.level || ':' || c.exam_number || ':' || c.module || case when c.locked then ':locked' else '' end
                                  order by c.level, c.exam_number, c.module), '[]')
          into arr from public.web_catalog() c where c.exam_number >= 91;
        obs := obs || jsonb_build_object('catalog', arr);

        begin select count(*) into n from public.web_solutions; obs := obs || jsonb_build_object('solutions', n);
        exception when others then obs := obs || jsonb_build_object('solutions', sqlstate); end;
        begin select count(*) into n from public.web_manual_grants; obs := obs || jsonb_build_object('grants', n);
        exception when others then obs := obs || jsonb_build_object('grants', sqlstate); end;
        begin select count(*) into n from public.web_webhook_events; obs := obs || jsonb_build_object('webhooks', n);
        exception when others then obs := obs || jsonb_build_object('webhooks', sqlstate); end;
        begin perform public.web_has_access(uid, 'goethe', 'b2'); obs := obs || '{"has_access_direct":"ok"}';
        exception when others then obs := obs || jsonb_build_object('has_access_direct', sqlstate); end;

        select count(*) into n from public.web_subscriptions where user_id <> uid;
        obs := obs || jsonb_build_object('subs_others', n);
        select count(*) into n from public.web_subscriptions where user_id = uid;
        obs := obs || jsonb_build_object('subs_own', n);
        select count(*) into n from public.web_usage where user_id <> uid;
        obs := obs || jsonb_build_object('usage_others', n);
        select count(*) into n from public.web_attempts where user_id <> uid;
        obs := obs || jsonb_build_object('attempts_others', n);
        select count(*) into n from public.web_attempts where user_id = uid and score is not null;
        obs := obs || jsonb_build_object('own_scored_attempts', n);
        update public.web_attempts set answers = '{"q":"changed"}' where user_id = uid and status = 'scored';
        get diagnostics n = row_count;
        obs := obs || jsonb_build_object('edit_scored_attempt', n);

        -- Start an attempt on a free module.
        att := null;
        begin
          insert into public.web_attempts (module_id, answers) values (m_free, '{"q1":"a"}') returning id into att;
          obs := obs || '{"attempt_free":"ok"}';
        exception when others then obs := obs || jsonb_build_object('attempt_free', sqlstate); end;

        if att is not null then
          begin
            insert into public.web_attempts (module_id) values (m_free);
            obs := obs || '{"second_in_progress":"ok"}';
          exception when others then obs := obs || jsonb_build_object('second_in_progress', sqlstate); end;

          update public.web_attempts set answers = '{"q1":"b"}' where id = att;
          get diagnostics n = row_count;
          obs := obs || jsonb_build_object('update_answers', n);

          begin update public.web_attempts set score = 100 where id = att; obs := obs || '{"write_score":"ok"}';
          exception when others then obs := obs || jsonb_build_object('write_score', sqlstate); end;
          begin update public.web_attempts set status = 'scored' where id = att; obs := obs || '{"write_status":"ok"}';
          exception when others then obs := obs || jsonb_build_object('write_status', sqlstate); end;
          begin update public.web_attempts set started_at = now() - interval '1 hour' where id = att; obs := obs || '{"write_started_at":"ok"}';
          exception when others then obs := obs || jsonb_build_object('write_started_at', sqlstate); end;
          begin update public.web_attempts set user_id = other_uid where id = att; obs := obs || '{"write_user_id":"ok"}';
          exception when others then obs := obs || jsonb_build_object('write_user_id', sqlstate); end;
        end if;

        begin
          insert into public.web_attempts (module_id, status, score) values (m_locked, 'scored', 100);
          obs := obs || '{"insert_with_score":"ok"}';
        exception when others then obs := obs || jsonb_build_object('insert_with_score', sqlstate); end;

        begin
          insert into public.web_attempts (module_id) values (m_locked);
          obs := obs || '{"attempt_locked":"ok"}';
        exception when others then obs := obs || jsonb_build_object('attempt_locked', sqlstate); end;

        begin
          insert into public.web_attempts (module_id) values (m_unpub);
          obs := obs || '{"attempt_unpublished":"ok"}';
        exception when others then obs := obs || jsonb_build_object('attempt_unpublished', sqlstate); end;

        raise exception using errcode = 'WMUND', message = 'undo user';
      exception when sqlstate 'WMUND' then
        null;  -- this user's changes are rolled back; obs keeps the results
      end;
      execute 'reset role';
      res := res || jsonb_build_object((case when phase_launched then 'launched:' else 'prelaunch:' end) || (u->>'k'), obs);
    end loop;
  end loop;

  raise exception using errcode = 'WMRES', message = 'MATRIX_RESULT ' || res::text;
end
$matrix$;
