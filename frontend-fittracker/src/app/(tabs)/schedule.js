import { useState, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import {
  getPlans, refreshPlansFromBackend,
  countWeeklyDone, getDonePrograms,
} from '../../localStore';
import { WEEKLY_PROGRAMS } from '../../weeklyPrograms';

const MINT    = '#10B981';
const MINT_D  = '#059669';
const MINT_L  = '#D1FAE5';
const MINT_LL = '#ECFDF5';
const TEXT    = '#111827';
const MUTED   = '#6B7280';
const BORDER  = '#E5E7EB';
const BG      = '#F9FAFB';
const WHITE   = '#FFFFFF';

const HARI_ID = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

function namaHariTanggal(tanggal) {
  try {
    const d = new Date(tanggal);
    if (isNaN(d)) return tanggal;
    return `${HARI_ID[d.getDay()]}, ${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`;
  } catch { return tanggal; }
}

// Dapatkan isoWeek label untuk tampilan
function weekLabel() {
  const now = new Date();
  const dow = now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const fmt = (d) => `${d.getDate()} ${['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getMonth()]}`;
  return `${fmt(mon)} – ${fmt(sun)} ${sun.getFullYear()}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function ScheduleScreen() {
  const { user } = useAuth();
  const uid = user?.id_user;

  const [plans,      setPlans]      = useState([]);
  const [doneSet,    setDoneSet]    = useState(new Set());
  const [weeklyDone, setWeeklyDone] = useState(0);

  useFocusEffect(useCallback(() => {
    (async () => {
      // Jadwal buatan sendiri
      try {
        const fresh = await refreshPlansFromBackend(uid);
        setPlans(fresh ?? await getPlans(uid));
      } catch { setPlans([]); }

      // Status selesai 4 program
      try {
        const done = await getDonePrograms(uid);
        setDoneSet(done);
        setWeeklyDone(done.size);
      } catch { /* abaikan */ }
    })();
  }, [uid]));

  function handleMulai(prog) {
    router.push({
      pathname: '/timer',
      params: {
        exercises:   JSON.stringify(prog.exercises),
        total_round: '3',
        rest_sec:    '45',
        program_id:  prog.id,
      },
    });
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

      {/* ── Header ── */}
      <Text style={s.title}>Jadwal</Text>
      <Text style={s.subtitle}>{weekLabel()}</Text>

      {/* ── Progress 4 program ── */}
      <View style={s.progressCard}>
        <View style={s.progressTop}>
          <Text style={s.progressLabel}>Target minggu ini</Text>
          <Text style={s.progressVal}>{weeklyDone} / 4 program</Text>
        </View>
        {/* 4 segmen garis */}
        <View style={s.segRow}>
          {WEEKLY_PROGRAMS.map((p) => (
            <View key={p.id} style={[s.seg, doneSet.has(p.id) && s.segDone]} />
          ))}
        </View>
        <Text style={s.progressSub}>
          {weeklyDone >= 4
            ? '🎉 Semua program minggu ini selesai!'
            : `Selesaikan ${4 - weeklyDone} program lagi`}
        </Text>
      </View>

      {/* ── 4 Program Card ── */}
      <View style={s.sectionRow}>
        <Text style={s.sectionTitle}>4 Program minggu ini</Text>
        <Pressable onPress={() => router.push('/weekly-programs')}>
          <Text style={s.sectionBadge}>Lihat detail →</Text>
        </Pressable>
      </View>
      <Text style={s.sectionSub}>
        Selesaikan ke-4 program ini kapan saja dalam minggu ini.
        Program hari ini bisa dilanjut ke program berikutnya.
      </Text>

      {WEEKLY_PROGRAMS.map((prog, index) => {
        const done = doneSet.has(prog.id);
        // Program berikutnya yang belum selesai (untuk "Lanjut")
        const isNext = !done && WEEKLY_PROGRAMS.slice(0, index).every((p) => doneSet.has(p.id));

        return (
          <View key={prog.id} style={[s.progCard, done && s.progCardDone]}>
            {/* Nomor + ikon */}
            <View style={[s.progNumBox, { backgroundColor: done ? MINT : prog.color }]}>
              {done
                ? <Ionicons name="checkmark" size={20} color={WHITE} />
                : <Text style={[s.progNum, { color: MINT }]}>{index + 1}</Text>}
            </View>

            {/* Konten */}
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={s.progTitleRow}>
                <Text style={[s.progTitle, done && { color: MINT_D }]}>{prog.title}</Text>
                {done && (
                  <View style={s.doneBadge}>
                    <Ionicons name="checkmark-circle" size={13} color={MINT_D} />
                    <Text style={s.doneBadgeTxt}>Selesai</Text>
                  </View>
                )}
              </View>
              <Text style={s.progSub}>{prog.sub}</Text>

              {/* Daftar gerakan */}
              <View style={s.gerakanList}>
                {prog.exercises.map((ex, ei) => (
                  <View key={ei} style={s.gerakanItem}>
                    <View style={[s.gerakanDot, done && { backgroundColor: MINT }]} />
                    <Text style={s.gerakanTxt} numberOfLines={1}>
                      {ex.nama} — {ex.durasi > 0 ? `${ex.durasi} dtk` : `${ex.reps} rep`}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Footer: durasi + tombol */}
              <View style={s.progFooter}>
                <View style={s.durasiPill}>
                  <Ionicons name="time-outline" size={12} color={MUTED} />
                  <Text style={s.durasiTxt}>{prog.durasi}</Text>
                </View>
                <View style={s.durasiPill}>
                  <Ionicons name="refresh-outline" size={12} color={MUTED} />
                  <Text style={s.durasiTxt}>3 putaran</Text>
                </View>

                {done ? (
                  /* Sudah selesai — bisa ulangi */
                  <Pressable style={s.ulangBtn} onPress={() => handleMulai(prog)}>
                    <Ionicons name="refresh" size={13} color={MINT} />
                    <Text style={s.ulangBtnTxt}>Ulangi</Text>
                  </Pressable>
                ) : (
                  /* Belum selesai — mulai */
                  <Pressable style={s.mulaiBtn} onPress={() => handleMulai(prog)}>
                    <Ionicons name="play" size={13} color={WHITE} />
                    <Text style={s.mulaiBtnTxt}>
                      {isNext ? 'Lanjut ▶' : 'Mulai'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        );
      })}

      {/* ── Jadwal Buatan Sendiri ── */}
      <View style={[s.sectionRow, { marginTop: 24 }]}>
        <Text style={s.sectionTitle}>Jadwal buatan sendiri</Text>
        <Pressable onPress={() => router.push('/plan/create')}>
          <Text style={s.addBtn}>+ Buat</Text>
        </Pressable>
      </View>

      {plans.length === 0 ? (
        <View style={s.emptyBox}>
          <Ionicons name="calendar-outline" size={36} color={BORDER} />
          <Text style={s.emptyTitle}>Belum ada jadwal buatan</Text>
          <Text style={s.emptySub}>Susun jadwal latihan sesuai kebutuhanmu.</Text>
          <Pressable style={s.emptyBtn} onPress={() => router.push('/plan/create')}>
            <Text style={s.emptyBtnTxt}>+ Buat Jadwal Baru</Text>
          </Pressable>
        </View>
      ) : (
        plans.map((p) => (
          <Pressable key={p.id} style={s.planCard} onPress={() => router.push(`/plan/${p.id}`)}>
            <View style={s.planIconBox}>
              <Ionicons name="calendar-outline" size={18} color={MINT} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.planName}>{p.nama_plan}</Text>
              <Text style={s.planMeta}>
                {namaHariTanggal(p.tanggal)} • {p.exercises?.length || p.jumlah_latihan || 0} gerakan
              </Text>
              {p.catatan ? <Text style={s.planCatatan} numberOfLines={1}>{p.catatan}</Text> : null}
            </View>
            <Ionicons name="chevron-forward" size={18} color={MUTED} />
          </Pressable>
        ))
      )}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

// ── StyleSheet ────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: BG },
  scroll: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 48 },

  title:    { fontSize: 28, fontWeight: 'bold', color: TEXT, marginBottom: 2 },
  subtitle: { fontSize: 13, color: MUTED, marginBottom: 16 },

  // Progress card
  progressCard: {
    backgroundColor: WHITE, borderRadius: 16,
    padding: 16, marginBottom: 20,
    borderWidth: 1, borderColor: BORDER,
  },
  progressTop:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  progressLabel:{ fontSize: 14, fontWeight: '700', color: TEXT },
  progressVal:  { fontSize: 14, fontWeight: 'bold', color: MINT },
  // 4 segmen garis
  segRow: { flexDirection: 'row', marginBottom: 10 },
  seg:    { flex: 1, height: 6, borderRadius: 3, backgroundColor: BORDER, marginRight: 5 },
  segDone:{ backgroundColor: MINT },
  progressSub: { fontSize: 13, color: MUTED },

  // Section header
  sectionRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: TEXT },
  sectionBadge: { fontSize: 13, color: MINT, fontWeight: '600' },
  sectionSub:   { fontSize: 12, color: MUTED, marginBottom: 14, lineHeight: 18 },
  addBtn:       { fontSize: 14, color: MINT, fontWeight: '700' },

  // Program card
  progCard: {
    flexDirection: 'row', backgroundColor: WHITE,
    borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    padding: 14, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  progCardDone: { borderColor: MINT_L, backgroundColor: '#FAFFFE' },
  progNumBox: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  progNum: { fontSize: 18, fontWeight: 'bold' },

  progTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  progTitle:    { fontSize: 15, fontWeight: 'bold', color: TEXT, flex: 1 },
  doneBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_L, borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3, marginLeft: 6,
  },
  doneBadgeTxt: { fontSize: 11, fontWeight: '700', color: MINT_D, marginLeft: 3 },
  progSub: { fontSize: 12, color: MUTED, marginBottom: 10 },

  gerakanList: { marginBottom: 10 },
  gerakanItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  gerakanDot:  { width: 5, height: 5, borderRadius: 3, backgroundColor: BORDER, marginRight: 7 },
  gerakanTxt:  { fontSize: 12, color: MUTED, flex: 1 },

  progFooter:  { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  durasiPill:  { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  durasiTxt:   { fontSize: 11, color: MUTED, marginLeft: 3 },
  mulaiBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT, borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 6, marginLeft: 'auto',
  },
  mulaiBtnTxt: { fontSize: 12, fontWeight: '700', color: WHITE, marginLeft: 4 },
  ulangBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_LL, borderWidth: 1, borderColor: MINT_L,
    borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginLeft: 'auto',
  },
  ulangBtnTxt: { fontSize: 12, fontWeight: '700', color: MINT, marginLeft: 4 },

  // Empty state
  emptyBox: {
    backgroundColor: WHITE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER,
    padding: 24, alignItems: 'center', marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: TEXT, marginTop: 10 },
  emptySub:   { fontSize: 13, color: MUTED, marginTop: 4, textAlign: 'center' },
  emptyBtn: { marginTop: 14, backgroundColor: MINT, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  emptyBtnTxt: { color: WHITE, fontWeight: '700', fontSize: 14 },

  // Plan buatan sendiri
  planCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: WHITE, borderRadius: 14,
    borderWidth: 1, borderColor: BORDER,
    padding: 14, marginBottom: 10,
  },
  planIconBox: { width: 40, height: 40, borderRadius: 10, backgroundColor: MINT_LL, alignItems: 'center', justifyContent: 'center' },
  planName:    { fontSize: 15, fontWeight: '700', color: TEXT },
  planMeta:    { fontSize: 12, color: MUTED, marginTop: 2 },
  planCatatan: { fontSize: 12, color: MUTED, marginTop: 2, fontStyle: 'italic' },
});
