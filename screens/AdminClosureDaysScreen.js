import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

let DateTimePicker = null;
if (Platform.OS !== 'web') {
  try { DateTimePicker = require('@react-native-community/datetimepicker').default; } catch (e) { DateTimePicker = null; }
}

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DANGER_RED = '#dc2626';
const SLATE_TEXT = '#0f172a';
const MUTED_TEXT = '#475569';
const BORDER = '#e2e8f0';

const todayStr = () => new Date().toISOString().slice(0, 10);

const formatPretty = (yyyyMmDd) => {
  if (!yyyyMmDd) return '';
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  if (isNaN(d)) return yyyyMmDd;
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T00:00:00`));

const AdminClosureDaysScreen = ({ navigation }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all'); // all | upcoming | federal | custom
  const [search, setSearch] = useState('');
  const [activeYear, setActiveYear] = useState(String(new Date().getFullYear()));

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState(null); // null = create
  const [form, setForm] = useState({ closure_date: '', label: '', type: 'custom', notes: '' });
  const [saving, setSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(buildApiUrl('/admin/closure-days'));
      const data = await res.json();
      if (res.ok) setItems(data.closure_days || []);
      else WebCompatibleAlert.alert('Error', data.error || 'Failed to load closure days');
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Network error while loading closure days');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  const openCreate = () => {
    setEditing(null);
    setForm({ closure_date: todayStr(), label: '', type: 'custom', notes: '' });
    setModalVisible(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      closure_date: item.closure_date,
      label: item.label || '',
      type: item.type || 'custom',
      notes: item.notes || '',
    });
    setModalVisible(true);
  };

  const closeModal = () => { if (!saving) setModalVisible(false); };

  const save = async () => {
    if (!isValidDate(form.closure_date)) {
      WebCompatibleAlert.alert('Invalid date', 'Use format YYYY-MM-DD');
      return;
    }
    if (!form.label.trim()) {
      WebCompatibleAlert.alert('Missing label', 'Please enter a label (e.g. "Spring Break")');
      return;
    }
    try {
      setSaving(true);
      const url = editing
        ? buildApiUrl(`/admin/closure-days/${editing.closure_id}`)
        : buildApiUrl('/admin/closure-days');
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to save');
        return;
      }
      setModalVisible(false);
      load();
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Network error while saving');
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async (item) => {
    try {
      const res = await fetch(buildApiUrl(`/admin/closure-days/${item.closure_id}`), { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to delete');
        return;
      }
      load();
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Network error while deleting');
    }
  };

  const confirmDelete = (item) => {
    const msg = `Remove "${item.label}" on ${formatPretty(item.closure_date)}?\nBookings will be allowed on this date again.`;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) doDelete(item);
    } else {
      Alert.alert('Delete closure day?', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => doDelete(item) },
      ]);
    }
  };

  const today = todayStr();
  const availableYears = Array.from(
    new Set(items.map((i) => (i.closure_date || '').slice(0, 4)).filter(Boolean))
  ).sort();
  const effectiveYear = availableYears.includes(activeYear)
    ? activeYear
    : (availableYears[0] || activeYear);

  const filtered = items.filter((it) => {
    if ((it.closure_date || '').slice(0, 4) !== effectiveYear) return false;
    if (filter === 'upcoming' && it.closure_date < today) return false;
    if (filter === 'federal' && it.type !== 'federal_holiday') return false;
    if (filter === 'custom' && it.type !== 'custom') return false;
    if (search) {
      const q = search.toLowerCase();
      if (!(it.label || '').toLowerCase().includes(q) && !(it.closure_date || '').includes(q)) {
        return false;
      }
    }
    return true;
  });

  const counts = {
    total: items.length,
    upcoming: items.filter((i) => i.closure_date >= today).length,
    federal: items.filter((i) => i.type === 'federal_holiday').length,
    custom: items.filter((i) => i.type === 'custom').length,
  };

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={['#ffffff', '#f8fafc', '#f1f5f9']} style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={ACCENT_CYAN} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Closure Days</Text>
            <Text style={styles.headerSubtitle}>Block private-lesson bookings & instructor availability</Text>
          </View>
          <TouchableOpacity style={[styles.iconBtn, styles.addBtn]} onPress={openCreate}>
            <Ionicons name="add" size={22} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{counts.total}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: ACCENT_CYAN }]}>{counts.upcoming}</Text>
            <Text style={styles.statLabel}>Upcoming</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#b45309' }]}>{counts.federal}</Text>
            <Text style={styles.statLabel}>Federal</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: BRAND_GREEN }]}>{counts.custom}</Text>
            <Text style={styles.statLabel}>Custom</Text>
          </View>
        </View>

        {/* Year Tabs - iOS-style segmented control */}
        {availableYears.length > 0 && (
          <View style={styles.yearTabsOuter}>
            <View style={styles.yearTabsTrack}>
              {availableYears.map((yr) => {
                const yearCount = items.filter((i) => (i.closure_date || '').slice(0, 4) === yr).length;
                const active = yr === effectiveYear;
                return (
                  <TouchableOpacity
                    key={yr}
                    activeOpacity={0.85}
                    style={[styles.yearTab, active && styles.yearTabActive]}
                    onPress={() => setActiveYear(yr)}
                  >
                    <Text style={[styles.yearTabText, active && styles.yearTabTextActive]}>{yr}</Text>
                    <Text style={[styles.yearTabCount, active && styles.yearTabCountActive]}>
                      {yearCount}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Filters */}
        <View style={styles.filterRow}>
          {['all', 'upcoming', 'federal', 'custom'].map((f) => (
            <TouchableOpacity
              key={f}
              style={[styles.chip, filter === f && styles.chipActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={MUTED_TEXT} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search by label or date (YYYY-MM-DD)"
            placeholderTextColor="#94a3b8"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={ACCENT_CYAN} />
            <Text style={styles.muted}>Loading closure days...</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.center}>
            <MaterialIcons name="event-busy" size={48} color="#cbd5e1" />
            <Text style={styles.muted}>No closure days match the current filter.</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={openCreate}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Add Closure Day</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          >
            {filtered.map((it) => {
              const isPast = it.closure_date < today;
              const isFederal = it.type === 'federal_holiday';
              return (
                <View key={it.closure_id} style={[styles.row, isPast && styles.rowPast]}>
                  <View style={styles.rowLeft}>
                    <View
                      style={[
                        styles.typePill,
                        { backgroundColor: isFederal ? '#fef3c7' : '#dcfce7', borderColor: isFederal ? '#fde68a' : '#86efac' },
                      ]}
                    >
                      <Ionicons
                        name={isFederal ? 'flag' : 'calendar'}
                        size={11}
                        color={isFederal ? '#b45309' : '#166534'}
                        style={{ marginRight: 3 }}
                      />
                      <Text style={[styles.typePillText, { color: isFederal ? '#b45309' : '#166534' }]}>
                        {isFederal ? 'Federal' : 'Custom'}
                      </Text>
                    </View>
                    <Text style={styles.rowLabel} numberOfLines={2}>{it.label}</Text>
                    {it.notes ? <Text style={styles.rowNotes} numberOfLines={2}>{it.notes}</Text> : null}
                  </View>
                  <View style={styles.rowMid}>
                    <Text style={styles.rowDate}>{formatPretty(it.closure_date)}</Text>
                    <Text style={styles.rowDateIso}>{it.closure_date}</Text>
                    {isPast && <Text style={styles.pastTag}>Past</Text>}
                  </View>
                  <View style={styles.rowActions}>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => openEdit(it)}>
                      <Ionicons name="create-outline" size={18} color={ACCENT_CYAN} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => confirmDelete(it)}>
                      <Ionicons name="trash-outline" size={18} color={DANGER_RED} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}

        {/* Create/Edit Modal */}
        <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={closeModal}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{editing ? 'Edit Closure Day' : 'Add Closure Day'}</Text>
                <TouchableOpacity onPress={closeModal} disabled={saving}>
                  <Ionicons name="close" size={22} color={SLATE_TEXT} />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Date *</Text>
              {Platform.OS === 'web' ? (
                React.createElement('input', {
                  type: 'date',
                  value: form.closure_date,
                  onChange: (e) => setForm({ ...form, closure_date: e.target.value }),
                  style: {
                    width: '100%',
                    boxSizing: 'border-box',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: SLATE_TEXT,
                    fontSize: 14,
                    fontFamily: 'inherit',
                    outline: 'none',
                  },
                })
              ) : (
                <>
                  <TouchableOpacity
                    style={[styles.input, styles.dateButton]}
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="calendar-outline" size={18} color={ACCENT_CYAN} />
                    <Text style={[styles.dateButtonText, !form.closure_date && { color: '#94a3b8' }]}>
                      {form.closure_date ? formatPretty(form.closure_date) : 'Select a date'}
                    </Text>
                  </TouchableOpacity>
                  {showDatePicker && DateTimePicker && (
                    <DateTimePicker
                      value={form.closure_date ? new Date(`${form.closure_date}T00:00:00`) : new Date()}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      onChange={(event, selected) => {
                        setShowDatePicker(Platform.OS === 'ios');
                        if (selected) {
                          const iso = selected.toISOString().slice(0, 10);
                          setForm((f) => ({ ...f, closure_date: iso }));
                        }
                      }}
                    />
                  )}
                </>
              )}

              <Text style={styles.fieldLabel}>Label *</Text>
              <TextInput
                style={styles.input}
                value={form.label}
                onChangeText={(v) => setForm({ ...form, label: v })}
                placeholder='e.g. "Spring Break" or "Snow Day"'
                placeholderTextColor="#94a3b8"
              />

              <Text style={styles.fieldLabel}>Type</Text>
              <View style={styles.segmented}>
                {['custom', 'federal_holiday'].map((opt) => (
                  <TouchableOpacity
                    key={opt}
                    style={[styles.segment, form.type === opt && styles.segmentActive]}
                    onPress={() => setForm({ ...form, type: opt })}
                  >
                    <Text style={[styles.segmentText, form.type === opt && styles.segmentTextActive]}>
                      {opt === 'federal_holiday' ? 'Federal Holiday' : 'Custom'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Notes (optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={form.notes}
                onChangeText={(v) => setForm({ ...form, notes: v })}
                placeholder="Any internal notes..."
                placeholderTextColor="#94a3b8"
                multiline
                numberOfLines={3}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={closeModal} disabled={saving}>
                  <Text style={styles.btnGhostText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={save} disabled={saving}>
                  {saving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.btnPrimaryText}>{editing ? 'Save Changes' : 'Add Closure'}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 12,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: { backgroundColor: ACCENT_CYAN, borderColor: ACCENT_CYAN },
  headerTitle: { fontSize: 18, fontWeight: '800', color: SLATE_TEXT },
  headerSubtitle: { fontSize: 12, color: MUTED_TEXT },

  statsRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 10 },
  statCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  statValue: { fontSize: 18, fontWeight: '800', color: SLATE_TEXT },
  statLabel: { fontSize: 11, color: MUTED_TEXT, marginTop: 2 },

  filterRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 6, marginBottom: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#ffffff',
  },
  chipActive: { borderColor: ACCENT_CYAN, backgroundColor: '#e0f2fe' },
  chipText: { fontSize: 12, color: MUTED_TEXT, fontWeight: '600' },
  chipTextActive: { color: '#0c4a6e' },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#ffffff',
    gap: 8,
  },
  searchInput: { flex: 1, color: SLATE_TEXT, fontSize: 14, paddingVertical: 0 },

  center: { alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  muted: { color: MUTED_TEXT, fontSize: 13 },

  yearTabsOuter: { paddingHorizontal: 16, paddingBottom: 12 },
  yearTabsTrack: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  yearTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 9,
  },
  yearTabActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  yearTabText: { fontSize: 14, fontWeight: '600', color: MUTED_TEXT },
  yearTabTextActive: { color: SLATE_TEXT, fontWeight: '700' },
  yearTabCount: { fontSize: 11, fontWeight: '600', color: '#94a3b8' },
  yearTabCountActive: { color: ACCENT_CYAN },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  rowPast: { opacity: 0.6 },
  rowLeft: { flex: 1.4 },
  rowMid: { flex: 1, alignItems: 'flex-start' },
  rowActions: { flexDirection: 'row', gap: 6 },
  typePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  typePillText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  rowLabel: { color: SLATE_TEXT, fontSize: 14, fontWeight: '700' },
  rowNotes: { color: MUTED_TEXT, fontSize: 12, marginTop: 2 },
  rowDate: { color: SLATE_TEXT, fontSize: 13, fontWeight: '600' },
  rowDateIso: { color: MUTED_TEXT, fontSize: 11, marginTop: 1 },
  pastTag: { marginTop: 4, fontSize: 10, color: '#64748b', fontWeight: '700', textTransform: 'uppercase' },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: SLATE_TEXT },
  fieldLabel: { color: MUTED_TEXT, fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: SLATE_TEXT,
    fontSize: 14,
  },
  textArea: { minHeight: 70, textAlignVertical: 'top' },
  dateButton: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateButtonText: { color: SLATE_TEXT, fontSize: 14, fontWeight: '600' },
  segmented: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 3 },
  segment: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  segmentActive: { backgroundColor: '#ffffff', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
  segmentText: { color: MUTED_TEXT, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: SLATE_TEXT, fontWeight: '700' },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 },
  btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  btnGhost: { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: BORDER },
  btnGhostText: { color: SLATE_TEXT, fontWeight: '600' },
  btnPrimary: { backgroundColor: ACCENT_CYAN, minWidth: 120 },
  btnPrimaryText: { color: '#fff', fontWeight: '700' },
});

export default AdminClosureDaysScreen;
