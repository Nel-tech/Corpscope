alter table public.reviews
  add column display_name text,
  add column me_too_count integer not null default 0 check (me_too_count >= 0),
  add column me_too_ip_hashes text[] not null default '{}';

alter table public.questions
  add column display_name text;

update public.reviews
set display_name = 'Quiet Mango ' || upper(md5(id::text))
where display_name is null;

update public.questions
set display_name = 'Quiet Mango ' || upper(md5(id::text))
where display_name is null;

alter table public.reviews alter column display_name set not null;
alter table public.questions alter column display_name set not null;

create unique index reviews_display_name_unique_idx on public.reviews (display_name);
create unique index questions_display_name_unique_idx on public.questions (display_name);

grant select (id, ppa_id, rating, tags, body, batch, status, report_count, display_name, me_too_count, created_at)
  on public.reviews to anon;
grant select (id, ppa_id, body, status, report_count, display_name, created_at)
  on public.questions to anon;

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  ppa_id uuid not null references public.ppas (id) on delete cascade,
  rating smallint check (rating between 1 and 5),
  tags text[] not null default '{}',
  body text not null check (length(btrim(body)) > 0),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  report_count integer not null default 0 check (report_count >= 0),
  me_too_count integer not null default 0 check (me_too_count >= 0),
  me_too_ip_hashes text[] not null default '{}',
  ip_hash text not null,
  delete_token_hash text not null,
  display_name text not null unique,
  created_at timestamptz not null default now()
);

create index issues_ppa_status_created_at_idx on public.issues (ppa_id, status, created_at desc);
alter table public.issues enable row level security;
revoke all on public.issues from public, anon, authenticated;

alter table public.reports drop constraint reports_target_type_check;
alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('review', 'question', 'answer', 'issue'));

-- Public readers see only visible issues whose parent PPA is also visible.
create policy "anon reads visible issues of visible PPAs"
  on public.issues for select to anon
  using (
    status = 'visible'
    and exists (
      select 1 from public.ppas
      where public.ppas.id = issues.ppa_id
        and public.ppas.status = 'visible'
    )
  );

-- Keep per-visitor reaction hashes and delete secrets private from anon and authenticated roles.
revoke select (ip_hash, delete_token_hash) on public.issues from anon, authenticated;
revoke select (me_too_ip_hashes) on public.reviews, public.issues from anon, authenticated;
grant select (id, ppa_id, rating, tags, body, status, report_count, me_too_count, display_name, created_at)
  on public.issues to anon;
grant all on public.issues to service_role;

-- A security-invoker view unions visible reviews and issues while retaining source-table RLS.
create view public.home_feed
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
    reviews.me_too_count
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
    issues.me_too_count
  from public.issues
  join public.ppas on public.ppas.id = issues.ppa_id
  where issues.status = 'visible'
    and public.ppas.status = 'visible';

grant select on public.home_feed to anon;

-- Atomically records one "Me too" per hashed IP for a visible post.
create function public.record_feed_me_too(
  target_type text,
  target_id uuid,
  visitor_hash text
) returns table (accepted boolean, new_count integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_type = 'review' then
    return query
      update public.reviews
      set me_too_count = me_too_count + 1,
          me_too_ip_hashes = array_append(me_too_ip_hashes, visitor_hash)
      where id = target_id
        and status = 'visible'
        and not (visitor_hash = any(me_too_ip_hashes))
        and exists (
          select 1 from public.ppas
          where public.ppas.id = public.reviews.ppa_id
            and public.ppas.status = 'visible'
        )
      returning true, me_too_count;
  elsif target_type = 'issue' then
    return query
      update public.issues
      set me_too_count = me_too_count + 1,
          me_too_ip_hashes = array_append(me_too_ip_hashes, visitor_hash)
      where id = target_id
        and status = 'visible'
        and not (visitor_hash = any(me_too_ip_hashes))
        and exists (
          select 1 from public.ppas
          where public.ppas.id = public.issues.ppa_id
            and public.ppas.status = 'visible'
        )
      returning true, me_too_count;
  else
    raise exception 'Unsupported feed post type';
  end if;
end;
$$;

revoke all on function public.record_feed_me_too(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_feed_me_too(text, uuid, text) to service_role;
