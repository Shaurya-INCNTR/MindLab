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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

// BrowseCampsScreen — Summer Camps, Phase F (parent-facing).
// Entirely new screen, parallel-but-separate from BrowseGroupLessonsScreen.
// Talks ONLY to the public, read-only /summer-camps/... routes — never
// touches /group-lessons/... or any private-lesson endpoint/table.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const STATUS_COLORS = { open: '#4CAF50', full: '#FF9800' };

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

const weekKey = (camp) => `${camp.week_start_date}_${camp.week_end_date}`;

const BrowseCampsScreen = ({ navigation, route }) => {
  const { firstname, lastname, email, users_id } = route.params || {};

  const [seasons, setSeasons] = useState([]);
  const [camps, setCamps] = useState([]);
  const [addonAvailability, setAddonAvailability] = useState({}); // { camp_id: boolean }
  const [selectedSeasonId, setSelectedSeasonId] = useState(null);
  const [collapsedWeeks, setCollapsedWeeks] = useState({}); // { weekKey: true } when collapsed
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seasonPickerVisible, setSeasonPickerVisible] = useState(false);

  useFocusEffect(useCallback(() => {
    loadSeasons();
  }, []));

  useEffect(() => {
    if (selectedSeasonId) loadCamps(selectedSeasonId);
  }, [selectedSeasonId]);

  const loadSeasons = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('/summer-camps/seasons'));
      if (response.ok) {
        const data = await response.json();
        const list = data.seasons || [];
        setSeasons(list);
        if (list.length > 0) {
          setSelectedSeasonId(list[0].season_id);
        } else {
          setLoading(false);
        }
      } else {
        setLoading(false);
        WebCompatibleAlert.alert('Error', 'Failed to load summer camp seasons');
      }
    } catch (error) {
      console.error('Error loading camp seasons:', error);
      setLoading(false);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const loadCamps = async (seasonId) => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl(`/summer-camps/camps?season_id=${seasonId}`));
      if (response.ok) {
        const data = await response.json();
        const list = data.camps || [];
        setCamps(list);
        loadAddonAvailability(list);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load camp weeks');
      }
    } catch (error) {
      console.error('Error loading camps:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const loadAddonAvailability = async (campList) => {
    try {
      const results = await Promise.all(
        campList.map(async (camp) => {
          try {
            const response = await fetch(buildApiUrl(`/summer-camps/camps/${camp.camp_id}/addons`));
            if (!response.ok) return [camp.camp_id, false];
            const data = await response.json();
            return [camp.camp_id, (data.addons || []).length > 0];
          } catch {
            return [camp.camp_id, false];
          }
        })
      );
      setAddonAvailability(Object.fromEntries(results));
    } catch (error) {
      console.error('Error loading camp addon availability:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    if (selectedSeasonId) await loadCamps(selectedSeasonId);
    setRefreshing(false);
  };

  const seasonOptions = seasons.map((s) => ({
    label: `${s.name} (${formatShortDate(s.start_date)} – ${formatShortDate(s.end_date)})`,
    value: String(s.season_id),
  }));
  const selectedSeason = seasons.find((s) => s.season_id === selectedSeasonId);

  const weekGroups = (() => {
    const byWeek = {};
    for (const camp of camps) {
      const key = weekKey(camp);
      if (!byWeek[key]) byWeek[key] = { week_start_date: camp.week_start_date, week_end_date: camp.week_end_date, camps: [] };
      byWeek[key].camps.push(camp);
    }
    return Object.values(byWeek).sort((a, b) => (a.week_start_date < b.week_start_date ? -1 : 1));
  })();

  const toggleWeek = (key) => {
    setCollapsedWeeks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openDetail = (camp) => {
    navigation.navigate('CampDetail', {
      camp,
      userInfo: { firstname, lastname, email, users_id },
    });
  };

  const renderCampCard = (camp) => {
    const seatsLeft = camp.seats_remaining ?? 0;
    const hasAddon = !!addonAvailability[camp.camp_id];
    return (
      <TouchableOpacity
        key={camp.camp_id}
        style={[styles.card, camp.status === 'full' && styles.cardFull]}
        onPress={() => openDetail(camp)}
        activeOpacity={0.92}
      >
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.campName}>{camp.name}</Text>
            <Text style={styles.campSubtitle}>{camp.subject_name || 'Camp Week'}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: (STATUS_COLORS[camp.status] || '#94a3b8') + '22' }]}>
            <Text style={[styles.badgeText, { color: STATUS_COLORS[camp.status] || '#64748b' }]}>
              {statusLabel(camp.status)}
            </Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            Mon-Fri · {formatTime12(camp.daily_start_time)} - {formatTime12(camp.daily_end_time)}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="person-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {camp.instructor_first_name ? `${camp.instructor_first_name} ${camp.instructor_last_name}` : 'Instructor to be assigned'}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="people-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {seatsLeft > 0 ? `${seatsLeft} seat(s) remaining` : 'Week full — waitlist available'}
          </Text>
        </View>

        {hasAddon && (
          <View style={styles.addonBadge}>
            <Ionicons name="add-circle" size={13} color={ACCENT_CYAN} />
            <Text style={styles.addonBadgeText}>Extended Care available</Text>
          </View>
        )}

        <View style={styles.cardFooter}>
          <Text style={styles.campPrice}>${Number(camp.price || 0).toFixed(2)} <Text style={styles.campPriceUnit}>/ week</Text></Text>
          <View style={styles.viewDetailsButton}>
            <Text style={styles.viewDetailsText}>View Details</Text>
            <Ionicons name="chevron-forward" size={16} color={ACCENT_CYAN} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderWeekSection = (group) => {
    const key = `${group.week_start_date}_${group.week_end_date}`;
    const collapsed = !!collapsedWeeks[key];
    return (
      <View key={key} style={styles.weekSection}>
        <TouchableOpacity style={styles.weekHeader} onPress={() => toggleWeek(key)} activeOpacity={0.8}>
          <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-down'} size={18} color="#0f172a" />
          <Text style={styles.weekHeaderText}>
            {formatShortDate(group.week_start_date)} – {formatShortDate(group.week_end_date)}
          </Text>
          <Text style={styles.weekHeaderCount}>{group.camps.length} camp{group.camps.length === 1 ? '' : 's'}</Text>
        </TouchableOpacity>
        {!collapsed && group.camps.map(renderCampCard)}
      </View>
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
            <Ionicons name="sunny" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Summer Camps</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        {seasons.length > 0 && (
          <View style={styles.filterBar}>
            <TouchableOpacity style={styles.seasonFilterButton} onPress={() => setSeasonPickerVisible(true)}>
              <Ionicons name="calendar" size={16} color={ACCENT_CYAN} />
              <Text style={styles.seasonFilterText} numberOfLines={1}>
                {selectedSeason ? selectedSeason.name : 'Select Season'}
              </Text>
              <Ionicons name="chevron-down" size={14} color={ACCENT_CYAN} />
            </TouchableOpacity>
          </View>
        )}

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {loading ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color={ACCENT_CYAN} />
                <Text style={styles.loadingText}>Loading summer camps...</Text>
              </View>
            </View>
          ) : weekGroups.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyCard}>
                <Ionicons name="sunny-outline" size={64} color="#94a3b8" />
                <Text style={styles.emptyText}>No camp weeks found</Text>
                <Text style={styles.emptySubtext}>
                  {seasons.length === 0
                    ? "Check back soon — we'll publish next summer's camp weeks here."
                    : `There are no open camp weeks for ${selectedSeason?.name || 'this season'} yet.`}
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ paddingBottom: 24 }}>
              {weekGroups.map(renderWeekSection)}
            </View>
          )}
        </ScrollView>

        <ListPickerModal
          visible={seasonPickerVisible}
          title="Select Season"
          options={seasonOptions}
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
    maxWidth: 280,
  },
  seasonFilterText: { fontSize: 13, fontWeight: '600', color: '#0f172a', marginHorizontal: 8, flexShrink: 1 },
  content: { flex: 1, paddingHorizontal: 20 },
  weekSection: { marginBottom: 8 },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 8,
  },
  weekHeaderText: { fontSize: 15, fontWeight: '800', color: '#0f172a', flex: 1 },
  weekHeaderCount: { fontSize: 12, fontWeight: '600', color: '#64748b' },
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
  campName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  campSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  detailText: { fontSize: 12, color: '#475569', marginLeft: 8, flex: 1 },
  addonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#e0f2fe',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 6,
    gap: 4,
  },
  addonBadgeText: { fontSize: 11, fontWeight: '700', color: ACCENT_CYAN },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 12,
    marginTop: 10,
  },
  campPrice: { fontSize: 16, fontWeight: '800', color: BRAND_GREEN },
  campPriceUnit: { fontSize: 11, fontWeight: '500', color: '#64748b' },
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

export default BrowseCampsScreen;
