-- Adds the no-account admin moderation surface and its isolated server-side rate limit.

alter table public.ppas
  add column if not exists report_count integer not null default 0;
alter table public.reports
  add column if not exists reason text;

alter table public.reports
  drop constraint if exists reports_target_type_check;
alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('review', 'issue', 'question', 'answer', 'ppa'));

grant select (report_count) on public.ppas to anon;

create table if not exists public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  target_type text not null,
  target_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_actions_created_at_idx on public.admin_actions (created_at desc);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from public, anon, authenticated;
grant all on public.admin_actions to service_role;
comment on table public.admin_actions is 'Private moderation audit trail; no anon or authenticated RLS policies are defined.';

create table if not exists public.admin_login_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_login_attempts_ip_created_idx
  on public.admin_login_attempts (ip_hash, created_at desc);
create index if not exists admin_login_attempts_created_idx
  on public.admin_login_attempts (created_at);
alter table public.admin_login_attempts enable row level security;
revoke all on public.admin_login_attempts from public, anon, authenticated;
grant all on public.admin_login_attempts to service_role;
comment on table public.admin_login_attempts is 'Private admin login rate-limit records; no anon or authenticated RLS policies are defined.';

create or replace function public.claim_admin_login_attempt(visitor_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(visitor_hash || ':admin-login', 0));
  delete from public.admin_login_attempts
  where created_at <= now() - interval '24 hours';

  select count(*)::integer into attempt_count
  from public.admin_login_attempts
  where ip_hash = visitor_hash
    and created_at > now() - interval '15 minutes';

  if attempt_count >= 5 then
    return false;
  end if;

  insert into public.admin_login_attempts (ip_hash) values (visitor_hash);
  return true;
end;
$$;

create or replace function public.record_public_report(
  target_type text,
  target_id uuid,
  visitor_hash text,
  report_reason text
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
  if target_type = 'ppa' then
    select ppas.status, ppas.id into item_status, parent_ppa_id
    from public.ppas where ppas.id = target_id for update;
  elsif target_type = 'review' then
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
    or (target_type <> 'ppa' and not exists (
      select 1 from public.ppas
      where public.ppas.id = parent_ppa_id and public.ppas.status = 'visible'
    ))
  then
    return;
  end if;

  insert into public.reports (target_type, target_id, ip_hash, reason)
  values (
    record_public_report.target_type,
    record_public_report.target_id,
    visitor_hash,
    nullif(report_reason, '')
  )
  on conflict (target_type, target_id, ip_hash) do nothing;
  get diagnostics inserted_rows = row_count;

  select count(*)::integer into report_total
  from public.reports
  where reports.target_type = record_public_report.target_type
    and reports.target_id = record_public_report.target_id;

  if target_type = 'ppa' then
    update public.ppas set report_count = report_total,
      status = case when report_total >= 3 then 'hidden' else status end
    where id = target_id;
  elsif target_type = 'review' then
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

create or replace function public.moderate_public_item(
  action_type text,
  target_type text,
  target_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_exists boolean := false;
begin
  if action_type is null or action_type not in ('restore', 'hide', 'delete') then
    raise exception 'Unsupported moderation action type: %', action_type;
  end if;

  if target_type is null or target_type not in ('ppa', 'review', 'issue', 'question', 'answer') then
    raise exception 'Unsupported moderation target type: %', target_type;
  end if;

  if action_type = 'delete' and target_type = 'ppa' then
    raise exception 'PPAs can only be hidden or restored';
  end if;

  if target_type = 'ppa' then
    select exists(select 1 from public.ppas where id = target_id) into target_exists;
  elsif target_type = 'review' then
    select exists(select 1 from public.reviews where id = target_id) into target_exists;
  elsif target_type = 'issue' then
    select exists(select 1 from public.issues where id = target_id) into target_exists;
  elsif target_type = 'question' then
    select exists(select 1 from public.questions where id = target_id) into target_exists;
  else
    select exists(select 1 from public.answers where id = target_id) into target_exists;
  end if;

  if not target_exists then
    return false;
  end if;

  if action_type = 'delete' then
    delete from public.reports where reports.target_type = moderate_public_item.target_type
      and reports.target_id = moderate_public_item.target_id;
    if target_type = 'review' then
      delete from public.reviews where id = target_id;
    elsif target_type = 'issue' then
      delete from public.issues where id = target_id;
    elsif target_type = 'question' then
      delete from public.questions where id = target_id;
    else
      delete from public.answers where id = target_id;
    end if;
  elsif target_type = 'ppa' then
    update public.ppas
      set status = case when action_type = 'hide' then 'hidden' else 'visible' end,
          report_count = case when action_type = 'restore' then 0 else report_count end
      where id = target_id;
  elsif target_type = 'review' then
    update public.reviews
      set status = case when action_type = 'hide' then 'hidden' else 'visible' end,
          report_count = case when action_type = 'restore' then 0 else report_count end
      where id = target_id;
  elsif target_type = 'issue' then
    update public.issues
      set status = case when action_type = 'hide' then 'hidden' else 'visible' end,
          report_count = case when action_type = 'restore' then 0 else report_count end
      where id = target_id;
  elsif target_type = 'question' then
    update public.questions
      set status = case when action_type = 'hide' then 'hidden' else 'visible' end,
          report_count = case when action_type = 'restore' then 0 else report_count end
      where id = target_id;
  else
    update public.answers
      set status = case when action_type = 'hide' then 'hidden' else 'visible' end,
          report_count = case when action_type = 'restore' then 0 else report_count end
      where id = target_id;
  end if;

  if action_type = 'restore' then
    delete from public.reports where reports.target_type = moderate_public_item.target_type
      and reports.target_id = moderate_public_item.target_id;
  end if;

  insert into public.admin_actions (action, target_type, target_id)
  values (action_type, target_type, target_id);
  return true;
end;
$$;

create or replace function public.record_public_report(
  target_type text,
  target_id uuid,
  visitor_hash text
) returns table (accepted boolean, new_count integer, is_hidden boolean)
language sql
security definer
set search_path = ''
as $$
  select * from public.record_public_report(target_type, target_id, visitor_hash, null);
$$;

revoke all on function public.claim_admin_login_attempt(text) from public, anon, authenticated;
grant execute on function public.claim_admin_login_attempt(text) to service_role;
revoke all on function public.record_public_report(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_public_report(text, uuid, text, text) to service_role;
revoke all on function public.record_public_report(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_public_report(text, uuid, text) to service_role;
revoke all on function public.moderate_public_item(text, text, uuid) from public, anon, authenticated;
grant execute on function public.moderate_public_item(text, text, uuid) to service_role;

-- Reassert the established service-role-only function permissions at this migration boundary.
revoke all on function public.claim_public_submission(text, text) from public, anon, authenticated;
grant execute on function public.claim_public_submission(text, text) to service_role;
revoke all on function public.release_public_submission(uuid) from public, anon, authenticated;
grant execute on function public.release_public_submission(uuid) to service_role;
revoke all on function public.record_feed_me_too(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_feed_me_too(text, uuid, text) to service_role;
revoke all on function public.delete_public_item(text, uuid, text) from public, anon, authenticated;
grant execute on function public.delete_public_item(text, uuid, text) to service_role;
revoke all on function public.edit_public_item(text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.edit_public_item(text, uuid, text, jsonb) to service_role;
