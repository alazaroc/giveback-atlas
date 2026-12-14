-- Optional country for the Discover map (ISO 3166-1 alpha-2). Null means "not shared".
-- Visible to anonymous visitors only on published profiles, like the rest of the public profile columns.
alter table public.profiles
  add column country text check (country ~ '^[A-Z]{2}$');

create index profiles_published_country_idx on public.profiles (country) where is_published;

grant select (country) on public.profiles to anon;
grant insert (country), update (country) on public.profiles to authenticated;
