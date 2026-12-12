begin;

select extensions.plan(31);

insert into public.ppas (id, name, normalized_name, state, lga, category, status) values
  ('00000000-0000-0000-0000-000000000001', 'Visible PPA', 'visible ppa', 'Test State', 'Visible LGA', 'school', 'visible'),
  ('00000000-0000-0000-0000-000000000002', 'Hidden PPA', 'hidden ppa', 'Test State', 'Hidden LGA', 'school', 'hidden');

insert into public.reviews (id, ppa_id, rating, body, status, ip_hash, delete_token_hash) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 5, 'Visible review', 'visible', 'test-review-ip-1', 'test-review-token-1'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 4, 'Hidden review', 'hidden', 'test-review-ip-2', 'test-review-token-2'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 3, 'Review under hidden PPA', 'visible', 'test-review-ip-3', 'test-review-token-3');

insert into public.questions (id, ppa_id, body, status, ip_hash, delete_token_hash) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Visible question', 'visible', 'test-question-ip-1', 'test-question-token-1'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Hidden question', 'hidden', 'test-question-ip-2', 'test-question-token-2'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'Question under hidden PPA', 'visible', 'test-question-ip-3', 'test-question-token-3');

insert into public.answers (id, question_id, body, status, ip_hash, delete_token_hash) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Visible answer', 'visible', 'test-answer-ip-1', 'test-answer-token-1'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'Answer under hidden question', 'visible', 'test-answer-ip-2', 'test-answer-token-2'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'Answer under hidden PPA', 'visible', 'test-answer-ip-3', 'test-answer-token-3'),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'Hidden answer', 'hidden', 'test-answer-ip-4', 'test-answer-token-4');

set local role anon;

select extensions.ok(
  (
    select count(*) = 5
    from pg_class
    where oid in (
      'public.ppas'::regclass,
      'public.reviews'::regclass,
      'public.questions'::regclass,
      'public.answers'::regclass,
      'public.reports'::regclass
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

select * from extensions.finish();
rollback;
