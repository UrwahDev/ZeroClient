-- ZeroClient Social Phase 2: user search, friend requests, and friends list.
-- Run after supabase/phase1_auth.sql in the Supabase SQL editor.

create extension if not exists pgcrypto;

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);

create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests (
    least(sender_id::text, receiver_id::text),
    greatest(sender_id::text, receiver_id::text)
  )
  where status = 'pending';

create table if not exists public.friendships (
  user1_id uuid not null references auth.users(id) on delete cascade,
  user2_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user1_id, user2_id),
  check (user1_id <> user2_id),
  check (user1_id::text < user2_id::text)
);

create table if not exists public.blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;

drop policy if exists "friend requests are visible to both users" on public.friend_requests;
create policy "friend requests are visible to both users"
  on public.friend_requests
  for select
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "users can create their own friend requests" on public.friend_requests;
create policy "users can create their own friend requests"
  on public.friend_requests
  for insert
  with check (auth.uid() = sender_id);

drop policy if exists "users can update their own friend requests" on public.friend_requests;
create policy "users can update their own friend requests"
  on public.friend_requests
  for update
  using (auth.uid() = sender_id or auth.uid() = receiver_id)
  with check (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "friendships are visible to both users" on public.friendships;
create policy "friendships are visible to both users"
  on public.friendships
  for select
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists "users can remove their friendships" on public.friendships;
create policy "users can remove their friendships"
  on public.friendships
  for delete
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists "blocks are visible to owner" on public.blocks;
create policy "blocks are visible to owner"
  on public.blocks
  for select
  using (auth.uid() = blocker_id);

drop policy if exists "users can block" on public.blocks;
create policy "users can block"
  on public.blocks
  for insert
  with check (auth.uid() = blocker_id);

drop policy if exists "users can unblock" on public.blocks;
create policy "users can unblock"
  on public.blocks
  for delete
  using (auth.uid() = blocker_id);

create or replace function public.touch_friend_request_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists friend_requests_touch_updated_at on public.friend_requests;
create trigger friend_requests_touch_updated_at
before update on public.friend_requests
for each row execute function public.touch_friend_request_updated_at();

create or replace function public.friend_pair(a uuid, b uuid)
returns table(user1_id uuid, user2_id uuid)
language sql
immutable
as $$
  select
    case when a::text < b::text then a else b end,
    case when a::text < b::text then b else a end;
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.friendships f
    join public.friend_pair(a, b) p on f.user1_id = p.user1_id and f.user2_id = p.user2_id
  );
$$;

create or replace function public.search_profiles(search_query text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  minecraft_username text,
  relation_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.minecraft_username,
    case
      when p.id = auth.uid() then 'self'
      when exists (select 1 from public.blocks b where (b.blocker_id = auth.uid() and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = auth.uid())) then 'blocked'
      when public.are_friends(auth.uid(), p.id) then 'friend'
      when exists (select 1 from public.friend_requests fr where fr.sender_id = auth.uid() and fr.receiver_id = p.id and fr.status = 'pending') then 'pending_outgoing'
      when exists (select 1 from public.friend_requests fr where fr.sender_id = p.id and fr.receiver_id = auth.uid() and fr.status = 'pending') then 'pending_incoming'
      else 'none'
    end as relation_status
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and (
      length(trim(search_query)) = 0
      or p.username_normalized ilike lower(trim(search_query)) || '%'
      or p.display_name ilike trim(search_query) || '%'
      or p.minecraft_username ilike trim(search_query) || '%'
    )
  order by p.username_normalized asc
  limit 25;
$$;

create or replace function public.get_friends()
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  minecraft_username text,
  friendship_created_at timestamptz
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
    f.created_at as friendship_created_at
  from public.friendships f
  join public.profiles p on p.id = case when f.user1_id = auth.uid() then f.user2_id else f.user1_id end
  where auth.uid() is not null
    and (f.user1_id = auth.uid() or f.user2_id = auth.uid())
  order by p.username_normalized asc;
$$;

create or replace function public.get_pending_friend_requests()
returns table (
  request_id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  direction text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    fr.id as request_id,
    p.id as user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    case when fr.receiver_id = auth.uid() then 'incoming' else 'outgoing' end as direction,
    fr.created_at
  from public.friend_requests fr
  join public.profiles p on p.id = case when fr.receiver_id = auth.uid() then fr.sender_id else fr.receiver_id end
  where auth.uid() is not null
    and fr.status = 'pending'
    and (fr.sender_id = auth.uid() or fr.receiver_id = auth.uid())
  order by fr.created_at desc;
$$;

create or replace function public.send_friend_request(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  reverse_request uuid;
  p record;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  if target_user_id is null or target_user_id = me then
    raise exception 'Invalid friend request target';
  end if;
  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'User profile not found';
  end if;
  if exists (select 1 from public.blocks where (blocker_id = me and blocked_id = target_user_id) or (blocker_id = target_user_id and blocked_id = me)) then
    raise exception 'Friend request is blocked';
  end if;

  select * into p from public.friend_pair(me, target_user_id);
  if exists (select 1 from public.friendships where user1_id = p.user1_id and user2_id = p.user2_id) then
    raise exception 'Already friends';
  end if;

  select id into reverse_request
  from public.friend_requests
  where sender_id = target_user_id and receiver_id = me and status = 'pending'
  limit 1;

  if reverse_request is not null then
    update public.friend_requests set status = 'accepted' where id = reverse_request;
    insert into public.friendships (user1_id, user2_id) values (p.user1_id, p.user2_id)
      on conflict do nothing;
    return jsonb_build_object('status', 'accepted');
  end if;

  if exists (select 1 from public.friend_requests where sender_id = me and receiver_id = target_user_id and status = 'pending') then
    raise exception 'Friend request already sent';
  end if;

  insert into public.friend_requests (sender_id, receiver_id) values (me, target_user_id);
  return jsonb_build_object('status', 'pending');
end;
$$;

create or replace function public.accept_friend_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  fr public.friend_requests%rowtype;
  p record;
begin
  select * into fr from public.friend_requests where id = request_id and receiver_id = me and status = 'pending';
  if not found then
    raise exception 'Pending friend request not found';
  end if;
  select * into p from public.friend_pair(fr.sender_id, fr.receiver_id);
  update public.friend_requests set status = 'accepted' where id = request_id;
  insert into public.friendships (user1_id, user2_id) values (p.user1_id, p.user2_id)
    on conflict do nothing;
end;
$$;

create or replace function public.decline_friend_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.friend_requests
  set status = 'declined'
  where id = request_id and receiver_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Pending friend request not found';
  end if;
end;
$$;

create or replace function public.cancel_friend_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.friend_requests
  set status = 'cancelled'
  where id = request_id and sender_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Pending friend request not found';
  end if;
end;
$$;

create or replace function public.remove_friend(friend_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
begin
  select * into p from public.friend_pair(auth.uid(), friend_user_id);
  delete from public.friendships where user1_id = p.user1_id and user2_id = p.user2_id;
  if not found then
    raise exception 'Friendship not found';
  end if;
end;
$$;

grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.get_friends() to authenticated;
grant execute on function public.get_pending_friend_requests() to authenticated;
grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.decline_friend_request(uuid) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
