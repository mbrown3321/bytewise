-- MAT-117: earned badges on public profiles.

-- The badges a public profile has earned, dated in the user's timezone like
-- the heatmap (20261207220000_streaks.sql). An unknown username and a profile
-- without badges both return no rows.
create function public.get_public_badges(p_username text)
returns table (achievement_id text, earned_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select a.achievement_id, (a.earned_at at time zone coalesce(p.timezone, 'UTC'))::date
  from public.user_achievements a
  join public.profiles p on p.id = a.user_id
  where p.username = lower(p_username);
$$;

revoke all on function public.get_public_badges(text) from public;
grant execute on function public.get_public_badges(text) to anon, authenticated;
