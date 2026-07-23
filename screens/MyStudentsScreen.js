/**
 * MyStudentsScreen
 * ----------------
 * Instructor screen. Lists every learner the instructor has booked lessons
 * with, grouped per subject. Tap a (learner, subject) row -> AwardBadgeModal
 * opens for that pair so the instructor can award/revoke skills.
 *
 * Endpoint: GET /instructor/:instructorId/students
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  TextInput,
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
  pageBg: '#f8fafc',
};

const MyStudentsScreen = ({ navigation, route }) => {
  // instructorId can come from route OR AsyncStorage (instructor's own dashboard)
  const routeInstructorId = route?.params?.instructorId;
  const [instructorId, setInstructorId] = useState(routeInstructorId || null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // { studentId, dependentId, typeId, subject, learnerName }

  useEffect(() => {
    (async () => {
      if (!instructorId) {
        try {
          const stored = await AsyncStorage.getItem('instructor_id');
          if (stored) setInstructorId(parseInt(stored, 10));
        } catch (e) {}
      }
    })();
  }, []);

  const load = useCallback(async () => {
    if (!instructorId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(buildApiUrl(`/instructor/${instructorId}/students`));
      const data = await res.json();
      setStudents(data.students || []);
    } catch (e) {
      setStudents([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [instructorId]);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const filtered = students.filter(s =>
    !search ||
    (s.learner_name || '').toLowerCase().includes(search.toLowerCase()) ||
    s.subjects.some(sub => (sub.subject || '').toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My Students</Text>
          <Text style={styles.headerSub}>Award skill badges per subject</Text>
        </View>
      </LinearGradient>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={C.slate} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search learner or subject..."
          placeholderTextColor="#94a3b8"
          style={styles.searchInput}
        />
      </View>

      {!instructorId ? (
        <View style={styles.loadingBox}>
          <Ionicons name="alert-circle-outline" size={40} color={C.slate} />
          <Text style={styles.dim}>No instructor account detected.</Text>
        </View>
      ) : loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.loadingBox}>
          <Ionicons name="people-outline" size={40} color={C.slate} />
          <Text style={styles.dim}>No students yet.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 30 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.primary]} />}
        >
          {filtered.map((s) => (
            <View key={`${s.student_id}-${s.dependent_id ?? 'self'}`} style={styles.studentCard}>
              <View style={styles.studentHead}>
                <Ionicons name="person-circle-outline" size={28} color={C.primaryDark} />
                <Text style={styles.studentName}>{s.learner_name}</Text>
              </View>
              <View style={styles.subjectsRow}>
                {s.subjects.map((sub) => (
                  <TouchableOpacity
                    key={sub.type_id}
                    style={styles.subjectChip}
                    activeOpacity={0.7}
                    onPress={() => setModal({
                      studentId: s.student_id,
                      dependentId: s.dependent_id ?? null,
                      typeId: sub.type_id,
                      subject: sub.subject,
                      learnerName: s.learner_name,
                    })}
                  >
                    <Ionicons name="ribbon-outline" size={14} color={C.primaryDark} />
                    <Text style={styles.subjectName}>{sub.subject || 'Subject'}</Text>
                    <Text style={styles.subjectMeta}>{sub.booking_count} lessons</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <AwardBadgeModal
        visible={!!modal}
        onClose={() => setModal(null)}
        studentId={modal?.studentId}
        dependentId={modal?.dependentId ?? null}
        typeId={modal?.typeId}
        subjectName={modal?.subject || ''}
        learnerName={modal?.learnerName || ''}
        instructorId={instructorId}
      />
    </SafeAreaView>
  );
};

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

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    margin: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    gap: 6,
  },
  searchInput: { flex: 1, color: C.slateDark, padding: 0 },

  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  dim: { color: C.slate, marginTop: 10, textAlign: 'center' },

  studentCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
  },
  studentHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 8 },
  studentName: { fontWeight: '700', color: C.slateDark, fontSize: 15 },

  subjectsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  subjectName: { color: C.primaryDark, fontWeight: '700', fontSize: 13 },
  subjectMeta: { color: C.slate, fontSize: 11 },
});

export default MyStudentsScreen;
