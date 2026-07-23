import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

// BrowseGroupLessonsScreen — Phase 1, Stage 7 (GL-06).
// Entirely new, parallel-but-separate counterpart to BrowsePrivateLessonsScreen.
// Talks ONLY to the public, read-only /group-lessons/... routes — never touches
// /lesson-types, /instructors, /packages or any private-lesson booking endpoint.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const STATUS_COLORS = {
  open: '#4CAF50',
  full: '#FF9800',
  in_progress: '#6366f1',
};

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const dayLabel = (value) => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[value] ?? '';
};
const formatTime = (time24) => {
  if (!time24) return '';
  const [hourStr, minute] = time24.split(':');
  let hour = parseInt(hourStr, 10);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
};

const BrowseGroupLessonsScreen = ({ navigation, route }) => {
  const { firstname, lastname, email, users_id } = route.params || {};

  const [seasons, setSeasons] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seasonPickerVisible, setSeasonPickerVisible] = useState(false);

  useFocusEffect(useCallback(() => {
    loadData();
  }, []));

  useEffect(() => {
    loadClasses(selectedSeasonId);
  }, [selectedSeasonId]);

  const loadData = async () => {
    setLoading(true);
    await Promise.all([loadSeasons(), loadClasses(selectedSeasonId)]);
    setLoading(false);
  };

  const loadSeasons = async () => {
    try {
      const response = await fetch(buildApiUrl('/group-lessons/seasons'));
      if (response.ok) {
        const data = await response.json();
        setSeasons(data.seasons || []);
      }
    } catch (error) {
      console.error('Error loading group seasons:', error);
    }
  };

  const loadClasses = async (seasonId) => {
    try {
      const query = seasonId ? `?season_id=${seasonId}` : '';
      const response = await fetch(buildApiUrl(`/group-lessons/classes${query}`));
      if (response.ok) {
        const data = await response.json();
        setClasses(data.classes || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load group classes');
      }
    } catch (error) {
      console.error('Error loading group classes:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const pickSeasonFilter = () => setSeasonPickerVisible(true);

  const seasonFilterOptions = [{ label: 'All Seasons', value: '' }]
    .concat(seasons.map((s) => ({ label: `${s.name} (${s.start_date} – ${s.end_date})`, value: String(s.season_id) })));

  const selectedSeason = seasons.find((s) => s.season_id === selectedSeasonId);

  const filteredClasses = classes.filter((cls) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (cls.name || '').toLowerCase().includes(q)
      || (cls.subject_name || '').toLowerCase().includes(q)
      || (cls.level_name || '').toLowerCase().includes(q);
  });

  const openDetail = (cls) => {
    navigation.navigate('GroupClassDetail', {
      groupClass: cls,
      userInfo: { firstname, lastname, email, users_id },
    });
  };

  const renderClassCard = (cls) => {
    const seatsLeft = cls.seats_remaining ?? 0;
    return (
      <TouchableOpacity
        key={cls.class_id}
        style={[styles.card, cls.status === 'full' && styles.cardFull]}
        onPress={() => openDetail(cls)}
        activeOpacity={0.92}
      >
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.className}>{cls.name}</Text>
            <Text style={styles.classSubtitle}>
              {cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''} · {cls.season_name}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: (STATUS_COLORS[cls.status] || '#94a3b8') + '22' }]}>
            <Text style={[styles.badgeText, { color: STATUS_COLORS[cls.status] || '#64748b' }]}>
              {statusLabel(cls.status)}
            </Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {dayLabel(cls.day_of_week)}s · {formatTime(cls.start_time)} · {cls.session_duration_minutes} min · {cls.total_sessions} sessions
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="person-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>{cls.instructor_name || 'Instructor to be assigned'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="people-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {seatsLeft > 0 ? `${seatsLeft} seat(s) remaining` : 'Class full — waitlist available'} · {cls.enrolled_count}/{cls.max_students} enrolled
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.classPrice}>${Number(cls.price || 0).toFixed(2)} <Text style={styles.classPriceUnit}>/ {cls.total_sessions}-lesson package</Text></Text>
          <View style={styles.viewDetailsButton}>
            <Text style={styles.viewDetailsText}>View Details</Text>
            <Ionicons name="chevron-forward" size={16} color={ACCENT_CYAN} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="people-circle" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Group Lessons</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <View style={styles.filterBar}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color="#94a3b8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by subject, class name, or level..."
              placeholderTextColor="#94a3b8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <TouchableOpacity style={styles.seasonFilterButton} onPress={pickSeasonFilter}>
            <Ionicons name="calendar" size={16} color={ACCENT_CYAN} />
            <Text style={styles.seasonFilterText} numberOfLines={1}>
              {selectedSeason ? selectedSeason.name : 'All Seasons'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={ACCENT_CYAN} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {loading ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color={ACCENT_CYAN} />
                <Text style={styles.loadingText}>Loading group lessons...</Text>
              </View>
            </View>
          ) : filteredClasses.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyCard}>
                <Ionicons name="people-outline" size={64} color="#94a3b8" />
                <Text style={styles.emptyText}>No group classes found</Text>
                <Text style={styles.emptySubtext}>
                  {selectedSeason
                    ? `There are no open classes for ${selectedSeason.name} yet. Try another season.`
                    : 'Check back soon — new seasons and classes are added regularly.'}
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ paddingBottom: 24 }}>
              {filteredClasses.map(renderClassCard)}
            </View>
          )}
        </ScrollView>

        <ListPickerModal
          visible={seasonPickerVisible}
          title="Filter by Season"
          options={seasonFilterOptions}
          selectedValue={selectedSeasonId == null ? '' : String(selectedSeasonId)}
          onSelect={(value) => setSelectedSeasonId(value === '' ? null : Number(value))}
          onClose={() => setSeasonPickerVisible(false)}
        />
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
  },
  backButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  headerRight: { width: 40 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  filterBar: { paddingHorizontal: 20, marginBottom: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'web' ? 10 : 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 14, color: '#0f172a' },
  seasonFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 260,
  },
  seasonFilterText: { fontSize: 13, fontWeight: '600', color: '#0f172a', marginHorizontal: 8, flexShrink: 1 },
  content: { flex: 1, paddingHorizontal: 20 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardFull: {
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 },
  className: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  classSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  detailText: { fontSize: 12, color: '#475569', marginLeft: 8, flex: 1 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 12,
    marginTop: 8,
  },
  classPrice: { fontSize: 16, fontWeight: '800', color: BRAND_GREEN },
  classPriceUnit: { fontSize: 11, fontWeight: '500', color: '#64748b' },
  viewDetailsButton: { flexDirection: 'row', alignItems: 'center' },
  viewDetailsText: { fontSize: 13, fontWeight: '700', color: ACCENT_CYAN, marginRight: 4 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: { color: '#0f172a', fontSize: 16, fontWeight: '600', marginTop: 16, textAlign: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 60, marginBottom: 40 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 340,
  },
  emptyText: { fontSize: 18, color: '#0f172a', fontWeight: '700', marginTop: 16, textAlign: 'center' },
  emptySubtext: { color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
});

export default BrowseGroupLessonsScreen;
