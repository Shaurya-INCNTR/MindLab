import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// GroupEnrollmentScreen — Phase 1, Stage 7 (GL-02/GL-03).
// Entirely new enrollment flow for the group-lesson 10-lesson package.
// Reads the shared, read-only /dependents/<parent_users_id> list (the same
// learner-identity data Private Lessons booking already reads). Collects the
// learner selection here, then hands off to GroupPaymentScreen — which is the
// only screen that writes to /group-lessons/classes/<id>/enroll — never
// touches private_lesson_bookings, lesson_packages, or booking_cart.

const BRAND_GREEN = '#7AC143';

const GroupEnrollmentScreen = ({ navigation, route }) => {
  const { groupClass, userInfo } = route.params || {};
  const cls = groupClass || {};
  const { firstname, lastname, users_id } = userInfo || {};

  const [dependents, setDependents] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState([]); // 0 = self, dependent_id otherwise
  const [waitlistIfFull, setWaitlistIfFull] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDependents();
  }, []);

  const loadDependents = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl(`/dependents/${users_id}`));
      if (response.ok) {
        const data = await response.json();
        setDependents(data.dependents || []);
      }
    } catch (error) {
      console.error('Error loading dependents for group enrollment:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleLearner = (key) => {
    setSelectedKeys((prev) => (
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    ));
  };

  const totalPrice = Number(cls.price || 0) * selectedKeys.length;

  const handleContinue = () => {
    if (selectedKeys.length === 0) {
      WebCompatibleAlert.alert('Select Learners', 'Choose at least one learner to enroll in this class.');
      return;
    }

    const learners = selectedKeys.map((key) => (key === 0 ? {} : { dependent_id: key }));
    const learnerLabels = selectedKeys.map((key) => {
      if (key === 0) return `${firstname || ''} ${lastname || ''}`.trim() || 'Myself';
      const dep = dependents.find((d) => d.dependent_id === key);
      return dep ? `${dep.first_name} ${dep.last_name}` : 'Dependent';
    });

    navigation.navigate('GroupPayment', {
      groupClass: cls,
      learners,
      learnerLabels,
      userInfo,
      waitlistIfFull,
    });
  };

  const renderLearnerRow = (key, label, sublabel) => {
    const checked = selectedKeys.includes(key);
    return (
      <TouchableOpacity
        key={key}
        style={[styles.learnerRow, checked && styles.learnerRowChecked]}
        onPress={() => toggleLearner(key)}
        activeOpacity={0.85}
      >
        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
          {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.learnerName}>{label}</Text>
          {!!sublabel && <Text style={styles.learnerSublabel}>{sublabel}</Text>}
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
            <Text style={styles.headerTitle} numberOfLines={1}>Enroll in {cls.name}</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryClassName}>{cls.name}</Text>
            <Text style={styles.summarySubtitle}>{cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''} · {cls.season_name}</Text>
            <Text style={styles.summaryPrice}>
              ${Number(cls.price || 0).toFixed(2)} <Text style={styles.summaryPriceUnit}>per learner / {cls.total_sessions}-lesson package</Text>
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Who's enrolling?</Text>
            <Text style={styles.sectionHelp}>Select everyone you'd like to enroll in this class's package.</Text>
            {loading ? (
              <Text style={styles.loadingInline}>Loading your learners...</Text>
            ) : (
              <>
                {renderLearnerRow(0, `${firstname || ''} ${lastname || ''}`.trim() || 'Myself', 'Account holder')}
                {dependents.map((dep) => renderLearnerRow(
                  dep.dependent_id,
                  `${dep.first_name} ${dep.last_name}`,
                  dep.age != null ? `Dependent · age ${dep.age}` : 'Dependent'
                ))}
                {dependents.length === 0 && (
                  <Text style={styles.noDependentsText}>
                    No dependents on file yet. You can add them from your account profile, or enroll yourself above.
                  </Text>
                )}
              </>
            )}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>Join the waitlist if full</Text>
                <Text style={styles.sectionHelp}>
                  If there aren't enough open seats for everyone you selected, the remaining learner(s) will be placed on the waitlist instead of being rejected.
                </Text>
              </View>
              <Switch
                value={waitlistIfFull}
                onValueChange={setWaitlistIfFull}
                trackColor={{ false: '#cbd5e1', true: BRAND_GREEN }}
                thumbColor="#ffffff"
              />
            </View>
          </View>

          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Estimated total ({selectedKeys.length} learner{selectedKeys.length === 1 ? '' : 's'})</Text>
            <Text style={styles.totalValue}>${totalPrice.toFixed(2)}</Text>
          </View>

          <View style={{ height: 16 }} />
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitButton, selectedKeys.length === 0 && styles.submitButtonDisabled]}
            onPress={handleContinue}
            disabled={selectedKeys.length === 0}
            activeOpacity={0.9}
          >
            <Ionicons name="arrow-forward-circle" size={20} color="#fff" />
            <Text style={styles.submitButtonText}>Continue to Payment</Text>
          </TouchableOpacity>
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
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  content: { flex: 1, paddingHorizontal: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryClassName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  summarySubtitle: { fontSize: 12, color: '#64748b', marginTop: 4 },
  summaryPrice: { fontSize: 16, fontWeight: '700', color: BRAND_GREEN, marginTop: 10 },
  summaryPriceUnit: { fontSize: 12, fontWeight: '500', color: '#64748b' },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  sectionHelp: { fontSize: 12, color: '#64748b', marginTop: 4, lineHeight: 17 },
  loadingInline: { fontSize: 13, color: '#64748b', marginTop: 10 },
  learnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  learnerRowChecked: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxChecked: { borderColor: BRAND_GREEN, backgroundColor: BRAND_GREEN },
  learnerName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  learnerSublabel: { fontSize: 12, color: '#64748b', marginTop: 2 },
  noDependentsText: { fontSize: 12, color: '#94a3b8', marginTop: 12, lineHeight: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  totalCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { fontSize: 13, color: '#cbd5e1', flex: 1, marginRight: 12 },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#ffffff' },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 16,
  },
  submitButtonDisabled: { backgroundColor: '#94a3b8' },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 8 },
});

export default GroupEnrollmentScreen;
