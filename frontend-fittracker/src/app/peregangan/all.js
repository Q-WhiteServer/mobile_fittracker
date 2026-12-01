import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const ALL_STRETCHING_PROGRAMS = [
  {
    id: 's1',
    tag: 'Pemanasan / Warm-up',
    title: 'Siap Bergerak',
    meta: '5 menit • Dinamis • Rendah',
    icon: 'sunny-outline',
    iconFamily: 'Ionicons',
  },
  {
    id: 's2',
    tag: 'Pendinginan / Cool-down',
    title: 'Rileks & Pulih',
    meta: '8 menit • Statis • Rendah',
    icon: 'wind',
    iconFamily: 'Feather',
  },
  {
    id: 's3',
    tag: 'Mobilitas / Mobility',
    title: 'Peregangan Punggung & Bahu',
    meta: '10 menit • Statis • Rendah',
    icon: 'body-outline',
    iconFamily: 'Ionicons',
  },
];

export default function AllStretchesScreen() {
  const router = useRouter();

  const renderStretchItem = ({ item }) => (
    <TouchableOpacity
      style={styles.stretchCard}
      activeOpacity={0.8}
      onPress={() => router.push(`/peregangan/${item.id}`)}
    >
      <View style={styles.stretchIconBox}>
        {item.iconFamily === 'Feather' ? (
          <Feather name={item.icon} size={24} color="#10B981" />
        ) : (
          <Ionicons name={item.icon} size={24} color="#10B981" />
        )}
      </View>

      <View style={styles.stretchInfo}>
        <Text style={styles.cardTag}>{item.tag}</Text>
        <Text style={styles.stretchTitle}>{item.title}</Text>
        <Text style={styles.cardMeta}>{item.meta}</Text>
        <View style={styles.offlineRow}>
          <Feather name="download" size={13} color="#10B981" />
          <Text style={styles.offlineText}>Tersedia offline</Text>
        </View>
      </View>

      <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerTextGroup}>
          <Text style={styles.headerTitle}>Peregangan</Text>
          <Text style={styles.headerSubtitle}>
            Siapkan tubuh sebelum latihan, pulihkan setelahnya.
          </Text>
        </View>
      </View>

      {/* List */}
      <FlatList
        data={ALL_STRETCHING_PROGRAMS}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={renderStretchItem}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    marginRight: 12,
    padding: 4,
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
    gap: 12,
  },
  stretchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  stretchIconBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  stretchInfo: {
    flex: 1,
  },
  cardTag: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
    marginBottom: 3,
  },
  stretchTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 2,
  },
  cardMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 6,
  },
  offlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  offlineText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#059669',
  },
});