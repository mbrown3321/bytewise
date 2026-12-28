-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- Readers lost these rights in MAT-279. The old write path is still tested,
-- as it was, until MAT-280 drops it.
grant insert, update, delete on public.lesson_progress to authenticated;
grant execute on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) to authenticated;
grant execute on function public.record_quiz_answer(text, text, text, text, int[], int, text, boolean) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- A user's completions as text, for compact comparisons.
create function pg_temp.completions(p_user_id uuid) returns setof text language sql as $$
  select kind || ' ' || lesson_id || '/' || item_id || ' ' || xp || 'xp' || case when undone then ' undone' else '' end
  from public.completions where user_id = p_user_id order by kind, lesson_id, item_id;
$$;

-- Grants ------------------------------------------------------------------------

select ok(
  not has_table_privilege('anon', 'public.attempts', 'select')
  and not has_table_privilege('anon', 'public.completions', 'select'),
  'anon cannot read either table'
);
select ok(
  has_table_privilege('authenticated', 'public.attempts', 'select')
  and has_table_privilege('authenticated', 'public.completions', 'select'),
  'authenticated can read both tables'
);
select ok(
  not has_table_privilege('authenticated', 'public.attempts', 'insert')
  and not has_table_privilege('authenticated', 'public.attempts', 'update')
  and not has_table_privilege('authenticated', 'public.attempts', 'delete')
  and not has_table_privilege('authenticated', 'public.completions', 'insert')
  and not has_table_privilege('authenticated', 'public.completions', 'update')
  and not has_table_privilege('authenticated', 'public.completions', 'delete'),
  'authenticated cannot write either table'
);
select ok(
  not has_function_privilege('authenticated', 'public.backfill_progress()', 'execute')
  and not has_function_privilege('authenticated', 'public.progress_differences()', 'execute')
  and not has_function_privilege('authenticated', 'public.sync_lesson_undone(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.backfill_progress()', 'execute')
  and not has_function_privilege('anon', 'public.progress_differences()', 'execute'),
  'users cannot call the backfill, the comparison, or the sync helpers'
);

-- Sync triggers: user A saves progress the way the app does ---------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';

select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', 'x = 1', repeat('ab', 32), 1, 2);
select results_eq(
  $$select lesson_id::text, kind, item_id::text, language, code, selected, content_hash, passed
    from public.attempts order by id$$,
  $$values ('l', 'exercise', 'ex', 'python', 'x = 1', null::int[], repeat('ab', 32), false)$$,
  'a failed Check is copied to attempts'
);
select is_empty($$select 1 from public.completions$$, 'a failed Check completes nothing');

select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'javascript', 'x = 2', repeat('cd', 32), 2, 2);
select is(
  (select passed from public.attempts order by id desc limit 1), true, 'a passing Check is copied as passed'
);
select results_eq(
  $$select * from pg_temp.completions(auth.uid())$$,
  $$values ('exercise l/ex 20xp')$$,
  'a passed exercise is completed with its XP'
);

-- Repeat passes: a new attempt, but the completion and its date stay.
-- (Backdated, since now() is the same throughout the test's transaction.)
reset role;
update public.completions set earned_at = '2026-01-01T12:00:00Z' where kind = 'exercise';
update public.xp_events set created_at = '2026-01-01T12:00:00Z' where reason = 'exercise_passed';
set local role authenticated;
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', 'x = 3', repeat('ab', 32), 2, 2);
select is((select count(*)::int from public.attempts), 3, 'a repeat pass is another attempt');
select results_eq(
  $$select item_id::text, earned_at, xp from public.completions$$,
  $$values ('ex', '2026-01-01T12:00:00Z'::timestamptz, 20)$$,
  'a repeat pass keeps the first completion, its date and its XP'
);

select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ef', 32), false);
select public.record_quiz_answer('t', 'm', 'l', 'q', array[2, 1], 3, repeat('ef', 32), true);
select public.record_quiz_answer('t', 'm', 'l', 'q', array[1, 2], 3, repeat('ef', 32), true);
select results_eq(
  $$select item_id::text, language, code, selected, content_hash, passed
    from public.attempts where kind = 'question' order by id$$,
  $$values
    ('q', null, null, array[0], repeat('ef', 32), false),
    ('q', null, null, array[1, 2], repeat('ef', 32), true),
    ('q', null, null, array[1, 2], repeat('ef', 32), true)$$,
  'every answer is copied to attempts, options sorted'
);
select results_eq(
  $$select * from pg_temp.completions(auth.uid())$$,
  $$values ('exercise l/ex 20xp'), ('question l/q 10xp')$$,
  'a correct answer completes the question once'
);

-- Lessons: completing, undoing and redoing.
insert into public.lesson_progress (track_slug, module_slug, lesson_slug, status, completed_at)
values ('t', 'm', 'l', 'completed', now());
select results_eq(
  $$select * from pg_temp.completions(auth.uid())$$,
  $$values ('exercise l/ex 20xp'), ('lesson l/l 50xp'), ('question l/q 10xp')$$,
  'a completed lesson is completed with its XP'
);

reset role;
update public.completions set earned_at = '2026-01-02T12:00:00Z', updated_at = '2026-01-02T12:00:00Z'
where kind = 'lesson';
update public.xp_events set created_at = '2026-01-02T12:00:00Z' where reason = 'lesson_completed';
set local role authenticated;

update public.lesson_progress set status = 'in_progress', completed_at = null where lesson_slug = 'l';
select results_eq(
  $$select undone, xp, earned_at from public.completions where kind = 'lesson'$$,
  $$values (true, 50, '2026-01-02T12:00:00Z'::timestamptz)$$,
  'undoing a lesson hides its completion but keeps its XP and date'
);
select ok(
  (select updated_at > '2026-01-02T12:00:00Z' from public.completions where kind = 'lesson'),
  'undoing a lesson updates updated_at'
);
select is(public.get_my_xp(), 80, 'undoing a lesson keeps its XP');

update public.lesson_progress set status = 'completed', completed_at = now() where lesson_slug = 'l';
select results_eq(
  $$select undone, xp, earned_at from public.completions where kind = 'lesson'$$,
  $$values (false, 50, '2026-01-02T12:00:00Z'::timestamptz)$$,
  'completing it again shows it, with the first date and no more XP'
);

delete from public.lesson_progress where lesson_slug = 'l';
select is(
  (select undone from public.completions where kind = 'lesson'), true,
  'deleting the progress row also hides the completion'
);

insert into public.lesson_progress (track_slug, module_slug, lesson_slug, status, completed_at)
values ('t', 'm', 'l', 'completed', now());
select is(
  (select undone from public.completions where kind = 'lesson'), false,
  'a new completed row shows it again'
);

insert into public.lesson_progress (track_slug, module_slug, lesson_slug, status, completed_at)
values ('t2', 'm', 'l', 'in_progress', null);
select is(
  (select undone from public.completions where kind = 'lesson'), false,
  'an in_progress row under another path does not hide a completed lesson'
);

-- RLS: user B sees none of A's rows.
set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select is_empty($$select 1 from public.attempts$$, 'B cannot read A''s attempts');
select is_empty($$select 1 from public.completions$$, 'B cannot read A''s completions');

set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select throws_ok(
  $$insert into public.attempts (user_id, lesson_id, kind, item_id, selected, content_hash, passed)
    values (auth.uid(), 'l', 'question', 'q', array[0], repeat('ab', 32), true)$$,
  '42501', null, 'direct inserts into attempts are refused'
);
select throws_ok(
  $$insert into public.completions (user_id, lesson_id, kind, item_id, xp)
    values (auth.uid(), 'l', 'question', 'q2', 1000)$$,
  '42501', null, 'direct inserts into completions are refused'
);
select throws_ok($$update public.completions set xp = 1000$$, '42501', null, 'direct updates are refused');
select throws_ok($$delete from public.completions$$, '42501', null, 'direct deletes are refused');
select throws_ok($$delete from public.attempts$$, '42501', null, 'attempts are append-only');

reset role;

select is_empty($$select * from public.progress_differences()$$, 'old and new agree after syncing');

-- Constraints ---------------------------------------------------------------------

select throws_ok(
  $$insert into public.attempts (user_id, lesson_id, kind, item_id, code, content_hash, passed)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'exercise', 'ex', 'x', repeat('ab', 32), true)$$,
  '23514', null, 'an exercise attempt needs a language'
);
select throws_ok(
  $$insert into public.attempts (user_id, lesson_id, kind, item_id, language, code, selected, content_hash, passed)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'question', 'q', 'python', 'x', array[0], repeat('ab', 32), true)$$,
  '23514', null, 'a question attempt has no code or language'
);
select throws_ok(
  $$insert into public.completions (user_id, lesson_id, kind, item_id, xp)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'lesson', 'other', 50)$$,
  '23514', null, 'a lesson completion''s item id is the lesson id'
);
select throws_ok(
  $$insert into public.completions (user_id, lesson_id, kind, item_id, xp, undone)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'exercise', 'other', 20, true)$$,
  '23514', null, 'only lessons can be undone'
);

-- Backfill: user B's history from before the sync triggers -------------------------

alter table public.exercise_attempts disable trigger exercise_attempts_sync;
alter table public.quiz_answers disable trigger quiz_answers_sync;
alter table public.xp_events disable trigger xp_events_sync;
alter table public.lesson_progress disable trigger lesson_progress_sync;

-- XP first, dated in the past, so the award triggers' own events conflict.
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id, question_id, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50, 'lesson_completed', 't', 'm', 'done', null, null, '2026-03-01T10:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50, 'lesson_completed', 't', 'm', 'undone', null, null, '2026-03-02T10:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 20, 'exercise_passed', 't', 'm', 'done', 'ex', null, '2026-03-01T09:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 10, 'question_answered', 't', 'm', 'done', null, 'q', '2026-03-01T08:00:00Z');
insert into public.lesson_progress (user_id, track_slug, module_slug, lesson_slug, status, completed_at, updated_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 't', 'm', 'done', 'completed', '2026-03-01T10:00:00Z', '2026-03-01T10:00:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 't', 'm', 'undone', 'in_progress', null, '2026-03-05T10:00:00Z');
-- The updated_at trigger only runs on update, so the insert kept these dates.
insert into public.exercise_attempts (user_id, track_slug, module_slug, lesson_slug, exercise_id, language, code, tests_hash, passed_count, total_count, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 't', 'm', 'done', 'ex', 'javascript', 'let x', repeat('ab', 32), 0, 1, '2026-03-01T08:30:00Z'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 't', 'm', 'done', 'ex', 'javascript', 'let y', repeat('ab', 32), 1, 1, '2026-03-01T09:00:00Z');
insert into public.quiz_answers (user_id, track_slug, module_slug, lesson_slug, question_id, selected, option_count, key_hash, correct, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 't', 'm', 'done', 'q', array[1], 2, repeat('cd', 32), true, '2026-03-01T08:00:00Z');

select set_eq(
  $$select measure, new_value from public.progress_differences() where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'$$,
  $$values ('attempts copied', '0'), ('lesson done/done', null), ('lesson undone/undone', null),
    ('exercise done/ex', null), ('question done/q', null)$$,
  'progress_differences reports history that was never copied'
);

select public.backfill_progress();

select results_eq(
  $$select * from pg_temp.completions('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$,
  $$values ('exercise done/ex 20xp'), ('lesson done/done 50xp'), ('lesson undone/undone 50xp undone'), ('question done/q 10xp')$$,
  'the backfill completes every item that earned XP, with undone lessons hidden'
);
select results_eq(
  $$select kind, item_id::text, earned_at, updated_at from public.completions
    where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' order by earned_at$$,
  $$values
    ('question', 'q', '2026-03-01T08:00:00Z'::timestamptz, '2026-03-01T08:00:00Z'::timestamptz),
    ('exercise', 'ex', '2026-03-01T09:00:00Z', '2026-03-01T09:00:00Z'),
    ('lesson', 'done', '2026-03-01T10:00:00Z', '2026-03-01T10:00:00Z'),
    ('lesson', 'undone', '2026-03-02T10:00:00Z', '2026-03-05T10:00:00Z')$$,
  'the backfill keeps the XP dates, and a lesson''s updated_at is when its progress last changed'
);
select results_eq(
  $$select lesson_id::text, kind, item_id::text, language, code, selected, passed, created_at
    from public.attempts where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' order by created_at$$,
  $$values
    ('done', 'question', 'q', null, null, array[1], true, '2026-03-01T08:00:00Z'::timestamptz),
    ('done', 'exercise', 'ex', 'javascript', 'let x', null, false, '2026-03-01T08:30:00Z'),
    ('done', 'exercise', 'ex', 'javascript', 'let y', null, true, '2026-03-01T09:00:00Z')$$,
  'the backfill copies every attempt with its date'
);
select is_empty($$select * from public.progress_differences()$$, 'old and new agree after the backfill');

-- Running it again changes nothing.
create temp table before_rerun as
  select 'c' as t, to_jsonb(c) as row from public.completions c
  union all select 'a', to_jsonb(a) from public.attempts a;
select public.backfill_progress();
select set_eq(
  $$select 'c', to_jsonb(c) from public.completions c union all select 'a', to_jsonb(a) from public.attempts a$$,
  $$select * from before_rerun$$,
  'running the backfill again changes nothing'
);

-- A lesson completed only in the new tables (as every one is since MAT-279).
insert into public.completions (user_id, lesson_id, kind, item_id, xp) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'new', 'lesson', 'new', 50);
select public.backfill_progress();
select is(
  (select undone from public.completions where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and lesson_id = 'new'),
  false, 'running the backfill again leaves new work alone'
);
select is_empty($$select * from public.progress_differences()$$, 'new work is not a difference');

-- One lesson id with XP under two paths (from before a module move): the
-- earliest event wins, and the comparison reports the user.
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50, 'lesson_completed', 'old', 'm', 'done', '2026-02-01T10:00:00Z');
select public.backfill_progress();
select is(
  (select earned_at from public.completions where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and lesson_id = 'done' and kind = 'lesson'),
  '2026-03-01T10:00:00Z'::timestamptz, 'an item already completed keeps its completion'
);
select set_eq(
  $$select measure from public.progress_differences()$$, $$values ('lesson done/done')$$,
  'progress_differences reports an item the old tables earned earlier'
);

alter table public.exercise_attempts enable trigger exercise_attempts_sync;
alter table public.quiz_answers enable trigger quiz_answers_sync;
alter table public.xp_events enable trigger xp_events_sync;
alter table public.lesson_progress enable trigger lesson_progress_sync;

-- An XP reason with no completion kind fails loudly instead of drifting.
alter table public.xp_events drop constraint xp_events_reason;
select throws_ok(
  $$insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 5, 'bonus', 't', 'm', 'done')$$,
  'P0001', 'No completion kind for XP reason bonus: add it to completion_kind.',
  'an XP reason missing from completion_kind is refused'
);

-- Deleting a user deletes their rows.
delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is_empty(
  $$select 1 from public.attempts where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    union all select 1 from public.completions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  'deleting a user deletes their attempts and completions'
);

select * from finish();
rollback;
