-- Private cloud backups. One object per account: vault-backups/<user id>/backup.json
-- The file is an envelope (time, item count, schema version) around an encrypted snapshot of the vault.
-- Receipt and warranty files sit beside it in vault-backups/<user id>/media/<folder>/<file>.

insert into storage.buckets (id, name, public, file_size_limit)
values ('vault-backups', 'vault-backups', false, 52428800)
on conflict (id) do nothing;

create policy "vault backups: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'vault-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "vault backups: upload to own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'vault-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "vault backups: replace in own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'vault-backups' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'vault-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "vault backups: delete from own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'vault-backups' and (storage.foldername(name))[1] = (select auth.uid())::text);
