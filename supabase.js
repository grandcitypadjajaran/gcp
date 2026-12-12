// supabase.js - Konfigurasi Supabase untuk Grand City Padjajaran

const SUPABASE_URL = 'https://rlsekkqkthxtfzhvipdd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'PASTE_PUBLISHABLE_KEY_ANDA_DISINI';

// Inisialisasi Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// ============================================
// FUNGSI-FUNGSI DATABASE
// ============================================

// 1. Ambil semua properti yang tersedia
async function getPropertiTersedia() {
  const { data, error } = await supabase
    .from('properti')
    .select('*')
    .eq('status', 'tersedia')
    .order('created_at', { ascending: false });
  
  if (error) {
    console.error('Error ambil properti:', error);
    return [];
  }
  return data;
}

// 2. Ambil semua peluang investasi
async function getPeluangInvestasi() {
  const { data, error } = await supabase
    .from('peluang_investasi')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) {
    console.error('Error ambil peluang:', error);
    return [];
  }
  return data;
}

// 3. Ambil berita terbaru
async function getBerita() {
  const { data, error } = await supabase
    .from('berita')
    .select('*')
    .order('tanggal', { ascending: false })
    .limit(5);
  
  if (error) {
    console.error('Error ambil berita:', error);
    return [];
  }
  return data;
}

// 4. Kirim form kontak investor
async function kirimFormKontak(nama, email, noHp, pesan, minat) {
  const { data, error } = await supabase
    .from('kontak_investor')
    .insert([{
      nama: nama,
      email: email,
      no_hp: noHp,
      pesan: pesan,
      minat_properti: minat
    }]);
  
  if (error) {
    console.error('Error kirim kontak:', error);
    return false;
  }
  return true;
}

// Export fungsi agar bisa dipakai di file lain
window.getPropertiTersedia = getPropertiTersedia;
window.getPeluangInvestasi = getPeluangInvestasi;
window.getBerita = getBerita;
window.kirimFormKontak = kirimFormKontak;

console.log('✅ Supabase terhubung ke Grand City Padjajaran');
