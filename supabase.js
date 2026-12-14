-- Jalankan di Supabase SQL Editor.
-- Bucket privat khusus file backup website GCP.
insert into storage.buckets (id, name, public)
values ('gcp-backups', 'gcp-backups', false)
on conflict (id) do update set public = false;

-- Kebijakan ini mengizinkan akses Storage memakai publishable/anon key
-- hanya pada bucket backup khusus ini. Jangan simpan data rahasia di bucket ini.
drop policy if exists "GCP website backup upload" on storage.objects;
drop policy if exists "GCP website backup read" on storage.objects;

create policy "GCP website backup upload"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'gcp-backups');

create policy "GCP website backup read"
on storage.objects for select to anon, authenticated
using (bucket_id = 'gcp-backups');
