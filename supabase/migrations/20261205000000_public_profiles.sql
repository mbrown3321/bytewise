-- MAT-105: public profile lookups.
--
-- profiles RLS lets users read only their own row. These functions expose the
-- public fields of any profile, and whether a username is free, without
-- opening up the private columns (preferred_language, leaderboard_opt_in, ...).

-- The public fields of the profile with this username, or no row.
create function public.get_public_profile(p_username text)
returns table (username text, display_name text, avatar_url text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.display_name, p.avatar_url, p.created_at
  from public.profiles p
  where p.username = lower(p_username);
$$;

-- True when nobody else has this username. The caller's own username counts
-- as available, so /settings doesn't flag the current value. Format isn't
-- checked here; the client and the column's domain do that.
create function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles p
    where p.username = lower(p_username)
      and p.id is distinct from (select auth.uid())
  );
$$;

revoke execute on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;
revoke execute on function public.username_available(text) from public, anon;
grant execute on function public.username_available(text) to authenticated;
