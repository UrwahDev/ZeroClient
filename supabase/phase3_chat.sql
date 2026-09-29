-- ZeroClient Social Phase 3: one-to-one chat.
-- Run after supabase/phase1_auth.sql and supabase/phase2_friends.sql.

create extension if not exists pgcrypto;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user1_id uuid not null references auth.users(id) on delete cascade,
  user2_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  check (user1_id <> user2_id),
  check (user1_id::text < user2_id::text),
  unique (user1_id, user2_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) > 0 and length(body) <= 2000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create table if not exists public.conversation_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index if not exists conversations_user1_idx on public.conversations (user1_id);
create index if not exists conversations_user2_idx on public.conversations (user2_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;

drop policy if exists "conversations visible to members" on public.conversations;
create policy "conversations visible to members"
  on public.conversations
  for select
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists "messages visible to conversation members" on public.messages;
create policy "messages visible to conversation members"
  on public.messages
  for select
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists "conversation reads visible to owner" on public.conversation_reads;
create policy "conversation reads visible to owner"
  on public.conversation_reads
  for select
  using (auth.uid() = user_id);

create or replace function public.open_conversation(friend_user_id uuid)
returns table (conversation_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  p record;
  cid uuid;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  if friend_user_id is null or friend_user_id = me then
    raise exception 'Invalid conversation target';
  end if;
  if not public.are_friends(me, friend_user_id) then
    raise exception 'You can only chat with friends';
  end if;

  select * into p from public.friend_pair(me, friend_user_id);
  insert into public.conversations (user1_id, user2_id)
  values (p.user1_id, p.user2_id)
  on conflict (user1_id, user2_id) do update set user1_id = excluded.user1_id
  returning conversations.id into cid;

  insert into public.conversation_reads (conversation_id, user_id) values (cid, me)
    on conflict do nothing;
  insert into public.conversation_reads (conversation_id, user_id) values (cid, friend_user_id)
    on conflict do nothing;

  return query select cid;
end;
$$;

create or replace function public.get_conversations()
returns table (
  conversation_id uuid,
  friend_user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  last_message text,
  last_message_at timestamptz,
  unread_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id as conversation_id,
    p.id as friend_user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    lm.body as last_message,
    c.last_message_at,
    coalesce(uc.count, 0) as unread_count
  from public.conversations c
  join public.profiles p on p.id = case when c.user1_id = auth.uid() then c.user2_id else c.user1_id end
  left join lateral (
    select m.body
    from public.messages m
    where m.conversation_id = c.id and m.deleted_at is null
    order by m.created_at desc
    limit 1
  ) lm on true
  left join public.conversation_reads cr on cr.conversation_id = c.id and cr.user_id = auth.uid()
  left join lateral (
    select count(*)::bigint
    from public.messages m
    where m.conversation_id = c.id
      and m.sender_id <> auth.uid()
      and m.deleted_at is null
      and m.created_at > coalesce(cr.last_read_at, 'epoch'::timestamptz)
  ) uc on true
  where auth.uid() is not null
    and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
  order by c.last_message_at desc nulls last, p.username asc;
$$;

create or replace function public.get_messages(p_conversation_id uuid, p_before_message_at timestamptz default null)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.conversation_id, m.sender_id, m.body, m.created_at, m.edited_at, m.deleted_at
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where auth.uid() is not null
    and m.conversation_id = p_conversation_id
    and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    and (p_before_message_at is null or m.created_at < p_before_message_at)
  order by m.created_at desc
  limit 80;
$$;

drop function if exists public.send_message(uuid, text);
create or replace function public.send_message(p_conversation_id uuid, p_message_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  inserted public.messages%rowtype;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (c.user1_id = me or c.user2_id = me)
  ) then
    raise exception 'Conversation not found';
  end if;
  if length(trim(p_message_body)) = 0 or length(p_message_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, me, trim(p_message_body))
  returning * into inserted;

  update public.conversations set last_message_at = inserted.created_at where conversations.id = p_conversation_id;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, me, inserted.created_at)
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;

  return jsonb_build_object(
    'id', inserted.id,
    'conversation_id', inserted.conversation_id,
    'sender_id', inserted.sender_id,
    'body', inserted.body,
    'created_at', inserted.created_at,
    'edited_at', inserted.edited_at,
    'deleted_at', inserted.deleted_at
  );
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
  ) then
    raise exception 'Conversation not found';
  end if;

  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

grant execute on function public.open_conversation(uuid) to authenticated;
grant execute on function public.get_conversations() to authenticated;
grant execute on function public.get_messages(uuid, timestamptz) to authenticated;
grant execute on function public.send_message(uuid, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
