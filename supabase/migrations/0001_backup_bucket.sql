-- Regista cloud backup: one private Storage bucket, and each person can only reach their own folder.
--
-- Run this once in the Supabase dashboard (SQL Editor), or with `supabase db push`.
-- Files are stored as  gearos-backups/<user id>/snapshot.json  and  gearos-backups/<user id>/media/<folder>/<file>.

insert into storage.buckets (id, name, public, file_size_limit)
values ('gearos-backups', 'gearos-backups', false, 52428800) -- 50 MB per file
on conflict (id) do nothing;

create policy "gearos backups: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'gearos-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "gearos backups: upload to own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'gearos-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "gearos backups: replace in own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'gearos-backups' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'gearos-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "gearos backups: delete from own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'gearos-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);
