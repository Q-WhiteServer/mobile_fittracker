import { useState, useCallback } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Image, Dimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { getDonePrograms } from '../../localStore';
import { WEEKLY_PROGRAMS, todayProgram } from '../../weeklyPrograms';
import { colors } from '../../theme';

// ── Aset gambar ───────────────────────────────────────────────────────────────
let OLAHRAGA_IMG = null;
try { OLAHRAGA_IMG = require('../../../assets/olahraga.jpg'); } catch {}

// ── Konstanta ─────────────────────────────────────────────────────────────────
const HARI_ID    = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const HARI_SHORT = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const BULAN_ID   = ['Januari','Februari','Maret','April','Mei','Juni',
                    'Juli','Agustus','September','Oktober','November','Desember'];
const BULAN_SHORT= ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const TARGET = 4;

const SCREEN_W = Dimensions.get('window').width;
const CARD_W   = SCREEN_W - 56; // 16 padding kiri + 24 peek kartu berikutnya + 16 gap

// ── Helpers ───────────────────────────────────────────────────────────────────
function todayLabel() {
  const d = new Date();
  return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
}
function buildWeekDays() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dow = today.getDay();
  const off = dow === 0 ? -6 : 1 - dow;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + off + i);
    return { short: HARI_SHORT[d.getDay()], date: d.getDate(), month: d.getMonth(), year: d.getFullYear(), isToday: d.toDateString() === today.toDateString(), iso: d.toISOString().slice(0, 10) };
  });
}
function initials(name) {
  return (name || 'U').split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}

// ── Cari program aktif: program hari ini ATAU program berikutnya yang belum selesai
function getActiveProgram(doneSet) {
  const base = todayProgram(); // program sesuai hari
  if (!doneSet.has(base.id)) return { prog: base, isNext: false };
  // Program hari ini sudah selesai — cari yang belum selesai
  const next = WEEKLY_PROGRAMS.find((p) => !doneSet.has(p.id));
  if (next) return { prog: next, isNext: true };
  // Semua selesai — tetap tampilkan program hari ini
  return { prog: base, isNext: false, allDone: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function HomeScreen() {
  const { user }  = useAuth();
  const uid       = user?.id_user;

  const [doneSet,   setDoneSet]   = useState(new Set());
  const [weekDays]                = useState(() => buildWeekDays());
  const [activeDay, setActiveDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [carouselIdx, setCarouselIdx] = useState(0);

  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const done = await getDonePrograms(uid);
        setDoneSet(new Set(done));
      } catch { /* abaikan */ }
    })();
  }, [uid]));

  const { prog: program, isNext, allDone } = getActiveProgram(doneSet);
  // Hitung hanya program yang termasuk WEEKLY_PROGRAMS (max 4)
  const weeklyDoneIds = WEEKLY_PROGRAMS.filter(p => doneSet.has(p.id));
  const weeklyDone  = weeklyDoneIds.length;
  const progDone    = doneSet.has(program.id);
  const progressPct = Math.min(weeklyDone / TARGET, 1);
  const sisaLatihan = Math.max(TARGET - weeklyDone, 0);
  const namaDepan   = user?.nama_lengkap?.split(' ')[0] || 'Kamu';
  const ini         = initials(user?.nama_lengkap);
  const firstDay    = weekDays[0];
  const lastDay     = weekDays[6];
  const bulanLabel  = `${BULAN_ID[firstDay.month]} ${firstDay.year}`;
  const rangeLabel  = `${firstDay.date}–${lastDay.date} ${BULAN_SHORT[lastDay.month]}`;

  function handleMulai() {
    router.push({
      pathname: '/timer',
      params: {
        exercises:   JSON.stringify(program.exercises),
        total_round: '3',
        rest_sec:    '45',
        program_id:  program.id,
      },
    });
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

      {/* ── Header ── */}
      <View style={s.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.dateText}>{todayLabel()}</Text>
          <Text style={s.greetText}>Halo, {namaDepan}. Siap bergerak?</Text>
        </View>
        <Pressable style={s.avatar} onPress={() => router.push('/(tabs)/profile')}>
          <Text style={s.avatarTxt}>{ini}</Text>
        </Pressable>
      </View>
      <Text style={s.pageTitle}>Latihan</Text>

      {/* ── Kalender ── */}
      <View style={s.calHeaderRow}>
        <Text style={s.calMonth}>{bulanLabel}</Text>
        <Text style={s.calRange}>{rangeLabel}</Text>
      </View>
      <View style={s.weekRow}>
        {weekDays.map((item) => {
          const isActive = item.iso === activeDay;
          return (
            <Pressable key={item.iso} style={[s.dayBox, isActive && s.dayBoxActive]} onPress={() => setActiveDay(item.iso)}>
              <Text style={[s.dayName, isActive && s.textWhite]}>{item.short}</Text>
              <Text style={[s.dayNum,  isActive && s.textWhite]}>{item.date}</Text>
              {item.isToday && <View style={[s.activeDot, { backgroundColor: isActive ? '#FFF' : colors.primary }]} />}
            </Pressable>
          );
        })}
      </View>

      {/* ── Target Mingguan ── */}
      <View style={s.targetCard}>
        <View style={s.targetRow}>
          <Text style={s.targetLabel}>Target mingguan</Text>
          <Text style={s.targetVal}>{weeklyDone} / {TARGET} program</Text>
        </View>
        {/* 4 segmen garis */}
        <View style={s.segRow}>
          {WEEKLY_PROGRAMS.map((p) => (
            <View
              key={p.id}
              style={[s.seg, doneSet.has(p.id) && s.segDone]}
            />
          ))}
        </View>
        <Text style={s.targetSub}>
          {allDone
            ? '🎉 Semua program minggu ini selesai!'
            : sisaLatihan === 1
              ? 'Satu program lagi untuk mencapai targetmu!'
              : `${sisaLatihan} program lagi untuk mencapai target`}
        </Text>
      </View>

      {/* ── Jadwal Hari Ini — Carousel 4 Program ── */}
      <View style={s.sectionRow}>
        <Text style={s.sectionTitle}>Jadwal hari ini</Text>
        <Pressable onPress={() => router.push('/weekly-programs')}>
          <Text style={s.linkGreen}>Lihat semua program</Text>
        </Pressable>
      </View>

      <View style={{ marginHorizontal: -20, overflow: 'visible' }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD_W + 12}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={{ paddingLeft: 16, paddingRight: 16 }}
        style={{ overflow: 'visible' }}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_W + 12));
          setCarouselIdx(Math.min(idx, WEEKLY_PROGRAMS.length - 1));
        }}
        scrollEventThrottle={16}
        nestedScrollEnabled
      >
        {WEEKLY_PROGRAMS.map((prog) => {
          const done = doneSet.has(prog.id);
          const isActive = prog.id === program.id;
          return (
            <View key={prog.id} style={[s.scheduleCard, { width: CARD_W, marginRight: 12 }]}>
              {/* Badge program aktif hari ini */}
              {isActive && (
                <View style={s.activeBadgeAbsolute}>
                  <Ionicons name="today-outline" size={12} color="#FFF" />
                  <Text style={s.activeBadgeTxt}>Hari ini</Text>
                </View>
              )}
              <View style={s.imgWrap}>
                {OLAHRAGA_IMG
                  ? <Image source={OLAHRAGA_IMG} style={s.scheduleImg} resizeMode="cover" />
                  : <View style={[s.scheduleImg, { backgroundColor: colors.primary, opacity: 0.8 }]} />}
                <View style={s.durationBadge}>
                  <Ionicons name="time-outline" size={13} color="#111827" />
                  <Text style={s.durationTxt}>{prog.durasi}</Text>
                </View>
                {done && (
                  <View style={s.doneBadge}>
                    <Ionicons name="checkmark-circle" size={14} color="#FFF" />
                    <Text style={s.doneBadgeTxt}>Selesai</Text>
                  </View>
                )}
              </View>

              <View style={s.scheduleBody}>
                <View style={s.scheduleMetaRow}>
                  <Text style={s.scheduleInfoTxt}>Latihan di rumah</Text>
                  <View style={s.offlinePill}>
                    <Ionicons name="cloud-download-outline" size={11} color="#059669" />
                    <Text style={s.offlineTxt}>Offline</Text>
                  </View>
                </View>
                <Text style={s.scheduleTitle}>{prog.title}</Text>
                <Text style={s.scheduleSub}>{prog.sub}</Text>

                <View style={s.gerakanList}>
                  {prog.exercises.slice(0, 4).map((ex, i) => (
                    <View key={i} style={s.gerakanItem}>
                      <View style={s.gerakanDot} />
                      <Text style={s.gerakanTxt} numberOfLines={1}>
                        {ex.nama} — {ex.durasi > 0 ? `${ex.durasi} dtk` : `${ex.reps} rep`}
                      </Text>
                    </View>
                  ))}
                  {prog.exercises.length > 4 && (
                    <Text style={s.gerakanMore}>+{prog.exercises.length - 4} gerakan lainnya</Text>
                  )}
                </View>

                {allDone ? (
                  <View style={s.doneBtn}>
                    <Ionicons name="trophy" size={16} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={s.startTxt}>Semua selesai minggu ini!</Text>
                  </View>
                ) : (
                  <Pressable
                    style={[s.startBtn, done && { backgroundColor: '#059669' }]}
                    onPress={() => router.push({
                      pathname: '/timer',
                      params: {
                        exercises:   JSON.stringify(prog.exercises),
                        total_round: '3',
                        rest_sec:    '45',
                        program_id:  prog.id,
                      },
                    })}
                  >
                    <Ionicons name={done ? 'refresh' : 'play'} size={16} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={s.startTxt}>{done ? 'Ulangi' : isActive ? 'Mulai latihan' : 'Mulai program ini'}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
      </View>

      {/* Dots indikator carousel — bisa di-tap */}
      <View style={s.rotasiRow}>
        {WEEKLY_PROGRAMS.map((p, i) => (
          <Pressable
            key={p.id}
            onPress={() => {
              carouselRef.current?.scrollToIndex({ index: i, animated: true });
              setCarouselIdx(i);
            }}
          >
            <View style={[
              s.rotasiDot,
              i === carouselIdx && s.rotasiDotActive,
              doneSet.has(p.id) && s.rotasiDotDone,
            ]} />
          </Pressable>
        ))}
      </View>
      <Text style={s.rotasiLabel}>Geser untuk lihat program lain • {carouselIdx + 1}/4</Text>

      {/* ── Sesuaikan Latihan ── */}
      <Pressable style={s.customCard} onPress={() => router.push('/plan/create')}>
        <View style={s.customLeft}>
          <View style={s.customIconBox}>
            <Ionicons name="options-outline" size={20} color={colors.primary} />
          </View>
          <View style={{ marginLeft: 12 }}>
            <Text style={s.customTitle}>Sesuaikan Latihan</Text>
            <Text style={s.customSub}>Susun program versimu sendiri.</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.primary} />
      </Pressable>

      {/* ── Pilihan Untukmu — 2 program dari catalog ── */}
      <View style={[s.sectionRow, { marginTop: 16 }]}>
        <Text style={s.sectionTitle}>Pilihan untukmu</Text>
        <Pressable onPress={() => router.push('/program/all')}>
          <Text style={s.linkGreen}>Lihat semua</Text>
        </Pressable>
      </View>
      {[
        { id: '1', title: 'Kuat dari Rumah',   sub: 'Kekuatan • Seluruh tubuh • 20 menit', icon: 'barbell-outline' },
        { id: '2', title: 'Kardio Tanpa Alat', sub: 'Kardio • Seluruh tubuh • 15 menit',   icon: 'walk-outline'    },
      ].map((prog) => (
        <Pressable
          key={prog.id}
          style={s.programCard}
          onPress={() => router.push({ pathname: `/program/${prog.id}`, params: { id: prog.id } })}
        >
          <View style={s.programIconBox}>
            <Ionicons name={prog.icon} size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={s.programTitle}>{prog.title}</Text>
            <Text style={s.programMeta}>{prog.sub}</Text>
            <View style={s.offlinePill}>
              <Ionicons name="cloud-download-outline" size={11} color="#059669" />
              <Text style={s.offlineTxt}>Tersedia offline</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </Pressable>
      ))}

    </ScrollView>
  );
}

// ── StyleSheet ────────────────────────────────────────────────────────────────
const PRIMARY    = colors.primary;
const PRIMARY_L  = '#D1FAE5';
const PRIMARY_LL = '#ECFDF5';

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#F9FAFB' },
  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48 },

  headerRow:  { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  dateText:   { fontSize: 12, color: '#6B7280' },
  greetText:  { fontSize: 15, fontWeight: '600', color: '#111827', marginTop: 2 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  avatarTxt:  { fontSize: 13, fontWeight: 'bold', color: '#FFF' },
  pageTitle:  { fontSize: 28, fontWeight: 'bold', color: '#111827', marginBottom: 10 },

  offlineBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FEF3C7', borderRadius: 10,
    borderWidth: 1, borderColor: '#FDE68A',
    paddingHorizontal: 12, paddingVertical: 8,
    marginBottom: 16,
  },
  offlineBannerTxt: { flex: 1, fontSize: 12, color: '#92400E', marginLeft: 8, lineHeight: 16 },

  calHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  calMonth:  { fontSize: 14, fontWeight: '700', color: '#111827' },
  calRange:  { fontSize: 12, color: '#6B7280' },
  weekRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  dayBox: { alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: '#FFFFFF', width: '13.2%' },
  dayBoxActive: { backgroundColor: PRIMARY },
  dayName:   { fontSize: 11, color: '#6B7280', marginBottom: 4 },
  dayNum:    { fontSize: 14, fontWeight: 'bold', color: '#111827' },
  textWhite: { color: '#FFFFFF' },
  activeDot: { width: 5, height: 5, borderRadius: 3, marginTop: 5 },

  // Target
  targetCard:  { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginBottom: 20, borderWidth: 1, borderColor: '#F3F4F6' },
  targetRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  targetLabel: { fontSize: 13, color: '#4B5563', fontWeight: '600' },
  targetVal:   { fontSize: 13, fontWeight: 'bold', color: PRIMARY },
  // 4 segmen garis
  segRow: { flexDirection: 'row', marginBottom: 10 },
  seg: {
    flex: 1, height: 6, borderRadius: 3,
    backgroundColor: '#E5E7EB',
    marginRight: 5,
  },
  segDone: { backgroundColor: PRIMARY },
  targetSub:   { fontSize: 12, color: '#6B7280' },

  sectionRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#111827' },
  linkGreen:    { fontSize: 13, color: PRIMARY, fontWeight: '600' },
  countBadge:   { fontSize: 12, color: '#059669', fontWeight: '600' },

  // Banner lanjut
  nextBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ECFDF5', borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#A7F3D0' },
  nextBannerTxt: { flex: 1, fontSize: 13, color: '#065F46', marginLeft: 8, fontWeight: '500' },

  // Schedule card
  scheduleCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden', marginBottom: 10 },
  activeBadgeAbsolute: {
    position: 'absolute', top: 0, left: 0, zIndex: 10,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.primary, borderBottomRightRadius: 10,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  activeBadgeTxt: { fontSize: 11, fontWeight: '700', color: '#FFF', marginLeft: 4 },
  imgWrap: { height: 150, position: 'relative', justifyContent: 'flex-end', padding: 10 },
  scheduleImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  durationBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, alignSelf: 'flex-start' },
  durationTxt:   { fontSize: 12, fontWeight: 'bold', color: '#111827', marginLeft: 4 },
  doneBadge: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: '#059669', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  doneBadgeTxt:  { fontSize: 11, fontWeight: '700', color: '#FFF', marginLeft: 4 },
  scheduleBody:  { padding: 14 },
  scheduleMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  scheduleInfoTxt: { fontSize: 12, color: '#6B7280' },
  offlinePill:   { flexDirection: 'row', alignItems: 'center' },
  offlineTxt:    { fontSize: 11, color: '#059669', marginLeft: 3, fontWeight: '500' },
  scheduleTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827', marginBottom: 2 },
  scheduleSub:   { fontSize: 13, color: '#6B7280', marginBottom: 10 },
  gerakanList:   { marginBottom: 14 },
  gerakanItem:   { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  gerakanDot:    { width: 6, height: 6, borderRadius: 3, backgroundColor: PRIMARY, marginRight: 8 },
  gerakanTxt:    { fontSize: 12, color: '#4B5563', flex: 1 },
  gerakanMore:   { fontSize: 12, color: PRIMARY, fontWeight: '600', marginTop: 2 },
  startBtn: { flexDirection: 'row', backgroundColor: PRIMARY, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  doneBtn:  { flexDirection: 'row', backgroundColor: '#059669', height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  startTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: 'bold' },

  // Dots rotasi
  rotasiRow:      { flexDirection: 'row', justifyContent: 'center', marginBottom: 4 },
  rotasiDot:      { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5E7EB', marginHorizontal: 3 },
  rotasiDotActive:{ backgroundColor: PRIMARY, width: 20 },
  rotasiDotDone:  { backgroundColor: '#059669' },
  rotasiLabel:    { fontSize: 11, color: '#9CA3AF', textAlign: 'center', marginBottom: 20 },

  customCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderColor: '#A7F3D0', backgroundColor: PRIMARY_LL, borderRadius: 16, padding: 14, marginBottom: 24 },
  customLeft: { flexDirection: 'row', alignItems: 'center' },
  customIconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY_L, alignItems: 'center', justifyContent: 'center' },
  customTitle:{ fontSize: 15, fontWeight: 'bold', color: '#065F46' },
  customSub:  { fontSize: 12, color: '#047857', marginTop: 2 },

  programCard:   { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 16, padding: 14, marginBottom: 12, backgroundColor: '#FFFFFF' },
  programIconBox:{ width: 44, height: 44, borderRadius: 12, backgroundColor: PRIMARY_LL, alignItems: 'center', justifyContent: 'center' },
  programTitle:  { fontSize: 15, fontWeight: 'bold', color: '#111827' },
  programMeta:   { fontSize: 12, color: '#6B7280', marginTop: 2, marginBottom: 4 },
});
