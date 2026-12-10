import { useState, useCallback } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Modal, Alert } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../api';
import { cacheGroups, getCachedGroups } from '../../localStore';
import { getCommunityEnabled } from '../../storage';
import { sendCommunityNotification } from '../../notifications';
import { Button, Field, Loading } from '../../components/ui';
import { colors, typography } from '../../theme';
import { useAuth } from '../../context/AuthContext';

// ── Helper: normalisasi field grup dari server agar tipe konsisten ────────────
function normalizeGroup(g) {
  return {
    ...g,
    sudah_gabung:   Boolean(g.sudah_gabung),
    jumlah_anggota: Number(g.jumlah_anggota) || 0,
    peran_saya:     g.peran_saya || null,
  };
}

export default function GroupsScreen() {
  const { isOnline, checkOnline, user } = useAuth();
  const userId = user?.id_user;
  const [groups,  setGroups]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [nama,      setNama]      = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [saving,    setSaving]    = useState(false);
  const [newActivityCount, setNewActivityCount] = useState(0);
  const [communityOn,      setCommunityOn]      = useState(true);

  // offline diambil dari AuthContext — sumber tunggal kebenaran status koneksi
  const offline = !isOnline;

  // ── Bagian "Grup yang kamu ikuti": sudah_gabung === true (boolean) ────────
  // Juga tampilkan grup di mana user adalah admin (peran_saya = 'admin')
  const myGroups = groups.filter((g) => g.sudah_gabung === true || g.peran_saya === 'admin' || g.peran_saya === 'anggota');
  // Rekomendasi: grup yang belum diikuti sama sekali
  const otherGroups = groups.filter((g) => !g.sudah_gabung && !g.peran_saya);

  // ── Load: cache dulu → server → update cache per-userId ──────────────────
  const load = useCallback(async () => {
    setLoading(true);

    // 1. Tampilkan cache lokal segera (hindari layar kosong)
    try {
      const cached = await getCachedGroups(userId);
      if (cached.length > 0) {
        setGroups(cached.map(normalizeGroup));
        setLoading(false);
      }
    } catch {}

    // 2. Baca toggle komunitas
    let enabled = true;
    try { enabled = await getCommunityEnabled(userId); setCommunityOn(enabled); } catch {}

    // 3. Ambil dari server (timeout 5 detik)
    try {
      const timeout = new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 5000));
      const res = await Promise.race([api.getGroups(), timeout]);
      const fresh = (res.groups || []).map(normalizeGroup);

      // Hitung grup baru dibanding cache (untuk badge lonceng)
      try {
        const cached = await getCachedGroups(userId);
        const cachedIds = new Set(cached.map((g) => g.id_group));
        const newCount = fresh.filter((g) => !cachedIds.has(g.id_group)).length;
        if (newCount > 0) {
          setNewActivityCount((prev) => prev + newCount);
          if (enabled) sendCommunityNotification('new_activity', `${newCount} grup baru`).catch(() => {});
        }
      } catch {}

      setGroups(fresh);
      // Simpan ke cache per-userId agar tersedia saat offline
      await cacheGroups(userId, fresh);
    } catch {
      // Server tidak merespons — tampilkan data dari cache (sudah diset di atas)
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // ── useFocusEffect: reload setiap kali layar fokus (kembali dari detail/chat)
  useFocusEffect(
    useCallback(() => {
      checkOnline().then(() => load());
      setNewActivityCount(0);
    }, [load, checkOnline])
  );

  // ── Buat grup baru ────────────────────────────────────────────────────────
  async function handleCreate() {
    if (!nama.trim()) {
      Alert.alert('Peringatan', 'Nama grup wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const groupName = nama.trim();
      const res = await api.createGroup({ nama_group: groupName, deskripsi: deskripsi.trim() });
      setNama('');
      setDeskripsi('');
      setShowCreate(false);

      // Optimistic update: tambahkan grup baru ke state sebelum reload selesai
      // sehingga langsung muncul di "Grup yang kamu ikuti"
      if (res?.id_group) {
        const newGroup = normalizeGroup({
          id_group:       res.id_group,
          nama_group:     groupName,
          deskripsi:      deskripsi.trim() || null,
          kategori:       'Umum',
          privasi:        'publik',
          id_pembuat:     userId,
          jumlah_anggota: 1,
          sudah_gabung:   true,
          peran_saya:     'admin',
          tanggal_dibuat: new Date().toISOString(),
        });
        setGroups((prev) => {
          // Jangan duplikat jika sudah ada
          if (prev.some((g) => g.id_group === res.id_group)) return prev;
          return [newGroup, ...prev];
        });
      }

      // Reload dari server + perbarui cache
      await load();
      if (communityOn) sendCommunityNotification('create', groupName).catch(() => {});
    } catch (e) {
      console.error('[GroupsScreen] Gagal membuat grup:', e.message, e);
      if (e.isNetwork || e.isTimeout) {
        Alert.alert(
          'Koneksi Bermasalah',
          'Tidak dapat terhubung ke server. Pastikan backend sudah berjalan dan coba lagi.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('Gagal', e.message || 'Terjadi kesalahan pada server.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#FFFFFF' }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      {/* ── Top Header & Ikon Lonceng ── */}
      <View style={styles.topHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.mainTitle}>Komunitas</Text>
          <Text style={styles.subtitle}>Lebih semangat saat bergerak bersama.</Text>
        </View>
        <Pressable style={styles.bellButton}>
          <Ionicons name="notifications-outline" size={20} color={communityOn ? colors.primary : '#9CA3AF'} />
          {communityOn && newActivityCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeTxt}>{newActivityCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* Banner notifikasi komunitas dinonaktifkan */}
      {!communityOn && (
        <View style={styles.notifOffBanner}>
          <Ionicons name="notifications-off-outline" size={15} color="#B45309" style={{ marginRight: 6 }} />
          <Text style={styles.notifOffTxt}>
            Notifikasi komunitas dinonaktifkan. Aktifkan di Pengaturan.
          </Text>
        </View>
      )}

      {/* Banner offline */}
      {offline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={15} color="#B45309" style={{ marginRight: 6 }} />
          <Text style={styles.offlineBannerTxt}>
            Offline — Fitur komunitas memerlukan koneksi server.
          </Text>
        </View>
      )}

      {/* Status Koneksi */}
      <View style={styles.statusRow}>
        <Ionicons name={offline ? 'wifi-outline' : 'wifi'} size={14} color={offline ? '#9CA3AF' : '#059669'} />
        <Text style={[styles.statusText, offline && { color: '#9CA3AF' }]}>
          {offline ? 'Mode offline — data komunitas memerlukan koneksi.' : 'Online • Terhubung ke komunitas'}
        </Text>
      </View>

      {/* Tombol Aksi Utama */}
      <View style={styles.actionButtonRow}>
        <Pressable
          style={[styles.primaryActionBtn, offline && { opacity: 0.5 }]}
          onPress={() => { if (!offline) router.push('/group/search'); }}
          disabled={offline}
        >
          <Ionicons name="search-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.primaryActionText}>Cari Grup</Text>
        </Pressable>
        <Pressable
          style={[styles.secondaryActionBtn, offline && { opacity: 0.5, borderColor: '#9CA3AF' }]}
          onPress={() => { if (!offline) router.push('/group/create'); }}
          disabled={offline}
        >
          <Ionicons name="add" size={18} color={offline ? '#9CA3AF' : colors.primary} style={{ marginRight: 6 }} />
          <Text style={[styles.secondaryActionText, offline && { color: '#9CA3AF' }]}>Buat Grup</Text>
        </Pressable>
      </View>

      {/* ── Grup yang diikuti ── */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Grup yang kamu ikuti</Text>
        <Text style={styles.groupCountText}>{myGroups.length} grup</Text>
      </View>

      {loading ? (
        <Loading label="Memuat komunitas..." />
      ) : myGroups.length === 0 ? (
        <View style={styles.emptyGroupWrap}>
          <Ionicons name="people-outline" size={36} color="#D1FAE5" />
          <Text style={styles.emptyGroupTitle}>Belum bergabung grup</Text>
          <Text style={styles.emptyGroupSub}>
            {offline
              ? 'Hubungkan ke server untuk menemukan grup.'
              : 'Cari dan bergabung ke grup komunitas olahraga.'}
          </Text>
        </View>
      ) : (
        myGroups.map((g) => (
          <Pressable key={g.id_group} onPress={() => router.push(`/group/${g.id_group}`)}>
            <View style={styles.groupCard}>
              <View style={styles.groupAvatar}>
                <Text style={styles.groupAvatarText}>{(g.nama_group || 'G').substring(0, 2).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.groupName}>{String(g.nama_group || '')}</Text>
                <Text style={styles.groupMeta}>
                  {g.kategori || 'Umum'} • {String(g.jumlah_anggota ?? 0)} anggota
                </Text>
                <Text style={[styles.groupSubMeta, { color: colors.primary }]}>Bergabung</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </View>
          </Pressable>
        ))
      )}

      {/* ── Semua Grup Publik (jika online dan ada yang belum diikuti) ── */}
      {!offline && !loading && otherGroups.length > 0 && (
        <>
          <View style={[styles.sectionHeaderRow, { marginTop: 16 }]}>
            <Text style={styles.sectionTitle}>Rekomendasi grup</Text>
            <Pressable onPress={() => router.push('/group/search')}>
              <Text style={styles.linkSemua}>Lihat semua</Text>
            </Pressable>
          </View>
          {otherGroups.slice(0, 3).map((g) => (
            <Pressable key={g.id_group} onPress={() => router.push(`/group/${g.id_group}`)}>
              <View style={styles.groupCard}>
                <View style={[styles.groupAvatar, { backgroundColor: '#E0F2FE' }]}>
                  <Text style={[styles.groupAvatarText, { color: '#0369A1' }]}>
                    {(g.nama_group || 'G').substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.groupName}>{String(g.nama_group || '')}</Text>
                  <Text style={styles.groupMeta}>
                    {g.kategori || 'Umum'} • {String(g.jumlah_anggota ?? 0)} anggota
                  </Text>
                </View>
                <View style={styles.joinPill}>
                  <Text style={styles.joinPillTxt}>Gabung</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </>
      )}

      {/* ── Banner Tantangan (dekoratif) ── */}
      <View style={[styles.challengeCard, { marginTop: 16 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <Ionicons name="trophy-outline" size={18} color={colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.challengeTitle}>Tantangan Komunitas</Text>
        </View>
        <Text style={styles.challengeSub}>
          Bergabung ke grup dan mulai tantangan latihan bersama anggota lain!
        </Text>
      </View>

      {/* ── Modal Buat Grup (quick create) ── */}
      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={typography.section}>Buat Grup Baru</Text>
            <Text style={typography.label}>Nama Grup</Text>
            <Field value={nama} onChangeText={setNama} placeholder="cth. Lari Pagi Bersama" />
            <Text style={typography.label}>Deskripsi</Text>
            <Field value={deskripsi} onChangeText={setDeskripsi} placeholder="Deskripsi singkat" multiline />
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <View style={{ flex: 1, marginRight: 5 }}>
                <Button title="Batal" variant="outline" onPress={() => setShowCreate(false)} />
              </View>
              <View style={{ flex: 1, marginLeft: 5 }}>
                <Button title="Buat" loading={saving} onPress={handleCreate} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#111827',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  bellButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeTxt: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  notifOffBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  notifOffTxt: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  statusText: {
    fontSize: 12,
    color: '#059669',
    marginLeft: 6,
    fontWeight: '500',
  },
  actionButtonRow: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  offlineBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FEF3C7', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8,
    marginBottom: 10, borderWidth: 1, borderColor: '#FDE68A',
  },
  offlineBannerTxt: { flex: 1, fontSize: 12, color: '#92400E' },
  emptyGroupWrap: { alignItems: 'center', paddingVertical: 24 },
  emptyGroupTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginTop: 10 },
  emptyGroupSub:   { fontSize: 13, color: '#9CA3AF', marginTop: 4, textAlign: 'center' },
  joinPill: {
    backgroundColor: '#ECFDF5', borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: '#A7F3D0',
  },
  joinPillTxt: { fontSize: 12, fontWeight: '700', color: '#059669' },  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    height: 48,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    height: 48,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    color: colors.primary,
    fontWeight: 'bold',
    fontSize: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  groupCountText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  groupAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAvatarText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#047857',
  },
  groupName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
  },
  groupMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  groupSubMeta: {
    fontSize: 12,
    color: '#059669',
    marginTop: 2,
    fontWeight: '500',
  },
  challengeCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    padding: 16,
    marginTop: 10,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  challengeTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#065F46',
  },
  challengeMetaRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  challengeSub: {
    fontSize: 12,
    color: '#047857',
    marginRight: 6,
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#D1FAE5',
    borderRadius: 3,
    marginBottom: 8,
  },
  progressBarFill: {
    width: '64%',
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    color: '#047857',
    fontWeight: '600',
  },
  linkSemua: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '600',
  },
  activityCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  activityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  activityAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  activityAvatarText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#047857',
  },
  activityName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#111827',
  },
  activityTime: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  activityContent: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 18,
    marginBottom: 10,
  },
  activityFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  activityActionText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 34,
  },
});