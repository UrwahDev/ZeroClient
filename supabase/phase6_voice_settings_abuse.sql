-- ZeroClient Social Phase 6: voice calls, privacy settings, notifications,
-- and server-side anti-abuse controls.
-- Run after phase5_security_realtime.sql.

alter table public.profiles
  add column if not exists friend_request_policy text not null default 'everyone'
    check (friend_request_policy in ('everyone', 'friends_of_friends', 'nobody')),
  add column if not exists call_policy text not null default 'friends'
    check (call_policy in ('friends', 'nobody'));

create table if not exists public.rate_limit_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limit_events_lookup_idx
  on public.rate_limit_events (user_id, action, created_at desc);
alter table public.rate_limit_events enable row level security;

create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'ringing'
    check (status in ('ringing', 'connecting', 'connected', 'declined', 'ended', 'missed', 'busy', 'failed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> receiver_id)
);
create index if not exists calls_participants_created_idx
  on public.calls (caller_id, receiver_id, created_at desc);

create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.calls(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  signal_type text not null check (signal_type in ('offer', 'answer', 'ice')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_call_created_idx
  on public.call_signals (call_id, created_at);

alter table public.calls enable row level security;
alter table public.call_signals enable row level security;

drop policy if exists "calls visible to participants" on public.calls;
create policy "calls visible to participants"
  on public.calls for select to authenticated
  using (auth.uid() = caller_id or auth.uid() = receiver_id);

drop policy if exists "signals visible to call participants" on public.call_signals;
create policy "signals visible to call participants"
  on public.call_signals for select to authenticated
  using (
    exists (
      select 1 from public.calls c
      where c.id = call_signals.call_id
        and (c.caller_id = auth.uid() or c.receiver_id = auth.uid())
    )
  );

create or replace function public.enforce_rate_limit(
  p_action text,
  p_max_events integer,
  p_window interval
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  event_count integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  delete from public.rate_limit_events where created_at < now() - interval '1 day';
  select count(*) into event_count
  from public.rate_limit_events
  where user_id = auth.uid() and action = p_action and created_at >= now() - p_window;
  if event_count >= p_max_events then
    raise exception 'Rate limit exceeded for %', p_action using errcode = 'P0001';
  end if;
  insert into public.rate_limit_events (user_id, action) values (auth.uid(), p_action);
end;
$$;

create or replace function public.social_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'messages' then
    perform public.enforce_rate_limit('message', 20, interval '10 seconds');
  elsif tg_table_name = 'friend_requests' then
    perform public.enforce_rate_limit('friend_request', 10, interval '1 minute');
    if (select friend_request_policy from public.profiles where id = new.receiver_id) = 'nobody' then
      raise exception 'This user is not accepting friend requests';
    end if;
    if (select friend_request_policy from public.profiles where id = new.receiver_id) = 'friends_of_friends'
      and not exists (
        select 1
        from public.friendships mine
        join public.friendships theirs
          on (mine.user1_id = theirs.user1_id or mine.user1_id = theirs.user2_id
           or mine.user2_id = theirs.user1_id or mine.user2_id = theirs.user2_id)
        where (mine.user1_id = auth.uid() or mine.user2_id = auth.uid())
          and (theirs.user1_id = new.receiver_id or theirs.user2_id = new.receiver_id)
      ) then raise exception 'Only friends of friends can send this user requests';
    end if;
    if (select count(*) from public.friendships where user1_id = auth.uid() or user2_id = auth.uid()) >= 500 then
      raise exception 'Friend limit reached';
    end if;
    if (select count(*) from public.friend_requests where sender_id = auth.uid() and status = 'pending') >= 50 then
      raise exception 'Pending friend request limit reached';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists messages_rate_limit_guard on public.messages;
create trigger messages_rate_limit_guard
before insert on public.messages
for each row execute function public.social_insert_guard();

drop trigger if exists friend_requests_rate_limit_guard on public.friend_requests;
create trigger friend_requests_rate_limit_guard
before insert on public.friend_requests
for each row execute function public.social_insert_guard();

create or replace function public.start_call(p_receiver_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare
  call_row public.calls%rowtype;
begin
  perform public.enforce_rate_limit('start_call', 5, interval '1 minute');
  if not public.can_interact(auth.uid(), p_receiver_id) then
    raise exception 'Calls are only available between unblocked friends';
  end if;
  if (select call_policy from public.profiles where id = p_receiver_id) = 'nobody' then
    raise exception 'This user is not accepting calls';
  end if;
  if exists (
    select 1 from public.calls
    where status in ('ringing', 'connecting', 'connected')
      and (caller_id in (auth.uid(), p_receiver_id) or receiver_id in (auth.uid(), p_receiver_id))
  ) then raise exception 'A participant is already busy'; end if;
  insert into public.calls (caller_id, receiver_id)
  values (auth.uid(), p_receiver_id) returning * into call_row;
  return call_row;
end;
$$;

create or replace function public.answer_call(p_call_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare call_row public.calls%rowtype;
begin
  update public.calls set status = 'connecting', answered_at = now()
  where id = p_call_id and receiver_id = auth.uid() and status = 'ringing'
  returning * into call_row;
  if not found then raise exception 'Call is no longer available'; end if;
  return call_row;
end;
$$;

create or replace function public.set_call_connected(p_call_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.calls set status = 'connected'
  where id = p_call_id
    and (caller_id = auth.uid() or receiver_id = auth.uid())
    and status = 'connecting';
end;
$$;

create or replace function public.end_call(p_call_id uuid, p_status text default 'ended')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('declined', 'ended', 'missed', 'failed') then
    raise exception 'Invalid final call status';
  end if;
  update public.calls set status = p_status, ended_at = now()
  where id = p_call_id
    and (caller_id = auth.uid() or receiver_id = auth.uid())
    and status in ('ringing', 'connecting', 'connected');
end;
$$;

create or replace function public.send_call_signal(
  p_call_id uuid,
  p_signal_type text,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.enforce_rate_limit('call_signal', 180, interval '1 minute');
  if p_signal_type not in ('offer', 'answer', 'ice') then raise exception 'Invalid signal type'; end if;
  if not exists (
    select 1 from public.calls
    where id = p_call_id
      and status in ('ringing', 'connecting', 'connected')
      and (caller_id = auth.uid() or receiver_id = auth.uid())
  ) then raise exception 'Call is unavailable'; end if;
  insert into public.call_signals (call_id, sender_id, signal_type, payload)
  values (p_call_id, auth.uid(), p_signal_type, p_payload);
end;
$$;

create or replace function public.get_call_signals(p_call_id uuid)
returns setof public.call_signals
language sql
stable
security definer
set search_path = public
as $$
  select s.* from public.call_signals s
  join public.calls c on c.id = s.call_id
  where s.call_id = p_call_id
    and (c.caller_id = auth.uid() or c.receiver_id = auth.uid())
  order by s.created_at;
$$;

create or replace function public.update_privacy_settings(
  p_friend_request_policy text,
  p_call_policy text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_friend_request_policy not in ('everyone', 'friends_of_friends', 'nobody') then raise exception 'Invalid friend request policy'; end if;
  if p_call_policy not in ('friends', 'nobody') then raise exception 'Invalid call policy'; end if;
  update public.profiles
  set friend_request_policy = p_friend_request_policy, call_policy = p_call_policy
  where id = auth.uid();
end;
$$;

alter table public.calls replica identity full;
alter table public.call_signals replica identity full;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'calls') then
    alter publication supabase_realtime add table public.calls;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_signals') then
    alter publication supabase_realtime add table public.call_signals;
  end if;
end $$;

revoke all on table public.rate_limit_events from anon, authenticated;
revoke all on table public.calls from anon, authenticated;
revoke all on table public.call_signals from anon, authenticated;
grant select on table public.calls to authenticated;
grant select on table public.call_signals to authenticated;

revoke all on function public.enforce_rate_limit(text, integer, interval) from public, anon;
revoke all on function public.start_call(uuid) from public, anon;
revoke all on function public.answer_call(uuid) from public, anon;
revoke all on function public.set_call_connected(uuid) from public, anon;
revoke all on function public.end_call(uuid, text) from public, anon;
revoke all on function public.send_call_signal(uuid, text, jsonb) from public, anon;
revoke all on function public.get_call_signals(uuid) from public, anon;
revoke all on function public.update_privacy_settings(text, text) from public, anon;

grant execute on function public.start_call(uuid) to authenticated;
grant execute on function public.answer_call(uuid) to authenticated;
grant execute on function public.set_call_connected(uuid) to authenticated;
grant execute on function public.end_call(uuid, text) to authenticated;
grant execute on function public.send_call_signal(uuid, text, jsonb) to authenticated;
grant execute on function public.get_call_signals(uuid) to authenticated;
grant execute on function public.update_privacy_settings(text, text) to authenticated;