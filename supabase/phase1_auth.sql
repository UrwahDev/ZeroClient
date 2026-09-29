-- Phase 1: PeraClient Social auth/profile setup.
-- Run this in the Supabase SQL editor for the project used by the launcher.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  username_normalized text not null unique,
  display_name text,
  avatar_url text,
  minecraft_uuid text,
  minecraft_username text,
  status_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen timestamptz
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are publicly readable to authenticated users" on public.profiles;
create policy "Profiles are publicly readable to authenticated users"
on public.profiles for select
to authenticated
using (true);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
on public.profiles for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
on public.profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_username text;
  clean_username text;
begin
  raw_username := coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'Player');
  clean_username := regexp_replace(raw_username, '[^A-Za-z0-9_]', '_', 'g');
  clean_username := substring(clean_username from 1 for 20);
  if length(clean_username) < 3 then
    clean_username := 'Player_' || substring(replace(new.id::text, '-', '') from 1 for 8);
  end if;

  insert into public.profiles (
    id,
    username,
    username_normalized,
    display_name,
    status_message
  )
  values (
    new.id,
    clean_username,
    lower(clean_username),
    coalesce(new.raw_user_meta_data->>'display_name', clean_username),
    'Playing PeraClient'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user_profile();

