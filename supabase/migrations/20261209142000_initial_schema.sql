create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgtap with schema extensions;

create table public.ppas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  normalized_name text not null check (length(btrim(normalized_name)) > 0),
  state text not null check (length(btrim(state)) > 0),
  lga text not null check (length(btrim(lga)) > 0),
  category text not null check (category in ('school', 'bank', 'hospital', 'government', 'ngo', 'other')),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  unique (normalized_name, state, lga)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  ppa_id uuid not null references public.ppas (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  tags text[] not null default '{}',
  body text not null check (length(btrim(body)) > 0),
  batch text,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  report_count integer not null default 0 check (report_count >= 0),
  ip_hash text not null,
  delete_token_hash text not null,
  created_at timestamptz not null default now(),
  unique (ppa_id, ip_hash)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  ppa_id uuid not null references public.ppas (id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  report_count integer not null default 0 check (report_count >= 0),
  ip_hash text not null,
  delete_token_hash text not null,
  created_at timestamptz not null default now()
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  body text not null check (length(btrim(body)) > 0),
  batch text,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  report_count integer not null default 0 check (report_count >= 0),
  ip_hash text not null,
  delete_token_hash text not null,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('review', 'question', 'answer')),
  target_id uuid not null,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  unique (target_type, target_id, ip_hash)
);

create index ppas_normalized_name_trgm_idx
  on public.ppas using gin (normalized_name extensions.gin_trgm_ops);
create index ppas_state_lga_idx on public.ppas (state, lga);
create index reviews_ppa_status_created_at_idx on public.reviews (ppa_id, status, created_at desc);
create index questions_ppa_status_created_at_idx on public.questions (ppa_id, status, created_at desc);
create index answers_question_status_created_at_idx on public.answers (question_id, status, created_at desc);
create index reports_target_idx on public.reports (target_type, target_id);

alter table public.ppas enable row level security;
alter table public.reviews enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.reports enable row level security;

-- Public readers can see only PPAs explicitly marked visible.
create policy "anon reads visible PPAs"
  on public.ppas for select to anon
  using (status = 'visible');

-- A review is public only while both it and its PPA are visible.
create policy "anon reads visible reviews of visible PPAs"
  on public.reviews for select to anon
  using (
    status = 'visible'
    and exists (
      select 1 from public.ppas
      where public.ppas.id = reviews.ppa_id
        and public.ppas.status = 'visible'
    )
  );

-- A question is public only while it and its PPA are visible.
create policy "anon reads visible questions of visible PPAs"
  on public.questions for select to anon
  using (
    status = 'visible'
    and exists (
      select 1 from public.ppas
      where public.ppas.id = questions.ppa_id
        and public.ppas.status = 'visible'
    )
  );

-- An answer is public only while it, its question, and that question's PPA are visible.
create policy "anon reads visible answers of visible questions and PPAs"
  on public.answers for select to anon
  using (
    status = 'visible'
    and exists (
      select 1
      from public.questions
      join public.ppas on public.ppas.id = public.questions.ppa_id
      where public.questions.id = answers.question_id
        and public.questions.status = 'visible'
        and public.ppas.status = 'visible'
    )
  );

-- Reports have no public policy; only the service role may access them.

grant usage on schema public to anon, service_role;

revoke all on public.ppas, public.reviews, public.questions, public.answers, public.reports
  from anon, authenticated;
revoke select (ip_hash, delete_token_hash) on public.reviews, public.questions, public.answers
  from anon, authenticated;

grant select (id, name, normalized_name, state, lga, category, status, created_at)
  on public.ppas to anon;
grant select (id, ppa_id, rating, tags, body, batch, status, report_count, created_at)
  on public.reviews to anon;
grant select (id, ppa_id, body, status, report_count, created_at)
  on public.questions to anon;
grant select (id, question_id, body, batch, status, report_count, created_at)
  on public.answers to anon;

grant all on public.ppas, public.reviews, public.questions, public.answers, public.reports
  to service_role;
