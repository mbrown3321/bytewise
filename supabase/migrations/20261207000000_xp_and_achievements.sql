-- MAT-113: xp_events (one row per XP award) and user_achievements (earned
-- badges).

-- xp_events ------------------------------------------------------------------

-- Streaks and weekly XP are calculated from this table. Like lesson_progress,
-- rows are keyed by curriculum slugs: renaming a slug needs a migration here
-- too, or the renamed item can earn XP again.
create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount int not null
    constraint xp_events_amount check (amount > 0),
  reason text not null
    constraint xp_events_reason check (reason in ('lesson_completed', 'exercise_passed')),
  track_slug public.slug not null,
  module_slug public.slug not null,
  lesson_slug public.slug not null,
  exercise_id public.slug,
  created_at timestamptz not null default now(),
  constraint xp_events_exercise_id check (
    (reason = 'exercise_passed') = (exercise_id is not null)
  ),
  -- Each lesson and exercise earns XP once. Lessons have no exercise_id, so
  -- nulls have to count as equal.
  constraint xp_events_once unique nulls not distinct
    (user_id, reason, track_slug, module_slug, lesson_slug, exercise_id)
);

-- A user's active days and weekly totals.
create index xp_events_user_created_at on public.xp_events (user_id, created_at);

alter table public.xp_events enable row level security;

create policy "Users can read their own XP events"
  on public.xp_events for select to authenticated
  using ((select auth.uid()) = user_id);

-- Reads only; writes go through award_xp.
revoke all on public.xp_events from anon, authenticated;
grant select on public.xp_events to authenticated;

-- Awards the signed-in user XP for a lesson they completed or, with
-- p_exercise_id, an exercise they passed. Returns the XP awarded: 0 when this
-- item already earned it. The amounts are set here, so callers can't choose
-- them.
--
-- The award needs a matching lesson_progress or exercise_attempts row. Users
-- can fake those (exercises are checked in the browser, and the curriculum
-- isn't in the database), which is fine for badges and streaks but not for a
-- competitive leaderboard (MAT-118).
--
-- Errors: 28000 signed out, 22023 nothing to award XP for.
create function public.award_xp(
  p_track_slug text,
  p_module_slug text,
  p_lesson_slug text,
  p_exercise_id text default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  xp_reason text;
  xp_amount int;
begin
  if uid is null then
    raise exception 'Sign in to earn XP.' using errcode = '28000';
  end if;

  if p_exercise_id is null then
    xp_reason := 'lesson_completed';
    xp_amount := 50;
    if not exists (
      select 1 from public.lesson_progress
      where user_id = uid
        and track_slug = p_track_slug
        and module_slug = p_module_slug
        and lesson_slug = p_lesson_slug
        and status = 'completed'
    ) then
      raise exception 'Lesson not completed.' using errcode = '22023';
    end if;
  else
    xp_reason := 'exercise_passed';
    xp_amount := 20;
    if not exists (
      select 1 from public.exercise_attempts
      where user_id = uid
        and track_slug = p_track_slug
        and module_slug = p_module_slug
        and lesson_slug = p_lesson_slug
        and exercise_id = p_exercise_id
        and passed
    ) then
      raise exception 'Exercise not passed.' using errcode = '22023';
    end if;
  end if;

  insert into public.xp_events (
    user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id
  ) values (
    uid, xp_amount, xp_reason, p_track_slug, p_module_slug, p_lesson_slug, p_exercise_id
  )
  on conflict on constraint xp_events_once do nothing;

  return case when found then xp_amount else 0 end;
end;
$$;

revoke all on function public.award_xp(text, text, text, text) from public, anon;
grant execute on function public.award_xp(text, text, text, text) to authenticated;

-- user_achievements ----------------------------------------------------------

-- Badges are defined in src/achievements/, so achievement_id has no foreign
-- key. The primary key means a badge can only be earned once.
create table public.user_achievements (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  achievement_id public.slug not null
    constraint user_achievements_id_length check (char_length(achievement_id) <= 50),
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

alter table public.user_achievements enable row level security;

create policy "Users can read their own achievements"
  on public.user_achievements for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own achievements"
  on public.user_achievements for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Badge rules run in app code as the signed-in user, so users insert their own
-- rows. They can only set achievement_id: user_id and earned_at come from the
-- defaults. Earned badges can't be changed or removed.
revoke all on public.user_achievements from anon, authenticated;
grant select, insert (achievement_id) on public.user_achievements to authenticated;
