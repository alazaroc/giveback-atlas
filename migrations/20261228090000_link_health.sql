-- Link health: a scheduled server job records whether each source link still answers.
-- Written only by service_role (no insert/update grant covers these columns); readable with the rest of the row.
alter table public.contribution_urls
  add column check_status text check (check_status in ('ok', 'broken')),
  add column checked_at timestamptz;

-- The job takes the least recently checked links first; never-checked links (null) come first.
create index contribution_urls_checked_idx on public.contribution_urls (checked_at nulls first);
