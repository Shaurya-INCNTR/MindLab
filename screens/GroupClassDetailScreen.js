import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// GroupClassDetailScreen — Phase 1, Stage 7 (GL-06).
// Pure presentational detail view: receives the full class row chosen on
// BrowseGroupLessonsScreen via route.params (same "pass the selected object
// forward" pattern PrivateLessonDetailScreen uses) — no extra network calls,
// and no shared state with any private-lesson screen.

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
const formatEndTime = (time24, durationMinutes) => {
  if (!time24 || !durationMinutes) return '';
  const [hourStr, minStr] = time24.split(':');
  const start = new Date(2000, 0, 1, parseInt(hourStr, 10), parseInt(minStr, 10));
  const end = new Date(start.getTime() + durationMinutes * 60000);
  return formatTime(`${end.getHours()}:${String(end.getMinutes()).padStart(2, '0')}`);
};

const GroupClassDetailScreen = ({ navigation, route }) => {
  const { groupClass, userInfo } = route.params || {};
  const cls = groupClass || {};
  const seatsLeft = cls.seats_remaining ?? 0;
  const isClosed = ['cancelled', 'completed'].includes(cls.status);

  const handleEnroll = () => {
    navigation.navigate('GroupEnrollment', { groupClass: cls, userInfo });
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

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>Class Details</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.className}>{cls.name}</Text>
                <Text style={styles.classSubtitle}>
                  {cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: (STATUS_COLORS[cls.status] || '#94a3b8') + '22' }]}>
                <Text style={[styles.badgeText, { color: STATUS_COLORS[cls.status] || '#64748b' }]}>
                  {statusLabel(cls.status)}
                </Text>
              </View>
            </View>
            {!!cls.description && <Text style={styles.description}>{cls.description}</Text>}
            <Text style={styles.price}>
              ${Number(cls.price || 0).toFixed(2)}
              <Text style={styles.priceUnit}> / {cls.total_sessions}-lesson package</Text>
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Schedule</Text>
            {renderInfoRow('calendar-outline', 'Season', cls.season_name || '—')}
            {renderInfoRow('today-outline', 'Meets', `${dayLabel(cls.day_of_week)}s, ${formatTime(cls.start_time)}${cls.session_duration_minutes ? ` – ${formatEndTime(cls.start_time, cls.session_duration_minutes)}` : ''}`)}
            {renderInfoRow('time-outline', 'Session length', cls.session_duration_minutes ? `${cls.session_duration_minutes} minutes` : '—')}
            {renderInfoRow('repeat-outline', 'Total sessions', cls.total_sessions ? `${cls.total_sessions} sessions` : '—')}
            {renderInfoRow('calendar-number-outline', 'Dates', cls.start_date && cls.end_date ? `${cls.start_date} – ${cls.end_date}` : '—')}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Instructor</Text>
            {renderInfoRow('person-outline', 'Lead instructor', cls.instructor_name || 'To be assigned before the season starts')}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Class Size</Text>
            {renderInfoRow('people-outline', 'Enrolled', `${cls.enrolled_count ?? 0} of ${cls.max_students ?? '—'} seats filled`)}
            {renderInfoRow('checkmark-circle-outline', 'Seats remaining', seatsLeft > 0 ? `${seatsLeft} seat(s) open` : 'Class is full — you can join the waitlist')}
            {renderInfoRow('information-circle-outline', 'Minimum to run', cls.min_students ? `${cls.min_students} students` : '—')}
          </View>

          <View style={{ height: 16 }} />
        </ScrollView>

        <View style={styles.footer}>
          {isClosed ? (
            <View style={[styles.enrollButton, styles.enrollButtonDisabled]}>
              <Text style={styles.enrollButtonText}>
                {cls.status === 'cancelled' ? 'This class has been cancelled' : 'This class has ended'}
              </Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.enrollButton} onPress={handleEnroll} activeOpacity={0.9}>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.enrollButtonText}>
                {seatsLeft > 0 ? 'Enroll Now' : 'Join Waitlist'}
              </Text>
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
  headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  headerRight: { width: 40 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  content: { flex: 1, paddingHorizontal: 20 },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  className: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  classSubtitle: { fontSize: 13, color: '#64748b', marginTop: 4 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  description: { fontSize: 14, color: '#334155', marginTop: 12, lineHeight: 20 },
  price: { fontSize: 22, fontWeight: '800', color: BRAND_GREEN, marginTop: 14 },
  priceUnit: { fontSize: 12, fontWeight: '500', color: '#64748b' },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  infoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  infoValue: { fontSize: 14, color: '#0f172a', fontWeight: '600', marginTop: 2 },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  enrollButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 16,
  },
  enrollButtonDisabled: { backgroundColor: '#94a3b8' },
  enrollButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 8 },
});

export default GroupClassDetailScreen;
