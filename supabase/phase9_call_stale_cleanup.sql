-- ZeroClient Phase 9: recover participants from abandoned WebRTC calls.
-- Run after phase8_call_reliability.sql.

-- Clean up abandoned calls left by clients that closed or failed before they
-- could send an explicit end_call RPC.
update public.calls
set status = 'failed',
    ended_at = coalesce(ended_at, now())
where status in ('ringing', 'connecting')
  and created_at < now() - interval '2 minutes';

create or replace function public.cleanup_stale_calls(
  p_participant_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- If the same two people retry after a crashed/closed call modal, clear that
  -- pair immediately. The UI already prevents starting a second call while the
  -- current local call modal is alive, so this targets abandoned DB state.
  update public.calls
  set status = 'failed',
      ended_at = coalesce(ended_at, now())
  where p_participant_id is not null
    and status in ('ringing', 'connecting', 'connected')
    and (
      (caller_id = auth.uid() and receiver_id = p_participant_id)
      or
      (caller_id = p_participant_id and receiver_id = auth.uid())
    );

  update public.calls
  set status = 'failed',
      ended_at = coalesce(ended_at, now())
  where status in ('ringing', 'connecting', 'connected')
    and (
      p_participant_id is null
      or caller_id in (auth.uid(), p_participant_id)
      or receiver_id in (auth.uid(), p_participant_id)
    )
    and (
      (status = 'ringing' and created_at < now() - interval '45 seconds')
      or
      (status = 'connecting' and coalesce(answered_at, created_at) < now() - interval '2 minutes')
      or
      (status = 'connected' and coalesce(ended_at, answered_at, created_at) < now() - interval '6 hours')
    );
end;
$$;

create or replace function public.get_active_call_blockers(
  p_participant_id uuid default null
)
returns table (
  id uuid,
  caller_id uuid,
  receiver_id uuid,
  status text,
  created_at timestamptz,
  answered_at timestamptz,
  age_seconds integer
)
language sql
security definer
set search_path = public
as $$
  select
    c.id,
    c.caller_id,
    c.receiver_id,
    c.status,
    c.created_at,
    c.answered_at,
    extract(epoch from (now() - c.created_at))::integer as age_seconds
  from public.calls c
  where c.status in ('ringing', 'connecting', 'connected')
    and (
      c.caller_id = auth.uid()
      or c.receiver_id = auth.uid()
      or (
        p_participant_id is not null
        and (c.caller_id = p_participant_id or c.receiver_id = p_participant_id)
      )
    )
  order by c.created_at desc
  limit 20;
$$;

create or replace function public.start_call(
  p_receiver_id uuid,
  p_call_type text default 'audio'
)
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.calls%rowtype;
begin
  perform public.enforce_rate_limit('start_call', 5, interval '1 minute');

  if p_call_type not in ('audio', 'video') then
    raise exception 'Invalid call type';
  end if;
  if not public.can_interact(auth.uid(), p_receiver_id) then
    raise exception 'Calls require an unblocked friendship';
  end if;
  if (select call_policy from public.profiles where id = p_receiver_id) = 'nobody' then
    raise exception 'This user is not accepting calls';
  end if;

  -- A browser/process can disappear without ending its call. Expire old
  -- ringing/connecting rows before evaluating whether either participant is
  -- genuinely busy.
  perform public.cleanup_stale_calls(p_receiver_id);

  if exists (
    select 1
    from public.calls
    where status in ('ringing', 'connecting', 'connected')
      and (
        caller_id in (auth.uid(), p_receiver_id)
        or receiver_id in (auth.uid(), p_receiver_id)
      )
  ) then
    raise exception 'A participant is busy';
  end if;

  insert into public.calls (caller_id, receiver_id, call_type)
  values (auth.uid(), p_receiver_id, p_call_type)
  returning * into row;

  return row;
end;
$$;

revoke all on function public.start_call(uuid, text) from public, anon;
grant execute on function public.start_call(uuid, text) to authenticated;
revoke all on function public.cleanup_stale_calls(uuid) from public, anon;
grant execute on function public.cleanup_stale_calls(uuid) to authenticated;
revoke all on function public.get_active_call_blockers(uuid) from public, anon;
grant execute on function public.get_active_call_blockers(uuid) to authenticated;
