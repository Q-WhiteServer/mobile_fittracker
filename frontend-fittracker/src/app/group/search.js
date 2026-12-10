import { useState, useCallback, useEffect } from 'react';
import {
  View, Text, TextInput, Pressable, ScrollView,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { api } from '../../api';
import { getCachedGroups, cacheGroups } from '../../localStore';
import { getCommunityEnabled } from '../../storage';
import { sendCommunityNotification } from '../../notifications';
import { useAuth } from '../../context/AuthContext';

const MINT        = '#10B981';
const MINT_LIGHT  = '#D1FAE5';
const GRAY        = '#6B7280';
const BORDER      = '#E5E7EB';
const TEXT        = '#111827';
const TEXT_MUTED  = '#6B7280';
const BG          = '#F9FAFB';

const KATEGORI = ['Semua', 'Lari', 'Kekuatan', 'Yoga', 'Bersepeda'];

const AVATAR_COLORS     = ['#D1FAE5', '#E0F2FE', '#FEE2E2', '#FEF3C7', '#EDE9FE'];
const AVATAR_TEXT_COLORS= ['#047857', '#0369A1', '#B91C1C', '#B45309', '#6D28D9'];

function avatarColor(str) {
  let h = 0;
  for (let i = 0; i < (str || '').length; i++) h = str.charCodeAt(i) + ((h << 5) - h);
  const idx = Math.abs(h) % AVATAR_COLORS.length;
  return { bg: AVATAR_COLORS[idx], text: AVATAR_TEXT_COLORS[idx] };
}
function initials(name) {
  return (name || 'G').split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
}

export default function GroupSearchScreen() {
  const { isOnline, user } = useAuth();
  const userId = user?.id_user;

  const [query,    setQuery]    = useState('');
  const [kategori, setKategori] = useState('Semua');
  const [groups,   setGroups]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [joining,  setJoining]  = useState({});

  // ── Ambil grup dari backend ─────────────────────────────────────────────
  const doSearch = useCallback(async (q, kat) => {
    setLoading(true);
    try {
      const res = await api.getGroups({
        q:        q   || undefined,
        kategori: kat === 'Semua' ? undefined : kat,
      });
      setGroups(res.groups || []);
    } catch {
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load saat pertama kali layar dibuka
  useEffect(() => { doSearch('', 'Semua'); }, []);

  const handleKategori = (k) => {
    setKategori(k);
    doSearch(query, k);
  };

  // ── Bergabung ke grup ───────────────────────────────────────────────────
  async function handleJoin(id_group, nama_group, jumlah_anggota) {
    if (!isOnline) return; // offline guard — tidak ada panggilan API

    setJoining((prev) => ({ ...prev, [id_group]: true }));
    try {
      await api.joinGroup(id_group);

      // Update state lokal langsung (optimistik) — cast sudah_gabung ke boolean
      setGroups((prev) =>
        prev.map((g) =>
          g.id_group === id_group
            ? { ...g, sudah_gabung: true, jumlah_anggota: (g.jumlah_anggota || 0) + 1 }
            : g
        )
      );

      // Perbarui cache per-userId agar groups.js langsung menampilkan grup ini
      if (userId) {
        try {
          const cached = await getCachedGroups(userId);
          const idx = cached.findIndex((g) => String(g.id_group) === String(id_group));
          const groupInSearch = groups.find((g) => g.id_group === id_group);
          const updatedEntry = {
            ...(groupInSearch || {}),
            id_group,
            sudah_gabung:   true,
            peran_saya:     'anggota',
            jumlah_anggota: (groupInSearch?.jumlah_anggota || 0) + 1,
          };
          if (idx !== -1) {
            cached[idx] = { ...cached[idx], ...updatedEntry };
          } else {
            cached.unshift(updatedEntry);
          }
          await cacheGroups(userId, cached);
        } catch {}
      }

      // Navigasi ke chat setelah bergabung
      router.push({
        pathname: '/group/chat',
        params: { id: id_group, nama: nama_group, anggota: (jumlah_anggota || 0) + 1 },
      });

      // Notifikasi komunitas (best-effort)
      const enabled = await getCommunityEnabled(userId);
      if (enabled) sendCommunityNotification('join', nama_group).catch(() => {});

    } catch {
      // Sudah bergabung atau error lain → buka halaman detail saja
      router.push(`/group/${id_group}`);
    } finally {
      setJoining((prev) => ({ ...prev, [id_group]: false }));
    }
  }

  // ── Render kartu grup ───────────────────────────────────────────────────
  function renderCard(g) {
    const ini      = initials(g.nama_group);
    const avColor  = avatarColor(g.nama_group);
    const isJoining = !!joining[g.id_group];

    return (
      <View key={g.id_group} style={s.card}>
        {/* Tap kartu → detail grup */}
        <Pressable onPress={() => router.push(`/group/${g.id_group}`)}>
          <View style={s.cardTopRow}>
            <View style={[s.avatar, { backgroundColor: avColor.bg }]}>
              <Text style={[s.avatarText, { color: avColor.text }]}>{ini}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.groupName}>{String(g.nama_group || '')}</Text>
              <Text style={s.groupMeta}>
                {g.kategori || 'Umum'} • {g.jumlah_anggota ?? 0} anggota
              </Text>
            </View>
          </View>
          {g.deskripsi ? (
            <Text style={s.groupDesc} numberOfLines={2}>{g.deskripsi}</Text>
          ) : null}
        </Pressable>

        {/* Footer: status + tombol bergabung */}
        <View style={s.cardFooter}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="globe-outline" size={13} color={MINT} style={{ marginRight: 4 }} />
            <Text style={s.cardStatus}>
              {g.privasi === 'privat' ? 'Privat' : 'Publik'} • Aktif hari ini
            </Text>
          </View>

          {g.sudah_gabung ? (
            <View style={s.joinedBadge}>
              <Ionicons name="checkmark" size={14} color="#FFF" />
              <Text style={s.joinedText}>Bergabung</Text>
            </View>
          ) : (
            <Pressable
              style={[s.joinBtn, (isJoining || !isOnline) && { opacity: 0.5 }]}
              onPress={() => handleJoin(g.id_group, g.nama_group, g.jumlah_anggota)}
              disabled={isJoining || !isOnline}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              {isJoining ? (
                <ActivityIndicator size={14} color="#FFF" />
              ) : (
                <>
                  <Ionicons name="add" size={15} color="#FFF" style={{ marginRight: 2 }} />
                  <Text style={s.joinBtnText}>
                    {isOnline ? 'Bergabung' : 'Offline'}
                  </Text>
                </>
              )}
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  // ── Render utama ────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={['top']}>

      {/* Header */}
      <View style={s.header}>
        <Pressable style={s.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={TEXT} />
          <Text style={s.backText}>Kembali</Text>
        </Pressable>
        <Text style={s.title}>Cari Grup</Text>
        <Text style={s.subtitle}>Temukan teman dengan semangat yang sama.</Text>

        {/* Banner offline */}
        {!isOnline && (
          <View style={s.offlineBanner}>
            <Ionicons name="cloud-offline-outline" size={15} color="#B45309" style={{ marginRight: 6 }} />
            <Text style={s.offlineBannerTxt}>
              Offline — Fitur ini memerlukan koneksi ke server.
            </Text>
          </View>
        )}

        {/* Search bar */}
        <View style={s.searchBar}>
          <Ionicons name="search-outline" size={20} color={GRAY} style={{ marginRight: 8 }} />
          <TextInput
            style={s.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Cari nama atau aktivitas grup"
            placeholderTextColor={TEXT_MUTED}
            returnKeyType="search"
            onSubmitEditing={() => doSearch(query, kategori)}
          />
          {query.length > 0 && (
            <Pressable onPress={() => { setQuery(''); doSearch('', kategori); }}>
              <Ionicons name="close-circle" size={18} color={GRAY} />
            </Pressable>
          )}
        </View>

        {/* Filter kategori */}
        <View style={s.chipsContainer}>
          {KATEGORI.map((k) => (
            <Pressable
              key={k}
              style={[s.chip, kategori === k && s.chipActive]}
              onPress={() => handleKategori(k)}
            >
              <Text style={[s.chipText, kategori === k && s.chipTextActive]}>{k}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Daftar grup */}
      <ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false}>
        <View style={s.sectionRow}>
          <Text style={s.sectionTitle}>
            {query ? `Hasil: "${query}"` : 'Rekomendasi untukmu'}
          </Text>
          <Text style={s.sectionRight}>
            {loading ? '...' : `${groups.length} grup`}
          </Text>
        </View>

        {loading ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={MINT} />
          </View>
        ) : groups.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Ionicons name="search-outline" size={48} color={BORDER} />
            <Text style={{ color: TEXT_MUTED, marginTop: 12, textAlign: 'center' }}>
              {isOnline
                ? 'Tidak ada grup ditemukan. Coba kata kunci lain.'
                : 'Tidak bisa memuat grup. Periksa koneksi server.'}
            </Text>
          </View>
        ) : (
          groups.map((g) => renderCard(g))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14,
    backgroundColor: '#FFF', borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  backBtn:  { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  backText: { color: TEXT, fontWeight: '600', fontSize: 15, marginLeft: 4 },
  title:    { fontSize: 26, fontWeight: 'bold', color: TEXT },
  subtitle: { fontSize: 14, color: TEXT_MUTED, marginBottom: 10 },

  offlineBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FEF3C7', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 8,
    marginBottom: 10, borderWidth: 1, borderColor: '#FDE68A',
  },
  offlineBannerTxt: { flex: 1, fontSize: 12, color: '#92400E' },

  searchBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: BG, borderWidth: 1.5, borderColor: BORDER,
    borderRadius: 14, paddingHorizontal: 14, height: 48, marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 15, color: TEXT },

  chipsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 999, borderWidth: 1.5, borderColor: BORDER, backgroundColor: '#FFF',
  },
  chipActive:    { backgroundColor: MINT_LIGHT, borderColor: MINT },
  chipText:      { fontSize: 13, fontWeight: '600', color: GRAY },
  chipTextActive:{ color: MINT },

  list:        { padding: 16, paddingBottom: 40 },
  sectionRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle:{ fontSize: 16, fontWeight: 'bold', color: TEXT },
  sectionRight:{ fontSize: 13, color: TEXT_MUTED },

  card: {
    backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    padding: 16, marginBottom: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 4, elevation: 2,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 46, height: 46, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: 'bold' },
  groupName:  { fontSize: 16, fontWeight: '700', color: TEXT },
  groupMeta:  { fontSize: 13, color: TEXT_MUTED, marginTop: 2 },
  groupDesc:  { fontSize: 14, color: GRAY, marginTop: 10, lineHeight: 20 },

  cardFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6',
  },
  cardStatus: { fontSize: 12, color: '#059669', fontWeight: '500' },

  joinBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: MINT, borderRadius: 999,
  },
  joinBtnText: { fontSize: 13, fontWeight: '700', color: '#FFF' },

  joinedBadge: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: MINT, borderRadius: 999,
  },
  joinedText: { fontSize: 13, fontWeight: '700', color: '#FFF', marginLeft: 4 },
});
