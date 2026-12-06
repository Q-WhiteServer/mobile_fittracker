/**
 * weekly-programs.js
 * Halaman daftar 4 program latihan minggu ini.
 * Bisa diakses dari beranda (tombol "Lihat semua program")
 * maupun dari tab Jadwal.
 */
import { useState, useCallback } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { getDonePrograms } from '../localStore';
import { WEEKLY_PROGRAMS } from '../weeklyPrograms';

const W = Dimensions.get('window').width;

// ── GIF mapping ───────────────────────────────────────────────────────────────
const EXERCISE_ASSETS = {
  'plank':             require('../../assets/plank.png'),
  'sit up':            require('../../assets/sit-up.gif'),
  'russian twist':     require('../../assets/russian-twist.gif'),
  'mountain climber':  require('../../assets/mountain-climber.gif'),
  'glute bridge':      require('../../assets/glute-bridge.gif'),
  'side plank':        require('../../assets/side-plank.png'),
  'jumping jack':      require('../../assets/jumping-jack.gif'),
  'high knees':        require('../../assets/high-knee.gif'),
  'burpee':            require('../../assets/burpee.gif'),
  'squat':             require('../../assets/squat.gif'),
  'push up':           require('../../assets/pushup.gif'),
  'lunges':            require('../../assets/lunge.gif'),
  'pull up':           require('../../assets/pull-up.gif'),
};

function getAsset(nama) {
  if (!nama) return null;
  const key = nama.toLowerCase().trim();
  if (EXERCISE_ASSETS[key]) return EXERCISE_ASSETS[key];
  for (const k of Object.keys(EXERCISE_ASSETS)) {
    if (key.includes(k) || k.includes(key)) return EXERCISE_ASSETS[k];
  }
  return null;
}

// ── Palet ─────────────────────────────────────────────────────────────────────
const MINT    = '#10B981';
const MINT_D  = '#059669';
const MINT_L  = '#D1FAE5';
const MINT_LL = '#ECFDF5';
const TEXT    = '#111827';
const MUTED   = '#6B7280';
const BORDER  = '#E5E7EB';
const BG      = '#F9FAFB';
const WHITE   = '#FFFFFF';

// ── Warna per program ─────────────────────────────────────────────────────────
const PROG_COLORS = ['#ECFDF5','#EFF6FF','#FEF9C3','#F5F3FF'];
const PROG_ICON_COLORS = [MINT,'#3B82F6','#CA8A04','#8B5CF6'];

// ═══════════════════════════════════════════════════════════════════════════════
export default function WeeklyProgramsScreen() {
  const { user }  = useAuth();
  const uid       = user?.id_user;
  const [doneSet, setDoneSet] = useState(new Set());
  const [expanded, setExpanded] = useState(null); // id program yang di-expand

  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const done = await getDonePrograms(uid);
        setDoneSet(new Set(done));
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

  const weeklyDone = doneSet.size;

  // Hitung label minggu
  const now = new Date();
  const dow = now.getDay();
  const mon = new Date(now); mon.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  const BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const weekStr = `${mon.getDate()} ${BLN[mon.getMonth()]} – ${sun.getDate()} ${BLN[sun.getMonth()]} ${sun.getFullYear()}`;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* ── Header ── */}
      <View style={s.header}>
        <Pressable style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={TEXT} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.title}>Program Minggu Ini</Text>
          <Text style={s.subtitle}>{weekStr}</Text>
        </View>
        <View style={s.badgeCount}>
          <Text style={s.badgeCountTxt}>{weeklyDone}/4</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Progress bar ── */}
        <View style={s.progressCard}>
          <View style={s.progressTop}>
            <Text style={s.progressLabel}>Progress minggu ini</Text>
            <Text style={s.progressVal}>{weeklyDone} dari 4 program selesai</Text>
          </View>
          <View style={s.segRow}>
            {WEEKLY_PROGRAMS.map((p) => (
              <View key={p.id} style={[s.seg, doneSet.has(p.id) && s.segDone]} />
            ))}
          </View>
          <Text style={s.progressSub}>
            {weeklyDone >= 4
              ? '🎉 Semua program minggu ini sudah selesai!'
              : `Selesaikan ${4 - weeklyDone} program lagi untuk capai target`}
          </Text>
        </View>

        {/* ── Info ── */}
        <View style={s.infoBanner}>
          <Ionicons name="information-circle-outline" size={16} color={MINT} />
          <Text style={s.infoTxt}>
            Selesaikan ke-4 program kapan saja dalam minggu ini.
            Ketuk program untuk melihat detail gerakan.
          </Text>
        </View>

        {/* ── 4 Program cards ── */}
        {WEEKLY_PROGRAMS.map((prog, index) => {
          const done    = doneSet.has(prog.id);
          const isOpen  = expanded === prog.id;
          const bgColor = PROG_COLORS[index % PROG_COLORS.length];
          const icColor = PROG_ICON_COLORS[index % PROG_ICON_COLORS.length];

          return (
            <View key={prog.id} style={[s.progCard, done && s.progCardDone]}>

              {/* ── Header card — tap untuk expand ── */}
              <Pressable style={s.progHeader} onPress={() => setExpanded(isOpen ? null : prog.id)}>
                {/* Nomor + ikon */}
                <View style={[s.progNumBox, { backgroundColor: done ? MINT : bgColor }]}>
                  {done
                    ? <Ionicons name="checkmark" size={20} color={WHITE} />
                    : <Text style={[s.progNum, { color: icColor }]}>{index + 1}</Text>}
                </View>

                {/* Info */}
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={s.progTitleRow}>
                    <Text style={[s.progTitle, done && { color: MINT_D }]} numberOfLines={1}>
                      {prog.title}
                    </Text>
                    {done && (
                      <View style={s.donePill}>
                        <Ionicons name="checkmark-circle" size={12} color={MINT_D} />
                        <Text style={s.donePillTxt}>Selesai</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.progSub} numberOfLines={1}>{prog.sub}</Text>
                  <View style={s.progMetaRow}>
                    <Ionicons name="time-outline" size={12} color={MUTED} />
                    <Text style={s.progMetaTxt}>{prog.durasi}</Text>
                    <Ionicons name="refresh-outline" size={12} color={MUTED} style={{ marginLeft: 10 }} />
                    <Text style={s.progMetaTxt}>3 putaran</Text>
                    <Ionicons name="fitness-outline" size={12} color={MUTED} style={{ marginLeft: 10 }} />
                    <Text style={s.progMetaTxt}>{prog.exercises.length} gerakan</Text>
                  </View>
                </View>

                {/* Chevron expand */}
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={MUTED}
                />
              </Pressable>

              {/* ── Detail gerakan (expand) ── */}
              {isOpen && (
                <View style={s.progDetail}>
                  <View style={s.detailDivider} />
                  <Text style={s.detailLabel}>Daftar gerakan:</Text>

                  {prog.exercises.map((ex, ei) => {
                    const asset = getAsset(ex.nama);
                    return (
                      <View key={ei} style={s.exRow}>
                        {/* GIF/PNG animasi */}
                        <View style={s.exThumbBox}>
                          {asset ? (
                            <Image
                              source={asset}
                              style={s.exThumb}
                              contentFit="cover"
                              autoplay
                              cachePolicy="memory-disk"
                            />
                          ) : (
                            <View style={[s.exThumb, { backgroundColor: MINT_LL, alignItems: 'center', justifyContent: 'center' }]}>
                              <Ionicons name="fitness-outline" size={18} color={MINT} />
                            </View>
                          )}
                        </View>
                        {/* Nama + target */}
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={s.exName}>{ei + 1}. {ex.nama}</Text>
                          <Text style={s.exTarget}>
                            {ex.durasi > 0 ? `${ex.durasi} detik` : `${ex.reps} repetisi`}
                          </Text>
                        </View>
                        {/* Info icon */}
                        <Ionicons name="information-circle-outline" size={18} color={MUTED} />
                      </View>
                    );
                  })}

                  {/* Tombol mulai / ulangi */}
                  <Pressable
                    style={[s.mulaiBtn, done && s.ulangBtn]}
                    onPress={() => handleMulai(prog)}
                  >
                    <Ionicons
                      name={done ? 'refresh' : 'play'}
                      size={16}
                      color={done ? MINT : WHITE}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={[s.mulaiBtnTxt, done && s.ulangBtnTxt]}>
                      {done ? 'Ulangi program ini' : `Mulai ${prog.title}`}
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* ── Tombol cepat (collapsed) ── */}
              {!isOpen && (
                <View style={s.progFooter}>
                  <Pressable
                    style={[s.quickBtn, done && s.quickBtnDone]}
                    onPress={() => handleMulai(prog)}
                  >
                    <Ionicons
                      name={done ? 'refresh' : 'play'}
                      size={14}
                      color={done ? MINT : WHITE}
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[s.quickBtnTxt, done && s.quickBtnTxtDone]}>
                      {done ? 'Ulangi' : 'Mulai'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── StyleSheet ────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },
  scroll: { paddingHorizontal: 16, paddingBottom: 48 },

  // Header
  header:  { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: WHITE, borderBottomWidth: 1, borderBottomColor: BORDER },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: BORDER },
  title:   { fontSize: 18, fontWeight: 'bold', color: TEXT },
  subtitle:{ fontSize: 12, color: MUTED, marginTop: 1 },
  badgeCount: { backgroundColor: MINT_L, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: MINT_LL },
  badgeCountTxt: { fontSize: 14, fontWeight: 'bold', color: MINT_D },

  // Progress card
  progressCard: { backgroundColor: WHITE, borderRadius: 16, padding: 16, marginTop: 16, marginBottom: 12, borderWidth: 1, borderColor: BORDER },
  progressTop:  { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  progressLabel:{ fontSize: 14, fontWeight: '700', color: TEXT },
  progressVal:  { fontSize: 13, color: MINT, fontWeight: '600' },
  // 4 segmen garis
  segRow: { flexDirection: 'row', marginBottom: 10 },
  seg:    { flex: 1, height: 6, borderRadius: 3, backgroundColor: BORDER, marginRight: 5 },
  segDone:{ backgroundColor: MINT },
  progressSub:    { fontSize: 13, color: MUTED },

  // Info banner
  infoBanner: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: MINT_LL, borderRadius: 12, borderWidth: 1, borderColor: MINT_L, padding: 12, marginBottom: 16 },
  infoTxt:    { flex: 1, fontSize: 13, color: '#065F46', marginLeft: 8, lineHeight: 18 },

  // Program card
  progCard: {
    backgroundColor: WHITE, borderRadius: 16,
    borderWidth: 1, borderColor: BORDER,
    marginBottom: 12, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  progCardDone: { borderColor: MINT_L },

  // Header card
  progHeader:  { flexDirection: 'row', alignItems: 'center', padding: 14 },
  progNumBox:  { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  progNum:     { fontSize: 20, fontWeight: 'bold' },
  progTitleRow:{ flexDirection: 'row', alignItems: 'center' },
  progTitle:   { fontSize: 15, fontWeight: 'bold', color: TEXT, flex: 1 },
  donePill: { flexDirection: 'row', alignItems: 'center', backgroundColor: MINT_L, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, marginLeft: 6 },
  donePillTxt: { fontSize: 10, fontWeight: '700', color: MINT_D, marginLeft: 2 },
  progSub:     { fontSize: 12, color: MUTED, marginTop: 2 },
  progMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  progMetaTxt: { fontSize: 11, color: MUTED, marginLeft: 3 },

  // Footer tombol cepat
  progFooter: { paddingHorizontal: 14, paddingBottom: 12 },
  quickBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: MINT, borderRadius: 10, height: 40,
  },
  quickBtnDone: { backgroundColor: MINT_LL, borderWidth: 1.5, borderColor: MINT_L },
  quickBtnTxt:    { fontSize: 13, fontWeight: '700', color: WHITE },
  quickBtnTxtDone:{ fontSize: 13, fontWeight: '700', color: MINT },

  // Detail expand
  progDetail:   { paddingHorizontal: 14, paddingBottom: 14 },
  detailDivider:{ height: 1, backgroundColor: BORDER, marginBottom: 14 },
  detailLabel:  { fontSize: 13, fontWeight: '700', color: TEXT, marginBottom: 10 },

  // Baris gerakan
  exRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, backgroundColor: BG, borderRadius: 12, padding: 10 },
  exThumbBox: { width: 60, height: 60, borderRadius: 10, overflow: 'hidden', backgroundColor: MINT_LL },
  exThumb:    { width: 60, height: 60 },
  exName:     { fontSize: 14, fontWeight: '700', color: TEXT },
  exTarget:   { fontSize: 12, color: MUTED, marginTop: 3 },

  // Tombol mulai/ulangi di dalam expand
  mulaiBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: MINT, borderRadius: 12, height: 48, marginTop: 10,
  },
  ulangBtn: { backgroundColor: WHITE, borderWidth: 1.5, borderColor: MINT },
  mulaiBtnTxt:{ fontSize: 15, fontWeight: 'bold', color: WHITE },
  ulangBtnTxt:{ color: MINT },
});
