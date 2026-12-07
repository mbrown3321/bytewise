-- MAT-114: award XP in the same write that earns it, and expose XP totals.
--
-- Triggers replace the award_xp RPC (MAT-113, never called by the app), so a
-- completed lesson or passed exercise can't end up without its XP.

drop function public.award_xp(text, text, text, text);

-- The XP for each reason. Changing an amount affects future awards only.
create function public.xp_amount(p_reason text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'lesson_completed' then 50
    when 'exercise_passed' then 20
  end;
$$;

revoke all on function public.xp_amount(text) from public, anon, authenticated;

-- Both run as the table owner, since users can't write xp_events. An item that
-- already earned XP is skipped, so undoing and repeating a lesson, or passing
-- an exercise again, earns nothing more. created_at is always now(): users can
-- set lesson_progress.completed_at themselves.
--
-- Users can still fake progress rows (exercises are checked in the browser,
-- and the curriculum isn't in the database), and so fake XP. That's fine for
-- badges and streaks but not for a competitive leaderboard (MAT-118).
create function public.award_lesson_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug)
  values (
    new.user_id, public.xp_amount('lesson_completed'), 'lesson_completed',
    new.track_slug, new.module_slug, new.lesson_slug
  )
  on conflict on constraint xp_events_once do nothing;
  return null;
end;
$$;

create function public.award_exercise_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id)
  values (
    new.user_id, public.xp_amount('exercise_passed'), 'exercise_passed',
    new.track_slug, new.module_slug, new.lesson_slug, new.exercise_id
  )
  on conflict on constraint xp_events_once do nothing;
  return null;
end;
$$;

revoke all on function public.award_lesson_xp() from public, anon, authenticated;
revoke all on function public.award_exercise_xp() from public, anon, authenticated;

create trigger lesson_progress_award_xp
  after insert or update on public.lesson_progress
  for each row when (new.status = 'completed')
  execute function public.award_lesson_xp();

create trigger exercise_attempts_award_xp
  after insert on public.exercise_attempts
  for each row when (new.passed)
  execute function public.award_exercise_xp();

-- Backfill progress made before the triggers, dated when it happened so
-- streaks come out right. Users can set completed_at, so keep it between their
-- sign-up and now.
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, created_at)
select p.user_id, public.xp_amount('lesson_completed'), 'lesson_completed',
  p.track_slug, p.module_slug, p.lesson_slug,
  greatest(least(p.completed_at, now()), u.created_at)
from public.lesson_progress p
join auth.users u on u.id = p.user_id
where p.status = 'completed'
on conflict on constraint xp_events_once do nothing;

insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id, created_at)
select user_id, public.xp_amount('exercise_passed'), 'exercise_passed',
  track_slug, module_slug, lesson_slug, exercise_id, min(created_at)
from public.exercise_attempts
where passed
group by user_id, track_slug, module_slug, lesson_slug, exercise_id
on conflict on constraint xp_events_once do nothing;

-- The signed-in user's total XP, for the header.
create function public.get_my_xp()
returns int
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::int
  from public.xp_events
  where user_id = (select auth.uid());
$$;

revoke all on function public.get_my_xp() from public, anon;
grant execute on function public.get_my_xp() to authenticated;

-- Adds total XP to the public profile. A new return column means dropping and
-- recreating the function, grants included.
drop function public.get_public_profile(text);

create function public.get_public_profile(p_username text)
returns table (username text, display_name text, avatar_url text, created_at timestamptz, xp int)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.display_name, p.avatar_url, p.created_at,
    (select coalesce(sum(e.amount), 0)::int from public.xp_events e where e.user_id = p.id)
  from public.profiles p
  where p.username = lower(p_username);
$$;

revoke execute on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;
