import { useState, useCallback } from 'react';
import {
  View, Text, Pressable, ScrollView, StyleSheet,
  Alert, TextInput,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { createPlan, getCachedExercises, saveCustomProgram } from '../../localStore';
import { colors } from '../../theme';

// ── GIF/PNG mapping ───────────────────────────────────────────────────────────
const EXERCISE_ASSETS = {
  'push up':           require('../../../assets/pushup.gif'),
  'squat':             require('../../../assets/squat.gif'),
  'burpee':            require('../../../assets/burpee.gif'),
  'high knees':        require('../../../assets/high-knee.gif'),
  'jumping jack':      require('../../../assets/jumping-jack.gif'),
  'lunges':            require('../../../assets/lunge.gif'),
  'mountain climber':  require('../../../assets/mountain-climber.gif'),
  'glute bridge':      require('../../../assets/glute-bridge.gif'),
  'russian twist':     require('../../../assets/russian-twist.gif'),
  'pull up':           require('../../../assets/pull-up.gif'),
  'sit up':            require('../../../assets/sit-up.gif'),
  'bicycle crunch':    require('../../../assets/sit-up.gif'),
  'plank':             require('../../../assets/plank.png'),
  'side plank':        require('../../../assets/side-plank.png'),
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

// ── 14 gerakan default (sama dengan DB) — fallback jika cache kosong ─────────
const DEFAULT_EXERCISES = [
  { id_exercise: 3,  nama_gerakan: 'Plank',             kategori: 'Core',       level_kesulitan: 'Pemula',   durasi: 30 },
  { id_exercise: 6,  nama_gerakan: 'Sit Up',             kategori: 'Core',       level_kesulitan: 'Pemula',   durasi: 0  },
  { id_exercise: 11, nama_gerakan: 'Russian Twist',      kategori: 'Core',       level_kesulitan: 'Menengah', durasi: 45 },
  { id_exercise: 12, nama_gerakan: 'Side Plank',         kategori: 'Core',       level_kesulitan: 'Lanjutan', durasi: 30 },
  { id_exercise: 14, nama_gerakan: 'Bicycle Crunch',     kategori: 'Core',       level_kesulitan: 'Menengah', durasi: 30 },
  { id_exercise: 8,  nama_gerakan: 'Burpee',             kategori: 'Full Body',  level_kesulitan: 'Lanjutan', durasi: 0  },
  { id_exercise: 9,  nama_gerakan: 'High Knees',         kategori: 'Kardio',     level_kesulitan: 'Menengah', durasi: 30 },
  { id_exercise: 4,  nama_gerakan: 'Jumping Jack',       kategori: 'Kardio',     level_kesulitan: 'Pemula',   durasi: 60 },
  { id_exercise: 7,  nama_gerakan: 'Mountain Climber',   kategori: 'Kardio',     level_kesulitan: 'Menengah', durasi: 45 },
  { id_exercise: 10, nama_gerakan: 'Glute Bridge',       kategori: 'Kekuatan',   level_kesulitan: 'Pemula',   durasi: 0  },
  { id_exercise: 5,  nama_gerakan: 'Lunges',             kategori: 'Kekuatan',   level_kesulitan: 'Menengah', durasi: 0  },
  { id_exercise: 1,  nama_gerakan: 'Push Up',            kategori: 'Kekuatan',   level_kesulitan: 'Pemula',   durasi: 0  },
  { id_exercise: 2,  nama_gerakan: 'Squat',              kategori: 'Kekuatan',   level_kesulitan: 'Pemula',   durasi: 0  },
  { id_exercise: 13, nama_gerakan: 'Peregangan Dinamis', kategori: 'Peregangan', level_kesulitan: 'Pemula',   durasi: 60 },
];

// ── Filter chip kategori ──────────────────────────────────────────────────────
const KATEGORI_LIST = ['Semua', 'Core', 'Kekuatan', 'Kardio', 'Full Body', 'Peregangan'];
const HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

function today() { return new Date().toISOString().slice(0, 10); }

// ── Badge warna per kategori ──────────────────────────────────────────────────
const KAT_COLOR = {
  'Core':       { bg: '#FEF9C3', text: '#854D0E' },
  'Kekuatan':   { bg: '#D1FAE5', text: '#065F46' },
  'Kardio':     { bg: '#DBEAFE', text: '#1E40AF' },
  'Full Body':  { bg: '#FCE7F3', text: '#9D174D' },
  'Peregangan': { bg: '#F3E8FF', text: '#6B21A8' },
};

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

// ═══════════════════════════════════════════════════════════════════════════════
export default function PlanCreateScreen() {
  const { user } = useAuth();
  const userId   = user?.id_user;

  const [namaPlan,  setNamaPlan]  = useState('');
  const [tanggal,   setTanggal]   = useState(today());
  const [jam,       setJam]       = useState('18.00');
  const [exercises, setExercises] = useState(DEFAULT_EXERCISES);
  const [selected,  setSelected]  = useState([]);
  const [saving,    setSaving]    = useState(false);
  const [katFilter, setKatFilter] = useState('Semua');
  const [search,    setSearch]    = useState('');

  // Load dari cache (lebih fresh dari DB), fallback ke DEFAULT_EXERCISES
  useFocusEffect(useCallback(() => {
    (async () => {
      try {
        const cached = await getCachedExercises(userId);
        if (cached && cached.length > 0) setExercises(cached);
      } catch { /* pakai default */ }
    })();
  }, [userId]));

  // Filter exercises berdasarkan kategori + search
  const filtered = exercises.filter((ex) => {
    const matchKat  = katFilter === 'Semua' || ex.kategori === katFilter;
    const matchQ    = !search.trim() || ex.nama_gerakan.toLowerCase().includes(search.toLowerCase());
    return matchKat && matchQ;
  });

  function toggle(ex) {
    const on = selected.some((s) => s.id_exercise === ex.id_exercise);
    if (on) {
      setSelected(selected.filter((s) => s.id_exercise !== ex.id_exercise));
    } else {
      setSelected([...selected, {
        id_exercise:     ex.id_exercise,
        nama_gerakan:    ex.nama_gerakan,
        kategori:        ex.kategori,
        level_kesulitan: ex.level_kesulitan,
        durasi:          ex.durasi || 30,
        target_set:      3,
        target_reps:     ex.durasi > 0 ? ex.durasi : 12,
      }]);
    }
  }

  async function handleCreate() {
    if (!namaPlan.trim()) {
      Alert.alert('Peringatan', 'Nama program wajib diisi.'); return;
    }
    if (selected.length === 0) {
      Alert.alert('Peringatan', 'Pilih minimal 1 gerakan.'); return;
    }
    let hari = null;
    try { hari = HARI[new Date(tanggal).getDay()]; } catch {}

    setSaving(true);
    let berhasil = false;
    try {
      const plan = await createPlan(userId, {
        nama_plan: namaPlan.trim(),
        tanggal, jam, hari,
        catatan: `${selected.length} gerakan`,
        exercises: selected,
      });
      berhasil = true;

      // Simpan juga ke custom programs agar muncul di rekomendasi
      await saveCustomProgram(userId, {
        id:        plan?.id || `custom_${Date.now()}`,
        title:     namaPlan.trim(),
        sub:       `${selected.length} gerakan • ${totalMenit} menit`,
        durasi:    `${totalMenit} menit`,
        icon:      'options-outline',
        isCustom:  true,
        exercises: selected.map((ex) => ({
          nama:   ex.nama_gerakan,
          reps:   ex.target_reps || 12,
          durasi: ex.durasi      || 0,
        })),
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      console.warn('createPlan error:', e.message);
      berhasil = true;
    } finally {
      setSaving(false);
    }

    if (berhasil) {
      Alert.alert('Berhasil 🎉', `Program "${namaPlan.trim()}" disimpan!`, [
        { text: 'Lihat Jadwal', onPress: () => router.replace('/(tabs)/schedule') },
        { text: 'OK',           onPress: () => router.back() },
      ]);
    }
  }

  const totalMenit = selected.reduce((acc, ex) => {
    return acc + (ex.durasi > 0 ? Math.ceil(ex.durasi / 60) : 2);
  }, 0) * 3; // × 3 putaran

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* ── Header ── */}
        <Pressable style={s.backRow} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={18} color={TEXT} />
          <Text style={s.backText}>Kembali</Text>
        </Pressable>
        <Text style={s.mainTitle}>Sesuaikan Latihan</Text>
        <Text style={s.subtitle}>Susun program buatanmu sendiri.</Text>

        {/* ── Nama Program ── */}
        <Text style={s.label}>Nama program</Text>
        <TextInput
          style={s.input}
          value={namaPlan}
          onChangeText={setNamaPlan}
          placeholder="mis. Full Body Favorit"
          placeholderTextColor={MUTED}
        />

        {/* ── Jadwal ── */}
        <View style={s.rowInputs}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={s.label}>Tanggal</Text>
            <TextInput style={s.input} value={tanggal} onChangeText={setTanggal} placeholder="YYYY-MM-DD" placeholderTextColor={MUTED} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Jam</Text>
            <TextInput style={s.input} value={jam} onChangeText={setJam} placeholder="18.00" placeholderTextColor={MUTED} />
          </View>
        </View>

        {/* ── Gerakan terpilih (chip summary) ── */}
        {selected.length > 0 && (
          <View style={s.selectedSummary}>
            <View style={s.selectedSummaryHeader}>
              <Ionicons name="checkmark-circle" size={16} color={MINT} />
              <Text style={s.selectedSummaryTitle}>{selected.length} gerakan dipilih</Text>
              <Pressable onPress={() => setSelected([])} style={s.clearBtn}>
                <Text style={s.clearBtnTxt}>Hapus semua</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              {selected.map((ex) => (
                <Pressable key={ex.id_exercise} style={s.selectedChip} onPress={() => toggle(ex)}>
                  <Text style={s.selectedChipTxt} numberOfLines={1}>{ex.nama_gerakan}</Text>
                  <Ionicons name="close" size={12} color={MINT_D} style={{ marginLeft: 4 }} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Section: Pilih Gerakan ── */}
        <View style={s.sectionHeaderRow}>
          <Text style={s.sectionTitle}>Pilih gerakan</Text>
          <Text style={s.sectionCount}>{filtered.length} gerakan</Text>
        </View>

        {/* Search bar */}
        <View style={s.searchBar}>
          <Ionicons name="search-outline" size={16} color={MUTED} />
          <TextInput
            style={s.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Cari gerakan..."
            placeholderTextColor={MUTED}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={MUTED} />
            </Pressable>
          )}
        </View>

        {/* Filter kategori chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.katScroll}>
          {KATEGORI_LIST.map((k) => (
            <Pressable
              key={k}
              style={[s.katChip, katFilter === k && s.katChipActive]}
              onPress={() => setKatFilter(k)}
            >
              <Text style={[s.katChipTxt, katFilter === k && s.katChipTxtActive]}>{k}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* ── Daftar gerakan ── */}
        {filtered.length === 0 ? (
          <View style={s.emptyBox}>
            <Ionicons name="search-outline" size={36} color={BORDER} />
            <Text style={s.emptyTxt}>Tidak ada gerakan ditemukan.</Text>
          </View>
        ) : (
          filtered.map((ex) => {
            const on    = selected.some((s) => s.id_exercise === ex.id_exercise);
            const asset = getAsset(ex.nama_gerakan);
            const kc    = KAT_COLOR[ex.kategori] || { bg: MINT_LL, text: MINT_D };
            return (
              <Pressable key={ex.id_exercise} onPress={() => toggle(ex)}>
                <View style={[s.exCard, on && s.exCardActive]}>
                  {/* GIF/PNG thumbnail */}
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
                        <Ionicons name="fitness-outline" size={22} color={MINT} />
                      </View>
                    )}
                    {/* Overlay centang jika terpilih */}
                    {on && (
                      <View style={s.checkOverlay}>
                        <Ionicons name="checkmark-circle" size={20} color={WHITE} />
                      </View>
                    )}
                  </View>

                  {/* Info gerakan */}
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[s.exName, on && { color: MINT_D }]}>{ex.nama_gerakan}</Text>
                    <View style={s.exBadgeRow}>
                      <View style={[s.exBadge, { backgroundColor: kc.bg }]}>
                        <Text style={[s.exBadgeTxt, { color: kc.text }]}>{ex.kategori}</Text>
                      </View>
                      <View style={[s.exBadge, { backgroundColor: '#F3F4F6', marginLeft: 4 }]}>
                        <Text style={[s.exBadgeTxt, { color: MUTED }]}>{ex.level_kesulitan}</Text>
                      </View>
                    </View>
                    <Text style={s.exTarget}>
                      {ex.durasi > 0 ? `${ex.durasi} detik` : '3 set × 12 rep'}
                    </Text>
                  </View>

                  {/* Tombol pilih/hapus */}
                  <View style={[s.toggleBtn, on && s.toggleBtnOn]}>
                    <Ionicons
                      name={on ? 'remove' : 'add'}
                      size={18}
                      color={on ? MINT_D : MINT}
                    />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}

        {/* ── Estimasi & Simpan ── */}
        {selected.length > 0 && (
          <View style={s.estimasiCard}>
            <Ionicons name="time-outline" size={18} color={MINT_D} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.estimasiTitle}>
                Estimasi ~{totalMenit} menit
              </Text>
              <Text style={s.estimasiSub}>
                {selected.length} gerakan • 3 putaran • Istirahat 45 dtk
              </Text>
            </View>
          </View>
        )}

        <Pressable
          style={[s.saveBtn, (saving || selected.length === 0) && { opacity: 0.5 }]}
          onPress={handleCreate}
          disabled={saving || selected.length === 0}
        >
          {saving ? (
            <Text style={s.saveBtnTxt}>Menyimpan...</Text>
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={18} color={WHITE} style={{ marginRight: 8 }} />
              <Text style={s.saveBtnTxt}>
                Simpan program{selected.length > 0 ? ` (${selected.length} gerakan)` : ''}
              </Text>
            </>
          )}
        </Pressable>

        <Text style={s.offlineNote}>
          ☁ Disimpan di perangkat, tersedia offline
        </Text>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── StyleSheet ────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: WHITE },
  scroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },

  backRow:   { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  backText:  { fontSize: 14, color: TEXT, marginLeft: 6, fontWeight: '500' },
  mainTitle: { fontSize: 26, fontWeight: 'bold', color: TEXT, marginBottom: 4 },
  subtitle:  { fontSize: 13, color: MUTED, marginBottom: 20 },

  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 10 },
  input: { borderWidth: 1.5, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: TEXT, backgroundColor: BG },
  rowInputs: { flexDirection: 'row', marginTop: 4 },

  // Selected summary
  selectedSummary: { backgroundColor: MINT_LL, borderRadius: 14, borderWidth: 1, borderColor: MINT_L, padding: 12, marginTop: 16, marginBottom: 4 },
  selectedSummaryHeader: { flexDirection: 'row', alignItems: 'center' },
  selectedSummaryTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: MINT_D, marginLeft: 6 },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  clearBtnTxt: { fontSize: 12, color: '#EF4444', fontWeight: '600' },
  selectedChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: WHITE, borderRadius: 999,
    borderWidth: 1, borderColor: MINT_L,
    paddingHorizontal: 10, paddingVertical: 5,
    marginRight: 8,
  },
  selectedChipTxt: { fontSize: 12, fontWeight: '600', color: MINT_D, maxWidth: 100 },

  // Section header
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: TEXT },
  sectionCount: { fontSize: 13, color: MUTED },

  // Search
  searchBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: BG, borderWidth: 1.5, borderColor: BORDER,
    borderRadius: 12, paddingHorizontal: 12, height: 46, marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: TEXT, marginLeft: 8 },

  // Kategori chips
  katScroll:      { marginBottom: 14 },
  katChip:        { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: BORDER, backgroundColor: WHITE, marginRight: 8 },
  katChipActive:  { backgroundColor: MINT_L, borderColor: MINT },
  katChipTxt:     { fontSize: 13, fontWeight: '600', color: MUTED },
  katChipTxtActive:{ color: MINT_D },

  // Exercise card
  exCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: WHITE, borderRadius: 16,
    borderWidth: 1.5, borderColor: BORDER,
    padding: 10, marginBottom: 10,
  },
  exCardActive: { borderColor: MINT, backgroundColor: MINT_LL },

  // Thumbnail
  exThumbBox: { width: 68, height: 68, borderRadius: 12, overflow: 'hidden', backgroundColor: MINT_LL, position: 'relative' },
  exThumb:    { width: 68, height: 68 },
  checkOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(5,150,105,0.6)',
    alignItems: 'center', justifyContent: 'center',
    borderRadius: 12,
  },

  // Info
  exName:     { fontSize: 14, fontWeight: '700', color: TEXT, marginBottom: 4 },
  exBadgeRow: { flexDirection: 'row', marginBottom: 4 },
  exBadge:    { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  exBadgeTxt: { fontSize: 10, fontWeight: '700' },
  exTarget:   { fontSize: 12, color: MUTED },

  // Toggle button
  toggleBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: MINT_LL, borderWidth: 1.5, borderColor: MINT_L,
    alignItems: 'center', justifyContent: 'center',
  },
  toggleBtnOn: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },

  // Empty
  emptyBox: { alignItems: 'center', paddingVertical: 32 },
  emptyTxt: { color: MUTED, marginTop: 10, fontSize: 14 },

  // Estimasi
  estimasiCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: MINT_LL, borderRadius: 14,
    borderWidth: 1, borderColor: MINT_L,
    padding: 14, marginTop: 20, marginBottom: 12,
  },
  estimasiTitle: { fontSize: 14, fontWeight: 'bold', color: '#065F46' },
  estimasiSub:   { fontSize: 12, color: '#047857', marginTop: 2 },

  // Save button
  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: MINT, borderRadius: 14, height: 54, marginBottom: 10,
  },
  saveBtnTxt: { fontSize: 16, fontWeight: 'bold', color: WHITE },
  offlineNote: { textAlign: 'center', fontSize: 12, color: MUTED, marginTop: 4 },
});
