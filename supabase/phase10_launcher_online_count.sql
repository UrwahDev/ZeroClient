-- ZeroClient Phase 10: privacy-safe launcher-wide online count.
-- Run after phase9_call_stale_cleanup.sql.

create or replace function public.get_launcher_online_count()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct user_id)
  from public.presence_sessions
  where last_seen > now() - interval '90 seconds';
$$;

revoke all on function public.get_launcher_online_count() from public, anon;
grant execute on function public.get_launcher_online_count() to authenticated;