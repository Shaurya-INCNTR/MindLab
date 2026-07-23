import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  RefreshControl,
  SafeAreaView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

// Roster, enroll, addon, mark-paid flows moved to CampAdminDetailScreen.
// This screen is now a catalog-only view: season CRUD + camp CRUD + card grid.

// CampCatalogScreen â€” Summer Camps, Phase E (admin).
// Entirely new, summer-camp-specific admin screen: CRUD for camp_seasons,
// camps, and camp_addons, plus a read-only roster view. Talks ONLY to the
// new /admin/summer-camps/... routes â€” never touches any group-lesson or
// private-lesson screen, route, or table. It READS (never writes) the
// shared lesson_types / instructors catalogs via their existing admin
// endpoints, the same read-only reuse pattern Group Lessons uses.
//
// Modeled visually on GroupSeasonManagementScreen.js / GroupClassCatalogScreen.js
// as a pattern only â€” this file shares no code with either.

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DEFAULT_CAMP_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const STATUS_OPTIONS = ['draft', 'open', 'full', 'cancelled', 'completed'];
const SEASON_STATUS_OPTIONS = ['draft', 'published', 'archived'];

const STATUS_COLORS = {
  draft: '#94a3b8',
  open: '#4CAF50',
  full: '#FF9800',
  cancelled: '#f44336',
  completed: '#6366f1',
};

const SEASON_STATUS_COLORS = {
  draft: '#94a3b8',
  published: '#4CAF50',
  archived: '#6366f1',
};

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

const HOUR_OPTIONS = Array.from({ length: 14 }, (_, i) => {
  const hour = 7 + i;
  const hhmm = `${String(hour).padStart(2, '0')}:00`;
  return { label: formatTime12(hhmm), value: hhmm };
});

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const addDaysIso = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
};

const blankSeasonForm = { name: '', start_date: '', end_date: '', status: 'draft' };

const blankCampForm = {
  name: '',
  description: '',
  type_id: '',
  instructor_id: '',
  week_start_date: '',
  days_of_week: DEFAULT_CAMP_DAYS,
  daily_start_time: '09:00',
  daily_end_time: '16:00',
  price: '',
  max_students: '12',
  status: 'draft',
};

const blankAddonForm = { name: '', description: '', price_per_unit: '', unit_label: 'drop-in' };

const CampCatalogScreen = ({ navigation }) => {
  const isWeb = Platform.OS === 'web';

  const [isAdmin, setIsAdmin] = useState(false);
  const [roleLoaded, setRoleLoaded] = useState(false);

  const [seasons, setSeasons] = useState([]);
  const [camps, setCamps] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activePicker, setActivePicker] = useState(null);
  const [hoveredCampId, setHoveredCampId] = useState(null);

  // ----- Season form -----
  const [seasonModalVisible, setSeasonModalVisible] = useState(false);
  const [editingSeason, setEditingSeason] = useState(null);
  const [seasonForm, setSeasonForm] = useState(blankSeasonForm);
  const [seasonErrors, setSeasonErrors] = useState({});

  // ----- Camp form -----
  const [campModalVisible, setCampModalVisible] = useState(false);
  const [editingCamp, setEditingCamp] = useState(null);
  const [campForm, setCampForm] = useState(blankCampForm);
  const [campErrors, setCampErrors] = useState({});

  // ----- Addon manager -----
  const [addonModalCamp, setAddonModalCamp] = useState(null); // camp row | null
  const [addons, setAddons] = useState([]);
  const [loadingAddons, setLoadingAddons] = useState(false);
  const [addonForm, setAddonForm] = useState(blankAddonForm);
  const [editingAddon, setEditingAddon] = useState(null);
  const [addonErrors, setAddonErrors] = useState({});

  // ----- Roster -----
  const [rosterModalCamp, setRosterModalCamp] = useState(null); // camp row | null
  const [roster, setRoster] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // ----- Admin enroll flow -----
  const [adminEmail, setAdminEmail] = useState('');
  const [enrollFlowCamp, setEnrollFlowCamp] = useState(null);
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

  // ----- PayPal payment link flow (after enrolling with "PayPal Link") -----
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLink, setPaypalLink] = useState(null);
  const [checkingPaypalPayment, setCheckingPaypalPayment] = useState(false);
  const [paypalLinkCopied, setPaypalLinkCopied] = useState(false);

  // ----- Mark paid flow -----
  const [markPaidRow, setMarkPaidRow] = useState(null);
  const [markPaidMethod, setMarkPaidMethod] = useState('cash');
  const [markPaidSubmitting, setMarkPaidSubmitting] = useState(false);

  useFocusEffect(useCallback(() => {
    loadRole();
    loadAll();
  }, []));

  // Reload camp list when returning from CampAdminDetailScreen (e.g. after edit/delete)
  useFocusEffect(useCallback(() => {
    loadCamps();
  }, []));

  const loadRole = async () => {
    try {
      const userId = await AsyncStorage.getItem('users_id');
      let adminStatus = false;
      if (userId) {
        const response = await authFetch(`/users/${userId}/permissions`);
        if (response.ok) {
          const data = await response.json();
          adminStatus = !!data?.permissions?.is_admin;
        }
      }
      setIsAdmin(adminStatus);
    } catch (error) {
      console.error('Error loading role for camp catalog:', error);
    } finally {
      setRoleLoaded(true);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([loadSeasons(), loadCamps(), loadSubjects(), loadInstructors()]);
    setLoading(false);
  };

  const loadSeasons = async () => {
    try {
      const response = await authFetch('/admin/summer-camps/seasons');
      if (response.ok) {
        const data = await response.json();
        setSeasons(data.seasons || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load seasons');
      }
    } catch (error) {
      console.error('Error loading camp seasons:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const loadCamps = async () => {
    try {
      const response = await authFetch('/admin/summer-camps/camps');
      if (response.ok) {
        const data = await response.json();
        setCamps(data.camps || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load camps');
      }
    } catch (error) {
      console.error('Error loading camps:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  // Read-only reuse of the existing Subject catalog â€” never written to here.
  const loadSubjects = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setSubjects((data.lesson_types || []).filter((t) => t.is_active === 1 || t.is_active === true));
      }
    } catch (error) {
      console.error('Error loading subjects for camp catalog:', error);
    }
  };

  // Read-only reuse of the existing instructor roster â€” never written to here.
  const loadInstructors = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/instructors'));
      if (response.ok) {
        const data = await response.json();
        setInstructors((data.instructors || []).filter((i) => i.is_active === 1 || i.is_active === true));
      }
    } catch (error) {
      console.error('Error loading instructors for camp catalog:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const visibleCamps = useMemo(() => {
    const filtered = !selectedSeasonId ? camps : camps.filter((c) => c.season_id === selectedSeasonId);
    return [...filtered].sort((a, b) => {
      const aDate = a.week_start_date || '';
      const bDate = b.week_start_date || '';
      return aDate < bDate ? -1 : aDate > bDate ? 1 : 0;
    });
  }, [camps, selectedSeasonId]);

  const pickFromList = (title, options, currentValue, onSelect) => {
    setActivePicker({ title, options, selectedValue: currentValue, onSelect });
  };

  // ----- Season CRUD -----
  const openCreateSeasonModal = () => {
    setEditingSeason(null);
    setSeasonForm(blankSeasonForm);
    setSeasonErrors({});
    setSeasonModalVisible(true);
  };

  const openEditSeasonModal = (season) => {
    setEditingSeason(season);
    setSeasonForm({
      name: season.name || '',
      start_date: season.start_date || '',
      end_date: season.end_date || '',
      status: season.status || 'draft',
    });
    setSeasonErrors({});
    setSeasonModalVisible(true);
  };

  const isValidDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '');

  const validateSeasonForm = () => {
    const errors = {};
    if (!seasonForm.name.trim()) errors.name = 'Season name is required';
    if (!isValidDate(seasonForm.start_date)) errors.start_date = 'Start date is required (YYYY-MM-DD)';
    if (!isValidDate(seasonForm.end_date)) errors.end_date = 'End date is required (YYYY-MM-DD)';
    if (isValidDate(seasonForm.start_date) && isValidDate(seasonForm.end_date) && seasonForm.end_date < seasonForm.start_date) {
      errors.end_date = 'End date must be on or after the start date';
    }
    setSeasonErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const saveSeason = async () => {
    if (!validateSeasonForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }
    try {
      const payload = {
        name: seasonForm.name.trim(),
        start_date: seasonForm.start_date,
        end_date: seasonForm.end_date,
        status: seasonForm.status,
      };
      const endpoint = editingSeason
        ? `/admin/summer-camps/seasons/${editingSeason.season_id}`
        : '/admin/summer-camps/seasons';
      const response = await authFetch(endpoint, {
        method: editingSeason ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        WebCompatibleAlert.alert('Success', `Season ${editingSeason ? 'updated' : 'created'} successfully`);
        setSeasonModalVisible(false);
        loadSeasons();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || errorData.message || 'Failed to save season');
      }
    } catch (error) {
      console.error('Error saving camp season:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const seasonStatusLabel = (value) => statusLabel(value);

  // ----- Camp CRUD -----
  const toggleCampDay = (day) => {
    setCampForm((prev) => {
      const has = prev.days_of_week.includes(day);
      const days = has ? prev.days_of_week.filter((d) => d !== day) : [...prev.days_of_week, day];
      return { ...prev, days_of_week: days };
    });
  };

  const openCreateCampModal = () => {
    setEditingCamp(null);
    setCampForm({
      ...blankCampForm,
      week_start_date: '',
    });
    setCampErrors({});
    setCampModalVisible(true);
  };

  const openEditCampModal = (camp) => {
    setEditingCamp(camp);
    setCampForm({
      name: camp.name || '',
      description: camp.description || '',
      type_id: camp.type_id ? String(camp.type_id) : '',
      instructor_id: camp.instructor_id ? String(camp.instructor_id) : '',
      week_start_date: camp.week_start_date || '',
      days_of_week: (camp.days_of_week || '').split(',').map(d => d.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean),
      daily_start_time: camp.daily_start_time || '09:00',
      daily_end_time: camp.daily_end_time || '16:00',
      price: camp.price != null ? String(camp.price) : '',
      max_students: String(camp.max_students ?? 12),
      status: camp.status || 'draft',
    });
    setCampErrors({});
    setCampModalVisible(true);
  };

  const validateCampForm = () => {
    const errors = {};
    if (!editingCamp && !selectedSeasonId) errors.season_id = 'Select a season first';
    if (!campForm.name.trim()) errors.name = 'Camp name is required';
    if (!editingCamp) {
      if (!isValidDate(campForm.week_start_date)) errors.week_start_date = 'Week start date is required';
      if (campForm.days_of_week.length === 0) errors.days_of_week = 'Select at least one day';
    }
    if (campForm.daily_start_time >= campForm.daily_end_time) {
      errors.daily_end_time = 'End time must be after start time';
    }
    const max = parseInt(campForm.max_students, 10);
    if (!max || max < 1) errors.max_students = 'Max students must be at least 1';
    if (campForm.price === '' || isNaN(campForm.price) || parseFloat(campForm.price) < 0) {
      errors.price = 'Price must be a valid positive number';
    }
    setCampErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const saveCamp = async () => {
    if (!validateCampForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }
    try {
      let response;
      if (editingCamp) {
        const payload = {
          name: campForm.name.trim(),
          description: campForm.description.trim(),
          type_id: campForm.type_id ? parseInt(campForm.type_id, 10) : null,
          instructor_id: campForm.instructor_id ? parseInt(campForm.instructor_id, 10) : null,
          price: parseFloat(campForm.price),
          max_students: parseInt(campForm.max_students, 10),
          status: campForm.status,
        };
        response = await authFetch(`/admin/summer-camps/camps/${editingCamp.camp_id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        const payload = {
          season_id: selectedSeasonId,
          name: campForm.name.trim(),
          description: campForm.description.trim(),
          type_id: campForm.type_id ? parseInt(campForm.type_id, 10) : null,
          instructor_id: campForm.instructor_id ? parseInt(campForm.instructor_id, 10) : null,
          week_start_date: campForm.week_start_date,
          days_of_week: campForm.days_of_week,
          daily_start_time: campForm.daily_start_time,
          daily_end_time: campForm.daily_end_time,
          price: parseFloat(campForm.price),
          max_students: parseInt(campForm.max_students, 10),
          status: campForm.status,
        };
        response = await authFetch('/admin/summer-camps/camps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (response.ok) {
        const data = await response.json();
        WebCompatibleAlert.alert(
          'Success',
          editingCamp
            ? 'Camp updated successfully'
            : `Camp created â€” ${data.sessions_generated ?? 0} session(s) generated`
        );
        setCampModalVisible(false);
        loadCamps();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to save camp');
      }
    } catch (error) {
      console.error('Error saving camp:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDeleteCamp = (camp) => {
    WebCompatibleAlert.alert(
      'Delete Camp',
      `Are you sure you want to delete "${camp.name}"? Camps with active enrollments cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteCamp(camp) },
      ]
    );
  };

  const deleteCamp = async (camp) => {
    try {
      const response = await authFetch(`/admin/summer-camps/camps/${camp.camp_id}`, { method: 'DELETE' });
      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Camp deleted successfully');
        loadCamps();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to delete camp');
      }
    } catch (error) {
      console.error('Error deleting camp:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const navigateToCampDetail = (camp) => {
    navigation.navigate('CampAdminDetail', {
      camp,
      subjects,
      instructors,
      seasonName: seasonLabel(camp.season_id),
    });
  };

  // ----- Admin enroll flow -----
  // ----- Labels -----
  const subjectLabel = (typeId) => subjects.find((s) => String(s.type_id) === String(typeId))?.name || 'No subject';
  const instructorLabel = (instructorId) => {
    const inst = instructors.find((i) => String(i.instructor_id) === String(instructorId));
    return inst ? `${inst.first_name} ${inst.last_name}` : 'Unassigned';
  };
  const seasonLabel = (seasonId) => seasons.find((s) => String(s.season_id) === String(seasonId))?.name || 'Unknown Season';

  const renderDateInput = (value, onChange, hasError) => (
    isWeb ? (
      React.createElement('input', {
        type: 'date',
        value: value || '',
        onChange: (e) => onChange(e.target.value),
        style: {
          width: '100%',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          border: `1px solid ${hasError ? '#f44336' : '#cbd5e1'}`,
          borderRadius: 12,
          padding: '12px 15px',
          color: '#0f172a',
          fontSize: 15,
          fontFamily: 'inherit',
          outline: 'none',
        },
      })
    ) : (
      <TextInput
        style={[styles.input, hasError && styles.inputError]}
        value={value}
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
      />
    )
  );

  if (roleLoaded && !isAdmin) {
    return (
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.emptyContainer}>
            <View style={styles.emptyCard}>
              <Ionicons name="lock-closed-outline" size={48} color="#94a3b8" />
              <Text style={styles.emptyText}>Admins Only</Text>
              <Text style={styles.emptySubtext}>You don't have permission to manage summer camps.</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const renderSeasonChip = (season) => {
    const selected = selectedSeasonId === season.season_id;
    const color = SEASON_STATUS_COLORS[season.status] || '#94a3b8';
    return (
      <TouchableOpacity
        key={season.season_id}
        style={[styles.seasonChip, selected && { backgroundColor: color, borderColor: color }]}
        onPress={() => setSelectedSeasonId(selected ? null : season.season_id)}
        onLongPress={() => openEditSeasonModal(season)}
        activeOpacity={0.8}
      >
        {selected
          ? <Ionicons name="checkmark" size={13} color="#fff" />
          : <View style={[styles.seasonChipDot, { backgroundColor: color }]} />}
        <Text style={[styles.seasonChipText, selected && styles.seasonChipTextSelected]} numberOfLines={1}>
          {season.name}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderCampCard = (camp) => {
    const statusColor = STATUS_COLORS[camp.status] || '#94a3b8';
    const enrolledPct = camp.max_students > 0 ? Math.min(100, Math.round((camp.enrolled_count / camp.max_students) * 100)) : 0;
    const instructorName = camp.instructor_first_name ? `${camp.instructor_first_name} ${camp.instructor_last_name}` : null;
    const raw = String(camp.days_of_week || '').replace(/^\{|\}$/g, '').trim();
    const days = raw
      .split(',')
      .map(d => d.trim().replace(/^['”]|['”]$/g, '').trim())
      .filter(d => d.length > 0 && /^[A-Za-z]/.test(d));
    const dayStr = days.length === 5 && DAYS_OF_WEEK.slice(0, 5).every((d) => days.includes(d))
      ? 'Mon – Fri'
      : [...days].sort((a, b) => DAYS_OF_WEEK.indexOf(a) - DAYS_OF_WEEK.indexOf(b)).map(d => d.slice(0, 3)).join(' · ');
    const subject = subjectLabel(camp.type_id);
    const hovered = isWeb && hoveredCampId === camp.camp_id;
    const isPast = camp.week_end_date && new Date(String(camp.week_end_date).slice(0, 10) + 'T23:59:59') < new Date();

    return (
      <TouchableOpacity
        key={camp.camp_id}
        activeOpacity={0.9}
        onPress={() => navigateToCampDetail(camp)}
        style={[
          styles.campCard,
          isWeb && styles.campCardWeb,
          isPast && styles.campCardPast,
          isWeb && {
            backgroundColor: isPast ? '#f8fafc' : (hovered ? '#ffffff' : '#ffffff'),
            boxShadow: hovered && !isPast
              ? `0 20px 50px rgba(0,0,0,0.18), 0 6px 20px rgba(0,0,0,0.1), 0 0 0 1px ${statusColor}30, 4px 4px 0 ${statusColor}25`
              : `0 4px 16px rgba(0,0,0,0.08), 0 1px 4px rgba(0,0,0,0.04), 2px 4px 0 rgba(0,0,0,0.06)`,
            transform: [{ translateY: hovered && !isPast ? -10 : 0 }, { scale: hovered && !isPast ? 1.01 : 1 }],
            transition: 'transform 0.2s ease, box-shadow 0.2s ease',
            cursor: 'pointer',
          },
        ]}
        onMouseEnter={isWeb ? () => setHoveredCampId(camp.camp_id) : undefined}
        onMouseLeave={isWeb ? () => setHoveredCampId(null) : undefined}
      >
        {/* Gradient left stripe for 3D depth accent */}
        <View style={[styles.campCard3DStripe, { backgroundColor: isPast ? '#cbd5e1' : statusColor }]} />

        <View style={styles.campCardBody}>
          {/* Name row + corner actions */}
          <View style={styles.campNameRow}>
            <Text style={styles.campName} numberOfLines={2}>{camp.name}</Text>
            <View style={styles.cardCornerActions}>
              <TouchableOpacity style={styles.cornerIconBtn} onPress={(e) => { e.stopPropagation?.(); openEditCampModal(camp); }}>
                <Ionicons name="create-outline" size={15} color="#6b7280" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.cornerIconBtnDelete} onPress={(e) => { e.stopPropagation?.(); handleDeleteCamp(camp); }}>
                <Ionicons name="trash-outline" size={15} color="#ef4444" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Status + subject badges */}
          <View style={styles.campTagRow}>
            <View style={[styles.statusTag, { backgroundColor: statusColor + '18', borderColor: statusColor + '50' }]}>
              <View style={[styles.statusTagDot, { backgroundColor: statusColor }]} />
              <Text style={[styles.statusTagText, { color: statusColor }]}>{statusLabel(camp.status)}</Text>
            </View>
            {subject !== 'No subject' && (
              <View style={styles.subjectTag}>
                <Text style={styles.subjectTagText}>{subject}</Text>
              </View>
            )}
            {!selectedSeasonId && (
              <Text style={styles.seasonSmallText} numberOfLines={1}>{seasonLabel(camp.season_id)}</Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Date + Schedule */}
          <View style={styles.dateSection}>
            <View style={styles.dateRow}>
              <Ionicons name="calendar-outline" size={15} color="#374151" />
              <Text style={styles.dateText}>
                {formatShortDate(camp.week_start_date)} {'–'} {formatShortDate(camp.week_end_date)}
              </Text>
            </View>
            <View style={styles.scheduleRow}>
              <Ionicons name="time-outline" size={13} color="#9ca3af" />
              <Text style={styles.scheduleText}>
                {dayStr} · {formatTime12((camp.daily_start_time || '').slice(0, 5))} – {formatTime12((camp.daily_end_time || '').slice(0, 5))}
              </Text>
            </View>
          </View>

          {/* Instructor */}
          <View style={styles.infoRow}>
            <View style={[styles.instructorAvatar, !instructorName && styles.instructorAvatarPlaceholder]}>
              <Text style={styles.instructorAvatarText}>{instructorName ? getInitials(instructorName) : '?'}</Text>
            </View>
            <Text style={styles.infoText}>{instructorName || 'Any Instructor'}</Text>
          </View>

          {/* Enrollment */}
          <View style={styles.enrollmentRow}>
            <Text style={styles.enrollmentLabel}>{camp.enrolled_count} / {camp.max_students} enrolled</Text>
            <Text style={[styles.enrollmentPct, { color: enrolledPct >= 100 ? '#f59e0b' : statusColor }]}>{enrolledPct}%</Text>
          </View>
          <View style={styles.enrollmentBarTrack}>
            <View style={[styles.enrollmentBarFill, { width: `${enrolledPct}%`, backgroundColor: enrolledPct >= 100 ? '#f59e0b' : statusColor }]} />
          </View>

          {/* Footer */}
          <View style={styles.cardFooter}>
            <Text style={styles.campPrice}>
              ${Number(camp.price || 0).toFixed(2)}<Text style={styles.campPriceUnit}> / wk</Text>
            </Text>
            <View style={styles.cardTapHint}>
              <Text style={styles.cardTapHintText}>Tap to manage</Text>
              <Ionicons name="chevron-forward" size={12} color="#94a3b8" />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSeasonModal = () => (
    <Modal visible={seasonModalVisible} animationType="slide" transparent onRequestClose={() => setSeasonModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingSeason ? 'Edit Season' : 'Create New Season'}</Text>
            <TouchableOpacity onPress={() => setSeasonModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Season Name <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={[styles.input, seasonErrors.name && styles.inputError]}
                value={seasonForm.name}
                onChangeText={(text) => setSeasonForm({ ...seasonForm, name: text })}
                placeholder="e.g. Summer Camp 2026"
              />
              {seasonErrors.name && <Text style={styles.errorText}>{seasonErrors.name}</Text>}
            </View>

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Start Date <Text style={styles.required}>*</Text></Text>
                {renderDateInput(seasonForm.start_date, (v) => setSeasonForm({ ...seasonForm, start_date: v }), !!seasonErrors.start_date)}
                {seasonErrors.start_date && <Text style={styles.errorText}>{seasonErrors.start_date}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>End Date <Text style={styles.required}>*</Text></Text>
                {renderDateInput(seasonForm.end_date, (v) => setSeasonForm({ ...seasonForm, end_date: v }), !!seasonErrors.end_date)}
                {seasonErrors.end_date && <Text style={styles.errorText}>{seasonErrors.end_date}</Text>}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Status</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Status',
                  SEASON_STATUS_OPTIONS.map((s) => ({ label: seasonStatusLabel(s), value: s })),
                  seasonForm.status,
                  (value) => setSeasonForm({ ...seasonForm, status: value })
                )}
              >
                <Text style={styles.pickerButtonText}>{seasonStatusLabel(seasonForm.status)}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
              <Text style={styles.helpText}>Only "Published" seasons are visible to parents in the camp browse screen.</Text>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setSeasonModalVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={saveSeason}>
              <Text style={styles.saveButtonText}>{editingSeason ? 'Update' : 'Create'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCampModal = () => (
    <Modal visible={campModalVisible} animationType="slide" transparent onRequestClose={() => setCampModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxHeight: '90%' }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingCamp ? 'Edit Camp Week' : 'Create New Camp Week'}</Text>
            <TouchableOpacity onPress={() => setCampModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {!editingCamp && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Season</Text>
                <View style={[styles.pickerButton, styles.pickerDisabled]}>
                  <Text style={styles.pickerButtonText}>{selectedSeasonId ? seasonLabel(selectedSeasonId) : 'Select a season chip above first'}</Text>
                </View>
                {campErrors.season_id && <Text style={styles.errorText}>{campErrors.season_id}</Text>}
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Camp Name <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={[styles.input, campErrors.name && styles.inputError]}
                value={campForm.name}
                onChangeText={(text) => setCampForm({ ...campForm, name: text })}
                placeholder="e.g. Chess & Games of Strategy"
              />
              {campErrors.name && <Text style={styles.errorText}>{campErrors.name}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={campForm.description}
                onChangeText={(text) => setCampForm({ ...campForm, description: text })}
                placeholder="What campers will do this week"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Subject</Text>
                <TouchableOpacity
                  style={styles.pickerButton}
                  onPress={() => pickFromList(
                    'Select Subject',
                    [{ label: 'No subject', value: '' }].concat(subjects.map((s) => ({ label: s.name, value: String(s.type_id) }))),
                    campForm.type_id,
                    (value) => setCampForm({ ...campForm, type_id: value })
                  )}
                >
                  <Text style={styles.pickerButtonText}>{campForm.type_id ? subjectLabel(campForm.type_id) : 'No subject'}</Text>
                  <Ionicons name="chevron-down" size={16} color="#666" />
                </TouchableOpacity>
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Instructor</Text>
                <TouchableOpacity
                  style={styles.pickerButton}
                  onPress={() => pickFromList(
                    'Select Instructor',
                    [{ label: 'Unassigned', value: '' }].concat(instructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) }))),
                    campForm.instructor_id,
                    (value) => setCampForm({ ...campForm, instructor_id: value })
                  )}
                >
                  <Text style={styles.pickerButtonText}>{campForm.instructor_id ? instructorLabel(campForm.instructor_id) : 'Unassigned'}</Text>
                  <Ionicons name="chevron-down" size={16} color="#666" />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.sectionLabel}>Schedule {!!editingCamp && '(locked after creation)'}</Text>

            {!editingCamp && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Week Start Date <Text style={styles.required}>*</Text></Text>
                {renderDateInput(campForm.week_start_date, (v) => setCampForm({ ...campForm, week_start_date: v }), !!campErrors.week_start_date)}
                {campErrors.week_start_date && <Text style={styles.errorText}>{campErrors.week_start_date}</Text>}
                {!!campForm.week_start_date && isValidDate(campForm.week_start_date) && (
                  <Text style={styles.helpText}>Week ends {formatShortDate(addDaysIso(campForm.week_start_date, 6))}</Text>
                )}
              </View>
            )}

            {!editingCamp && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Days of Week <Text style={styles.required}>*</Text></Text>
                <View style={styles.dayChipRow}>
                  {DAYS_OF_WEEK.map((day) => {
                    const selected = campForm.days_of_week.includes(day);
                    return (
                      <TouchableOpacity
                        key={day}
                        style={[styles.dayChip, selected && styles.dayChipSelected]}
                        onPress={() => toggleCampDay(day)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>{day.slice(0, 3)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {campErrors.days_of_week && <Text style={styles.errorText}>{campErrors.days_of_week}</Text>}
              </View>
            )}

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Daily Start Time</Text>
                <TouchableOpacity
                  style={[styles.pickerButton, !!editingCamp && styles.pickerDisabled]}
                  disabled={!!editingCamp}
                  onPress={() => pickFromList('Select Start Time', HOUR_OPTIONS, campForm.daily_start_time, (v) => setCampForm({ ...campForm, daily_start_time: v }))}
                >
                  <Text style={styles.pickerButtonText}>{formatTime12(campForm.daily_start_time)}</Text>
                  {!editingCamp && <Ionicons name="chevron-down" size={16} color="#666" />}
                </TouchableOpacity>
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Daily End Time</Text>
                <TouchableOpacity
                  style={[styles.pickerButton, campErrors.daily_end_time && styles.inputError, !!editingCamp && styles.pickerDisabled]}
                  disabled={!!editingCamp}
                  onPress={() => pickFromList('Select End Time', HOUR_OPTIONS, campForm.daily_end_time, (v) => setCampForm({ ...campForm, daily_end_time: v }))}
                >
                  <Text style={styles.pickerButtonText}>{formatTime12(campForm.daily_end_time)}</Text>
                  {!editingCamp && <Ionicons name="chevron-down" size={16} color="#666" />}
                </TouchableOpacity>
                {campErrors.daily_end_time && <Text style={styles.errorText}>{campErrors.daily_end_time}</Text>}
              </View>
            </View>
            {!editingCamp && (
              <Text style={styles.helpText}>
                The session calendar (one occurrence per selected day, skipping closure days) is generated automatically when the camp is created.
              </Text>
            )}

            <Text style={styles.sectionLabel}>Capacity & Pricing</Text>
            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Max Students <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, campErrors.max_students && styles.inputError]}
                  value={campForm.max_students}
                  onChangeText={(text) => setCampForm({ ...campForm, max_students: text })}
                  keyboardType="numeric"
                />
                {campErrors.max_students && <Text style={styles.errorText}>{campErrors.max_students}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Price ($ / week) <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, campErrors.price && styles.inputError]}
                  value={campForm.price}
                  onChangeText={(text) => setCampForm({ ...campForm, price: text })}
                  placeholder="450.00"
                  keyboardType="decimal-pad"
                />
                {campErrors.price && <Text style={styles.errorText}>{campErrors.price}</Text>}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Status</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Status',
                  STATUS_OPTIONS.map((s) => ({ label: statusLabel(s), value: s })),
                  campForm.status,
                  (value) => setCampForm({ ...campForm, status: value })
                )}
              >
                <Text style={styles.pickerButtonText}>{statusLabel(campForm.status)}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setCampModalVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={saveCamp}>
              <Text style={styles.saveButtonText}>{editingCamp ? 'Update' : 'Create & Generate Calendar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Dark header banner */}
        <LinearGradient colors={['#1e293b', '#0f172a']} style={styles.headerBanner}>
          <View style={styles.headerBannerRow}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color="#ffffff" />
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
          </View>
          <View style={styles.headerBannerBody}>
            <View style={styles.headerIconWrap}>
              <Ionicons name="sunny" size={26} color="#f59e0b" />
            </View>
            <View>
              <Text style={styles.headerTitle}>Summer Camps</Text>
              <Text style={styles.headerSubtitle}>
                {camps.length} camp week{camps.length !== 1 ? 's' : ''} Â· {seasons.length} season{seasons.length !== 1 ? 's' : ''}
              </Text>
            </View>
          </View>
        </LinearGradient>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7AC143" />}
        >
          {/* Seasons section */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Seasons</Text>
            <TouchableOpacity style={styles.addButton} onPress={openCreateSeasonModal}>
              <Ionicons name="add" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          {loading ? (
            <Text style={styles.helpText}>Loading...</Text>
          ) : seasons.length === 0 ? (
            <Text style={styles.helpText}>No seasons yet. Tap + to create "Summer Camp 2026".</Text>
          ) : (
            <View style={styles.seasonChipRow}>
              {seasons.map(renderSeasonChip)}
            </View>
          )}
          {seasons.length > 0 && (
            <Text style={styles.helpText}>Tap to filter Â· Long-press a chip to edit</Text>
          )}

          {/* Camp weeks section */}
          <View style={[styles.sectionHeaderRow, { marginTop: 28 }]}>
            <View>
              <Text style={styles.sectionTitle}>Camp Weeks</Text>
              {selectedSeasonId && (
                <Text style={styles.sectionSubtitle}>{seasonLabel(selectedSeasonId)}</Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.addButton, !selectedSeasonId && styles.addButtonDisabled]}
              onPress={selectedSeasonId ? openCreateCampModal : () => WebCompatibleAlert.alert('Select a Season', 'Tap a season chip above before creating a camp week.')}
            >
              <Ionicons name="add" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          {loading ? (
            <Text style={styles.helpText}>Loading...</Text>
          ) : visibleCamps.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="sunny-outline" size={44} color="#d1d5db" />
              <Text style={styles.emptyText}>No camp weeks yet</Text>
              <Text style={styles.emptySubtext}>
                {selectedSeasonId ? 'Create the first camp week for this season.' : 'Select or create a season, then add camp weeks to it.'}
              </Text>
            </View>
          ) : (
            <View style={isWeb ? styles.campGrid : {}}>
              {visibleCamps.map(renderCampCard)}
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>

        {renderSeasonModal()}
        {renderCampModal()}

        <ListPickerModal
          visible={!!activePicker}
          title={activePicker?.title || ''}
          options={activePicker?.options || []}
          selectedValue={activePicker?.selectedValue}
          onSelect={(value) => activePicker?.onSelect?.(value)}
          onClose={() => setActivePicker(null)}
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  safeArea: { flex: 1 },

  // Header banner
  headerBanner: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20 },
  headerBannerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  backButton: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  headerBannerBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerIconWrap: {
    width: 50, height: 50, borderRadius: 14,
    backgroundColor: 'rgba(245,158,11,0.15)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.25)',
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#ffffff', letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 3, fontWeight: '500' },

  // Content
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', letterSpacing: -0.2 },
  sectionSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  addButton: {
    backgroundColor: '#7AC143',
    borderRadius: 10,
    padding: 7,
  },
  addButtonDisabled: { backgroundColor: '#cbd5e1' },

  // Season chips
  seasonChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seasonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  seasonChipDot: { width: 7, height: 7, borderRadius: 4 },
  seasonChipText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  seasonChipTextSelected: { color: '#ffffff' },
  helpText: { fontSize: 12, color: '#94a3b8', marginTop: 6, marginBottom: 4, lineHeight: 17 },

  // Empty state
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  emptyText: { fontSize: 16, color: '#0f172a', fontWeight: '700', marginTop: 14, textAlign: 'center' },
  emptySubtext: { color: '#94a3b8', fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },

  // Camp cards — 3D design, whole card is tappable
  campGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  campCardPast: { opacity: 0.55 },
  campCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    marginBottom: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#1e293b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
    flexDirection: 'row',
  },
  campCardWeb: { width: 'calc(33.333% - 14px)', minWidth: 280, maxWidth: 440, marginBottom: 0 },
  campCard3DStripe: { width: 5, borderRadius: 0 },
  campCardBody: { flex: 1, padding: 16 },
  campNameRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  campName: { flex: 1, fontSize: 15, fontWeight: '800', color: '#0f172a', lineHeight: 22, marginRight: 8 },
  campTagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 14 },
  statusTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1,
  },
  statusTagDot: { width: 5, height: 5, borderRadius: 3 },
  statusTagText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
  subjectTag: {
    backgroundColor: '#f8fafc', borderRadius: 999,
    paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  subjectTagText: { fontSize: 11, fontWeight: '600', color: '#475569' },
  seasonSmallText: { fontSize: 11, color: '#94a3b8', fontWeight: '500' },
  cardCornerActions: { flexDirection: 'row', gap: 5 },
  cornerIconBtn: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
    alignItems: 'center', justifyContent: 'center',
  },
  cornerIconBtnDelete: {
    width: 28, height: 28, borderRadius: 8,
    backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca',
    alignItems: 'center', justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginBottom: 14 },

  // Date + Schedule
  dateSection: { marginBottom: 14 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 },
  dateText: { fontSize: 14, fontWeight: '700', color: '#0f172a', letterSpacing: -0.2 },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  scheduleText: { fontSize: 12, fontWeight: '500', color: '#64748b' },

  // Instructor
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  infoText: { fontSize: 12, color: '#64748b' },
  instructorAvatar: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center',
  },
  instructorAvatarPlaceholder: { backgroundColor: '#94a3b8' },
  instructorAvatarText: { fontSize: 9, fontWeight: '800', color: '#ffffff' },

  // Enrollment
  enrollmentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  enrollmentLabel: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  enrollmentPct: { fontSize: 11, fontWeight: '700' },
  enrollmentBarTrack: { height: 4, backgroundColor: '#f1f5f9', borderRadius: 2, marginBottom: 14, overflow: 'hidden' },
  enrollmentBarFill: { height: 4 },

  // Footer
  cardFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 12,
  },
  campPrice: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  campPriceUnit: { fontSize: 12, fontWeight: '400', color: '#94a3b8' },
  cardTapHint: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cardTapHintText: { fontSize: 11, color: '#94a3b8', fontWeight: '500' },

  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    width: '90%',
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.18,
    shadowRadius: 30,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a', flex: 1, marginRight: 12 },
  modalBody: { padding: 20 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 12, marginBottom: 12 },
  inputGroup: { marginBottom: 18 },
  formRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 0 },
  inputHalf: { flex: 0.48, marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginBottom: 8 },
  required: { color: '#f44336' },
  input: {
    borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, backgroundColor: '#fff', color: '#0f172a',
  },
  inputError: { borderColor: '#f87171' },
  textArea: { height: 70, textAlignVertical: 'top' },
  errorText: { color: '#ef4444', fontSize: 12, marginTop: 5 },
  pickerButton: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    backgroundColor: '#fff',
  },
  pickerDisabled: { backgroundColor: '#f8fafc' },
  pickerButtonText: { fontSize: 15, color: '#0f172a' },
  dayChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#fff',
  },
  dayChipSelected: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  dayChipText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  dayChipTextSelected: { color: '#ffffff' },
  modalFooter: {
    flexDirection: 'row', justifyContent: 'space-between',
    padding: 20, borderTopWidth: 1, borderTopColor: '#f1f5f9',
  },
  cancelButton: {
    backgroundColor: '#f8fafc', paddingHorizontal: 24, paddingVertical: 12,
    borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0',
  },
  cancelButtonText: { fontSize: 15, color: '#64748b', fontWeight: '600' },
  saveButton: {
    backgroundColor: '#7AC143', paddingHorizontal: 24, paddingVertical: 12,
    borderRadius: 12,
  },
  saveButtonText: { fontSize: 15, color: '#fff', fontWeight: '700' },

  // Addons
  addonRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, marginBottom: 10,
    borderWidth: 1, borderColor: '#f1f5f9',
  },
  addonName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  addonDetail: { fontSize: 12, color: '#64748b', marginTop: 2 },
  addonIconBtn: { padding: 4 },

  // Roster
  rosterCountsRow: { flexDirection: 'row', gap: 16, paddingHorizontal: 20, paddingBottom: 12 },
  rosterCountText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  rosterRow: {
    backgroundColor: '#f8fafc', borderRadius: 12,
    padding: 12, marginBottom: 10,
    borderWidth: 1, borderColor: '#f1f5f9',
  },
  rosterRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  rosterName: { fontSize: 14, fontWeight: '700', color: '#0f172a', flex: 1, marginRight: 8 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  rosterActions: { flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' },
  rosterActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 6, borderWidth: 1,
  },
  rosterActionPay: { borderColor: '#059669', backgroundColor: '#f0fdf4' },
  rosterActionPromote: { borderColor: '#0284c7', backgroundColor: '#eff6ff' },
  rosterActionDrop: { borderColor: '#ef4444', backgroundColor: '#fef2f2' },
  rosterActionText: { fontSize: 12, fontWeight: '600' },
  rosterEnrollBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#7AC143', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  rosterEnrollBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  // Enroll flow
  enrollCampSummary: {
    backgroundColor: '#f0fdf4', borderRadius: 10, padding: 12, marginBottom: 18,
    borderWidth: 1, borderColor: '#bbf7d0',
  },
  enrollCampName: { fontSize: 14, fontWeight: '700', color: '#065f46' },
  enrollCampSub: { fontSize: 12, color: '#059669', marginTop: 2 },
  enrollSectionLabel: { fontSize: 12, fontWeight: '700', color: '#475569', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 8 },
  enrollSearchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  enrollResultsList: {
    borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0',
    overflow: 'hidden', marginBottom: 4,
  },
  enrollResultRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 12, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  enrollResultAvatar: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center',
  },
  enrollResultAvatarText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  enrollResultName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  enrollResultEmail: { fontSize: 11, color: '#64748b', marginTop: 1 },
  enrollSelectedUser: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f0fdf4', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#bbf7d0', marginBottom: 4,
  },
  enrollSelectedUserName: { fontSize: 14, fontWeight: '700', color: '#065f46' },
  enrollSelectedUserEmail: { fontSize: 12, color: '#059669', marginTop: 1 },
  enrollDepRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8,
  },
  enrollDepRowSelected: { borderColor: '#7AC143', backgroundColor: '#f0fdf4' },
  enrollDepName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  enrollDepSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  enrollAddonRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#f8fafc', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8,
  },
  stepperBtn: {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: '#e0f2fe', alignItems: 'center', justifyContent: 'center',
  },
  stepperBtnText: { fontSize: 18, fontWeight: '700', color: '#0284c7', lineHeight: 22 },
  stepperVal: { fontSize: 14, fontWeight: '700', color: '#0f172a', width: 28, textAlign: 'center' },
  enrollPayOption: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f8fafc', borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 8,
  },
  enrollPayOptionSelected: { borderColor: '#7AC143', backgroundColor: '#f0fdf4' },
  enrollPayOptionText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  enrollPayOptionSub: { fontSize: 11, color: '#94a3b8', marginTop: 1 },
  enrollTotalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0',
  },
  enrollTotalLabel: { fontSize: 13, fontWeight: '600', color: '#475569' },
  enrollTotalValue: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  ecToggleRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f8fafc', borderRadius: 12,
    padding: 12, marginBottom: 14,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  ecToggleLabel: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  ecToggleSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  ecRosterDivider: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 18, marginBottom: 10,
    paddingTop: 14, borderTopWidth: 1, borderTopColor: '#e2e8f0',
  },
  ecRosterDividerText: { fontSize: 12, fontWeight: '700', color: '#0284c7', textTransform: 'uppercase', letterSpacing: 0.6 },
});

export default CampCatalogScreen;

