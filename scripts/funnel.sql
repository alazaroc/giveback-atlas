-- Privacy-light funnel (docs/analytics.md): distinct browsers per step over the last 30 days.
-- Counts are of random per-browser ids; there are no user ids, emails or content to join with.
select
  event,
  count(distinct visitor) as browsers,
  count(*) as events
from public.analytics_events
where day >= current_date - 30
  and environment <> 'local'
group by event
order by array_position(array[
  'landing_visit', 'trial_started', 'import_completed', 'first_contribution_approved', 'yearbook_previewed',
  'signup_started', 'signup_completed', 'profile_published', 'share_link_generated', 'resource_opened'], event);
