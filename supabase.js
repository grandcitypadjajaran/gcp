-- GRAND CITY PADJAJARAN (GCP NAGREG) - PUBLIC GALLERY
-- Jalankan sekali melalui Supabase Dashboard > SQL Editor.
-- Bucket publik hanya untuk membaca file. Upload/hapus dilakukan backend dengan service_role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gcp-gallery',
  'gcp-gallery',
  true,
  104857600,
  array[
    'image/jpeg','image/png','image/webp','image/gif',
    'video/mp4','video/webm','video/quicktime','video/ogg'
  ]
)
on conflict (id) do update
set public = true,
    file_size_limit = 104857600,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.gallery_media (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('image','video')),
  mime_type text not null,
  storage_path text not null unique,
  public_url text not null,
  created_at timestamptz not null default now()
);

alter table public.gallery_media enable row level security;

drop policy if exists "GCP gallery is publicly readable" on public.gallery_media;
create policy "GCP gallery is publicly readable"
on public.gallery_media
for select
to anon, authenticated
using (true);

-- Tidak ada policy INSERT/UPDATE/DELETE untuk anon/authenticated.
-- Backend memakai service_role yang disimpan sebagai environment variable.

grant select on public.gallery_media to anon, authenticated;

-- Aktifkan Realtime untuk tabel galeri.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'gallery_media'
  ) then
    alter publication supabase_realtime add table public.gallery_media;
  end if;
end $$;
