-- Optional LinkedIn and GitHub handles on a profile, so visitors can follow and connect with the person.
-- Only the handle is stored (the app builds the address), so a profile cannot link anywhere else.
-- Rows are already covered by the profiles policies: anon reads published profiles, owners write their own.

alter table public.profiles
  add column github_login text check (github_login ~ '^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$'),
  add column linkedin_handle text check (linkedin_handle ~ '^[A-Za-z0-9%_-]{3,100}$');

grant select (github_login, linkedin_handle) on public.profiles to anon, authenticated;
grant insert (github_login, linkedin_handle), update (github_login, linkedin_handle) on public.profiles to authenticated;
