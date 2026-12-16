alter table public.issues
  add column issue_status text not null default 'ongoing'
    check (issue_status in ('ongoing', 'resolved'));

grant select (issue_status) on public.issues to anon;

create table public.issue_me_toos (
  issue_id uuid not null references public.issues (id) on delete cascade,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  constraint issue_me_toos_issue_id_ip_hash_key unique (issue_id, ip_hash)
);

insert into public.issue_me_toos (issue_id, ip_hash)
select issues.id, reactions.ip_hash
from public.issues
cross join lateral unnest(issues.me_too_ip_hashes) as reactions(ip_hash)
on conflict (issue_id, ip_hash) do nothing;

-- Reaction hashes remain inaccessible to anon; only the service role writes this table.
alter table public.issue_me_toos enable row level security;
revoke all on public.issue_me_toos from public, anon, authenticated;
grant all on public.issue_me_toos to service_role;

create or replace function public.record_feed_me_too(
  target_type text,
  target_id uuid,
  visitor_hash text
) returns table (accepted boolean, new_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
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
    insert into public.issue_me_toos (issue_id, ip_hash)
    select issues.id, visitor_hash
    from public.issues
    join public.ppas on public.ppas.id = public.issues.ppa_id
    where issues.id = target_id
      and issues.status = 'visible'
      and public.ppas.status = 'visible'
    on conflict (issue_id, ip_hash) do nothing;

    if not found then
      return query
        select false, issues.me_too_count
        from public.issues
        where issues.id = target_id;
      return;
    end if;

    update public.issues
    set me_too_count = me_too_count + 1
    where id = target_id
    returning me_too_count into updated_count;

    return query select true, updated_count;
  else
    raise exception 'Unsupported feed post type';
  end if;
end;
$$;

revoke all on function public.record_feed_me_too(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_feed_me_too(text, uuid, text) to service_role;

alter table public.issues drop column me_too_ip_hashes;
