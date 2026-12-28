-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- Readers lost these rights in MAT-279. The old write path is still tested,
-- as it was, until MAT-280 drops it.
grant execute on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- Grants ------------------------------------------------------------------------

select ok(not has_table_privilege('anon', 'public.exercise_attempts', 'select'), 'anon cannot read attempts');
select ok(has_table_privilege('authenticated', 'public.exercise_attempts', 'select'), 'authenticated can read attempts');
select ok(
  not has_table_privilege('authenticated', 'public.exercise_attempts', 'insert')
  and not has_table_privilege('authenticated', 'public.exercise_attempts', 'update')
  and not has_table_privilege('authenticated', 'public.exercise_attempts', 'delete'),
  'authenticated cannot write attempts directly'
);
select ok(
  not has_function_privilege('anon',
    'public.record_exercise_attempt(text, text, text, text, text, text, text, int, int)', 'execute'),
  'anon cannot call record_exercise_attempt'
);
select ok(
  has_function_privilege('authenticated',
    'public.record_exercise_attempt(text, text, text, text, text, text, text, int, int)', 'execute'),
  'authenticated can call record_exercise_attempt'
);

-- The RPC as user A -----------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';


select is(
  public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', 'x = 1', repeat('ab', 32), 0, 2),
  false, 'records a failing attempt'
);
select is(
  public.record_exercise_attempt('t', 'm', 'l', 'ex', 'javascript', 'let x = 1;', repeat('ab', 32), 2, 2),
  true, 'records a passing attempt'
);
select results_eq(
  $$select user_id, language, code, passed_count, total_count, passed from public.exercise_attempts order by id$$,
  $$values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'python', 'x = 1', 0, 2, false),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'javascript', 'let x = 1;', 2, 2, true)$$,
  'stores the code, language, and counts for the caller'
);

select throws_ok(
  $$insert into public.exercise_attempts (user_id, track_slug, module_slug, lesson_slug, exercise_id, language, code, tests_hash, passed_count, total_count)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 't', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 1, 1)$$,
  '42501', null, 'direct inserts are refused'
);
select throws_ok($$delete from public.exercise_attempts$$, '42501', null, 'direct deletes are refused');

-- Validation
select throws_ok(
  $$select public.record_exercise_attempt('Bad Slug', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 0, 1)$$,
  '22023', 'Invalid lesson or exercise.', 'rejects a malformed slug'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex-', 'python', '', repeat('ab', 32), 0, 1)$$,
  '22023', 'Invalid lesson or exercise.', 'rejects a malformed exercise id'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'ruby', '', repeat('ab', 32), 0, 1)$$,
  '22023', 'Invalid language.', 'rejects an unknown language'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', repeat('x', 20481), repeat('ab', 32), 0, 1)$$,
  '22023', 'Code is limited to 20 KB.', 'rejects code over 20 KB'
);
select lives_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'big', 'python', repeat('x', 20480), repeat('ab', 32), 0, 1)$$,
  'accepts code of exactly 20 KB'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', 'nothex', 0, 1)$$,
  '22023', 'Invalid tests hash.', 'rejects a malformed tests hash'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 3, 2)$$,
  '22023', 'Invalid test counts.', 'rejects more passes than tests'
);

-- Rate limit: 30 attempts per exercise per minute (2 recorded above).
select lives_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 0, 1) from generate_series(1, 28)$$,
  'allows 30 attempts in a minute'
);
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 0, 1)$$,
  'PT429', 'Too many attempts. Wait a minute and try again.', 'refuses the 31st attempt in a minute'
);
select lives_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'other', 'python', '', repeat('ab', 32), 0, 1)$$,
  'the limit is per exercise'
);

-- RLS: user B sees none of A's rows.
set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select is((select count(*)::int from public.exercise_attempts), 0, 'users cannot read others'' attempts');

-- Signed out
set local request.jwt.claims = '{"role": "authenticated"}';
select throws_ok(
  $$select public.record_exercise_attempt('t', 'm', 'l', 'ex', 'python', '', repeat('ab', 32), 0, 1)$$,
  '28000', null, 'needs a signed-in user'
);

reset role;
select * from finish();
rollback;
