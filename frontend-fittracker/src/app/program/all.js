import { useState, useCallback } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { getCustomPrograms, deleteCustomProgram } from '../../localStore';

// ── Aset gambar ───────────────────────────────────────────────────────────────
let IMG = null;
try { IMG = require('../../../assets/olahraga.jpg'); } catch {}

// ── 9 Program bawaan (sinkron dengan database) ───────────────────────────────
const BUILTIN_PROGRAMS = [
  { id: '1', judul: 'Kuat dari Rumah',                   kategori: 'Kekuatan',  meta: '20 menit • Rendah'   },
  { id: '2', judul: 'Kardio Tanpa Alat',                 kategori: 'Kardio',    meta: '15 menit • Menengah' },
  { id: '3', judul: 'Yoga Pagi',                         kategori: 'Yoga',      meta: '20 menit • Rendah'   },
  { id: '4', judul: 'Upper Body Blast',                  kategori: 'Kekuatan',  meta: '25 menit • Menengah' },
  { id: '5', judul: 'Program Fondasi & Kekuatan Dasar',  kategori: 'Kekuatan',  meta: '20 menit • Rendah'   },
  { id: '6', judul: 'Program Inti & Kestabilan Samping', kategori: 'Kekuatan',  meta: '15 menit • Menengah' },
  { id: '7', judul: 'Program Kaki & Pinggul',            kategori: 'Kekuatan',  meta: '20 menit • Rendah'   },
  { id: '8', judul: 'Program Kardio Intensitas Tinggi',  kategori: 'Kardio',    meta: '15 menit • Menengah' },
  { id: '9', judul: 'Full Body Circuit',                 kategori: 'Full Body', meta: '25 menit • Lanjutan' },
];

const KAT_COLOR = {
  'Kekuatan':  { bg: '#D1FAE5', text: '#065F46' },
  'Kardio':    { bg: '#DBEAFE', text: '#1E40AF' },
  'Yoga':      { bg: '#F3E8FF', text: '#6B21A8' },
  'Full Body': { bg: '#FCE7F3', text: '#9D174D' },
};

const MINT    = '#10B981';
const MINT_D  = '#059669';
const MINT_L  = '#D1FAE5';
const MINT_LL = '#ECFDF5';
const TEXT    = '#111827';
const MUTED   = '#6B7280';
const BORDER  = '#E5E7EB';
const BG      = '#F9FAFB';
const WHITE   = '#FFFFFF';

// ═══════════════════════════════════════════════════════════════════════════════
export default function AllProgramsScreen() {
  const { user }  = useAuth();
  const uid       = user?.id_user;
  const [customProgs, setCustomProgs] = useState([]);

  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const list = await getCustomPrograms(uid);
        setCustomProgs(list);
      } catch { /* abaikan */ }
    })();
  }, [uid]));

  async function handleDelete(id) {
    try {
      await deleteCustomProgram(uid, id);
      setCustomProgs((prev) => prev.filter((p) => p.id !== id));
    } catch { /* abaikan */ }
  }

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

  const total = customProgs.length + BUILTIN_PROGRAMS.length;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* ── Header ── */}
      <View style={s.header}>
        <Pressable style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={TEXT} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.title}>Semua Program</Text>
          <Text style={s.subtitle}>{total} program tersedia</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Program Buatanmu ── */}
        {customProgs.length > 0 && (
          <>
            <View style={s.sectionRow}>
              <Text style={s.sectionTitle}>✨ Program buatanmu</Text>
              <Text style={s.sectionCount}>{customProgs.length} program</Text>
            </View>

            {customProgs.map((cp) => (
              <View key={cp.id} style={s.customCard}>
                {/* Info */}
                <View style={s.customLeft}>
                  <View style={s.customIconBox}>
                    <Ionicons name="options-outline" size={22} color={MINT} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={s.customTitle}>{cp.title}</Text>
                      <View style={s.customBadge}>
                        <Text style={s.customBadgeTxt}>Buatanmu</Text>
                      </View>
                    </View>
                    <Text style={s.customSub}>{cp.sub}</Text>
                    <Text style={s.customDate}>
                      {cp.createdAt ? new Date(cp.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                    </Text>
                  </View>
                </View>

                {/* Daftar gerakan mini */}
                <View style={s.gerakanList}>
                  {(cp.exercises || []).slice(0, 4).map((ex, i) => (
                    <View key={i} style={s.gerakanItem}>
                      <View style={s.gerakanDot} />
                      <Text style={s.gerakanTxt} numberOfLines={1}>
                        {ex.nama} — {ex.durasi > 0 ? `${ex.durasi} dtk` : `${ex.reps} rep`}
                      </Text>
                    </View>
                  ))}
                  {(cp.exercises || []).length > 4 && (
                    <Text style={s.gerakanMore}>+{cp.exercises.length - 4} gerakan lainnya</Text>
                  )}
                </View>

                {/* Tombol aksi */}
                <View style={s.customActions}>
                  <Pressable style={s.mulaiBtn} onPress={() => handleMulai(cp)}>
                    <Ionicons name="play" size={14} color={WHITE} style={{ marginRight: 6 }} />
                    <Text style={s.mulaiBtnTxt}>Mulai</Text>
                  </Pressable>
                  <Pressable
                    style={s.hapusBtn}
                    onPress={() => handleDelete(cp.id)}
                  >
                    <Ionicons name="trash-outline" size={14} color="#EF4444" />
                    <Text style={s.hapusBtnTxt}>Hapus</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </>
        )}

        {/* ── Program Bawaan ── */}
        <View style={[s.sectionRow, customProgs.length > 0 && { marginTop: 24 }]}>
          <Text style={s.sectionTitle}>Program bawaan</Text>
          <Text style={s.sectionCount}>{BUILTIN_PROGRAMS.length} program</Text>
        </View>

        {BUILTIN_PROGRAMS.map((p) => {
          const kc = KAT_COLOR[p.kategori] || { bg: MINT_LL, text: MINT_D };
          return (
            <Pressable
              key={p.id}
              style={s.builtinCard}
              onPress={() => router.push({ pathname: `/program/${p.id}`, params: { id: p.id } })}
            >
              {/* Gambar */}
              <View style={s.builtinImgWrap}>
                {IMG
                  ? <Image source={IMG} style={s.builtinImg} resizeMode="cover" />
                  : <View style={[s.builtinImg, { backgroundColor: MINT_L }]} />}
              </View>
              {/* Info */}
              <View style={s.builtinInfo}>
                <View style={[s.katBadge, { backgroundColor: kc.bg }]}>
                  <Text style={[s.katBadgeTxt, { color: kc.text }]}>{p.kategori}</Text>
                </View>
                <Text style={s.builtinTitle}>{p.judul}</Text>
                <Text style={s.builtinMeta}>{p.meta}</Text>
                <View style={s.offlineRow}>
                  <Ionicons name="cloud-download-outline" size={11} color={MINT} />
                  <Text style={s.offlineTxt}>Tersedia offline</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={MUTED} />
            </Pressable>
          );
        })}

        {/* CTA buat program baru */}
        <Pressable style={s.ctaCard} onPress={() => router.push('/plan/create')}>
          <View style={s.ctaIcon}>
            <Ionicons name="add" size={24} color={MINT} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={s.ctaTitle}>Buat program baru</Text>
            <Text style={s.ctaSub}>Susun gerakan sesuai kebutuhanmu sendiri.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={MINT} />
        </Pressable>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── StyleSheet ────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: WHITE, borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: BG, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: BORDER,
  },
  title:    { fontSize: 18, fontWeight: 'bold', color: TEXT },
  subtitle: { fontSize: 12, color: MUTED, marginTop: 1 },

  scroll: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48 },

  sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle:{ fontSize: 16, fontWeight: 'bold', color: TEXT },
  sectionCount:{ fontSize: 13, color: MINT, fontWeight: '600' },

  // Custom program card
  customCard: {
    backgroundColor: '#F0FDF4', borderRadius: 16,
    borderWidth: 1.5, borderColor: '#A7F3D0',
    padding: 14, marginBottom: 12,
  },
  customLeft:   { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  customIconBox:{ width: 42, height: 42, borderRadius: 12, backgroundColor: MINT_L, alignItems: 'center', justifyContent: 'center' },
  customTitle:  { fontSize: 15, fontWeight: 'bold', color: TEXT },
  customBadge:  { backgroundColor: MINT_L, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginLeft: 6 },
  customBadgeTxt:{ fontSize: 10, fontWeight: '700', color: MINT_D },
  customSub:    { fontSize: 12, color: MUTED, marginTop: 2 },
  customDate:   { fontSize: 11, color: MUTED, marginTop: 2 },

  gerakanList:  { marginBottom: 12 },
  gerakanItem:  { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  gerakanDot:   { width: 5, height: 5, borderRadius: 3, backgroundColor: MINT, marginRight: 7 },
  gerakanTxt:   { fontSize: 12, color: MUTED, flex: 1 },
  gerakanMore:  { fontSize: 12, color: MINT, fontWeight: '600', marginTop: 2 },

  customActions:{ flexDirection: 'row' },
  mulaiBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: MINT, borderRadius: 10, height: 38, marginRight: 8,
  },
  mulaiBtnTxt: { fontSize: 13, fontWeight: '700', color: WHITE },
  hapusBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FEE2E2', borderRadius: 10, height: 38, paddingHorizontal: 14,
    borderWidth: 1, borderColor: '#FCA5A5',
  },
  hapusBtnTxt: { fontSize: 13, fontWeight: '700', color: '#EF4444', marginLeft: 4 },

  // Builtin program card
  builtinCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: WHITE, borderRadius: 14,
    borderWidth: 1, borderColor: BORDER,
    padding: 12, marginBottom: 10,
  },
  builtinImgWrap:{ width: 70, height: 70, borderRadius: 10, overflow: 'hidden' },
  builtinImg:    { width: '100%', height: '100%' },
  builtinInfo:   { flex: 1, marginLeft: 12 },
  katBadge:      { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 4 },
  katBadgeTxt:   { fontSize: 10, fontWeight: '700' },
  builtinTitle:  { fontSize: 14, fontWeight: 'bold', color: TEXT, marginBottom: 2 },
  builtinMeta:   { fontSize: 12, color: MUTED, marginBottom: 4 },
  offlineRow:    { flexDirection: 'row', alignItems: 'center' },
  offlineTxt:    { fontSize: 11, color: MINT, marginLeft: 3, fontWeight: '500' },

  // CTA card
  ctaCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_LL, borderRadius: 14,
    borderWidth: 1.5, borderColor: MINT_L,
    padding: 14, marginTop: 16,
  },
  ctaIcon:  { width: 44, height: 44, borderRadius: 12, backgroundColor: MINT_L, alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { fontSize: 15, fontWeight: 'bold', color: '#065F46' },
  ctaSub:   { fontSize: 12, color: MINT_D, marginTop: 2 },
});
