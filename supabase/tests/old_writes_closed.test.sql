-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com');
insert into public.lesson_progress (user_id, track_slug, module_slug, lesson_slug)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 't', 'm', 'started');

-- A signed-in reader can't earn XP by calling the database themselves.
set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 2, repeat('ab', 32), true)$$,
  '42501', null, 'cannot claim a correct answer'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 1, 1)$$,
  '42501', null, 'cannot claim a passed exercise'
);
select throws_ok(
  $$insert into public.lesson_progress (track_slug, module_slug, lesson_slug, status, completed_at)
    values ('t', 'm', 'l', 'completed', now())$$,
  '42501', null, 'cannot insert a completed lesson'
);
select throws_ok(
  $$update public.lesson_progress set status = 'completed', completed_at = now()$$,
  '42501', null, 'cannot complete a started lesson'
);
select throws_ok($$delete from public.lesson_progress$$, '42501', null, 'cannot delete progress');
select throws_ok(
  $$insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug)
    values (auth.uid(), 50, 'lesson_completed', 't', 'm', 'l')$$,
  '42501', null, 'cannot insert XP'
);
select throws_ok(
  $$insert into public.exercise_attempts (user_id, track_slug, module_slug, lesson_slug, exercise_id, language, code, tests_hash, passed_count, total_count)
    values (auth.uid(), 't', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 1, 1)$$,
  '42501', null, 'cannot insert an old exercise attempt'
);
select throws_ok(
  $$insert into public.quiz_answers (user_id, track_slug, module_slug, lesson_slug, question_id, selected, option_count, key_hash, correct)
    values (auth.uid(), 't', 'm', 'l', 'q', array[0], 2, repeat('ab', 32), true)$$,
  '42501', null, 'cannot insert an old quiz answer'
);
select is(public.get_my_xp(), 0, 'so no XP is earned');
reset role;

select * from finish();
rollback;
