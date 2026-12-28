begin;

select extensions.plan(66);

insert into public.ppas (id, name, normalized_name, state, lga, category, status) values
  ('00000000-0000-0000-0000-000000000001', 'Visible PPA', 'visible ppa', 'Test State', 'Visible LGA', 'school', 'visible'),
  ('00000000-0000-0000-0000-000000000002', 'Hidden PPA', 'hidden ppa', 'Test State', 'Hidden LGA', 'school', 'hidden');

insert into public.reviews (id, ppa_id, rating, body, status, ip_hash, delete_token_hash, display_name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 5, 'Visible review', 'visible', 'test-review-ip-1', 'test-review-token-1', 'Visible Review One'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 4, 'Hidden review', 'hidden', 'test-review-ip-2', 'test-review-token-2', 'Hidden Review Two'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 3, 'Review under hidden PPA', 'visible', 'test-review-ip-3', 'test-review-token-3', 'Hidden Parent Review');

insert into public.questions (id, ppa_id, body, status, ip_hash, delete_token_hash, display_name) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Visible question', 'visible', 'test-question-ip-1', 'test-question-token-1', 'Visible Question One'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Hidden question', 'hidden', 'test-question-ip-2', 'test-question-token-2', 'Hidden Question Two'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'Question under hidden PPA', 'visible', 'test-question-ip-3', 'test-question-token-3', 'Hidden Parent Question');

insert into public.answers (id, question_id, body, status, ip_hash, delete_token_hash) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Visible answer', 'visible', 'test-answer-ip-1', 'test-answer-token-1'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'Answer under hidden question', 'visible', 'test-answer-ip-2', 'test-answer-token-2'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'Answer under hidden PPA', 'visible', 'test-answer-ip-3', 'test-answer-token-3'),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'Hidden answer', 'hidden', 'test-answer-ip-4', 'test-answer-token-4');

insert into public.issues (id, ppa_id, body, status, ip_hash, delete_token_hash, display_name) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Visible issue', 'visible', 'test-issue-ip-1', 'test-issue-token-1', 'Visible Issue One'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Hidden issue', 'hidden', 'test-issue-ip-2', 'test-issue-token-2', 'Hidden Issue Two'),
  ('40000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'Issue under hidden PPA', 'visible', 'test-issue-ip-3', 'test-issue-token-3', 'Hidden Parent Issue');

select extensions.ok(
  (select not attnotnull from pg_attribute where attrelid = 'public.ppas'::regclass and attname = 'lga')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ppas' and column_name = 'town_area' and is_nullable = 'YES')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reviews' and column_name = 'edited_at' and is_nullable = 'YES')
    and (select count(*) = 5 from information_schema.columns where table_schema = 'public' and table_name in ('ppas', 'reviews', 'issues', 'questions', 'answers') and column_name = 'user_id' and is_nullable = 'YES')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'issues' and column_name = 'edited_at' and is_nullable = 'YES')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'questions' and column_name = 'edited_at' and is_nullable = 'YES')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'answers' and column_name = 'edited_at' and is_nullable = 'YES'),
  'location, edit timestamp and nullable user ID columns are present'
);
select extensions.is(
  public.edit_public_item('review', '10000000-0000-0000-0000-000000000001', 'wrong-token', '{"body":"This update must not be accepted by the database."}'::jsonb),
  false,
  'edit RPC rejects a non-matching token hash'
);
select extensions.is(
  public.edit_public_item('review', '10000000-0000-0000-0000-000000000001', 'test-review-token-1', '{"body":"Updated text with a matching private token for this review."}'::jsonb),
  true,
  'edit RPC accepts the matching token hash'
);
select extensions.ok(
  (select edited_at is not null from public.reviews where id = '10000000-0000-0000-0000-000000000001'),
  'authorized edit sets edited_at'
);

create function pg_temp.fail_review_insert() returns trigger
language plpgsql
as $$
begin
  raise exception using errcode = 'P0001', message = 'simulated review insert failure';
end;
$$;
create trigger test_fail_review_insert
before insert on public.reviews
for each row execute function pg_temp.fail_review_insert();

select extensions.throws_ok(
  $$select * from public.create_public_review_with_ppa(
    null::uuid,
    'Rollback PPA Test',
    'rollback ppa test',
    'Lagos',
    'Ikeja',
    null::text,
    'school',
    false,
    4::smallint,
    array[]::text[],
    'This review body is long enough to pass the database minimum length check.',
    null::text,
    'rollback-test-ip',
    'rollback-test-token',
    'Rollback Test'
  )$$,
  'P0001',
  'simulated review insert failure',
  'atomic share propagates a failed review insert'
);
drop trigger test_fail_review_insert on public.reviews;
select extensions.is(
  (select count(*)::integer from public.ppas where normalized_name = 'rollback ppa test'),
  0,
  'failed review insert leaves no orphan PPA'
);

set local role anon;

select extensions.ok(
  (
    select count(*) = 10
    from pg_class
    where oid in (
      'public.ppas'::regclass,
      'public.reviews'::regclass,
      'public.questions'::regclass,
      'public.answers'::regclass,
      'public.reports'::regclass,
      'public.issues'::regclass,
      'public.issue_me_toos'::regclass,
      'public.public_submission_events'::regclass,
      'public.admin_actions'::regclass,
      'public.admin_login_attempts'::regclass
    )
      and relrowsecurity
  ),
  'RLS is enabled on every table'
);
select extensions.is(
  (
    select count(*)
    from pg_policy
    where polrelid = 'public.reports'::regclass
      and (select oid from pg_roles where rolname = 'anon') = any(polroles)
  ),
  0::bigint,
  'reports have no anon policies'
);
select extensions.is(
  (
    select count(*)
    from pg_policy
    where polrelid = 'public.admin_actions'::regclass
      and (select oid from pg_roles where rolname = 'anon') = any(polroles)
  ),
  0::bigint,
  'admin_actions has no anon policies'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.admin_actions', 'SELECT')
    and not has_table_privilege('anon', 'public.admin_actions', 'INSERT')
    and not has_table_privilege('anon', 'public.admin_actions', 'UPDATE')
    and not has_table_privilege('anon', 'public.admin_actions', 'DELETE'),
  'anon cannot access admin_actions'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.admin_login_attempts', 'SELECT')
    and not has_table_privilege('anon', 'public.admin_login_attempts', 'INSERT')
    and not has_table_privilege('anon', 'public.admin_login_attempts', 'UPDATE')
    and not has_table_privilege('anon', 'public.admin_login_attempts', 'DELETE'),
  'anon cannot access admin login attempts'
);
select extensions.is(
  (
    select count(*)
    from pg_policy
    where polrelid = 'public.admin_login_attempts'::regclass
      and (select oid from pg_roles where rolname = 'anon') = any(polroles)
  ),
  0::bigint,
  'admin_login_attempts has no anon policies'
);
select extensions.ok(not has_function_privilege('anon', 'public.claim_admin_login_attempt(text)', 'EXECUTE'), 'anon cannot claim admin login attempts');
select extensions.ok(not has_function_privilege('anon', 'public.record_public_report(text,uuid,text,text)', 'EXECUTE'), 'anon cannot call report RPC with a reason');
select extensions.ok(
  not has_function_privilege('anon', 'public.claim_admin_login_attempt(text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.moderate_public_item(text,text,uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.record_public_report(text,uuid,text,text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.claim_admin_login_attempt(text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.moderate_public_item(text,text,uuid)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.record_public_report(text,uuid,text,text)', 'EXECUTE'),
  'new admin and report functions are executable only by service_role'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.ppas', 'INSERT')
    and not has_any_column_privilege('anon', 'public.ppas', 'INSERT')
    and not has_table_privilege('anon', 'public.ppas', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.ppas', 'UPDATE'),
  'anon cannot insert or update PPAs'
);
select extensions.ok(not has_table_privilege('anon', 'public.ppas', 'DELETE'), 'anon cannot delete PPAs');

select extensions.ok(
  not has_table_privilege('anon', 'public.reviews', 'INSERT')
    and not has_any_column_privilege('anon', 'public.reviews', 'INSERT')
    and not has_table_privilege('anon', 'public.reviews', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.reviews', 'UPDATE'),
  'anon cannot insert or update reviews'
);
select extensions.ok(not has_table_privilege('anon', 'public.reviews', 'DELETE'), 'anon cannot delete reviews');

select extensions.ok(
  not has_table_privilege('anon', 'public.questions', 'INSERT')
    and not has_any_column_privilege('anon', 'public.questions', 'INSERT')
    and not has_table_privilege('anon', 'public.questions', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.questions', 'UPDATE'),
  'anon cannot insert or update questions'
);
select extensions.ok(not has_table_privilege('anon', 'public.questions', 'DELETE'), 'anon cannot delete questions');

select extensions.ok(
  not has_table_privilege('anon', 'public.answers', 'INSERT')
    and not has_any_column_privilege('anon', 'public.answers', 'INSERT')
    and not has_table_privilege('anon', 'public.answers', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.answers', 'UPDATE'),
  'anon cannot insert or update answers'
);
select extensions.ok(not has_table_privilege('anon', 'public.answers', 'DELETE'), 'anon cannot delete answers');

select extensions.ok(
  not has_table_privilege('anon', 'public.issues', 'INSERT')
    and not has_any_column_privilege('anon', 'public.issues', 'INSERT')
    and not has_table_privilege('anon', 'public.issues', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.issues', 'UPDATE'),
  'anon cannot insert or update issues'
);
select extensions.ok(not has_table_privilege('anon', 'public.issues', 'DELETE'), 'anon cannot delete issues');
select extensions.ok(has_column_privilege('anon', 'public.issues', 'category', 'SELECT'), 'anon can read issue categories');
select extensions.ok(
  not has_table_privilege('anon', 'public.issue_me_toos', 'SELECT')
    and not has_any_column_privilege('anon', 'public.issue_me_toos', 'SELECT'),
  'anon cannot read issue me-too hashes'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.issue_me_toos', 'INSERT')
    and not has_any_column_privilege('anon', 'public.issue_me_toos', 'INSERT')
    and not has_table_privilege('anon', 'public.issue_me_toos', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.issue_me_toos', 'UPDATE')
    and not has_table_privilege('anon', 'public.issue_me_toos', 'DELETE'),
  'anon cannot write issue me-toos'
);
select extensions.is(
  (
    select count(*)
    from pg_constraint
    where conrelid = 'public.issue_me_toos'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (issue_id, ip_hash)'
  ),
  1::bigint,
  'issue me-toos are unique per issue and IP hash'
);
select extensions.is(
  (
    select count(*)
    from pg_policy
    where polrelid = 'public.issue_me_toos'::regclass
      and (select oid from pg_roles where rolname = 'anon') = any(polroles)
  ),
  0::bigint,
  'issue me-toos have no anon policies'
);
select extensions.ok(
  not has_table_privilege('anon', 'public.public_submission_events', 'SELECT')
    and not has_any_column_privilege('anon', 'public.public_submission_events', 'SELECT')
    and not has_table_privilege('anon', 'public.public_submission_events', 'INSERT')
    and not has_any_column_privilege('anon', 'public.public_submission_events', 'INSERT')
    and not has_table_privilege('anon', 'public.public_submission_events', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.public_submission_events', 'UPDATE')
    and not has_table_privilege('anon', 'public.public_submission_events', 'DELETE'),
  'anon cannot access submission rate-limit events'
);
select extensions.ok(not has_function_privilege('anon', 'public.claim_public_submission(text,text)', 'EXECUTE'), 'anon cannot claim submission slots');
select extensions.ok(not has_function_privilege('anon', 'public.release_public_submission(uuid)', 'EXECUTE'), 'anon cannot release submission slots');
select extensions.ok(not has_function_privilege('anon', 'public.record_public_report(text,uuid,text)', 'EXECUTE'), 'anon cannot call report RPC');
select extensions.ok(not has_function_privilege('anon', 'public.delete_public_item(text,uuid,text)', 'EXECUTE'), 'anon cannot call delete RPC');
select extensions.ok(not has_function_privilege('anon', 'public.edit_public_item(text,uuid,text,jsonb)', 'EXECUTE'), 'anon cannot call edit RPC');
select extensions.ok(not has_function_privilege('anon', 'public.create_public_review_with_ppa(uuid,text,text,text,text,text,text,boolean,smallint,text[],text,text,text,text,text)', 'EXECUTE'), 'anon cannot call combined PPA and review RPC');
select extensions.ok(
  has_column_privilege('anon', 'public.reviews', 'edited_at', 'SELECT')
    and has_column_privilege('anon', 'public.issues', 'edited_at', 'SELECT')
    and has_column_privilege('anon', 'public.questions', 'edited_at', 'SELECT')
    and has_column_privilege('anon', 'public.answers', 'edited_at', 'SELECT'),
  'anon can read edit timestamps for the edited label'
);

select extensions.ok(
  not has_table_privilege('anon', 'public.reports', 'INSERT')
    and not has_any_column_privilege('anon', 'public.reports', 'INSERT')
    and not has_table_privilege('anon', 'public.reports', 'UPDATE')
    and not has_any_column_privilege('anon', 'public.reports', 'UPDATE'),
  'anon cannot insert or update reports'
);
select extensions.ok(not has_table_privilege('anon', 'public.reports', 'DELETE'), 'anon cannot delete reports');
select extensions.ok(not has_table_privilege('anon', 'public.reports', 'SELECT'), 'anon cannot read reports');

select extensions.ok(not has_column_privilege('anon', 'public.reviews', 'ip_hash', 'SELECT'), 'anon cannot read review IP hashes');
select extensions.ok(not has_column_privilege('anon', 'public.reviews', 'delete_token_hash', 'SELECT'), 'anon cannot read review delete tokens');
select extensions.ok(not has_column_privilege('anon', 'public.questions', 'ip_hash', 'SELECT'), 'anon cannot read question IP hashes');
select extensions.ok(not has_column_privilege('anon', 'public.questions', 'delete_token_hash', 'SELECT'), 'anon cannot read question delete tokens');
select extensions.ok(not has_column_privilege('anon', 'public.answers', 'ip_hash', 'SELECT'), 'anon cannot read answer IP hashes');
select extensions.ok(not has_column_privilege('anon', 'public.answers', 'delete_token_hash', 'SELECT'), 'anon cannot read answer delete tokens');
select extensions.ok(not has_column_privilege('anon', 'public.issues', 'ip_hash', 'SELECT'), 'anon cannot read issue IP hashes');
select extensions.ok(not has_column_privilege('anon', 'public.issues', 'delete_token_hash', 'SELECT'), 'anon cannot read issue delete tokens');

select extensions.is((select count(*) from public.ppas where id = '00000000-0000-0000-0000-000000000001'), 1::bigint, 'anon can read a visible PPA');
select extensions.is((select count(*) from public.ppas where id = '00000000-0000-0000-0000-000000000002'), 0::bigint, 'anon cannot read a hidden PPA');
select extensions.is((select count(*) from public.reviews where id = '10000000-0000-0000-0000-000000000001'), 1::bigint, 'anon can read a visible review of a visible PPA');
select extensions.is((select count(*) from public.reviews where id = '10000000-0000-0000-0000-000000000002'), 0::bigint, 'anon cannot read a hidden review');
select extensions.is((select count(*) from public.reviews where id = '10000000-0000-0000-0000-000000000003'), 0::bigint, 'anon cannot read a review under a hidden PPA');
select extensions.is((select count(*) from public.questions where id = '20000000-0000-0000-0000-000000000001'), 1::bigint, 'anon can read a visible question of a visible PPA');
select extensions.is((select count(*) from public.questions where id = '20000000-0000-0000-0000-000000000002'), 0::bigint, 'anon cannot read a hidden question');
select extensions.is((select count(*) from public.questions where id = '20000000-0000-0000-0000-000000000003'), 0::bigint, 'anon cannot read a question under a hidden PPA');
select extensions.is((select count(*) from public.answers where id = '30000000-0000-0000-0000-000000000001'), 1::bigint, 'anon can read a visible answer of a visible question');
select extensions.is((select count(*) from public.answers where id = '30000000-0000-0000-0000-000000000002'), 0::bigint, 'anon cannot read an answer under a hidden question');
select extensions.is((select count(*) from public.answers where id = '30000000-0000-0000-0000-000000000003'), 0::bigint, 'anon cannot read an answer under a hidden PPA');
select extensions.is((select count(*) from public.answers where id = '30000000-0000-0000-0000-000000000004'), 0::bigint, 'anon cannot read a hidden answer');
select extensions.is((select count(*) from public.issues where id = '40000000-0000-0000-0000-000000000001'), 1::bigint, 'anon can read a visible issue of a visible PPA');
select extensions.is((select count(*) from public.issues where id = '40000000-0000-0000-0000-000000000002'), 0::bigint, 'anon cannot read a hidden issue');
select extensions.is((select count(*) from public.issues where id = '40000000-0000-0000-0000-000000000003'), 0::bigint, 'anon cannot read an issue under a hidden PPA');
select extensions.is((select count(*) from public.home_feed where post_id in ('10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001')), 2::bigint, 'feed view includes visible review and issue posts');
select extensions.is((select count(*) from public.home_feed where post_id in ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003')), 0::bigint, 'feed view excludes hidden posts and posts under hidden PPAs');

select * from extensions.finish();
rollback;
