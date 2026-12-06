-- MAT-112: exercise_attempts, one row per "Check" of a lesson exercise.
--
-- Exercises run in the reader's browser, so a result is the client's word.
-- Rows are written only through record_exercise_attempt, which checks the
-- input, rate-limits, and stores the submitted code so a pass can be audited
-- later. The server action calling it has already checked the exercise exists
-- in the curriculum and passes a hash of its hidden tests.

create table public.exercise_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  track_slug public.slug not null,
  module_slug public.slug not null,
  lesson_slug public.slug not null,
  exercise_id public.slug not null,
  language text not null
    constraint exercise_attempts_language check (language in ('python', 'javascript')),
  code text not null
    constraint exercise_attempts_code_size check (octet_length(code) <= 20480),
  -- SHA-256 (hex) of the hidden tests the code was checked against.
  tests_hash text not null
    constraint exercise_attempts_tests_hash check (tests_hash ~ '^[0-9a-f]{64}$'),
  passed_count int not null,
  total_count int not null,
  passed boolean generated always as (passed_count = total_count) stored,
  created_at timestamptz not null default now(),
  constraint exercise_attempts_counts check (
    total_count between 1 and 100 and passed_count between 0 and total_count
  )
);

-- Latest code per exercise, the rate limit, and a lesson's passes.
create index exercise_attempts_lookup
  on public.exercise_attempts (user_id, track_slug, module_slug, lesson_slug, exercise_id, created_at desc);

alter table public.exercise_attempts enable row level security;

create policy "Users can read their own exercise attempts"
  on public.exercise_attempts for select to authenticated
  using ((select auth.uid()) = user_id);

-- Reads only; writes go through record_exercise_attempt.
revoke all on public.exercise_attempts from anon, authenticated;
grant select on public.exercise_attempts to authenticated;

-- Records one Check for the signed-in user and returns whether it passed.
-- Errors: 28000 signed out, 22023 invalid input, PT429 (HTTP 429 through
-- PostgREST) more than 30 attempts at one exercise in a minute.
create function public.record_exercise_attempt(
  p_track_slug text,
  p_module_slug text,
  p_lesson_slug text,
  p_exercise_id text,
  p_language text,
  p_code text,
  p_tests_hash text,
  p_passed_count int,
  p_total_count int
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
    raise exception 'Sign in to save exercise attempts.' using errcode = '28000';
  end if;
  if coalesce(p_track_slug, '') !~ slug_pattern
    or coalesce(p_module_slug, '') !~ slug_pattern
    or coalesce(p_lesson_slug, '') !~ slug_pattern
    or coalesce(p_exercise_id, '') !~ slug_pattern then
    raise exception 'Invalid lesson or exercise.' using errcode = '22023';
  end if;
  if p_language is null or p_language not in ('python', 'javascript') then
    raise exception 'Invalid language.' using errcode = '22023';
  end if;
  if p_code is null or octet_length(p_code) > 20480 then
    raise exception 'Code is limited to 20 KB.' using errcode = '22023';
  end if;
  if coalesce(p_tests_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid tests hash.' using errcode = '22023';
  end if;
  if p_total_count is null or p_passed_count is null
    or p_total_count not between 1 and 100
    or p_passed_count not between 0 and p_total_count then
    raise exception 'Invalid test counts.' using errcode = '22023';
  end if;

  -- Serialize one user's attempts at one exercise so the count is exact.
  perform pg_advisory_xact_lock(
    hashtextextended(uid::text || '/' || p_track_slug || '/' || p_module_slug
      || '/' || p_lesson_slug || '/' || p_exercise_id, 0)
  );
  if (
    select count(*) from public.exercise_attempts
    where user_id = uid
      and track_slug = p_track_slug
      and module_slug = p_module_slug
      and lesson_slug = p_lesson_slug
      and exercise_id = p_exercise_id
      and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many attempts. Wait a minute and try again.' using errcode = 'PT429';
  end if;

  insert into public.exercise_attempts (
    user_id, track_slug, module_slug, lesson_slug, exercise_id,
    language, code, tests_hash, passed_count, total_count
  ) values (
    uid, p_track_slug, p_module_slug, p_lesson_slug, p_exercise_id,
    p_language, p_code, p_tests_hash, p_passed_count, p_total_count
  );
  return p_passed_count = p_total_count;
end;
$$;

revoke all on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) from public, anon;
grant execute on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) to authenticated;
