-- Owners often know only the month or the year of a contribution (spec C19).
-- The date column keeps the first day of that period; the precision says how much of it is real.
alter table public.contributions
  add column first_published_precision text not null default 'day'
    check (first_published_precision in ('year', 'month', 'day'));

grant insert (first_published_precision), update (first_published_precision) on public.contributions to authenticated;
