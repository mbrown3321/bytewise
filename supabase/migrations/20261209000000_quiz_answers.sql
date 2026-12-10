-- MAT-166: quiz_answers, one row per "Check answer" of a lesson quiz question,
-- and 10 XP for each question the first time it's answered correctly.
--
-- The server action grades the answer against the curriculum before calling
-- record_quiz_answer, but signed-in users can call the RPC themselves, so
-- `correct` is still the caller's word, as with exercise attempts (see
-- award_xp_triggers). Readers can change an answer; the latest row is the one
-- shown when the lesson is reopened.

create table public.quiz_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  track_slug public.slug not null,
  module_slug public.slug not null,
  lesson_slug public.slug not null,
  question_id public.slug not null,
  -- Indexes of the chosen options, in ascending order.
  selected int[] not null,
  option_count int not null
    constraint quiz_answers_option_count check (option_count between 2 and 20),
  -- SHA-256 (hex) of the question's answer key, so an answer given before
  -- the question changed isn't restored.
  key_hash text not null
    constraint quiz_answers_key_hash check (key_hash ~ '^[0-9a-f]{64}$'),
  correct boolean not null,
  created_at timestamptz not null default now(),
  constraint quiz_answers_selected check (
    cardinality(selected) between 1 and option_count
    and 0 <= all (selected) and option_count > all (selected)
  )
);

-- The latest answer per question, the rate limit, and a lesson's correct answers.
create index quiz_answers_lookup
  on public.quiz_answers (user_id, track_slug, module_slug, lesson_slug, question_id, created_at desc);

alter table public.quiz_answers enable row level security;

create policy "Users can read their own quiz answers"
  on public.quiz_answers for select to authenticated
  using ((select auth.uid()) = user_id);

-- Reads only; writes go through record_quiz_answer.
revoke all on public.quiz_answers from anon, authenticated;
grant select on public.quiz_answers to authenticated;

-- Records one answer for the signed-in user and returns whether it was
-- correct. Errors: 28000 signed out, 22023 invalid input, PT429 (HTTP 429
-- through PostgREST) more than 30 answers to one question in a minute.
create function public.record_quiz_answer(
  p_track_slug text,
  p_module_slug text,
  p_lesson_slug text,
  p_question_id text,
  p_selected int[],
  p_option_count int,
  p_key_hash text,
  p_correct boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  slug_pattern constant text := '^[a-z0-9]+(-[a-z0-9]+)*$';
begin
  if uid is null then
    raise exception 'Sign in to save quiz answers.' using errcode = '28000';
  end if;
  if coalesce(p_track_slug, '') !~ slug_pattern
    or coalesce(p_module_slug, '') !~ slug_pattern
    or coalesce(p_lesson_slug, '') !~ slug_pattern
    or coalesce(p_question_id, '') !~ slug_pattern then
    raise exception 'Invalid lesson or question.' using errcode = '22023';
  end if;
  if p_option_count is null or p_option_count not between 2 and 20
    or p_selected is null or array_ndims(p_selected) is distinct from 1
    or cardinality(p_selected) not between 1 and p_option_count
    or exists (
      select from unnest(p_selected) as s(i)
      where i is null or i not between 0 and p_option_count - 1
    )
    or (select count(distinct i) from unnest(p_selected) as s(i)) <> cardinality(p_selected)
    or p_correct is null then
    raise exception 'Invalid answer.' using errcode = '22023';
  end if;
  if coalesce(p_key_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid answer key hash.' using errcode = '22023';
  end if;

  -- Serialize one user's answers to one question so the count is exact.
  perform pg_advisory_xact_lock(
    hashtextextended(uid::text || '/quiz/' || p_track_slug || '/' || p_module_slug
      || '/' || p_lesson_slug || '/' || p_question_id, 0)
  );
  if (
    select count(*) from public.quiz_answers
    where user_id = uid
      and track_slug = p_track_slug
      and module_slug = p_module_slug
      and lesson_slug = p_lesson_slug
      and question_id = p_question_id
      and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many answers. Wait a minute and try again.' using errcode = 'PT429';
  end if;

  insert into public.quiz_answers (
    user_id, track_slug, module_slug, lesson_slug, question_id,
    selected, option_count, key_hash, correct
  ) values (
    uid, p_track_slug, p_module_slug, p_lesson_slug, p_question_id,
    array(select i from unnest(p_selected) as s(i) order by i),
    p_option_count, p_key_hash, p_correct
  );
  return p_correct;
end;
$$;

revoke all on function public.record_quiz_answer(text, text, text, text, int[], int, text, boolean) from public, anon;
grant execute on function public.record_quiz_answer(text, text, text, text, int[], int, text, boolean) to authenticated;

-- XP ------------------------------------------------------------------------------

-- xp_events names a question the way it names an exercise. Each question earns
-- XP once, so question_id joins the uniqueness key.
alter table public.xp_events
  add column question_id public.slug,
  drop constraint xp_events_reason,
  add constraint xp_events_reason
    check (reason in ('lesson_completed', 'exercise_passed', 'question_answered')),
  add constraint xp_events_question_id
    check ((reason = 'question_answered') = (question_id is not null)),
  drop constraint xp_events_once,
  add constraint xp_events_once unique nulls not distinct
    (user_id, reason, track_slug, module_slug, lesson_slug, exercise_id, question_id);

create or replace function public.xp_amount(p_reason text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'lesson_completed' then 50
    when 'exercise_passed' then 20
    when 'question_answered' then 10
  end;
$$;

-- Runs as the table owner, since users can't write xp_events. A question that
-- already earned XP is skipped, so answering it correctly again earns nothing.
create function public.award_question_xp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.xp_events (user_id, amount, reason, track_slug, module_slug, lesson_slug, question_id)
  values (
    new.user_id, public.xp_amount('question_answered'), 'question_answered',
    new.track_slug, new.module_slug, new.lesson_slug, new.question_id
  )
  on conflict on constraint xp_events_once do nothing;
  return null;
end;
$$;

revoke all on function public.award_question_xp() from public, anon, authenticated;

create trigger quiz_answers_award_xp
  after insert on public.quiz_answers
  for each row when (new.correct)
  execute function public.award_question_xp();
