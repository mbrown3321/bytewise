-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- A user's completions as text, for compact comparisons.
create function pg_temp.completions(p_user_id uuid) returns setof text language sql as $$
  select kind || ' ' || lesson_id || '/' || item_id || ' ' || xp || 'xp' || case when undone then ' undone' else '' end
  from public.completions where user_id = p_user_id order by kind, lesson_id, item_id;
$$;

-- Lesson l has one exercise, ex, and one question, q.
create function pg_temp.items() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('kind', 'exercise', 'item_id', 'ex'),
    jsonb_build_object('kind', 'question', 'item_id', 'q', 'content_hash', repeat('ef', 32))
  );
$$;
create function pg_temp.check_exercise(p_user_id uuid, p_passed boolean) returns void language sql as $$
  select public.submit_attempt(p_user_id, 'l', 'exercise', 'ex', repeat('ab', 32), p_passed,
    pg_temp.items(), p_language => 'python', p_code => 'x = 1');
$$;
create function pg_temp.answer(p_user_id uuid, p_passed boolean, p_hash text default repeat('ef', 32))
returns void language sql as $$
  select public.submit_attempt(p_user_id, 'l', 'question', 'q', p_hash, p_passed,
    pg_temp.items(), p_selected => array[1, 2]);
$$;

-- Only the server can save ------------------------------------------------------

select ok(
  not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f
)
from unnest(array['anon', 'authenticated']) r,
  unnest(array[
    'public.submit_attempt(uuid, text, text, text, text, boolean, jsonb, text, text, int[])',
    'public.set_lesson_completed(uuid, text, boolean)',
    'public.item_xp(text)'
  ]) f;

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select throws_ok(
  $$select public.submit_attempt(auth.uid(), 'l', 'question', 'q', repeat('ef', 32), true, '[]', p_selected => array[1])$$,
  '42501', null, 'a signed-in reader calling submit_attempt is refused'
);
select throws_ok(
  $$select public.set_lesson_completed(auth.uid(), 'l', true)$$,
  '42501', null, 'a signed-in reader calling set_lesson_completed is refused'
);
select throws_ok(
  $$insert into public.completions (user_id, lesson_id, kind, item_id, xp) values (auth.uid(), 'l', 'lesson', 'l', 50)$$,
  '42501', null, 'a signed-in reader cannot insert a completion'
);
select throws_ok(
  $$insert into public.attempts (user_id, lesson_id, kind, item_id, selected, content_hash, passed)
    values (auth.uid(), 'l', 'question', 'q', array[1], repeat('ef', 32), true)$$,
  '42501', null, 'a signed-in reader cannot insert an attempt'
);
reset role;

-- As the server ------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$select public.submit_attempt('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'question', 'q', repeat('ef', 32),
    false, '[]', p_selected => array[0])$$,
  'the server can run submit_attempt'
);
select lives_ok(
  $$select public.set_lesson_completed('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', false)$$,
  'the server can run set_lesson_completed'
);
reset role;
select is_empty(
  $$select * from pg_temp.completions('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$,
  'a wrong answer, or undoing a lesson never completed, completes nothing'
);

select pg_temp.check_exercise('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
select pg_temp.check_exercise('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select pg_temp.check_exercise('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select results_eq(
  $$select kind, item_id::text, language, code, selected, content_hash, passed from public.attempts order by id$$,
  $$values
    ('question', 'q', null, null, array[0], repeat('ef', 32), false),
    ('exercise', 'ex', 'python', 'x = 1', null, repeat('ab', 32), false),
    ('exercise', 'ex', 'python', 'x = 1', null, repeat('ab', 32), true),
    ('exercise', 'ex', 'python', 'x = 1', null, repeat('ab', 32), true)$$,
  'every attempt is saved'
);
select results_eq(
  $$select * from pg_temp.completions('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$, $$values ('exercise l/ex 20xp')$$,
  'passing an exercise twice earns its XP once, and the lesson is not done yet'
);

select pg_temp.answer('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true, repeat('00', 32));
select results_eq(
  $$select * from pg_temp.completions('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$,
  $$values ('exercise l/ex 20xp'), ('question l/q 10xp')$$,
  'an answer to an older version of a question does not finish the lesson'
);

select pg_temp.answer('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select results_eq(
  $$select * from pg_temp.completions('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')$$,
  $$values ('exercise l/ex 20xp'), ('lesson l/l 50xp'), ('question l/q 10xp')$$,
  'the last item completes the lesson, each earning its XP once'
);
select is_empty(
  $$select * from pg_temp.completions('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')$$, 'nobody else earns anything'
);

-- Undoing and redoing. Backdated, since now() is the same throughout the test.
create function pg_temp.lesson() returns table (undone boolean, xp int, earned_at timestamptz, touched boolean) language sql as $$
  select undone, xp, earned_at, updated_at > '2026-01-01T12:00:00Z' from public.completions where kind = 'lesson';
$$;
alter table public.completions disable trigger completions_set_updated_at;
update public.completions set earned_at = '2026-01-01T12:00:00Z', updated_at = '2026-01-01T12:00:00Z' where kind = 'lesson';
alter table public.completions enable trigger completions_set_updated_at;

select public.set_lesson_completed('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', true);
select results_eq(
  'select * from pg_temp.lesson()', $$values (false, 50, '2026-01-01T12:00:00Z'::timestamptz, false)$$,
  'completing a completed lesson changes nothing'
);
select public.set_lesson_completed('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', false);
select results_eq(
  'select * from pg_temp.lesson()', $$values (true, 50, '2026-01-01T12:00:00Z'::timestamptz, true)$$,
  'undoing it keeps its XP and date'
);
select pg_temp.answer('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
select is((select undone from pg_temp.lesson()), true, 'a wrong answer does not complete it again');
select pg_temp.answer('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select results_eq(
  'select * from pg_temp.lesson()', $$values (false, 50, '2026-01-01T12:00:00Z'::timestamptz, true)$$,
  'a correct answer does, with no more XP'
);

-- The same work through the old functions counts once -----------------------------

set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', 'x', repeat('ab', 32), 1, 1);
insert into public.lesson_progress (user_id, track_slug, module_slug, lesson_slug, status, completed_at)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 't', 'm', 'l', 'completed', now());
select is(public.get_my_xp(), 80, 'work saved the new way then the old way earns XP once');

set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', 'x', repeat('ab', 32), 1, 1);
select pg_temp.check_exercise('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
select is(public.get_my_xp(), 20, 'and so does the old way then the new way');
select is_empty('select * from public.progress_differences()', 'nothing from the old tables is missing');

-- Limits and failures ---------------------------------------------------------------

select pg_temp.answer('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false) from generate_series(1, 30);
select throws_ok(
  $$select pg_temp.answer('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true)$$,
  'PT429', 'Too many attempts.', 'the 31st answer in a minute is refused'
);
select lives_ok(
  $$select pg_temp.check_exercise('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false)$$, 'other items have their own limit'
);
update public.attempts set created_at = now() - interval '61 seconds' where kind = 'question';

-- Completing the lesson is the last thing saved, so fail there.
alter table public.completions add constraint no_lessons check (kind <> 'lesson') not valid;
create temp table before_failure as select count(*) as n from public.attempts;
select throws_ok(
  $$select pg_temp.answer('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true)$$,
  '23514', null, 'an error completing the lesson fails the whole save'
);
select results_eq(
  $$select (select count(*) from public.attempts),
    (select count(*) from public.completions where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and kind = 'question')$$,
  $$select n, 0::bigint from before_failure$$,
  'so neither the answer nor its XP is saved'
);

select * from finish();
rollback;
