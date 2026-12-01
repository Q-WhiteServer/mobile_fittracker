/**
 * networkChecker.js
 *
 * Deteksi status koneksi ke server backend (bukan sekadar koneksi internet).
 * Cara kerja: kirim GET / ke BASE_URL dengan timeout 3 detik.
 *   - Respons apapun (200/404/500) → server aktif → Online
 *   - Timeout / network error       → server mati  → Offline
 *
 * Tidak menggunakan NetInfo karena itu hanya cek koneksi Wi-Fi/data,
 * bukan cek apakah server localhost sedang berjalan.
 */

const TIMEOUT_MS = 3000; // 3 detik

/**
 * Cek apakah server backend dapat dijangkau.
 * @returns {Promise<boolean>} true = online, false = offline
 */
export async function checkServerReachable() {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!baseUrl) return false;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    await fetch(`${baseUrl}/`, {
      method: 'GET',
      signal: controller.signal,
    });
    return true;
  } catch {
    // AbortError (timeout) atau network error
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}
