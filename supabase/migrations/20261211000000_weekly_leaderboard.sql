-- MAT-205: the weekly XP leaderboard.

-- This week's events across all readers. xp_events_user_created_at starts
-- with user_id, so it can't serve a range on created_at alone. The included
-- columns let the leaderboard read only the index.
create index xp_events_created_at on public.xp_events (created_at) include (user_id, amount);

-- The top p_limit (1 to 100) readers who opted in (profiles.leaderboard_opt_in), ranked
-- by XP earned since Monday 00:00 UTC. The week is the same for everyone,
-- unlike streaks, which use each reader's timezone. Ties share a rank and
-- are listed by username. All XP counts, including exercises, which readers
-- could fake (see award_xp): it's opt-in and low-stakes.
--
-- Security definer: xp_events and profiles are readable only by their owner.
-- It returns only public profile fields, and nothing about readers who
-- haven't opted in.
create function public.get_weekly_leaderboard(p_limit int default 50)
returns table (rank bigint, username text, display_name text, weekly_xp bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    rank() over (order by sum(xp.amount) desc) as rank,
    pr.username::text,
    pr.display_name,
    sum(xp.amount) as weekly_xp
  from public.xp_events xp
  join public.profiles pr on pr.id = xp.user_id
  where xp.created_at >= date_trunc('week', now(), 'UTC')
    and pr.leaderboard_opt_in
  group by pr.id
  order by rank, pr.username
  -- Anyone can call this, so keep the limit between 1 and 100.
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

revoke execute on function public.get_weekly_leaderboard(int) from public;
grant execute on function public.get_weekly_leaderboard(int) to anon, authenticated;
