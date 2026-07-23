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
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';

// GroupClassCatalogScreen — Phase 1, Stage 5 (GL-01, GL-05, GL-06, GL-07, GL-08).
// Entirely new, group-lesson-specific admin screen: CRUD for `group_classes`
// (the Level-3 "Class Level" entity — a specific offering like "Beginner
// Chess — Saturdays 11:00"). Talks ONLY to /admin/group-lessons/classes
// routes. It READS (never writes) the shared lesson_types / lesson_type_levels
// / instructors catalogs via their existing admin endpoints — same read-only
// reuse pattern the architecture plan calls for, with zero shared write-paths.

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STATUS_OPTIONS = ['draft', 'open', 'full', 'in_progress', 'completed', 'cancelled'];

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// Hourly slots 8 AM – 8 PM shown in the time dropdown
const HOUR_OPTIONS = Array.from({ length: 13 }, (_, i) => {
  const hour = 8 + i;
  const hhmm = `${String(hour).padStart(2, '0')}:00`;
  return { label: formatTime12(hhmm), value: hhmm };
});
const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
};

const STATUS_COLORS = {
  draft: '#94a3b8',
  open: '#4CAF50',
  full: '#FF9800',
  in_progress: '#0284c7',
  completed: '#6366f1',
  cancelled: '#f44336',
};

// Calendar chips are color-coded by subject, but a class's status (full,
// cancelled, etc.) still needs to stand out — shown as a small badge on the
// chip. "open" classes with seats remaining are the normal/expected state
// and get no badge. A class is flagged "Full" once enrolled_count reaches
// max_students even if its status field hasn't been flipped to 'full' yet
// (e.g. enrollments created/edited outside the auto-status-update path).
const getChipStatusBadge = (cls) => {
  if (cls.status === 'cancelled') return { label: 'Cancelled', color: STATUS_COLORS.cancelled };
  if (cls.status === 'completed') return { label: 'Done', color: STATUS_COLORS.completed };
  if (cls.status === 'draft') return { label: 'Draft', color: STATUS_COLORS.draft };
  const isFull = (cls.max_students || 0) > 0 && (cls.enrolled_count || 0) >= cls.max_students;
  if (cls.status === 'full' || isFull) return { label: 'Full', color: STATUS_COLORS.full };
  if (cls.status === 'in_progress') return { label: 'Active', color: STATUS_COLORS.in_progress };
  return null;
};

// Subject color coding for the calendar view — gives each subject a fixed,
// consistent color across the weekly grid so classes from different
// subjects (and overlapping seasons) are easy to tell apart at a glance.
// Subjects without a fixed entry fall back to a deterministic pick from
// the palette so they stay stable across renders.
const SUBJECT_COLORS = {
  Chess: '#22C55E',
  Robotics: '#2563EB',
  Math: '#F59E0B',
  Coding: '#8B5CF6',
  AI: '#EC4899',
};
const SUBJECT_COLOR_PALETTE = ['#22C55E', '#2563EB', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F43F5E', '#84CC16', '#A855F7', '#0EA5E9'];
const getSubjectColor = (subjectName) => {
  if (SUBJECT_COLORS[subjectName]) return SUBJECT_COLORS[subjectName];
  if (!subjectName) return '#64748b';
  let hash = 0;
  for (let i = 0; i < subjectName.length; i++) {
    hash = subjectName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return SUBJECT_COLOR_PALETTE[Math.abs(hash) % SUBJECT_COLOR_PALETTE.length];
};

const GroupClassCatalogScreen = ({ navigation, route }) => {
  const isWeb = Platform.OS === 'web';
  const seasonFilter = route?.params?.seasonId || null;
  const seasonFilterName = route?.params?.seasonName || null;

  const [classes, setClasses] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [levels, setLevels] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [errors, setErrors] = useState({});
  const [activePicker, setActivePicker] = useState(null); // { title, options, selectedValue, onSelect } | null
  const [conflictModal, setConflictModal] = useState(null); // instructor availability conflict details | null
  const [viewMode, setViewMode] = useState(route?.params?.viewMode === 'calendar' ? 'calendar' : 'list'); // 'list' | 'calendar'

  // ----- Role gating -----
  // Admins manage every class. Non-admin "staff" (instructors) get a read-only
  // view scoped to their OWN classes: they can browse the catalog/calendar and
  // open rosters/sessions, but cannot create, edit, delete, or reschedule a
  // class, and never see other instructors' classes. canManageSchedule is the
  // single switch the render layer checks; visibleClasses is the scoped roster.
  const [isAdmin, setIsAdmin] = useState(false);
  const [myInstructorId, setMyInstructorId] = useState(null);
  const [myAssignedClassIds, setMyAssignedClassIds] = useState(null); // Set of class_ids staff leads OR substitutes in
  const [roleLoaded, setRoleLoaded] = useState(false);
  const canManageSchedule = isAdmin;

  // ----- Reschedule (Stage 6b: dedicated move-to-new-day/time flow) -----
  // Deliberately separate from the create/edit form above — schedule fields
  // are locked there because editing them in place would orphan the
  // already-generated group_class_sessions rows. This talks ONLY to the new
  // /admin/group-lessons/classes/<id>/reschedule endpoint, which safely wipes
  // and regenerates the calendar and notifies the roster.
  const [rescheduleModalVisible, setRescheduleModalVisible] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDay, setRescheduleDay] = useState('Saturday');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleName, setRescheduleName] = useState('');
  const [nameAutoSync, setNameAutoSync] = useState(true); // stays true until admin manually edits name field
  const [rescheduling, setRescheduling] = useState(false);

  const emptyConfirmMove = { visible: false, fromName: '', toDay: '', toTime12: '', toName: null, enrolledCount: 0, onConfirm: null };
  const [confirmMoveModal, setConfirmMoveModal] = useState(emptyConfirmMove);

  const blankForm = {
    season_id: seasonFilter ? String(seasonFilter) : '',
    type_id: '',
    level_id: '',
    name: '',
    description: '',
    instructor_id: '',
    day_of_week: 'Saturday',
    start_time: '',
    session_duration_minutes: '60',
    total_sessions: '10',
    min_students: '3',
    max_students: '12',
    price: '',
    status: 'draft',
  };
  const [formData, setFormData] = useState(blankForm);

  useEffect(() => {
    loadAll();
  }, [seasonFilter]);

  useFocusEffect(useCallback(() => {
    loadRole();
    loadAll();
  }, []));

  // Determine whether the current user is an admin (full management) or a
  // non-admin staff/instructor (read-only, own classes only).
  // admin_user='Y' on the Users row => full access to everything, regardless
  // of role. admin_user='N' (role='staff') => view-only, own classes only.
  // /users/<id>/permissions reads admin_user by users_id (case-insensitive),
  // which is more reliable here than the email-keyed /check-admin-status.
  const loadRole = async () => {
    try {
      const userId = await AsyncStorage.getItem('users_id');
      let adminStatus = false;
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
            setMyInstructorId(data.instructor_id);
            // ?instructor_id= matches classes where this instructor is the lead
            // OR has been assigned (substitute/makeup) to at least one session —
            // so a substitute sees the class their makeup session belongs to.
            const classesResponse = await authFetch(`/admin/group-lessons/classes?instructor_id=${data.instructor_id}`);
            if (classesResponse.ok) {
              const classesData = await classesResponse.json();
              setMyAssignedClassIds(new Set((classesData.classes || []).map((c) => c.class_id)));
            } else {
              setMyAssignedClassIds(new Set());
            }
          } else {
            setMyAssignedClassIds(new Set());
          }
        }
      }
    } catch (error) {
      console.error('Error loading role for catalog:', error);
    } finally {
      setRoleLoaded(true);
    }
  };

  // Admins see every class; staff see classes they lead OR have a
  // substitute/makeup session assignment in. All render and calendar/derived
  // logic reads from this instead of `classes` directly.
  const visibleClasses = useMemo(() => {
    if (isAdmin) return classes;
    if (!myAssignedClassIds) return [];
    return classes.filter((c) => myAssignedClassIds.has(c.class_id));
  }, [classes, isAdmin, myAssignedClassIds]);

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([loadClasses(), loadSeasons(), loadSubjects(), loadInstructors()]);
    setLoading(false);
  };

  const loadClasses = async () => {
    try {
      const qs = seasonFilter ? `?season_id=${seasonFilter}` : '';
      const response = await authFetch(`/admin/group-lessons/classes${qs}`);
      if (response.ok) {
        const data = await response.json();
        setClasses(data.classes || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load classes');
      }
    } catch (error) {
      console.error('Error loading group classes:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const loadSeasons = async () => {
    try {
      const response = await authFetch('/admin/group-lessons/seasons');
      if (response.ok) {
        const data = await response.json();
        setSeasons(data.seasons || []);
      }
    } catch (error) {
      console.error('Error loading seasons for catalog:', error);
    }
  };

  // Read-only reuse of the existing Subject catalog — never written to here.
  const loadSubjects = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setSubjects((data.lesson_types || []).filter((t) => t.is_active === 1 || t.is_active === true));
      }
    } catch (error) {
      console.error('Error loading subjects for catalog:', error);
    }
  };

  // Read-only reuse of the existing curriculum levels for a subject.
  const loadLevelsForSubject = async (typeId) => {
    if (!typeId) {
      setLevels([]);
      return;
    }
    try {
      const response = await fetch(buildApiUrl(`/admin/lesson-types/${typeId}/levels`));
      if (response.ok) {
        const data = await response.json();
        setLevels(data.levels || []);
      } else {
        setLevels([]);
      }
    } catch (error) {
      console.error('Error loading levels for subject:', error);
      setLevels([]);
    }
  };

  // Read-only reuse of the existing instructor roster — never written to here.
  const loadInstructors = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/instructors'));
      if (response.ok) {
        const data = await response.json();
        setInstructors((data.instructors || []).filter((i) => i.is_active === 1 || i.is_active === true));
      }
    } catch (error) {
      console.error('Error loading instructors for catalog:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const openCreateModal = () => {
    setEditingClass(null);
    setFormData({ ...blankForm, season_id: seasonFilter ? String(seasonFilter) : '' });
    setLevels([]);
    setErrors({});
    setModalVisible(true);
  };

  const openEditModal = async (cls) => {
    setEditingClass(cls);
    setFormData({
      season_id: String(cls.season_id),
      type_id: String(cls.type_id),
      level_id: cls.level_id ? String(cls.level_id) : '',
      name: cls.name || '',
      description: cls.description || '',
      instructor_id: cls.instructor_id ? String(cls.instructor_id) : '',
      day_of_week: cls.day_of_week,
      start_time: cls.start_time || '',
      session_duration_minutes: String(cls.session_duration_minutes ?? 60),
      total_sessions: String(cls.total_sessions ?? 10),
      min_students: String(cls.min_students ?? 3),
      max_students: String(cls.max_students ?? 12),
      price: cls.price != null ? String(cls.price) : '',
      status: cls.status || 'draft',
    });
    setErrors({});
    await loadLevelsForSubject(cls.type_id);
    setModalVisible(true);
  };

  const isValidTime = (value) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(value || '');

  const validateForm = () => {
    const newErrors = {};
    if (!editingClass && !formData.season_id) newErrors.season_id = 'Season is required';
    if (!formData.type_id) newErrors.type_id = 'Subject is required';
    if (!formData.name.trim()) newErrors.name = 'Class name is required';
    if (!editingClass) {
      if (!isValidTime(formData.start_time)) newErrors.start_time = 'Please select a start time';
      const dur = parseInt(formData.session_duration_minutes, 10);
      if (!dur || dur <= 0) newErrors.session_duration_minutes = 'Must be a positive number of minutes';
      const total = parseInt(formData.total_sessions, 10);
      if (!total || total <= 0) newErrors.total_sessions = 'Must be a positive number of sessions';
    }
    const min = parseInt(formData.min_students, 10);
    const max = parseInt(formData.max_students, 10);
    if (!min || min < 1) newErrors.min_students = 'Minimum students must be at least 1';
    if (!max || max < min) newErrors.max_students = 'Maximum must be ≥ minimum';
    if (max > 12) newErrors.max_students = 'Maximum cannot exceed 12 (GL-08 hard cap)';
    if (formData.price !== '' && (isNaN(formData.price) || parseFloat(formData.price) < 0)) {
      newErrors.price = 'Price must be a valid positive number';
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
      let response;
      if (editingClass) {
        // Schedule fields are intentionally not sent on update — the backend
        // rejects changes that would invalidate the generated session calendar.
        const payload = {
          name: formData.name.trim(),
          description: formData.description.trim(),
          level_id: formData.level_id ? parseInt(formData.level_id, 10) : null,
          instructor_id: formData.instructor_id ? parseInt(formData.instructor_id, 10) : null,
          min_students: parseInt(formData.min_students, 10),
          max_students: parseInt(formData.max_students, 10),
          price: formData.price ? parseFloat(formData.price) : 0,
          status: formData.status,
        };
        response = await authFetch(`/admin/group-lessons/classes/${editingClass.class_id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        const payload = {
          season_id: parseInt(formData.season_id, 10),
          type_id: parseInt(formData.type_id, 10),
          level_id: formData.level_id ? parseInt(formData.level_id, 10) : null,
          name: formData.name.trim(),
          description: formData.description.trim(),
          instructor_id: formData.instructor_id ? parseInt(formData.instructor_id, 10) : null,
          day_of_week: formData.day_of_week,
          start_time: formData.start_time,
          session_duration_minutes: parseInt(formData.session_duration_minutes, 10),
          total_sessions: parseInt(formData.total_sessions, 10),
          min_students: parseInt(formData.min_students, 10),
          max_students: parseInt(formData.max_students, 10),
          price: formData.price ? parseFloat(formData.price) : 0,
          status: formData.status,
        };
        response = await authFetch('/admin/group-lessons/classes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (response.ok) {
        const data = await response.json();
        WebCompatibleAlert.alert(
          'Success',
          editingClass
            ? 'Class updated successfully'
            : `Class created — ${data.start_date ? `sessions generated from ${data.start_date} to ${data.end_date}` : 'session calendar generated'}`
        );
        setModalVisible(false);
        loadClasses();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to save class');
      }
    } catch (error) {
      console.error('Error saving group class:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDelete = (cls) => {
    WebCompatibleAlert.alert(
      'Delete Class',
      `Are you sure you want to delete "${cls.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteClass(cls, false) },
      ]
    );
  };

  // Two-step delete mirroring the cascade-aware DELETE route: an empty class
  // with no purchase history deletes outright, but a class with an active
  // roster comes back 409 class_has_enrollments/requires_confirmation — we
  // surface the enrolled count, then resubmit confirm: true to drop the
  // roster before the class is removed. Any class with purchase history
  // (paid/refunded/pending) is blocked entirely (class_has_purchase_history)
  // since deleting it would cascade-delete that payment record — those go
  // through archiveClass instead.
  const deleteClass = async (cls, confirmCascade) => {
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${cls.class_id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(confirmCascade ? { confirm: true } : {}),
      });
      if (response.ok) {
        WebCompatibleAlert.alert('Class Deleted', `"${cls.name}" has been deleted.`);
        loadClasses();
        return;
      }

      const errorData = await response.json().catch(() => ({}));
      if (response.status === 409 && errorData.requires_archive) {
        WebCompatibleAlert.alert(
          'Cannot Delete — Has Purchase History',
          `"${cls.name}" has ${errorData.purchase_count} purchase record(s) (paid, refunded, or pending). Deleting it ` +
            `would erase that payment history. Archive it instead — this refunds any paid enrollments, drops the ` +
            `roster, notifies each family by email, and hides the class without deleting any records. Proceed?`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Archive & Refund', style: 'destructive', onPress: () => archiveClass(cls, false) },
          ]
        );
        return;
      }
      if (response.status === 409 && errorData.requires_confirmation) {
        WebCompatibleAlert.alert(
          'Active Enrollments Found',
          `${errorData.enrolled_count} student(s) are currently enrolled or waitlisted in "${cls.name}". ` +
            `Deleting it will drop the entire roster — this cannot be undone. Proceed?`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Drop & Delete', style: 'destructive', onPress: () => deleteClass(cls, true) },
          ]
        );
        return;
      }

      WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to delete class');
    } catch (error) {
      console.error('Error deleting group class:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  // Mirrors deleteClass's two-step confirm pattern, but hits the archive
  // endpoint: the class row, its enrollments, and its purchases are kept —
  // only group_classes.status flips to 'cancelled' (already rendered as a
  // dimmed "Cancelled" badge everywhere in this screen).
  const archiveClass = async (cls, confirmCascade) => {
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${cls.class_id}/archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(confirmCascade ? { confirm: true } : {}),
      });
      if (response.ok) {
        const data = await response.json();
        WebCompatibleAlert.alert(
          'Class Archived',
          data.refunded_and_dropped_count
            ? `"${cls.name}" has been archived. ${data.refunded_and_dropped_count} enrolled student(s) were refunded, dropped from the roster, and notified by email.`
            : `"${cls.name}" has been archived.`
        );
        loadClasses();
        return;
      }

      const errorData = await response.json().catch(() => ({}));
      if (response.status === 409 && errorData.requires_confirmation) {
        WebCompatibleAlert.alert(
          'Active Enrollments Found',
          `${errorData.enrolled_count} student(s) are currently enrolled or waitlisted in "${cls.name}". ` +
            `Archiving it will refund every paid package purchase (PayPal or manual), drop the entire roster, ` +
            `and email each affected family — this cannot be undone. Proceed?`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Refund & Archive', style: 'destructive', onPress: () => archiveClass(cls, true) },
          ]
        );
        return;
      }

      WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to archive class');
    } catch (error) {
      console.error('Error archiving group class:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  // Replace old day/time label substrings in baseName with the new ones.
  // Always applied to the ORIGINAL name so double-changes don't cascade.
  const computeNameSuggestion = (baseName, oldDay, oldTimeRaw, newDay, newTimeHHMM) => {
    const oldTime12 = formatTime12(String(oldTimeRaw || '').slice(0, 5));
    const newTime12 = formatTime12((newTimeHHMM || '').slice(0, 5));
    let s = baseName || '';
    if (oldDay && newDay && oldDay !== newDay) s = s.split(oldDay).join(newDay);
    if (oldTime12 && newTime12 && oldTime12 !== newTime12) s = s.split(oldTime12).join(newTime12);
    return s;
  };

  const openRescheduleModal = (cls) => {
    setRescheduleTarget(cls);
    setRescheduleDay(cls.day_of_week);
    setRescheduleTime(String(cls.start_time || '').slice(0, 5)); // normalize to HH:MM, strip seconds
    setRescheduleName(cls.name || '');
    setNameAutoSync(true);
    setRescheduleModalVisible(true);
  };

  const onRescheduleDayChange = (newDay) => {
    setRescheduleDay(newDay);
    if (nameAutoSync && rescheduleTarget) {
      setRescheduleName(computeNameSuggestion(rescheduleTarget.name, rescheduleTarget.day_of_week, rescheduleTarget.start_time, newDay, rescheduleTime));
    }
  };

  const onRescheduleTimeChange = (newTime) => {
    setRescheduleTime(newTime);
    if (nameAutoSync && rescheduleTarget) {
      setRescheduleName(computeNameSuggestion(rescheduleTarget.name, rescheduleTarget.day_of_week, rescheduleTarget.start_time, rescheduleDay, newTime));
    }
  };

  const onRescheduleNameChange = (text) => {
    setRescheduleName(text);
    setNameAutoSync(false); // admin took manual control — stop overwriting
  };

  // Shared by both the "Move" modal flow and the calendar drag-and-drop flow
  // below — the only thing that differs between them is how (target, day,
  // time, name) get chosen; the confirm → call → notify → refresh sequence is
  // the same. `name` defaults to the class's current name — moving a class
  // does NOT rename it on its own (the name is free text the admin chose, and
  // the system has no reliable way to tell whether it encodes the schedule),
  // so the Move modal surfaces an editable name field instead.
  const performReschedule = async (target, day, time, name) => {
    if (!target) return;
    const newName = (name !== undefined && name !== null ? name : target.name).trim();
    setRescheduling(true);
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${target.class_id}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day_of_week: day, start_time: time, name: newName }),
      });
      const data = await response.json();
      if (response.ok) {
        WebCompatibleAlert.alert(
          'Class Moved',
          `"${data.name || newName}" now meets ${data.day_of_week}s at ${data.start_time}.` +
            (data.notified_count > 0
              ? ` ${data.notified_count} enrolled famil${data.notified_count === 1 ? 'y was' : 'ies were'} emailed an updated invite.`
              : '')
        );
        setRescheduleModalVisible(false);
        setRescheduleTarget(null);
        loadClasses();
      } else {
        WebCompatibleAlert.alert('Couldn\'t Move Class', data.message || data.error || 'Failed to reschedule class');
      }
    } catch (error) {
      console.error('Error rescheduling group class:', error);
      WebCompatibleAlert.alert('Network Error', 'Please check your connection and try again.');
    } finally {
      setRescheduling(false);
    }
  };

  const confirmAndReschedule = (target, day, time, { fromDrag, name } = {}) => {
    const finalName = (name !== undefined && name !== null ? name : target.name).trim();
    const enrolledCount = target.enrolled_count || 0;

    if (Platform.OS === 'web') {
      setConfirmMoveModal({
        visible: true,
        fromName: target.name,
        toDay: day,
        toTime12: formatTime12(time.slice(0, 5)),
        toName: finalName !== target.name ? finalName : null,
        enrolledCount,
        onConfirm: () => {
          setConfirmMoveModal(emptyConfirmMove);
          performReschedule(target, day, time, finalName);
        },
      });
      return;
    }

    // Mobile: native alert
    const notifyLine = enrolledCount > 0
      ? ` ${enrolledCount} enrolled famil${enrolledCount === 1 ? 'y' : 'ies'} will be emailed an updated calendar invite.`
      : '';
    const renameLine = finalName !== target.name ? ` Its name will be updated to "${finalName}".` : '';
    WebCompatibleAlert.alert(
      fromDrag ? 'Move This Class Here?' : 'Move This Class?',
      `Move "${target.name}" to ${day} at ${formatTime12(time.slice(0, 5))}? This regenerates its session calendar.${renameLine}${notifyLine}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Move Class', style: 'destructive', onPress: () => performReschedule(target, day, time, finalName) },
      ]
    );
  };

  const submitReschedule = () => {
    if (!rescheduleTarget) return;
    if (!rescheduleName.trim()) {
      WebCompatibleAlert.alert('Name Required', 'Enter a class name.');
      return;
    }
    if (
      rescheduleDay === rescheduleTarget.day_of_week &&
      rescheduleTime.slice(0, 5) === String(rescheduleTarget.start_time || '').slice(0, 5) &&
      rescheduleName.trim() === rescheduleTarget.name
    ) {
      WebCompatibleAlert.alert('No Change', 'Pick a different day, time, or name to move this class.');
      return;
    }
    confirmAndReschedule(rescheduleTarget, rescheduleDay, rescheduleTime, { name: rescheduleName.trim() });
  };

  const pickFromList = (title, options, currentValue, onSelect) => {
    setActivePicker({ title, options, selectedValue: currentValue, onSelect });
  };

  // Only instructors with a specialty in the selected subject can be assigned
  // to a class — same rule the backend enforces for substitutes.
  const instructorHasSubject = useCallback((instructor, subjectName) => {
    if (!subjectName) return true;
    return (instructor.specialty_names || '')
      .split(',')
      .map((n) => n.trim().toLowerCase())
      .includes(subjectName.toLowerCase());
  }, []);

  const eligibleInstructors = useMemo(() => {
    const subjectName = subjects.find((s) => String(s.type_id) === formData.type_id)?.name;
    if (!subjectName) return instructors;
    return instructors.filter((i) => instructorHasSubject(i, subjectName));
  }, [instructors, subjects, formData.type_id, instructorHasSubject]);

  // Reuses the existing /admin/validate-instructor-availability endpoint
  // (built for private-lesson booking) read-only — it walks every weekly
  // occurrence of day_of_week between the season's start/end dates and
  // checks instructor_availability for each one. Purely advisory: a
  // conflict surfaces an alert with the specifics and lets the admin either
  // override (keep the instructor anyway) or jump straight back into the
  // instructor picker, optionally guided by the returned alternatives.
  const checkInstructorScheduleConflict = useCallback(async (instructorId, dayOfWeek, startTime, typeId, seasonId) => {
    if (!instructorId || !dayOfWeek || !startTime || !typeId) return;
    const season = seasons.find((s) => String(s.season_id) === String(seasonId));
    if (!season || !season.start_date || !season.end_date) return;
    try {
      const response = await fetch(buildApiUrl('/admin/validate-instructor-availability'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instructor_id: parseInt(instructorId, 10),
          lesson_type_id: parseInt(typeId, 10),
          day_of_week: dayOfWeek,
          lesson_time: startTime,
          start_date: season.start_date,
          end_date: season.end_date,
        }),
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data.is_fully_available || !data.unavailable_dates || data.unavailable_dates.length === 0) return;

      const inst = instructors.find((i) => String(i.instructor_id) === String(instructorId));
      const instName = inst ? `${inst.first_name} ${inst.last_name}` : 'This instructor';

      setConflictModal({
        instructorId,
        instructorName: instName,
        dayOfWeek,
        startTime,
        unavailableDates: data.unavailable_dates,
        totalRequested: data.total_requested,
        alternatives: data.alternative_instructors || [],
      });
    } catch (error) {
      console.error('Error checking instructor availability:', error);
    }
  }, [seasons, instructors]);

  const onInstructorChange = useCallback((value) => {
    setFormData((prev) => ({ ...prev, instructor_id: value }));
    if (value) {
      checkInstructorScheduleConflict(value, formData.day_of_week, formData.start_time, formData.type_id, formData.season_id);
    }
  }, [checkInstructorScheduleConflict, formData.day_of_week, formData.start_time, formData.type_id, formData.season_id]);

  const onDayOfWeekChange = useCallback((value) => {
    setFormData((prev) => ({ ...prev, day_of_week: value }));
    if (formData.instructor_id) {
      checkInstructorScheduleConflict(formData.instructor_id, value, formData.start_time, formData.type_id, formData.season_id);
    }
  }, [checkInstructorScheduleConflict, formData.instructor_id, formData.start_time, formData.type_id, formData.season_id]);

  const onStartTimeChange = useCallback((value) => {
    setFormData((prev) => ({ ...prev, start_time: value }));
    if (formData.instructor_id) {
      checkInstructorScheduleConflict(formData.instructor_id, formData.day_of_week, value, formData.type_id, formData.season_id);
    }
  }, [checkInstructorScheduleConflict, formData.instructor_id, formData.day_of_week, formData.type_id, formData.season_id]);

  const onSubjectChange = useCallback(async (typeId) => {
    setFormData((prev) => {
      const subjectName = subjects.find((s) => String(s.type_id) === typeId)?.name;
      const currentInstructor = instructors.find((i) => String(i.instructor_id) === prev.instructor_id);
      const stillEligible = currentInstructor ? instructorHasSubject(currentInstructor, subjectName) : true;
      return {
        ...prev,
        type_id: typeId,
        level_id: '',
        instructor_id: stillEligible ? prev.instructor_id : '',
      };
    });
    await loadLevelsForSubject(typeId);
  }, [subjects, instructors, instructorHasSubject]);

  const subjectLabel = subjects.find((s) => String(s.type_id) === formData.type_id)?.name || 'Select Subject';
  const levelLabel = levels.find((l) => String(l.level_id) === formData.level_id)?.name || 'No specific level';
  const instructorLabel = (() => {
    const inst = instructors.find((i) => String(i.instructor_id) === formData.instructor_id);
    return inst ? `${inst.first_name} ${inst.last_name}` : 'Unassigned (placeholder)';
  })();
  const seasonLabel = seasons.find((s) => String(s.season_id) === formData.season_id)?.name || 'Select Season';
  const statusLabel = (value) => value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  // ----- Calendar View (weekly grid: 7 day columns × hourly rows) -----
  const formatHourLabel = (hour) => {
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const display = hour % 12 === 0 ? 12 : hour % 12;
    return `${display}:00 ${suffix}`;
  };

  // Always show a full business-hours grid (8 AM – 8 PM) — extended to cover
  // any class that happens to start or run outside that default window, so a
  // row is never hidden just because nothing is scheduled in it.
  const calendarHours = useMemo(() => {
    const DEFAULT_START_HOUR = 8;
    const DEFAULT_END_HOUR = 20; // exclusive — last default row is 7 PM
    let minHour = DEFAULT_START_HOUR;
    let maxHour = DEFAULT_END_HOUR;
    visibleClasses.forEach((cls) => {
      const [h, m] = String(cls.start_time || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
      const endHour = Math.ceil((h * 60 + m + (cls.session_duration_minutes || 60)) / 60);
      minHour = Math.min(minHour, h);
      maxHour = Math.max(maxHour, endHour);
    });
    minHour = Math.max(0, Math.min(minHour, 23));
    maxHour = Math.max(minHour + 1, Math.min(maxHour, 24));
    return Array.from({ length: maxHour - minHour }, (_, i) => i + minHour);
  }, [visibleClasses]);

  // Subjects currently shown on the calendar, used to build the color legend.
  const legendSubjects = useMemo(() => {
    return [...new Set(visibleClasses.map((cls) => cls.subject_name).filter(Boolean))].sort();
  }, [visibleClasses]);

  const classesForSlot = (day, hour) => visibleClasses.filter((cls) => {
    if (cls.day_of_week !== day) return false;
    const h = parseInt(String(cls.start_time || '0').split(':')[0], 10) || 0;
    return h === hour;
  });

  // ----- Drag-and-drop scheduling (web only).
  // Both chips and drop-zone cells are rendered as native <div> elements on
  // web via React.createElement so that HTML5 drag-and-drop props (draggable,
  // onDragStart, onDragOver, onDrop …) reach the real DOM without being
  // stripped by React Native Web's View prop allowlist. The previous approach
  // used display:contents wrappers, which broke drag in two ways: (1) a
  // display:contents element has no layout area, so the browser never
  // recognises it as the drag source, and (2) TouchableOpacity's Responder
  // system captured pointerdown and prevented the browser from starting the
  // drag gesture at all. Rendering the chips as plain divs with onClick for
  // navigation bypasses both problems. -----
  const [draggingClassId, setDraggingClassId] = useState(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState(null);

  const renderDraggableChip = (cls, { compact } = {}) => {
    const accentColor = getSubjectColor(cls.subject_name);
    const isDragging = draggingClassId === cls.class_id;

    if (Platform.OS === 'web') {
      // Native div — draggable attr and onClick both land on the same element;
      // browsers treat click and dragstart as mutually exclusive so navigation
      // only fires on a plain click (not after a drag).
      const statusBadge = getChipStatusBadge(cls);
      const isCancelled = cls.status === 'cancelled';
      const chipCss = compact ? {
        backgroundColor: `${accentColor}0D`,
        borderLeft: `3px solid ${accentColor}`,
        borderRadius: 8,
        border: `1px solid #e2e8f0`,
        padding: '8px 10px',
        marginBottom: 8,
        cursor: canManageSchedule ? 'grab' : 'pointer',
        userSelect: 'none',
        opacity: isDragging ? 0.4 : isCancelled ? 0.6 : 1,
        boxSizing: 'border-box',
        position: 'relative',
      } : {
        backgroundColor: `${accentColor}1A`,
        borderLeft: `3px solid ${accentColor}`,
        borderRadius: 8,
        padding: '7px 9px',
        cursor: canManageSchedule ? 'grab' : 'pointer',
        userSelect: 'none',
        opacity: isDragging ? 0.4 : isCancelled ? 0.6 : 1,
        boxSizing: 'border-box',
        position: 'relative',
      };
      return React.createElement('div', {
        key: cls.class_id,
        draggable: canManageSchedule, // staff: view-only, dragging disabled
        onDragStart: canManageSchedule ? (e) => {
          setDraggingClassId(cls.class_id);
          if (e?.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            try { e.dataTransfer.setData('text/plain', String(cls.class_id)); } catch (_) {}
          }
        } : undefined,
        onDragEnd: canManageSchedule ? () => { setDraggingClassId(null); setDragOverSlotKey(null); } : undefined,
        onClick: () => navigation.navigate('GroupClassRoster', { classId: cls.class_id, className: cls.name }),
        style: chipCss,
      },
        statusBadge && React.createElement('div', {
          style: {
            position: 'absolute', top: -7, right: compact ? 6 : -6,
            fontSize: 9, fontWeight: '700', color: '#fff', letterSpacing: 0.3,
            backgroundColor: statusBadge.color,
            borderRadius: 6, padding: '1px 5px', whiteSpace: 'nowrap',
          },
        }, statusBadge.label.toUpperCase()),
        React.createElement('div', {
          style: { fontSize: 12, fontWeight: '700', color: '#0f172a', lineHeight: '16px',
            textDecoration: isCancelled ? 'line-through' : 'none',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: compact ? 'normal' : 'nowrap' },
        }, cls.name),
        React.createElement('div', {
          style: { fontSize: 10, color: '#64748b', marginTop: 3,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
        }, `${cls.day_of_week}s · ${String(cls.start_time || '').slice(0, 5)} · ${cls.subject_name}${!seasonFilter && cls.season_name ? ` · ${cls.season_name}` : ''}`),
      );
    }

    // Mobile: standard RN rendering
    const statusBadge = getChipStatusBadge(cls);
    const isCancelled = cls.status === 'cancelled';
    return (
      <View
        key={cls.class_id}
        style={[
          compact ? styles.trayChip : styles.calendarChip,
          { borderLeftColor: accentColor, backgroundColor: `${accentColor}${compact ? '0D' : '1A'}`,
            opacity: isCancelled ? 0.6 : 1 },
        ]}
      >
        {!!statusBadge && (
          <View style={[styles.chipStatusBadge, { backgroundColor: statusBadge.color }]}>
            <Text style={styles.chipStatusBadgeText}>{statusBadge.label.toUpperCase()}</Text>
          </View>
        )}
        <TouchableOpacity
          onPress={() => navigation.navigate('GroupClassRoster', { classId: cls.class_id, className: cls.name })}
          activeOpacity={0.8}
        >
          <Text
            style={[compact ? styles.trayChipTitle : styles.calendarChipTitle, isCancelled && styles.chipTitleCancelled]}
            numberOfLines={compact ? 2 : undefined}
          >
            {cls.name}
          </Text>
          <Text style={compact ? styles.trayChipSub : styles.calendarChipSub} numberOfLines={1}>
            {cls.day_of_week}s · {cls.start_time} · {cls.subject_name}{!seasonFilter && cls.season_name ? ` · ${cls.season_name}` : ''}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderCalendarBodyCell = (day, hour) => {
    const slotClasses = classesForSlot(day, hour);
    const slotKey = `${day}-${hour}`;

    const handleDragOver = (e) => {
      if (!canManageSchedule) return; // staff: read-only, no drop target
      e.preventDefault();
      if (e?.dataTransfer) e.dataTransfer.dropEffect = 'move';
      if (dragOverSlotKey !== slotKey) setDragOverSlotKey(slotKey);
    };
    const handleDragLeave = () => setDragOverSlotKey((prev) => (prev === slotKey ? null : prev));
    const handleDrop = (e) => {
      if (!canManageSchedule) return; // staff cannot reschedule by drag
      e.preventDefault();
      setDragOverSlotKey(null);
      let droppedId = draggingClassId;
      if (!droppedId && e?.dataTransfer) {
        const raw = e.dataTransfer.getData('text/plain');
        droppedId = raw ? parseInt(raw, 10) : null;
      }
      setDraggingClassId(null);
      const cls = visibleClasses.find((c) => c.class_id === droppedId);
      if (!cls) return;
      const newTime = `${String(hour).padStart(2, '0')}:00`;
      const currentHour = parseInt(String(cls.start_time || '0').split(':')[0], 10) || 0;
      if (cls.day_of_week === day && currentHour === hour) return;
      const suggestedName = computeNameSuggestion(cls.name, cls.day_of_week, cls.start_time, day, newTime);
      confirmAndReschedule(cls, day, newTime, { fromDrag: true, name: suggestedName });
    };

    const isDragOver = dragOverSlotKey === slotKey;

    if (Platform.OS === 'web') {
      return React.createElement('div', {
        key: slotKey,
        onDragOver: handleDragOver,
        onDragLeave: handleDragLeave,
        onDrop: handleDrop,
        style: {
          width: 230,
          minHeight: 96,
          padding: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          boxSizing: 'border-box',
          border: isDragOver ? '2px solid #0284c7' : '1px solid #e2e8f0',
          backgroundColor: isDragOver ? '#e0f2fe' : '#ffffff',
        },
      }, slotClasses.map((cls) => renderDraggableChip(cls)));
    }

    return (
      <View key={slotKey} style={[styles.calendarCell, styles.calendarBodyCell]}>
        {slotClasses.map((cls) => renderDraggableChip(cls))}
      </View>
    );
  };

  const renderCalendarView = () => (
    <View>
      {legendSubjects.length > 0 && (
        <View style={styles.legendRow}>
          <Text style={styles.legendLabel}>Subjects:</Text>
          {legendSubjects.map((name) => (
            <View key={name} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: getSubjectColor(name) }]} />
              <Text style={styles.legendText}>{name}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.calendarLayout}>
      {Platform.OS === 'web' && (
        <View style={styles.classTray}>
          <Text style={styles.classTrayTitle}>{canManageSchedule ? 'All Classes' : 'My Classes'}</Text>
          <Text style={styles.classTraySubtitle}>
            {canManageSchedule
              ? "Drag a class onto the calendar to move it to a new day & time. You'll be asked to confirm before anything changes."
              : 'View-only. Tap a class to open its roster.'}
          </Text>
          <ScrollView style={styles.classTrayList} showsVerticalScrollIndicator={false}>
            {visibleClasses.map((cls) => renderDraggableChip(cls, { compact: true }))}
          </ScrollView>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={Platform.OS === 'web'} style={styles.calendarScroll}>
        <View style={styles.calendarGrid}>
          <View style={styles.calendarRow}>
            <View style={[styles.calendarCell, styles.calendarCornerCell]} />
            {DAYS_OF_WEEK.map((day) => (
              <View key={day} style={[styles.calendarCell, styles.calendarHeaderCell]}>
                <Text style={styles.calendarHeaderText}>{day}</Text>
              </View>
            ))}
          </View>
          {calendarHours.map((hour) => (
            <View key={hour} style={styles.calendarRow}>
              <View style={[styles.calendarCell, styles.calendarTimeCell]}>
                <Text style={styles.calendarTimeText}>{formatHourLabel(hour)}</Text>
              </View>
              {DAYS_OF_WEEK.map((day) => renderCalendarBodyCell(day, hour))}
            </View>
          ))}
        </View>
      </ScrollView>
      </View>
    </View>
  );

  const renderClassCard = (cls, index = 0) => {
    const statusColor = STATUS_COLORS[cls.status] || '#94a3b8';
    const enrolledPct = cls.max_students > 0 ? Math.min(100, Math.round((cls.enrolled_count / cls.max_students) * 100)) : 0;

    if (isWeb) {
      return (
        <View key={cls.class_id} style={styles.classRowCard}>
          <View style={[styles.classRowAccent, { backgroundColor: statusColor }]} />
          <View style={[styles.classTableRow, index % 2 === 1 && styles.classTableRowAlt]}>
            {/* Class name + subject + status */}
            <View style={{ flex: 2.5, paddingRight: 12 }}>
              <Text style={styles.className} numberOfLines={2}>{cls.name}</Text>
              <Text style={styles.classSubject}>
                {cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''} · {cls.season_name}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: statusColor + '1A', marginTop: 6, alignSelf: 'flex-start' }]}>
                <View style={[styles.statusBadgeDot, { backgroundColor: statusColor }]} />
                <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                  {statusLabel(cls.status)}
                </Text>
              </View>
            </View>

            {/* Schedule */}
            <View style={{ flex: 1.8, paddingRight: 12 }}>
              <View style={styles.rowInfoLine}>
                <Ionicons name="time-outline" size={13} color="#0284c7" />
                <Text style={styles.tableRowText}>{cls.day_of_week}s · {formatTime12((cls.start_time || '').slice(0, 5))}</Text>
              </View>
              <Text style={styles.tableRowSub}>{cls.session_duration_minutes} min · {cls.total_sessions} sessions</Text>
              <Text style={styles.tableRowSub}>{formatShortDate(cls.start_date)} — {formatShortDate(cls.end_date)}</Text>
            </View>

            {/* Instructor */}
            <View style={{ flex: 1.5, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.instructorAvatar, !cls.instructor_name && styles.instructorAvatarPlaceholder]}>
                <Text style={styles.instructorAvatarText}>{cls.instructor_name ? getInitials(cls.instructor_name) : '?'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tableRowText} numberOfLines={1}>{cls.instructor_name || 'Unassigned'}</Text>
                {!cls.instructor_name && (
                  <View style={styles.placeholderPill}>
                    <Text style={styles.placeholderPillText}>Placeholder</Text>
                  </View>
                )}
              </View>
            </View>

            {/* Enrollment + price */}
            <View style={{ flex: 1.2, paddingRight: 12 }}>
              <Text style={styles.tableRowText}>{cls.enrolled_count}/{cls.max_students} enrolled</Text>
              <View style={styles.enrollmentBarTrack}>
                <View style={[styles.enrollmentBarFill, { width: `${enrolledPct}%`, backgroundColor: enrolledPct >= 100 ? '#f59e0b' : '#7AC143' }]} />
              </View>
              <Text style={styles.tableRowSub}>{cls.seats_remaining} seats · min {cls.min_students}</Text>
              <Text style={[styles.tableRowText, { color: '#16a34a', marginTop: 4 }]}>${Number(cls.price || 0).toFixed(2)}</Text>
            </View>

            {/* Actions */}
            <View style={{ flex: 2, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonRoster]}
                onPress={() => navigation.navigate('GroupClassRoster', { classId: cls.class_id, className: cls.name })}
              >
                <Ionicons name="people" size={14} color="#16a34a" />
                <Text style={[styles.actionButtonText, { color: '#16a34a' }]}>Roster</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonSessions]}
                onPress={() => navigation.navigate('GroupClassSessions', { classId: cls.class_id, className: cls.name })}
              >
                <Ionicons name="calendar" size={14} color="#0284c7" />
                <Text style={[styles.actionButtonText, { color: '#0284c7' }]}>Sessions</Text>
              </TouchableOpacity>
              {canManageSchedule && (
                <>
                  <TouchableOpacity style={[styles.actionButton, styles.actionButtonSessions]} onPress={() => openEditModal(cls)}>
                    <Ionicons name="create" size={14} color="#2563eb" />
                    <Text style={[styles.actionButtonText, { color: '#2563eb' }]}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionButton, styles.actionButtonMove]} onPress={() => openRescheduleModal(cls)}>
                    <Ionicons name="swap-horizontal" size={14} color="#9333ea" />
                    <Text style={[styles.actionButtonText, { color: '#9333ea' }]}>Move</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionButton, styles.actionButtonDelete]} onPress={() => handleDelete(cls)}>
                    <Ionicons name="trash" size={14} color="#dc2626" />
                    <Text style={[styles.actionButtonText, { color: '#dc2626' }]}>Delete</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      );
    }

    // Mobile card layout
    return (
      <View key={cls.class_id} style={styles.classCard}>
        <View style={[styles.classRowAccent, { backgroundColor: statusColor }]} />
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.className}>{cls.name}</Text>
            <Text style={styles.classSubject}>
              {cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''} · {cls.season_name}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '1A' }]}>
            <View style={[styles.statusBadgeDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>
              {statusLabel(cls.status)}
            </Text>
          </View>
        </View>

        <View style={styles.classDetailsRow}>
          <Ionicons name="calendar-outline" size={14} color="#64748b" />
          <Text style={styles.classDetailText}>
            {cls.day_of_week}s · {formatTime12((cls.start_time || '').slice(0, 5))} · {cls.session_duration_minutes} min · {cls.total_sessions} sessions
          </Text>
        </View>
        <View style={styles.classDetailsRow}>
          <Ionicons name="time-outline" size={14} color="#64748b" />
          <Text style={styles.classDetailText}>{formatShortDate(cls.start_date)} — {formatShortDate(cls.end_date)}</Text>
        </View>
        <View style={styles.classDetailsRow}>
          <View style={[styles.instructorAvatar, !cls.instructor_name && styles.instructorAvatarPlaceholder, { width: 22, height: 22, borderRadius: 11 }]}>
            <Text style={[styles.instructorAvatarText, { fontSize: 10 }]}>{cls.instructor_name ? getInitials(cls.instructor_name) : '?'}</Text>
          </View>
          <Text style={styles.classDetailText}>{cls.instructor_name || 'Unassigned (placeholder)'}</Text>
        </View>
        <View style={styles.classDetailsRow}>
          <Ionicons name="people-outline" size={14} color="#64748b" />
          <Text style={styles.classDetailText}>
            {cls.enrolled_count}/{cls.max_students} enrolled · {cls.seats_remaining} seats left · min {cls.min_students}
          </Text>
        </View>
        <View style={styles.enrollmentBarTrack}>
          <View style={[styles.enrollmentBarFill, { width: `${enrolledPct}%`, backgroundColor: enrolledPct >= 100 ? '#f59e0b' : '#7AC143' }]} />
        </View>
        <Text style={styles.classPrice}>${Number(cls.price || 0).toFixed(2)} / 10-lesson package</Text>

        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={[styles.actionButton, styles.actionButtonRoster]}
            onPress={() => navigation.navigate('GroupClassRoster', { classId: cls.class_id, className: cls.name })}
          >
            <Ionicons name="people" size={16} color="#16a34a" />
            <Text style={[styles.actionButtonText, { color: '#16a34a' }]}>Roster</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.actionButtonSessions]}
            onPress={() => navigation.navigate('GroupClassSessions', { classId: cls.class_id, className: cls.name })}
          >
            <Ionicons name="calendar" size={16} color="#0284c7" />
            <Text style={[styles.actionButtonText, { color: '#0284c7' }]}>Sessions</Text>
          </TouchableOpacity>
          {canManageSchedule && (
            <>
              <TouchableOpacity style={[styles.actionButton, styles.actionButtonSessions]} onPress={() => openEditModal(cls)}>
                <Ionicons name="create" size={16} color="#2563eb" />
                <Text style={[styles.actionButtonText, { color: '#2563eb' }]}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionButton, styles.actionButtonMove]} onPress={() => openRescheduleModal(cls)}>
                <Ionicons name="swap-horizontal" size={16} color="#9333ea" />
                <Text style={[styles.actionButtonText, { color: '#9333ea' }]}>Move</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionButton, styles.actionButtonDelete]} onPress={() => handleDelete(cls)}>
                <Ionicons name="trash" size={16} color="#dc2626" />
                <Text style={[styles.actionButtonText, { color: '#dc2626' }]}>Delete</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    );
  };

  const renderClassTableHeader = () => (
    <View style={styles.classTableHeader}>
      <Text style={[styles.classTableHeaderText, { flex: 2.5 }]}>Class</Text>
      <Text style={[styles.classTableHeaderText, { flex: 1.8 }]}>Schedule</Text>
      <Text style={[styles.classTableHeaderText, { flex: 1.5 }]}>Instructor</Text>
      <Text style={[styles.classTableHeaderText, { flex: 1.2 }]}>Enrollment</Text>
      <Text style={[styles.classTableHeaderText, { flex: 2 }]}>Actions</Text>
    </View>
  );

  const renderFormModal = () => (
    <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxHeight: '90%' }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingClass ? 'Edit Class' : 'Create New Class'}</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {!editingClass && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Season <Text style={styles.required}>*</Text></Text>
                <TouchableOpacity
                  style={[styles.pickerButton, errors.season_id && styles.inputError]}
                  onPress={() => pickFromList(
                    'Select Season',
                    seasons.map((s) => ({ label: `${s.name} (${s.start_date} – ${s.end_date})`, value: String(s.season_id) })),
                    formData.season_id,
                    (value) => setFormData({ ...formData, season_id: value })
                  )}
                >
                  <Text style={styles.pickerButtonText}>{seasonLabel}</Text>
                  <Ionicons name="chevron-down" size={16} color="#666" />
                </TouchableOpacity>
                {errors.season_id && <Text style={styles.errorText}>{errors.season_id}</Text>}
              </View>
            )}

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Subject <Text style={styles.required}>*</Text></Text>
                <TouchableOpacity
                  style={[styles.pickerButton, errors.type_id && styles.inputError]}
                  disabled={!!editingClass}
                  onPress={() => pickFromList(
                    'Select Subject',
                    subjects.map((s) => ({ label: s.name, value: String(s.type_id) })),
                    formData.type_id,
                    onSubjectChange
                  )}
                >
                  <Text style={styles.pickerButtonText}>{subjectLabel}</Text>
                  {!editingClass && <Ionicons name="chevron-down" size={16} color="#666" />}
                </TouchableOpacity>
                {errors.type_id && <Text style={styles.errorText}>{errors.type_id}</Text>}
                {!!editingClass && <Text style={styles.helpText}>Subject can't change after creation</Text>}
              </View>

              <View style={styles.inputHalf}>
                <Text style={styles.label}>Level (optional)</Text>
                <TouchableOpacity
                  style={[styles.pickerButton, !formData.type_id && styles.pickerDisabled]}
                  disabled={!formData.type_id}
                  onPress={() => pickFromList(
                    'Select Level',
                    [{ label: 'No specific level', value: '' }].concat(levels.map((l) => ({ label: l.name, value: String(l.level_id) }))),
                    formData.level_id,
                    (value) => setFormData({ ...formData, level_id: value })
                  )}
                >
                  <Text style={styles.pickerButtonText}>{levelLabel}</Text>
                  <Ionicons name="chevron-down" size={16} color="#666" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Class Name <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="e.g. Beginner Chess — Saturdays 11:00"
              />
              {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={formData.description}
                onChangeText={(text) => setFormData({ ...formData, description: text })}
                placeholder="What students will learn in this class"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Instructor</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Instructor',
                  [{ label: 'Unassigned (placeholder)', value: '' }].concat(
                    eligibleInstructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) }))
                  ),
                  formData.instructor_id,
                  onInstructorChange
                )}
              >
                <Text style={styles.pickerButtonText}>{instructorLabel}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
              <Text style={styles.helpText}>
                {formData.type_id && eligibleInstructors.length === 0
                  ? `No instructors have a ${subjectLabel} specialty yet — leave unassigned and assign later from the roster screen`
                  : 'Leave unassigned to publish with a placeholder — assign later from the roster screen'}
              </Text>
            </View>

            <Text style={styles.sectionLabel}>Schedule {!!editingClass && '(locked after creation)'}</Text>
            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Day of Week <Text style={styles.required}>*</Text></Text>
                <TouchableOpacity
                  style={[styles.pickerButton, !!editingClass && styles.pickerDisabled]}
                  disabled={!!editingClass}
                  onPress={() => pickFromList(
                    'Select Day',
                    DAYS_OF_WEEK.map((d) => ({ label: d, value: d })),
                    formData.day_of_week,
                    onDayOfWeekChange
                  )}
                >
                  <Text style={styles.pickerButtonText}>{formData.day_of_week}</Text>
                  {!editingClass && <Ionicons name="chevron-down" size={16} color="#666" />}
                </TouchableOpacity>
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Start Time <Text style={styles.required}>*</Text></Text>
                <TouchableOpacity
                  style={[styles.pickerButton, errors.start_time && styles.inputError, !!editingClass && styles.pickerDisabled]}
                  disabled={!!editingClass}
                  onPress={() => pickFromList(
                    'Select Start Time',
                    HOUR_OPTIONS,
                    formData.start_time,
                    onStartTimeChange
                  )}
                >
                  <Text style={styles.pickerButtonText}>
                    {formData.start_time ? formatTime12(formData.start_time) : 'Select time'}
                  </Text>
                  {!editingClass && <Ionicons name="chevron-down" size={16} color="#666" />}
                </TouchableOpacity>
                {errors.start_time && <Text style={styles.errorText}>{errors.start_time}</Text>}
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Duration (minutes) <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, errors.session_duration_minutes && styles.inputError, !!editingClass && styles.inputDisabled]}
                  value={formData.session_duration_minutes}
                  editable={!editingClass}
                  onChangeText={(text) => setFormData({ ...formData, session_duration_minutes: text })}
                  keyboardType="numeric"
                />
                {errors.session_duration_minutes && <Text style={styles.errorText}>{errors.session_duration_minutes}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Total Sessions <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, errors.total_sessions && styles.inputError, !!editingClass && styles.inputDisabled]}
                  value={formData.total_sessions}
                  editable={!editingClass}
                  onChangeText={(text) => setFormData({ ...formData, total_sessions: text })}
                  keyboardType="numeric"
                />
                {errors.total_sessions && <Text style={styles.errorText}>{errors.total_sessions}</Text>}
              </View>
            </View>
            {!editingClass && (
              <Text style={styles.helpText}>
                The session calendar (one occurrence per week, skipping closure days) is generated automatically when the class is created.
              </Text>
            )}

            <Text style={styles.sectionLabel}>Capacity & Pricing (GL-08)</Text>
            <View style={styles.formRow}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Min Students <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, errors.min_students && styles.inputError]}
                  value={formData.min_students}
                  onChangeText={(text) => setFormData({ ...formData, min_students: text })}
                  keyboardType="numeric"
                />
                {errors.min_students && <Text style={styles.errorText}>{errors.min_students}</Text>}
              </View>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Max Students <Text style={styles.required}>*</Text></Text>
                <TextInput
                  style={[styles.input, errors.max_students && styles.inputError]}
                  value={formData.max_students}
                  onChangeText={(text) => setFormData({ ...formData, max_students: text })}
                  keyboardType="numeric"
                />
                {errors.max_students && <Text style={styles.errorText}>{errors.max_students}</Text>}
              </View>
            </View>
            <Text style={styles.helpText}>Below the minimum, this effectively functions as a private lesson; the hard cap is 12 (GL-08).</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Price ($ for full 10-lesson package)</Text>
              <TextInput
                style={[styles.input, errors.price && styles.inputError]}
                value={formData.price}
                onChangeText={(text) => setFormData({ ...formData, price: text })}
                placeholder="Enter package price"
                keyboardType="decimal-pad"
              />
              {errors.price && <Text style={styles.errorText}>{errors.price}</Text>}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Status</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Status',
                  STATUS_OPTIONS.map((s) => ({ label: statusLabel(s), value: s })),
                  formData.status,
                  (value) => setFormData({ ...formData, status: value })
                )}
              >
                <Text style={styles.pickerButtonText}>{statusLabel(formData.status)}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setModalVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
              <Text style={styles.saveButtonText}>{editingClass ? 'Update' : 'Create & Generate Calendar'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderConfirmMoveModal = () => {
    const { visible, fromName, toDay, toTime12, toName, enrolledCount, onConfirm } = confirmMoveModal;
    return (
      <Modal visible={visible} animationType="fade" transparent onRequestClose={() => setConfirmMoveModal(emptyConfirmMove)}>
        <View style={styles.modalOverlay}>
          <View style={styles.confirmMoveCard}>
            <View style={styles.confirmMoveIconWrap}>
              <Ionicons name="swap-horizontal" size={34} color="#7AC143" />
            </View>

            <Text style={styles.confirmMoveTitle}>Move This Class?</Text>
            <Text style={styles.confirmMoveFromName} numberOfLines={2}>{fromName}</Text>

            <View style={styles.confirmMoveArrow}>
              <Ionicons name="arrow-down" size={20} color="#cbd5e1" />
            </View>

            <View style={styles.confirmMoveInfoBox}>
              <View style={styles.confirmMoveInfoRow}>
                <Ionicons name="calendar-outline" size={16} color="#0284c7" />
                <Text style={styles.confirmMoveInfoText}>{toDay} · {toTime12}</Text>
              </View>
              {!!toName && (
                <View style={[styles.confirmMoveInfoRow, { marginTop: 10 }]}>
                  <Ionicons name="pencil-outline" size={16} color="#7c3aed" />
                  <Text style={[styles.confirmMoveInfoText, { color: '#7c3aed' }]}>Renamed to "{toName}"</Text>
                </View>
              )}
              {enrolledCount > 0 && (
                <View style={[styles.confirmMoveInfoRow, { marginTop: 10 }]}>
                  <Ionicons name="mail-outline" size={16} color="#0284c7" />
                  <Text style={styles.confirmMoveInfoText}>
                    {enrolledCount} enrolled {enrolledCount === 1 ? 'family' : 'families'} will receive an updated calendar invite
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.confirmMoveNote}>
              The session calendar will be regenerated for the new day and time.
            </Text>

            <View style={styles.confirmMoveButtons}>
              <TouchableOpacity style={styles.confirmMoveCancelBtn} onPress={() => setConfirmMoveModal(emptyConfirmMove)}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmMoveConfirmBtn, rescheduling && { opacity: 0.6 }]}
                onPress={onConfirm}
                disabled={rescheduling}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                <Text style={[styles.saveButtonText, { marginLeft: 6 }]}>
                  {rescheduling ? 'Moving…' : 'Move Class'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderInstructorConflictModal = () => {
    if (!conflictModal) return null;
    const { instructorId, instructorName, dayOfWeek, startTime, unavailableDates, totalRequested, alternatives } = conflictModal;
    const shownDates = unavailableDates.slice(0, 6);
    const moreCount = unavailableDates.length - shownDates.length;

    const pickDifferentInstructor = () => {
      setConflictModal(null);
      pickFromList(
        'Select Instructor',
        [{ label: 'Unassigned (placeholder)', value: '' }].concat(
          eligibleInstructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) }))
        ),
        instructorId,
        onInstructorChange
      );
    };

    const changeTimeInstead = () => {
      setConflictModal(null);
      pickFromList('Select Start Time', HOUR_OPTIONS, startTime, onStartTimeChange);
    };

    const firstName = (instructorName || '').split(' ')[0] || 'this instructor';
    // "Any Instructor" is a generic placeholder row used by the private-lesson
    // booking flow (assignable to any subject) — not a real person admins can
    // pick here, so it's filtered out of the suggestions list.
    const realAlternatives = alternatives.filter(
      (a) => (a.name || '').trim().toLowerCase() !== 'any instructor'
    );

    return (
      <Modal visible animationType="fade" transparent onRequestClose={() => setConflictModal(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.conflictCard}>
            <View style={styles.conflictIconWrap}>
              <Ionicons name="alert-circle" size={34} color="#d97706" />
            </View>

            <Text style={styles.confirmMoveTitle}>Availability Conflict</Text>
            <Text style={styles.conflictSubtitle}>
              <Text style={{ fontWeight: '700' }}>{instructorName}</Text> isn't marked available on{' '}
              {dayOfWeek}s at {formatTime12(startTime)}
            </Text>

            <View style={styles.conflictCountBadge}>
              <Text style={styles.conflictCountText}>
                {unavailableDates.length} of {totalRequested} sessions conflict
              </Text>
            </View>

            <ScrollView style={styles.conflictDatesScroll}>
              <View style={styles.conflictDatesWrap}>
                {shownDates.map((d) => (
                  <View key={d} style={styles.conflictDateChip}>
                    <Ionicons name="calendar-outline" size={13} color="#92400e" />
                    <Text style={styles.conflictDateChipText}>{formatShortDate(d)}</Text>
                  </View>
                ))}
                {moreCount > 0 && (
                  <View style={[styles.conflictDateChip, styles.conflictDateChipMore]}>
                    <Text style={styles.conflictDateChipText}>+{moreCount} more</Text>
                  </View>
                )}
              </View>
            </ScrollView>

            {realAlternatives.length > 0 && (
              <View style={styles.conflictAltBox}>
                <Text style={styles.conflictAltHeader}>Instructors with availability</Text>
                {realAlternatives.slice(0, 3).map((a, idx) => {
                  const pct = a.coverage_percent != null
                    ? Math.round(a.coverage_percent)
                    : Math.round((a.available_count / Math.max(a.total_requested, 1)) * 100);
                  return (
                    <View key={a.name} style={[styles.conflictAltRow, idx === 0 && { borderTopWidth: 0 }]}>
                      <View style={styles.conflictAltNameWrap}>
                        <Ionicons name="person-circle-outline" size={18} color="#0284c7" />
                        <Text style={styles.conflictAltName} numberOfLines={1}>{a.name}</Text>
                      </View>
                      <View style={[styles.conflictAltCoverageBadge, pct === 100 && styles.conflictAltCoverageBadgeFull]}>
                        <Text style={[styles.conflictAltCoverageText, pct === 100 && styles.conflictAltCoverageTextFull]}>
                          {a.available_count}/{a.total_requested} · {pct}%
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.confirmMoveButtons}>
              <TouchableOpacity style={styles.confirmMoveCancelBtn} onPress={() => setConflictModal(null)}>
                <Text style={styles.cancelButtonText}>Use Anyway</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmMoveConfirmBtn, { backgroundColor: '#0284c7', shadowColor: '#0284c7' }]} onPress={pickDifferentInstructor}>
                <Ionicons name="people-outline" size={18} color="#fff" />
                <Text style={[styles.saveButtonText, { marginLeft: 6 }]}>Pick Different Instructor</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.conflictTimeLink} onPress={changeTimeInstead}>
              <Ionicons name="time-outline" size={15} color="#0284c7" />
              <Text style={styles.conflictTimeLinkText}>
                Keep {firstName} — try a different start time instead
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  const renderRescheduleModal = () => (
    <Modal visible={rescheduleModalVisible} animationType="fade" transparent onRequestClose={() => setRescheduleModalVisible(false)}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxHeight: '70%' }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Move Class</Text>
            <TouchableOpacity onPress={() => setRescheduleModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <Text style={styles.rescheduleClassName}>{rescheduleTarget?.name}</Text>
            <Text style={styles.rescheduleCurrentSchedule}>
              Currently meets {rescheduleTarget?.day_of_week}s at {formatTime12(String(rescheduleTarget?.start_time || '').slice(0, 5))}
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>New Day <Text style={styles.required}>*</Text></Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Day',
                  DAYS_OF_WEEK.map((d) => ({ label: d, value: d })),
                  rescheduleDay,
                  onRescheduleDayChange
                )}
              >
                <Text style={styles.pickerButtonText}>{rescheduleDay}</Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>New Start Time <Text style={styles.required}>*</Text></Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => pickFromList(
                  'Select Start Time',
                  HOUR_OPTIONS,
                  rescheduleTime,
                  onRescheduleTimeChange
                )}
              >
                <Text style={styles.pickerButtonText}>
                  {rescheduleTime ? formatTime12(rescheduleTime.slice(0, 5)) : 'Select time'}
                </Text>
                <Ionicons name="chevron-down" size={16} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Class Name <Text style={styles.required}>*</Text></Text>
              <TextInput
                style={styles.input}
                value={rescheduleName}
                onChangeText={onRescheduleNameChange}
                placeholder="e.g. Advance Beginner - Saturday 11:00 AM"
                placeholderTextColor="#94a3b8"
              />
              <Text style={styles.helpText}>
                Updates automatically when you change the day or time above.
              </Text>
            </View>

            <Text style={styles.rescheduleNote}>
              Moving a class wipes and regenerates its session calendar for the new day/time, then emails every
              currently-enrolled family an updated calendar invite. Only classes that haven't held a session yet
              can be moved — once a class is underway, cancel and recreate it instead.
            </Text>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setRescheduleModalVisible(false)}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveButton, rescheduling && { opacity: 0.6 }]}
              onPress={submitReschedule}
              disabled={rescheduling}
            >
              <Text style={styles.saveButtonText}>{rescheduling ? 'Moving...' : 'Move Class'}</Text>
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
            <Ionicons name="library" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>{seasonFilterName ? `Classes — ${seasonFilterName}` : 'Group Class Catalog'}</Text>
            {visibleClasses.length > 0 && (
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountText}>{visibleClasses.length}</Text>
              </View>
            )}
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.viewToggleButton}
              onPress={() => setViewMode(viewMode === 'list' ? 'calendar' : 'list')}
            >
              <Ionicons name={viewMode === 'list' ? 'calendar-outline' : 'list-outline'} size={16} color="#0284c7" />
              <Text style={styles.viewToggleButtonText}>{viewMode === 'list' ? 'Calendar View' : 'List View'}</Text>
            </TouchableOpacity>
            {canManageSchedule && (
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
          {loading || !roleLoaded ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color="#0284c7" />
                <Text style={styles.loadingText}>Loading classes...</Text>
              </View>
            </View>
          ) : visibleClasses.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyCard}>
                <Ionicons name="library-outline" size={64} color="#94a3b8" />
                <Text style={styles.emptyText}>No classes yet</Text>
                <Text style={styles.emptySubtext}>
                  {!canManageSchedule
                    ? 'You have no classes assigned to you yet.'
                    : seasons.length === 0
                    ? 'Create a season first, then add classes to it.'
                    : 'Create a class offering — its session calendar is generated automatically.'}
                </Text>
                {canManageSchedule && (
                  <TouchableOpacity
                    style={styles.addFirstButton}
                    onPress={openCreateModal}
                    disabled={seasons.length === 0}
                  >
                    <LinearGradient colors={['#6366f1', '#4f46e5']} style={styles.addFirstButtonGradient}>
                      <Ionicons name="add" size={20} color="#fff" />
                      <Text style={styles.addFirstButtonText}>Create First Class</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : viewMode === 'calendar' ? (
            renderCalendarView()
          ) : isWeb ? (
            <View style={styles.classTableContainer}>
              {renderClassTableHeader()}
              {visibleClasses.map((cls, index) => renderClassCard(cls, index))}
            </View>
          ) : (
            <View>
              {visibleClasses.map(renderClassCard)}
            </View>
          )}
        </ScrollView>

        {renderFormModal()}
        {renderRescheduleModal()}
        {renderConfirmMoveModal()}
        {renderInstructorConflictModal()}

        <ListPickerModal
          visible={!!activePicker}
          title={activePicker?.title}
          options={activePicker?.options || []}
          selectedValue={activePicker?.selectedValue}
          onSelect={(value) => activePicker?.onSelect(value)}
          onClose={() => setActivePicker(null)}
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
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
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
  viewToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  viewToggleButtonText: { fontSize: 13, fontWeight: '700', color: '#0284c7', marginLeft: 6 },
  content: { flex: 1, paddingHorizontal: 20 },
  calendarScroll: { marginTop: 4 },
  calendarGrid: { paddingBottom: 24 },
  calendarRow: { flexDirection: 'row' },
  calendarCell: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  calendarCornerCell: { width: 96, height: 50 },
  calendarHeaderCell: {
    width: 230,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  calendarHeaderText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  calendarTimeCell: {
    width: 96,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  calendarTimeText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  calendarBodyCell: {
    width: 230,
    minHeight: 96,
    padding: 6,
    gap: 6,
  },
  calendarBodyCellDragOver: {
    backgroundColor: '#e0f2fe',
    borderColor: '#0284c7',
    borderWidth: 2,
  },
  calendarChip: {
    backgroundColor: '#f0fdf4',
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  calendarChipTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a', lineHeight: 16 },
  calendarChipSub: { fontSize: 10, color: '#64748b', marginTop: 3 },
  draggingChip: { opacity: 0.4 },
  chipStatusBadge: {
    position: 'absolute',
    top: -7,
    right: -6,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    zIndex: 1,
  },
  chipStatusBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.3,
  },
  chipTitleCancelled: {
    textDecorationLine: 'line-through',
  },
  calendarLayout: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginRight: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  classTray: {
    width: 220,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginTop: 4,
    maxHeight: 640,
  },
  classTrayTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  classTraySubtitle: { fontSize: 11, color: '#94a3b8', marginTop: 4, lineHeight: 16, marginBottom: 10 },
  classTrayList: { maxHeight: 560 },
  trayChip: {
    backgroundColor: '#f8fafc',
    borderLeftWidth: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  trayChipTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a', lineHeight: 16 },
  trayChipSub: { fontSize: 10, color: '#64748b', marginTop: 3 },
  classTableContainer: {
    marginBottom: 16,
  },
  classTableHeader: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  classTableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  classRowCard: {
    flexDirection: 'row',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eef2f6',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  classRowAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  classTableRow: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    alignItems: 'center',
  },
  classTableRowAlt: {},
  rowInfoLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 },
  tableRowText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 2,
  },
  tableRowSub: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 1,
  },
  instructorAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructorAvatarPlaceholder: { backgroundColor: '#cbd5e1' },
  instructorAvatarText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  placeholderPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff7ed',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginTop: 2,
  },
  placeholderPillText: { fontSize: 10, fontWeight: '700', color: '#c2410c' },
  enrollmentBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#f1f5f9',
    marginVertical: 5,
    overflow: 'hidden',
  },
  enrollmentBarFill: { height: '100%', borderRadius: 3 },
  classCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    paddingLeft: 22,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#eef2f6',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  className: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  classSubject: { fontSize: 12, color: '#0284c7', fontWeight: '600' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusBadgeDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  classDetailsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 6 },
  classDetailText: { fontSize: 12, color: '#475569' },
  classPrice: { fontSize: 14, fontWeight: '700', color: '#16a34a', marginTop: 4 },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    marginTop: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  actionButtonRoster: { backgroundColor: '#f0fdf4' },
  actionButtonSessions: { backgroundColor: '#eff6ff' },
  actionButtonMove: { backgroundColor: '#faf5ff' },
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
    width: '92%',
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
  modalBody: { padding: 20, maxHeight: 520 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#0284c7', marginTop: 6, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  inputGroup: { marginBottom: 18 },
  formRow: { flexDirection: 'row', justifyContent: 'space-between' },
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
  inputDisabled: { backgroundColor: '#f1f5f9', color: '#94a3b8' },
  textArea: { height: 80, textAlignVertical: 'top' },
  errorText: { color: '#f44336', fontSize: 13, marginTop: 5 },
  helpText: { fontSize: 12, color: '#64748b', marginTop: 6, lineHeight: 16 },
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
  pickerDisabled: { backgroundColor: '#f1f5f9' },
  rescheduleClassName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  rescheduleCurrentSchedule: { fontSize: 13, color: '#64748b', marginTop: 4, marginBottom: 18 },
  rescheduleNote: { fontSize: 12, color: '#94a3b8', marginTop: 4, lineHeight: 18 },
  pickerButtonText: { fontSize: 15, color: '#0f172a', flex: 1 },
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
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  saveButtonText: { fontSize: 15, color: '#fff', fontWeight: '700' },

  // Confirm-move modal
  confirmMoveCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    width: '90%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 28,
    elevation: 14,
  },
  confirmMoveIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#f0fdf4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
    borderWidth: 2,
    borderColor: '#bbf7d0',
  },
  confirmMoveTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 6,
  },
  confirmMoveFromName: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 2,
    paddingHorizontal: 8,
  },
  confirmMoveArrow: {
    marginVertical: 10,
    alignItems: 'center',
  },
  confirmMoveInfoBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  confirmMoveInfoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  confirmMoveInfoText: {
    fontSize: 14,
    color: '#0284c7',
    marginLeft: 8,
    flex: 1,
    lineHeight: 20,
    fontWeight: '600',
  },
  confirmMoveNote: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 22,
    paddingHorizontal: 4,
  },
  confirmMoveButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  confirmMoveCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(128,128,128,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.2)',
  },
  confirmMoveConfirmBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#7AC143',
    shadowColor: '#7AC143',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  conflictCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    width: '90%',
    maxWidth: 440,
    maxHeight: '85%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 28,
    elevation: 14,
  },
  conflictIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
    borderWidth: 2,
    borderColor: '#fde68a',
  },
  conflictSubtitle: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  conflictCountBadge: {
    backgroundColor: '#fef3c7',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  conflictCountText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400e',
  },
  conflictDatesScroll: {
    maxHeight: 110,
    width: '100%',
    marginBottom: 14,
  },
  conflictDatesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  conflictDateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 5,
  },
  conflictDateChipMore: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  conflictDateChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400e',
  },
  conflictAltBox: {
    backgroundColor: '#f0f9ff',
    borderRadius: 16,
    padding: 14,
    width: '100%',
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 18,
  },
  conflictAltHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  conflictAltRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: '#e0f2fe',
  },
  conflictAltNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    gap: 6,
  },
  conflictAltName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
  conflictAltCoverageBadge: {
    backgroundColor: '#e0f2fe',
    borderRadius: 10,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  conflictAltCoverageBadgeFull: {
    backgroundColor: '#dcfce7',
  },
  conflictAltCoverageText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284c7',
  },
  conflictAltCoverageTextFull: {
    color: '#15803d',
  },
  conflictTimeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 6,
  },
  conflictTimeLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284c7',
    textDecorationLine: 'underline',
  },
});

export default GroupClassCatalogScreen;
