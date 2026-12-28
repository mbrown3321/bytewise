-- MAT-279: progress is saved to attempts and completions directly, by two
-- functions only the server can run. The server action has already checked the
-- work against the curriculum and graded quiz answers; before, readers could
-- call record_quiz_answer themselves and claim any answer was correct.
--
-- The old tables, functions and sync triggers stay until MAT-280, for the app
-- as it was before this deploys. Work saved both ways counts once, because an
-- item has one row in completions.

-- XP ---------------------------------------------------------------------------

-- The XP for each kind of item. Changing an amount affects future awards only.
create function public.item_xp(p_kind text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'lesson' then 50
    when 'exercise' then 20
    when 'question' then 10
  end;
$$;

-- The old tables' amounts, now from item_xp.
create or replace function public.xp_amount(p_reason text)
returns int
language sql
immutable
set search_path = ''
as $$
  select public.item_xp(public.completion_kind(p_reason));
$$;

-- Saving -----------------------------------------------------------------------

-- Marks a lesson completed, or not. Undoing keeps the completion's XP and
-- date, so completing it again earns nothing more. A lesson already in that
-- state isn't touched, so its updated_at stays.
create function public.set_lesson_completed(
  p_user_id uuid,
  p_lesson_id text,
  p_completed boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_completed then
    insert into public.completions as c (user_id, lesson_id, kind, item_id, xp)
    values (p_user_id, p_lesson_id, 'lesson', p_lesson_id, public.item_xp('lesson'))
    on conflict (user_id, lesson_id, kind, item_id) do update
      set undone = false
      where c.undone;
  else
    update public.completions
    set undone = true
    where user_id = p_user_id and lesson_id = p_lesson_id and kind = 'lesson' and not undone;
  end if;
end;
$$;

-- Saves one Check of an exercise (p_language, p_code) or answer to a question
-- (p_selected). Passing completes the item, with its XP the first time, and
-- the lesson once all of p_lesson_items are done. One transaction, so a
-- failure saves nothing.
--
-- p_lesson_items is every item in the lesson, as [{"kind", "item_id",
-- "content_hash"}]. An item is done once it has a passed attempt; one with a
-- content_hash needs it to be against that version.
--
-- The tables' constraints check the input. Raises PT429 (HTTP 429 through
-- PostgREST) after 30 attempts at one item in a minute.
create function public.submit_attempt(
  p_user_id uuid,
  p_lesson_id text,
  p_kind text,
  p_item_id text,
  p_content_hash text,
  p_passed boolean,
  p_lesson_items jsonb,
  p_language text default null,
  p_code text default null,
  p_selected int[] default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One at a time per reader and lesson. That keeps the rate limit exact, and
  -- means that of two last items saved at once, the second sees the first and
  -- completes the lesson.
  perform pg_advisory_xact_lock(
    hashtextextended('attempt/' || p_user_id::text || '/' || p_lesson_id, 0)
  );
  if (
    select count(*) from public.attempts
    where user_id = p_user_id
      and lesson_id = p_lesson_id
      and kind = p_kind
      and item_id = p_item_id
      and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many attempts.' using errcode = 'PT429';
  end if;

  insert into public.attempts (
    user_id, lesson_id, kind, item_id, language, code, selected, content_hash, passed
  ) values (
    p_user_id, p_lesson_id, p_kind, p_item_id, p_language, p_code, p_selected,
    p_content_hash, p_passed
  );
  if not p_passed then
    return;
  end if;

  insert into public.completions (user_id, lesson_id, kind, item_id, xp)
  values (p_user_id, p_lesson_id, p_kind, p_item_id, public.item_xp(p_kind))
  on conflict (user_id, lesson_id, kind, item_id) do nothing;

  if not exists (
    select from jsonb_to_recordset(p_lesson_items)
      as i (kind text, item_id text, content_hash text)
    where not exists (
      select from public.attempts a
      where a.user_id = p_user_id
        and a.lesson_id = p_lesson_id
        and a.kind = i.kind
        and a.item_id = i.item_id
        and a.passed
        and (i.content_hash is null or a.content_hash = i.content_hash)
    )
  ) then
    perform public.set_lesson_completed(p_user_id, p_lesson_id, true);
  end if;
end;
$$;

revoke all on function public.item_xp(text) from public, anon, authenticated;
revoke all on function public.set_lesson_completed(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.submit_attempt(uuid, text, text, text, text, boolean, jsonb, text, text, int[]) from public, anon, authenticated;
grant execute on function public.set_lesson_completed(uuid, text, boolean) to service_role;
grant execute on function public.submit_attempt(uuid, text, text, text, text, boolean, jsonb, text, text, int[]) to service_role;

-- Comparing with the old tables -------------------------------------------------

-- As before, except that it no longer recalculates undone from
-- lesson_progress, which would hide every lesson completed since this
-- migration. Safe to rerun: it only adds what's missing.
create or replace function public.backfill_progress()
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
end;
$$;

-- One row per thing in the old tables that the new ones are missing: attempts,
-- and items completed with their XP and date. No rows means nothing would be
-- lost by dropping the old tables (MAT-280):
--   select * from public.progress_differences();
--
-- The new tables have more, since only they get new work, so that isn't a
-- difference; nor is undone, which readers change only in the new ones. A
-- lesson paid again later under another path (after a module move) isn't
-- either: it should have paid once, as it does in completions.
create or replace function public.progress_differences()
returns table (user_id uuid, measure text, old_value text, new_value text)
language sql
stable
set search_path = ''
as $$
  with old_attempts as (
    select x.user_id, 'exercise' as kind, x.id from public.exercise_attempts x
    union all
    select q.user_id, 'question', q.id from public.quiz_answers q
  ),
  old_items as (
    select e.user_id, e.lesson_slug as lesson_id, public.completion_kind(e.reason) as kind,
      coalesce(e.exercise_id, e.question_id, e.lesson_slug) as item_id,
      e.amount as xp, e.created_at as earned_at
    from public.xp_events e
    union all
    -- Completed lessons, in case one never earned XP.
    select p.user_id, p.lesson_slug, 'lesson', p.lesson_slug, null, null
    from public.lesson_progress p where p.status = 'completed'
  )
  select o.user_id, 'attempts copied', count(*)::text, count(a.id)::text
  from old_attempts o
  left join public.attempts a on a.kind = o.kind and a.legacy_id = o.id
  group by 1
  having count(*) <> count(a.id)
  union all
  select distinct o.user_id, o.kind || ' ' || o.lesson_id || '/' || o.item_id,
    o.xp || ' xp at ' || o.earned_at, c.xp || ' xp at ' || c.earned_at
  from old_items o
  left join public.completions c
    on c.user_id = o.user_id and c.lesson_id = o.lesson_id and c.kind = o.kind and c.item_id = o.item_id
  where c.user_id is null or c.xp < o.xp or c.earned_at > o.earned_at
  order by 1, 2;
$$;
