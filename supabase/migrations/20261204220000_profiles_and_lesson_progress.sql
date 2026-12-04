-- MAT-102: profiles (one per auth user, created by a trigger) and
-- lesson_progress (per-user progress keyed by curriculum slugs).

-- Keeps updated_at current on every UPDATE.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Lowercase letters and digits in groups joined by single hyphens. Matches the
-- curriculum slug rule in src/lib/content/schema.ts; keep the two in sync.
create domain public.slug as text
  check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- profiles -------------------------------------------------------------------

-- Username format (also what /settings will accept, MAT-105):
--   3-30 characters, lowercase letters and digits in groups joined by single
--   hyphens. No leading, trailing, or doubled hyphens. Example: matthew-4821.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username public.slug not null unique
    constraint profiles_username_length check (char_length(username) between 3 and 30),
  display_name text
    constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 50),
  avatar_url text
    constraint profiles_avatar_url_https check (avatar_url ~ '^https://'),
  leaderboard_opt_in boolean not null default false,
  -- Code-tab choice (MAT-158). Null means the learner hasn't picked one yet.
  preferred_language text
    constraint profiles_preferred_language check (preferred_language in ('python', 'javascript')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

-- Users can read and update only their own profile. Rows are created by the
-- sign-up trigger and removed by the auth.users cascade, so no insert/delete.
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
revoke insert, delete, truncate on public.profiles from authenticated;

-- Builds a username from the email's local part: lowercased, runs of other
-- characters turned into one hyphen, trimmed to 20 characters, then a random
-- 4-digit suffix (matthew.b+x@... -> matthew-b-x-4821). Falls back to "user"
-- when nothing usable is left.
create function public.username_base(email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      trim(both '-' from left(
        trim(both '-' from regexp_replace(lower(split_part(coalesce(email, ''), '@', 1)), '[^a-z0-9]+', '-', 'g')),
        20
      )),
      ''
    ),
    'user'
  );
$$;

-- Runs as the table owner so it can insert past RLS when GoTrue creates a user.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text := public.username_base(new.email);
  candidate text;
  digits int;
begin
  -- Retry on collision. 4 digits for the first tries, then 8 so a crowded
  -- base still finishes quickly.
  for attempt in 1..20 loop
    digits := case when attempt <= 10 then 4 else 8 end;
    candidate := base || '-' || lpad(floor(random() * 10 ^ digits)::bigint::text, digits, '0');
    begin
      insert into public.profiles (id, username) values (new.id, candidate);
      return new;
    exception when unique_violation then
      -- Only a username clash is worth retrying.
      if exists (select 1 from public.profiles where id = new.id) then
        raise;
      end if;
    end;
  end loop;
  raise exception 'Could not generate a unique username for %', new.id;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.username_base(text) from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- lesson_progress ------------------------------------------------------------

-- Lessons live in content/curriculum.json, not the database, so a lesson is
-- identified by its track, module, and lesson slugs (the same path as its
-- URL). Slugs are only unique among siblings, so all three form the key.
-- Renaming a slug in the curriculum orphans existing rows; migrate them with
-- the rename.
create table public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  track_slug public.slug not null,
  module_slug public.slug not null,
  lesson_slug public.slug not null,
  status text not null default 'in_progress'
    constraint lesson_progress_status check (status in ('in_progress', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, track_slug, module_slug, lesson_slug),
  -- completed_at is set exactly when the lesson is completed.
  constraint lesson_progress_completed_at check (
    (status = 'completed') = (completed_at is not null)
  )
);

create trigger lesson_progress_set_updated_at
  before update on public.lesson_progress
  for each row execute function public.set_updated_at();

alter table public.lesson_progress enable row level security;

create policy "Users can read their own progress"
  on public.lesson_progress for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own progress"
  on public.lesson_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own progress"
  on public.lesson_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own progress"
  on public.lesson_progress for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.lesson_progress from anon;
revoke truncate on public.lesson_progress from authenticated;
