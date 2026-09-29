-- ZeroClient Social Phase 5: security hardening, realtime chat, typing,
-- idempotent messages, read receipts, and multi-device presence.
-- Run after phase1_auth.sql, phase2_friends.sql, phase3_chat.sql,
-- and phase4_presence.sql. This migration is safe to run more than once.

create extension if not exists pgcrypto;

create table if not exists public.typing_indicators (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_typing boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.presence_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('online', 'launcher', 'playing')),
  status_message text not null default '',
  minecraft_version text,
  minecraft_server text,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists presence_sessions_user_seen_idx
  on public.presence_sessions (user_id, last_seen desc);
create index if not exists typing_indicators_updated_idx
  on public.typing_indicators (conversation_id, updated_at desc);

alter table public.typing_indicators enable row level security;
alter table public.presence_sessions enable row level security;

-- Helper functions are security definers so policies and RPCs can make the
-- same server-authoritative decision without allowing direct table writes.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b)
       or (bl.blocker_id = b and bl.blocked_id = a)
  );
$$;

create or replace function public.can_interact(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select a is not null
    and b is not null
    and public.are_friends(a, b)
    and not public.is_blocked_between(a, b);
$$;

-- Remove all direct mutation policies. Authenticated clients mutate social
-- state only through the validated RPCs below.
drop policy if exists "users can create their own friend requests" on public.friend_requests;
drop policy if exists "users can update their own friend requests" on public.friend_requests;
drop policy if exists "users can remove their friendships" on public.friendships;
drop policy if exists "users can block" on public.blocks;
drop policy if exists "users can unblock" on public.blocks;

drop policy if exists "Profiles are publicly readable to authenticated users" on public.profiles;
drop policy if exists "profiles visible to self and friends" on public.profiles;
create policy "profiles visible to self and friends"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.friendships f
      where (f.user1_id = auth.uid() and f.user2_id = profiles.id)
         or (f.user2_id = auth.uid() and f.user1_id = profiles.id)
    )
  );

drop policy if exists "friend requests are visible to both users" on public.friend_requests;
create policy "friend requests are visible to both users"
  on public.friend_requests for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "friendships are visible to both users" on public.friendships;
create policy "friendships are visible to both users"
  on public.friendships for select to authenticated
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists "blocks are visible to owner" on public.blocks;
create policy "blocks are visible to owner"
  on public.blocks for select to authenticated
  using (auth.uid() = blocker_id);

drop policy if exists "conversations visible to members" on public.conversations;
create policy "conversations visible to members"
  on public.conversations for select to authenticated
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists "messages visible to conversation members" on public.messages;
create policy "messages visible to conversation members"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists "conversation reads visible to owner" on public.conversation_reads;
drop policy if exists "conversation reads visible to members" on public.conversation_reads;
create policy "conversation reads visible to members"
  on public.conversation_reads for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_reads.conversation_id
        and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists "typing visible to conversation members" on public.typing_indicators;
create policy "typing visible to conversation members"
  on public.typing_indicators for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = typing_indicators.conversation_id
        and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists "presence visible to self and friends" on public.presence_sessions;
create policy "presence visible to self and friends"
  on public.presence_sessions for select to authenticated
  using (
    user_id = auth.uid()
    or public.can_interact(auth.uid(), user_id)
  );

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
      when public.are_friends(auth.uid(), p.id) then 'friend'
      when exists (
        select 1 from public.friend_requests fr
        where fr.sender_id = auth.uid() and fr.receiver_id = p.id and fr.status = 'pending'
      ) then 'pending_outgoing'
      when exists (
        select 1 from public.friend_requests fr
        where fr.sender_id = p.id and fr.receiver_id = auth.uid() and fr.status = 'pending'
      ) then 'pending_incoming'
      else 'none'
    end
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and length(trim(search_query)) between 2 and 64
    and not public.is_blocked_between(auth.uid(), p.id)
    and (
      p.username_normalized ilike lower(trim(search_query)) || '%'
      or p.display_name ilike trim(search_query) || '%'
      or p.minecraft_username ilike trim(search_query) || '%'
    )
  order by p.username_normalized
  limit 25;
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
    fr.id,
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    case when fr.receiver_id = auth.uid() then 'incoming' else 'outgoing' end,
    fr.created_at
  from public.friend_requests fr
  join public.profiles p
    on p.id = case when fr.receiver_id = auth.uid() then fr.sender_id else fr.receiver_id end
  where auth.uid() is not null
    and fr.status = 'pending'
    and (fr.sender_id = auth.uid() or fr.receiver_id = auth.uid())
    and not public.is_blocked_between(fr.sender_id, fr.receiver_id)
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
  pair record;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if target_user_id is null or target_user_id = me then raise exception 'Invalid friend request target'; end if;
  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'User profile not found';
  end if;
  if public.is_blocked_between(me, target_user_id) then raise exception 'Friend request is blocked'; end if;
  if public.are_friends(me, target_user_id) then raise exception 'Already friends'; end if;

  select id into reverse_request
  from public.friend_requests
  where sender_id = target_user_id and receiver_id = me and status = 'pending'
  limit 1;

  select * into pair from public.friend_pair(me, target_user_id);
  if reverse_request is not null then
    update public.friend_requests set status = 'accepted' where id = reverse_request;
    insert into public.friendships (user1_id, user2_id)
    values (pair.user1_id, pair.user2_id) on conflict do nothing;
    return jsonb_build_object('status', 'accepted');
  end if;

  if exists (
    select 1 from public.friend_requests
    where sender_id = me and receiver_id = target_user_id and status = 'pending'
  ) then raise exception 'Friend request already sent'; end if;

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
  request_row public.friend_requests%rowtype;
  pair record;
begin
  select * into request_row
  from public.friend_requests
  where id = request_id and receiver_id = me and status = 'pending'
  for update;
  if not found then raise exception 'Pending friend request not found'; end if;
  if public.is_blocked_between(request_row.sender_id, request_row.receiver_id) then
    raise exception 'Friend request is blocked';
  end if;
  select * into pair from public.friend_pair(request_row.sender_id, request_row.receiver_id);
  update public.friend_requests set status = 'accepted' where id = request_id;
  insert into public.friendships (user1_id, user2_id)
  values (pair.user1_id, pair.user2_id) on conflict do nothing;
end;
$$;

create or replace function public.remove_friend(friend_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pair record;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  select * into pair from public.friend_pair(me, friend_user_id);
  delete from public.friendships
  where user1_id = pair.user1_id and user2_id = pair.user2_id;
  if not found then raise exception 'Friendship not found'; end if;
end;
$$;

create or replace function public.block_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pair record;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if target_user_id is null or target_user_id = me then raise exception 'Invalid block target'; end if;
  if not exists (select 1 from auth.users where id = target_user_id) then raise exception 'User not found'; end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (me, target_user_id) on conflict do nothing;

  select * into pair from public.friend_pair(me, target_user_id);
  delete from public.friendships
  where user1_id = pair.user1_id and user2_id = pair.user2_id;
  update public.friend_requests
  set status = 'cancelled'
  where status = 'pending'
    and ((sender_id = me and receiver_id = target_user_id)
      or (sender_id = target_user_id and receiver_id = me));
end;
$$;

create or replace function public.unblock_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  delete from public.blocks
  where blocker_id = auth.uid() and blocked_id = target_user_id;
  if not found then raise exception 'Block not found'; end if;
end;
$$;

create or replace function public.get_blocked_users()
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  blocked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.display_name, p.avatar_url, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

drop function if exists public.get_conversations();
create function public.get_conversations()
returns table (
  conversation_id uuid,
  friend_user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  last_message text,
  last_message_at timestamptz,
  unread_count bigint,
  can_message boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    latest.body,
    c.last_message_at,
    coalesce(unread.item_count, 0),
    public.can_interact(auth.uid(), p.id)
  from public.conversations c
  join public.profiles p
    on p.id = case when c.user1_id = auth.uid() then c.user2_id else c.user1_id end
  left join lateral (
    select m.body
    from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc limit 1
  ) latest on true
  left join public.conversation_reads own_read
    on own_read.conversation_id = c.id and own_read.user_id = auth.uid()
  left join lateral (
    select count(*)::bigint as item_count
    from public.messages m
    where m.conversation_id = c.id
      and m.sender_id <> auth.uid()
      and m.deleted_at is null
      and m.created_at > coalesce(own_read.last_read_at, 'epoch'::timestamptz)
  ) unread on true
  where auth.uid() is not null
    and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
  order by c.last_message_at desc nulls last, p.username;
$$;

create or replace function public.open_conversation(friend_user_id uuid)
returns table (conversation_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pair record;
  conversation_uuid uuid;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if friend_user_id is null or friend_user_id = me then raise exception 'Invalid conversation target'; end if;
  if not public.can_interact(me, friend_user_id) then
    raise exception 'You can only chat with unblocked friends';
  end if;
  select * into pair from public.friend_pair(me, friend_user_id);
  insert into public.conversations (user1_id, user2_id)
  values (pair.user1_id, pair.user2_id)
  on conflict (user1_id, user2_id) do update set user1_id = excluded.user1_id
  returning id into conversation_uuid;
  insert into public.conversation_reads (conversation_id, user_id)
  values (conversation_uuid, me), (conversation_uuid, friend_user_id)
  on conflict do nothing;
  return query select conversation_uuid;
end;
$$;

drop function if exists public.get_messages(uuid, timestamptz);
create function public.get_messages(
  p_conversation_id uuid,
  p_before_message_at timestamptz default null
)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_at timestamptz,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.conversation_id,
    m.sender_id,
    m.body,
    m.created_at,
    m.edited_at,
    m.deleted_at,
    case
      when m.sender_id = auth.uid() and other_read.last_read_at >= m.created_at
      then other_read.last_read_at
      else null
    end
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  left join public.conversation_reads other_read
    on other_read.conversation_id = c.id and other_read.user_id <> auth.uid()
  where auth.uid() is not null
    and m.conversation_id = p_conversation_id
    and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    and (p_before_message_at is null or m.created_at < p_before_message_at)
  order by m.created_at desc
  limit 80;
$$;

drop function if exists public.send_message(uuid, text);
drop function if exists public.send_message(uuid, text, uuid);
create function public.send_message(
  p_conversation_id uuid,
  p_message_body text,
  p_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  peer uuid;
  message_row public.messages%rowtype;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  select case when c.user1_id = me then c.user2_id else c.user1_id end
  into peer
  from public.conversations c
  where c.id = p_conversation_id and (c.user1_id = me or c.user2_id = me);
  if peer is null then raise exception 'Conversation not found'; end if;
  if not public.can_interact(me, peer) then
    raise exception 'Messaging is only available between unblocked friends';
  end if;
  if length(trim(p_message_body)) = 0 or length(p_message_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;
  if p_message_id is null then raise exception 'Message ID is required'; end if;

  select * into message_row from public.messages where id = p_message_id;
  if found then
    if message_row.sender_id <> me
      or message_row.conversation_id <> p_conversation_id
      or message_row.body <> trim(p_message_body) then
      raise exception 'Message ID conflict';
    end if;
  else
    insert into public.messages (id, conversation_id, sender_id, body)
    values (p_message_id, p_conversation_id, me, trim(p_message_body))
    returning * into message_row;
  end if;

  update public.conversations
  set last_message_at = greatest(coalesce(last_message_at, message_row.created_at), message_row.created_at)
  where id = p_conversation_id;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, me, message_row.created_at)
  on conflict (conversation_id, user_id)
  do update set last_read_at = greatest(conversation_reads.last_read_at, excluded.last_read_at);

  return jsonb_build_object(
    'id', message_row.id,
    'conversation_id', message_row.conversation_id,
    'sender_id', message_row.sender_id,
    'body', message_row.body,
    'created_at', message_row.created_at,
    'edited_at', message_row.edited_at,
    'deleted_at', message_row.deleted_at,
    'read_at', null
  );
end;
$$;

create or replace function public.set_typing(
  p_conversation_id uuid,
  p_is_typing boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  peer uuid;
begin
  select case when c.user1_id = me then c.user2_id else c.user1_id end
  into peer
  from public.conversations c
  where c.id = p_conversation_id and (c.user1_id = me or c.user2_id = me);
  if peer is null or not public.can_interact(me, peer) then
    raise exception 'Conversation unavailable';
  end if;
  insert into public.typing_indicators (conversation_id, user_id, is_typing, updated_at)
  values (p_conversation_id, me, p_is_typing, now())
  on conflict (conversation_id, user_id)
  do update set is_typing = excluded.is_typing, updated_at = excluded.updated_at;
end;
$$;

create or replace function public.update_presence_session(
  p_session_id uuid,
  p_status text,
  p_status_message text,
  p_minecraft_version text default null,
  p_minecraft_server text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if p_status not in ('online', 'launcher', 'playing') then raise exception 'Invalid presence status'; end if;
  insert into public.presence_sessions (
    session_id, user_id, status, status_message, minecraft_version, minecraft_server, last_seen
  ) values (
    p_session_id, auth.uid(), p_status, left(coalesce(p_status_message, ''), 100),
    nullif(left(coalesce(p_minecraft_version, ''), 64), ''),
    nullif(left(coalesce(p_minecraft_server, ''), 255), ''), now()
  )
  on conflict (session_id) do update
  set status = excluded.status,
      status_message = excluded.status_message,
      minecraft_version = excluded.minecraft_version,
      minecraft_server = excluded.minecraft_server,
      last_seen = excluded.last_seen
  where presence_sessions.user_id = auth.uid();
end;
$$;

create or replace function public.remove_presence_session(p_session_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.presence_sessions
  where session_id = p_session_id and user_id = auth.uid();
$$;

drop function if exists public.get_friends();
create function public.get_friends()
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
    p.id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.minecraft_username,
    f.created_at,
    coalesce(live.status_message, 'Offline'),
    coalesce(live.last_seen, p.last_seen),
    coalesce(live.status, 'offline'),
    live.minecraft_version,
    live.minecraft_server
  from public.friendships f
  join public.profiles p
    on p.id = case when f.user1_id = auth.uid() then f.user2_id else f.user1_id end
  left join lateral (
    select ps.status, ps.status_message, ps.last_seen, ps.minecraft_version, ps.minecraft_server
    from public.presence_sessions ps
    where ps.user_id = p.id and ps.last_seen > now() - interval '90 seconds'
    order by
      case ps.status when 'playing' then 0 when 'launcher' then 1 else 2 end,
      ps.last_seen desc
    limit 1
  ) live on true
  where auth.uid() is not null
    and (f.user1_id = auth.uid() or f.user2_id = auth.uid())
    and not public.is_blocked_between(auth.uid(), p.id)
  order by
    case coalesce(live.status, 'offline')
      when 'playing' then 0 when 'launcher' then 1 when 'online' then 2 else 3
    end,
    p.username_normalized;
$$;

-- Realtime needs complete old/new rows for safe client reconciliation.
alter table public.friend_requests replica identity full;
alter table public.friendships replica identity full;
alter table public.blocks replica identity full;
alter table public.messages replica identity full;
alter table public.conversation_reads replica identity full;
alter table public.typing_indicators replica identity full;
alter table public.presence_sessions replica identity full;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'friend_requests', 'friendships', 'blocks', 'messages',
    'conversation_reads', 'typing_indicators', 'presence_sessions'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end $$;

-- SECURITY DEFINER functions are not callable by public/anonymous users.
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon;
revoke all on function public.can_interact(uuid, uuid) from public, anon;
revoke all on function public.friend_pair(uuid, uuid) from public, anon;
revoke all on function public.are_friends(uuid, uuid) from public, anon;
revoke all on function public.search_profiles(text) from public, anon;
revoke all on function public.get_pending_friend_requests() from public, anon;
revoke all on function public.send_friend_request(uuid) from public, anon;
revoke all on function public.accept_friend_request(uuid) from public, anon;
revoke all on function public.decline_friend_request(uuid) from public, anon;
revoke all on function public.cancel_friend_request(uuid) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.get_blocked_users() from public, anon;
revoke all on function public.get_conversations() from public, anon;
revoke all on function public.open_conversation(uuid) from public, anon;
revoke all on function public.get_messages(uuid, timestamptz) from public, anon;
revoke all on function public.send_message(uuid, text, uuid) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.set_typing(uuid, boolean) from public, anon;
revoke all on function public.update_presence_session(uuid, text, text, text, text) from public, anon;
revoke all on function public.remove_presence_session(uuid) from public, anon;

grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.can_interact(uuid, uuid) to authenticated;
grant execute on function public.get_pending_friend_requests() to authenticated;
grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.decline_friend_request(uuid) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.get_blocked_users() to authenticated;
grant execute on function public.get_conversations() to authenticated;
grant execute on function public.open_conversation(uuid) to authenticated;
grant execute on function public.get_messages(uuid, timestamptz) to authenticated;
grant execute on function public.send_message(uuid, text, uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.set_typing(uuid, boolean) to authenticated;
grant execute on function public.update_presence_session(uuid, text, text, text, text) to authenticated;
grant execute on function public.remove_presence_session(uuid) to authenticated;