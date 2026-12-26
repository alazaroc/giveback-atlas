-- "My page": a year is public whenever the profile is published, unless the owner hides it.
-- Yearbook rows only store customization (headline, story, highlights...), so publication_state goes away.
-- Existing rows become public (when their profile is published) unless hidden; the owner accepted that.

-- The old public read policy depends on publication_state, so it goes first.
drop policy "yearbooks_read_public" on public.yearbooks;

alter table public.yearbooks drop column publication_state;
alter table public.yearbooks add column hidden boolean not null default false;

create policy "yearbooks_read_public" on public.yearbooks for select to anon, authenticated
  using (not hidden
         and exists (select 1 from public.profiles p where p.owner_id = yearbooks.owner_id and p.is_published));

-- Column grants are re-stated so that `hidden` is writable by the owner and nothing else changes.
revoke insert, update on public.yearbooks from authenticated;
grant insert (year, headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft,
              hidden, revision) on public.yearbooks to authenticated;
grant update (headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft,
              hidden, revision) on public.yearbooks to authenticated;

-- A year without a row is public by default, so a visitor cannot tell "no row" from "hidden row" through the
-- table (RLS hides hidden rows entirely). This returns only the hidden years of a PUBLISHED profile: no headline,
-- story or any other column of the row.
create function public.hidden_years(p_owner_id text)
returns table (year int)
language sql
stable
security definer
set search_path = ''
as $$
  select y.year
  from public.yearbooks y
  join public.profiles p on p.owner_id = y.owner_id
  where y.owner_id = p_owner_id and y.hidden and p.is_published
$$;
revoke execute on function public.hidden_years(text) from public;
grant execute on function public.hidden_years(text) to anon, authenticated;

-- Same atomic save as before, with `hidden` instead of publication_state.
create or replace function public.save_yearbook(p_year int, p_values jsonb, p_featured uuid[])
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if coalesce(array_length(p_featured, 1), 0) > 12 then
    raise exception 'at most 12 highlights' using errcode = '22023';
  end if;

  insert into public.yearbooks (
    year, headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft,
    hidden, revision)
  values (
    p_year, p_values->>'headline', p_values->>'narrative', p_values->>'acknowledgments',
    (p_values->>'favorite_contribution_id')::uuid, coalesce(p_values->'count_visibility', '{}'::jsonb),
    p_values->>'linkedin_draft', coalesce((p_values->>'hidden')::boolean, false),
    coalesce((p_values->>'revision')::int, 1))
  on conflict (owner_id, year) do update set
    headline = excluded.headline,
    narrative = excluded.narrative,
    acknowledgments = excluded.acknowledgments,
    favorite_contribution_id = excluded.favorite_contribution_id,
    count_visibility = excluded.count_visibility,
    linkedin_draft = excluded.linkedin_draft,
    hidden = excluded.hidden,
    revision = excluded.revision
  returning id into v_id;

  delete from public.yearbook_features where yearbook_id = v_id;
  insert into public.yearbook_features (yearbook_id, contribution_id, position)
  select v_id, f.contribution_id, f.position::int
  from unnest(coalesce(p_featured, '{}'::uuid[])) with ordinality as f(contribution_id, position);

  return v_id;
end
$$;
