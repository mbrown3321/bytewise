-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'c@example.com');
update public.profiles set username = 'badges-a' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.profiles set username = 'badges-b' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
update public.profiles set username = 'badges-c' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
insert into public.user_achievements (user_id, achievement_id, earned_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'first-steps', '2026-12-02 03:00+00'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'hello-world', '2026-12-02 12:00+00');

set local role anon;
select results_eq(
  $$select * from public.get_public_badges('BADGES-A')$$,
  $$values ('first-steps', '2026-12-02'::date)$$,
  'anon can read a profile''s badges, and only that profile''s, dated in UTC without a timezone'
);
select is_empty($$select * from public.get_public_badges('badges-c')$$, 'no badges returns no rows');
select is_empty($$select * from public.get_public_badges('nobody')$$, 'unknown username returns no rows');

set local role authenticated;
set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select results_eq(
  $$select achievement_id from public.get_public_badges('badges-a')$$,
  $$values ('first-steps')$$,
  'signed-in users can read someone else''s badges'
);

reset role;
update public.profiles set timezone = 'America/Chicago' where username = 'badges-a';
select is(
  (select earned_on from public.get_public_badges('badges-a')), '2026-12-01'::date,
  'dates follow the saved timezone'
);

select * from finish();
rollback;
