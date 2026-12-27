-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');
update public.profiles set username = 'streak-a' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Gives user A 50 XP at each time.
create function pg_temp.earn(variadic p_times timestamptz[]) returns void language sql as $$
  insert into public.completions (user_id, lesson_id, kind, item_id, xp, earned_at)
  select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', id, 'lesson', id, 50, at
  from (
    select 'l-' || (select count(*) from public.completions) + n as id, at
    from unnest(p_times) with ordinality as u(at, n)
  ) earned;
$$;
-- Noon UTC, some days ago.
create function pg_temp.ago(p_days int) returns timestamptz language sql as $$
  select ((now() at time zone 'UTC')::date - p_days + time '12:00') at time zone 'UTC';
$$;
create function pg_temp.streaks() returns text language sql as $$
  select current_streak || '/' || longest_streak
  from public.user_streaks('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
$$;

-- Grants ------------------------------------------------------------------------

select ok(
  not has_function_privilege('authenticated', 'public.user_streaks(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.xp_by_day(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.user_streaks(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.xp_by_day(uuid)', 'execute'),
  'users cannot call the functions that take a user id'
);
select ok(not has_function_privilege('anon', 'public.get_my_streaks()', 'execute'), 'anon cannot call get_my_streaks');

-- Streaks (current/longest) -------------------------------------------------------

select is(pg_temp.streaks(), '0/0', 'no XP, no streak');
select pg_temp.earn(pg_temp.ago(10), pg_temp.ago(9), pg_temp.ago(8), pg_temp.ago(7));
select is(pg_temp.streaks(), '0/4', 'an old run counts only as the longest');
select pg_temp.earn(pg_temp.ago(2));
select is(pg_temp.streaks(), '0/4', 'missing all of yesterday ends a streak');
select pg_temp.earn(pg_temp.ago(1));
select is(pg_temp.streaks(), '2/4', 'a streak ending yesterday is still current');
select pg_temp.earn(pg_temp.ago(0), pg_temp.ago(0));
select is(pg_temp.streaks(), '3/4', 'several awards in a day count once');

-- Timezones ---------------------------------------------------------------------

delete from public.completions;
-- 11 pm on Jan 1 and 1 am on Jan 3 in Chicago; Jan 2 and Jan 3 in UTC.
select pg_temp.earn('2026-01-02 05:00+00', '2026-01-03 07:00+00');
select is(pg_temp.streaks(), '0/2', 'days are in UTC without a timezone');
update public.profiles set timezone = 'America/Chicago' where username = 'streak-a';
select is(pg_temp.streaks(), '0/1', 'days follow the saved timezone');

-- A daylight saving change (Mar 8, 2026 has 23 hours) doesn't break a run.
delete from public.completions;
select pg_temp.earn('2026-03-08 05:30+00', '2026-03-09 04:30+00', '2026-03-10 04:30+00');
select is(pg_temp.streaks(), '0/3', 'a daylight saving change keeps the streak');

-- Saving a timezone as the user
set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select lives_ok($$update public.profiles set timezone = 'Asia/Kolkata'$$, 'accepts a known timezone');
select lives_ok($$update public.profiles set timezone = 'CST6CDT'$$, 'accepts an older name with digits');
select lives_ok($$update public.profiles set timezone = null$$, 'accepts no timezone');
select throws_ok($$update public.profiles set timezone = 'Mars/Base'$$, '23514', null, 'rejects an unknown timezone');
select throws_ok($$update public.profiles set timezone = '+05:30'$$, '23514', null, 'rejects an offset');
select throws_ok($$update public.profiles set timezone = 'UTC+5'$$, '23514', null, 'rejects a named offset');
select throws_ok($$update public.profiles set timezone = ''$$, '23514', null, 'rejects a blank timezone');
reset role;

-- RPCs ---------------------------------------------------------------------------

delete from public.completions;
select pg_temp.earn(pg_temp.ago(0), pg_temp.ago(0), pg_temp.ago(1), pg_temp.ago(370), pg_temp.ago(371));

set local role authenticated;
select results_eq(
  $$select * from public.get_my_streaks()$$, $$values (2, 2)$$, 'get_my_streaks returns the caller''s streaks'
);
set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select results_eq(
  $$select * from public.get_my_streaks()$$, $$values (0, 0)$$, 'and not anyone else''s'
);

set local role anon;
select results_eq(
  $$select today, current_streak, longest_streak from public.get_public_activity('STREAK-A')$$,
  $$values ((now() at time zone 'UTC')::date, 2, 2)$$,
  'anon can read a profile''s streaks'
);
select is(
  (select xp_by_day from public.get_public_activity('streak-a')),
  jsonb_build_object(
    (now() at time zone 'UTC')::date, 100,
    (now() at time zone 'UTC')::date - 1, 50,
    (now() at time zone 'UTC')::date - 370, 50
  ),
  'activity sums XP per day for the last 371 days'
);
select is((select count(*)::int from public.get_public_activity('nobody')), 0, 'unknown username returns no row');
reset role;
update public.profiles set username = 'streak-b' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select is((select xp_by_day from public.get_public_activity('streak-b')), '{}'::jsonb, 'no activity is an empty object');

select * from finish();
rollback;
