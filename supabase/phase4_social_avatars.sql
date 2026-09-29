-- ZeroClient Social Phase 4: social avatar skin storage.
-- Run after supabase/phase1_auth.sql.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-skins', 'social-skins', true, 524288, array['image/png', 'image/jpeg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "social skins are publicly readable" on storage.objects;
create policy "social skins are publicly readable"
on storage.objects for select
using (bucket_id = 'social-skins');

drop policy if exists "users upload own social skins" on storage.objects;
create policy "users upload own social skins"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'social-skins'
  and auth.uid()::text = (storage.foldername(name))[1]
);

drop policy if exists "users update own social skins" on storage.objects;
create policy "users update own social skins"
on storage.objects for update
to authenticated
using (
  bucket_id = 'social-skins'
  and auth.uid()::text = (storage.foldername(name))[1]
)
with check (
  bucket_id = 'social-skins'
  and auth.uid()::text = (storage.foldername(name))[1]
);

drop policy if exists "users delete own social skins" on storage.objects;
create policy "users delete own social skins"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'social-skins'
  and auth.uid()::text = (storage.foldername(name))[1]
);
