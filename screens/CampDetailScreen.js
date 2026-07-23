import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// CampDetailScreen — Summer Camps, Phase F (parent-facing).
// Pure presentational + one read-only fetch of this camp's active addons.
// Talks ONLY to /summer-camps/camps/<id>/addons — no group-lesson code/tables.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const STATUS_COLORS = { open: '#4CAF50', full: '#FF9800', cancelled: '#ef4444', completed: '#64748b' };

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

const renderInfoRow = (icon, label, value) => (
  <View style={styles.infoRow}>
    <View style={styles.infoIconWrap}>
      <Ionicons name={icon} size={18} color={ACCENT_CYAN} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  </View>
);

const CampDetailScreen = ({ navigation, route }) => {
  const { camp, userInfo } = route.params || {};
  const [addons, setAddons] = useState([]);
  const [loadingAddons, setLoadingAddons] = useState(true);

  useEffect(() => {
    loadAddons();
  }, []);

  const loadAddons = async () => {
    try {
      const response = await fetch(buildApiUrl(`/summer-camps/camps/${camp.camp_id}/addons`));
      if (response.ok) {
        const data = await response.json();
        setAddons(data.addons || []);
      }
    } catch (error) {
      console.error('Error loading camp addons:', error);
    } finally {
      setLoadingAddons(false);
    }
  };

  const seatsLeft = camp.seats_remaining ?? 0;
  const ctaDisabled = camp.status === 'cancelled' || camp.status === 'completed';
  const ctaLabel = seatsLeft > 0 ? 'Enroll Now' : 'Join Waitlist';

  const handleEnroll = () => {
    navigation.navigate('CampEnrollment', { camp, userInfo, addons });
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Camp Details</Text>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroHeaderRow}>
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
            {camp.description ? <Text style={styles.campDescription}>{camp.description}</Text> : null}
            <Text style={styles.campPrice}>
              ${Number(camp.price || 0).toFixed(2)} <Text style={styles.campPriceUnit}>/ week, per child</Text>
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Schedule</Text>
            {renderInfoRow('calendar', 'Camp Week', `${formatShortDate(camp.week_start_date)} – ${formatShortDate(camp.week_end_date)}`)}
            {renderInfoRow('time', 'Daily Hours', `${formatTime12(camp.daily_start_time)} - ${formatTime12(camp.daily_end_time)}`)}
            {renderInfoRow('repeat', 'Days', camp.days_of_week || 'Monday–Friday')}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Instructor</Text>
            {renderInfoRow(
              'person',
              'Led By',
              camp.instructor_first_name ? `${camp.instructor_first_name} ${camp.instructor_last_name}` : 'To be assigned'
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Class Size</Text>
            {renderInfoRow('people', 'Seats Remaining', seatsLeft > 0 ? `${seatsLeft} of ${camp.max_students}` : 'Full — waitlist available')}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Extended Care</Text>
            {loadingAddons ? (
              <ActivityIndicator color={ACCENT_CYAN} style={{ marginVertical: 8 }} />
            ) : addons.length === 0 ? (
              <Text style={styles.muted}>No add-ons available for this camp week.</Text>
            ) : (
              addons.map((addon) => (
                <View key={addon.addon_id} style={styles.addonRow}>
                  <Ionicons name="add-circle-outline" size={18} color={ACCENT_CYAN} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.addonName}>{addon.name}</Text>
                    {addon.description ? <Text style={styles.addonDescription}>{addon.description}</Text> : null}
                  </View>
                  <Text style={styles.addonPrice}>
                    ${Number(addon.price_per_unit || 0).toFixed(2)}/{addon.unit_label || 'drop-in'}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={{ height: 110 }} />
        </ScrollView>

        <View style={styles.footer}>
          {ctaDisabled ? (
            <View style={styles.ctaButtonDisabled}>
              <Text style={styles.ctaButtonDisabledText}>
                This camp week is {camp.status === 'cancelled' ? 'cancelled' : 'no longer available'}.
              </Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.ctaButton} onPress={handleEnroll} activeOpacity={0.9}>
              <Text style={styles.ctaButtonText}>{ctaLabel}</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" />
            </TouchableOpacity>
          )}
        </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
  },
  backButton: { backgroundColor: '#ffffff', borderRadius: 12, padding: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  headerRight: { width: 40 },
  content: { flex: 1, paddingHorizontal: 20 },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    marginTop: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  campName: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  campSubtitle: { fontSize: 13, color: '#64748b', marginTop: 3 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  campDescription: { fontSize: 14, color: '#475569', marginTop: 12, lineHeight: 20 },
  campPrice: { fontSize: 22, fontWeight: '800', color: BRAND_GREEN, marginTop: 14 },
  campPriceUnit: { fontSize: 12, fontWeight: '500', color: '#64748b' },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  infoIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  infoValue: { fontSize: 14, color: '#0f172a', fontWeight: '600', marginTop: 2 },
  muted: { fontSize: 13, color: '#94a3b8', fontStyle: 'italic' },
  addonRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  addonName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  addonDescription: { fontSize: 12, color: '#64748b', marginTop: 1 },
  addonPrice: { fontSize: 13, fontWeight: '700', color: ACCENT_CYAN },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  ctaButton: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  ctaButtonDisabled: {
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaButtonDisabledText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
});

export default CampDetailScreen;
