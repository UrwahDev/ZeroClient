-- ZeroClient Phase 8: WebRTC signaling reliability.
-- Run after phase7_media_video.sql.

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
  if p_signal_type not in ('offer', 'answer', 'ice', 'screen_state') then
    raise exception 'Invalid signal type';
  end if;
  if not exists (
    select 1 from public.calls
    where id = p_call_id
      and status in ('ringing', 'connecting', 'connected')
      and (caller_id = auth.uid() or receiver_id = auth.uid())
  ) then
    raise exception 'Call is unavailable';
  end if;
  insert into public.call_signals (call_id, sender_id, signal_type, payload)
  values (p_call_id, auth.uid(), p_signal_type, p_payload);
end;
$$;

revoke all on function public.send_call_signal(uuid, text, jsonb) from public, anon;
grant execute on function public.send_call_signal(uuid, text, jsonb) to authenticated;