-- Reconciles hosted databases where the applied abuse-protection migration was
-- subsequently edited in source control. This migration is safe to re-run.

alter table public.ppas
  alter column lga drop not null,
  add column if not exists town_area text,
  add column if not exists user_id uuid;

alter table public.reviews
  add column if not exists edited_at timestamptz,
  add column if not exists user_id uuid;
alter table public.issues
  add column if not exists edited_at timestamptz,
  add column if not exists user_id uuid;
alter table public.questions
  add column if not exists edited_at timestamptz,
  add column if not exists user_id uuid;
alter table public.answers
  add column if not exists edited_at timestamptz,
  add column if not exists user_id uuid;

create table if not exists public.public_submission_events (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  submission_type text not null,
  created_at timestamptz not null default now()
);

alter table public.public_submission_events
  add column if not exists ip_hash text,
  add column if not exists submission_type text,
  add column if not exists created_at timestamptz default now();
alter table public.public_submission_events
  alter column id set default gen_random_uuid(),
  alter column ip_hash set not null,
  alter column submission_type set not null,
  alter column created_at set default now(),
  alter column created_at set not null;
alter table public.public_submission_events
  drop constraint if exists public_submission_events_submission_type_check;
alter table public.public_submission_events
  add constraint public_submission_events_submission_type_check
  check (submission_type in ('share', 'qna', 'ppa', 'report', 'reaction', 'edit', 'delete'));

create index if not exists public_submission_events_ip_type_created_idx
  on public.public_submission_events (ip_hash, submission_type, created_at desc);
create index if not exists public_submission_events_created_at_idx
  on public.public_submission_events (created_at);

insert into public.public_submission_events (ip_hash, submission_type, created_at)
select source.ip_hash, source.submission_type, source.created_at
from (
  select ip_hash, 'share'::text as submission_type, created_at
  from public.reviews
  where created_at > now() - interval '24 hours'
  union all
  select ip_hash, 'share'::text, created_at
  from public.issues
  where created_at > now() - interval '24 hours'
  union all
  select ip_hash, 'qna'::text, created_at
  from public.questions
  where created_at > now() - interval '24 hours'
  union all
  select ip_hash, 'qna'::text, created_at
  from public.answers
  where created_at > now() - interval '24 hours'
) as source
where not exists (
  select 1
  from public.public_submission_events as existing
  where existing.ip_hash = source.ip_hash
    and existing.submission_type = source.submission_type
    and existing.created_at = source.created_at
);

alter table public.ppas enable row level security;
alter table public.reviews enable row level security;
alter table public.issues enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.reports enable row level security;
alter table public.issue_me_toos enable row level security;
alter table public.public_submission_events enable row level security;

create unique index if not exists issue_me_toos_issue_id_ip_hash_key
  on public.issue_me_toos (issue_id, ip_hash);

grant usage on schema public to anon, service_role;
revoke all on public.ppas, public.reviews, public.issues, public.questions, public.answers
  from public, anon, authenticated;
revoke all on public.reports, public.issue_me_toos, public.public_submission_events
  from public, anon, authenticated;
grant all on public.ppas, public.reviews, public.issues, public.questions, public.answers,
  public.reports, public.issue_me_toos, public.public_submission_events to service_role;

grant select (id, name, normalized_name, state, lga, town_area, category, status, created_at)
  on public.ppas to anon;
grant select (id, ppa_id, rating, tags, body, batch, status, report_count, display_name, me_too_count, created_at, edited_at)
  on public.reviews to anon;
grant select (id, ppa_id, body, status, report_count, display_name, created_at, edited_at)
  on public.questions to anon;
grant select (id, question_id, body, batch, status, report_count, created_at, edited_at)
  on public.answers to anon;
grant select (id, ppa_id, rating, tags, body, status, report_count, me_too_count, issue_status, category, display_name, created_at, edited_at)
  on public.issues to anon;
revoke select (ip_hash, delete_token_hash) on public.reviews, public.issues, public.questions, public.answers
  from public, anon, authenticated;
revoke select (me_too_ip_hashes) on public.reviews from public, anon, authenticated;

drop policy if exists "anon reads visible issues of visible PPAs" on public.issues;
create policy "anon reads visible issues of visible PPAs"
  on public.issues for select to anon
  using (
    status = 'visible'
    and exists (
      select 1
      from public.ppas
      where public.ppas.id = issues.ppa_id
        and public.ppas.status = 'visible'
    )
  );

-- Reports, reactions and quota reservations intentionally have no public policies.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('reports', 'issue_me_toos', 'public_submission_events')
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

create or replace view public.home_feed
with (security_invoker = true)
as
  select
    reviews.id as post_id,
    'review'::text as post_type,
    reviews.created_at,
    reviews.display_name,
    reviews.ppa_id,
    ppas.name as ppa_name,
    ppas.state,
    ppas.lga,
    reviews.rating,
    reviews.body,
    reviews.tags,
    reviews.me_too_count,
    reviews.edited_at,
    null::text as issue_status
  from public.reviews
  join public.ppas on public.ppas.id = reviews.ppa_id
  where reviews.status = 'visible'
    and ppas.status = 'visible'
  union all
  select
    issues.id as post_id,
    'issue'::text as post_type,
    issues.created_at,
    issues.display_name,
    issues.ppa_id,
    ppas.name as ppa_name,
    ppas.state,
    ppas.lga,
    issues.rating,
    issues.body,
    issues.tags,
    issues.me_too_count,
    issues.edited_at,
    issues.issue_status
  from public.issues
  join public.ppas on public.ppas.id = issues.ppa_id
  where issues.status = 'visible'
    and ppas.status = 'visible';
revoke all on public.home_feed from public, anon, authenticated;
grant select on public.home_feed to anon;

create or replace function public.claim_public_submission(
  visitor_hash text,
  submission_type text
) returns table (accepted boolean, event_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  submission_limit integer;
  submission_count integer;
  new_event_id uuid;
begin
  if submission_type = 'share' then
    submission_limit := 3;
  elsif submission_type = 'qna' then
    submission_limit := 10;
  elsif submission_type = 'ppa' then
    submission_limit := 3;
  elsif submission_type = 'report' then
    submission_limit := 10;
  elsif submission_type = 'reaction' then
    submission_limit := 30;
  elsif submission_type in ('edit', 'delete') then
    submission_limit := 10;
  else
    raise exception 'Unsupported submission type';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(visitor_hash || ':' || submission_type, 0));
  delete from public.public_submission_events
  where created_at <= now() - interval '24 hours';

  select count(*)::integer into submission_count
  from public.public_submission_events
  where ip_hash = visitor_hash
    and public_submission_events.submission_type = claim_public_submission.submission_type
    and created_at > now() - interval '24 hours';

  if submission_count >= submission_limit then
    return query select false, null::uuid;
    return;
  end if;

  insert into public.public_submission_events (ip_hash, submission_type)
  values (visitor_hash, claim_public_submission.submission_type)
  returning id into new_event_id;
  return query select true, new_event_id;
end;
$$;

create or replace function public.release_public_submission(event_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.public_submission_events where id = release_public_submission.event_id;
$$;

create or replace function public.record_public_report(
  target_type text,
  target_id uuid,
  visitor_hash text
) returns table (accepted boolean, new_count integer, is_hidden boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_status text;
  parent_ppa_id uuid;
  parent_question_status text;
  inserted_rows integer;
  report_total integer;
begin
  if target_type = 'review' then
    select reviews.status, reviews.ppa_id into item_status, parent_ppa_id
    from public.reviews where reviews.id = target_id for update;
  elsif target_type = 'issue' then
    select issues.status, issues.ppa_id into item_status, parent_ppa_id
    from public.issues where issues.id = target_id for update;
  elsif target_type = 'question' then
    select questions.status, questions.ppa_id into item_status, parent_ppa_id
    from public.questions where questions.id = target_id for update;
  elsif target_type = 'answer' then
    select answers.status, questions.ppa_id, questions.status
      into item_status, parent_ppa_id, parent_question_status
    from public.answers
    join public.questions on public.questions.id = answers.question_id
    where answers.id = target_id
    for update of answers;
  else
    raise exception 'Unsupported report target type';
  end if;

  if item_status is distinct from 'visible'
    or (target_type = 'answer' and parent_question_status is distinct from 'visible')
    or not exists (
      select 1 from public.ppas
      where public.ppas.id = parent_ppa_id and public.ppas.status = 'visible'
    )
  then
    return;
  end if;

  insert into public.reports (target_type, target_id, ip_hash)
  values (record_public_report.target_type, record_public_report.target_id, visitor_hash)
  on conflict (target_type, target_id, ip_hash) do nothing;
  get diagnostics inserted_rows = row_count;

  select count(*)::integer into report_total
  from public.reports
  where reports.target_type = record_public_report.target_type
    and reports.target_id = record_public_report.target_id;

  if target_type = 'review' then
    update public.reviews set report_count = report_total,
      status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  elsif target_type = 'issue' then
    update public.issues set report_count = report_total,
      status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  elsif target_type = 'question' then
    update public.questions set report_count = report_total,
      status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  else
    update public.answers set report_count = report_total,
      status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  end if;

  return query select inserted_rows = 1, report_total, report_total >= 3;
end;
$$;

create or replace function public.delete_public_item(
  target_type text,
  target_id uuid,
  token_hash text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed_rows integer;
begin
  if target_type = 'review' then
    delete from public.reviews where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'issue' then
    delete from public.issues where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'question' then
    if not exists (select 1 from public.questions where id = target_id and delete_token_hash = token_hash) then
      return false;
    end if;
    delete from public.reports
    where target_type = 'answer'
      and target_id in (select id from public.answers where question_id = delete_public_item.target_id);
    delete from public.questions where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'answer' then
    delete from public.answers where id = target_id and delete_token_hash = token_hash;
  else
    raise exception 'Unsupported delete target type';
  end if;

  get diagnostics removed_rows = row_count;
  if removed_rows = 0 then return false; end if;

  delete from public.reports
  where reports.target_type = delete_public_item.target_type
    and reports.target_id = delete_public_item.target_id;
  return true;
end;
$$;

create or replace function public.edit_public_item(
  target_type text,
  target_id uuid,
  token_hash text,
  changes jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_rows integer;
begin
  if jsonb_typeof(changes) is distinct from 'object' then
    raise exception 'Changes must be a JSON object';
  end if;

  if target_type = 'review' then
    update public.reviews
    set body = case when changes ? 'body' then changes->>'body' else body end,
        rating = case when changes ? 'rating' then (changes->>'rating')::smallint else rating end,
        tags = case when changes ? 'tags' then array(select jsonb_array_elements_text(changes->'tags')) else tags end,
        batch = case when changes ? 'batch' then nullif(changes->>'batch', '') else batch end,
        edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'issue' then
    update public.issues
    set body = case when changes ? 'body' then changes->>'body' else body end,
        category = case when changes ? 'category' then changes->>'category' else category end,
        rating = case when changes ? 'rating' then (changes->>'rating')::smallint else rating end,
        tags = case when changes ? 'tags' then array(select jsonb_array_elements_text(changes->'tags')) else tags end,
        issue_status = case when changes ? 'issue_status' then changes->>'issue_status' else issue_status end,
        edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'question' then
    update public.questions set body = case when changes ? 'body' then changes->>'body' else body end,
      edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'answer' then
    update public.answers
    set body = case when changes ? 'body' then changes->>'body' else body end,
        batch = case when changes ? 'batch' then nullif(changes->>'batch', '') else batch end,
        edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  else
    raise exception 'Unsupported edit target type';
  end if;

  get diagnostics changed_rows = row_count;
  return changed_rows = 1;
end;
$$;

-- The me-too RPC is defined by the previous feed migration; repeat its locked grants here.
revoke all on function public.record_feed_me_too(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_feed_me_too(text, uuid, text) to service_role;

revoke all on function public.claim_public_submission(text, text) from public, anon, authenticated;
grant execute on function public.claim_public_submission(text, text) to service_role;
revoke all on function public.release_public_submission(uuid) from public, anon, authenticated;
grant execute on function public.release_public_submission(uuid) to service_role;
revoke all on function public.record_public_report(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_public_report(text, uuid, text) to service_role;
revoke all on function public.delete_public_item(text, uuid, text) from public, anon, authenticated;
grant execute on function public.delete_public_item(text, uuid, text) to service_role;
revoke all on function public.edit_public_item(text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.edit_public_item(text, uuid, text, jsonb) to service_role;
