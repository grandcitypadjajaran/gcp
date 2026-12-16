-- 1. Buat Tabel untuk Konten Website (Judul, Warna, Deskripsi, dll)
CREATE TABLE IF NOT EXISTS gcp_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_title text DEFAULT 'Grand City Padjajaran',
  hero_title text DEFAULT 'GCP NAGREG · INVESTMENT PROJECT',
  contact_email text DEFAULT 'grandcitypadjajaran@gmail.com',
  project_description text,
  project_section_title text,
  accent_color text DEFAULT '#b08d57',
  hero_bg_color text DEFAULT '#0a1628',
  updated_at timestamptz DEFAULT now()
);

-- Masukkan 1 baris data default jika tabel masih kosong
INSERT INTO gcp_content (site_title, hero_title, contact_email) 
SELECT 'Grand City Padjajaran', 'GCP NAGREG · INVESTMENT PROJECT', 'grandcitypadjajaran@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM gcp_content);

-- 2. Buat Tabel untuk Metadata Media (Foto/Video Galeri)
CREATE TABLE IF NOT EXISTS gcp_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  storage_path text NOT NULL,
  public_url text NOT NULL,
  media_type text DEFAULT 'image', -- 'image' atau 'video'
  caption text,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- 3. Aktifkan Keamanan Baris (Row Level Security / RLS)
ALTER TABLE gcp_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE gcp_media ENABLE ROW LEVEL SECURITY;

-- 4. Buat Policy (Aturan Akses)
-- Izinkan semua orang (publik) untuk MEMBACA konten dan media
CREATE POLICY "Public read content" ON gcp_content FOR SELECT USING (true);
CREATE POLICY "Public read media" ON gcp_media FOR SELECT USING (true);

-- Izinkan kunci anon (website) untuk MENAMBAH/MENGUBAH/MENGHAPUS 
-- (Catatan: Ini agar admin bisa edit langsung dari browser tanpa login backend. 
-- Untuk keamanan tingkat tinggi di masa depan, bisa dibatasi dengan Supabase Auth).
CREATE POLICY "Anon manage content" ON gcp_content FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Anon manage media" ON gcp_media FOR ALL USING (true) WITH CHECK (true);
