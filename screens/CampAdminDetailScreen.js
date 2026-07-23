import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Modal, Switch, SafeAreaView, Platform,
  ActivityIndicator, Image, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

// CampAdminDetailScreen — full-page admin detail for a single camp week.
// Receives { camp, subjects, instructors, seasonName } via route.params.
// Tabs: Overview | Roster | Ext. Care | Add-ons

const STATUS_COLORS = {
  draft: '#94a3b8', open: '#22c55e', full: '#f59e0b',
  cancelled: '#ef4444', completed: '#6366f1',
};
const STATUS_GRADIENTS = {
  draft:     ['#94a3b8', '#334155', '#0f172a'],
  open:      ['#4ade80', '#16a34a', '#052e16'],
  full:      ['#fbbf24', '#d97706', '#3d1c00'],
  cancelled: ['#f87171', '#dc2626', '#3b0606'],
  completed: ['#a5b4fc', '#4f46e5', '#0f0d30'],
};
const STATUS_OPTIONS = ['draft', 'open', 'full', 'cancelled', 'completed'];
const HOUR_OPTIONS = Array.from({ length: 14 }, (_, i) => {
  const hour = 7 + i;
  const hhmm = `${String(hour).padStart(2, '0')}:00`;
  return { label: fmtTime(hhmm), value: hhmm };
});
const BRAND_GREEN = '#7AC143';
const blankAddonForm = { name: '', description: '', price_per_unit: '', unit_label: 'drop-in', has_time_slots: false };

function fmtTime(hhmm) {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${period}`;
}
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function statusLabel(v) {
  return (v || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'information-circle-outline' },
  { id: 'roster',   label: 'Roster',   icon: 'people-outline' },
  { id: 'ec',       label: 'Ext. Care', icon: 'time-outline' },
  { id: 'addons',   label: 'Add-ons',  icon: 'add-circle-outline' },
];

export default function CampAdminDetailScreen({ navigation, route }) {
  const isWeb = Platform.OS === 'web';
  const { camp: initialCamp, subjects: paramSubjects = [], instructors: paramInstructors = [], seasonName = '' } = route.params || {};

  const [camp, setCamp] = useState(initialCamp || {});
  const [activeTab, setActiveTab] = useState('overview');

  // ----- Roster / EC state -----
  const [roster, setRoster] = useState([]);
  const [ecPurchases, setEcPurchases] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterLoaded, setRosterLoaded] = useState(false);

  // ----- Add-ons state -----
  const [addons, setAddons] = useState([]);
  const [loadingAddons, setLoadingAddons] = useState(false);
  const [addonsLoaded, setAddonsLoaded] = useState(false);
  const [addonForm, setAddonForm] = useState(blankAddonForm);
  const [editingAddon, setEditingAddon] = useState(null);
  const [addonErrors, setAddonErrors] = useState({});

  // ----- Closed-camp enroll confirmation -----
  const [closedEnrollConfirmVisible, setClosedEnrollConfirmVisible] = useState(false);

  // ----- Edit camp modal -----
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [subjects, setSubjects] = useState(paramSubjects);
  const [instructors, setInstructors] = useState(paramInstructors);

  // ----- Enroll flow -----
  const [adminEmail, setAdminEmail] = useState('');
  const [enrollVisible, setEnrollVisible] = useState(false);
  const [enrollEcOnly, setEnrollEcOnly] = useState(false);
  const [enrollUserQuery, setEnrollUserQuery] = useState('');
  const [enrollUserResults, setEnrollUserResults] = useState([]);
  const [enrollSearching, setEnrollSearching] = useState(false);
  const [enrollSelectedUser, setEnrollSelectedUser] = useState(null);
  const [enrollDependents, setEnrollDependents] = useState([]);
  const [enrollLoadingDeps, setEnrollLoadingDeps] = useState(false);
  const [enrollSelectedDepId, setEnrollSelectedDepId] = useState(null);
  const [enrollCampAddons, setEnrollCampAddons] = useState([]);
  const [enrollAddonQtys, setEnrollAddonQtys] = useState({});
  const [enrollPaymentMethod, setEnrollPaymentMethod] = useState('pay_later');
  const [enrollSubmitting, setEnrollSubmitting] = useState(false);

  // ----- Mark paid (direct, per-row) -----
  const [markingPaidId, setMarkingPaidId] = useState(null); // purchase_id being marked
  // Keep legacy modal state for any residual references
  const [markPaidRow, setMarkPaidRow] = useState(null);
  const [markPaidMethod, setMarkPaidMethod] = useState('cash');
  const [markPaidSubmitting, setMarkPaidSubmitting] = useState(false);

  // ----- PayPal link modal -----
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLink, setPaypalLink] = useState(null); // { payment_link, amount, order_id, purchase_id?, purchase_ids?, label?, ... }
  const [checkingPaypalPayment, setCheckingPaypalPayment] = useState(false);
  const [paypalLinkCopied, setPaypalLinkCopied] = useState(false);

  // ----- List picker -----
  const [activePicker, setActivePicker] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem('email').then(e => setAdminEmail(e || ''));
    if (!paramSubjects.length) loadSubjects();
    if (!paramInstructors.length) loadInstructors();
  }, []);

  // Auto-load roster when roster tab first opened
  useEffect(() => {
    if ((activeTab === 'roster' || activeTab === 'ec') && !rosterLoaded) {
      loadRoster();
    }
    if (activeTab === 'addons' && !addonsLoaded) {
      loadAddons();
    }
  }, [activeTab]);

  const loadRoster = async () => {
    setLoadingRoster(true);
    try {
      const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}/roster`);
      if (res.ok) {
        const data = await res.json();
        setRoster(data.roster || []);
        setEcPurchases(data.extended_care || []);
        setRosterLoaded(true);
      }
    } catch (e) {
      console.error('Error loading roster:', e);
    } finally {
      setLoadingRoster(false);
    }
  };

  const loadAddons = async () => {
    setLoadingAddons(true);
    try {
      const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}/addons`);
      if (res.ok) {
        const data = await res.json();
        setAddons(data.addons || []);
        setAddonsLoaded(true);
      }
    } catch (e) {
      console.error('Error loading addons:', e);
    } finally {
      setLoadingAddons(false);
    }
  };

  const loadSubjects = async () => {
    try {
      const res = await fetch(buildApiUrl('/admin/lesson-types'));
      if (res.ok) {
        const data = await res.json();
        setSubjects((data.lesson_types || []).filter(t => t.is_active === 1 || t.is_active === true));
      }
    } catch {}
  };

  const loadInstructors = async () => {
    try {
      const res = await fetch(buildApiUrl('/admin/instructors'));
      if (res.ok) {
        const data = await res.json();
        setInstructors((data.instructors || []).filter(i => i.is_active === 1 || i.is_active === true));
      }
    } catch {}
  };

  const subjectLabel = (typeId) => subjects.find(s => String(s.type_id) === String(typeId))?.name || '';
  const instructorLabel = (iid) => {
    const i = instructors.find(i => String(i.instructor_id) === String(iid));
    return i ? `${i.first_name} ${i.last_name}` : 'Unassigned';
  };

  const pickFromList = (title, options, current, onSelect) =>
    setActivePicker({ title, options, selectedValue: current, onSelect });

  const DAY_ORDER = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const days = useMemo(() => {
    // MySQL SET columns can arrive as a Python-set string: "{'Monday', 'Tuesday', ...}"
    // Strip outer { } first, then strip per-item quotes, then keep only alpha-starting values.
    const raw = String(camp.days_of_week || '').replace(/^\{|\}$/g, '').trim();
    return raw
      .split(',')
      .map(d => d.trim().replace(/^['"]|['"]$/g, '').trim())
      .filter(d => d.length > 0 && /^[A-Za-z]/.test(d));
  }, [camp.days_of_week]);
  const dayStr = useMemo(() => {
    const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
    const sorted = [...days].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
    if (days.length === 5 && weekdays.every(d => days.includes(d))) return 'Mon – Fri';
    return sorted.map(d => d.slice(0, 3)).join(' · ');
  }, [days]);
  const enrolledCount = camp.enrolled_count || 0;
  const enrolledPct = camp.max_students > 0 ? Math.min(100, Math.round((enrolledCount / camp.max_students) * 100)) : 0;
  const isPast = useMemo(() => {
    if (!camp.week_end_date) return false;
    return new Date(String(camp.week_end_date).slice(0, 10) + 'T23:59:59') < new Date();
  }, [camp.week_end_date]);
  const heroGradient = isPast
    ? ['#6b7280', '#374151', '#0f172a']
    : (STATUS_GRADIENTS[camp.status] || STATUS_GRADIENTS.draft);
  const statusColor = STATUS_COLORS[camp.status] || '#94a3b8';
  const instructorName = camp.instructor_first_name
    ? `${camp.instructor_first_name} ${camp.instructor_last_name}` : null;

  // Roster counts
  const rosterCounts = useMemo(() => roster.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1; return acc;
  }, {}), [roster]);

  // EC split: enrolled with addons vs standalone
  const rosterWithAddons = useMemo(() => roster.filter(r => r.addon_summary && r.status !== 'dropped'), [roster]);

  // ---- Edit camp ----
  const openEditModal = () => {
    setEditForm({
      name: camp.name || '',
      description: camp.description || '',
      type_id: camp.type_id ? String(camp.type_id) : '',
      instructor_id: camp.instructor_id ? String(camp.instructor_id) : '',
      price: camp.price != null ? String(camp.price) : '',
      max_students: String(camp.max_students ?? 12),
      status: camp.status || 'draft',
    });
    setEditErrors({});
    setEditModalVisible(true);
  };

  const saveEdit = async () => {
    const errors = {};
    if (!editForm.name.trim()) errors.name = 'Camp name is required';
    if (editForm.price === '' || isNaN(editForm.price) || parseFloat(editForm.price) < 0)
      errors.price = 'Enter a valid price';
    const max = parseInt(editForm.max_students, 10);
    if (!max || max < 1) errors.max_students = 'Must be at least 1';
    if (Object.keys(errors).length) { setEditErrors(errors); return; }

    try {
      const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name.trim(),
          description: editForm.description.trim(),
          type_id: editForm.type_id ? parseInt(editForm.type_id, 10) : null,
          instructor_id: editForm.instructor_id ? parseInt(editForm.instructor_id, 10) : null,
          price: parseFloat(editForm.price),
          max_students: parseInt(editForm.max_students, 10),
          status: editForm.status,
        }),
      });
      if (res.ok) {
        // Merge updates into local camp state
        const instr = instructors.find(i => String(i.instructor_id) === editForm.instructor_id);
        setCamp(prev => ({
          ...prev,
          name: editForm.name.trim(),
          description: editForm.description.trim(),
          type_id: editForm.type_id || null,
          instructor_id: editForm.instructor_id || null,
          instructor_first_name: instr?.first_name || null,
          instructor_last_name: instr?.last_name || null,
          price: parseFloat(editForm.price),
          max_students: parseInt(editForm.max_students, 10),
          status: editForm.status,
        }));
        setEditModalVisible(false);
      } else {
        const d = await res.json();
        WebCompatibleAlert.alert('Error', d.error || d.message || 'Failed to update camp');
      }
    } catch {
      WebCompatibleAlert.alert('Error', 'Network error');
    }
  };

  const handleDelete = () => {
    WebCompatibleAlert.alert(
      'Delete Camp',
      `Delete "${camp.name}"? Camps with enrollments cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}`, { method: 'DELETE' });
            if (res.ok) { navigation.goBack(); }
            else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Cannot delete'); }
          } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
        }},
      ]
    );
  };

  // ---- Enroll flow ----
  const _doOpenEnrollFlow = async () => {
    setEnrollUserQuery(''); setEnrollUserResults([]); setEnrollSelectedUser(null);
    setEnrollDependents([]); setEnrollSelectedDepId(null); setEnrollAddonQtys({});
    setEnrollPaymentMethod('pay_later'); setEnrollEcOnly(false);
    try {
      const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}/addons`);
      if (res.ok) { const d = await res.json(); setEnrollCampAddons((d.addons || []).filter(a => a.is_active)); }
      else setEnrollCampAddons([]);
    } catch { setEnrollCampAddons([]); }
    setEnrollVisible(true);
  };

  const openEnrollFlow = () => {
    if (isPast) {
      setClosedEnrollConfirmVisible(true);
    } else {
      _doOpenEnrollFlow();
    }
  };

  const searchEnrollUsers = async (q) => {
    if (!q || q.trim().length < 2) { setEnrollUserResults([]); return; }
    setEnrollSearching(true);
    try {
      const url = buildApiUrl(`/users/search?q=${encodeURIComponent(q.trim())}&requester_email=${encodeURIComponent(adminEmail)}&include_dependents=true`);
      const res = await fetch(url);
      if (res.ok) { const d = await res.json(); setEnrollUserResults(d.users || []); }
    } catch {} finally { setEnrollSearching(false); }
  };

  const selectEnrollUser = async (user) => {
    setEnrollSelectedUser(user); setEnrollSelectedDepId(null);
    setEnrollDependents([]); setEnrollLoadingDeps(true); setEnrollUserResults([]);
    try {
      const res = await authFetch(`/dependents/${user.users_id}`);
      if (res.ok) { const d = await res.json(); setEnrollDependents(d.dependents || []); }
    } catch {} finally { setEnrollLoadingDeps(false); }
  };

  const adjustEnrollAddon = (addonId, delta) =>
    setEnrollAddonQtys(prev => ({ ...prev, [addonId]: Math.max(0, Math.min(10, (prev[addonId] || 0) + delta)) }));

  const enrollAddonTotal = useMemo(() =>
    enrollCampAddons.reduce((sum, a) => {
      const ppu = Number(a.price_per_unit || 0);
      if (a.has_time_slots) {
        const bc = enrollAddonQtys[`${a.addon_id}_before_care`] || 0;
        const ac = enrollAddonQtys[`${a.addon_id}_after_care`] || 0;
        return sum + (bc + ac) * ppu;
      }
      return sum + (enrollAddonQtys[a.addon_id] || 0) * ppu;
    }, 0),
    [enrollCampAddons, enrollAddonQtys]);

  const submitEnrollment = async () => {
    if (!enrollSelectedDepId || !enrollSelectedUser) return;
    if (enrollEcOnly && !enrollCampAddons.some(a => {
      if (a.has_time_slots) {
        return (enrollAddonQtys[`${a.addon_id}_before_care`] || 0) > 0 ||
               (enrollAddonQtys[`${a.addon_id}_after_care`] || 0) > 0;
      }
      return (enrollAddonQtys[a.addon_id] || 0) > 0;
    })) {
      WebCompatibleAlert.alert('Select Extended Care', 'Add at least one Extended Care drop-in.');
      return;
    }
    setEnrollSubmitting(true);
    try {
      const res = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: enrollSelectedUser.users_id,
          dependent_id: enrollSelectedDepId,
          payment_method: enrollPaymentMethod,
          extended_care_only: enrollEcOnly,
          addon_selections: enrollCampAddons.flatMap(a => {
            if (a.has_time_slots) {
              const bc = enrollAddonQtys[`${a.addon_id}_before_care`] || 0;
              const ac = enrollAddonQtys[`${a.addon_id}_after_care`] || 0;
              return [
                ...(bc > 0 ? [{ addon_id: a.addon_id, quantity: bc, slot_type: 'before_care' }] : []),
                ...(ac > 0 ? [{ addon_id: a.addon_id, quantity: ac, slot_type: 'after_care' }] : []),
              ];
            }
            return (enrollAddonQtys[a.addon_id] || 0) > 0
              ? [{ addon_id: a.addon_id, quantity: enrollAddonQtys[a.addon_id] }]
              : [];
          }),
        }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        const allPurchaseIds = d.purchase_ids || [d.purchase_id];
        if (enrollPaymentMethod === 'paypal') {
          if (allPurchaseIds.length === 1) {
            await generatePaypalLink(allPurchaseIds[0], d.enrollment_status, d.price_paid);
          } else {
            // Multiple purchases (camp + EC slots): one combined PayPal link for the total.
            await generateCombinedPaypalLink(allPurchaseIds, d.enrollment_status);
            if (!enrollEcOnly) setCamp(prev => ({ ...prev, enrolled_count: (prev.enrolled_count || 0) + 1 }));
          }
        } else {
          const note = enrollPaymentMethod === 'cash' ? ' Marked paid (cash).' : ' Payment pending.';
          const msg = enrollEcOnly
            ? `Extended Care registered. $${Number(d.price_paid).toFixed(2)}.${note}`
            : `Enrolled (${d.enrollment_status === 'waitlisted' ? 'waitlisted' : 'confirmed'}). $${Number(d.price_paid).toFixed(2)}.${note}`;
          WebCompatibleAlert.alert(enrollEcOnly ? 'Extended Care Registered' : 'Enrolled', msg);
          setEnrollVisible(false);
          setRosterLoaded(false);
          loadRoster();
          if (!enrollEcOnly) setCamp(prev => ({ ...prev, enrolled_count: (prev.enrolled_count || 0) + 1 }));
        }
      } else {
        WebCompatibleAlert.alert('Error', d.error || 'Enrollment failed');
      }
    } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
    finally { setEnrollSubmitting(false); }
  };

  const generatePaypalLink = async (purchaseId, enrollStatus, pricePaid) => {
    setGeneratingPaypalLink(true);
    try {
      const res = await authFetch(`/admin/summer-camps/purchases/${purchaseId}/generate-paypal-link`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setPaypalLink({ ...d, purchase_id: purchaseId, enrollment_status: enrollStatus, paid: false });
        setPaypalLinkCopied(false);
        setShowPaypalLinkModal(true);
        setEnrollVisible(false);
      } else {
        WebCompatibleAlert.alert('Enrolled — Link Failed', `Enrolled (${enrollStatus}), $${Number(pricePaid).toFixed(2)}, but link generation failed.`);
        setEnrollVisible(false);
        loadRoster();
      }
    } catch {
      WebCompatibleAlert.alert('Enrolled — Link Failed', 'Student enrolled but PayPal link could not be generated.');
      setEnrollVisible(false);
      loadRoster();
    } finally { setGeneratingPaypalLink(false); }
  };

  const generateCombinedPaypalLink = async (purchaseIds, enrollStatus) => {
    setGeneratingPaypalLink(true);
    try {
      const res = await authFetch('/admin/summer-camps/generate-combined-paypal-link', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchase_ids: purchaseIds }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setPaypalLink({ ...d, enrollment_status: enrollStatus, paid: false });
        setPaypalLinkCopied(false);
        setShowPaypalLinkModal(true);
        setEnrollVisible(false);
        setRosterLoaded(false);
      } else {
        WebCompatibleAlert.alert('Enrolled — Link Failed', d.error || 'Could not generate PayPal link.');
        setEnrollVisible(false); setRosterLoaded(false); loadRoster();
      }
    } catch {
      WebCompatibleAlert.alert('Enrolled — Link Failed', 'Network error generating PayPal link.');
      setEnrollVisible(false); setRosterLoaded(false); loadRoster();
    } finally { setGeneratingPaypalLink(false); }
  };

  const copyPaypalLink = async () => {
    if (!paypalLink) return;
    try {
      await Clipboard.setStringAsync(paypalLink.payment_link);
      setPaypalLinkCopied(true);
      setTimeout(() => setPaypalLinkCopied(false), 3000);
    } catch {
      if (Platform.OS === 'web') {
        try { await navigator.clipboard.writeText(paypalLink.payment_link); setPaypalLinkCopied(true); setTimeout(() => setPaypalLinkCopied(false), 3000); }
        catch { WebCompatibleAlert.alert('Link', paypalLink.payment_link); }
      } else { WebCompatibleAlert.alert('Link', paypalLink.payment_link); }
    }
  };

  const checkPaypalStatus = async () => {
    if (!paypalLink) return;
    setCheckingPaypalPayment(true);
    try {
      let res;
      if (paypalLink.purchase_ids && paypalLink.purchase_ids.length > 1) {
        const ids = paypalLink.purchase_ids.join(',');
        res = await authFetch(`/admin/summer-camps/check-combined-payment?order_id=${paypalLink.order_id}&purchase_ids=${ids}`);
      } else {
        res = await authFetch(`/admin/summer-camps/purchases/${paypalLink.purchase_id}/check-payment`);
      }
      const d = await res.json();
      if (res.ok && d.payment_status === 'paid') {
        setPaypalLink(prev => prev ? { ...prev, paid: true } : prev);
        WebCompatibleAlert.alert('Payment Confirmed ✅', 'Payment processed.', [{ text: 'OK', onPress: () => { setShowPaypalLinkModal(false); setPaypalLink(null); loadRoster(); } }]);
      } else {
        WebCompatibleAlert.alert('Payment Pending', 'Not yet paid. Stay on this page until confirmed.');
      }
    } catch { WebCompatibleAlert.alert('Error', 'Could not check payment status'); }
    finally { setCheckingPaypalPayment(false); }
  };

  const closePaypalModal = () => { setShowPaypalLinkModal(false); setPaypalLink(null); loadRoster(); };

  // ---- Mark paid ----
  const openMarkPaid = (row) => { setMarkPaidRow(row); setMarkPaidMethod('cash'); };

  const markPaidDirect = async (row, method) => {
    setMarkingPaidId(row.purchase_id);
    try {
      const res = await authFetch(`/admin/summer-camps/purchases/${row.purchase_id}/payment`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_method: method }),
      });
      const d = await res.json();
      if (res.ok && d.success) { loadRoster(); }
      else WebCompatibleAlert.alert('Error', d.error || 'Failed to record payment');
    } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
    finally { setMarkingPaidId(null); }
  };

  const submitMarkPaid = async () => {
    if (!markPaidRow) return;
    setMarkPaidSubmitting(true);
    try {
      const res = await authFetch(`/admin/summer-camps/purchases/${markPaidRow.purchase_id}/payment`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_method: markPaidMethod }),
      });
      const d = await res.json();
      if (res.ok && d.success) { setMarkPaidRow(null); loadRoster(); }
      else WebCompatibleAlert.alert('Error', d.error || 'Failed to record payment');
    } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
    finally { setMarkPaidSubmitting(false); }
  };

  // ---- Drop / Promote / Cancel EC ----
  const dropEnrollment = (row) => {
    WebCompatibleAlert.alert('Drop Enrollment', `Remove ${row.dependent_first_name} ${row.dependent_last_name}?`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Drop', style: 'destructive', onPress: async () => {
        try {
          const res = await authFetch(`/admin/summer-camps/enrollments/${row.enrollment_id}/drop`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          if (res.ok) { loadRoster(); setCamp(prev => ({ ...prev, enrolled_count: Math.max(0, (prev.enrolled_count || 1) - 1) })); }
          else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Failed to drop'); }
        } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
      }}]
    );
  };

  const promoteEnrollment = async (row) => {
    try {
      const res = await authFetch(`/admin/summer-camps/enrollments/${row.enrollment_id}/promote`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (res.ok) loadRoster();
      else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Failed to promote'); }
    } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
  };

  const cancelEcPurchase = (row) => {
    WebCompatibleAlert.alert('Cancel EC', `Cancel Extended Care for ${row.dependent_first_name} ${row.dependent_last_name}?`,
      [{ text: 'Cancel EC', style: 'destructive', onPress: async () => {
        try {
          const res = await authFetch(`/admin/summer-camps/purchases/${row.purchase_id}/cancel`, { method: 'PUT', headers: { 'Content-Type': 'application/json' } });
          if (res.ok) { WebCompatibleAlert.alert('Cancelled', 'Extended Care purchase cancelled.'); loadRoster(); }
          else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Could not cancel'); }
        } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
      }}, { text: 'Keep', style: 'cancel' }]
    );
  };

  // ---- Add-ons ----
  const openCreateAddonForm = () => { setEditingAddon(null); setAddonForm(blankAddonForm); setAddonErrors({}); };

  const openEditAddonForm = (addon) => {
    setEditingAddon(addon);
    setAddonForm({ name: addon.name || '', description: addon.description || '', price_per_unit: addon.price_per_unit != null ? String(addon.price_per_unit) : '', unit_label: addon.unit_label || 'drop-in', has_time_slots: !!addon.has_time_slots });
    setAddonErrors({});
  };

  const validateAddon = () => {
    const errors = {};
    if (!addonForm.name.trim()) errors.name = 'Name is required';
    if (addonForm.price_per_unit === '' || isNaN(addonForm.price_per_unit) || parseFloat(addonForm.price_per_unit) < 0)
      errors.price_per_unit = 'Enter a valid price';
    if (!addonForm.unit_label.trim()) errors.unit_label = 'Unit label is required';
    setAddonErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const saveAddon = async () => {
    if (!validateAddon()) return;
    try {
      const endpoint = editingAddon
        ? `/admin/summer-camps/addons/${editingAddon.addon_id}`
        : `/admin/summer-camps/camps/${camp.camp_id}/addons`;
      const res = await authFetch(endpoint, {
        method: editingAddon ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: addonForm.name.trim(), description: addonForm.description.trim(), price_per_unit: parseFloat(addonForm.price_per_unit), unit_label: addonForm.unit_label.trim(), has_time_slots: addonForm.has_time_slots ? 1 : 0 }),
      });
      if (res.ok) { openCreateAddonForm(); loadAddons(); }
      else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Failed to save add-on'); }
    } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
  };

  const toggleAddonActive = async (addon) => {
    try {
      const res = await authFetch(`/admin/summer-camps/addons/${addon.addon_id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: addon.is_active ? 0 : 1 }),
      });
      if (res.ok) loadAddons();
    } catch {}
  };

  const handleDeleteAddon = (addon) => {
    WebCompatibleAlert.alert('Remove Add-on', `Remove "${addon.name}"?`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          const res = await authFetch(`/admin/summer-camps/addons/${addon.addon_id}`, { method: 'DELETE' });
          if (res.ok) loadAddons();
          else { const d = await res.json(); WebCompatibleAlert.alert('Error', d.error || 'Failed to remove'); }
        } catch { WebCompatibleAlert.alert('Error', 'Network error'); }
      }}]
    );
  };

  // ---- Render helpers ----
  const renderDateInput = (value, onChange, hasError) =>
    isWeb ? React.createElement('input', {
      type: 'date', value: value || '', onChange: e => onChange(e.target.value),
      style: { width: '100%', boxSizing: 'border-box', backgroundColor: '#1e293b', border: `1px solid ${hasError ? '#ef4444' : '#334155'}`, borderRadius: 10, padding: '11px 14px', color: '#e2e8f0', fontSize: 14, fontFamily: 'inherit', outline: 'none' },
    }) : (
      <TextInput style={[styles.input, hasError && { borderColor: '#ef4444' }]} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor="#475569" />
    );

  // ---- Tab content ----
  const renderOverview = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>

      {/* Big-number stats — price, enrollment, seats left at a glance */}
      <View style={styles.statsRow}>
        <View style={[styles.statBlock, { borderTopColor: BRAND_GREEN }]}>
          <Text style={[styles.statNum, { color: '#15803d' }]}>${Number(camp.price || 0).toFixed(0)}</Text>
          <Text style={styles.statLabel}>Per Week</Text>
        </View>
        <View style={[styles.statBlock, { borderTopColor: '#22c55e' }]}>
          <Text style={[styles.statNum, { color: '#0369a1' }]}>{enrolledCount}/{camp.max_students}</Text>
          <Text style={styles.statLabel}>Enrolled</Text>
        </View>
        <View style={[styles.statBlock, { borderTopColor: enrolledCount >= camp.max_students ? '#ef4444' : '#0ea5e9' }]}>
          <Text style={[styles.statNum, { color: enrolledCount >= camp.max_students ? '#dc2626' : '#0369a1' }]}>
            {Math.max(0, (camp.max_students || 0) - enrolledCount)}
          </Text>
          <Text style={styles.statLabel}>Seats Left</Text>
        </View>
      </View>

      {/* Schedule card — PROMINENT date + time */}
      <View style={styles.scheduleCard}>
        <View style={styles.scheduleAccent} />
        <View style={styles.scheduleCardInner}>
          <View style={styles.scheduleItem}>
            <View style={[styles.scheduleIconWrap, { backgroundColor: '#ecfdf5' }]}>
              <Ionicons name="calendar" size={22} color={BRAND_GREEN} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.scheduleItemLabel}>CAMP WEEK</Text>
              <Text style={styles.scheduleItemMain}>{fmtDate(camp.week_start_date)}</Text>
              <Text style={styles.scheduleItemSub}>through {fmtDate(camp.week_end_date)}</Text>
            </View>
          </View>
          <View style={styles.scheduleDivider} />
          <View style={styles.scheduleItem}>
            <View style={[styles.scheduleIconWrap, { backgroundColor: '#eff6ff' }]}>
              <Ionicons name="time" size={22} color="#1d4ed8" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.scheduleItemLabel}>DAILY HOURS</Text>
              <Text style={styles.scheduleItemMain}>
                {fmtTime((camp.daily_start_time || '').slice(0, 5))} – {fmtTime((camp.daily_end_time || '').slice(0, 5))}
              </Text>
              <Text style={styles.scheduleItemSub}>{dayStr}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Instructor */}
      <View style={styles.overviewCard}>
        <Text style={styles.overviewCardLabel}>INSTRUCTOR</Text>
        {instructorName ? (
          <View style={styles.instructorRow}>
            <View style={styles.instructorAvatar}>
              <Text style={styles.instructorAvatarText}>{getInitials(instructorName)}</Text>
            </View>
            <Text style={styles.instructorNameLarge}>{instructorName}</Text>
          </View>
        ) : (
          <Text style={styles.overviewUnassigned}>No instructor assigned — tap Edit to add one</Text>
        )}
      </View>

      {!!subjectLabel(camp.type_id) && (
        <View style={styles.overviewCard}>
          <Text style={styles.overviewCardLabel}>SUBJECT</Text>
          <View style={styles.overviewSubjectRow}>
            <Ionicons name="book-outline" size={16} color={BRAND_GREEN} />
            <Text style={styles.overviewSubjectText}>{subjectLabel(camp.type_id)}</Text>
          </View>
        </View>
      )}

      {!!camp.description && (
        <View style={styles.overviewCard}>
          <Text style={styles.overviewCardLabel}>DESCRIPTION</Text>
          <Text style={styles.overviewDesc}>{camp.description}</Text>
        </View>
      )}

      {!!seasonName && (
        <View style={[styles.overviewCard, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }]}>
          <Ionicons name="layers-outline" size={15} color="#64748b" />
          <Text style={styles.overviewSeasonText}>{seasonName}</Text>
        </View>
      )}

      <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
        <Ionicons name="create-outline" size={17} color="#fff" />
        <Text style={styles.editBtnText}>Edit Camp Details</Text>
      </TouchableOpacity>

      <View style={{ height: 32 }} />
    </ScrollView>
  );

  const renderRosterStudent = (r) => (
    <View key={r.enrollment_id} style={styles.rosterCard}>
      <View style={styles.rosterCardTop}>
        <View style={styles.rosterAvatar}>
          <Text style={styles.rosterAvatarText}>{getInitials(`${r.dependent_first_name} ${r.dependent_last_name}`)}</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.rosterName}>{r.dependent_first_name} {r.dependent_last_name}</Text>
          <Text style={styles.rosterSub}>{r.parent_first_name} {r.parent_last_name}</Text>
          <Text style={styles.rosterEmail}>{r.parent_email}</Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: (STATUS_COLORS[r.status] || '#94a3b8') + '22' }]}>
          <Text style={[styles.statusPillText, { color: STATUS_COLORS[r.status] || '#64748b' }]}>
            {statusLabel(r.status)}
          </Text>
        </View>
      </View>

      <View style={styles.rosterPayRow}>
        <Ionicons
          name={r.payment_status === 'paid' ? 'checkmark-circle' : r.payment_status === 'refunded' ? 'refresh-circle' : 'time-outline'}
          size={13}
          color={r.payment_status === 'paid' ? '#22c55e' : r.payment_status === 'refunded' ? '#6b7280' : '#f59e0b'} />
        <Text style={[styles.rosterPayText, { color: r.payment_status === 'paid' ? '#22c55e' : r.payment_status === 'refunded' ? '#6b7280' : '#f59e0b' }]}>
          {r.payment_status === 'paid'
            ? `Paid${r.payment_method ? ` · ${statusLabel(r.payment_method)}` : ''}`
            : r.payment_status === 'refunded' ? 'Refunded'
            : 'Payment Pending'}
        </Text>
        <Text style={styles.rosterPayAmt}>${Number(r.price_paid || 0).toFixed(2)}</Text>
      </View>

      {r.addon_summary && (
        <View style={styles.rosterAddonRow}>
          <Ionicons name="time-outline" size={12} color="#0284c7" />
          <Text style={styles.rosterAddonText}>{r.addon_summary}</Text>
        </View>
      )}

      {r.status !== 'dropped' && (
        <View style={styles.rosterActions}>
          {r.payment_status === 'pending' && (
            <>
              <TouchableOpacity
                style={[styles.rosterActionBtn, { backgroundColor: '#dcfce7', borderColor: '#86efac' }, markingPaidId === r.purchase_id && { opacity: 0.6 }]}
                onPress={() => markPaidDirect(r, 'cash')}
                disabled={!!markingPaidId}>
                {markingPaidId === r.purchase_id
                  ? <ActivityIndicator size={12} color="#16a34a" />
                  : <Ionicons name="cash-outline" size={13} color="#16a34a" />}
                <Text style={[styles.rosterActionText, { color: '#16a34a' }]}>Cash</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rosterActionBtn, { backgroundColor: '#eff6ff', borderColor: '#93c5fd' }]}
                onPress={() => generatePaypalLink(r.purchase_id, r.status, r.price_paid)}
                disabled={generatingPaypalLink}>
                {generatingPaypalLink
                  ? <ActivityIndicator size={12} color="#1d4ed8" />
                  : <Ionicons name="card-outline" size={13} color="#1d4ed8" />}
                <Text style={[styles.rosterActionText, { color: '#1d4ed8' }]}>PayPal Link</Text>
              </TouchableOpacity>
            </>
          )}
          {r.status === 'waitlisted' && (
            <TouchableOpacity style={[styles.rosterActionBtn, { backgroundColor: '#dbeafe', borderColor: '#93c5fd' }]} onPress={() => promoteEnrollment(r)}>
              <Ionicons name="arrow-up-circle-outline" size={13} color="#1d4ed8" />
              <Text style={[styles.rosterActionText, { color: '#1d4ed8' }]}>Promote</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[styles.rosterActionBtn, { backgroundColor: '#fee2e2', borderColor: '#fca5a5' }]} onPress={() => dropEnrollment(r)}>
            <Ionicons name="person-remove-outline" size={13} color="#dc2626" />
            <Text style={[styles.rosterActionText, { color: '#dc2626' }]}>Drop</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const renderRoster = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      {/* Stats + Enroll */}
      <View style={styles.rosterTopRow}>
        <View style={styles.rosterStats}>
          <View style={styles.rosterStatChip}>
            <Text style={[styles.rosterStatNum, { color: '#22c55e' }]}>{rosterCounts.enrolled || 0}</Text>
            <Text style={styles.rosterStatLabel}>Enrolled</Text>
          </View>
          <View style={styles.rosterStatChip}>
            <Text style={[styles.rosterStatNum, { color: '#f59e0b' }]}>{rosterCounts.waitlisted || 0}</Text>
            <Text style={styles.rosterStatLabel}>Waitlisted</Text>
          </View>
          <View style={styles.rosterStatChip}>
            <Text style={[styles.rosterStatNum, { color: '#94a3b8' }]}>{rosterCounts.dropped || 0}</Text>
            <Text style={styles.rosterStatLabel}>Dropped</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.enrollBtn} onPress={openEnrollFlow}>
          <Ionicons name="person-add-outline" size={15} color="#fff" />
          <Text style={styles.enrollBtnText}>Enroll</Text>
        </TouchableOpacity>
      </View>

      {loadingRoster ? (
        <ActivityIndicator color={BRAND_GREEN} style={{ marginTop: 40 }} />
      ) : roster.length === 0 ? (
        <View style={styles.emptyTab}>
          <Ionicons name="people-outline" size={48} color="#334155" />
          <Text style={styles.emptyTabText}>No enrollments yet</Text>
          <Text style={styles.emptyTabSub}>Tap Enroll to add a student.</Text>
        </View>
      ) : (
        roster.map(renderRosterStudent)
      )}
      <View style={{ height: 32 }} />
    </ScrollView>
  );

  const renderEcCard = (r, isStandalone) => (
    <View key={r.purchase_id || r.enrollment_id} style={[styles.rosterCard, styles.ecCard]}>
      <View style={styles.rosterCardTop}>
        <View style={[styles.rosterAvatar, { backgroundColor: '#0369a1' }]}>
          <Text style={styles.rosterAvatarText}>{getInitials(`${r.dependent_first_name} ${r.dependent_last_name}`)}</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.rosterName}>{r.dependent_first_name} {r.dependent_last_name}</Text>
          <Text style={styles.rosterSub}>{r.parent_first_name} {r.parent_last_name}</Text>
          <Text style={styles.rosterEmail}>{r.parent_email}</Text>
        </View>
        <View style={[styles.statusPill, {
          backgroundColor: r.payment_status === 'paid' ? '#dcfce7' : r.payment_status === 'refunded' ? '#f3f4f6' : '#fef3c7'
        }]}>
          <Text style={[styles.statusPillText, {
            color: r.payment_status === 'paid' ? '#16a34a' : r.payment_status === 'refunded' ? '#6b7280' : '#d97706'
          }]}>
            {r.payment_status === 'paid' ? 'Paid' : r.payment_status === 'refunded' ? 'Refunded' : 'Pending'}
          </Text>
        </View>
      </View>

      {r.addon_summary && (
        <View style={styles.rosterAddonRow}>
          <Ionicons name="time-outline" size={12} color="#0284c7" />
          <Text style={styles.rosterAddonText}>{r.addon_summary}</Text>
        </View>
      )}

      <View style={styles.rosterPayRow}>
        <Text style={styles.rosterPayAmt}>${Number(r.price_paid || 0).toFixed(2)}</Text>
      </View>

      <View style={styles.rosterActions}>
        {r.payment_status === 'pending' && (
          <>
            <TouchableOpacity
              style={[styles.rosterActionBtn, { backgroundColor: '#dcfce7', borderColor: '#86efac' }, markingPaidId === r.purchase_id && { opacity: 0.6 }]}
              onPress={() => markPaidDirect(r, 'cash')}
              disabled={!!markingPaidId}>
              {markingPaidId === r.purchase_id
                ? <ActivityIndicator size={12} color="#16a34a" />
                : <Ionicons name="cash-outline" size={13} color="#16a34a" />}
              <Text style={[styles.rosterActionText, { color: '#16a34a' }]}>Cash</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.rosterActionBtn, { backgroundColor: '#f0fdf4', borderColor: '#6ee7b7' }, markingPaidId === r.purchase_id && { opacity: 0.6 }]}
              onPress={() => markPaidDirect(r, 'other')}
              disabled={!!markingPaidId}>
              <Ionicons name="document-text-outline" size={13} color="#065f46" />
              <Text style={[styles.rosterActionText, { color: '#065f46' }]}>Check</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.rosterActionBtn, { backgroundColor: '#eff6ff', borderColor: '#93c5fd' }]}
              onPress={() => generatePaypalLink(r.purchase_id, 'enrolled', r.price_paid)}
              disabled={generatingPaypalLink}>
              {generatingPaypalLink
                ? <ActivityIndicator size={12} color="#1d4ed8" />
                : <Ionicons name="card-outline" size={13} color="#1d4ed8" />}
              <Text style={[styles.rosterActionText, { color: '#1d4ed8' }]}>PayPal Link</Text>
            </TouchableOpacity>
          </>
        )}
        {isStandalone && (
          <TouchableOpacity style={[styles.rosterActionBtn, { backgroundColor: '#fee2e2', borderColor: '#fca5a5' }]} onPress={() => cancelEcPurchase(r)}>
            <Ionicons name="close-circle-outline" size={13} color="#dc2626" />
            <Text style={[styles.rosterActionText, { color: '#dc2626' }]}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderEcTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      {/* Enroll EC only button */}
      <TouchableOpacity style={[styles.enrollBtn, { alignSelf: 'flex-end', marginBottom: 16 }]} onPress={openEnrollFlow}>
        <Ionicons name="time-outline" size={15} color="#fff" />
        <Text style={styles.enrollBtnText}>Add EC Purchase</Text>
      </TouchableOpacity>

      {loadingRoster ? (
        <ActivityIndicator color={BRAND_GREEN} style={{ marginTop: 40 }} />
      ) : rosterWithAddons.length === 0 && ecPurchases.length === 0 ? (
        <View style={styles.emptyTab}>
          <Ionicons name="time-outline" size={48} color="#334155" />
          <Text style={styles.emptyTabText}>No Extended Care yet</Text>
          <Text style={styles.emptyTabSub}>Add an EC purchase to get started.</Text>
        </View>
      ) : (
        <>
          {rosterWithAddons.length > 0 && (
            <>
              <View style={styles.ecSectionHeader}>
                <Ionicons name="people-outline" size={14} color="#0284c7" />
                <Text style={styles.ecSectionTitle}>With Camp Enrollment ({rosterWithAddons.length})</Text>
              </View>
              {rosterWithAddons.map(r => renderEcCard(r, false))}
            </>
          )}
          {ecPurchases.length > 0 && (
            <>
              <View style={[styles.ecSectionHeader, rosterWithAddons.length > 0 && { marginTop: 20 }]}>
                <Ionicons name="time-outline" size={14} color="#0284c7" />
                <Text style={styles.ecSectionTitle}>Extended Care Only ({ecPurchases.length})</Text>
              </View>
              {ecPurchases.map(r => renderEcCard(r, true))}
            </>
          )}
        </>
      )}
      <View style={{ height: 32 }} />
    </ScrollView>
  );

  const renderAddonsTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {loadingAddons ? (
        <ActivityIndicator color={BRAND_GREEN} style={{ marginTop: 40 }} />
      ) : addons.length === 0 ? (
        <View style={styles.emptyTab}>
          <Ionicons name="add-circle-outline" size={48} color="#334155" />
          <Text style={styles.emptyTabText}>No add-ons yet</Text>
          <Text style={styles.emptyTabSub}>Add Extended Care or other options below.</Text>
        </View>
      ) : (
        addons.map(addon => (
          <View key={addon.addon_id} style={styles.addonCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.addonName}>{addon.name}</Text>
              <Text style={styles.addonDetail}>${Number(addon.price_per_unit).toFixed(2)} / {addon.unit_label}</Text>
              {!!addon.description && <Text style={styles.addonDesc} numberOfLines={2}>{addon.description}</Text>}
            </View>
            <View style={styles.addonCardRight}>
              <Switch value={!!addon.is_active} onValueChange={() => toggleAddonActive(addon)}
                trackColor={{ false: '#334155', true: '#86efac' }}
                thumbColor={addon.is_active ? '#16a34a' : '#64748b'} />
              <TouchableOpacity onPress={() => openEditAddonForm(addon)} style={styles.addonIconBtn}>
                <Ionicons name="create" size={18} color="#60a5fa" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleDeleteAddon(addon)} style={styles.addonIconBtn}>
                <Ionicons name="trash" size={18} color="#f87171" />
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* Add / Edit form */}
      <View style={styles.addonFormCard}>
        <Text style={styles.addonFormTitle}>{editingAddon ? 'Edit Add-on' : 'New Add-on'}</Text>
        <View style={styles.formGroup}>
          <Text style={styles.label}>Name <Text style={styles.req}>*</Text></Text>
          <TextInput style={[styles.input, addonErrors.name && styles.inputError]}
            value={addonForm.name} onChangeText={t => setAddonForm({ ...addonForm, name: t })}
            placeholder="e.g. Extended Care" placeholderTextColor="#475569" />
          {addonErrors.name && <Text style={styles.errorText}>{addonErrors.name}</Text>}
        </View>
        <View style={styles.formGroup}>
          <Text style={styles.label}>Description</Text>
          <TextInput style={styles.input} value={addonForm.description}
            onChangeText={t => setAddonForm({ ...addonForm, description: t })}
            placeholder="Before/after camp supervision" placeholderTextColor="#475569" />
        </View>
        <View style={styles.formRow}>
          <View style={styles.inputHalf}>
            <Text style={styles.label}>Price/Unit <Text style={styles.req}>*</Text></Text>
            <TextInput style={[styles.input, addonErrors.price_per_unit && styles.inputError]}
              value={addonForm.price_per_unit} onChangeText={t => setAddonForm({ ...addonForm, price_per_unit: t })}
              placeholder="10.00" placeholderTextColor="#475569" keyboardType="decimal-pad" />
            {addonErrors.price_per_unit && <Text style={styles.errorText}>{addonErrors.price_per_unit}</Text>}
          </View>
          <View style={styles.inputHalf}>
            <Text style={styles.label}>Unit Label <Text style={styles.req}>*</Text></Text>
            <TextInput style={[styles.input, addonErrors.unit_label && styles.inputError]}
              value={addonForm.unit_label} onChangeText={t => setAddonForm({ ...addonForm, unit_label: t })}
              placeholder="drop-in" placeholderTextColor="#475569" />
            {addonErrors.unit_label && <Text style={styles.errorText}>{addonErrors.unit_label}</Text>}
          </View>
        </View>
        <TouchableOpacity
          style={styles.addonTimeSlotToggle}
          activeOpacity={0.8}
          onPress={() => setAddonForm(f => ({ ...f, has_time_slots: !f.has_time_slots }))}>
          <View style={{ flex: 1 }}>
            <Text style={styles.addonTimeSlotLabel}>Before & After Care time slots</Text>
            <Text style={styles.addonTimeSlotSub}>Shows separate Before (8–9am) and After (4–5pm) counters during enrollment</Text>
          </View>
          <Switch
            value={!!addonForm.has_time_slots}
            onValueChange={v => setAddonForm(f => ({ ...f, has_time_slots: v }))}
            trackColor={{ false: '#e2e8f0', true: '#86efac' }}
            thumbColor={addonForm.has_time_slots ? BRAND_GREEN : '#94a3b8'}
          />
        </TouchableOpacity>
        <View style={styles.addonFormBtns}>
          <TouchableOpacity style={styles.addonFormCancel} onPress={openCreateAddonForm}>
            <Text style={styles.addonFormCancelText}>{editingAddon ? 'Cancel' : 'Clear'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addonFormSave} onPress={saveAddon}>
            <Text style={styles.addonFormSaveText}>{editingAddon ? 'Update' : 'Add'} Add-on</Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={{ height: 32 }} />
    </ScrollView>
  );

  // ---- Edit camp modal ----
  const renderEditModal = () => (
    <Modal visible={editModalVisible} animationType="slide" transparent onRequestClose={() => setEditModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Camp</Text>
            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
              <Ionicons name="close" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody}>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Camp Name <Text style={styles.req}>*</Text></Text>
              <TextInput style={[styles.input, editErrors.name && styles.inputError]}
                value={editForm.name} onChangeText={t => setEditForm({ ...editForm, name: t })}
                placeholder="Camp name" placeholderTextColor="#94a3b8" />
              {editErrors.name && <Text style={styles.errorText}>{editErrors.name}</Text>}
            </View>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Description</Text>
              <TextInput style={[styles.input, { minHeight: 72 }]} value={editForm.description}
                onChangeText={t => setEditForm({ ...editForm, description: t })}
                placeholder="What campers will learn" placeholderTextColor="#94a3b8"
                multiline textAlignVertical="top" />
            </View>
            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Subject</Text>
                <TouchableOpacity style={styles.pickerBtn} onPress={() => pickFromList('Subject',
                  [{ label: 'None', value: '' }].concat(subjects.map(s => ({ label: s.name, value: String(s.type_id) }))),
                  editForm.type_id, v => setEditForm({ ...editForm, type_id: v }))}>
                  <Text style={styles.pickerBtnText} numberOfLines={1}>{editForm.type_id ? subjectLabel(editForm.type_id) : 'None'}</Text>
                  <Ionicons name="chevron-down" size={14} color="#64748b" />
                </TouchableOpacity>
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Instructor</Text>
                <TouchableOpacity style={styles.pickerBtn} onPress={() => pickFromList('Instructor',
                  [{ label: 'Unassigned', value: '' }].concat(instructors.map(i => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) }))),
                  editForm.instructor_id, v => setEditForm({ ...editForm, instructor_id: v }))}>
                  <Text style={styles.pickerBtnText} numberOfLines={1}>{editForm.instructor_id ? instructorLabel(editForm.instructor_id) : 'Unassigned'}</Text>
                  <Ionicons name="chevron-down" size={14} color="#64748b" />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Price <Text style={styles.req}>*</Text></Text>
                <TextInput style={[styles.input, editErrors.price && styles.inputError]}
                  value={editForm.price} onChangeText={t => setEditForm({ ...editForm, price: t })}
                  placeholder="450.00" placeholderTextColor="#94a3b8" keyboardType="decimal-pad" />
                {editErrors.price && <Text style={styles.errorText}>{editErrors.price}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Max Students <Text style={styles.req}>*</Text></Text>
                <TextInput style={[styles.input, editErrors.max_students && styles.inputError]}
                  value={editForm.max_students} onChangeText={t => setEditForm({ ...editForm, max_students: t })}
                  keyboardType="numeric" placeholderTextColor="#94a3b8" />
                {editErrors.max_students && <Text style={styles.errorText}>{editErrors.max_students}</Text>}
              </View>
            </View>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Status</Text>
              <TouchableOpacity style={styles.pickerBtn} onPress={() => pickFromList('Status',
                STATUS_OPTIONS.map(s => ({ label: statusLabel(s), value: s })),
                editForm.status, v => setEditForm({ ...editForm, status: v }))}>
                <Text style={styles.pickerBtnText}>{statusLabel(editForm.status)}</Text>
                <Ionicons name="chevron-down" size={14} color="#64748b" />
              </TouchableOpacity>
            </View>
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setEditModalVisible(false)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalSave} onPress={saveEdit}>
              <Text style={styles.modalSaveText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // ---- Enroll modal ----
  const enrollTotal = (enrollEcOnly ? 0 : Number(camp.price || 0)) + enrollAddonTotal;
  // Disabled when no child selected, submitting, or EC-only with zero addon qty
  const enrollSubmitDisabled = !enrollSelectedDepId || enrollSubmitting ||
    (enrollEcOnly && enrollAddonTotal === 0);

  const renderEnrollAddonPanel = () => {
    const slotNames = new Set(enrollCampAddons.filter(a => a.has_time_slots).map(a => a.name));
    const visibleAddons = enrollCampAddons.filter(a => a.has_time_slots || !slotNames.has(a.name));
    return visibleAddons.map(addon => {
      if (addon.has_time_slots) {
        return (
          <View key={addon.addon_id} style={{ marginBottom: 6 }}>
            <View style={styles.addonSlotHeader}>
              <Text style={styles.addonStepperName}>{addon.name}</Text>
              <Text style={styles.addonStepperSub}>${Number(addon.price_per_unit || 0).toFixed(2)} / {addon.unit_label}</Text>
            </View>
            {[
              { slotKey: 'before_care', label: 'Before Care', time: '8:00 – 9:00 am', icon: 'sunny-outline' },
              { slotKey: 'after_care',  label: 'After Care',  time: '4:00 – 5:00 pm', icon: 'moon-outline'  },
            ].map(({ slotKey, label, time, icon }) => {
              const key = `${addon.addon_id}_${slotKey}`;
              const qty = enrollAddonQtys[key] || 0;
              return (
                <View key={slotKey} style={styles.addonSlotRow}>
                  <Ionicons name={icon} size={14} color="#64748b" />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.addonSlotLabel}>{label}</Text>
                    <Text style={styles.addonSlotTime}>{time}</Text>
                  </View>
                  <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustEnrollAddon(key, -1)}>
                    <Text style={styles.stepperBtnText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.stepperVal}>{qty}</Text>
                  <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustEnrollAddon(key, 1)}>
                    <Text style={styles.stepperBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        );
      }
      const qty = enrollAddonQtys[addon.addon_id] || 0;
      return (
        <View key={addon.addon_id} style={styles.addonStepperRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.addonStepperName}>{addon.name}</Text>
            <Text style={styles.addonStepperSub}>${Number(addon.price_per_unit || 0).toFixed(2)} / {addon.unit_label}</Text>
          </View>
          <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustEnrollAddon(addon.addon_id, -1)}>
            <Text style={styles.stepperBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.stepperVal}>{qty}</Text>
          <TouchableOpacity style={styles.stepperBtn} onPress={() => adjustEnrollAddon(addon.addon_id, 1)}>
            <Text style={styles.stepperBtnText}>+</Text>
          </TouchableOpacity>
        </View>
      );
    });
  };

  const renderEnrollModal = () => (
    <Modal visible={enrollVisible} animationType="slide" transparent onRequestClose={() => setEnrollVisible(false)}>
      <View style={styles.modalOverlay}>
        {/* Wide card: fills up to 820px so left/right columns both breathe */}
        <View style={[styles.modalCard, { maxWidth: 820, maxHeight: '92%' }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Enroll Student</Text>
            <TouchableOpacity onPress={() => setEnrollVisible(false)}>
              <Ionicons name="close" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* ── Top strip: camp summary + EC toggle + parent search (full width) ── */}
          <View style={{ paddingHorizontal: 20, paddingTop: 14 }}>
            <View style={styles.enrollSummaryCard}>
              <Text style={styles.enrollSummaryName}>{camp.name}</Text>
              <Text style={styles.enrollSummarySub}>{fmtDate(camp.week_start_date)} · ${Number(camp.price || 0).toFixed(2)}/wk</Text>
            </View>

            <View style={[styles.ecToggleRow, { marginBottom: 12 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ecToggleLabel}>Extended Care Only</Text>
                <Text style={styles.ecToggleSub}>Skip camp seat — purchase drop-ins only</Text>
              </View>
              <Switch value={enrollEcOnly} onValueChange={setEnrollEcOnly}
                trackColor={{ false: '#e2e8f0', true: '#0284c7' }} thumbColor="#fff" />
            </View>

            <Text style={[styles.enrollSectionLabel, { marginBottom: 6 }]}>
              {enrollSelectedUser ? 'Parent Account' : 'Search Parent Account'}
            </Text>
            {enrollSelectedUser ? (
              <View style={[styles.enrollSelectedUser, { marginBottom: 4 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.enrollSelectedName}>{enrollSelectedUser.firstname} {enrollSelectedUser.lastname}</Text>
                  <Text style={styles.enrollSelectedEmail}>{enrollSelectedUser.email}</Text>
                </View>
                <TouchableOpacity onPress={() => { setEnrollSelectedUser(null); setEnrollSelectedDepId(null); setEnrollDependents([]); setEnrollUserQuery(''); setEnrollUserResults([]); }}>
                  <Ionicons name="close-circle" size={20} color="#94a3b8" />
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ marginBottom: 4 }}>
                <View style={styles.enrollSearchRow}>
                  <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="Name or email..." placeholderTextColor="#94a3b8"
                    value={enrollUserQuery}
                    onChangeText={t => { setEnrollUserQuery(t); searchEnrollUsers(t); }}
                    autoCapitalize="none" />
                  {enrollSearching && <ActivityIndicator size="small" color={BRAND_GREEN} style={{ marginLeft: 8 }} />}
                </View>
                {enrollUserResults.length > 0 && (
                  <View style={styles.enrollResultsList}>
                    {enrollUserResults.map(u => (
                      <TouchableOpacity key={u.users_id} style={styles.enrollResultRow} onPress={() => selectEnrollUser(u)}>
                        <View style={styles.enrollResultAvatar}>
                          <Text style={styles.enrollResultAvatarText}>{getInitials(`${u.firstname} ${u.lastname}`)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.enrollResultName}>{u.firstname} {u.lastname}</Text>
                          <Text style={styles.enrollResultEmail}>{u.email}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color="#64748b" />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>

          {/* ── Two-column body: child list (left) | EC addons + payment (right) ── */}
          {enrollSelectedUser ? (
            <View style={{ flexDirection: 'row', flex: 1, minHeight: 0, borderTopWidth: 1, borderTopColor: '#f1f5f9', marginTop: 10 }}>
              {/* Left column: child list */}
              <View style={{ flex: 1, borderRightWidth: 1, borderRightColor: '#f1f5f9' }}>
                <Text style={[styles.enrollSectionLabel, { paddingHorizontal: 16, paddingTop: 14, marginBottom: 8 }]}>Select Child</Text>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
                  {enrollLoadingDeps
                    ? <ActivityIndicator color={BRAND_GREEN} style={{ marginVertical: 12 }} />
                    : enrollDependents.length === 0
                    ? <Text style={styles.helpText}>No children on this account.</Text>
                    : enrollDependents.map(dep => {
                        const sel = enrollSelectedDepId === dep.dependent_id;
                        return (
                          <TouchableOpacity key={dep.dependent_id}
                            style={[styles.enrollDepRow, sel && styles.enrollDepRowSel, { marginBottom: 6 }]}
                            onPress={() => setEnrollSelectedDepId(dep.dependent_id)}>
                            <Ionicons name={sel ? 'radio-button-on' : 'radio-button-off'} size={20}
                              color={sel ? BRAND_GREEN : '#94a3b8'} />
                            <View style={{ flex: 1, marginLeft: 10 }}>
                              <Text style={styles.enrollDepName}>{dep.first_name} {dep.last_name}</Text>
                              {dep.grade_level ? <Text style={styles.enrollDepSub}>Grade {dep.grade_level}</Text> : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                </ScrollView>
              </View>

              {/* Right column: EC addons + payment (visible once child is selected) */}
              <View style={{ width: 280, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 }}>
                {enrollSelectedDepId ? (
                  <>
                    {enrollCampAddons.length > 0 && (
                      <>
                        <Text style={[styles.enrollSectionLabel, { marginBottom: 8 }]}>Extended Care</Text>
                        {renderEnrollAddonPanel()}
                        <View style={{ height: 6 }} />
                      </>
                    )}
                    <Text style={[styles.enrollSectionLabel, { marginBottom: 8, marginTop: enrollCampAddons.length > 0 ? 6 : 0 }]}>Payment Method</Text>
                    {[
                      { value: 'pay_later', label: 'Pay Later', sub: 'Pending', icon: 'time-outline' },
                      { value: 'cash',      label: 'Cash — Paid Now', sub: 'Mark paid immediately', icon: 'cash-outline' },
                      { value: 'paypal',    label: 'PayPal Link', sub: 'Parent pays online', icon: 'card-outline' },
                    ].map(opt => (
                      <TouchableOpacity key={opt.value}
                        style={[styles.payOption, enrollPaymentMethod === opt.value && styles.payOptionSel, { marginBottom: 6 }]}
                        onPress={() => setEnrollPaymentMethod(opt.value)}>
                        <Ionicons name={opt.icon} size={17} color={enrollPaymentMethod === opt.value ? BRAND_GREEN : '#64748b'} />
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={[styles.payOptionText, enrollPaymentMethod === opt.value && { color: '#0f172a', fontWeight: '700' }]}>{opt.label}</Text>
                          <Text style={styles.payOptionSub}>{opt.sub}</Text>
                        </View>
                        <Ionicons name={enrollPaymentMethod === opt.value ? 'radio-button-on' : 'radio-button-off'} size={18}
                          color={enrollPaymentMethod === opt.value ? BRAND_GREEN : '#94a3b8'} />
                      </TouchableOpacity>
                    ))}
                  </>
                ) : (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="person-outline" size={32} color="#cbd5e1" />
                    <Text style={{ fontSize: 12, color: '#94a3b8', marginTop: 8, textAlign: 'center' }}>Select a child{'\n'}to configure</Text>
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View style={{ height: 16 }} />
          )}

          {/* Footer: Cancel | Total (centre) | Action */}
          <View style={[styles.modalFooter, { borderTopWidth: 1, borderTopColor: '#f1f5f9', alignItems: 'center' }]}>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setEnrollVisible(false)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>Total</Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: '#0f172a', marginTop: 1 }}>${enrollTotal.toFixed(2)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.modalSave, enrollSubmitDisabled && styles.modalSaveDisabled]}
              onPress={submitEnrollment} disabled={enrollSubmitDisabled}>
              <Text style={styles.modalSaveText}>
                {enrollSubmitting ? 'Saving...' : enrollEcOnly ? 'Purchase Extended Care' : 'Enroll Student'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderMarkPaidModal = () => (
    <Modal visible={!!markPaidRow} animationType="fade" transparent onRequestClose={() => setMarkPaidRow(null)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { maxHeight: 360 }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Record Payment</Text>
            <TouchableOpacity onPress={() => setMarkPaidRow(null)}>
              <Ionicons name="close" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>
          <View style={styles.modalBody}>
            <Text style={styles.rosterName}>{markPaidRow?.dependent_first_name} {markPaidRow?.dependent_last_name}</Text>
            <Text style={[styles.rosterSub, { marginBottom: 16 }]}>Amount: ${Number(markPaidRow?.price_paid || 0).toFixed(2)}</Text>
            {[{ value: 'cash', label: 'Cash' }, { value: 'other', label: 'Check / Other' }].map(opt => (
              <TouchableOpacity key={opt.value} style={[styles.payOption, markPaidMethod === opt.value && styles.payOptionSel]}
                onPress={() => setMarkPaidMethod(opt.value)}>
                <Text style={[styles.payOptionText, markPaidMethod === opt.value && { color: '#0f172a', fontWeight: '700' }]}>{opt.label}</Text>
                <View style={{ flex: 1 }} />
                <Ionicons name={markPaidMethod === opt.value ? 'radio-button-on' : 'radio-button-off'} size={18}
                  color={markPaidMethod === opt.value ? BRAND_GREEN : '#94a3b8'} />
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setMarkPaidRow(null)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalSave, markPaidSubmitting && styles.modalSaveDisabled]}
              onPress={submitMarkPaid} disabled={markPaidSubmitting}>
              <Text style={styles.modalSaveText}>{markPaidSubmitting ? 'Saving...' : 'Mark as Paid'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  // ---- Main render ----
  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Hero */}
        <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          {/* Decorative depth circles */}
          <View style={[styles.decorCircle, { width: 280, height: 280, right: -90, top: -90 }]} />
          <View style={[styles.decorCircle, { width: 160, height: 160, right: 30, bottom: -60 }]} />
          <View style={[styles.decorCircle, { width: 80, height: 80, left: 40, bottom: 10, opacity: 0.06 }]} />

          {/* Top row: back | status badge (centre) | actions */}
          <View style={styles.heroTopRow}>
            <TouchableOpacity style={styles.heroBack} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={20} color="rgba(255,255,255,0.9)" />
            </TouchableOpacity>
            <View style={[styles.heroStatusBadge, isPast && { borderColor: 'rgba(239,68,68,0.6)', backgroundColor: 'rgba(139,0,0,0.45)' }]}>
              <View style={[styles.statusDot, { backgroundColor: isPast ? '#ef4444' : statusColor }]} />
              <Text style={[styles.heroStatusText, isPast && { color: '#fca5a5', fontWeight: '800', letterSpacing: 1.5 }]}>
                {isPast ? 'CLOSED' : statusLabel(camp.status).toUpperCase()}
              </Text>
            </View>
            <View style={styles.heroActionsRow}>
              <TouchableOpacity style={styles.heroActionBtn} onPress={openEditModal}>
                <Ionicons name="create-outline" size={18} color="rgba(255,255,255,0.85)" />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.heroActionBtn, styles.heroDeleteBtn]} onPress={handleDelete}>
                <Ionicons name="trash-outline" size={17} color="#fca5a5" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroBody}>
            {/* Season chip — small, aligned left, below top row */}
            {!!seasonName && (
              <View style={styles.heroSeasonChip}>
                <Ionicons name="layers-outline" size={11} color="rgba(255,255,255,0.7)" />
                <Text style={styles.heroSeasonChipText}>{seasonName}</Text>
              </View>
            )}

            {/* CLOSED banner — only for past camps */}
            {isPast && (
              <View style={styles.heroClosedBanner}>
                <Ionicons name="lock-closed" size={15} color="#ef4444" />
                <Text style={styles.heroClosedBannerText}>CAMP CLOSED</Text>
              </View>
            )}

            {/* Camp name — large and prominent */}
            <Text style={styles.heroTitle} numberOfLines={2}>{camp.name}</Text>

            {/* Date + time pills — high contrast, can't miss these */}
            <View style={styles.heroPillsRow}>
              <View style={styles.heroPill}>
                <Ionicons name="calendar-outline" size={14} color="#ffffff" />
                <Text style={styles.heroPillText}>{fmtDate(camp.week_start_date)} – {fmtDate(camp.week_end_date)}</Text>
              </View>
              <View style={[styles.heroPill, styles.heroPillTime]}>
                <Ionicons name="time-outline" size={14} color="#ffffff" />
                <Text style={styles.heroPillText}>
                  {fmtTime((camp.daily_start_time || '').slice(0, 5))} – {fmtTime((camp.daily_end_time || '').slice(0, 5))}
                </Text>
              </View>
            </View>
            {!!dayStr && <Text style={styles.heroDayText}>{dayStr}</Text>}

            <View style={styles.heroStats}>
              <View style={styles.heroEnrollSection}>
                <View style={styles.heroEnrollBar}>
                  <View style={[styles.heroEnrollFill, { width: `${enrolledPct}%`, backgroundColor: enrolledPct >= 100 ? '#fbbf24' : '#ffffff' }]} />
                </View>
                <Text style={styles.heroEnrollText}>{enrolledCount} / {camp.max_students} seats · {enrolledPct}%</Text>
              </View>
              <View style={styles.heroPriceBadge}>
                <Text style={styles.heroPriceText}>${Number(camp.price || 0).toFixed(2)}</Text>
                <Text style={styles.heroPriceUnit}>/wk</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Tab bar */}
        <View style={styles.tabBar}>
          {TABS.map(tab => {
            const active = activeTab === tab.id;
            const badge = tab.id === 'roster' ? (roster.filter(r => r.status !== 'dropped').length || null)
              : tab.id === 'ec' ? ((rosterWithAddons.length + ecPurchases.length) || null)
              : tab.id === 'addons' ? (addons.length || null)
              : null;
            return (
              <TouchableOpacity key={tab.id} style={[styles.tab, active && styles.tabActive]}
                onPress={() => setActiveTab(tab.id)} activeOpacity={0.75}>
                <Ionicons name={tab.icon} size={17} color={active ? '#ffffff' : '#94a3b8'} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
                {badge != null && (
                  <View style={[styles.tabBadge, active && styles.tabBadgeActive]}>
                    <Text style={[styles.tabBadgeText, active && styles.tabBadgeTextActive]}>{badge}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Content */}
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'roster'   && renderRoster()}
        {activeTab === 'ec'       && renderEcTab()}
        {activeTab === 'addons'   && renderAddonsTab()}

        {/* Modals */}
        {renderEditModal()}
        {renderEnrollModal()}
        {renderMarkPaidModal()}

        {/* Closed-camp enroll confirmation */}
        <Modal visible={closedEnrollConfirmVisible} animationType="fade" transparent onRequestClose={() => setClosedEnrollConfirmVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { overflow: 'hidden' }]}>
              {/* Red accent bar */}
              <View style={{ height: 5, backgroundColor: '#ef4444' }} />
              <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 8 }}>
                <View style={styles.closedConfirmIconRing}>
                  <Ionicons name="lock-closed" size={28} color="#ef4444" />
                </View>
              </View>
              <View style={[styles.modalBody, { alignItems: 'center', paddingBottom: 8 }]}>
                <Text style={styles.closedConfirmTitle}>Camp Has Ended</Text>
                <Text style={styles.closedConfirmSub}>
                  <Text style={{ fontWeight: '700', color: '#0f172a' }}>{camp.name}</Text>
                  {' '}ended on{' '}
                  <Text style={{ fontWeight: '700', color: '#0f172a' }}>{fmtDate(camp.week_end_date)}</Text>
                  {'. '}This camp week has already passed. Enrolling a student now will add them to a closed camp.
                </Text>
              </View>
              <View style={[styles.modalFooter, { marginTop: 8 }]}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setClosedEnrollConfirmVisible(false)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSave, { backgroundColor: '#ef4444', flexDirection: 'row' }]}
                  onPress={() => { setClosedEnrollConfirmVisible(false); _doOpenEnrollFlow(); }}>
                  <Ionicons name="person-add-outline" size={15} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.modalSaveText}>Enroll Anyway</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={generatingPaypalLink} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { maxHeight: 140, alignItems: 'center', justifyContent: 'center' }]}>
              <ActivityIndicator size="large" color={BRAND_GREEN} />
              <Text style={[styles.helpText, { marginTop: 12 }]}>Generating PayPal link…</Text>
            </View>
          </View>
        </Modal>

        <Modal visible={showPaypalLinkModal} animationType="slide" transparent onRequestClose={closePaypalModal}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { maxHeight: '85%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>PayPal Payment Link</Text>
                <TouchableOpacity onPress={closePaypalModal}>
                  <Ionicons name="close" size={24} color="#64748b" />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.modalBody}>
                {paypalLink && (
                  <>
                    <Text style={styles.rosterName}>{paypalLink.learner_name}</Text>
                    <Text style={styles.rosterSub}>
                      {paypalLink.label ? `${paypalLink.camp_name} · ${paypalLink.label}` : paypalLink.camp_name}
                    </Text>
                    <Text style={[styles.enrollTotalValue, { marginTop: 8, marginBottom: 16 }]}>${Number(paypalLink.amount || 0).toFixed(2)}</Text>
                    <View style={{ alignItems: 'center', marginBottom: 12 }}>
                      <Image
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(paypalLink.payment_link)}` }}
                        style={{ width: 160, height: 160, borderRadius: 10 }} resizeMode="contain" />
                      <Text style={[styles.helpText, { marginTop: 8, textAlign: 'center' }]}>Scan with the parent's phone</Text>
                    </View>
                    <View style={{ backgroundColor: '#f8fafc', borderRadius: 10, padding: 10, marginBottom: 12 }}>
                      <Text style={styles.rosterSub} numberOfLines={2}>{paypalLink.payment_link}</Text>
                    </View>
                    <TouchableOpacity style={[styles.modalSave, paypalLinkCopied && { backgroundColor: '#16a34a' }]} onPress={copyPaypalLink}>
                      <Text style={styles.modalSaveText}>{paypalLinkCopied ? 'Copied!' : 'Copy Link'}</Text>
                    </TouchableOpacity>
                    <Text style={[styles.helpText, { marginTop: 12 }]}>Link expires in {paypalLink.expires_in || '24 hours'}</Text>
                  </>
                )}
              </ScrollView>
              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={[styles.modalSave, { flex: 1 }, checkingPaypalPayment && styles.modalSaveDisabled]}
                  onPress={checkPaypalStatus} disabled={checkingPaypalPayment}>
                  {checkingPaypalPayment ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalSaveText}>Check Payment Status</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <ListPickerModal
          visible={!!activePicker}
          title={activePicker?.title || ''}
          options={activePicker?.options || []}
          selectedValue={activePicker?.selectedValue}
          onSelect={v => activePicker?.onSelect?.(v)}
          onClose={() => setActivePicker(null)}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  safeArea: { flex: 1 },

  // Hero
  hero: { paddingBottom: 20, overflow: 'hidden' },
  decorCircle: {
    position: 'absolute', borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroTopRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 14, marginBottom: 14,
  },
  heroBack: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroActionsRow: { flexDirection: 'row', gap: 8 },
  heroActionBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroDeleteBtn: { borderColor: 'rgba(252,165,165,0.4)', backgroundColor: 'rgba(127,0,0,0.35)' },
  heroBody: { paddingHorizontal: 20, paddingBottom: 6 },
  heroStatusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 7,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroSeasonChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    alignSelf: 'flex-start', marginBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  heroSeasonChipText: { fontSize: 11, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },
  heroClosedBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start',
    marginBottom: 10, backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1.5, borderColor: 'rgba(239,68,68,0.55)',
  },
  heroClosedBannerText: { fontSize: 17, fontWeight: '900', color: '#ef4444', letterSpacing: 2 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  heroStatusText: { fontSize: 12, fontWeight: '800', color: '#ffffff', letterSpacing: 1.4 },
  heroTitle: { fontSize: 30, fontWeight: '900', color: '#ffffff', marginBottom: 14, lineHeight: 36, letterSpacing: -0.5 },
  heroPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  heroPill: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroPillTime: { borderColor: BRAND_GREEN + 'aa' },
  heroPillText: { fontSize: 13, fontWeight: '700', color: '#ffffff' },
  heroDayText: { fontSize: 16, color: '#ffffff', fontWeight: '700', marginBottom: 16, letterSpacing: 0.3 },
  heroStats: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6 },
  heroEnrollSection: { flex: 1 },
  heroEnrollBar: { height: 8, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 4, marginBottom: 7, overflow: 'hidden' },
  heroEnrollFill: { height: '100%', borderRadius: 4 },
  heroEnrollText: { fontSize: 15, color: '#ffffff', fontWeight: '700' },
  heroPriceBadge: {
    flexDirection: 'row', alignItems: 'baseline',
    backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  heroPriceText: { fontSize: 22, fontWeight: '900', color: '#ffffff' },
  heroPriceUnit: { fontSize: 14, color: 'rgba(255,255,255,0.8)', marginLeft: 3, fontWeight: '700' },

  // Tab bar — SJIC brand green filled pill for active tab
  tabBar: {
    flexDirection: 'row', backgroundColor: '#f1f5f9',
    paddingHorizontal: 10, paddingVertical: 8, gap: 6,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingVertical: 11, paddingHorizontal: 4, borderRadius: 10,
  },
  tabActive: {
    backgroundColor: BRAND_GREEN,
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  tabLabel: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  tabLabelActive: { color: '#ffffff', fontWeight: '700' },
  tabBadge: {
    backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: 999,
    minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 5, marginLeft: 1,
  },
  tabBadgeActive: { backgroundColor: 'rgba(255,255,255,0.3)' },
  tabBadgeText: { fontSize: 10, fontWeight: '700', color: '#475569' },
  tabBadgeTextActive: { color: '#ffffff' },

  // Tab content
  tabContent: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },

  // Overview — stats row
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statBlock: {
    flex: 1, backgroundColor: '#ffffff', borderRadius: 14, padding: 14,
    borderTopWidth: 3, alignItems: 'center',
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 6, elevation: 2,
  },
  statNum: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginBottom: 3 },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.6 },

  // Overview — schedule card (prominent date + time)
  scheduleCard: {
    backgroundColor: '#ffffff', borderRadius: 16, marginBottom: 12,
    overflow: 'hidden', flexDirection: 'row',
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  scheduleAccent: { width: 5, backgroundColor: BRAND_GREEN },
  scheduleCardInner: { flex: 1, padding: 18 },
  scheduleItem: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  scheduleIconWrap: {
    width: 46, height: 46, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  scheduleItemLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
  scheduleItemMain: { fontSize: 20, fontWeight: '800', color: '#0f172a', lineHeight: 24 },
  scheduleItemSub: { fontSize: 13, color: '#64748b', marginTop: 3, fontWeight: '500' },
  scheduleDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 16 },

  // Overview — info cards (instructor, subject, description, season)
  overviewCard: {
    backgroundColor: '#ffffff', borderRadius: 14, padding: 16, marginBottom: 10,
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 8, elevation: 2,
  },
  overviewCardLabel: { fontSize: 10, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  instructorRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  instructorAvatar: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#dcfce7',
    alignItems: 'center', justifyContent: 'center',
  },
  instructorAvatarText: { fontSize: 14, fontWeight: '700', color: '#15803d' },
  instructorNameLarge: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  overviewUnassigned: { fontSize: 14, color: '#94a3b8', fontStyle: 'italic' },
  overviewSubjectRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overviewSubjectText: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  overviewDesc: { fontSize: 14, color: '#475569', lineHeight: 22 },
  overviewSeasonText: { fontSize: 13, color: '#64748b', fontWeight: '500' },

  editBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#0f172a', borderRadius: 14, paddingVertical: 15, marginTop: 4,
  },
  editBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },

  // Roster
  rosterTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  rosterStats: { flexDirection: 'row', gap: 10 },
  rosterStatChip: { alignItems: 'center' },
  rosterStatNum: { fontSize: 20, fontWeight: '800' },
  rosterStatLabel: { fontSize: 10, color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase' },
  enrollBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#0284c7', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  enrollBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  rosterCard: {
    backgroundColor: '#ffffff', borderRadius: 14, padding: 14, marginBottom: 10,
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 8, elevation: 2,
  },
  ecCard: { borderLeftWidth: 3, borderLeftColor: '#0284c7' },
  rosterCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  rosterAvatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#e0f2fe',
    alignItems: 'center', justifyContent: 'center',
  },
  rosterAvatarText: { fontSize: 14, fontWeight: '700', color: '#0369a1' },
  rosterName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  rosterSub: { fontSize: 12, color: '#64748b', marginTop: 1 },
  rosterEmail: { fontSize: 11, color: '#94a3b8', marginTop: 1 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  rosterPayRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  rosterPayText: { fontSize: 12, fontWeight: '600', flex: 1 },
  rosterPayAmt: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  rosterAddonRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  rosterAddonText: { fontSize: 12, color: '#0284c7', flex: 1 },
  rosterActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  rosterActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1,
  },
  rosterActionText: { fontSize: 12, fontWeight: '600' },

  // EC tab
  ecSectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  ecSectionTitle: { fontSize: 13, fontWeight: '700', color: '#0284c7' },

  // Empty states
  emptyTab: { alignItems: 'center', paddingVertical: 60 },
  emptyTabText: { fontSize: 16, fontWeight: '700', color: '#334155', marginTop: 14 },
  emptyTabSub: { fontSize: 13, color: '#94a3b8', marginTop: 6, textAlign: 'center' },

  // Add-ons
  addonCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff',
    borderRadius: 12, padding: 14, marginBottom: 8,
    shadowColor: '#94a3b8', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 1,
  },
  addonName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  addonDetail: { fontSize: 12, color: '#64748b', marginTop: 2 },
  addonDesc: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  addonCardRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addonIconBtn: { padding: 6 },
  addonFormCard: {
    backgroundColor: '#ffffff', borderRadius: 16, padding: 16, marginTop: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  addonFormTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 14 },
  addonFormBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  addonFormCancel: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  addonFormCancelText: { fontSize: 14, fontWeight: '600', color: '#64748b' },
  addonFormSave: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 10, backgroundColor: '#7c3aed' },
  addonFormSaveText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  // Modals
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.5)',
    alignItems: 'center', justifyContent: 'center', padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff', borderRadius: 20, width: '100%', maxWidth: 440,
    shadowColor: '#000', shadowOffset: { width: 0, height: 20 }, shadowOpacity: 0.25, shadowRadius: 40, elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  modalBody: { paddingHorizontal: 20, paddingTop: 16 },
  modalFooter: {
    flexDirection: 'row', gap: 10, padding: 16,
    borderTopWidth: 1, borderTopColor: '#f1f5f9',
  },
  modalCancel: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  modalCancelText: { fontSize: 15, fontWeight: '600', color: '#64748b' },
  modalSave: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, backgroundColor: '#0f172a' },
  modalSaveText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  modalSaveDisabled: { backgroundColor: '#cbd5e1' },
  closedConfirmIconRing: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(239,68,68,0.1)', borderWidth: 2, borderColor: 'rgba(239,68,68,0.25)',
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  closedConfirmTitle: { fontSize: 19, fontWeight: '800', color: '#0f172a', marginBottom: 10, textAlign: 'center' },
  closedConfirmSub: { fontSize: 14, color: '#475569', lineHeight: 21, textAlign: 'center' },

  // Form
  formGroup: { marginBottom: 14 },
  formRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  inputHalf: { flex: 1 },
  label: { fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  req: { color: '#ef4444' },
  input: {
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  inputError: { borderColor: '#ef4444' },
  errorText: { fontSize: 11, color: '#ef4444', marginTop: 4 },
  pickerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 11, backgroundColor: '#f8fafc',
  },
  pickerBtnText: { fontSize: 14, color: '#0f172a', flex: 1 },
  helpText: { fontSize: 12, color: '#94a3b8' },

  // Enroll modal specific
  enrollSummaryCard: {
    backgroundColor: '#f8fafc', borderRadius: 12, padding: 14, marginBottom: 14,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  enrollSummaryName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  enrollSummarySub: { fontSize: 12, color: '#64748b', marginTop: 3 },
  ecToggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#f0f9ff', borderRadius: 12, padding: 14, marginBottom: 16,
    borderWidth: 1, borderColor: '#bae6fd',
  },
  ecToggleLabel: { fontSize: 14, fontWeight: '700', color: '#0369a1' },
  ecToggleSub: { fontSize: 12, color: '#0284c7', marginTop: 2 },
  enrollSectionLabel: { fontSize: 11, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  enrollSelectedUser: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc',
    borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12,
  },
  enrollSelectedName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  enrollSelectedEmail: { fontSize: 12, color: '#64748b', marginTop: 2 },
  enrollSearchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  enrollResultsList: { borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, overflow: 'hidden', marginBottom: 12 },
  enrollResultRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  enrollResultAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#dbeafe', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  enrollResultAvatarText: { fontSize: 12, fontWeight: '700', color: '#1d4ed8' },
  enrollResultName: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  enrollResultEmail: { fontSize: 11, color: '#64748b' },
  enrollDepRow: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 10, padding: 12, marginBottom: 8,
  },
  enrollDepRowSel: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  enrollDepName: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  enrollDepSub: { fontSize: 12, color: '#64748b' },
  addonStepperRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 12, marginBottom: 8 },
  addonStepperName: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  addonStepperSub: { fontSize: 12, color: '#64748b' },
  addonSlotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, paddingHorizontal: 2 },
  addonSlotRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 6 },
  addonSlotLabel: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  addonSlotTime: { fontSize: 11, color: '#64748b', marginTop: 1 },
  addonTimeSlotToggle: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 12, paddingVertical: 10, marginBottom: 14 },
  addonTimeSlotLabel: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  addonTimeSlotSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  stepperBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  stepperBtnText: { fontSize: 18, color: '#0f172a', fontWeight: '700', lineHeight: 22 },
  stepperVal: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginHorizontal: 12, minWidth: 20, textAlign: 'center' },
  payOption: {
    flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 10,
    borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8,
  },
  payOptionSel: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  payOptionText: { fontSize: 14, fontWeight: '600', color: '#475569' },
  payOptionSub: { fontSize: 11, color: '#94a3b8', marginTop: 1 },
  enrollTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9', marginTop: 4 },
  enrollTotalLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  enrollTotalValue: { fontSize: 22, fontWeight: '800', color: '#0f172a' },
});
