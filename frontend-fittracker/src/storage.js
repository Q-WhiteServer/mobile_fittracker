import AsyncStorage from '@react-native-async-storage/async-storage';

// ── Kunci global (tidak per-user) ─────────────────────────────────────────────
const TOKEN_KEY = '@fittracker_token';
const USER_KEY  = '@fittracker_user';

// ── Kunci statis (tidak berubah, tidak per-user) ──────────────────────────────
export const KEYS = {
  // Data per-user — semua key ini harus selalu diakses via userKey(userId, key)
  EXERCISES:     'exercises',
  PROFILE:       'profile',
  PLANS:         'plans',
  LOGS:          'logs',
  WEIGHTS:       'weights',
  GROUPS:        'groups',
  SETTINGS:      'settings',
  OFFLINE_QUEUE: 'offline_queue',
  WEIGHT_QUEUE:  'weight_queue',
  PROFILE_QUEUE: 'profile_queue',
  PLAN_QUEUE:    'plan_queue',
  LAST_SYNC:     'last_sync',
  WEEKLY_PROGRESS: 'weekly_progress',
  CUSTOM_PROGRAMS: 'custom_programs', // program buatan user untuk rekomendasi
  // Global (tidak per-user)
  ONBOARDING:    '@fittracker_onboarding_done',
};

/**
 * Buat key AsyncStorage yang di-scope per user.
 * Format: @fittracker_{userId}_{key}
 * Ini mencegah data satu akun bocor ke akun lain di perangkat yang sama.
 */
export function userKey(userId, key) {
  if (!userId) return `@fittracker_${key}`; // fallback jika userId belum ada
  return `@fittracker_${userId}_${key}`;
}

// ── Token & user (sesi login) — global, tidak per-user ───────────────────────
export async function getToken() {
  return AsyncStorage.getItem(TOKEN_KEY);
}
export async function setToken(token) {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}
export async function getUser() {
  const s = await AsyncStorage.getItem(USER_KEY);
  return s ? JSON.parse(s) : null;
}
export async function setUser(user) {
  if (user) await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  else await AsyncStorage.removeItem(USER_KEY);
}
export async function clearAuth() {
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}

/**
 * Bersihkan SEMUA data cache milik user tertentu dari AsyncStorage.
 * Dipanggil saat logout agar data tidak tampil di akun lain.
 */
export async function clearUserCache(userId) {
  if (!userId) return;
  const dataKeys = [
    KEYS.EXERCISES, KEYS.PROFILE, KEYS.PLANS, KEYS.LOGS, KEYS.WEIGHTS,
    KEYS.GROUPS, KEYS.SETTINGS, KEYS.OFFLINE_QUEUE, KEYS.WEIGHT_QUEUE,
    KEYS.PROFILE_QUEUE, KEYS.PLAN_QUEUE, KEYS.LAST_SYNC,
  ];
  const toRemove = dataKeys.map((k) => userKey(userId, k));
  await AsyncStorage.multiRemove(toRemove);
}

// ── Helper generik JSON ───────────────────────────────────────────────────────
export async function getJSON(key) {
  const s = await AsyncStorage.getItem(key);
  return s ? JSON.parse(s) : null;
}
export async function setJSON(key, value) {
  if (value != null) await AsyncStorage.setItem(key, JSON.stringify(value));
  else await AsyncStorage.removeItem(key);
}

// ── Pengaturan notifikasi (per-user) ─────────────────────────────────────────
export async function getSettings(userId) {
  const k = userKey(userId, KEYS.SETTINGS);
  return (await getJSON(k)) || { reminderEnabled: false, reminderTime: '17:00' };
}
export async function saveSettings(userId, settings) {
  const k = userKey(userId, KEYS.SETTINGS);
  await setJSON(k, settings);
}

// ── Toggle komunitas (per-user) ───────────────────────────────────────────────
export async function getCommunityEnabled(userId) {
  const s = await getSettings(userId);
  return s.communityEnabled !== false;
}
export async function setCommunityEnabled(userId, value) {
  const s = await getSettings(userId);
  await saveSettings(userId, { ...s, communityEnabled: !!value });
}

// ── Offline Queue: log latihan (per-user) ─────────────────────────────────────
export async function getOfflineQueue(userId) {
  return (await getJSON(userKey(userId, KEYS.OFFLINE_QUEUE))) || [];
}
export async function addToOfflineQueue(userId, logData) {
  const queue = await getOfflineQueue(userId);
  queue.push({ ...logData, _queuedAt: new Date().toISOString() });
  await setJSON(userKey(userId, KEYS.OFFLINE_QUEUE), queue);
}
export async function clearOfflineQueue(userId) {
  await setJSON(userKey(userId, KEYS.OFFLINE_QUEUE), []);
}

// ── Weight Queue (per-user) ───────────────────────────────────────────────────
export async function getWeightQueue(userId) {
  return (await getJSON(userKey(userId, KEYS.WEIGHT_QUEUE))) || [];
}
export async function addToWeightQueue(userId, data) {
  const queue = await getWeightQueue(userId);
  const idx = queue.findIndex((q) => q.tanggal === data.tanggal);
  if (idx !== -1) {
    queue[idx] = { ...data, _queuedAt: new Date().toISOString() };
  } else {
    queue.push({ ...data, _queuedAt: new Date().toISOString() });
  }
  await setJSON(userKey(userId, KEYS.WEIGHT_QUEUE), queue);
}

// ── Profile Queue (per-user) ──────────────────────────────────────────────────
export async function getProfileQueue(userId) {
  return (await getJSON(userKey(userId, KEYS.PROFILE_QUEUE))) || null;
}
export async function setProfileQueue(userId, data) {
  await setJSON(userKey(userId, KEYS.PROFILE_QUEUE), { ...data, _queuedAt: new Date().toISOString() });
}
export async function clearProfileQueue(userId) {
  await setJSON(userKey(userId, KEYS.PROFILE_QUEUE), null);
}

// ── Plan Queue (per-user) ─────────────────────────────────────────────────────
export async function getPlanQueue(userId) {
  return (await getJSON(userKey(userId, KEYS.PLAN_QUEUE))) || [];
}
export async function addToPlanQueue(userId, data) {
  const queue = await getPlanQueue(userId);
  const idx = queue.findIndex((q) => q._localId === data._localId);
  if (idx !== -1) {
    queue[idx] = { ...data, _queuedAt: new Date().toISOString() };
  } else {
    queue.push({ ...data, _queuedAt: new Date().toISOString() });
  }
  await setJSON(userKey(userId, KEYS.PLAN_QUEUE), queue);
}

// ── Waktu sinkronisasi terakhir (per-user) ────────────────────────────────────
export async function getLastSync(userId) {
  return await AsyncStorage.getItem(userKey(userId, KEYS.LAST_SYNC));
}
export async function setLastSync(userId) {
  const iso = new Date().toISOString();
  await AsyncStorage.setItem(userKey(userId, KEYS.LAST_SYNC), iso);
  return iso;
}

// ── Cached credentials untuk offline login ───────────────────────────────────
// Menyimpan hash password agar user bisa login saat server mati.
// Hanya email + hash bcrypt yang disimpan, bukan password plaintext.
const CACHED_CREDS_KEY = '@fittracker_cached_creds';

export async function saveCachedCredentials(email, passwordHash, user, token) {
  await AsyncStorage.setItem(CACHED_CREDS_KEY, JSON.stringify({
    email:        email.toLowerCase().trim(),
    passwordHash,
    user,
    token,
    savedAt: new Date().toISOString(),
  }));
}

export async function getCachedCredentials() {
  try {
    const s = await AsyncStorage.getItem(CACHED_CREDS_KEY);
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

export async function clearCachedCredentials() {
  await AsyncStorage.removeItem(CACHED_CREDS_KEY);
}

// ── Onboarding flag ───────────────────────────────────────────────────────────
export async function isOnboardingDone() {
  return (await AsyncStorage.getItem(KEYS.ONBOARDING)) === 'true';
}
export async function markOnboardingDone() {
  await AsyncStorage.setItem(KEYS.ONBOARDING, 'true');
}
