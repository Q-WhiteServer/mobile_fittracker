import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const IMG_HIJAB = require('../../../assets/olahraga.jpg');

const ALL_PROGRAMS = [
  {
    id: '1',
    category: 'Kekuatan',
    tag: 'Kekuatan • Seluruh tubuh',
    title: 'Kuat dari Rumah',
    meta: '20 menit • Rendah',
    offline: true,
    image: IMG_HIJAB,
  },
  {
    id: '2',
    category: 'Kardio',
    tag: 'Kardio • Seluruh tubuh',
    title: 'Kardio Tanpa Alat',
    meta: '15 menit • Menengah',
    offline: true,
    image: 
        IMG_HIJAB,
  },
  {
    id: '3',
    category: 'Yoga',
    tag: 'Yoga • Fleksibilitas',
    title: 'Aliran Pagi Tenang',
    meta: '25 menit • Rendah',
    offline: true,
    image: 
        IMG_HIJAB,
  },
  {
    id: '4',
    category: 'Kekuatan',
    tag: 'Kekuatan • Tubuh Bagian Atas',
    title: 'Bentuk Lengan & Bahu',
    meta: '30 menit • Menengah',
    offline: false,
    image:
      IMG_HIJAB,
  },

  // ... (item id '1' sampai '4' yang lama tetap dipertahankan) ...
  {
    id: '5',
    category: 'Kekuatan',
    tag: 'Kekuatan • Seluruh tubuh',
    title: 'Program Fondasi & Kekuatan Dasar',
    meta: '20 menit • Rendah • 3 gerakan',
    exercises: ['Squat', 'Plank', 'Push up'],
    offline: true,
    image:
      IMG_HIJAB,
  },
  {
    id: '6',
    category: 'Kekuatan',
    tag: 'Kekuatan • Otot Inti (Core)',
    title: 'Program Inti & Kestabilan Samping',
    meta: '15 menit • Menengah • 3 gerakan',
    exercises: ['Sit up', 'Side plank', 'Russian twist'],
    offline: true,
    image:
      IMG_HIJAB,
  },
  {
    id: '7',
    category: 'Kekuatan',
    tag: 'Kekuatan • Tubuh Bagian Bawah',
    title: 'Program Kaki & Pinggul',
    meta: '20 menit • Rendah • 3 gerakan',
    exercises: ['Lunges', 'Squat', 'Glute bridge'],
    offline: true,
    image:
      IMG_HIJAB,
  },
  {
    id: '8',
    category: 'Kardio',
    tag: 'Kardio • Seluruh tubuh',
    title: 'Program Kardio',
    meta: '15 menit • Menengah • 3 gerakan',
    exercises: ['Jumping jack', 'Burpee', 'Mountain climber'],
    offline: true,
    image:
      IMG_HIJAB,
  },
];

export default function AllProgramsScreen() {
  const router = useRouter();
  const [bookmarkedIds, setBookmarkedIds] = useState([]);

  const toggleBookmark = (id) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const renderProgramItem = ({ item }) => {
    const isSaved = bookmarkedIds.includes(item.id);
    return (
      <TouchableOpacity
        style={styles.programCard}
        activeOpacity={0.85}
        onPress={() => router.push(`/program/${item.id}`)}
      >
        <View style={styles.imageWrapper}>
          <Image source={item.image} style={styles.programImage} />
          <TouchableOpacity
            style={styles.cardBookmarkBtn}
            onPress={() => toggleBookmark(item.id)}
          >
            <Ionicons
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              size={16}
              color={isSaved ? '#10B981' : '#374151'}
            />
          </TouchableOpacity>
        </View>

        <Text style={styles.cardTag}>{item.tag}</Text>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.cardMeta}>{item.meta}</Text>

        {item.offline && (
          <View style={styles.offlineRow}>
            <Feather name="download" size={13} color="#10B981" />
            <Text style={styles.offlineText}>Offline</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rekomendasi program</Text>
      </View>

      {/* Grid List */}
      <FlatList
        style={{ flex: 1 }}
        data={ALL_PROGRAMS}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        renderItem={renderProgramItem}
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  gridRow: {
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  programCard: {
    width: '48%',
  },
  imageWrapper: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 10,
    backgroundColor: '#E5E7EB',
  },
  programImage: {
    width: '100%',
    height: 155,
    resizeMode: 'cover',
  },
  cardBookmarkBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTag: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
    marginBottom: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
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