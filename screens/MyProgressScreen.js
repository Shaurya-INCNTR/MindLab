/**
 * MyProgressScreen
 * ----------------
 * Read-only view for a student (or parent picking a dependent) of their
 * earned skill badges per subject they have lessons in.
 *
 * - If the logged in user has dependents -> show a learner picker
 *   ("Myself" + each dependent).
 * - For the selected learner, fetch their subjects (lesson types they have
 *   bookings in) and let them tap one to open the AwardBadgeModal in
 *   read-only mode.
 *
 * Endpoints:
 *   GET /dependents/:parentUsersId
 *   GET /learner/subjects?student_id=...&dependent_id=...
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  SafeAreaView,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import AwardBadgeModal from '../components/AwardBadgeModal';

const C = {
  primary: '#16a34a',
  primaryDark: '#15803d',
  primaryLight: '#ecfdf5',
  border: '#e2e8f0',
  slate: '#64748b',
  slateDark: '#0f172a',
  amber: '#f59e0b',
  pageBg: '#f8fafc',
};

const MyProgressScreen = ({ navigation, route }) => {
  const params = (route && route.params) || {};
  const [me, setMe] = useState(null); // { users_id, firstname, lastname }
  const [dependents, setDependents] = useState([]);
  const [selected, setSelected] = useState(null); // { kind: 'self'|'dep', id, name }
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState(null);
  const [debugInfo, setDebugInfo] = useState('');

  // bootstrap: read user from route params first, fall back to AsyncStorage
  useEffect(() => {
    (async () => {
      try {
        let uid = params.users_id ? String(params.users_id) : null;
        let fn = params.firstname || null;
        let ln = params.lastname || null;
        if (!uid) {
          const [sUid, sFn, sLn] = await Promise.all([
            AsyncStorage.getItem('users_id'),
            AsyncStorage.getItem('firstname'),
            AsyncStorage.getItem('lastname'),
          ]);
          uid = sUid;
          fn = fn || sFn;
          ln = ln || sLn;
        }
        if (!uid) {
          setLoading(false);
          setDebugInfo('No users_id found. Please log in again.');
          return;
        }
        const myInfo = {
          users_id: uid, // UUID string — do NOT parseInt
          firstname: fn || '',
          lastname: ln || '',
        };
        setMe(myInfo);
        setSelected({
          kind: 'self',
          id: myInfo.users_id,
          name: `${myInfo.firstname} ${myInfo.lastname}`.trim() || 'Myself',
        });

        // also load dependents
        try {
          const res = await fetch(buildApiUrl(`/dependents/${myInfo.users_id}`));
          const data = await res.json();
          if (res.ok && Array.isArray(data.dependents)) {
            setDependents(data.dependents);
            if (data.dependents.length > 0) {
              setDebugInfo('');
            }
          } else {
            setDebugInfo(`Dependents fetch returned status ${res.status}`);
          }
        } catch (e) {
          setDebugInfo(`Dependents fetch failed: ${e.message || e}`);
        }
      } catch (e) {
        setDebugInfo(`Init error: ${e.message || e}`);
      }
    })();
  }, [params.users_id]);

  // load subjects for the current learner
  const loadSubjects = useCallback(async () => {
    if (!selected || !me) return;
    try {
      setLoading(true);
      const params = new URLSearchParams({ student_id: String(me.users_id) });
      if (selected.kind === 'dep') {
        params.set('dependent_id', String(selected.id));
      }
      const res = await fetch(buildApiUrl(`/learner/subjects?${params.toString()}`));
      const data = await res.json();
      setSubjects(data.subjects || []);
    } catch (e) {
      setSubjects([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selected, me]);

  useEffect(() => { loadSubjects(); }, [loadSubjects]);

  const onRefresh = () => {
    setRefreshing(true);
    loadSubjects();
  };

  if (!me) {
    return (
      <SafeAreaView style={styles.safe}>
        <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Progress</Text>
        </LinearGradient>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={C.slate} />
          <Text style={styles.dim}>Please log in to view your progress.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const learnerName = selected?.name || '';

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My Progress</Text>
          <Text style={styles.headerSub}>Badges earned across your lessons</Text>
        </View>
      </LinearGradient>

      {dependents.length > 0 && (
        <View style={styles.pickerBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chip
              active={selected?.kind === 'self'}
              label={`${me.firstname || 'Myself'}`}
              icon="person"
              onPress={() => setSelected({
                kind: 'self',
                id: me.users_id,
                name: `${me.firstname} ${me.lastname}`.trim() || 'Myself',
              })}
            />
            {dependents.map(d => {
              const isActive = selected?.kind === 'dep' && selected.id === d.dependent_id;
              return (
                <Chip
                  key={d.dependent_id}
                  active={isActive}
                  label={`${d.first_name || ''} ${d.last_name || ''}`.trim() || 'Dependent'}
                  icon="happy-outline"
                  onPress={() => setSelected({
                    kind: 'dep',
                    id: d.dependent_id,
                    name: `${d.first_name || ''} ${d.last_name || ''}`.trim() || 'Dependent',
                  })}
                />
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      ) : subjects.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="trophy-outline" size={40} color={C.slate} />
          <Text style={styles.dim}>
            No badges or lessons yet for {learnerName || 'this learner'}.
          </Text>
          {dependents.length > 0 && selected?.kind === 'self' && (
            <Text style={[styles.dim, { fontSize: 12, marginTop: 6 }]}>
              Tip: tap a child above to see their badges.
            </Text>
          )}
          {dependents.length === 0 && debugInfo ? (
            <Text style={[styles.dim, { fontSize: 11, marginTop: 8, color: '#94a3b8' }]}>
              {debugInfo}
            </Text>
          ) : null}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.primary]} />}
        >
          {subjects.map(sub => (
            <TouchableOpacity
              key={sub.type_id}
              style={styles.subjectCard}
              activeOpacity={0.85}
              onPress={() => setModal({
                typeId: sub.type_id,
                subject: sub.subject,
              })}
            >
              <View style={styles.subjectIcon}>
                <Ionicons name="ribbon" size={26} color={C.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.subjectName}>{sub.subject || 'Subject'}</Text>
                <Text style={styles.subjectMeta}>
                  {sub.earned_count || 0} badge{(sub.earned_count || 0) === 1 ? '' : 's'} earned
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.slate} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <AwardBadgeModal
        visible={!!modal}
        onClose={() => { setModal(null); loadSubjects(); }}
        studentId={me.users_id}
        dependentId={selected?.kind === 'dep' ? selected.id : null}
        typeId={modal?.typeId}
        subjectName={modal?.subject || ''}
        learnerName={learnerName}
        instructorId={null}
        readOnly
      />
    </SafeAreaView>
  );
};

const Chip = ({ active, label, icon, onPress }) => (
  <TouchableOpacity
    onPress={onPress}
    style={[styles.chip, active && styles.chipActive]}
  >
    <Ionicons name={icon} size={14} color={active ? C.primaryDark : C.slate} />
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.pageBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  backBtn: { padding: 6, marginRight: 6 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#cbd5e1', fontSize: 12 },

  pickerBar: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    marginRight: 8,
    backgroundColor: '#fff',
    gap: 6,
  },
  chipActive: { backgroundColor: C.primaryLight, borderColor: C.primary },
  chipText: { color: C.slate, fontWeight: '600' },
  chipTextActive: { color: C.primaryDark },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  dim: { color: C.slate, marginTop: 10, textAlign: 'center' },

  subjectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
    gap: 12,
  },
  subjectIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: C.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  subjectName: { fontWeight: '700', color: C.slateDark, fontSize: 15 },
  subjectMeta: { color: C.slate, fontSize: 12, marginTop: 2 },
});

export default MyProgressScreen;
