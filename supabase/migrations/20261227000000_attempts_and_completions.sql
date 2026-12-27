-- MAT-277: the two progress tables that replace lesson_progress,
-- exercise_attempts, quiz_answers and xp_events (MAT-272).
--
-- They're keyed by permanent lesson id instead of track, module and lesson
-- slugs, so moving a lesson needs no migration. An item is
-- (lesson id, kind, item id). Until MAT-280, a lesson's id is its slug, so
-- lesson_id is the old lesson_slug.
--
-- The app doesn't use them yet. Until it does (MAT-278 reads, MAT-279
-- writes), triggers on the old tables copy every write across, and
-- backfill_progress() copies what was there before. progress_differences()
-- lists any user whose XP or completed lessons differ between the two.

-- attempts -------------------------------------------------------------------

-- Append-only: one row per exercise Check or quiz "Check answer".
create table public.attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id public.slug not null,
  kind text not null
    constraint attempts_kind check (kind in ('exercise', 'question')),
  item_id public.slug not null,
  -- Exercises only.
  language text
    constraint attempts_language check (language in ('python', 'javascript')),
  -- The answer: the code for an exercise, the selected option indexes
  -- (ascending) for a question.
  code text
    constraint attempts_code_size check (octet_length(code) <= 20480),
  selected int[]
    constraint attempts_selected check (
      cardinality(selected) between 1 and 20 and 0 <= all (selected)
    ),
  -- SHA-256 (hex) of what the answer was checked against: the exercise's
  -- hidden tests in that language, or the question's answer key.
  content_hash text not null
    constraint attempts_content_hash check (content_hash ~ '^[0-9a-f]{64}$'),
  passed boolean not null,
  created_at timestamptz not null default now(),
  -- The exercise_attempts or quiz_answers row this was copied from, so the
  -- backfill and the sync triggers never copy a row twice. MAT-280 drops it.
  legacy_id bigint,
  constraint attempts_answer check (
    case kind
      when 'exercise' then language is not null and code is not null and selected is null
      else language is null and code is null and selected is not null
    end
  ),
  constraint attempts_legacy_once unique (kind, legacy_id)
);

-- The latest answer per item, the rate limit, and a lesson's passes.
create index attempts_lookup
  on public.attempts (user_id, lesson_id, kind, item_id, created_at desc);

alter table public.attempts enable row level security;

create policy "Users can read their own attempts"
  on public.attempts for select to authenticated
  using ((select auth.uid()) = user_id);

-- Reads only; only the server (and the triggers below) writes.
revoke all on public.attempts from anon, authenticated;
grant select on public.attempts to authenticated;

-- completions ----------------------------------------------------------------

-- One row per user and item earned: a completed lesson (item_id is the lesson
-- id), a passed exercise, or a correctly answered question. XP, streaks and
-- the leaderboard will read earned_at and xp from here (MAT-278), so each
-- item pays once, on the date it was first earned.
--
-- A reader can mark a completed lesson not complete. That sets undone, which
-- hides the completion but keeps its XP and date, as lesson_progress's
-- in_progress status did; completing it again clears undone. updated_at is
-- when the row last changed, which the dashboard's recent lessons use.
create table public.completions (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id public.slug not null,
  kind text not null
    constraint completions_kind check (kind in ('lesson', 'exercise', 'question')),
  item_id public.slug not null,
  earned_at timestamptz not null default now(),
  xp int not null
    constraint completions_xp check (xp >= 0),
  undone boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id, kind, item_id),
  constraint completions_lesson_item check (kind <> 'lesson' or item_id = lesson_id),
  constraint completions_undone check (kind = 'lesson' or not undone)
);

-- A user's active days and XP totals.
create index completions_user_earned_at on public.completions (user_id, earned_at);

create trigger completions_set_updated_at
  before update on public.completions
  for each row execute function public.set_updated_at();

alter table public.completions enable row level security;

create policy "Users can read their own completions"
  on public.completions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.completions from anon, authenticated;
grant select on public.completions to authenticated;

-- Keeping them in sync -------------------------------------------------------

-- Whether lesson_progress shows the lesson completed. Its rows are keyed by
-- track and module too, so any completed row for the lesson counts.
create function public.legacy_lesson_completed(p_user_id uuid, p_lesson_slug text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.lesson_progress
    where user_id = p_user_id and lesson_slug = p_lesson_slug and status = 'completed'
  );
$$;

-- The completions kind for an xp_events reason. A new reason must be added
-- here as well as to xp_amount, or sync_xp_event refuses its events.
create function public.completion_kind(p_reason text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'lesson_completed' then 'lesson'
    when 'exercise_passed' then 'exercise'
    when 'question_answered' then 'question'
  end;
$$;

-- Hides a lesson's completion when lesson_progress no longer shows it
-- completed (the reader marked it not complete, or deleted the row), and shows
-- it again once it does.
create function public.sync_lesson_undone(p_user_id uuid, p_lesson_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_undone boolean := not public.legacy_lesson_completed(p_user_id, p_lesson_slug);
begin
  update public.completions
  set undone = is_undone
  where user_id = p_user_id
    and lesson_id = p_lesson_slug
    and kind = 'lesson'
    and undone <> is_undone;
end;
$$;

-- Copies attempts, earned items and lesson completion from the old tables.
-- Safe to run again: copied attempts are skipped by legacy_id, earned items by
-- the completions key, and undone is recalculated.
--
-- Completions come from xp_events, which has a row for every completed lesson,
-- passed exercise and correct answer, with the date streaks and the
-- leaderboard use. If a user has events for one lesson id under two tracks or
-- modules, the earliest wins and progress_differences() reports the user.
create function public.backfill_progress()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.attempts (
    user_id, lesson_id, kind, item_id, language, code, content_hash, passed, created_at, legacy_id
  )
  select user_id, lesson_slug, 'exercise', exercise_id, language, code, tests_hash, passed,
    created_at, id
  from public.exercise_attempts
  order by id
  on conflict on constraint attempts_legacy_once do nothing;

  insert into public.attempts (
    user_id, lesson_id, kind, item_id, selected, content_hash, passed, created_at, legacy_id
  )
  select user_id, lesson_slug, 'question', question_id, selected, key_hash, correct,
    created_at, id
  from public.quiz_answers
  order by id
  on conflict on constraint attempts_legacy_once do nothing;

  -- undone and updated_at are set here rather than by sync_lesson_undone,
  -- whose update would date updated_at now.
  insert into public.completions (
    user_id, lesson_id, kind, item_id, earned_at, xp, undone, updated_at
  )
  select distinct on (e.user_id, e.lesson_slug, k.kind, k.item_id)
    e.user_id, e.lesson_slug, k.kind, k.item_id, e.created_at, e.amount,
    k.kind = 'lesson' and not coalesce(p.completed, false),
    -- For a lesson, when its progress last changed (completed or undone).
    greatest(e.created_at, p.updated_at)
  from public.xp_events e
  cross join lateral (
    select public.completion_kind(e.reason) as kind,
      coalesce(e.exercise_id, e.question_id, e.lesson_slug) as item_id
  ) k
  left join (
    select user_id, lesson_slug, bool_or(status = 'completed') as completed,
      max(updated_at) as updated_at
    from public.lesson_progress
    group by 1, 2
  ) p on k.kind = 'lesson' and p.user_id = e.user_id and p.lesson_slug = e.lesson_slug
  order by e.user_id, e.lesson_slug, k.kind, k.item_id, e.created_at, e.id
  on conflict (user_id, lesson_id, kind, item_id) do nothing;

  -- Lessons copied by an earlier run, in case an undo or redo was missed.
  perform public.sync_lesson_undone(user_id, lesson_id)
  from public.completions
  where kind = 'lesson';
end;
$$;

-- All run as the table owner, since users can't write the new tables.
create function public.sync_exercise_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.attempts (
    user_id, lesson_id, kind, item_id, language, code, content_hash, passed, created_at, legacy_id
  ) values (
    new.user_id, new.lesson_slug, 'exercise', new.exercise_id, new.language, new.code,
    new.tests_hash, new.passed, new.created_at, new.id
  )
  on conflict on constraint attempts_legacy_once do nothing;
  return null;
end;
$$;

create function public.sync_quiz_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.attempts (
    user_id, lesson_id, kind, item_id, selected, content_hash, passed, created_at, legacy_id
  ) values (
    new.user_id, new.lesson_slug, 'question', new.question_id, new.selected, new.key_hash,
    new.correct, new.created_at, new.id
  )
  on conflict on constraint attempts_legacy_once do nothing;
  return null;
end;
$$;

-- An item earns XP once (xp_events_once), so the first event is its
-- completion. A lesson completed earlier and since undone gets no new event;
-- sync_lesson_progress clears its undone flag instead.
--
-- xp_events_once is per track and module, but completions are per lesson id:
-- if a lesson earns XP again under another path (a stale tab between a module
-- move and its slug migration), the second event is skipped here, and
-- progress_differences() reports the user.
create function public.sync_xp_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_kind text := public.completion_kind(new.reason);
begin
  if item_kind is null then
    raise exception 'No completion kind for XP reason %: add it to completion_kind.', new.reason;
  end if;
  insert into public.completions (user_id, lesson_id, kind, item_id, earned_at, xp, undone)
  values (
    new.user_id, new.lesson_slug, item_kind,
    coalesce(new.exercise_id, new.question_id, new.lesson_slug),
    new.created_at, new.amount,
    item_kind = 'lesson' and not public.legacy_lesson_completed(new.user_id, new.lesson_slug)
  )
  on conflict (user_id, lesson_id, kind, item_id) do nothing;
  return null;
end;
$$;

-- Marking a lesson not complete (or deleting its progress row) hides its
-- completion; completing it again shows it.
create function public.sync_lesson_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'DELETE' then
    perform public.sync_lesson_undone(new.user_id, new.lesson_slug);
  end if;
  -- The row's old lesson, when it was deleted or moved.
  if tg_op = 'DELETE'
    or (tg_op = 'UPDATE' and (old.user_id, old.lesson_slug) is distinct from (new.user_id, new.lesson_slug)) then
    perform public.sync_lesson_undone(old.user_id, old.lesson_slug);
  end if;
  return null;
end;
$$;

revoke all on function public.legacy_lesson_completed(uuid, text) from public, anon, authenticated;
revoke all on function public.completion_kind(text) from public, anon, authenticated;
revoke all on function public.backfill_progress() from public, anon, authenticated;
revoke all on function public.sync_exercise_attempt() from public, anon, authenticated;
revoke all on function public.sync_quiz_answer() from public, anon, authenticated;
revoke all on function public.sync_xp_event() from public, anon, authenticated;
revoke all on function public.sync_lesson_undone(uuid, text) from public, anon, authenticated;
revoke all on function public.sync_lesson_progress() from public, anon, authenticated;

create trigger exercise_attempts_sync
  after insert on public.exercise_attempts
  for each row execute function public.sync_exercise_attempt();

create trigger quiz_answers_sync
  after insert on public.quiz_answers
  for each row execute function public.sync_quiz_answer();

create trigger xp_events_sync
  after insert on public.xp_events
  for each row execute function public.sync_xp_event();

create trigger lesson_progress_sync
  after insert or delete or update of status, user_id, lesson_slug on public.lesson_progress
  for each row execute function public.sync_lesson_progress();

select public.backfill_progress();

-- Comparing them -------------------------------------------------------------

-- One row per difference between the old tables and the new: a user's total
-- XP, XP by day (UTC), completed lessons, or number of attempts. No rows means
-- they agree. Run it before switching reads (MAT-278) and before dropping the
-- old tables (MAT-280):
--   select * from public.progress_differences();
create function public.progress_differences()
returns table (user_id uuid, measure text, old_value text, new_value text)
language sql
stable
set search_path = ''
as $$
  with
  -- Days are UTC, not the reader's timezone as in streaks: completions copy
  -- their events' timestamps, so a dropped or re-dated event shows up here too.
  old_days as (
    select e.user_id, (e.created_at at time zone 'UTC')::date as day, sum(e.amount)::int as xp
    from public.xp_events e group by 1, 2
  ),
  new_days as (
    select c.user_id, (c.earned_at at time zone 'UTC')::date as day, sum(c.xp)::int as xp
    from public.completions c group by 1, 2
  ),
  old_xp as (select d.user_id, sum(d.xp)::int as xp from old_days d group by 1),
  new_xp as (select d.user_id, sum(d.xp)::int as xp from new_days d group by 1),
  old_lessons as (
    select p.user_id, string_agg(distinct p.lesson_slug, ', ' order by p.lesson_slug) as lessons
    from public.lesson_progress p where p.status = 'completed' group by 1
  ),
  new_lessons as (
    select c.user_id, string_agg(c.lesson_id, ', ' order by c.lesson_id) as lessons
    from public.completions c where c.kind = 'lesson' and not c.undone group by 1
  ),
  old_attempts as (
    select a.user_id, count(*)::int as n from (
      select x.user_id from public.exercise_attempts x
      union all
      select q.user_id from public.quiz_answers q
    ) a group by 1
  ),
  new_attempts as (
    select a.user_id, count(*)::int as n from public.attempts a group by 1
  )
  select coalesce(o.user_id, n.user_id), 'total xp', o.xp::text, n.xp::text
  from old_xp o full join new_xp n on n.user_id = o.user_id
  where o.xp is distinct from n.xp
  union all
  select coalesce(o.user_id, n.user_id), 'xp on ' || to_char(coalesce(o.day, n.day), 'YYYY-MM-DD'), o.xp::text, n.xp::text
  from old_days o full join new_days n on n.user_id = o.user_id and n.day = o.day
  where o.xp is distinct from n.xp
  union all
  select coalesce(o.user_id, n.user_id), 'completed lessons', o.lessons, n.lessons
  from old_lessons o full join new_lessons n on n.user_id = o.user_id
  where o.lessons is distinct from n.lessons
  union all
  select coalesce(o.user_id, n.user_id), 'attempts', o.n::text, n.n::text
  from old_attempts o full join new_attempts n on n.user_id = o.user_id
  where o.n is distinct from n.n
  order by 1, 2;
$$;

revoke all on function public.progress_differences() from public, anon, authenticated;
