/**
 * AuthContext.js — Hybrid (Server utama, offline fallback)
 *
 * Register & Login: coba server dulu.
 * Kalau server mati → fallback ke AsyncStorage lokal.
 * Komunitas tetap butuh server.
 */

import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api';
import {
  getToken, getUser, setToken, setUser, clearAuth, clearUserCache,
} from '../storage';
import { isOnboardingDone, markOnboardingDone } from '../storage';

const AuthContext = createContext(null);

// ── Storage key untuk user lokal (offline fallback) ───────────────────────────
const LOCAL_USERS_KEY = '@fittracker_local_users';

function simpleHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i);
    h = h & h;
  }
  return String(Math.abs(h));
}

async function getLocalUsers() {
  try { return JSON.parse(await AsyncStorage.getItem(LOCAL_USERS_KEY) || '[]'); }
  catch { return []; }
}
async function saveLocalUsers(users) {
  await AsyncStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
}
function localToken(id) { return `local_${id}_${Date.now()}`; }

// ── Bersihkan akun lokal yang emailnya sudah ada di server ────────────────────
async function removeLocalUser(email) {
  const users = await getLocalUsers();
  await saveLocalUsers(users.filter(u => u.email !== email.toLowerCase().trim()));
}

// ── Ping server: kembalikan true jika backend merespons ──────────────────────
async function pingServer() {
  try {
    const BASE_URL = process.env.EXPO_PUBLIC_API_URL;
    if (!BASE_URL) return false;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${BASE_URL}/`, { signal: controller.signal });
    clearTimeout(timeoutId);
    return res.ok || res.status < 500;
  } catch {
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
export function AuthProvider({ children }) {
  const [token,          setTok]             = useState(null);
  const [user,           setUsr]             = useState(null);
  const [loading,        setLoading]         = useState(true);
  const [needsOnboarding,setNeedsOnboarding] = useState(false);
  const [isOnline,       setIsOnline]        = useState(false);
  const pingIntervalRef = useRef(null);

  // ── Cek koneksi server secara periodik ───────────────────────────────────
  const checkOnline = useCallback(async () => {
    const online = await pingServer();
    setIsOnline(online);
    return online;
  }, []);

  useEffect(() => {
    (async () => {
      const [t, u] = await Promise.all([getToken(), getUser()]);
      setTok(t);
      setUsr(u);
      if (t && u) setNeedsOnboarding(!(await isOnboardingDone()));
      setLoading(false);
    })();

    // Cek koneksi saat mount, lalu polling tiap 10 detik
    checkOnline();
    pingIntervalRef.current = setInterval(checkOnline, 10000);
    return () => {
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
    };
  }, [checkOnline]);

  // ── Register ──────────────────────────────────────────────────────────────
  const register = useCallback(async (nama_lengkap, email, password) => {
    const normalEmail = email.toLowerCase().trim();

    // Validasi dasar
    if (!nama_lengkap?.trim() || nama_lengkap.trim().length < 2)
      throw new Error('Nama lengkap minimal 2 karakter.');
    if (!normalEmail.includes('@'))
      throw new Error('Format email tidak valid.');
    if (password.length < 6)
      throw new Error('Kata sandi minimal 6 karakter.');

    // ── Coba server dulu ──────────────────────────────────────────────────
    try {
      const res = await api.register({ nama_lengkap: nama_lengkap.trim(), email: normalEmail, password });
      await setToken(res.token);
      await setUser(res.user);
      setTok(res.token);
      setUsr(res.user);
      // Hapus akun lokal dengan email sama jika ada
      await removeLocalUser(normalEmail);
      setNeedsOnboarding(true);
      return res.user;
    } catch (serverErr) {
      // Kalau bukan network error, lempar langsung (mis. email sudah terdaftar)
      if (!serverErr.isNetwork && !serverErr.isTimeout) throw serverErr;
    }

    // ── Fallback: simpan lokal jika server mati ───────────────────────────
    const users = await getLocalUsers();
    if (users.find(u => u.email === normalEmail))
      throw new Error('Email sudah terdaftar. Silakan login.');

    const newUser = {
      id_user:      Date.now(),
      nama_lengkap: nama_lengkap.trim(),
      email:        normalEmail,
      passwordHash: simpleHash(password),
      created_at:   new Date().toISOString(),
      _isLocal:     true,
    };
    users.push(newUser);
    await saveLocalUsers(users);

    const { passwordHash, ...safeUser } = newUser;
    const tok = localToken(newUser.id_user);
    await setToken(tok);
    await setUser(safeUser);
    setTok(tok);
    setUsr(safeUser);
    setNeedsOnboarding(true);
    return safeUser;
  }, []);

  // ── Login ─────────────────────────────────────────────────────────────────
  const login = useCallback(async (email, password) => {
    const normalEmail = email.toLowerCase().trim();

    // ── Coba server dulu ──────────────────────────────────────────────────
    try {
      const res = await api.login({ email: normalEmail, password });
      await setToken(res.token);
      await setUser(res.user);
      setTok(res.token);
      setUsr(res.user);
      // Hapus akun lokal dengan email sama (sudah ada di server)
      await removeLocalUser(normalEmail);
      setNeedsOnboarding(!(await isOnboardingDone()));
      return res.user;
    } catch (serverErr) {
      if (!serverErr.isNetwork && !serverErr.isTimeout) throw serverErr;
    }

    // ── Fallback: cek akun lokal jika server mati ─────────────────────────
    const users = await getLocalUsers();
    const found = users.find(u => u.email === normalEmail);
    if (!found) throw new Error('Email tidak ditemukan. Daftar terlebih dahulu atau aktifkan koneksi ke server.');
    if (found.passwordHash !== simpleHash(password)) throw new Error('Kata sandi salah.');

    const { passwordHash, ...safeUser } = found;
    const tok = localToken(found.id_user);
    await setToken(tok);
    await setUser(safeUser);
    setTok(tok);
    setUsr(safeUser);
    setNeedsOnboarding(!(await isOnboardingDone()));
    return safeUser;
  }, []);

  // ── Onboarding ────────────────────────────────────────────────────────────
  const completeOnboarding = useCallback(async () => {
    await markOnboardingDone();
    setNeedsOnboarding(false);
  }, []);

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    const userId = user?.id_user;
    await clearAuth();
    if (userId) await clearUserCache(userId).catch(() => {});
    setTok(null);
    setUsr(null);
    setNeedsOnboarding(false);
  }, [user]);

  return (
    <AuthContext.Provider value={{
      token, user, loading, needsOnboarding,
      isOnline, checkOnline,
      login, register, logout, completeOnboarding,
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
