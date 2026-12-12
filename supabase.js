// supabase.js - Konfigurasi Supabase untuk Grand City Padjajaran
const SUPABASE_URL = 'https://rlsekkqkthxtfzhvipdd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'PASTE_PUBLISHABLE_KEY_ANDA_DISINI'; // ⚠️ GANTI DENGAN KEY ANDA

// Inisialisasi Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// ============================================
// KONFIGURASI ADMIN
// ============================================
const ADMIN_EMAIL = 'admin@gcpnagreg.com'; // Ganti dengan email admin Anda

// ============================================
// FUNGSI-FUNGSI DATABASE (EXISTING)
// ============================================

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

// ============================================
// FUNGSI ADMIN AUTHENTICATION
// ============================================

async function adminLogin(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (error) {
      return { success: false, message: error.message };
    }

    if (data.user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await supabase.auth.signOut();
      return { success: false, message: 'Akun ini bukan admin.' };
    }

    console.log('✅ Admin login berhasil:', data.user.email);
    return { success: true, user: data.user };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

async function adminLogout() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('Error logout:', error);
    return false;
  }
  return true;
}

async function isAdminLoggedIn() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  return user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

// ============================================
// FUNGSI GALLERY (UPLOAD & KELOLA FOTO)
// ============================================

async function uploadImageToGallery(file, caption) {
  try {
    const isLogged = await isAdminLoggedIn();
    if (!isLogged) {
      return { success: false, message: 'Anda harus login sebagai admin.' };
    }

    const timestamp = Date.now();
    const fileName = `${timestamp}_${file.name.replace(/\s+/g, '_')}`;
    const filePath = `gallery/${fileName}`;

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('gallery')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      return { success: false, message: uploadError.message };
    }

    const { data: urlData } = supabase.storage
      .from('gallery')
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    const { data: dbData, error: dbError } = await supabase
      .from('gallery_images')
      .insert([{
        caption: caption,
        file_path: filePath,
        file_url: publicUrl,
        uploaded_by: ADMIN_EMAIL
      }])
      .select()
      .single();

    if (dbError) {
      return { success: false, message: 'Upload berhasil tapi gagal simpan metadata: ' + dbError.message };
    }

    console.log('✅ Foto berhasil diunggah:', dbData);
    return { success: true, data: dbData };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

async function getGalleryImages() {
  try {
    const { data, error } = await supabase
      .from('gallery_images')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error ambil gallery:', error);
      return [];
    }

    return data.map(item => ({
      id: item.id,
      caption: item.caption,
      url: item.file_url,
      path: item.file_path,
      uploaded_at: item.created_at
    }));
  } catch (err) {
    console.error('Error getGalleryImages:', err);
    return [];
  }
}

async function deleteGalleryImageFromStorage(filePath, imageId) {
  try {
    const isLogged = await isAdminLoggedIn();
    if (!isLogged) {
      return { success: false, message: 'Anda harus login sebagai admin.' };
    }

    const { error: storageError } = await supabase.storage
      .from('gallery')
      .remove([filePath]);

    if (storageError) {
      console.warn('Warning hapus storage:', storageError.message);
    }

    const { error: dbError } = await supabase
      .from('gallery_images')
      .delete()
      .eq('id', imageId);

    if (dbError) {
      return { success: false, message: dbError.message };
    }

    console.log('✅ Foto berhasil dihapus');
    return { success: true };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

// ============================================
// EXPORT KE WINDOW
// ============================================
window.getPropertiTersedia = getPropertiTersedia;
window.getPeluangInvestasi = getPeluangInvestasi;
window.getBerita = getBerita;
window.kirimFormKontak = kirimFormKontak;
window.adminLogin = adminLogin;
window.adminLogout = adminLogout;
window.isAdminLoggedIn = isAdminLoggedIn;
window.uploadImageToGallery = uploadImageToGallery;
window.getGalleryImages = getGalleryImages;
window.deleteGalleryImageFromStorage = deleteGalleryImageFromStorage;

console.log('✅ Supabase terhubung ke Grand City Padjajaran');
