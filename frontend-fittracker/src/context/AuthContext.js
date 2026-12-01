/**
 * AuthContext.js
 *
 * - Semua data cache di-scope per userId (mencegah bocor antar akun).
 * - Saat login: refresh profil terbaru dari backend, overwrite cache lokal.
 * - Saat logout: bersihkan cache milik user ini, reset state.
 * - isOnline: deteksi koneksi ke server backend (bukan cek Wi-Fi).
 * - lastSync: timestamp sinkronisasi terakhir per user.
 */

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { api } from '../api';
import {
  getToken, getUser, setToken, setUser, clearAuth,
  getLastSync, setLastSync, clearUserCache,
  getOfflineQueue, getWeightQueue, getProfileQueue, getPlanQueue,
} from '../storage';
import { syncOfflineQueue, refreshProfileFromBackend } from '../localStore';
import { checkServerReachable } from '../networkChecker';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token,       setTok]           = useState(null);
  const [user,        setUsr]           = useState(null);
  const [loading,     setLoading]       = useState(true);
  const [isOnline,    setIsOnline]      = useState(false);
  const [lastSync,    setLastSyncState] = useState(null);
  const [isSyncing,   setIsSyncing]     = useState(false);
  const [pendingCount,setPendingCount]  = useState(0);

  const checkingRef = useRef(false);

  // ── Hitung jumlah item di semua antrian offline milik user ───────────────
  async function countPending(userId) {
    if (!userId) return 0;
    try {
      const [q1, q2, q3, q4] = await Promise.all([
        getOfflineQueue(userId),
        getWeightQueue(userId),
        getProfileQueue(userId),
        getPlanQueue(userId),
      ]);
      return q1.length + q2.length + (q3 ? 1 : 0) + q4.length;
    } catch { return 0; }
  }

  // ── Helper: jalankan sync untuk userId tertentu ──────────────────────────
  async function runSync(userId) {
    if (!userId) return 0;
    setIsSyncing(true);
    try {
      const synced = await syncOfflineQueue(userId);
      if (synced > 0) {
        const ts = await setLastSync(userId);
        setLastSyncState(ts);
        console.log(`[AuthContext] Sync selesai: ${synced} item (user ${userId}).`);
      }
      // Perbarui pending count setelah sync
      const remaining = await countPending(userId);
      setPendingCount(remaining);
      return synced;
    } catch { return 0; }
    finally { setIsSyncing(false); }
  }

  // ── Refresh pending count (dipanggil setelah simpan data) ────────────────
  const refreshPendingCount = useCallback(async () => {
    if (!user?.id_user) return;
    const count = await countPending(user.id_user);
    setPendingCount(count);
  }, [user]);

  // ── Startup: muat sesi tersimpan ─────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [t, u] = await Promise.all([getToken(), getUser()]);
      setTok(t);
      setUsr(u);

      // Muat lastSync milik user ini
      if (u?.id_user) {
        const ls = await getLastSync(u.id_user);
        setLastSyncState(ls);
        const count = await countPending(u.id_user);
        setPendingCount(count);
      }
      setLoading(false);

      // Cek koneksi + sync saat startup
      const online = await checkServerReachable();
      setIsOnline(online);
      if (online && t && u?.id_user) {
        await runSync(u.id_user);
      }
    })();
  }, []);

  // ── Pantau AppState (foreground) ─────────────────────────────────────────
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const online = await checkServerReachable();
      const wasOffline = !isOnline;
      setIsOnline(online);
      if (online && wasOffline && token && user?.id_user) {
        await runSync(user.id_user);
      }
    });
    return () => sub.remove();
  }, [token, user, isOnline]);

  // ── Login ─────────────────────────────────────────────────────────────────
  const login = useCallback(async (email, password) => {
    const res = await api.login({ email, password });
    await setToken(res.token);
    await setUser(res.user);
    setTok(res.token);
    setUsr(res.user);
    setIsOnline(true);

    const userId = res.user?.id_user;

    // Ambil & overwrite cache profil dengan data terbaru dari backend
    if (userId) {
      refreshProfileFromBackend(userId).catch(() => {});
      // Muat lastSync + pending count milik user ini
      const ls = await getLastSync(userId);
      setLastSyncState(ls);
      const count = await countPending(userId);
      setPendingCount(count);
      // Sync antrian yang tersisa
      runSync(userId).then(async () => {
        const updated = await getLastSync(userId);
        setLastSyncState(updated);
        const remaining = await countPending(userId);
        setPendingCount(remaining);
      });
    }

    return res.user;
  }, []);

  // ── Register ──────────────────────────────────────────────────────────────
  const register = useCallback(async (nama_lengkap, email, password) => {
    const res = await api.register({ nama_lengkap, email, password });
    await setToken(res.token);
    await setUser(res.user);
    setTok(res.token);
    setUsr(res.user);
    setIsOnline(true);
    return res.user;
  }, []);

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    const userId = user?.id_user;
    await clearAuth();
    if (userId) await clearUserCache(userId);
    setTok(null);
    setUsr(null);
    setLastSyncState(null);
    setPendingCount(0);
  }, [user]);

  // ── Trigger sync manual ───────────────────────────────────────────────────
  const triggerSync = useCallback(async () => {
    if (!token || !user?.id_user) return false;
    const online = await checkServerReachable();
    setIsOnline(online);
    if (!online) return false;
    try {
      const synced = await runSync(user.id_user);
      const updated = await getLastSync(user.id_user);
      setLastSyncState(updated);
      const remaining = await countPending(user.id_user);
      setPendingCount(remaining);
      return synced;
    } catch { return false; }
  }, [token, user]);

  return (
    <AuthContext.Provider value={{
      token, user, loading,
      login, register, logout,
      isOnline,
      isSyncing,
      pendingCount,
      triggerSync,
      refreshPendingCount,
      lastSync,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
