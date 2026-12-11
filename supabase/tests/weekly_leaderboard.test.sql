-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Readers appear only once they have XP this week, so each test below adds
-- the XP it's about. b hasn't opted in.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'd@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'e@example.com'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'f@example.com');
update public.profiles p
  set username = v.username, display_name = v.display_name, leaderboard_opt_in = v.opt_in
  from (values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'leader-a', 'Reader A', true),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'leader-b', 'Reader B', false),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'leader-c', null, true),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'leader-d', null, true),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid, 'leader-bc', null, true),
    ('ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid, 'leader-f', null, true)
  ) as v (id, username, display_name, opt_in)
  where p.id = v.id;

-- The week starts Monday 00:00 UTC, for everyone.
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 50, 'lesson_completed', 't', 'm', 'l',
   date_trunc('week', now(), 'UTC') + interval '1 hour');

set local role anon;
select results_eq(
  $$select * from public.get_weekly_leaderboard()$$,
  $$values (1::bigint, 'leader-a', 'Reader A', 50::bigint)$$,
  'an opted-in reader appears with the XP they earned this week'
);

-- Reader b earned more XP but hasn't opted in.
reset role;
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50, 'lesson_completed', 't', 'm', 'l',
   date_trunc('week', now(), 'UTC') + interval '1 hour'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 50, 'lesson_completed', 't', 'm', 'l2',
   date_trunc('week', now(), 'UTC') + interval '2 hours');

set local role anon;
select results_eq(
  $$select * from public.get_weekly_leaderboard()$$,
  $$values (1::bigint, 'leader-a', 'Reader A', 50::bigint)$$,
  'readers who haven''t opted in don''t appear, or take a rank'
);

-- One second before Monday 00:00 UTC is last week, for a and for d, who
-- earned XP only last week.
reset role;
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 20, 'exercise_passed', 't', 'm', 'l', 'ex',
   date_trunc('week', now(), 'UTC') - interval '1 second'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 20, 'exercise_passed', 't', 'm', 'l', 'ex',
   date_trunc('week', now(), 'UTC') - interval '1 second');

set local role anon;
select results_eq(
  $$select * from public.get_weekly_leaderboard()$$,
  $$values (1::bigint, 'leader-a', 'Reader A', 50::bigint)$$,
  'XP from before Monday 00:00 UTC doesn''t count'
);

-- Reader c earned less than a this week.
reset role;
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, exercise_id, created_at) values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 20, 'exercise_passed', 't', 'm', 'l', 'ex',
   date_trunc('week', now(), 'UTC') + interval '1 hour');

set local role anon;
select results_eq(
  $$select * from public.get_weekly_leaderboard()$$,
  $$values (1::bigint, 'leader-a', 'Reader A', 50::bigint),
           (2::bigint, 'leader-c', null, 20::bigint)$$,
  'readers are ranked by weekly XP, highest first'
);
select results_eq(
  $$select username from public.get_weekly_leaderboard(1)$$,
  $$values ('leader-a')$$,
  'p_limit keeps only the top readers'
);
select results_eq(
  $$select (select count(*) from public.get_weekly_leaderboard(-1)),
           (select count(*) from public.get_weekly_leaderboard(0)),
           (select count(*) from public.get_weekly_leaderboard(null))$$,
  $$values (1::bigint, 1::bigint, 2::bigint)$$,
  'a limit below 1 returns the top reader, and null uses the default'
);

-- Reader bc ties with c, and reader f comes after them. Ties share a rank,
-- the next rank skips past them, and tied readers are listed by username so
-- the order is stable.
reset role;
insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, question_id, created_at) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 10, 'question_answered', 't', 'm', 'l', 'q1',
   date_trunc('week', now(), 'UTC') + interval '3 hours'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 10, 'question_answered', 't', 'm', 'l', 'q2',
   date_trunc('week', now(), 'UTC') + interval '3 hours'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 10, 'question_answered', 't', 'm', 'l', 'q1',
   date_trunc('week', now(), 'UTC') + interval '3 hours');

set local role anon;
select results_eq(
  $$select rank, username, weekly_xp from public.get_weekly_leaderboard()$$,
  $$values (1::bigint, 'leader-a', 50::bigint),
           (2::bigint, 'leader-bc', 20::bigint),
           (2::bigint, 'leader-c', 20::bigint),
           (4::bigint, 'leader-f', 10::bigint)$$,
  'ties share a rank, are listed by username, and the next rank skips past them'
);

select * from finish();
rollback;
