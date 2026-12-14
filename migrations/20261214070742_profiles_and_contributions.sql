-- Giveback Yearbook: initial schema.
-- Rules (spec design §3): every table has grants, RLS and policies here; owner columns are text = auth.uid();
-- anonymous visitors only read what an owner published; server-only columns are excluded from user grants.

create schema if not exists private;

create function private.touch_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create type public.contribution_category as enum (
  'open_source_projects', 'open_source_collaborations', 'shared_apps',
  'articles_resources', 'talks_workshops', 'community_events'
);

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  owner_id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  bio text check (char_length(bio) <= 400),
  badges text[] not null default '{}' check (cardinality(badges) <= 6),
  locale text not null default 'en' check (locale in ('en', 'es')),
  is_published boolean not null default false,
  published_at timestamptz,
  consent_at timestamptz,
  count_visibility jsonb not null default '{}'::jsonb,
  verified_github_login text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_published or consent_at is not null)
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

alter table public.profiles enable row level security;
create policy "profiles_read_published" on public.profiles for select to anon, authenticated
  using (is_published);
create policy "profiles_read_own" on public.profiles for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "profiles_delete_own" on public.profiles for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select (owner_id, slug, display_name, bio, badges, locale, is_published, published_at,
              count_visibility, verified_github_login, is_demo) on public.profiles to anon;
grant select on public.profiles to authenticated;
grant insert (slug, display_name, bio, badges, locale) on public.profiles to authenticated;
grant update (slug, display_name, bio, badges, locale, is_published, published_at, consent_at, count_visibility)
  on public.profiles to authenticated;
grant delete on public.profiles to authenticated;

-- ----------------------------------------------------------- contributions
create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  category public.contribution_category not null,
  role text not null check (role in ('creator', 'maintainer', 'contributor', 'author', 'speaker',
                                     'organizer', 'host', 'volunteer')),
  title text not null check (char_length(title) between 3 and 160),
  description text check (char_length(description) <= 600),
  first_published_at date,
  last_updated_at date,
  editorial_status text not null default 'draft' check (editorial_status in ('draft', 'approved')),
  visibility text not null default 'visible' check (visibility in ('visible', 'hidden')),
  provenance text not null default 'declared' check (provenance in ('discovered', 'url_sourced', 'declared')),
  verified boolean not null default false,
  source_platform text check (source_platform in ('github', 'devto', 'rss', 'web', 'manual')),
  canonical_key text not null check (char_length(canonical_key) <= 2100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, canonical_key)
);
create index contributions_owner_idx on public.contributions (owner_id);
create trigger contributions_touch before update on public.contributions
  for each row execute function private.touch_updated_at();

alter table public.contributions enable row level security;
create policy "contributions_read_public" on public.contributions for select to anon, authenticated
  using (editorial_status = 'approved' and visibility = 'visible'
         and exists (select 1 from public.profiles p where p.owner_id = contributions.owner_id and p.is_published));
create policy "contributions_read_own" on public.contributions for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "contributions_insert_own" on public.contributions for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "contributions_update_own" on public.contributions for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "contributions_delete_own" on public.contributions for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select on public.contributions to anon, authenticated;
grant insert (category, role, title, description, first_published_at, last_updated_at, editorial_status,
              visibility, provenance, source_platform, canonical_key) on public.contributions to authenticated;
grant update (category, role, title, description, first_published_at, last_updated_at, editorial_status,
              visibility, provenance, source_platform, canonical_key) on public.contributions to authenticated;
grant delete on public.contributions to authenticated;

-- ------------------------------------------------------- contribution_urls
create table public.contribution_urls (
  id uuid primary key default gen_random_uuid(),
  contribution_id uuid not null references public.contributions(id) on delete cascade,
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2000),
  kind text not null check (kind in ('app', 'repo', 'article', 'event', 'recording', 'slides', 'other')),
  is_canonical boolean not null default false,
  created_at timestamptz not null default now(),
  unique (contribution_id, url)
);
create index contribution_urls_owner_idx on public.contribution_urls (owner_id);
create index contribution_urls_contribution_idx on public.contribution_urls (contribution_id);

alter table public.contribution_urls enable row level security;
create policy "urls_read_public" on public.contribution_urls for select to anon, authenticated
  using (exists (select 1 from public.contributions c where c.id = contribution_urls.contribution_id));
create policy "urls_insert_own" on public.contribution_urls for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.contributions c where c.id = contribution_id and c.owner_id = (select auth.uid())));
create policy "urls_update_own" on public.contribution_urls for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "urls_delete_own" on public.contribution_urls for delete to authenticated
  using (owner_id = (select auth.uid()));

grant select on public.contribution_urls to anon, authenticated;
grant insert (contribution_id, url, kind, is_canonical) on public.contribution_urls to authenticated;
grant update (url, kind, is_canonical) on public.contribution_urls to authenticated;
grant delete on public.contribution_urls to authenticated;

-- ---------------------------------------------------------------- imports
create table public.import_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  type text not null check (type in ('github', 'devto', 'rss')),
  username_or_url text not null check (char_length(username_or_url) between 1 and 500),
  status text not null default 'idle' check (status in ('idle', 'running', 'ok', 'empty', 'error', 'rate_limited')),
  error text check (char_length(error) <= 500),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, type, username_or_url)
);
create index import_sources_owner_idx on public.import_sources (owner_id);

alter table public.import_sources enable row level security;
create policy "sources_own_select" on public.import_sources for select to authenticated using (owner_id = (select auth.uid()));
create policy "sources_own_insert" on public.import_sources for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "sources_own_update" on public.import_sources for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sources_own_delete" on public.import_sources for delete to authenticated using (owner_id = (select auth.uid()));
grant select, delete on public.import_sources to authenticated;
grant insert (type, username_or_url, status, error, last_checked_at) on public.import_sources to authenticated;
grant update (status, error, last_checked_at) on public.import_sources to authenticated;

create table public.import_candidates (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  import_source_id uuid not null references public.import_sources(id) on delete cascade,
  external_id text not null check (char_length(external_id) <= 500),
  canonical_key text not null check (char_length(canonical_key) <= 2100),
  parsed jsonb not null,
  verified boolean not null default false,
  suggested_contribution_id uuid references public.contributions(id) on delete set null,
  review_state text not null default 'pending' check (review_state in ('pending', 'accepted', 'rejected', 'merged')),
  imported_at timestamptz not null default now(),
  unique (owner_id, canonical_key)
);
create index import_candidates_owner_idx on public.import_candidates (owner_id);

alter table public.import_candidates enable row level security;
create policy "candidates_own_select" on public.import_candidates for select to authenticated using (owner_id = (select auth.uid()));
create policy "candidates_own_insert" on public.import_candidates for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.import_sources s where s.id = import_source_id and s.owner_id = (select auth.uid())));
create policy "candidates_own_update" on public.import_candidates for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "candidates_own_delete" on public.import_candidates for delete to authenticated using (owner_id = (select auth.uid()));
grant select, delete on public.import_candidates to authenticated;
grant insert (import_source_id, external_id, canonical_key, parsed, suggested_contribution_id, review_state)
  on public.import_candidates to authenticated;
grant update (parsed, suggested_contribution_id, review_state) on public.import_candidates to authenticated;

-- --------------------------------------------------------------- yearbooks
create table public.yearbooks (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  headline text check (char_length(headline) <= 120),
  narrative text check (char_length(narrative) <= 1200),
  acknowledgments text check (char_length(acknowledgments) <= 600),
  favorite_contribution_id uuid references public.contributions(id) on delete set null,
  count_visibility jsonb not null default '{}'::jsonb,
  linkedin_draft text check (char_length(linkedin_draft) <= 3000),
  publication_state text not null default 'draft' check (publication_state in ('draft', 'published')),
  revision int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, year)
);
create index yearbooks_owner_idx on public.yearbooks (owner_id);
create trigger yearbooks_touch before update on public.yearbooks
  for each row execute function private.touch_updated_at();

alter table public.yearbooks enable row level security;
create policy "yearbooks_read_public" on public.yearbooks for select to anon, authenticated
  using (publication_state = 'published'
         and exists (select 1 from public.profiles p where p.owner_id = yearbooks.owner_id and p.is_published));
create policy "yearbooks_read_own" on public.yearbooks for select to authenticated using (owner_id = (select auth.uid()));
create policy "yearbooks_insert_own" on public.yearbooks for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "yearbooks_update_own" on public.yearbooks for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "yearbooks_delete_own" on public.yearbooks for delete to authenticated using (owner_id = (select auth.uid()));
grant select on public.yearbooks to anon, authenticated;
grant insert (year, headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft,
              publication_state, revision) on public.yearbooks to authenticated;
grant update (headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft,
              publication_state, revision) on public.yearbooks to authenticated;
grant delete on public.yearbooks to authenticated;

create table public.yearbook_features (
  yearbook_id uuid not null references public.yearbooks(id) on delete cascade,
  contribution_id uuid not null references public.contributions(id) on delete cascade,
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  position int not null check (position between 1 and 12),
  primary key (yearbook_id, contribution_id)
);
create index yearbook_features_owner_idx on public.yearbook_features (owner_id);

alter table public.yearbook_features enable row level security;
create policy "features_read_public" on public.yearbook_features for select to anon, authenticated
  using (exists (select 1 from public.yearbooks y where y.id = yearbook_id)
         and exists (select 1 from public.contributions c where c.id = contribution_id));
create policy "features_insert_own" on public.yearbook_features for insert to authenticated
  with check (owner_id = (select auth.uid())
    and exists (select 1 from public.yearbooks y where y.id = yearbook_id and y.owner_id = (select auth.uid()))
    and exists (select 1 from public.contributions c where c.id = contribution_id and c.owner_id = (select auth.uid())));
create policy "features_update_own" on public.yearbook_features for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "features_delete_own" on public.yearbook_features for delete to authenticated using (owner_id = (select auth.uid()));
grant select on public.yearbook_features to anon, authenticated;
grant insert (yearbook_id, contribution_id, position) on public.yearbook_features to authenticated;
grant update (position) on public.yearbook_features to authenticated;
grant delete on public.yearbook_features to authenticated;

-- ------------------------------------------------------- server-only cache
-- Public upstream metadata (GitHub/DEV.to/feeds), written and read by server code as service_role only.
create table public.public_fetch_cache (
  key text primary key check (char_length(key) <= 600),
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);
alter table public.public_fetch_cache enable row level security;
-- No grants and no policies for anon or authenticated: only service_role reaches it.
