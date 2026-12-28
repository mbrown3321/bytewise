-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- Readers lost these rights in MAT-279. The old write path is still tested,
-- as it was, until MAT-280 drops it.
grant insert, update, delete on public.lesson_progress to authenticated;
grant execute on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');
update public.profiles set username = 'xp-user-a' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Grants ------------------------------------------------------------------------

select ok(not has_table_privilege('anon', 'public.xp_events', 'select'), 'anon cannot read XP events');
select ok(not has_table_privilege('anon', 'public.user_achievements', 'select'), 'anon cannot read achievements');
select ok(
  not has_function_privilege('anon', 'public.get_my_xp()', 'execute'),
  'anon cannot call get_my_xp'
);

-- Earning XP as user A --------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';

select is(public.get_my_xp(), 0, 'XP starts at 0');
insert into public.lesson_progress (track_slug, module_slug, lesson_slug) values ('t', 'm', 'l');
select is(public.get_my_xp(), 0, 'starting a lesson earns nothing');
update public.lesson_progress set status = 'completed', completed_at = '2020-01-01';
select is(public.get_my_xp(), 50, 'completing a lesson earns 50 XP');
select is((select created_at from public.xp_events), now(), 'XP is dated now, not by completed_at');
update public.lesson_progress set status = 'in_progress', completed_at = null;
select is(public.get_my_xp(), 50, 'undoing a lesson keeps its XP');
update public.lesson_progress set status = 'completed', completed_at = now();
select is(public.get_my_xp(), 50, 'completing it again earns nothing more');
insert into public.lesson_progress (track_slug, module_slug, lesson_slug, status, completed_at)
  values ('t', 'm', 'l2', 'completed', now());
select is(public.get_my_xp(), 100, 'a lesson inserted as completed earns XP');

select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 1, 2);
select is(public.get_my_xp(), 100, 'failing an exercise earns nothing');
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 2, 2);
select is(public.get_my_xp(), 120, 'passing an exercise earns 20 XP');
select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'javascript', '', repeat('ab', 32), 2, 2);
select is(public.get_my_xp(), 120, 'passing in the other language earns nothing more');
select public.record_exercise_attempt('t', 'm', 'l', 'ex-2', 'python', '', repeat('ab', 32), 1, 1);
select is(public.get_my_xp(), 140, 'each exercise in a lesson earns its own XP');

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
select is(public.get_my_xp(), 0, 'get_my_xp counts only the caller''s XP');
select is(
  (select xp from public.get_public_profile('xp-user-a')), 140,
  'public profiles show total XP'
);

reset role;
select * from finish();
rollback;
