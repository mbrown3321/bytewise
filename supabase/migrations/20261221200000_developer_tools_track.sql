-- The Containers and Databases modules moved from the cs-for-working-devs
-- track to developer-tools (MAT-240). Rows are keyed by curriculum slugs, so
-- move them too, or readers lose their progress and can earn the XP again.
--
-- Run this after the site that serves the new track is deployed: until then,
-- the old site keeps saving rows under the old slug, and they wouldn't move.
-- Running it again moves any that were saved late.
--
-- Between the deploy and this migration, readers can save rows under the new
-- slug too. Where old and new rows collide on a unique key, they're merged:
-- XP keeps the old event, which has the date it was really earned (streaks
-- and the weekly leaderboard use it), and progress keeps the new row, with
-- the old completion if the new row has none.

-- XP first. Moving a completed lesson_progress row fires its award trigger,
-- which then finds the moved XP and adds nothing.
delete from public.xp_events new
where new.track_slug = 'developer-tools'
  and new.module_slug in ('containers', 'databases')
  and exists (
    select 1 from public.xp_events old
    where old.user_id = new.user_id
      and old.reason = new.reason
      and old.track_slug = 'cs-for-working-devs'
      and old.module_slug = new.module_slug
      and old.lesson_slug = new.lesson_slug
      and old.exercise_id is not distinct from new.exercise_id
      and old.question_id is not distinct from new.question_id
  );

update public.xp_events set track_slug = 'developer-tools'
where track_slug = 'cs-for-working-devs' and module_slug in ('containers', 'databases');

-- A lesson completed under the old slug stays completed, even if the reader
-- has since reopened it under the new one.
update public.lesson_progress new
set status = 'completed', completed_at = old.completed_at
from public.lesson_progress old
where old.track_slug = 'cs-for-working-devs'
  and old.module_slug in ('containers', 'databases')
  and old.status = 'completed'
  and new.status <> 'completed'
  and new.user_id = old.user_id
  and new.track_slug = 'developer-tools'
  and new.module_slug = old.module_slug
  and new.lesson_slug = old.lesson_slug;

delete from public.lesson_progress old
using public.lesson_progress new
where old.track_slug = 'cs-for-working-devs'
  and old.module_slug in ('containers', 'databases')
  and new.user_id = old.user_id
  and new.track_slug = 'developer-tools'
  and new.module_slug = old.module_slug
  and new.lesson_slug = old.lesson_slug;

update public.lesson_progress set track_slug = 'developer-tools'
where track_slug = 'cs-for-working-devs' and module_slug in ('containers', 'databases');

-- Attempts and answers are a history with no unique key, so they all move.
update public.exercise_attempts set track_slug = 'developer-tools'
where track_slug = 'cs-for-working-devs' and module_slug in ('containers', 'databases');

update public.quiz_answers set track_slug = 'developer-tools'
where track_slug = 'cs-for-working-devs' and module_slug in ('containers', 'databases');
