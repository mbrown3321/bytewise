-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- Grants ------------------------------------------------------------------------

select ok(not has_table_privilege('anon', 'public.xp_events', 'select'), 'anon cannot read XP events');
select ok(not has_table_privilege('anon', 'public.user_achievements', 'select'), 'anon cannot read achievements');
select ok(
  not has_function_privilege('anon', 'public.award_xp(text, text, text, text)', 'execute'),
  'anon cannot call award_xp'
);

-- award_xp as user A ---------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';

select throws_ok(
  $$select public.award_xp('t', 'm', 'l')$$,
  '22023', 'Lesson not completed.', 'no XP for a lesson never started'
);
insert into public.lesson_progress (track_slug, module_slug, lesson_slug) values ('t', 'm', 'l');
select throws_ok(
  $$select public.award_xp('t', 'm', 'l')$$,
  '22023', 'Lesson not completed.', 'no XP for a lesson in progress'
);
update public.lesson_progress set status = 'completed', completed_at = now();
select is(public.award_xp('t', 'm', 'l'), 50, 'a completed lesson earns 50 XP');
select is(public.award_xp('t', 'm', 'l'), 0, 'a lesson earns XP only once');

select throws_ok(
  $$select public.award_xp('t', 'm', 'l', 'ex')$$,
  '22023', 'Exercise not passed.', 'no XP for an exercise never tried'
);
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 1, 2);
select throws_ok(
  $$select public.award_xp('t', 'm', 'l', 'ex')$$,
  '22023', 'Exercise not passed.', 'no XP for a failed exercise'
);
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 2, 2);
select is(public.award_xp('t', 'm', 'l', 'ex'), 20, 'a passed exercise earns 20 XP');
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'javascript', '', repeat('ab', 32), 2, 2);
select is(public.award_xp('t', 'm', 'l', 'ex'), 0, 'passing in the other language earns nothing more');
select public.record_exercise_attempt('t', 'm', 'l', 'ex-2', 'python', '', repeat('ab', 32), 1, 1);
select is(public.award_xp('t', 'm', 'l', 'ex-2'), 20, 'each exercise in a lesson earns its own XP');

select results_eq(
  $$select user_id, amount, reason, exercise_id::text from public.xp_events order by id$$,
  $$values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 50, 'lesson_completed', null),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 20, 'exercise_passed', 'ex'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 20, 'exercise_passed', 'ex-2')$$,
  'stores one event per award for the caller'
);

select throws_ok(
  $$insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 9999, 'lesson_completed', 't', 'm', 'l2')$$,
  '42501', null, 'direct XP inserts are refused'
);
select throws_ok($$update public.xp_events set amount = 9999$$, '42501', null, 'XP updates are refused');
select throws_ok($$delete from public.xp_events$$, '42501', null, 'XP deletes are refused');

-- user_achievements as user A ------------------------------------------------------

select lives_ok(
  $$insert into public.user_achievements (achievement_id) values ('first-steps')$$,
  'users can add their own achievement'
);
select throws_ok(
  $$insert into public.user_achievements (achievement_id) values ('first-steps')$$,
  '23505', null, 'a badge can only be earned once'
);
select lives_ok(
  $$insert into public.user_achievements (achievement_id) values ('first-steps')
    on conflict (user_id, achievement_id) do nothing$$,
  're-adding a badge can be ignored'
);
select throws_ok(
  $$insert into public.user_achievements (user_id, achievement_id)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'first-steps')$$,
  '42501', null, 'users cannot add achievements for others'
);
select throws_ok(
  $$insert into public.user_achievements (achievement_id, earned_at) values ('old', '2020-01-01')$$,
  '42501', null, 'users cannot choose earned_at'
);
select throws_ok(
  $$update public.user_achievements set earned_at = '2020-01-01'$$,
  '42501', null, 'achievement updates are refused'
);
select throws_ok($$delete from public.user_achievements$$, '42501', null, 'achievement deletes are refused');

-- User B ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select is((select count(*)::int from public.xp_events), 0, 'users cannot read others'' XP events');
select is((select count(*)::int from public.user_achievements), 0, 'users cannot read others'' achievements');
select throws_ok(
  $$select public.award_xp('t', 'm', 'l')$$,
  '22023', 'Lesson not completed.', 'another user''s completion earns nothing'
);

-- Signed out
set local request.jwt.claims = '{"role": "authenticated"}';
select throws_ok($$select public.award_xp('t', 'm', 'l')$$, '28000', null, 'needs a signed-in user');

reset role;
select * from finish();
rollback;
