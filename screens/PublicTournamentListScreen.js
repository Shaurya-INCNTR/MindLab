import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TouchableOpacity, ActivityIndicator, Platform, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';

const IS_WEB = Platform.OS === 'web';

const C = {
  cream:    '#faf8f5',
  white:    '#ffffff',
  charcoal: '#1c1917',
  stone:    '#78716c',
  stone2:   '#a8a29e',
  amber:    '#d97706',
  amberLt:  '#fef3c7',
  green:    '#059669',
  border:   '#e7e2d8',
  blue:     '#1e40af',
  blueMid:  '#2563eb',
  blueLt:   '#dbeafe',
};

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function formatTime(timeStr) {
  if (!timeStr) return null;
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h)) return null;
  const period = h >= 12 ? 'pm' : 'am';
  const hour = h % 12 || 12;
  return m ? `${hour}:${String(m).padStart(2, '0')}${period}` : `${hour}${period}`;
}

function monthKey(dateStr) {
  if (!dateStr) return '9999-99'; // no-date entries go last
  const d = new Date(dateStr + 'T00:00:00');
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key) {
  if (key === '9999-99') return 'Date TBD';
  const [year, mon] = key.split('-').map(Number);
  return `${MONTH_NAMES[mon - 1]} ${year}`;
}

function isRegistrationOpen(t) {
  if (t.status?.toLowerCase() !== 'active') return false;
  if (!t.registration_deadline) return true;
  return new Date(t.registration_deadline + 'T23:59:59') >= new Date();
}

function groupByMonth(tournaments) {
  const map = {};
  for (const t of tournaments) {
    const key = monthKey(t.start_date);
    if (!map[key]) map[key] = [];
    map[key].push(t);
  }
  const sorted = Object.keys(map).sort();
  return sorted.map(key => ({ key, label: monthLabel(key), items: map[key] }));
}

export default function PublicTournamentListScreen({ navigation }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchTournaments = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      setError(null);
      const res = await fetch(buildApiUrl('public/tournaments'));
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load tournaments');
      const all = (data.tournaments || []).sort((a, b) => {
        const da = a.start_date ? new Date(a.start_date) : new Date('9999-12-31');
        const db = b.start_date ? new Date(b.start_date) : new Date('9999-12-31');
        return da - db;
      });
      setGroups(groupByMonth(all));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchTournaments(); }, [fetchTournaments]));

  const onRefresh = () => { setRefreshing(true); fetchTournaments(true); };

  const handleTournamentPress = (t) => {
    navigation.navigate('PublicTournamentDetail', { tournamentId: t.tournament_id });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={C.blue} />
          <Text style={styles.loadingText}>Loading tournaments...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={C.charcoal} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chess Tournaments</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.blue} />}
      >
        {error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={20} color="#dc2626" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {groups.length === 0 && !error && (
          <View style={styles.emptyBox}>
            <Ionicons name="trophy-outline" size={48} color={C.stone2} />
            <Text style={styles.emptyText}>No tournaments listed yet.</Text>
          </View>
        )}

        {groups.map(group => (
          <View key={group.key} style={styles.monthBlock}>
            <View style={styles.monthHeader}>
              <Text style={styles.monthLabel}>{group.label}</Text>
            </View>
            {group.items.map((t, idx) => {
              const open = isRegistrationOpen(t);
              const dateStr = formatDate(t.start_date);
              const timeStr = formatTime(t.start_time);
              const prefix = [dateStr, timeStr].filter(Boolean).join(' – ');
              const line = prefix
                ? `${prefix} | ${t.name_of_tournament}`
                : t.name_of_tournament;

              return (
                <TouchableOpacity
                  key={t.tournament_id}
                  style={[styles.entry, idx < group.items.length - 1 && styles.entryBorder]}
                  onPress={() => handleTournamentPress(t)}
                  activeOpacity={0.7}
                >
                  <View style={styles.entryLeft}>
                    {open && <View style={styles.openDot} />}
                    <Text style={[styles.entryText, open && styles.entryOpen]} numberOfLines={2}>
                      {line}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={open ? C.amber : C.stone2}
                    style={{ marginLeft: 6 }}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}

        <View style={styles.legend}>
          <View style={styles.legendRow}>
            <View style={styles.openDot} />
            <Text style={styles.legendText}>Registration open</Text>
          </View>
          <Text style={styles.legendSub}>Tap any tournament to view details and register.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.cream },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 12, fontSize: 14, color: C.stone },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backBtn: { padding: 4 },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: C.charcoal,
    letterSpacing: 0.3,
  },
  scroll: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  errorText: { flex: 1, fontSize: 13, color: '#dc2626' },
  emptyBox: { alignItems: 'center', marginTop: 60, gap: 12 },
  emptyText: { fontSize: 15, color: C.stone2 },
  monthBlock: {
    marginBottom: 16,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.white,
    ...(IS_WEB ? { boxShadow: '0 1px 4px rgba(0,0,0,0.07)' } : {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.07,
      shadowRadius: 4,
      elevation: 2,
    }),
  },
  monthHeader: {
    backgroundColor: C.blue,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  monthLabel: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  entryBorder: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  entryLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  openDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.amber,
    marginRight: 8,
    flexShrink: 0,
  },
  entryText: { flex: 1, fontSize: 14, color: C.charcoal, lineHeight: 20 },
  entryOpen: { color: C.amber, fontWeight: '600' },
  legend: { marginTop: 8, alignItems: 'center', paddingBottom: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontSize: 12, color: C.stone },
  legendSub: { fontSize: 11, color: C.stone2, marginTop: 4, textAlign: 'center' },
});
