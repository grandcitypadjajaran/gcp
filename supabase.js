
-- =====================================================
-- GCP NAGREG WEBSITE BACKUP STORAGE
-- Jalankan melalui Supabase SQL Editor
-- =====================================================

-- 1. Membuat bucket privat khusus backup website
INSERT INTO storage.buckets (id, name, public)
VALUES ('gcp-backups', 'gcp-backups', false)
ON CONFLICT (id)
DO UPDATE SET public = false;


-- 2. Menghapus policy lama jika sudah ada
DROP POLICY IF EXISTS "GCP website backup upload"
ON storage.objects;

DROP POLICY IF EXISTS "GCP website backup read"
ON storage.objects;

DROP POLICY IF EXISTS "GCP website backup update"
ON storage.objects;


-- 3. Mengizinkan upload file backup
-- Hanya ke folder website/
CREATE POLICY "GCP website backup upload"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (
    bucket_id = 'gcp-backups'
    AND name LIKE 'website/%'
);


-- 4. Mengizinkan membaca file backup
CREATE POLICY "GCP website backup read"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
    bucket_id = 'gcp-backups'
    AND name LIKE 'website/%'
);


-- 5. Mengizinkan memperbarui file backup
-- Diperlukan jika upload menggunakan opsi upsert
CREATE POLICY "GCP website backup update"
ON storage.objects
FOR UPDATE
TO anon, authenticated
USING (
    bucket_id = 'gcp-backups'
    AND name LIKE 'website/%'
)
WITH CHECK (
    bucket_id = 'gcp-backups'
    AND name LIKE 'website/%'
);
