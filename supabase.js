/* GCP Nagreg - Supabase Storage backup for website data and media.
   Browser local storage remains the working copy; Supabase is used only on demand. */
(function () {
  'use strict';
  function cleanUrl(url) { return String(url || '').trim().replace(/\/+$/, ''); }
  function headers(key, extra) {
    return Object.assign({ apikey: key, Authorization: 'Bearer ' + key }, extra || {});
  }
  async function check(response, label) {
    if (response.ok) return response;
    let detail = '';
    try { detail = await response.text(); } catch (_) {}
    throw new Error(label + ' (' + response.status + '): ' + detail.slice(0, 400));
  }
  function objectUrl(options, path) {
    const encodedPath = String(path).split('/').map(encodeURIComponent).join('/');
    return cleanUrl(options.url) + '/storage/v1/object/' + encodeURIComponent(options.bucket) + '/' + encodedPath;
  }
  async function upload(options) {
    const response = await fetch(objectUrl(options, options.filename), {
      method: 'POST',
      headers: headers(options.key, { 'Content-Type': 'application/json', 'x-upsert': 'false' }),
      body: JSON.stringify(options.backup)
    });
    await check(response, 'Upload manifest backup ke Supabase gagal');
    return true;
  }
  async function uploadMedia(options) {
    const response = await fetch(objectUrl(options, options.path), {
      method: 'POST',
      headers: headers(options.key, { 'Content-Type': options.type || 'application/octet-stream', 'x-upsert': 'false' }),
      body: options.blob
    });
    await check(response, 'Upload foto/video ke Supabase gagal');
    return true;
  }
  async function downloadMedia(options) {
    const response = await fetch(objectUrl(options, options.path), { method: 'GET', headers: headers(options.key) });
    await check(response, 'Gagal mengunduh media dari Supabase');
    return await response.blob();
  }
  async function downloadLatest(options) {
    const base = cleanUrl(options.url);
    const bucket = encodeURIComponent(options.bucket);
    const listResponse = await fetch(base + '/storage/v1/object/list/' + bucket, {
      method: 'POST',
      headers: headers(options.key, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefix: '', limit: 1000, offset: 0, sortBy: { column: 'created_at', order: 'desc' } })
    });
    await check(listResponse, 'Tidak dapat membaca daftar backup Supabase');
    const files = await listResponse.json();
    const latest = (Array.isArray(files) ? files : [])
      .filter(item => item && item.name && /^gcp-backup-.*\.json$/i.test(item.name))
      .sort((a, b) => String(b.created_at || b.updated_at || '').localeCompare(String(a.created_at || a.updated_at || '')))[0];
    if (!latest) throw new Error('Belum ada file backup GCP di bucket Supabase.');
    const response = await fetch(objectUrl(options, latest.name), { method: 'GET', headers: headers(options.key) });
    await check(response, 'Gagal mengunduh manifest backup terbaru dari Supabase');
    const data = await response.json();
    if (!data || !['GCP_LOCAL_BACKUP', 'GCP_SUPABASE_BACKUP'].includes(data.format) || !Array.isArray(data.media)) {
      throw new Error('File terbaru di Supabase bukan backup website GCP yang valid.');
    }
    if (data.format === 'GCP_SUPABASE_BACKUP' && data.media.some(item => !item.path || !/^media\//.test(item.path))) {
      throw new Error('Daftar media dalam backup tidak valid.');
    }
    return data;
  }
  window.GCPBackupSupabase = Object.freeze({ upload, uploadMedia, downloadMedia, downloadLatest });
})();
