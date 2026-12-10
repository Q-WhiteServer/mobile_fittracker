/**
 * localStore.js — Lapisan penyimpanan Offline-First dengan isolasi per-user.
 *
 * Semua data cache (profile, plans, logs, weights, exercises) di-scope
 * berdasarkan id_user sehingga tidak ada kebocoran data antar akun.
 *
 * Strategi:
 *  GET  → Cache-first: baca AsyncStorage dulu, lalu refresh dari API jika online.
 *  POST/PUT → Simpan lokal dulu, coba kirim ke API.
 *             Jika gagal (offline) → masukkan ke antrian queue per-user.
 *  Sync → Saat online, kirim semua item di queue ke backend secara berurutan.
 */

import { KEYS, userKey, getJSON, setJSON } from './storage';
import {
  getOfflineQueue, addToOfflineQueue,
  getWeightQueue, addToWeightQueue,
  getProfileQueue, setProfileQueue, clearProfileQueue,
  getPlanQueue, addToPlanQueue,
  setLastSync,
} from './storage';
import { api } from './api';

// ── Timeout wrapper ───────────────────────────────────────────────────────────
function withTimeout(promise, ms = 5000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

// ── Generator ID lokal ────────────────────────────────────────────────────────
function localId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ===========================================================================
// KATALOG LATIHAN — cache per-user
// ===========================================================================
export async function cacheExercises(userId, list) {
  await setJSON(userKey(userId, KEYS.EXERCISES), list);
}
export async function getCachedExercises(userId) {
  return (await getJSON(userKey(userId, KEYS.EXERCISES))) || [];
}
export async function fetchExercises(userId, params = {}) {
  const cached = await getCachedExercises(userId);
  withTimeout(api.getExercises(params)).then(async (res) => {
    if (res?.exercises?.length > 0) await cacheExercises(userId, res.exercises);
  }).catch(() => {});
  return cached;
}

// ===========================================================================
// PROFIL & DATA DIRI — cache per-user + sync ke DB
// ===========================================================================
export async function getProfile(userId) {
  return await getJSON(userKey(userId, KEYS.PROFILE));
}

export async function saveProfile(userId, profile) {
  // Simpan lokal dulu — selalu berhasil
  await setJSON(userKey(userId, KEYS.PROFILE), profile);

  // Jika ada berat, simpan juga ke cache weight_logs lokal hari ini
  if (profile.berat) {
    const tanggal = new Date().toISOString().slice(0, 10);
    const beratNum = Number(profile.berat);
    if (!isNaN(beratNum) && beratNum > 0) {
      const weights = (await getJSON(userKey(userId, KEYS.WEIGHTS))) || [];
      const idx = weights.findIndex((w) => w.tanggal === tanggal);
      const entry = { berat: beratNum, tanggal, catatan: null, _synced: false };
      if (idx !== -1) weights[idx] = entry;
      else weights.push(entry);
      weights.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      await setJSON(userKey(userId, KEYS.WEIGHTS), weights);
    }
  }

  // Coba kirim ke backend (PUT /profile → ON DUPLICATE KEY UPDATE di DB)
  try {
    await withTimeout(api.saveProfile(profile));
    // Jika ada berat baru, sinkronkan ke weight_logs di DB
    if (profile.berat) {
      const tanggal = new Date().toISOString().slice(0, 10);
      const beratNum = Number(profile.berat);
      try {
        await withTimeout(api.logWeight({ berat: beratNum, tanggal }));
        // Tandai sebagai synced di cache lokal
        const weights = (await getJSON(userKey(userId, KEYS.WEIGHTS))) || [];
        const idx = weights.findIndex((w) => w.tanggal === tanggal);
        if (idx !== -1) { weights[idx]._synced = true; await setJSON(userKey(userId, KEYS.WEIGHTS), weights); }
      } catch (we) {
        // Gagal sync weight — masukkan ke antrian terpisah
        await addToWeightQueue(userId, { berat: beratNum, tanggal, catatan: null });
        console.warn('[localStore] Sync weight_logs via profil gagal, masuk antrian:', we.message);
      }
    }
  } catch (err) {
    const statusInfo = err.isNetwork ? '(Network/timeout)' : `(HTTP error)`;
    console.warn(
      `[localStore] saveProfile gagal ${statusInfo}: ${err.message}`,
      '\nPayload yang dikirim:', JSON.stringify(profile)
    );
    // Masukkan profil ke antrian offline
    await setProfileQueue(userId, profile);
    // Jika ada berat, masukkan juga ke weight antrian agar terkirim saat online
    if (profile.berat) {
      const tanggal = new Date().toISOString().slice(0, 10);
      await addToWeightQueue(userId, { berat: Number(profile.berat), tanggal, catatan: null });
    }
    // Re-throw agar caller (handleSave) bisa bereaksi
    throw err;
  }
}

/**
 * Ambil profil terbaru dari backend dan timpa cache lokal.
 * Dipanggil saat login untuk memastikan data yang tampil adalah milik user ini.
 */
export async function refreshProfileFromBackend(userId) {
  try {
    const res = await withTimeout(api.getProfile());
    if (res?.profile) {
      await setJSON(userKey(userId, KEYS.PROFILE), res.profile);
      return res.profile;
    }
  } catch {}
  return null;
}

// ===========================================================================
// PENJADWALAN — cache per-user
// ===========================================================================
export async function getPlans(userId) {
  return (await getJSON(userKey(userId, KEYS.PLANS))) || [];
}
export async function getPlan(userId, id) {
  const plans = await getPlans(userId);
  return plans.find((p) => String(p.id) === String(id)) || null;
}

export async function createPlan(userId, data) {
  const plans = await getPlans(userId);
  const plan = {
    id:         localId(),
    nama_plan:  data.nama_plan || 'Jadwal Latihan',
    tanggal:    data.tanggal,
    hari:       data.hari    || null,
    catatan:    data.catatan || null,
    exercises:  Array.isArray(data.exercises) ? data.exercises : [],
    created_at: new Date().toISOString(),
    _synced:    false,
  };
  plans.push(plan);
  await setJSON(userKey(userId, KEYS.PLANS), plans);

  const payload = {
    nama_plan: plan.nama_plan, tanggal: plan.tanggal,
    hari: plan.hari, catatan: plan.catatan,
    exercises: (plan.exercises || []).map((ex) => ({
      id_exercise: ex.id_exercise ? Number(ex.id_exercise) : null,
      target_set: ex.target_set, target_reps: ex.target_reps,
    })),
  };
  try {
    const res = await withTimeout(api.createPlan(payload));
    if (res?.id_plan) {
      plan.id_plan = res.id_plan;
      plan._synced = true;
      const idx = plans.findIndex((p) => p.id === plan.id);
      if (idx !== -1) plans[idx] = plan;
      await setJSON(userKey(userId, KEYS.PLANS), plans);
    }
  } catch {
    await addToPlanQueue(userId, { ...payload, _localId: plan.id, _action: 'create' });
  }
  return plan;
}

export async function updatePlan(userId, id, patch) {
  const plans = await getPlans(userId);
  const idx = plans.findIndex((p) => String(p.id) === String(id));
  if (idx === -1) return null;
  plans[idx] = { ...plans[idx], ...patch, id: plans[idx].id };
  await setJSON(userKey(userId, KEYS.PLANS), plans);

  if (plans[idx].id_plan) {
    const payload = {
      nama_plan: plans[idx].nama_plan, tanggal: plans[idx].tanggal,
      hari: plans[idx].hari, catatan: plans[idx].catatan,
      exercises: (plans[idx].exercises || []).map((ex) => ({
        id_exercise: ex.id_exercise ? Number(ex.id_exercise) : null,
        target_set: ex.target_set, target_reps: ex.target_reps,
      })),
    };
    try {
      await withTimeout(api.updatePlan(plans[idx].id_plan, payload));
    } catch {
      await addToPlanQueue(userId, {
        ...payload, _localId: plans[idx].id,
        _backendId: plans[idx].id_plan, _action: 'update',
      });
    }
  }
  return plans[idx];
}

export async function deletePlan(userId, id) {
  const plans = await getPlans(userId);
  const plan = plans.find((p) => String(p.id) === String(id));
  if (plan?.id_plan) {
    try { await withTimeout(api.deletePlan(plan.id_plan)); } catch {}
  }
  await setJSON(userKey(userId, KEYS.PLANS), plans.filter((p) => String(p.id) !== String(id)));
  return true;
}

export async function addExerciseToPlan(userId, planId, exercise, target_set, target_reps) {
  const plan = await getPlan(userId, planId);
  if (!plan) return null;
  plan.exercises = plan.exercises || [];
  plan.exercises.push({
    id_plan_exercise: localId(),
    id_exercise:      exercise.id_exercise,
    nama_gerakan:     exercise.nama_gerakan,
    kategori:         exercise.kategori,
    level_kesulitan:  exercise.level_kesulitan,
    durasi:           exercise.durasi,
    target_set:       target_set ?? 3,
    target_reps:      target_reps ?? 10,
  });
  await updatePlan(userId, planId, { exercises: plan.exercises });
  return plan;
}

export async function removeExerciseFromPlan(userId, planId, id_plan_exercise) {
  const plan = await getPlan(userId, planId);
  if (!plan) return null;
  plan.exercises = (plan.exercises || []).filter(
    (e) => String(e.id_plan_exercise) !== String(id_plan_exercise)
  );
  await updatePlan(userId, planId, { exercises: plan.exercises });
  return plan;
}

// ===========================================================================
// WORKOUT LOG — cache per-user
// ===========================================================================
export async function getLogs(userId) {
  return (await getJSON(userKey(userId, KEYS.LOGS))) || [];
}

export async function createLog(userId, data) {
  const logs = await getLogs(userId);
  const log = {
    id:          localId(),
    id_exercise: data.id_exercise  || null,
    nama_gerakan:data.nama_gerakan || null,
    kategori:    data.kategori     || null,
    jumlah_set:  data.jumlah_set   ?? 0,
    reps:        data.reps         ?? 0,
    beban:       data.beban        ?? 0,
    durasi:      data.durasi       ?? 0,
    catatan:     data.catatan      || null,
    tanggal:     data.tanggal      || new Date().toISOString().slice(0, 10),
    created_at:  new Date().toISOString(),
    _synced:     false,
  };
  logs.unshift(log);
  await setJSON(userKey(userId, KEYS.LOGS), logs);

  const payload = {
    id_plan:     data.id_plan     || null,
    id_exercise: log.id_exercise  ? Number(log.id_exercise) : null,
    jumlah_set:  log.jumlah_set,  reps:    log.reps,
    beban:       log.beban,       durasi:  log.durasi,
    catatan:     log.catatan,     tanggal: log.tanggal,
  };
  try {
    const res = await withTimeout(api.createLog(payload));
    if (res?.id_log) {
      log.id_log = res.id_log;
      log._synced = true;
      const updated = await getLogs(userId);
      const idx = updated.findIndex((l) => l.id === log.id);
      if (idx !== -1) {
        updated[idx].id_log  = res.id_log;
        updated[idx]._synced = true;
        await setJSON(userKey(userId, KEYS.LOGS), updated);
      }
    }
  } catch {
    await addToOfflineQueue(userId, { ...payload, _localId: log.id });
    console.warn('[localStore] Log disimpan lokal, masuk antrian offline.');
  }
  return log;
}

export async function deleteLog(userId, id) {
  const logs = await getLogs(userId);
  const log = logs.find((l) => String(l.id) === String(id));
  if (log?.id_log) {
    try { await withTimeout(api.deleteLog(log.id_log)); } catch {}
  }
  await setJSON(userKey(userId, KEYS.LOGS), logs.filter((l) => String(l.id) !== String(id)));
  return true;
}

// ===========================================================================
// WEIGHT LOG — cache per-user
// ===========================================================================
export async function getCachedWeights(userId) {
  return (await getJSON(userKey(userId, KEYS.WEIGHTS))) || [];
}

export async function saveWeight(userId, berat, tanggal, catatan = null) {
  const weights = await getCachedWeights(userId);
  const idx = weights.findIndex((w) => w.tanggal === tanggal);
  const entry = { berat: Number(berat), tanggal, catatan, _synced: false };
  if (idx !== -1) weights[idx] = entry;
  else weights.push(entry);
  weights.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  await setJSON(userKey(userId, KEYS.WEIGHTS), weights);

  try {
    await withTimeout(api.logWeight({ berat: Number(berat), tanggal, catatan }));
    const updated = await getCachedWeights(userId);
    const i = updated.findIndex((w) => w.tanggal === tanggal);
    if (i !== -1) { updated[i]._synced = true; await setJSON(userKey(userId, KEYS.WEIGHTS), updated); }
  } catch {
    await addToWeightQueue(userId, { berat: Number(berat), tanggal, catatan });
    console.warn('[localStore] Weight masuk antrian offline.');
  }
}

// ===========================================================================
// AUTO-WEIGHT — hitung & simpan progres berat otomatis dari aktivitas latihan
// ===========================================================================

/**
 * computeAutoWeight(userId)
 * Dipanggil setelah setiap sesi selesai (timer.js) dan saat laporan dibuka (reports.js).
 * Menghitung berat estimasi berdasarkan profil, tujuan, sesi harian, dan target mingguan.
 * Menyimpan hasilnya ke weight_logs hanya jika nilai baru berbeda dari hari ini.
 */
export async function computeAutoWeight(userId) {
  if (!userId) return null;
  try {
    const profile = await getProfile(userId);
    if (!profile?.berat) return null;

    const beratAwal = Number(profile.berat);
    if (isNaN(beratAwal) || beratAwal <= 0) return null;
    const tujuan = profile.tujuan || 'menjaga_kebugaran';

    const today = new Date().toISOString().slice(0, 10);
    const logs = await getLogs(userId);
    const sesiHariIni = logs.filter((l) => (l.tanggal || '').slice(0, 10) === today).length;

    const prog = await getWeeklyProgress(userId);
    const weeklyDone = (prog?.done || []).length;
    const allWeeklyDone = weeklyDone >= 4;

    // Delta per sesi dan bonus saat target mingguan tercapai
    let deltaPerSesi = 0;
    let deltaMingguanBonus = 0;
    if (tujuan === 'menurunkan_berat') {
      deltaPerSesi      = -0.05;
      deltaMingguanBonus = allWeeklyDone ? -0.3 : 0;
    } else if (tujuan === 'menambah_massa' || tujuan === 'meningkatkan_kekuatan') {
      deltaPerSesi      = +0.05;
      deltaMingguanBonus = allWeeklyDone ? +0.3 : 0;
    }
    // menjaga_kebugaran → delta = 0, berat tetap stabil

    const cached = await getCachedWeights(userId);
    const lastEntry = cached.length > 0 ? cached[cached.length - 1] : null;
    const beratBaseline = lastEntry ? Number(lastEntry.berat) : beratAwal;

    // Bonus mingguan hanya dihitung sekali (tandai dengan _weeklyBonus)
    const bonusAlreadyApplied = cached.some((w) => w._weeklyBonus === true);
    const bonusToday = allWeeklyDone && !bonusAlreadyApplied ? deltaMingguanBonus : 0;
    const deltaHariIni = (sesiHariIni * deltaPerSesi) + bonusToday;

    if (Math.abs(deltaHariIni) < 0.01 && !bonusToday) return null;

    const beratBaru = Math.max(20, Math.min(500,
      Math.round((beratBaseline + deltaHariIni) * 10) / 10
    ));

    // Hindari save ulang jika nilai hari ini sudah sama
    const entryHariIni = cached.find((w) => (w.tanggal || '').slice(0, 10) === today);
    if (entryHariIni && Math.abs(Number(entryHariIni.berat) - beratBaru) < 0.01) {
      return { berat: beratBaru, tanggal: today };
    }

    const catatan = allWeeklyDone && bonusToday
      ? '🎉 Target mingguan tercapai!'
      : `Sesi latihan: ${sesiHariIni}`;
    await saveWeight(userId, beratBaru, today, catatan);

    // Tandai bonus mingguan sudah dipakai
    if (bonusToday) {
      const updatedW = await getCachedWeights(userId);
      const idx = updatedW.findIndex((w) => (w.tanggal || '').slice(0, 10) === today);
      if (idx !== -1) {
        updatedW[idx]._weeklyBonus = true;
        await setJSON(userKey(userId, KEYS.WEIGHTS), updatedW);
      }
    }

    // Update berat terkini di profil lokal agar konsisten
    await setJSON(userKey(userId, KEYS.PROFILE), { ...profile, berat: beratBaru });

    return { berat: beratBaru, tanggal: today };
  } catch (err) {
    console.warn('[localStore] computeAutoWeight gagal:', err?.message);
    return null;
  }
}

// ===========================================================================
// STATISTIK DASHBOARD — dihitung dari data lokal
// ===========================================================================
export async function getStats(userId) {
  const profile = await getProfile(userId);
  const plans   = await getPlans(userId);
  const logs    = await getLogs(userId);
  const total_set  = logs.reduce((s, l) => s + (Number(l.jumlah_set) || 0), 0);
  const total_reps = logs.reduce((s, l) => s + (Number(l.reps)       || 0), 0);
  const now     = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const minggu_ini = logs.filter((l) => new Date(l.tanggal) >= weekAgo).length;
  return {
    profil_lengkap:        !!profile,
    total_jadwal:          plans.length,
    total_latihan_selesai: logs.length,
    total_set, total_reps, latihan_minggu_ini: minggu_ini,
  };
}

// ===========================================================================
// KOMUNITAS / GRUP — cache per-user
// ===========================================================================
export async function cacheGroups(userId, list) {
  await setJSON(userKey(userId, KEYS.GROUPS), list);
}
export async function getCachedGroups(userId) {
  return (await getJSON(userKey(userId, KEYS.GROUPS))) || [];
}

// ===========================================================================
// REFRESH DARI BACKEND — cache-first
// ===========================================================================
export async function refreshLogsFromBackend(userId) {
  try {
    const res = await withTimeout(api.getLogs());
    if (res?.logs?.length >= 0) {
      const mapped = res.logs.map((l) => ({
        id: String(l.id_log), id_log: l.id_log,
        id_exercise: l.id_exercise, nama_gerakan: l.nama_gerakan || null,
        kategori: l.kategori || null, jumlah_set: l.jumlah_set,
        reps: l.reps, beban: l.beban, durasi: l.durasi,
        catatan: l.catatan, tanggal: l.tanggal, created_at: l.created_at,
        _synced: true,
      }));
      await setJSON(userKey(userId, KEYS.LOGS), mapped);
      return mapped;
    }
  } catch {}
  return null;
}

export async function refreshPlansFromBackend(userId) {
  try {
    const res = await withTimeout(api.getPlans());
    if (res?.plans?.length >= 0) {
      const mapped = res.plans.map((p) => ({
        id: String(p.id_plan), id_plan: p.id_plan,
        nama_plan: p.nama_plan, tanggal: p.tanggal,
        hari: p.hari, catatan: p.catatan,
        exercises: [], jumlah_latihan: p.jumlah_latihan,
        created_at: p.created_at, _synced: true,
      }));
      await setJSON(userKey(userId, KEYS.PLANS), mapped);
      return mapped;
    }
  } catch {}
  return null;
}

// ===========================================================================
// SYNC OFFLINE QUEUE — kirim semua antrian saat online
// ===========================================================================
export async function syncOfflineQueue(userId) {
  let synced = 0;

  // 1. Log latihan
  const logQueue = await getOfflineQueue(userId);
  if (logQueue.length > 0) {
    const failed = [];
    for (const item of logQueue) {
      const { _localId, _queuedAt, ...payload } = item;
      try {
        const res = await withTimeout(api.createLog(payload));
        if (res?.id_log) {
          const logs = await getLogs(userId);
          const idx = logs.findIndex((l) => l.id === _localId);
          if (idx !== -1) { logs[idx].id_log = res.id_log; logs[idx]._synced = true; await setJSON(userKey(userId, KEYS.LOGS), logs); }
          synced++;
        }
      } catch { failed.push(item); }
    }
    await setJSON(userKey(userId, KEYS.OFFLINE_QUEUE), failed);
  }

  // 2. Weight logs
  const wQueue = await getWeightQueue(userId);
  if (wQueue.length > 0) {
    const failed = [];
    for (const item of wQueue) {
      const { _queuedAt, ...payload } = item;
      try {
        await withTimeout(api.logWeight(payload));
        const ws = await getCachedWeights(userId);
        const idx = ws.findIndex((w) => w.tanggal === payload.tanggal);
        if (idx !== -1) { ws[idx]._synced = true; await setJSON(userKey(userId, KEYS.WEIGHTS), ws); }
        synced++;
      } catch { failed.push(item); }
    }
    await setJSON(userKey(userId, KEYS.WEIGHT_QUEUE), failed);
  }

  // 3. Profil
  const pQueue = await getProfileQueue(userId);
  if (pQueue) {
    const { _queuedAt, ...payload } = pQueue;
    try {
      await withTimeout(api.saveProfile(payload));
      await clearProfileQueue(userId);
      synced++;
      // Jika profil antrian memiliki berat, sync ke weight_logs juga
      if (payload.berat) {
        const tanggal = new Date().toISOString().slice(0, 10);
        try {
          await withTimeout(api.logWeight({ berat: Number(payload.berat), tanggal }));
          // Tandai weight cache sebagai synced
          const ws = await getCachedWeights(userId);
          const idx = ws.findIndex((w) => w.tanggal === tanggal);
          if (idx !== -1) { ws[idx]._synced = true; await setJSON(userKey(userId, KEYS.WEIGHTS), ws); }
        } catch {
          // Gagal sync weight — tambah ke weight antrian agar dicoba lagi
          await addToWeightQueue(userId, { berat: Number(payload.berat), tanggal, catatan: null });
        }
      }
    } catch {}
  }

  // 4. Plans
  const planQueue = await getPlanQueue(userId);
  if (planQueue.length > 0) {
    const failed = [];
    for (const item of planQueue) {
      const { _localId, _backendId, _action, _queuedAt, ...payload } = item;
      try {
        if (_action === 'create') {
          const res = await withTimeout(api.createPlan(payload));
          if (res?.id_plan) {
            const plans = await getPlans(userId);
            const idx = plans.findIndex((p) => p.id === _localId);
            if (idx !== -1) { plans[idx].id_plan = res.id_plan; plans[idx]._synced = true; await setJSON(userKey(userId, KEYS.PLANS), plans); }
          }
        } else if (_action === 'update' && _backendId) {
          await withTimeout(api.updatePlan(_backendId, payload));
        }
        synced++;
      } catch { failed.push(item); }
    }
    await setJSON(userKey(userId, KEYS.PLAN_QUEUE), failed);
  }

  if (synced > 0) {
    await setLastSync(userId);
    console.log(`[sync] ${synced} item tersinkron untuk user ${userId}.`);
  }
  return synced;
}

// Alias untuk backward compatibility
export async function syncPendingData(userId) {
  return syncOfflineQueue(userId);
}

// ===========================================================================
// CUSTOM PROGRAMS — program buatan user, tampil di rekomendasi
// ===========================================================================
export async function getCustomPrograms(userId) {
  return (await getJSON(userKey(userId, KEYS.CUSTOM_PROGRAMS))) || [];
}

export async function saveCustomProgram(userId, program) {
  const list = await getCustomPrograms(userId);
  // Hindari duplikat berdasarkan nama
  const idx = list.findIndex((p) => p.id === program.id);
  if (idx >= 0) {
    list[idx] = program; // update
  } else {
    list.unshift(program); // tambah di depan
  }
  await setJSON(userKey(userId, KEYS.CUSTOM_PROGRAMS), list);
  return list;
}

export async function deleteCustomProgram(userId, programId) {
  const list = await getCustomPrograms(userId);
  await setJSON(userKey(userId, KEYS.CUSTOM_PROGRAMS), list.filter((p) => p.id !== programId));
}
// ===========================================================================

// Hitung nomor minggu ISO (YYYY-WW)
function isoWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w = new Date(d.getFullYear(), 0, 4);
  const weekNum = 1 + Math.round(((d - w) / 86400000 - 3 + (w.getDay() + 6) % 7) / 7);
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

// Ambil progress minggu ini
export async function getWeeklyProgress(userId) {
  const raw = await getJSON(userKey(userId, KEYS.WEEKLY_PROGRESS));
  const week = isoWeek();
  if (!raw || raw.week !== week) {
    // Minggu baru — reset
    return { week, done: [] };
  }
  return raw;
}

// Tandai satu program selesai (bisa dilakukan kapan saja dalam minggu ini)
export async function markProgramDone(userId, programId) {
  const prog = await getWeeklyProgress(userId);
  // Key hanya pakai programId — tidak terikat tanggal agar bisa selesai kapan saja
  if (!prog.done.includes(programId)) {
    prog.done.push(programId);
    await setJSON(userKey(userId, KEYS.WEEKLY_PROGRESS), prog);
  }
  return prog;
}

// Hitung berapa program yang sudah selesai minggu ini
export async function countWeeklyDone(userId) {
  const prog = await getWeeklyProgress(userId);
  return prog.done.length;
}

// Cek apakah program tertentu sudah selesai minggu ini
export async function isProgramDoneToday(userId, programId) {
  const prog = await getWeeklyProgress(userId);
  return prog.done.includes(programId);
}

// Ambil set program yang sudah selesai minggu ini
export async function getDonePrograms(userId) {
  const prog = await getWeeklyProgress(userId);
  return new Set(prog.done);
}
