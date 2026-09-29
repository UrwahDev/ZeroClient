-- ZeroClient Social Phase 4: realtime presence and Minecraft status.
-- Run after supabase/phase1_auth.sql and supabase/phase2_friends.sql.

alter table public.profiles
  add column if not exists presence_status text not null default 'offline'
    check (presence_status in ('offline', 'online', 'launcher', 'playing')),
  add column if not exists minecraft_version text,
  add column if not exists minecraft_server text;

create index if not exists profiles_presence_status_idx on public.profiles (presence_status);
create index if not exists profiles_last_seen_idx on public.profiles (last_seen desc);

drop function if exists public.get_friends();

create or replace function public.get_friends()
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  minecraft_username text,
  friendship_created_at timestamptz,
  status_message text,
  last_seen timestamptz,
  presence_status text,
  minecraft_version text,
  minecraft_server text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.minecraft_username,
    f.created_at as friendship_created_at,
    p.status_message,
    p.last_seen,
    p.presence_status,
    p.minecraft_version,
    p.minecraft_server
  from public.friendships f
  join public.profiles p on p.id = case when f.user1_id = auth.uid() then f.user2_id else f.user1_id end
  where auth.uid() is not null
    and (f.user1_id = auth.uid() or f.user2_id = auth.uid())
  order by
    case p.presence_status when 'playing' then 0 when 'launcher' then 1 when 'online' then 2 else 3 end,
    p.username_normalized asc;
$$;
