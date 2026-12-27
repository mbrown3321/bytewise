-- MAT-278: XP, streaks, activity and the leaderboard read completions instead
-- of xp_events, and readers' latest answers come from attempts. Writes still
-- go to the old tables, and MAT-277's triggers copy them across. Signatures
-- and grants are unchanged. xp_events keeps its indexes until MAT-280 drops it,
-- so these reads are easy to switch back.

-- This week's completions across all readers, like xp_events_created_at.
create index completions_earned_at on public.completions (earned_at) include (user_id, xp);

create or replace function public.get_my_xp()
returns int
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(xp), 0)::int
  from public.completions
  where user_id = (select auth.uid());
$$;

create or replace function public.get_public_profile(p_username text)
returns table (username text, display_name text, avatar_url text, created_at timestamptz, xp int)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.display_name, p.avatar_url, p.created_at,
    (select coalesce(sum(c.xp), 0)::int from public.completions c where c.user_id = p.id)
  from public.profiles p
  where p.username = lower(p_username);
$$;

-- user_streaks, get_my_streaks and get_public_activity all read this. An
-- undone lesson keeps its day and XP.
create or replace function public.xp_by_day(p_user_id uuid)
returns table (day date, xp int)
language sql
stable
set search_path = ''
as $$
  select (c.earned_at at time zone coalesce(p.timezone, 'UTC'))::date, sum(c.xp)::int
  from public.completions c
  join public.profiles p on p.id = c.user_id
  where c.user_id = p_user_id
  group by 1;
$$;

-- See 20261211000000_weekly_leaderboard.sql for the rules.
create or replace function public.get_weekly_leaderboard(p_limit int default 50)
returns table (rank bigint, username text, display_name text, weekly_xp bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    rank() over (order by sum(c.xp) desc) as rank,
    pr.username::text,
    pr.display_name,
    sum(c.xp) as weekly_xp
  from public.completions c
  join public.profiles pr on pr.id = c.user_id
  where c.earned_at >= date_trunc('week', now(), 'UTC')
    and pr.leaderboard_opt_in
  group by pr.id
  order by rank, pr.username
  -- Anyone can call this, so keep the limit between 1 and 100.
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

-- The signed-in user's latest attempt at each of a lesson's items, per
-- language for exercises, to restore when they reopen the lesson. In the
-- database because PostgREST can't pick the latest row per item.
create function public.get_latest_attempts(p_lesson_id text)
returns table (kind text, item_id text, language text, code text, selected int[], content_hash text)
language sql
stable
set search_path = ''
as $$
  select distinct on (a.kind, a.item_id, a.language)
    a.kind, a.item_id::text, a.language, a.code, a.selected, a.content_hash
  from public.attempts a
  where a.user_id = (select auth.uid()) and a.lesson_id = p_lesson_id
  order by a.kind, a.item_id, a.language, a.created_at desc, a.id desc;
$$;

revoke all on function public.get_latest_attempts(text) from public, anon;
grant execute on function public.get_latest_attempts(text) to authenticated;
