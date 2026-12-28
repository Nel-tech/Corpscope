-- Raises the PPA-add limit and atomically creates an optional PPA plus its first review.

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
    submission_limit := 5;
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
  values (visitor_hash, submission_type)
  returning id into new_event_id;

  return query select true, new_event_id;
end;
$$;

create or replace function public.create_public_review_with_ppa(
  selected_ppa_id uuid,
  new_ppa_name text,
  new_ppa_normalized_name text,
  new_ppa_state text,
  new_ppa_lga text,
  new_ppa_town_area text,
  new_ppa_category text,
  confirm_new_ppa boolean,
  review_rating smallint,
  review_tags text[],
  review_body text,
  review_batch text,
  visitor_hash text,
  token_hash text,
  review_display_name text
) returns table (
  accepted boolean,
  reason text,
  ppa_id uuid,
  review_id uuid,
  created_ppa boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_ppa_id uuid;
  inserted_review_id uuid;
  created_ppa_value boolean := false;
  share_accepted boolean;
  share_event_id uuid;
  ppa_accepted boolean;
  ppa_event_id uuid;
begin
  if (selected_ppa_id is null) = (new_ppa_name is null) then
    raise exception 'Choose exactly one existing PPA or new PPA';
  end if;
  if review_rating not between 1 and 5
    or review_body is null
    or length(btrim(review_body)) < 50
    or visitor_hash is null
    or token_hash is null
    or review_display_name is null
  then
    raise exception 'Invalid review submission';
  end if;

  if selected_ppa_id is not null then
    select ppas.id into resolved_ppa_id
    from public.ppas
    where ppas.id = selected_ppa_id
      and ppas.status = 'visible';
    if resolved_ppa_id is null then
      return query select false, 'unavailable'::text, null::uuid, null::uuid, false;
      return;
    end if;
  else
    if new_ppa_normalized_name is null
      or new_ppa_state is null
      or new_ppa_category is null
      or new_ppa_category not in ('school', 'bank', 'hospital', 'government', 'ngo', 'other')
      or length(btrim(new_ppa_name)) < 3
    then
      raise exception 'Invalid new PPA details';
    end if;

    select ppas.id into resolved_ppa_id
    from public.ppas
    where ppas.normalized_name = new_ppa_normalized_name
      and ppas.state = new_ppa_state
      and (new_ppa_lga is null or ppas.lga = new_ppa_lga)
    limit 1;
        if resolved_ppa_id is not null then
      if not coalesce(confirm_new_ppa, false) then
        return query select false, 'duplicate'::text, null::uuid, null::uuid, false;
        return;
      end if;
      if nullif(btrim(coalesce(new_ppa_town_area, '')), '') is null then
        return query select false, 'town_required'::text, null::uuid, null::uuid, false;
        return;
      end if;
    end if;
  end if;

  select slot.accepted, slot.event_id
    into share_accepted, share_event_id
  from public.claim_public_submission(visitor_hash, 'share') as slot;
  if not share_accepted then
    return query select false, 'share_limit'::text, null::uuid, null::uuid, false;
    return;
  end if;

  if selected_ppa_id is null then
    select slot.accepted, slot.event_id
      into ppa_accepted, ppa_event_id
    from public.claim_public_submission(visitor_hash, 'ppa') as slot;
    if not ppa_accepted then
      perform public.release_public_submission(share_event_id);
      return query select false, 'ppa_limit'::text, null::uuid, null::uuid, false;
      return;
    end if;

    insert into public.ppas (
      name, normalized_name, state, lga, town_area, category, status
    ) values (
      btrim(new_ppa_name),
      new_ppa_normalized_name,
      new_ppa_state,
      new_ppa_lga,
      nullif(btrim(new_ppa_town_area), ''),
      new_ppa_category,
      'visible'
    )
    returning id into resolved_ppa_id;
    created_ppa_value := true;
  end if;

  insert into public.reviews (
    ppa_id, rating, tags, body, batch, status, report_count,
    ip_hash, delete_token_hash, display_name, me_too_count
  ) values (
    resolved_ppa_id, review_rating, coalesce(review_tags, '{}'), btrim(review_body),
    nullif(btrim(review_batch), ''), 'visible', 0,
    visitor_hash, token_hash, review_display_name, 0
  )
  returning id into inserted_review_id;

  return query select true, 'created'::text, resolved_ppa_id, inserted_review_id, created_ppa_value;
end;
$$;

revoke all on function public.claim_public_submission(text, text) from public, anon, authenticated;
grant execute on function public.claim_public_submission(text, text) to service_role;
revoke all on function public.create_public_review_with_ppa(uuid, text, text, text, text, text, text, boolean, smallint, text[], text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_public_review_with_ppa(uuid, text, text, text, text, text, text, boolean, smallint, text[], text, text, text, text, text)
  to service_role;
