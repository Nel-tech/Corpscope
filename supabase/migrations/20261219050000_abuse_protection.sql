create table public.public_submission_events (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  submission_type text not null check (submission_type in ('share', 'qna', 'ppa', 'report', 'reaction', 'edit', 'delete')),
  created_at timestamptz not null default now()
);

create index public_submission_events_ip_type_created_idx
  on public.public_submission_events (ip_hash, submission_type, created_at desc);
create index public_submission_events_created_at_idx
  on public.public_submission_events (created_at);

insert into public.public_submission_events (ip_hash, submission_type, created_at)
select ip_hash, 'share', created_at from public.reviews where created_at > now() - interval '24 hours'
union all
select ip_hash, 'share', created_at from public.issues where created_at > now() - interval '24 hours'
union all
select ip_hash, 'qna', created_at from public.questions where created_at > now() - interval '24 hours'
union all
select ip_hash, 'qna', created_at from public.answers where created_at > now() - interval '24 hours';

alter table public.public_submission_events enable row level security;
revoke all on public.public_submission_events from public, anon, authenticated;
grant all on public.public_submission_events to service_role;

-- Atomically reserve a rolling 24-hour submission slot; reviews and issues share one limit.
create function public.claim_public_submission(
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
  elsif submission_type = 'edit' then
    submission_limit := 10;
  elsif submission_type = 'delete' then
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
    and submission_type = claim_public_submission.submission_type
    and created_at > now() - interval '24 hours';

  if submission_count >= submission_limit then
    return query select false, null::uuid;
    return;
  end if;

  insert into public.public_submission_events (ip_hash, submission_type)
  values (visitor_hash, submission_type)
  returning id into new_event_id;

  return query select true, new_event_id;
end;
$$;

-- Releases a reserved quota slot if its content insert failed.
create function public.release_public_submission(event_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.public_submission_events
  where id = event_id;
$$;

revoke all on function public.claim_public_submission(text, text) from public, anon, authenticated;
revoke all on function public.release_public_submission(uuid) from public, anon, authenticated;
grant execute on function public.claim_public_submission(text, text) to service_role;
grant execute on function public.release_public_submission(uuid) to service_role;

-- Atomically inserts a report and updates or hides its target under a row lock.
create function public.record_public_report(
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
    select reviews.status, reviews.ppa_id
      into item_status, parent_ppa_id
    from public.reviews
    where reviews.id = target_id
    for update;
  elsif target_type = 'issue' then
    select issues.status, issues.ppa_id
      into item_status, parent_ppa_id
    from public.issues
    where issues.id = target_id
    for update;
  elsif target_type = 'question' then
    select questions.status, questions.ppa_id
      into item_status, parent_ppa_id
    from public.questions
    where questions.id = target_id
    for update;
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
      where public.ppas.id = parent_ppa_id
        and public.ppas.status = 'visible'
    )
  then
    return;
  end if;

  insert into public.reports (target_type, target_id, ip_hash)
  values (target_type, target_id, visitor_hash)
  on conflict (target_type, target_id, ip_hash) do nothing;
  get diagnostics inserted_rows = row_count;

  select count(*)::integer into report_total
  from public.reports
  where reports.target_type = record_public_report.target_type
    and reports.target_id = record_public_report.target_id;

  if target_type = 'review' then
    update public.reviews
      set report_count = report_total,
          status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  elsif target_type = 'issue' then
    update public.issues
      set report_count = report_total,
          status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  elsif target_type = 'question' then
    update public.questions
      set report_count = report_total,
          status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  else
    update public.answers
      set report_count = report_total,
          status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  end if;

  return query select inserted_rows = 1, report_total, report_total >= 3;
end;
$$;

revoke all on function public.record_public_report(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_public_report(text, uuid, text) to service_role;

-- Deletes only an item whose stored, one-time delete-token hash matches; reports are removed with it.
create function public.delete_public_item(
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
    delete from public.reviews
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'issue' then
    delete from public.issues
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'question' then
    if not exists (
      select 1 from public.questions
      where id = target_id and delete_token_hash = token_hash
    ) then
      return false;
    end if;
    delete from public.reports
    where target_type = 'answer'
      and target_id in (select id from public.answers where question_id = delete_public_item.target_id);
    delete from public.questions
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'answer' then
    delete from public.answers
    where id = target_id and delete_token_hash = token_hash;
  else
    raise exception 'Unsupported delete target type';
  end if;

  get diagnostics removed_rows = row_count;
  if removed_rows = 0 then
    return false;
  end if;

  delete from public.reports
  where reports.target_type = delete_public_item.target_type
    and reports.target_id = delete_public_item.target_id;

  return true;
end;
$$;

revoke all on function public.delete_public_item(text, uuid, text) from public, anon, authenticated;
grant execute on function public.delete_public_item(text, uuid, text) to service_role;

alter table public.ppas alter column lga drop not null;
alter table public.ppas add column town_area text;
alter table public.ppas add column user_id uuid;

alter table public.reviews add column edited_at timestamptz;
alter table public.reviews add column user_id uuid;
alter table public.questions add column edited_at timestamptz;
alter table public.questions add column user_id uuid;
alter table public.answers add column edited_at timestamptz;
alter table public.answers add column user_id uuid;
alter table public.issues add column edited_at timestamptz;
alter table public.issues add column user_id uuid;

grant select (town_area) on public.ppas to anon;
grant select (edited_at) on public.reviews, public.questions, public.answers, public.issues to anon;

-- Updates are allowed only when the caller presents the matching private delete-token hash.
create function public.edit_public_item(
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
        tags = case when changes ? 'tags'
          then array(select jsonb_array_elements_text(changes->'tags'))
          else tags end,
        batch = case when changes ? 'batch' then nullif(changes->>'batch', '') else batch end,
        edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'issue' then
    update public.issues
    set body = case when changes ? 'body' then changes->>'body' else body end,
        category = case when changes ? 'category' then changes->>'category' else category end,
        rating = case when changes ? 'rating' then (changes->>'rating')::smallint else rating end,
        tags = case when changes ? 'tags'
          then array(select jsonb_array_elements_text(changes->'tags'))
          else tags end,
        issue_status = case when changes ? 'issue_status' then changes->>'issue_status' else issue_status end,
        edited_at = now()
    where id = target_id and delete_token_hash = token_hash;
  elsif target_type = 'question' then
    update public.questions
    set body = case when changes ? 'body' then changes->>'body' else body end,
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

revoke all on function public.edit_public_item(text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.edit_public_item(text, uuid, text, jsonb) to service_role;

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
    and public.ppas.status = 'visible'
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
    and public.ppas.status = 'visible';

grant select on public.home_feed to anon;
