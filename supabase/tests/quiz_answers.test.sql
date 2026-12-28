-- Run with: npm run test:db (needs `supabase start`).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Readers lost these rights in MAT-279. The old write path is still tested,
-- as it was, until MAT-280 drops it.
grant execute on function public.record_quiz_answer(text, text, text, text, int[], int, text, boolean) to authenticated;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.com');

-- Grants ------------------------------------------------------------------------

select ok(not has_table_privilege('anon', 'public.quiz_answers', 'select'), 'anon cannot read answers');
select ok(has_table_privilege('authenticated', 'public.quiz_answers', 'select'), 'authenticated can read answers');
select ok(
  not has_table_privilege('authenticated', 'public.quiz_answers', 'insert')
  and not has_table_privilege('authenticated', 'public.quiz_answers', 'update')
  and not has_table_privilege('authenticated', 'public.quiz_answers', 'delete'),
  'authenticated cannot write answers directly'
);
select ok(
  not has_function_privilege('anon',
    'public.record_quiz_answer(text, text, text, text, int[], int, text, boolean)', 'execute'),
  'anon cannot call record_quiz_answer'
);
select ok(
  has_function_privilege('authenticated',
    'public.record_quiz_answer(text, text, text, text, int[], int, text, boolean)', 'execute'),
  'authenticated can call record_quiz_answer'
);

-- The RPC as user A -----------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "role": "authenticated"}';

select is(
  public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ab', 32), false),
  false, 'records a wrong answer'
);
select is(public.get_my_xp(), 0, 'a wrong answer earns nothing');
select is(
  public.record_quiz_answer('t', 'm', 'l', 'q', array[2, 1], 3, repeat('ab', 32), true),
  true, 'records a corrected answer'
);
select results_eq(
  $$select user_id, question_id::text, selected, option_count, correct from public.quiz_answers order by id$$,
  $$values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'q', array[0], 3, false),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'q', array[1, 2], 3, true)$$,
  'stores each answer for the caller, options sorted'
);

-- XP: 10 per question, the first time it's answered correctly.
select is(public.get_my_xp(), 10, 'a correct answer earns 10 XP');
select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ab', 32), false);
select public.record_quiz_answer('t', 'm', 'l', 'q', array[1, 2], 3, repeat('ab', 32), true);
select is(public.get_my_xp(), 10, 'answering the same question correctly again earns nothing more');
select public.record_quiz_answer('t', 'm', 'l', 'q2', array[1], 2, repeat('ab', 32), true);
select is(public.get_my_xp(), 20, 'each question in a quiz earns its own XP');
select public.record_quiz_answer('t', 'm', 'l2', 'q', array[1], 2, repeat('ab', 32), true);
select is(public.get_my_xp(), 30, 'question ids are per lesson');
select results_eq(
  $$select reason, lesson_slug::text, question_id::text, exercise_id::text from public.xp_events order by id$$,
  $$values
    ('question_answered', 'l', 'q', null::text),
    ('question_answered', 'l', 'q2', null::text),
    ('question_answered', 'l2', 'q', null::text)$$,
  'XP events name the question'
);

select throws_ok(
  $$insert into public.quiz_answers (user_id, track_slug, module_slug, lesson_slug, question_id, selected, option_count, key_hash, correct)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 't', 'm', 'l', 'q', array[0], 2, repeat('ab', 32), true)$$,
  '42501', null, 'direct inserts are refused'
);
select throws_ok($$delete from public.quiz_answers$$, '42501', null, 'direct deletes are refused');

-- Validation
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'Bad Id', array[0], 2, repeat('ab', 32), false)$$,
  '22023', 'Invalid lesson or question.', 'rejects a malformed question id'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 1, repeat('ab', 32), false)$$,
  '22023', 'Invalid answer.', 'rejects fewer than two options'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[]::int[], 3, repeat('ab', 32), false)$$,
  '22023', 'Invalid answer.', 'rejects an empty answer'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[3], 3, repeat('ab', 32), false)$$,
  '22023', 'Invalid answer.', 'rejects an option that does not exist'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[1, 1], 3, repeat('ab', 32), false)$$,
  '22023', 'Invalid answer.', 'rejects an option chosen twice'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[1], 3, 'nothex', false)$$,
  '22023', 'Invalid answer key hash.', 'rejects a malformed answer key hash'
);

-- Rate limit: 30 answers per question per minute (4 recorded above for 'q' in 'l').
select lives_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ab', 32), false) from generate_series(1, 26)$$,
  'allows 30 answers in a minute'
);
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ab', 32), false)$$,
  'PT429', 'Too many answers. Wait a minute and try again.', 'refuses the 31st answer in a minute'
);
select lives_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'other', array[0], 3, repeat('ab', 32), false)$$,
  'the limit is per question'
);

-- RLS: user B sees none of A's rows.
set local request.jwt.claims = '{"sub": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "authenticated"}';
select is((select count(*)::int from public.quiz_answers), 0, 'users cannot read others'' answers');

-- Signed out
set local request.jwt.claims = '{"role": "authenticated"}';
select throws_ok(
  $$select public.record_quiz_answer('t', 'm', 'l', 'q', array[0], 3, repeat('ab', 32), false)$$,
  '28000', null, 'needs a signed-in user'
);

reset role;
select * from finish();
rollback;
