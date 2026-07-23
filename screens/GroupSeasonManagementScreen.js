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
  Switch,
  SafeAreaView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

let DateTimePicker = null;
if (Platform.OS !== 'web') {
  try { DateTimePicker = require('@react-native-community/datetimepicker').default; } catch (e) { DateTimePicker = null; }
}

const formatPrettyDate = (yyyyMmDd) => {
  if (!yyyyMmDd) return '';
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  if (isNaN(d)) return yyyyMmDd;
  return d.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
};

// GroupSeasonManagementScreen — Phase 1, Stage 5 (GL-04).
// Entirely new, group-lesson-specific admin screen: CRUD for `group_seasons`
// (the Level-1 time container — "Fall 2026", "Summer Camp Week 3", ...).
// Talks ONLY to the new /admin/group-lessons/seasons routes; never touches
// any private-lesson screen, route, or table.

const SEASON_TYPES = [
  { value: 'school', label: 'School Season' },
  { value: 'summer_camp', label: 'Summer Camp' },
];

// Visual theme per season type — drives the card's accent strip, icon, and badge colors.
const SEASON_TYPE_THEME = {
  school: { colors: ['#0ea5e9', '#6366f1'], icon: 'school', badgeBg: '#eef2ff', badgeText: '#4338ca' },
  summer_camp: { colors: ['#f59e0b', '#fb923c'], icon: 'sunny', badgeBg: '#fff7ed', badgeText: '#c2410c' },
};

const formatDateRangeShort = (startIso, endIso) => {
  if (!startIso || !endIso) return '';
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (isNaN(start) || isNaN(end)) return `${startIso} — ${endIso}`;
  const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return start.getFullYear() === end.getFullYear() ? `${startStr} – ${endStr}` : `${startStr}, ${start.getFullYear()} – ${endStr}`;
};

const formatDateShort = (iso) => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const GroupSeasonManagementScreen = ({ navigation }) => {
  const [seasons, setSeasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSeason, setEditingSeason] = useState(null);
  const [errors, setErrors] = useState({});
  const [seasonTypePickerVisible, setSeasonTypePickerVisible] = useState(false);
  const [openDateField, setOpenDateField] = useState(null); // which date field's native picker is showing

  const [formData, setFormData] = useState({
    name: '',
    season_type: 'school',
    start_date: '',
    end_date: '',
    registration_opens_at: '',
    registration_closes_at: '',
    notes: '',
    is_active: true,
  });

  // ----- Role gating -----
  // Admins manage every season/class. Non-admin "staff" (instructors) get a
  // read-only view scoped to seasons where they have at least one class.
  const [isAdmin, setIsAdmin] = useState(false);
  const [myInstructorId, setMyInstructorId] = useState(null);
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [mySeasonIds, setMySeasonIds] = useState(null); // Set of season_ids staff has a class in
  const canManageSeasons = isAdmin;

  useFocusEffect(useCallback(() => {
    loadSeasons();
    loadRole();
  }, []));

  const loadRole = async () => {
    try {
      const userId = await AsyncStorage.getItem('users_id');
      let adminStatus = false;
      let instructorId = null;
      if (userId) {
        const permissionsResponse = await authFetch(`/users/${userId}/permissions`);
        if (permissionsResponse.ok) {
          const permissionsData = await permissionsResponse.json();
          adminStatus = !!permissionsData?.permissions?.is_admin;
        }
      }
      setIsAdmin(adminStatus);
      if (!adminStatus && userId) {
        const response = await authFetch(`/admin/check-instructor-status/${userId}`);
        if (response.ok) {
          const data = await response.json();
          if (data.is_instructor && data.instructor_id != null) {
            instructorId = data.instructor_id;
            setMyInstructorId(instructorId);
          }
        }
      }
      if (!adminStatus && instructorId != null) {
        // ?instructor_id= matches classes where this instructor is the lead
        // OR has been assigned (substitute/makeup) to at least one session —
        // so a substitute sees the season their makeup session belongs to.
        const classesResponse = await authFetch(`/admin/group-lessons/classes?instructor_id=${instructorId}`);
        if (classesResponse.ok) {
          const classesData = await classesResponse.json();
          const seasonIds = new Set((classesData.classes || []).map((c) => c.season_id));
          setMySeasonIds(seasonIds);
        } else {
          setMySeasonIds(new Set());
        }
      } else if (!adminStatus) {
        setMySeasonIds(new Set());
      }
    } catch (error) {
      console.error('Error loading role for season management:', error);
      setMySeasonIds(new Set());
    } finally {
      setRoleLoaded(true);
    }
  };

  const loadSeasons = async () => {
    try {
      setLoading(true);
      const response = await authFetch('/admin/group-lessons/seasons');
      if (response.ok) {
        const data = await response.json();
        setSeasons(data.seasons || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load seasons');
      }
    } catch (error) {
      console.error('Error loading group seasons:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSeasons();
    setRefreshing(false);
  };

  const visibleSeasons = useMemo(() => {
    if (isAdmin) return seasons;
    if (!mySeasonIds) return [];
    return seasons.filter((s) => mySeasonIds.has(s.season_id));
  }, [seasons, isAdmin, mySeasonIds]);

  const resetForm = () => ({
    name: '',
    season_type: 'school',
    start_date: '',
    end_date: '',
    registration_opens_at: '',
    registration_closes_at: '',
    notes: '',
    is_active: true,
  });

  const openCreateModal = () => {
    setEditingSeason(null);
    setFormData(resetForm());
    setErrors({});
    setModalVisible(true);
  };

  const openEditModal = (season) => {
    setEditingSeason(season);
    setFormData({
      name: season.name || '',
      season_type: season.season_type || 'school',
      start_date: season.start_date || '',
      end_date: season.end_date || '',
      registration_opens_at: season.registration_opens_at || '',
      registration_closes_at: season.registration_closes_at || '',
      notes: season.notes || '',
      is_active: season.is_active === 1,
    });
    setErrors({});
    setModalVisible(true);
  };

  const isValidDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '');

  // Calendar-picker date field — native <input type="date"> on web (full
  // browser date-picker UI), RN community DateTimePicker on mobile. Stores
  // plain 'YYYY-MM-DD' strings in formData, same as the rest of this form.
  const renderDateField = (key, { placeholder } = {}) => (
    Platform.OS === 'web' ? (
      React.createElement('input', {
        type: 'date',
        value: formData[key] || '',
        onChange: (e) => setFormData({ ...formData, [key]: e.target.value }),
        style: {
          width: '100%',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          border: `1px solid ${errors[key] ? '#f44336' : '#cbd5e1'}`,
          borderRadius: 12,
          padding: '12px 15px',
          color: '#0f172a',
          fontSize: 15,
          fontFamily: 'inherit',
          outline: 'none',
        },
      })
    ) : (
      <>
        <TouchableOpacity
          style={[styles.input, styles.pickerButton, errors[key] && styles.inputError]}
          onPress={() => setOpenDateField(key)}
          activeOpacity={0.7}
        >
          <Text style={[styles.pickerButtonText, !formData[key] && { color: '#94a3b8' }]}>
            {formData[key] ? formatPrettyDate(formData[key]) : (placeholder || 'Select a date')}
          </Text>
          <Ionicons name="calendar-outline" size={18} color="#0284c7" />
        </TouchableOpacity>
        {openDateField === key && DateTimePicker && (
          <DateTimePicker
            value={formData[key] ? new Date(`${formData[key]}T00:00:00`) : new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event, selected) => {
              setOpenDateField(Platform.OS === 'ios' ? key : null);
              if (selected) {
                const iso = selected.toISOString().slice(0, 10);
                setFormData((f) => ({ ...f, [key]: iso }));
              }
            }}
          />
        )}
      </>
    )
  );

  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = 'Season name is required';
    }
    if (!isValidDate(formData.start_date)) {
      newErrors.start_date = 'Start date is required (YYYY-MM-DD)';
    }
    if (!isValidDate(formData.end_date)) {
      newErrors.end_date = 'End date is required (YYYY-MM-DD)';
    }
    if (isValidDate(formData.start_date) && isValidDate(formData.end_date) && formData.end_date < formData.start_date) {
      newErrors.end_date = 'End date must be on or after the start date';
    }
    if (formData.registration_opens_at && !isValidDate(formData.registration_opens_at)) {
      newErrors.registration_opens_at = 'Use YYYY-MM-DD format';
    }
    if (formData.registration_closes_at && !isValidDate(formData.registration_closes_at)) {
      newErrors.registration_closes_at = 'Use YYYY-MM-DD format';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }
    try {
      const payload = {
        name: formData.name.trim(),
        season_type: formData.season_type,
        start_date: formData.start_date,
        end_date: formData.end_date,
        registration_opens_at: formData.registration_opens_at || null,
        registration_closes_at: formData.registration_closes_at || null,
        notes: formData.notes.trim() || null,
        is_active: formData.is_active ? 1 : 0,
      };

      const endpoint = editingSeason
        ? `/admin/group-lessons/seasons/${editingSeason.season_id}`
        : '/admin/group-lessons/seasons';
      const method = editingSeason ? 'PUT' : 'POST';

      const response = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', `Season ${editingSeason ? 'updated' : 'created'} successfully`);
        setModalVisible(false);
        loadSeasons();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || errorData.message || 'Failed to save season');
      }
    } catch (error) {
      console.error('Error saving group season:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDelete = (season) => {
    WebCompatibleAlert.alert(
      'Delete Season',
      `Are you sure you want to delete "${season.name}"? Seasons with linked classes cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteSeason(season.season_id) },
      ]
    );
  };

  const deleteSeason = async (seasonId) => {
    try {
      const response = await authFetch(`/admin/group-lessons/seasons/${seasonId}`, { method: 'DELETE' });
      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Season deleted successfully');
        loadSeasons();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to delete season');
      }
    } catch (error) {
      console.error('Error deleting group season:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const toggleActive = async (season) => {
    try {
      const response = await authFetch(`/admin/group-lessons/seasons/${season.season_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: season.is_active === 1 ? 0 : 1 }),
      });
      if (response.ok) {
        loadSeasons();
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to update season status');
      }
    } catch (error) {
      console.error('Error toggling group season status:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const openSeasonCatalog = (season) => {
    navigation.navigate('GroupClassCatalog', { seasonId: season.season_id, seasonName: season.name });
  };

  const seasonTypeLabel = (value) => SEASON_TYPES.find((t) => t.value === value)?.label || value;

  const renderSeasonCard = (season) => {
    const isWeb = Platform.OS === 'web';
    const isActive = season.is_active === 1;
    const theme = SEASON_TYPE_THEME[season.season_type] || SEASON_TYPE_THEME.school;
    return (
      <View
        key={season.season_id}
        style={[
          styles.seasonCard,
          isWeb && { width: 'calc(33.333% - 8px)', minWidth: 280, maxWidth: 420 },
        ]}
      >
        <LinearGradient colors={theme.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardAccentStrip} />

        <View style={styles.cardBody}>
          <View style={styles.cardHeader}>
            <LinearGradient colors={theme.colors} style={styles.iconContainer}>
              <Ionicons name={theme.icon} size={22} color="#ffffff" />
            </LinearGradient>
            <View style={styles.statusContainer}>
              {canManageSeasons && (
                <Switch
                  value={isActive}
                  onValueChange={() => toggleActive(season)}
                  trackColor={{ false: '#cbd5e1', true: '#86efac' }}
                  thumbColor={isActive ? '#16a34a' : '#f4f3f4'}
                  style={{ marginBottom: 6, transform: [{ scale: 0.85 }] }}
                />
              )}
              <View style={[styles.statusChip, { backgroundColor: isActive ? '#dcfce7' : '#f1f5f9' }]}>
                <View style={[styles.statusDot, { backgroundColor: isActive ? '#16a34a' : '#94a3b8' }]} />
                <Text style={[styles.statusChipText, { color: isActive ? '#15803d' : '#64748b' }]}>
                  {isActive ? 'Active' : 'Inactive'}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity onPress={() => openSeasonCatalog(season)} activeOpacity={0.7}>
            <Text style={styles.seasonName}>{season.name}</Text>
            <View style={[styles.seasonTypeBadge, { backgroundColor: theme.badgeBg }]}>
              <Text style={[styles.seasonTypeBadgeText, { color: theme.badgeText }]}>
                {seasonTypeLabel(season.season_type)}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <Ionicons name="calendar-outline" size={14} color="#64748b" />
              <Text style={styles.seasonDates}>{formatDateRangeShort(season.start_date, season.end_date)}</Text>
            </View>

            {(season.registration_opens_at || season.registration_closes_at) && (
              <View style={styles.infoRow}>
                <Ionicons name="megaphone-outline" size={14} color="#64748b" />
                <Text style={styles.seasonRegistration}>
                  Reg: {formatDateShort(season.registration_opens_at) || '—'} – {formatDateShort(season.registration_closes_at) || '—'}
                </Text>
              </View>
            )}

            {!!season.notes && (
              <View style={styles.notesBox}>
                <Ionicons name="document-text-outline" size={13} color="#94a3b8" />
                <Text style={styles.seasonNotes} numberOfLines={2}>{season.notes}</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.cardFooter}>
            <View style={styles.classCountBadge}>
              <Text style={styles.classCountBadgeText}>{season.class_count ?? 0}</Text>
            </View>
            <View style={styles.cardFooterActions}>
              <TouchableOpacity style={[styles.actionButton, styles.actionButtonClasses]} onPress={() => openSeasonCatalog(season)}>
                <Ionicons name="library" size={15} color="#0284c7" />
                <Text style={[styles.actionButtonText, { color: '#0284c7' }]}>Classes</Text>
              </TouchableOpacity>
              {canManageSeasons && (
                <>
                  <TouchableOpacity style={[styles.actionButton, styles.actionButtonEdit]} onPress={() => openEditModal(season)}>
                    <Ionicons name="create" size={15} color="#2563eb" />
                    <Text style={[styles.actionButtonText, { color: '#2563eb' }]}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionButton, styles.actionButtonDelete]} onPress={() => handleDelete(season)}>
                    <Ionicons name="trash" size={15} color="#dc2626" />
                    <Text style={[styles.actionButtonText, { color: '#dc2626' }]}>Delete</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      </View>
    );
  };

  const pickSeasonType = () => setSeasonTypePickerVisible(true);

  const renderFormModal = () => (
    <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingSeason ? 'Edit Season' : 'Create New Season'}</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Season Name <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="e.g. Fall 2026, Summer Camp Week 3"
              />
              {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Season Type <Text style={styles.required}>*</Text></Text>
              <TouchableOpacity style={styles.pickerButton} onPress={pickSeasonType}>
                <Text style={styles.pickerButtonText}>{seasonTypeLabel(formData.season_type)}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Start Date <Text style={styles.required}>*</Text></Text>
                {renderDateField('start_date')}
                {errors.start_date && <Text style={styles.errorText}>{errors.start_date}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>End Date <Text style={styles.required}>*</Text></Text>
                {renderDateField('end_date')}
                {errors.end_date && <Text style={styles.errorText}>{errors.end_date}</Text>}
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Registration Opens</Text>
                {renderDateField('registration_opens_at', { placeholder: 'Optional' })}
                {errors.registration_opens_at && <Text style={styles.errorText}>{errors.registration_opens_at}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Registration Closes</Text>
                {renderDateField('registration_closes_at', { placeholder: 'Optional' })}
                {errors.registration_closes_at && <Text style={styles.errorText}>{errors.registration_closes_at}</Text>}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={formData.notes}
                onChangeText={(text) => setFormData({ ...formData, notes: text })}
                placeholder="Dead weeks, special instructions, etc."
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.switchContainer}>
              <View style={styles.switchInfo}>
                <Text style={styles.switchLabel}>Active</Text>
                <Text style={styles.switchDescription}>Active seasons appear in the public catalog and registration browse</Text>
              </View>
              <Switch
                value={formData.is_active}
                onValueChange={(value) => setFormData({ ...formData, is_active: value })}
                trackColor={{ false: '#767577', true: '#4CAF50' }}
                thumbColor={formData.is_active ? '#fff' : '#f4f3f4'}
              />
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setModalVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
              <Text style={styles.saveButtonText}>{editingSeason ? 'Update' : 'Create'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="calendar-number" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Group Lesson Seasons</Text>
            {visibleSeasons.length > 0 && (
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountText}>{visibleSeasons.length}</Text>
              </View>
            )}
          </View>
          <View style={styles.headerRight}>
            {canManageSeasons && (
              <TouchableOpacity style={styles.addButton} onPress={openCreateModal}>
                <Ionicons name="add" size={24} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <TouchableOpacity
            style={styles.allCalendarBanner}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('GroupClassCatalog', { viewMode: 'calendar', seasonName: 'All Seasons' })}
          >
            <LinearGradient
              colors={['#0ea5e9', '#6366f1']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.allCalendarBannerGradient}
            >
              <View style={styles.allCalendarIconWrap}>
                <Ionicons name="calendar" size={28} color="#ffffff" />
              </View>
              <View style={styles.allCalendarTextWrap}>
                <Text style={styles.allCalendarTitle}>All Classes Calendar</Text>
                <Text style={styles.allCalendarSubtitle}>
                  See every class across all seasons & subjects in one weekly view
                </Text>
              </View>
              <Ionicons name="chevron-forward-circle" size={28} color="#ffffff" />
            </LinearGradient>
          </TouchableOpacity>

          {loading || !roleLoaded ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color="#0284c7" />
                <Text style={styles.loadingText}>Loading seasons...</Text>
              </View>
            </View>
          ) : visibleSeasons.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyCard}>
                <Ionicons name="calendar-outline" size={64} color="#94a3b8" />
                <Text style={styles.emptyText}>{canManageSeasons ? 'No seasons yet' : 'No seasons assigned to you yet'}</Text>
                <Text style={styles.emptySubtext}>
                  {canManageSeasons
                    ? 'Create a season (e.g. "Fall 2026" or "Summer Camp Week 3") to start building the group class catalog.'
                    : 'You will see a season here once you are assigned to teach a class within it.'}
                </Text>
                {canManageSeasons && (
                  <TouchableOpacity style={styles.addFirstButton} onPress={openCreateModal}>
                    <LinearGradient colors={['#6366f1', '#4f46e5']} style={styles.addFirstButtonGradient}>
                      <Ionicons name="add" size={20} color="#fff" />
                      <Text style={styles.addFirstButtonText}>Create First Season</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : (
            <View style={Platform.OS === 'web' ? { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 12 } : {}}>
              {visibleSeasons.map(renderSeasonCard)}
            </View>
          )}
        </ScrollView>

        {renderFormModal()}

        <ListPickerModal
          visible={seasonTypePickerVisible}
          title="Season Type"
          options={SEASON_TYPES.map((t) => ({ label: t.label, value: t.value }))}
          selectedValue={formData.season_type}
          onSelect={(value) => setFormData((prev) => ({ ...prev, season_type: value }))}
          onClose={() => setSeasonTypePickerVisible(false)}
        />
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
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  headerCountBadge: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  headerCountText: { fontSize: 12, fontWeight: '800', color: '#ffffff' },
  addButton: {
    backgroundColor: '#7AC143',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  allCalendarBanner: {
    borderRadius: 18,
    marginBottom: 18,
    shadowColor: '#1e3a8a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 5,
  },
  allCalendarBannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 16,
  },
  allCalendarIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  allCalendarTextWrap: { flex: 1 },
  allCalendarTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 4,
    letterSpacing: 0.2,
  },
  allCalendarSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    lineHeight: 18,
  },
  content: { flex: 1, paddingHorizontal: 20 },
  seasonCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#eef2f6',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  cardAccentStrip: { height: 6, width: '100%' },
  cardBody: { padding: 20 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 2,
  },
  statusContainer: { alignItems: 'center', justifyContent: 'center' },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    gap: 5,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusChipText: { fontSize: 11, fontWeight: '700' },
  seasonName: { fontSize: 19, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  seasonTypeBadge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
  },
  seasonTypeBadgeText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  seasonDates: { fontSize: 13, color: '#475569', fontWeight: '600' },
  seasonRegistration: { fontSize: 12, color: '#64748b' },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  seasonNotes: { flex: 1, fontSize: 12, color: '#94a3b8', fontStyle: 'italic', lineHeight: 17 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 14,
    marginTop: 16,
  },
  cardFooterActions: { flexDirection: 'row', gap: 8 },
  classCountBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  classCountBadgeText: { color: '#e2e8f0', fontSize: 13, fontWeight: '700' },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  actionButtonClasses: { backgroundColor: '#eff6ff' },
  actionButtonEdit: { backgroundColor: '#eff6ff' },
  actionButtonDelete: { backgroundColor: '#fef2f2' },
  actionButtonText: { fontSize: 12, marginLeft: 4, fontWeight: '700' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: { color: '#0f172a', fontSize: 16, fontWeight: '600', marginTop: 16, textAlign: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 320,
  },
  emptyText: { fontSize: 18, color: '#0f172a', fontWeight: '700', marginTop: 16, textAlign: 'center' },
  emptySubtext: { color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 20, lineHeight: 20 },
  addFirstButton: {
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  addFirstButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  addFirstButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 6 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)', justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 20,
    width: '90%',
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(2, 132, 199, 0.2)',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  modalBody: { padding: 20, maxHeight: 440 },
  inputGroup: { marginBottom: 18 },
  formRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 0 },
  inputHalf: { flex: 0.48, marginBottom: 18 },
  label: { fontSize: 15, fontWeight: '600', color: '#2E2E2E', marginBottom: 8 },
  required: { color: '#f44336' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: '#fff',
  },
  inputError: { borderColor: '#f44336' },
  textArea: { height: 80, textAlignVertical: 'top' },
  errorText: { color: '#f44336', fontSize: 13, marginTop: 5 },
  pickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  pickerButtonText: { fontSize: 15, color: '#0f172a' },
  switchContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  switchInfo: { flex: 1, marginRight: 12 },
  switchLabel: { fontSize: 16, fontWeight: '600', color: '#2E2E2E', marginBottom: 3 },
  switchDescription: { fontSize: 13, color: '#666' },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(2, 132, 199, 0.2)',
  },
  cancelButton: {
    backgroundColor: 'rgba(128, 128, 128, 0.2)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(128, 128, 128, 0.3)',
  },
  cancelButtonText: { fontSize: 16, color: '#666', fontWeight: '600' },
  saveButton: {
    backgroundColor: 'rgba(122, 193, 67, 0.9)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  saveButtonText: { fontSize: 16, color: '#fff', fontWeight: '700' },
});

export default GroupSeasonManagementScreen;
