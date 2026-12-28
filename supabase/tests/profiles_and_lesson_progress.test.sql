-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Readers lost these rights in MAT-279. The old write path is still tested,
-- as it was, until MAT-280 drops it.
grant insert, update, delete on public.lesson_progress to authenticated;

-- Four users, created the way GoTrue does: an insert into auth.users.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'Matthew.B+test@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'other@example.com'),
  ('33333333-3333-3333-3333-333333333333', '!!!@example.com'),
  ('44444444-4444-4444-4444-444444444444', null);

-- Trigger and username generation ---------------------------------------------

select is(
  (select count(*)::int from public.profiles where id in (
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
    '33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444')),
  4, 'trigger creates one profile per user'
);
select matches(
  (select username from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  '^matthew-b-test-[0-9]{4}$', 'username comes from the email local part'
);
select matches(
  (select username from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  '^user-[0-9]{4}$', 'falls back to "user" when the local part has no usable characters'
);
select matches(
  (select username from public.profiles where id = '44444444-4444-4444-4444-444444444444'),
  '^user-[0-9]{4}$', 'falls back to "user" without an email'
);
select is(public.username_base('A-very-long-local-part-that-keeps-going@x.io'), 'a-very-long-local-pa',
  'base is trimmed to 20 characters');
select is(public.username_base('ab-----------------c@x.io'), 'ab-c', 'runs of hyphens collapse');
select is(public.username_base('abcdefghijklmnopqrs.tuv@x.io'), 'abcdefghijklmnopqrs',
  'no trailing hyphen after truncation');

-- Collisions: fill every 4-digit suffix for one base, then sign up again.
set local session_replication_role = replica; -- skip the trigger for the filler users
insert into auth.users (id, email)
select gen_random_uuid(), 'crowded' || n || '@x.io' from generate_series(0, 9999) n;
insert into public.profiles (id, username)
select id, 'crowded-' || lpad(substring(email from '[0-9]+')::text, 4, '0')
from auth.users where email like 'crowded%@x.io';
set local session_replication_role = origin;

insert into auth.users (id, email) values ('55555555-5555-5555-5555-555555555555', 'crowded@x.io');
select matches(
  (select username from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  '^crowded-[0-9]{8}$', 'uses a longer suffix when the 4-digit ones are taken'
);

-- Username format
select throws_ok($$update public.profiles set username = 'Bad Name' where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'uppercase and spaces are rejected');
select throws_ok($$update public.profiles set username = '-ab' where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'leading hyphen is rejected');
select throws_ok($$update public.profiles set username = 'ab' where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'fewer than 3 characters is rejected');
select throws_ok($$update public.profiles set preferred_language = 'ruby' where id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'preferred_language must be python or javascript');

-- RLS as user 1 ---------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is((select count(*)::int from public.profiles), 1, 'a user sees only their own profile');
select lives_ok($$update public.profiles set username = 'matthew', preferred_language = 'javascript'
  where id = '11111111-1111-1111-1111-111111111111'$$, 'a user can update their own profile');
update public.profiles set display_name = 'hacked' where id = '22222222-2222-2222-2222-222222222222';
select throws_ok($$insert into public.profiles (id, username) values (gen_random_uuid(), 'sneaky')$$,
  '42501', null, 'a user cannot insert profiles');
select throws_ok($$delete from public.profiles$$, '42501', null, 'a user cannot delete profiles');

select lives_ok($$insert into public.lesson_progress (track_slug, module_slug, lesson_slug)
  values ('foundations', 'basics', 'hello-world')$$, 'a user can add their own progress');
select throws_ok($$insert into public.lesson_progress (user_id, track_slug, module_slug, lesson_slug)
  values ('22222222-2222-2222-2222-222222222222', 'foundations', 'basics', 'hello-world')$$,
  '42501', null, 'a user cannot add progress for someone else');
select throws_ok($$update public.lesson_progress set status = 'completed'$$,
  '23514', null, 'completed rows need completed_at');
select lives_ok($$update public.lesson_progress set status = 'completed', completed_at = now()$$,
  'a user can complete a lesson');

reset role;
insert into public.lesson_progress (user_id, track_slug, module_slug, lesson_slug)
values ('22222222-2222-2222-2222-222222222222', 'foundations', 'basics', 'hello-world');
set local role authenticated;

select is((select count(*)::int from public.lesson_progress), 1, 'a user sees only their own progress');
update public.lesson_progress set status = 'completed', completed_at = now()
  where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.lesson_progress where user_id = '22222222-2222-2222-2222-222222222222';

-- Anonymous visitors see nothing.
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok($$select * from public.lesson_progress$$, '42501', null, 'anon cannot read progress');

reset role;
select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'updating another user''s profile has no effect'
);
select results_eq(
  $$select status, completed_at from public.lesson_progress where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('in_progress'::text, null::timestamptz)$$,
  'updating or deleting another user''s progress has no effect'
);

select * from finish();
rollback;
