import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  Modal,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// CampEnrollmentScreen — Summer Camps, Phase F (parent-facing).
// Dependent-only learner picker (camps have no "self/account holder" option —
// the backend /summer-camps/enroll route requires dependent_id for every
// learner). Reuses the generic /dependents/<id> read-only lookup the same
// way Group Lessons does, but talks to no group-lesson route.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const CampEnrollmentScreen = ({ navigation, route }) => {
  const { camp, userInfo, addons = [] } = route.params || {};
  const { users_id } = userInfo || {};

  const [dependents, setDependents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDependentIds, setSelectedDependentIds] = useState([]);
  // addonQuantities: { [dependent_id]: { [addon_id]: quantity } }
  const [addonQuantities, setAddonQuantities] = useState({});
  const [extendedCareOnly, setExtendedCareOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [enrolledModal, setEnrolledModal] = useState({ visible: false, names: [] });

  useEffect(() => {
    loadDependents();
  }, []);

  const loadDependents = async () => {
    setLoading(true);
    try {
      const response = await authFetch(`/dependents/${users_id}`);
      if (response.ok) {
        const data = await response.json();
        setDependents(data.dependents || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load children on this account');
      }
    } catch (error) {
      console.error('Error loading dependents:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const toggleDependent = (dependentId) => {
    setSelectedDependentIds((prev) =>
      prev.includes(dependentId) ? prev.filter((id) => id !== dependentId) : [...prev, dependentId]
    );
  };

  const adjustAddonQty = (dependentId, key, delta) => {
    setAddonQuantities((prev) => {
      const dependentQuantities = prev[dependentId] || {};
      const next = Math.max(0, Math.min(5, (dependentQuantities[key] || 0) + delta));
      return { ...prev, [dependentId]: { ...dependentQuantities, [key]: next } };
    });
  };

  const learnerBreakdown = useMemo(() => {
    return selectedDependentIds.map((dependentId) => {
      const dep = dependents.find((d) => d.dependent_id === dependentId);
      const dependentQuantities = addonQuantities[dependentId] || {};
      const addonLines = addons.flatMap((addon) => {
        if (addon.has_time_slots) {
          const bcQty = dependentQuantities[`${addon.addon_id}_before_care`] || 0;
          const acQty = dependentQuantities[`${addon.addon_id}_after_care`] || 0;
          return [
            ...(bcQty > 0 ? [{ addon, quantity: bcQty, slot_type: 'before_care' }] : []),
            ...(acQty > 0 ? [{ addon, quantity: acQty, slot_type: 'after_care' }] : []),
          ];
        }
        const qty = dependentQuantities[addon.addon_id] || 0;
        return qty > 0 ? [{ addon, quantity: qty }] : [];
      });
      const addonTotal = addonLines.reduce((sum, line) => sum + line.quantity * Number(addon_price(line.addon)), 0);
      const price = (extendedCareOnly ? 0 : Number(camp.price || 0)) + addonTotal;
      return { dependentId, dependent: dep, addonLines, price };
    });
  }, [selectedDependentIds, addonQuantities, dependents, extendedCareOnly]);

  function addon_price(addon) {
    return addon.price_per_unit || 0;
  }

  const totalPrice = learnerBreakdown.reduce((sum, l) => sum + l.price, 0);

  const handleContinue = async () => {
    if (selectedDependentIds.length === 0) {
      WebCompatibleAlert.alert('Select a Child', 'Please select at least one child to enroll.');
      return;
    }

    if (extendedCareOnly) {
      const missingAddon = selectedDependentIds.some((id) => {
        const qtys = addonQuantities[id] || {};
        return !Object.values(qtys).some((q) => q > 0);
      });
      if (missingAddon) {
        WebCompatibleAlert.alert('Select Extended Care', 'Please add at least one Extended Care drop-in for each child.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await authFetch(`/summer-camps/my-enrollments?student_id=${users_id}`);
      if (res.ok) {
        const data = await res.json();
        const activeEnrollments = (data.enrollments || []).filter(
          (e) => e.camp_id === camp.camp_id && (e.status === 'enrolled' || e.status === 'waitlisted')
        );
        const alreadyEnrolledNames = dependents
          .filter((d) => selectedDependentIds.includes(d.dependent_id) &&
            activeEnrollments.some((e) => e.dependent_id === d.dependent_id))
          .map((d) => `${d.first_name} ${d.last_name}`);

        if (alreadyEnrolledNames.length > 0) {
          setSubmitting(false);
          setEnrolledModal({ visible: true, names: alreadyEnrolledNames });
          return;
        }
      }
    } catch (_) {
      // network error — let payment screen handle the 409 if it happens
    }

    const learners = learnerBreakdown.map((l) => ({
      dependent_id: l.dependentId,
      addon_selections: l.addonLines.map((line) => ({
        addon_id: line.addon.addon_id,
        quantity: line.quantity,
        ...(line.slot_type ? { slot_type: line.slot_type } : {}),
      })),
    }));
    navigation.navigate('CampPayment', {
      camp,
      learners,
      learnerBreakdown,
      totalPrice,
      userInfo,
      extendedCareOnly,
    });
    setSubmitting(false);
  };

  const seatsLeft = camp.seats_remaining ?? 0;

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Enroll</Text>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <Text style={styles.campName}>{camp.name}</Text>
            <Text style={styles.campSubtitle}>
              {formatShortDate(camp.week_start_date)} – {formatShortDate(camp.week_end_date)}
              {extendedCareOnly
                ? ' · Extended Care only — no seat reserved'
                : ` · $${Number(camp.price || 0).toFixed(2)}/week`}
            </Text>
          </View>

          <View style={styles.ecToggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.ecToggleLabel}>Extended Care Only</Text>
              <Text style={styles.ecToggleSub}>Skip camp enrollment — purchase drop-ins only</Text>
            </View>
            <Switch
              value={extendedCareOnly}
              onValueChange={setExtendedCareOnly}
              trackColor={{ false: '#e2e8f0', true: ACCENT_CYAN }}
              thumbColor="#ffffff"
            />
          </View>

          {!extendedCareOnly && seatsLeft <= 0 && (
            <View style={styles.noticeBanner}>
              <Ionicons name="information-circle" size={16} color="#d97706" />
              <Text style={styles.noticeText}>
                This camp week is full. Enrolling will place selected children on the waitlist.
              </Text>
            </View>
          )}

          <Text style={styles.sectionLabel}>Select Children</Text>
          {loading ? (
            <ActivityIndicator color={ACCENT_CYAN} style={{ marginVertical: 20 }} />
          ) : dependents.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={36} color="#94a3b8" />
              <Text style={styles.emptyText}>No children found on this account.</Text>
              <Text style={styles.emptySubtext}>Add a child profile before enrolling in a camp.</Text>
            </View>
          ) : (
            dependents.map((dep) => {
              const isSelected = selectedDependentIds.includes(dep.dependent_id);
              return (
                <View key={dep.dependent_id}>
                  <TouchableOpacity
                    style={[styles.learnerRow, isSelected && styles.learnerRowSelected]}
                    onPress={() => toggleDependent(dep.dependent_id)}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={isSelected ? BRAND_GREEN : '#94a3b8'}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.learnerName}>
                        {dep.first_name} {dep.last_name}
                      </Text>
                      {dep.grade_level ? <Text style={styles.learnerSublabel}>Grade {dep.grade_level}</Text> : null}
                    </View>
                  </TouchableOpacity>

                  {isSelected && addons.length > 0 && (
                    <View style={styles.addonPanel}>
                      <Text style={styles.addonPanelTitle}>Extended Care (optional)</Text>
                      {(() => {
                        const slotNames = new Set(addons.filter(a => a.has_time_slots).map(a => a.name));
                        const visibleAddons = addons.filter(a => a.has_time_slots || !slotNames.has(a.name));
                        return visibleAddons.map((addon) => {
                        if (addon.has_time_slots) {
                          return (
                            <View key={addon.addon_id} style={{ marginBottom: 4 }}>
                              <View style={styles.addonSlotHeader}>
                                <Text style={styles.addonStepperName}>{addon.name}</Text>
                                <Text style={styles.addonStepperPrice}>
                                  ${Number(addon.price_per_unit || 0).toFixed(2)} / {addon.unit_label || 'drop-in'}
                                </Text>
                              </View>
                              {[
                                { slotKey: 'before_care', label: 'Before Care', time: '8:00 – 9:00 am', icon: 'sunny-outline' },
                                { slotKey: 'after_care',  label: 'After Care',  time: '4:00 – 5:00 pm', icon: 'moon-outline'  },
                              ].map(({ slotKey, label, time, icon }) => {
                                const key = `${addon.addon_id}_${slotKey}`;
                                const qty = (addonQuantities[dep.dependent_id] || {})[key] || 0;
                                return (
                                  <View key={slotKey} style={styles.addonStepperRow}>
                                    <Ionicons name={icon} size={14} color="#64748b" />
                                    <View style={{ flex: 1, marginLeft: 8 }}>
                                      <Text style={styles.addonStepperName}>{label}</Text>
                                      <Text style={styles.addonStepperPrice}>{time}</Text>
                                    </View>
                                    <TouchableOpacity
                                      style={styles.stepperButton}
                                      onPress={() => adjustAddonQty(dep.dependent_id, key, -1)}>
                                      <Ionicons name="remove" size={16} color={ACCENT_CYAN} />
                                    </TouchableOpacity>
                                    <Text style={styles.stepperValue}>{qty}</Text>
                                    <TouchableOpacity
                                      style={styles.stepperButton}
                                      onPress={() => adjustAddonQty(dep.dependent_id, key, 1)}>
                                      <Ionicons name="add" size={16} color={ACCENT_CYAN} />
                                    </TouchableOpacity>
                                  </View>
                                );
                              })}
                            </View>
                          );
                        }
                        const qty = (addonQuantities[dep.dependent_id] || {})[addon.addon_id] || 0;
                        return (
                          <View key={addon.addon_id} style={styles.addonStepperRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.addonStepperName}>{addon.name}</Text>
                              <Text style={styles.addonStepperPrice}>
                                ${Number(addon.price_per_unit || 0).toFixed(2)} / {addon.unit_label || 'drop-in'}
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={styles.stepperButton}
                              onPress={() => adjustAddonQty(dep.dependent_id, addon.addon_id, -1)}>
                              <Ionicons name="remove" size={16} color={ACCENT_CYAN} />
                            </TouchableOpacity>
                            <Text style={styles.stepperValue}>{qty}</Text>
                            <TouchableOpacity
                              style={styles.stepperButton}
                              onPress={() => adjustAddonQty(dep.dependent_id, addon.addon_id, 1)}>
                              <Ionicons name="add" size={16} color={ACCENT_CYAN} />
                            </TouchableOpacity>
                          </View>
                        );
                      });
                      })()}
                    </View>
                  )}
                </View>
              );
            })
          )}

          <View style={{ height: 130 }} />
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.footerSummaryRow}>
            <Text style={styles.footerSummaryLabel}>
              {selectedDependentIds.length} learner{selectedDependentIds.length === 1 ? '' : 's'} selected
            </Text>
            <Text style={styles.footerTotal}>${totalPrice.toFixed(2)}</Text>
          </View>
          <TouchableOpacity
            style={[styles.ctaButton, (selectedDependentIds.length === 0 || submitting) && styles.ctaButtonDisabled]}
            onPress={handleContinue}
            disabled={selectedDependentIds.length === 0 || submitting}
            activeOpacity={0.9}
          >
            <Text style={styles.ctaButtonText}>
            {extendedCareOnly ? 'Extended Care — Continue' : 'Continue to Payment'}
          </Text>
            <Ionicons name="arrow-forward" size={18} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <Modal
        visible={enrolledModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setEnrolledModal({ visible: false, names: [] })}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="person-circle" size={48} color={BRAND_GREEN} />
            </View>
            <Text style={styles.modalTitle}>Already Enrolled</Text>
            <Text style={styles.modalBody}>
              {enrolledModal.names.join(', ')}{' '}
              {enrolledModal.names.length === 1 ? 'is' : 'are'} already enrolled in{' '}
              <Text style={styles.modalCampName}>{camp?.name}</Text>.{'\n\n'}
              Please select a different child or choose another camp week.
            </Text>
            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => setEnrolledModal({ visible: false, names: [] })}
              activeOpacity={0.85}
            >
              <Text style={styles.modalBtnText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  campName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  campSubtitle: { fontSize: 12, color: '#64748b', marginTop: 4 },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    gap: 8,
  },
  noticeText: { fontSize: 12, color: '#92400e', flex: 1, fontWeight: '600' },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginBottom: 10, marginTop: 4 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyText: { fontSize: 14, color: '#0f172a', fontWeight: '600', marginTop: 10 },
  emptySubtext: { fontSize: 12, color: '#64748b', marginTop: 4, textAlign: 'center' },
  learnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  learnerRowSelected: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  learnerName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  learnerSublabel: { fontSize: 12, color: '#64748b', marginTop: 1 },
  addonPanel: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: -4,
    marginBottom: 10,
    marginLeft: 12,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  addonPanelTitle: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 8 },
  addonStepperRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  addonStepperName: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  addonStepperPrice: { fontSize: 11, color: '#64748b', marginTop: 1 },
  addonSlotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4, paddingHorizontal: 2 },
  stepperButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { fontSize: 14, fontWeight: '700', color: '#0f172a', width: 28, textAlign: 'center' },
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
  footerSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  footerSummaryLabel: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  footerTotal: { fontSize: 20, fontWeight: '800', color: BRAND_GREEN },
  ctaButton: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaButtonDisabled: { backgroundColor: '#cbd5e1' },
  ctaButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 12,
  },
  modalIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#f0fdf4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalBody: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalCampName: {
    fontWeight: '700',
    color: '#0f172a',
  },
  modalBtn: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 40,
    width: '100%',
    alignItems: 'center',
  },
  modalBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  ecToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  ecToggleLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  ecToggleSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
});

export default CampEnrollmentScreen;
