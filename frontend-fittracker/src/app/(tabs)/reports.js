/**
 * reports.js — Halaman Laporan
 * Menampilkan ringkasan metrik, kalender latihan interaktif,
 * grafik berat badan, dan riwayat latihan.
 * Data dari API; fallback ke cache lokal saat offline.
 */

import { useState, useCallback } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet,
  ActivityIndicator, Share, Modal, TextInput,
  Dimensions, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../api';
import { saveWeight as saveWeightLocal, getLogs, getCachedWeights, getProfile, computeAutoWeight } from '../../localStore';
import { useAuth } from '../../context/AuthContext';

// ── Palet ─────────────────────────────────────────────────────────────────────
const MINT    = '#10B981';
const MINT_D  = '#059669';
const MINT_L  = '#D1FAE5';
const MINT_LL = '#ECFDF5';
const GRAY    = '#6B7280';
const BORDER  = '#E5E7EB';
const TEXT    = '#111827';
const MUTED   = '#9CA3AF';
const BG      = '#F9FAFB';
const WHITE   = '#FFFFFF';

// ── Konstanta ─────────────────────────────────────────────────────────────────
const MONTHS     = ['Januari','Februari','Maret','April','Mei','Juni',
                    'Juli','Agustus','September','Oktober','November','Desember'];
const DAYS_SHORT = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];

const SCREEN_W = Dimensions.get('window').width;
const CHART_H  = 140;
const CHART_W  = SCREEN_W - 64;

// ── Helper: hitung delta berat per minggu dari array weight_history ───────────
// Mengelompokkan entri berat ke minggu ISO dan menghitung selisih awal→akhir
function hitungDeltaMingguan(weightHistory) {
  if (!weightHistory || weightHistory.length < 2) return [];

  // Kelompokkan per minggu ISO (YYYY-WW)
  const weekMap = {};
  for (const w of weightHistory) {
    const d  = new Date(w.tanggal);
    const wd = d.getDay() === 0 ? 6 : d.getDay() - 1; // Mon=0
    const mon = new Date(d);
    mon.setDate(d.getDate() - wd);
    const key = `${mon.getFullYear()}-W${String(
      Math.ceil(((mon - new Date(mon.getFullYear(), 0, 1)) / 86400000 + 1) / 7)
    ).padStart(2, '0')}`;
    if (!weekMap[key]) weekMap[key] = { key, entries: [], monDate: mon };
    weekMap[key].entries.push(Number(w.berat));
  }

  // Untuk setiap minggu hitung delta (akhir - awal)
  const BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  return Object.values(weekMap)
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((wk) => {
      const delta  = wk.entries[wk.entries.length - 1] - wk.entries[0];
      const mon    = wk.monDate;
      const sun    = new Date(mon); sun.setDate(mon.getDate() + 6);
      const label  = `${mon.getDate()} ${BLN[mon.getMonth()]} – ${sun.getDate()} ${BLN[sun.getMonth()]}`;
      return { label, delta, avg: wk.entries.reduce((a, b) => a + b, 0) / wk.entries.length };
    });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function daysInMonth(y, m)  { return new Date(y, m, 0).getDate(); }
function firstWeekday(y, m) { const d = new Date(y, m-1, 1).getDay(); return d === 0 ? 6 : d-1; }

// ── Line Chart (pure View, tanpa library) ─────────────────────────────────────
// Props:
//   points       — array {berat, tanggal}
//   profileBerat — berat awal dari user_profiles (untuk titik baseline jika hanya 1 data)
function LineChart({ points, profileBerat }) {
  if (!points || points.length === 0) {
    return (
      <View style={ch.empty}>
        <Ionicons name="scale-outline" size={30} color={BORDER} />
        <Text style={ch.emptyTxt}>Belum cukup data</Text>
      </View>
    );
  }

  // Satu titik nyata — bangun grafik 2-titik:
  //   Titik 1: berat profil awal (atau berat titik itu sendiri jika tidak ada baseline)
  //   Titik 2: berat titik nyata hari ini
  let chartPoints = points;
  if (points.length === 1) {
    const realPt   = points[0];
    const realBerat = Number(realPt.berat);
    const baseline  = profileBerat != null ? Number(profileBerat) : null;

    if (baseline != null && Math.abs(baseline - realBerat) >= 0.05) {
      // Buat titik awal dengan tanggal awal minggu
      const realDate  = new Date(realPt.tanggal || new Date().toISOString().slice(0, 10));
      const dow       = realDate.getDay();
      const daysBack  = dow === 0 ? 6 : dow - 1; // Senin = hari pertama
      const startDate = new Date(realDate);
      startDate.setDate(realDate.getDate() - daysBack);
      const startTanggal = startDate.toISOString().slice(0, 10);
      chartPoints = [
        { berat: baseline, tanggal: startTanggal, _synthetic: true },
        realPt,
      ];
    }
    // Jika baseline sama dengan realBerat, atau tidak ada baseline,
    // lanjut render titik tunggal di tengah grafik
    if (chartPoints.length === 1) {
      const val = realBerat;
      const parts = (realPt.tanggal || '').split('-').map(Number);
      const mo = parts[1] || 1;
      const d  = parts[2] || 1;
      const label = `${d} ${MONTHS[mo - 1]?.slice(0, 3) || ''}`;
      return (
        <View>
          <View style={[ch.area, { height: CHART_H + 24, alignItems: 'center', justifyContent: 'center' }]}>
            <View style={[ch.dot, { position: 'relative', left: 'auto', top: 'auto', marginBottom: 8 }]} />
            <Text style={{ fontSize: 20, fontWeight: 'bold', color: MINT }}>{val.toFixed(1)} kg</Text>
            <Text style={{ fontSize: 11, color: MUTED, marginTop: 4 }}>{label}</Text>
          </View>
          <Text style={ch.subLabel}>Berat badan (kg) • catat lebih banyak sesi untuk melihat grafik</Text>
        </View>
      );
    }
  }

  const values = chartPoints.map((p) => Number(p.berat));
  const minV   = Math.floor(Math.min(...values) * 2) / 2 - 0.5;
  const maxV   = Math.ceil(Math.max(...values)  * 2) / 2 + 0.5;
  const rangeV = maxV - minV || 1;

  const toY = (v) => CHART_H - ((v - minV) / rangeV) * CHART_H;
  const toX = (i) => (i / (chartPoints.length - 1)) * (CHART_W - 20) + 10;

  const yLabels = [maxV, (maxV + minV) / 2, minV].map((v) => ({
    v: v.toFixed(1).replace('.', ','), y: toY(v),
  }));
  const xLabels = chartPoints.map((p, i) => {
    const parts = (p.tanggal || '').split('-').map(Number);
    const mo = parts[1] || 1;
    const d  = parts[2] || i + 1;
    return { label: p._synthetic ? 'Awal' : `${d} ${MONTHS[mo - 1]?.slice(0, 3) || ''}`, x: toX(i) };
  });

  // Build sub-label dari rentang tanggal aktual
  const firstPt  = chartPoints[0];
  const lastPt   = chartPoints[chartPoints.length - 1];
  const fParts   = (firstPt.tanggal || '').split('-').map(Number);
  const lParts   = (lastPt.tanggal  || '').split('-').map(Number);
  const fLabel   = `${fParts[2] || ''} ${MONTHS[(fParts[1] || 1) - 1] || ''}`;
  const lLabel   = `${lParts[2] || ''} ${MONTHS[(lParts[1] || 1) - 1] || ''} ${lParts[0] || ''}`;
  const chartSubLabel = `Berat badan (kg) • ${fLabel} – ${lLabel}`;

  return (
    <View>
      <View style={[ch.area, { height: CHART_H + 24 }]}>
        {yLabels.map((yl) => (
          <View key={yl.v} style={[ch.gridLine, { top: yl.y }]} />
        ))}
        {yLabels.map((yl) => (
          <Text key={`y-${yl.v}`} style={[ch.yLabel, { top: yl.y - 8 }]}>{yl.v}</Text>
        ))}
        {/* Area fill */}
        {chartPoints.map((_, i) => {
          if (i === 0) return null;
          const x1 = toX(i-1), y1 = toY(values[i-1]);
          const x2 = toX(i),   y2 = toY(values[i]);
          return (
            <View key={`f-${i}`} style={{
              position: 'absolute', left: x1, top: Math.min(y1, y2),
              width: x2 - x1, height: CHART_H - Math.min(y1, y2) + 2,
              backgroundColor: MINT + '18',
            }} />
          );
        })}
        {/* Garis */}
        {chartPoints.map((_, i) => {
          if (i === 0) return null;
          const x1 = toX(i-1), y1 = toY(values[i-1]);
          const x2 = toX(i),   y2 = toY(values[i]);
          const dx = x2-x1, dy = y2-y1;
          const len   = Math.sqrt(dx*dx + dy*dy);
          const angle = Math.atan2(dy, dx) * 180 / Math.PI;
          return (
            <View key={`l-${i}`} style={{
              position: 'absolute',
              left: x1 + dx/2 - len/2,
              top:  y1 + dy/2 - 1.5,
              width: len, height: 3,
              backgroundColor: MINT,
              transform: [
                { translateX: len/2 },
                { rotate: `${angle}deg` },
                { translateX: -len/2 },
              ],
              borderRadius: 2,
            }} />
          );
        })}
        {/* Titik */}
        {chartPoints.map((_, i) => (
          <View key={`d-${i}`} style={[ch.dot, { left: toX(i)-5, top: toY(values[i])-5 }]} />
        ))}
        {/* Label X */}
        {xLabels.map((xl) => (
          <Text key={`x-${xl.label}-${xl.x}`} style={[ch.xLabel, { left: xl.x - 20 }]}>{xl.label}</Text>
        ))}
      </View>
      <Text style={ch.subLabel}>{chartSubLabel}</Text>
    </View>
  );
}

// ── StatCard ──────────────────────────────────────────────────────────────────
function StatCard({ icon, value, unit, label }) {
  return (
    <View style={s.statCard}>
      <View style={s.statIconWrap}>
        <Ionicons name={icon} size={22} color={MINT} />
      </View>
      <Text style={s.statVal}>{value}</Text>
      <Text style={s.statUnit}>{unit}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function ReportsScreen() {
  const now = new Date();
  const { user } = useAuth();
  const userId = user?.id_user;

  const [year,  setYear]  = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  // State data laporan — kosong di awal, diisi dari API + cache lokal
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedDate,    setSelectedDate]    = useState(null);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightInput,     setWeightInput]     = useState('');
  const [savingWeight,    setSavingWeight]     = useState(false);

  const bulanStr = `${year}-${String(month).padStart(2,'0')}`;
  const isAtOrPastNow = year > now.getFullYear() ||
    (year === now.getFullYear() && month >= now.getMonth() + 1);

  // ── Fungsi load: gabungkan data API dengan cache lokal ────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Coba ambil dari API
      const timeout = new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 6000));
      const res = await Promise.race([api.getMonthlyReport(bulanStr), timeout]);
      if (res) {
        // Merge dengan log lokal untuk menghindari data hilang saat offline sebelumnya
        const localLogs = userId ? await getLogs(userId) : [];
        const localInMonth = localLogs.filter((l) => {
          const d = (l.tanggal || '').slice(0, 7);
          return d === bulanStr;
        });

        // Gabungkan: log API (sudah disync) + log lokal yang belum ada di API
        const apiIds = new Set((res.history || []).map((h) => String(h.id_log)));
        const extraLocal = localInMonth
          .filter((l) => !l.id_log || !apiIds.has(String(l.id_log)))
          .map((l) => ({
            id_log:       l.id     || l.id_log,
            tanggal:      l.tanggal,
            jumlah_set:   l.jumlah_set  || 0,
            reps:         l.reps        || 0,
            durasi:       l.durasi      || 0,
            beban:        l.beban       || 0,
            catatan:      l.catatan     || null,
            nama_gerakan: l.nama_gerakan || null,
            kategori:     l.kategori    || null,
            nama_plan:    null,
            _isLocal:     true,
          }));

        const mergedHistory = [...(res.history || []), ...extraLocal]
          .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));

        // Hitung ulang summary kalau ada log lokal tambahan
        const extraSesi   = extraLocal.length;
        const extraDurasi = extraLocal.reduce((s, l) => s + (l.durasi || 0), 0);
        const extraKalori = extraLocal.reduce((s, l) => s + (l.jumlah_set || 0) * (l.reps || 1) * 0.3, 0);
        const baseSummary = res.summary || { total_sesi: 0, total_durasi_detik: 0, estimasi_kalori: 0 };
        const mergedSummary = {
          total_sesi:          (baseSummary.total_sesi          || 0) + extraSesi,
          total_durasi_detik:  (baseSummary.total_durasi_detik  || 0) + extraDurasi,
          estimasi_kalori:     (baseSummary.estimasi_kalori     || 0) + extraKalori,
        };

        // Hari latihan: gabungkan dari API + lokal
        const hariSet = new Set((res.hari_latihan || []).map((h) => Number(h.hari)));
        extraLocal.forEach((l) => {
          const d = Number((l.tanggal || '').split('-')[2]);
          if (d) hariSet.add(d);
        });
        const mergedHariLatihan = [...hariSet].map((h) => ({ hari: h, sesi: 1 }));

        // Ambil weight dari cache lokal jika API kosong, lalu seed dari profil jika masih kosong
        let weightHistory = res.weight_history || [];
        const localProfileOnline = userId ? await getProfile(userId) : null;
        if (weightHistory.length === 0 && userId) {
          const localWeights = await getCachedWeights(userId);
          const fromCache = localWeights
            .filter((w) => (w.tanggal || '').slice(0, 7) === bulanStr)
            .map((w) => ({ berat: w.berat, tanggal: w.tanggal }));
          if (fromCache.length > 0) {
            weightHistory = fromCache;
          } else if (localProfileOnline?.berat) {
            const today = new Date().toISOString().slice(0, 10);
            if (today.slice(0, 7) === bulanStr) {
              weightHistory = [{ berat: Number(localProfileOnline.berat), tanggal: today }];
            }
          }
        }

        const beratNow = weightHistory.length > 0
          ? weightHistory[weightHistory.length - 1].berat
          : res.berat_saat_ini || null;

        setData({
          ...res,
          summary:        mergedSummary,
          history:        mergedHistory,
          hari_latihan:   mergedHariLatihan,
          weight_history: weightHistory,
          berat_saat_ini: beratNow,
          profile_berat:  localProfileOnline?.berat || res.berat_saat_ini || null,
        });
        // ✅ setLoading(false) harus selalu dipanggil — letakkan di sini agar
        //    path sukses juga menghentikan spinner
        setLoading(false);
        return;
      }
    } catch { /* server offline — gunakan cache lokal */ }

    // 2. Fallback penuh ke cache lokal
    try {
      const localLogs    = userId ? await getLogs(userId) : [];
      const localWeights = userId ? await getCachedWeights(userId) : [];
      // Ambil profil lokal — dideklarasikan di sini agar tersedia untuk setData
      const localProfile = userId ? await getProfile(userId) : null;
      const inMonth  = localLogs.filter((l) => (l.tanggal || '').slice(0, 7) === bulanStr);
      let   inMonthW = localWeights.filter((w) => (w.tanggal || '').slice(0, 7) === bulanStr);

      // Seed dari profil lokal jika tidak ada riwayat berat bulan ini
      if (inMonthW.length === 0 && localProfile?.berat) {
        const today = new Date().toISOString().slice(0, 10);
        if (today.slice(0, 7) === bulanStr) {
          inMonthW = [{ berat: Number(localProfile.berat), tanggal: today, _fromProfile: true }];
        }
      }

      const totalSesi   = inMonth.length;
      const totalDurasi = inMonth.reduce((s, l) => s + (l.durasi || 0), 0);
      const totalKalori = inMonth.reduce((s, l) => s + (l.jumlah_set || 0) * (l.reps || 1) * 0.3, 0);
      const hariSet     = new Set(inMonth.map((l) => Number((l.tanggal || '').split('-')[2])).filter(Boolean));
      const historyMapped = inMonth
        .map((l) => ({
          id_log:       l.id     || l.id_log,
          tanggal:      l.tanggal,
          jumlah_set:   l.jumlah_set  || 0,
          reps:         l.reps        || 0,
          durasi:       l.durasi      || 0,
          beban:        l.beban       || 0,
          catatan:      l.catatan     || null,
          nama_gerakan: l.nama_gerakan || null,
          kategori:     l.kategori    || null,
          nama_plan:    null,
          _isLocal:     true,
        }))
        .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));

      const beratNow = inMonthW.length > 0 ? inMonthW[inMonthW.length - 1].berat : null;
      let beratDelta = null;
      if (inMonthW.length >= 2) {
        beratDelta = Number(inMonthW[inMonthW.length - 1].berat) - Number(inMonthW[0].berat);
      }

      setData({
        bulan: bulanStr,
        summary: { total_sesi: totalSesi, total_durasi_detik: totalDurasi, estimasi_kalori: totalKalori },
        hari_latihan:   [...hariSet].map((h) => ({ hari: h, sesi: 1 })),
        history:        historyMapped,
        berat_saat_ini: beratNow,
        berat_delta:    beratDelta,
        weight_history: inMonthW.map((w) => ({ berat: w.berat, tanggal: w.tanggal })),
        profile_berat:  localProfile?.berat || beratNow,
      });
    } catch { /* tidak ada data sama sekali — data tetap null */ }
    finally {
      // ✅ Spinner berhenti baik saat fallback berhasil maupun gagal
      setLoading(false);
    }
  }, [bulanStr, userId]);

  // Reload saat layar fokus ATAU saat bulan berubah.
  // computeAutoWeight dijalankan PARALEL dengan loadData (bukan sequential)
  // agar spinner tidak menunggu network weight sync selesai dulu.
  useFocusEffect(useCallback(() => {
    loadData(); // tampilkan data segera
    // Hitung progres berat otomatis di background — tidak memblokir render
    if (userId) {
      computeAutoWeight(userId).catch(() => {});
    }
  }, [loadData, userId]));

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear((y) => y-1); }
    else setMonth((m) => m-1);
  }
  function nextMonth() {
    if (isAtOrPastNow) return;
    if (month === 12) { setMonth(1); setYear((y) => y+1); }
    else setMonth((m) => m+1);
  }

  async function handleShare() {
    const msg = `📊 Laporan FitTracker — ${MONTHS[month-1]} ${year}\n🏋️ ${totalSesi} sesi • ⏱ ${totalMenit} menit • 🔥 ${totalKalori} kkal`;
    try { await Share.share({ message: msg }); } catch {}
  }

  async function saveWeight() {
    const v = parseFloat(weightInput.replace(',', '.'));
    if (isNaN(v) || v < 20 || v > 500) {
      Alert.alert('Peringatan', 'Masukkan berat yang valid (20–500 kg).'); return;
    }
    setSavingWeight(true);
    try {
      const tanggal = new Date().toISOString().slice(0, 10);
      await saveWeightLocal(userId, v, tanggal);
      setShowWeightModal(false);
      setWeightInput('');
      // Reload laporan setelah menyimpan berat
      await loadData();
    } catch (e) {
      Alert.alert('Gagal', e.message || 'Tidak dapat menyimpan berat badan.');
    } finally { setSavingWeight(false); }
  }

  // ── Kalender ─────────────────────────────────────────────────────────────────
  const totalDays = daysInMonth(year, month);
  const firstDay  = firstWeekday(year, month);
  const calCells  = [];
  for (let i = 0; i < firstDay; i++) calCells.push(null);
  for (let d = 1; d <= totalDays; d++) calCells.push(d);
  while (calCells.length % 7 !== 0) calCells.push(null);

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
  const todayNum = isCurrentMonth ? now.getDate() : null;

  // Set hari latihan dari data (API + lokal sudah digabung di loadData)
  const hariLatihanSet = data?.hari_latihan
    ? new Set((data.hari_latihan).map((h) => Number(h.hari)))
    : new Set();

  // ── Summary: dari data atau kosong ───────────────────────────────────────
  const summary    = data?.summary;
  const totalSesi  = summary?.total_sesi        ?? 0;
  const totalMenit = summary
    ? Math.round((summary.total_durasi_detik ?? 0) / 60)
    : 0;
  const totalKalori = summary
    ? Math.round(summary.estimasi_kalori ?? 0).toLocaleString('id-ID')
    : '0';

  // ── Berat: dari data atau kosong ──────────────────────────────────────────
  const weightPoints   = data?.weight_history?.length ? data.weight_history : [];
  const beratNow       = data?.berat_saat_ini != null ? Number(data.berat_saat_ini) : null;
  const beratDeltaRaw  = data?.berat_delta    != null ? Number(data.berat_delta)    : null;
  const deltaMingguan  = hitungDeltaMingguan(weightPoints);
  // Berat dasar dari profil — dipakai sebagai titik awal grafik jika baru ada 1 data
  const profileBerat   = data?.profile_berat  != null ? Number(data.profile_berat)  : beratNow;

  // ── Riwayat: dari data (API + lokal sudah digabung) ───────────────────────
  const riwayatList = data?.history || [];

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── 1. Header ── */}
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>Laporan</Text>
            <Text style={s.subtitle}>Setiap sesi adalah progres.</Text>
          </View>
          <Pressable onPress={handleShare} style={s.iconBtn}>
            <Ionicons name="share-outline" size={20} color={TEXT} />
          </Pressable>
        </View>

        {/* ── Pemilih Bulan ── */}
        <View style={s.monthRow}>
          <Pressable onPress={prevMonth} style={s.monthArrow}>
            <Ionicons name="chevron-back" size={18} color={GRAY} />
          </Pressable>
          <View style={s.monthPill}>
            <Ionicons name="calendar-outline" size={15} color={MINT} />
            <Text style={s.monthTxt}>{MONTHS[month-1]} {year}</Text>
            <Ionicons name="chevron-down" size={14} color={GRAY} />
          </View>
          <Pressable
            onPress={nextMonth}
            style={[s.monthArrow, isAtOrPastNow && { opacity: 0.3 }]}
            disabled={isAtOrPastNow}
          >
            <Ionicons name="chevron-forward" size={18} color={GRAY} />
          </Pressable>
        </View>

        {loading ? (
          <View style={s.loadingBox}>
            <ActivityIndicator size="large" color={MINT} />
          </View>
        ) : (
          <>
            {/* ── 2. Metrik 3 Kolom ── */}
            <View style={s.statRow}>
              <StatCard icon="barbell-outline" value={totalSesi}   unit="sesi"  label="Total latihan" />
              <StatCard icon="time-outline"     value={totalMenit}  unit="menit" label="Total durasi" />
              <StatCard icon="flame-outline"    value={totalKalori} unit="kkal"  label="Estimasi kalori" />
            </View>

            {/* ── 3. Kalender Latihan ── */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Kalender latihan</Text>

              {/* Header hari */}
              <View style={s.calRow}>
                {DAYS_SHORT.map((d) => (
                  <Text key={d} style={s.calHdr}>{d}</Text>
                ))}
              </View>

              {/* Grid tanggal */}
              <View style={s.calGrid}>
                {calCells.map((d, i) => {
                  if (!d) return <View key={`e${i}`} style={s.calCell} />;

                  const hasLatih   = hariLatihanSet.has(d);
                  const isToday    = todayNum !== null && d === todayNum;
                  const isSelected = d === selectedDate;

                  return (
                    <Pressable
                      key={d}
                      style={s.calCell}
                      onPress={() => setSelectedDate(d === selectedDate ? null : d)}
                    >
                      <View style={[
                        s.calBubble,
                        hasLatih   && s.calBubbleActive,
                        isToday    && !hasLatih && s.calBubbleToday,
                        isSelected && !hasLatih && s.calBubbleSelected,
                        isSelected && hasLatih  && s.calBubbleSelectedActive,
                      ]}>
                        <Text style={[
                          s.calNum,
                          hasLatih   && s.calNumWhite,
                          isToday    && !hasLatih && s.calNumToday,
                          isSelected && s.calNumBold,
                        ]}>
                          {d}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* Legenda */}
              <View style={s.legend}>
                <View style={[s.legendDot, { backgroundColor: MINT }]} />
                <Text style={s.legendTxt}>Latihan selesai</Text>
                <View style={s.legendRing} />
                <Text style={[s.legendTxt, { marginLeft: 4 }]}>Hari ini</Text>
              </View>
            </View>

            {/* ── Panel detail tanggal ── */}
            {selectedDate !== null && (
              <View style={s.detailPanel}>
                <View style={s.detailHeaderRow}>
                  <Ionicons
                    name={hariLatihanSet.has(selectedDate) ? 'checkmark-circle' : 'calendar-outline'}
                    size={18}
                    color={hariLatihanSet.has(selectedDate) ? MINT : MUTED}
                  />
                  <Text style={s.detailTitle}>
                    {selectedDate} {MONTHS[month-1]} {year}
                  </Text>
                  <Pressable onPress={() => setSelectedDate(null)} style={s.detailClose}>
                    <Ionicons name="close" size={18} color={MUTED} />
                  </Pressable>
                </View>
                {!hariLatihanSet.has(selectedDate) ? (
                  <Text style={s.detailEmpty}>Belum ada latihan tercatat pada tanggal ini.</Text>
                ) : (
                  <View style={s.detailSesiRow}>
                    <View style={s.detailSesiIcon}>
                      <Ionicons name="fitness-outline" size={18} color={MINT} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={s.detailSesiNama}>Latihan tercatat</Text>
                      <Text style={s.detailSesiMeta}>Lihat riwayat di bawah</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* ── 4. Perkembangan Berat ── */}
            <View style={s.card}>
              <View style={s.cardTitleRow}>
                <Text style={s.cardTitle}>Perkembangan berat</Text>
                {/* Tombol + Catat tetap ada untuk input manual jika user ingin */}
                <Pressable
                  style={s.addWeightBtn}
                  onPress={() => { setWeightInput(beratNow ? String(beratNow) : ''); setShowWeightModal(true); }}
                >
                  <Ionicons name="add" size={16} color={MINT} />
                  <Text style={s.addWeightTxt}>Catat</Text>
                </Pressable>
              </View>

              {beratNow ? (
                <>
                  {/* Berat terkini + delta bulan */}
                  <View style={s.weightHeadRow}>
                    <Text style={s.weightVal}>{beratNow.toFixed(1).replace('.', ',')} kg</Text>
                    {beratDeltaRaw !== null && beratDeltaRaw !== 0 && (
                      <View style={[s.deltaBadge, beratDeltaRaw > 0 ? s.deltaBadgeUp : s.deltaBadgeDown]}>
                        <Ionicons
                          name={beratDeltaRaw > 0 ? 'trending-up' : 'trending-down'}
                          size={13}
                          color={beratDeltaRaw > 0 ? '#EF4444' : MINT}
                        />
                        <Text style={[s.deltaTxt, { color: beratDeltaRaw > 0 ? '#EF4444' : MINT }]}>
                          {beratDeltaRaw > 0 ? '↑' : '↓'} {Math.abs(beratDeltaRaw).toFixed(1).replace('.', ',')} kg bulan ini
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Grafik bulanan — profileBerat dipakai sebagai titik baseline */}
                  <LineChart points={weightPoints} profileBerat={profileBerat} />

                  {/* ── Ringkasan per minggu ── */}
                  {deltaMingguan.length > 0 && (
                    <View style={s.weeklyWeightWrap}>
                      <Text style={s.weeklyWeightTitle}>Perubahan per minggu</Text>
                      {deltaMingguan.map((wk, i) => {
                        const naik   = wk.delta > 0;
                        const turun  = wk.delta < 0;
                        const tetap  = wk.delta === 0;
                        const color  = naik ? '#EF4444' : turun ? MINT : MUTED;
                        const icon   = naik ? 'trending-up' : turun ? 'trending-down' : 'remove';
                        const sign   = naik ? '+' : '';
                        return (
                          <View key={i} style={s.weeklyWeightRow}>
                            <View style={[s.weeklyWeightIcon, { backgroundColor: naik ? '#FEE2E2' : turun ? MINT_L : '#F3F4F6' }]}>
                              <Ionicons name={icon} size={14} color={color} />
                            </View>
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text style={s.weeklyWeightLabel}>{wk.label}</Text>
                              <Text style={[s.weeklyWeightDelta, { color }]}>
                                {tetap
                                  ? 'Tidak berubah'
                                  : `${sign}${wk.delta.toFixed(1).replace('.', ',')} kg`}
                              </Text>
                            </View>
                            <Text style={s.weeklyWeightAvg}>
                              rata-rata {wk.avg.toFixed(1)} kg
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </>
              ) : (
                <View style={s.emptyWeight}>
                  <Ionicons name="scale-outline" size={40} color={BORDER} />
                  <Text style={s.emptyWeightTxt}>Belum ada data berat bulan ini.</Text>
                  <Text style={[s.emptyWeightTxt, { fontSize: 12, marginTop: 4 }]}>
                    Ketuk "+ Catat" untuk mulai melacak berat badanmu.
                  </Text>
                  <Pressable style={s.emptyWeightBtn} onPress={() => { setWeightInput(''); setShowWeightModal(true); }}>
                    <Text style={s.emptyWeightBtnTxt}>+ Catat Berat Sekarang</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* ── 5. Riwayat Latihan ── */}
            <View style={s.card}>
              <View style={s.cardTitleRow}>
                <Text style={s.cardTitle}>Riwayat latihan</Text>
                <Text style={s.cardRight}>Semua {totalSesi} sesi</Text>
              </View>

              {riwayatList.length === 0 ? (
                <View style={s.emptyHistory}>
                  <Ionicons name="fitness-outline" size={36} color={BORDER} />
                  <Text style={s.emptyHistoryTxt}>Belum ada latihan tercatat bulan ini.</Text>
                  <Text style={[s.emptyHistoryTxt, { fontSize: 12, marginTop: 4 }]}>
                    Selesaikan program latihan agar riwayat muncul di sini.
                  </Text>
                </View>
              ) : (
                riwayatList.slice(0, 15).map((h, idx, arr) => {
                  const menit  = h.durasi > 0 ? Math.round(h.durasi / 60) : null;
                  const kalori = Math.round((h.jumlah_set || 0) * (h.reps || 1) * 0.3);
                  // Normalkan tanggal: ambil 10 karakter pertama (YYYY-MM-DD)
                  const tglStr = h.tanggal ? String(h.tanggal).slice(0, 10) : null;
                  const tglDisplay = tglStr || '—';
                  return (
                    <View
                      key={h.id_log || `${tglStr}-${idx}`}
                      style={[
                        s.histRow,
                        idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: BORDER },
                      ]}
                    >
                      <View style={s.histIcon}>
                        <Ionicons name="checkmark-circle" size={24} color={MINT} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.histName}>{h.nama_gerakan || h.nama_plan || 'Latihan'}</Text>
                        <Text style={s.histDate}>{tglDisplay}</Text>
                        <Text style={s.histDetail}>
                          {h.jumlah_set || 0} set × {h.reps || 0} rep
                          {menit ? ` • ${menit} menit` : ''}
                          {kalori > 0 ? ` • ~${kalori} kkal` : ''}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}

              <View style={s.storedRow}>
                <Ionicons name="download-outline" size={14} color={MINT} />
                <Text style={s.storedTxt}>Riwayat tersimpan di perangkat</Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* ── Modal Catat Berat ── */}
      <Modal visible={showWeightModal} transparent animationType="slide">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Catat Berat Badan</Text>
              <Pressable onPress={() => setShowWeightModal(false)}>
                <Ionicons name="close" size={22} color={GRAY} />
              </Pressable>
            </View>
            <View style={s.weightInputRow}>
              <TextInput
                style={s.weightInput}
                value={weightInput}
                onChangeText={setWeightInput}
                keyboardType="numeric"
                placeholder="67.5"
                placeholderTextColor={MUTED}
                autoFocus
              />
              <Text style={s.weightUnit}>kg</Text>
            </View>
            <Pressable
              style={[s.modalSaveBtn, savingWeight && { opacity: 0.6 }]}
              onPress={saveWeight}
              disabled={savingWeight}
            >
              {savingWeight
                ? <ActivityIndicator color={WHITE} />
                : <Text style={s.modalSaveTxt}>Simpan</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },
  scroll: { paddingBottom: 56 },

  /* Header */
  headerRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: 20, paddingTop: 20, marginBottom: 6,
  },
  title:    { fontSize: 30, fontWeight: 'bold', color: TEXT },
  subtitle: { fontSize: 14, color: MUTED, marginTop: 2 },
  iconBtn:  { padding: 8, backgroundColor: WHITE, borderRadius: 10, borderWidth: 1, borderColor: BORDER },

  /* Pemilih bulan */
  monthRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginHorizontal: 20, marginVertical: 14,
  },
  monthArrow: { padding: 8 },
  monthPill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: WHITE, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: BORDER, marginHorizontal: 10,
  },
  monthTxt: { fontSize: 14, fontWeight: '700', color: TEXT, marginHorizontal: 6 },

  /* Loading */
  loadingBox: { padding: 60, alignItems: 'center' },

  /* Metrik */
  statRow:  { flexDirection: 'row', paddingHorizontal: 16, marginBottom: 16 },
  statCard: {
    flex: 1, backgroundColor: WHITE, borderRadius: 16,
    padding: 14, alignItems: 'center',
    borderWidth: 1, borderColor: BORDER, marginHorizontal: 4,
  },
  statIconWrap: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: MINT_L, alignItems: 'center',
    justifyContent: 'center', marginBottom: 8,
  },
  statVal:   { fontSize: 22, fontWeight: 'bold', color: TEXT },
  statUnit:  { fontSize: 11, color: MUTED },
  statLabel: { fontSize: 11, color: MUTED, marginTop: 2, textAlign: 'center' },

  /* Card */
  card: {
    backgroundColor: WHITE, borderRadius: 18,
    marginHorizontal: 16, marginBottom: 16,
    padding: 16, borderWidth: 1, borderColor: BORDER,
  },
  cardTitle:    { fontSize: 16, fontWeight: '700', color: TEXT, marginBottom: 14 },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardRight:    { fontSize: 13, color: MINT, fontWeight: '600' },

  /* Kalender */
  calRow:  { flexDirection: 'row', marginBottom: 8 },
  calHdr:  { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: MUTED },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: `${100/7}%`, alignItems: 'center', paddingVertical: 4 },
  calBubble: {
    width: 32, height: 32, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  calBubbleActive:         { backgroundColor: MINT },
  calBubbleToday:          { borderWidth: 2, borderColor: MINT },
  calBubbleSelected:       { borderWidth: 2, borderColor: MINT_D, backgroundColor: MINT_L },
  calBubbleSelectedActive: { backgroundColor: MINT_D },
  calNum:      { fontSize: 13, color: TEXT },
  calNumWhite: { color: WHITE, fontWeight: 'bold' },
  calNumToday: { color: MINT, fontWeight: 'bold' },
  calNumBold:  { fontWeight: 'bold' },

  legend:    { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: BORDER },
  legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  legendRing:{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: MINT, marginLeft: 16, marginRight: 6 },
  legendTxt: { fontSize: 12, color: GRAY },

  /* Detail panel */
  detailPanel: {
    backgroundColor: WHITE, borderRadius: 16,
    marginHorizontal: 16, marginBottom: 16,
    padding: 16, borderWidth: 1.5, borderColor: MINT_L,
  },
  detailHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  detailTitle:  { fontSize: 14, fontWeight: '700', color: TEXT, marginLeft: 8, flex: 1 },
  detailClose:  { padding: 4 },
  detailEmpty:  { fontSize: 13, color: MUTED, fontStyle: 'italic' },
  detailSesiRow:{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  detailSesiIcon:{
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: MINT_LL, alignItems: 'center', justifyContent: 'center',
  },
  detailSesiNama: { fontSize: 14, fontWeight: '700', color: TEXT },
  detailSesiMeta: { fontSize: 12, color: MUTED, marginTop: 2 },

  /* Berat */
  weightHeadRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  weightVal:     { fontSize: 30, fontWeight: 'bold', color: TEXT },
  deltaBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_L, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 4, marginLeft: 12,
  },
  deltaTxt: { fontSize: 12, fontWeight: '600', color: MINT, marginLeft: 4 },
  addWeightBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_LL, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: MINT_L,
  },
  addWeightTxt: { fontSize: 12, fontWeight: '700', color: MINT, marginLeft: 2 },

  /* Riwayat */
  histRow:    { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  histIcon:   { marginRight: 12, marginTop: 1 },
  histName:   { fontSize: 15, fontWeight: '700', color: TEXT },
  histDate:   { fontSize: 12, color: MUTED, marginTop: 2 },
  histDetail: { fontSize: 12, color: GRAY, marginTop: 2 },
  storedRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  storedTxt:  { fontSize: 12, color: MUTED, marginLeft: 6 },

  /* Modal */
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard:      { backgroundColor: WHITE, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  modalHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  modalTitle:     { fontSize: 18, fontWeight: 'bold', color: TEXT },
  weightInputRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, marginTop: 14 },
  weightInput:    { flex: 1, fontSize: 36, fontWeight: 'bold', color: TEXT, borderBottomWidth: 2, borderBottomColor: MINT, paddingVertical: 8, paddingHorizontal: 4 },
  weightUnit:     { fontSize: 20, color: GRAY, marginLeft: 10 },
  modalSaveBtn:   { backgroundColor: MINT, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center' },
  modalSaveTxt:   { color: WHITE, fontSize: 16, fontWeight: 'bold' },
});

// ── Chart styles ──────────────────────────────────────────────────────────────
const ch = StyleSheet.create({
  area:     { position: 'relative', width: '100%', marginBottom: 8 },
  gridLine: { position: 'absolute', left: 24, right: 0, height: 1, backgroundColor: BORDER },
  yLabel:   { position: 'absolute', left: 0, fontSize: 10, color: MUTED, width: 24, textAlign: 'right' },
  dot:      { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: WHITE, borderWidth: 2.5, borderColor: MINT },
  xLabel:   { position: 'absolute', top: CHART_H + 6, fontSize: 10, color: MUTED, width: 40, textAlign: 'center' },
  subLabel: { fontSize: 11, color: MUTED, textAlign: 'center', marginTop: 24 },
  empty:    { alignItems: 'center', paddingVertical: 20 },
  emptyTxt: { color: MUTED, marginTop: 8, fontSize: 13 },
});
