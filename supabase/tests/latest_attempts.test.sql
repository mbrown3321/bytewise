-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- In lesson l, reader a has several attempts at an exercise in each language
-- and at a question with the same id. Passing doesn't matter, only the date.
insert into public.attempts
  (user_id, lesson_id, kind, item_id, language, code, selected, content_hash, passed, created_at)
select v.user_id::uuid, v.lesson_id, v.kind, 'x', v.language, v.code, v.selected, repeat('0', 64), v.passed, now() - v.ago
from (values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'exercise', 'python', 'latest py', null::int[], false, interval '1 hour'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'exercise', 'python', 'older py', null, true, interval '2 hours'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'exercise', 'javascript', 'js', null, true, interval '3 hours'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'question', null, null, array[0], false, interval '2 hours'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'l', 'question', null, null, array[1, 2], true, interval '1 hour'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'other', 'question', null, null, array[3], true, interval '1 minute'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'l', 'exercise', 'python', 'b''s code', null, true, interval '1 minute')
) as v (user_id, lesson_id, kind, language, code, selected, passed, ago);

select ok(
  not has_function_privilege('anon', 'public.get_latest_attempts(text)', 'execute'),
  'anon cannot call get_latest_attempts'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';
select results_eq(
  $$select kind, item_id, language, code, selected from public.get_latest_attempts('l')$$,
  $$values ('exercise', 'x', 'javascript', 'js', null::int[]),
           ('exercise', 'x', 'python', 'latest py', null),
           ('question', 'x', null, null, array[1, 2])$$,
  'returns the latest attempt per item, and per language for exercises'
);
select is((select count(*)::int from public.get_latest_attempts('nope')), 0, 'nothing for a lesson never tried');

set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select results_eq(
  $$select code from public.get_latest_attempts('l')$$, $$values ('b''s code')$$,
  'only the caller''s own attempts'
);
reset role;

-- Attempts saved in the same transaction share a date.
insert into public.attempts (user_id, lesson_id, kind, item_id, selected, content_hash, passed) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'l', 'question', 'x', array[0], repeat('0', 64), false),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'l', 'question', 'x', array[1], repeat('0', 64), true);
set local role authenticated;
select results_eq(
  $$select selected from public.get_latest_attempts('l') where kind = 'question'$$, $$values (array[1])$$,
  'the last one saved wins when dates are equal'
);
reset role;

select * from finish();
rollback;
