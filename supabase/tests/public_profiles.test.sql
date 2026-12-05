-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'one@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'two@example.com');
update public.profiles set username = 'alice', display_name = 'Alice', preferred_language = 'javascript'
  where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set username = 'bob' where id = '22222222-2222-2222-2222-222222222222';

-- get_public_profile ---------------------------------------------------------

set local role anon;
select results_eq(
  $$select username, display_name, avatar_url from public.get_public_profile('alice')$$,
  $$values ('alice'::text, 'Alice'::text, null::text)$$,
  'anon can read the public fields of a profile'
);
select is((select count(*)::int from public.get_public_profile('ALICE')), 1, 'lookup ignores case');
select is((select count(*)::int from public.get_public_profile('nobody')), 0, 'unknown username returns no row');
select doesnt_match(
  pg_get_function_result('public.get_public_profile(text)'::regprocedure),
  'preferred_language|leaderboard_opt_in|\mid\M', 'private columns are not returned'
);
select throws_ok($$select public.username_available('alice')$$, '42501', null,
  'anon cannot check username availability');

-- username_available ---------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is(public.username_available('bob'), false, 'another user''s username is taken');
select is(public.username_available('BOB'), false, 'availability ignores case');
select is(public.username_available('alice'), true, 'your own username counts as available');
select is(public.username_available('carol'), true, 'an unused username is available');
select results_eq(
  $$select username from public.get_public_profile('bob')$$,
  $$values ('bob'::text)$$,
  'signed-in users can read other users'' public profiles'
);

select * from finish();
rollback;
