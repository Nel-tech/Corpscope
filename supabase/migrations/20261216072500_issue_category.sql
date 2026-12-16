alter table public.issues
  add column category text;

-- Retain the closest existing tag as a single category for previously submitted issues.
update public.issues
set category = case
  when tags @> array['stipend paid']::text[] then 'stipend'
  when tags @> array['no work']::text[] then 'no_work'
  when tags @> array['accommodation']::text[] then 'accommodation'
  when tags @> array['hostile staff']::text[] then 'harassment'
  else 'other'
end;

alter table public.issues
  alter column category set default 'other',
  alter column category set not null,
  add constraint issues_category_check
    check (category in (
      'stipend',
      'no_work',
      'personal_errands',
      'accommodation',
      'safety',
      'harassment',
      'clearance',
      'other'
    ));

grant select (category) on public.issues to anon;
