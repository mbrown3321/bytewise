-- MAT-115: daily streaks and the activity heatmap, calculated from xp_events
-- in the user's timezone.

-- True for a timezone name Postgres can convert to. The pattern keeps out
-- offsets like "+05:30", which Postgres reads with the sign flipped.
create function public.is_timezone(p_name text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name !~ '^[A-Za-z][A-Za-z0-9_]*(/[A-Za-z0-9_+-]+)*$' then
    return false;
  end if;
  perform timestamptz 'epoch' at time zone p_name;
  return true;
exception when invalid_parameter_value then
  return false;
end;
$$;

-- The profiles check runs it as the user saving their profile.
revoke all on function public.is_timezone(text) from public, anon;
grant execute on function public.is_timezone(text) to authenticated, service_role;

-- An IANA name such as America/Chicago. Null until the browser's timezone is
-- saved on the first signed-in visit; days are in UTC until then.
alter table public.profiles add column timezone text
  constraint profiles_timezone check (public.is_timezone(timezone));

-- XP per day in the user's timezone, for the functions below.
create function public.xp_by_day(p_user_id uuid)
returns table (day date, xp int)
language sql
stable
set search_path = ''
as $$
  select (e.created_at at time zone coalesce(p.timezone, 'UTC'))::date, sum(e.amount)::int
  from public.xp_events e
  join public.profiles p on p.id = e.user_id
  where e.user_id = p_user_id
  group by 1;
$$;

-- Today's date for the user and their streaks: runs of consecutive days with
-- XP. The current streak lasts until a whole day is missed, so one that ends
-- yesterday still counts.
create function public.user_streaks(p_user_id uuid)
returns table (today date, current_streak int, longest_streak int)
language sql
stable
set search_path = ''
as $$
  with runs as (
    -- Consecutive days minus their row number all give the same date.
    select max(d.day) as last_day, count(*)::int as length
    from (
      select day, day - (row_number() over (order by day))::int as run
      from public.xp_by_day(p_user_id)
    ) d
    group by d.run
  ),
  clock as (
    select (now() at time zone coalesce(p.timezone, 'UTC'))::date as today
    from public.profiles p
    where p.id = p_user_id
  )
  select
    c.today,
    coalesce((select max(r.length) from runs r where r.last_day >= c.today - 1), 0),
    coalesce((select max(r.length) from runs r), 0)
  from clock c;
$$;

-- These take any user id, so only the functions below may call them.
revoke all on function public.xp_by_day(uuid) from public, anon, authenticated;
revoke all on function public.user_streaks(uuid) from public, anon, authenticated;

-- The signed-in user's streaks, for the header.
create function public.get_my_streaks()
returns table (current_streak int, longest_streak int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.current_streak, s.longest_streak from public.user_streaks((select auth.uid())) s;
$$;

revoke all on function public.get_my_streaks() from public, anon;
grant execute on function public.get_my_streaks() to authenticated;

-- A public profile's streaks and heatmap, or no row for an unknown username.
-- xp_by_day maps dates to XP ({"2026-12-07": 70}) for the last 371 days, the
-- most that 53 calendar weeks can show.
create function public.get_public_activity(p_username text)
returns table (today date, current_streak int, longest_streak int, xp_by_day jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.today, s.current_streak, s.longest_streak, (
    select coalesce(jsonb_object_agg(d.day, d.xp), '{}'::jsonb)
    from public.xp_by_day(p.id) d
    where d.day > s.today - 371
  )
  from public.profiles p
  cross join lateral public.user_streaks(p.id) s
  where p.username = lower(p_username);
$$;

revoke all on function public.get_public_activity(text) from public;
grant execute on function public.get_public_activity(text) to anon, authenticated;
