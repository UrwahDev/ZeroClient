-- ZeroClient Phase 7: private image messages, video calls, and screen sharing.
-- Run after phase6_voice_settings_abuse.sql.

alter table public.messages
  add column if not exists message_type text not null default 'text'
    check (message_type in ('text', 'image')),
  add column if not exists media_path text,
  add column if not exists media_mime text,
  add column if not exists media_size bigint;

alter table public.calls
  add column if not exists call_type text not null default 'audio'
    check (call_type in ('audio', 'video'));

alter table public.call_signals drop constraint if exists call_signals_signal_type_check;
alter table public.call_signals add constraint call_signals_signal_type_check
  check (signal_type in ('offer', 'answer', 'ice', 'screen_state'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 10485760, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat members read media" on storage.objects;
create policy "chat members read media" on storage.objects for select to authenticated
using (
  bucket_id = 'chat-media' and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
  )
);

drop policy if exists "chat members upload own media" on storage.objects;
create policy "chat members upload own media" on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-media'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and public.can_interact(c.user1_id, c.user2_id)
      and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
  )
);

drop policy if exists "users delete own chat media" on storage.objects;
create policy "users delete own chat media" on storage.objects for delete to authenticated
using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text);

drop function if exists public.get_messages(uuid, timestamptz);
create function public.get_messages(p_conversation_id uuid, p_before_message_at timestamptz default null)
returns table (
  id uuid, conversation_id uuid, sender_id uuid, body text, created_at timestamptz,
  edited_at timestamptz, deleted_at timestamptz, read_at timestamptz,
  message_type text, media_path text, media_mime text, media_size bigint
)
language sql stable security definer set search_path = public
as $$
  select m.id, m.conversation_id, m.sender_id, m.body, m.created_at, m.edited_at, m.deleted_at,
    case when m.sender_id = auth.uid() and other_read.last_read_at >= m.created_at then other_read.last_read_at end,
    m.message_type, m.media_path, m.media_mime, m.media_size
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  left join public.conversation_reads other_read on other_read.conversation_id = c.id and other_read.user_id <> auth.uid()
  where m.conversation_id = p_conversation_id
    and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    and (p_before_message_at is null or m.created_at < p_before_message_at)
  order by m.created_at desc limit 80;
$$;

create or replace function public.send_image_message(
  p_conversation_id uuid, p_message_id uuid, p_media_path text,
  p_media_mime text, p_media_size bigint, p_caption text default ''
)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); peer uuid; row public.messages%rowtype;
begin
  select case when c.user1_id = me then c.user2_id else c.user1_id end into peer
  from public.conversations c where c.id = p_conversation_id and (c.user1_id = me or c.user2_id = me);
  if peer is null or not public.can_interact(me, peer) then raise exception 'Conversation unavailable'; end if;
  perform public.enforce_rate_limit('image_message', 8, interval '1 minute');
  if p_media_mime not in ('image/png','image/jpeg','image/webp','image/gif') then raise exception 'Unsupported image type'; end if;
  if p_media_size < 1 or p_media_size > 10485760 then raise exception 'Image must be at most 10 MB'; end if;
  if p_media_path not like p_conversation_id::text || '/' || me::text || '/%' then raise exception 'Invalid media path'; end if;
  insert into public.messages (id, conversation_id, sender_id, body, message_type, media_path, media_mime, media_size)
  values (p_message_id, p_conversation_id, me, left(coalesce(nullif(trim(p_caption),''),'📷 Image'),500), 'image', p_media_path, p_media_mime, p_media_size)
  on conflict (id) do nothing returning * into row;
  if row.id is null then select * into row from public.messages where id = p_message_id and sender_id = me; end if;
  update public.conversations set last_message_at = greatest(coalesce(last_message_at,row.created_at),row.created_at) where id=p_conversation_id;
  return to_jsonb(row) || jsonb_build_object('read_at',null);
end $$;

drop function if exists public.start_call(uuid);
create function public.start_call(p_receiver_id uuid, p_call_type text default 'audio')
returns public.calls language plpgsql security definer set search_path = public
as $$
declare row public.calls%rowtype;
begin
  perform public.enforce_rate_limit('start_call',5,interval '1 minute');
  if p_call_type not in ('audio','video') then raise exception 'Invalid call type'; end if;
  if not public.can_interact(auth.uid(),p_receiver_id) then raise exception 'Calls require an unblocked friendship'; end if;
  if (select call_policy from public.profiles where id=p_receiver_id)='nobody' then raise exception 'This user is not accepting calls'; end if;
  if exists(select 1 from public.calls where status in ('ringing','connecting','connected') and (caller_id in(auth.uid(),p_receiver_id) or receiver_id in(auth.uid(),p_receiver_id))) then raise exception 'A participant is busy'; end if;
  insert into public.calls(caller_id,receiver_id,call_type) values(auth.uid(),p_receiver_id,p_call_type) returning * into row;
  return row;
end $$;

revoke all on function public.send_image_message(uuid,uuid,text,text,bigint,text) from public,anon;
revoke all on function public.start_call(uuid,text) from public,anon;
grant execute on function public.send_image_message(uuid,uuid,text,text,bigint,text) to authenticated;
grant execute on function public.start_call(uuid,text) to authenticated;