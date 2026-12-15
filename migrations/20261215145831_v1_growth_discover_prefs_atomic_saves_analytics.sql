-- V1 growth (spec V1-P0/P1):
--   1. Explicit, separate opt-ins: appear in Discover, and allow search engines to index the profile.
--   2. Atomic saves: a contribution with its links, and a yearbook with its highlights, in one transaction.
--      Both functions are SECURITY INVOKER, so every statement runs under the caller's RLS policies.
--   3. A privacy-light funnel table, written only by server code (service role).

-- ------------------------------------------------------------------ opt-ins
alter table public.profiles
  add column discoverable boolean not null default false,
  add column allow_indexing boolean not null default false;

grant select (discoverable, allow_indexing) on public.profiles to anon;
grant update (discoverable, allow_indexing) on public.profiles to authenticated;

create index profiles_discoverable_idx on public.profiles (published_at desc) where is_published and discoverable;

-- ---------------------------------------------------------- atomic saves
create function public.save_contribution(p_id uuid, p_values jsonb, p_urls jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if jsonb_typeof(p_urls) <> 'array' or jsonb_array_length(p_urls) = 0 then
    raise exception 'a contribution needs at least one link' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.contributions (
      category, role, title, description, first_published_at, first_published_precision, last_updated_at,
      editorial_status, visibility, provenance, source_platform, canonical_key)
    values (
      (p_values->>'category')::public.contribution_category, p_values->>'role', p_values->>'title',
      p_values->>'description', (p_values->>'first_published_at')::date,
      coalesce(p_values->>'first_published_precision', 'day'), (p_values->>'last_updated_at')::date,
      p_values->>'editorial_status', p_values->>'visibility', p_values->>'provenance',
      p_values->>'source_platform', p_values->>'canonical_key')
    returning id into v_id;
  else
    update public.contributions set
      category = (p_values->>'category')::public.contribution_category,
      role = p_values->>'role',
      title = p_values->>'title',
      description = p_values->>'description',
      first_published_at = (p_values->>'first_published_at')::date,
      first_published_precision = coalesce(p_values->>'first_published_precision', 'day'),
      last_updated_at = (p_values->>'last_updated_at')::date,
      editorial_status = p_values->>'editorial_status',
      visibility = p_values->>'visibility',
      provenance = p_values->>'provenance',
      source_platform = p_values->>'source_platform',
      canonical_key = p_values->>'canonical_key'
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'contribution not found' using errcode = 'P0002';
    end if;
  end if;

  delete from public.contribution_urls where contribution_id = v_id;
  insert into public.contribution_urls (contribution_id, url, kind, is_canonical)
  select v_id, u->>'url', u->>'kind', coalesce((u->>'is_canonical')::boolean, false)
  from jsonb_array_elements(p_urls) as u;

  return v_id;
end
$$;

create function public.save_yearbook(p_year int, p_values jsonb, p_featured uuid[])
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
    publication_state, revision)
  values (
    p_year, p_values->>'headline', p_values->>'narrative', p_values->>'acknowledgments',
    (p_values->>'favorite_contribution_id')::uuid, coalesce(p_values->'count_visibility', '{}'::jsonb),
    p_values->>'linkedin_draft', coalesce(p_values->>'publication_state', 'draft'),
    coalesce((p_values->>'revision')::int, 1))
  on conflict (owner_id, year) do update set
    headline = excluded.headline,
    narrative = excluded.narrative,
    acknowledgments = excluded.acknowledgments,
    favorite_contribution_id = excluded.favorite_contribution_id,
    count_visibility = excluded.count_visibility,
    linkedin_draft = excluded.linkedin_draft,
    publication_state = excluded.publication_state,
    revision = excluded.revision
  returning id into v_id;

  delete from public.yearbook_features where yearbook_id = v_id;
  insert into public.yearbook_features (yearbook_id, contribution_id, position)
  select v_id, f.contribution_id, f.position::int
  from unnest(coalesce(p_featured, '{}'::uuid[])) with ordinality as f(contribution_id, position);

  return v_id;
end
$$;

revoke execute on function public.save_contribution(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.save_yearbook(int, jsonb, uuid[]) from public, anon;
grant execute on function public.save_contribution(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.save_yearbook(int, jsonb, uuid[]) to authenticated;

-- ---------------------------------------------------------- funnel events
-- No user id, no email, no content: a random per-browser id, the step, an optional coarse detail.
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event text not null check (event in (
    'landing_visit', 'trial_started', 'import_completed', 'first_contribution_approved', 'yearbook_previewed',
    'signup_started', 'signup_completed', 'profile_published', 'share_link_generated', 'resource_opened')),
  visitor text not null check (visitor ~ '^[a-z0-9]{16,40}$'),
  detail text check (detail ~ '^[a-z0-9_-]{1,32}$'),
  environment text not null check (environment in ('local', 'preview', 'production')),
  day date not null default current_date,
  created_at timestamptz not null default now()
);
create index analytics_events_day_event_idx on public.analytics_events (day, event);
alter table public.analytics_events enable row level security;
-- No grants and no policies for anon or authenticated: only server code (service role) writes and reads it.
