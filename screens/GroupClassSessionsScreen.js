import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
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

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

// Hourly slots 8 AM – 9 PM shown in the makeup session time dropdown
const HOUR_OPTIONS = Array.from({ length: 14 }, (_, i) => {
  const hour = 8 + i;
  const hhmm = `${String(hour).padStart(2, '0')}:00`;
  return { label: formatTime12(hhmm), value: hhmm };
});

// GroupClassSessionsScreen — Phase 2, Stage 6 (GL-09, GL-16/17, GL-20, GL-22/23).
// Entirely new, group-lesson-specific admin screen: the per-session view of
// one group_classes row — substitute instructor assignment, agenda/instructor
// notes, and cancel/makeup, all wired to the Phase 2
// /admin/group-lessons/sessions/... and .../makeup-session routes. Talks ONLY
// to those isolated endpoints; the instructor roster it reads for the
// substitute picker is the same shared, read-only /admin/instructors list
// Private Lessons and GroupClassRosterScreen already use — never written to here.

const SESSION_STATUS_COLORS = {
  scheduled: '#0284c7',
  completed: '#4CAF50',
  cancelled: '#f44336',
  rescheduled: '#FF9800',
};

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const isWeb = Platform.OS === 'web';

const emptyCancelModal = { visible: false, session: null, reason: '', makeupSessionId: '' };
const emptyMakeupModal = { visible: false, fromSession: null, sessionDate: '', startTime: '', instructorId: null };

const GroupClassSessionsScreen = ({ navigation, route }) => {
  const classId = route?.params?.classId;
  const classNameParam = route?.params?.className;

  const [classInfo, setClassInfo] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // ----- Role gating -----
  // Only admins (admin_user='Y') may assign substitute instructors. Non-admin
  // staff/instructors viewing their own class's sessions get a read-only
  // Substitute column — same /users/<id>/permissions check
  // GroupClassCatalogScreen uses for its own admin-only actions.
  const [isAdmin, setIsAdmin] = useState(false);
  const [myInstructorId, setMyInstructorId] = useState(null);

  const [expandedNotesId, setExpandedNotesId] = useState(null);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savingNotesId, setSavingNotesId] = useState(null);

  const [substitutePickerSession, setSubstitutePickerSession] = useState(null);
  const [confirmSubstituteModal, setConfirmSubstituteModal] = useState(null);
  const [assigningSubstituteId, setAssigningSubstituteId] = useState(null);
  const [substituteConflictModal, setSubstituteConflictModal] = useState(null);

  const [cancelModal, setCancelModal] = useState(emptyCancelModal);
  const [cancelling, setCancelling] = useState(false);
  const [makeupLinkPickerVisible, setMakeupLinkPickerVisible] = useState(false);

  const [makeupModal, setMakeupModal] = useState(emptyMakeupModal);
  const [creatingMakeup, setCreatingMakeup] = useState(false);
  const [makeupInstructorPickerVisible, setMakeupInstructorPickerVisible] = useState(false);
  const [makeupDatePickerVisible, setMakeupDatePickerVisible] = useState(false);
  const [makeupTimePickerVisible, setMakeupTimePickerVisible] = useState(false);

  useEffect(() => {
    loadAll();
    loadRole();
  }, [classId]);

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([loadClassInfo(), loadInstructors()]);
    setLoading(false);
  };

  // admin_user='Y' on the Users row => full access, including assigning
  // substitute instructors. Everyone else (instructors/staff) gets a
  // read-only view of the Substitute column, and their own per-session
  // actions are further scoped by myInstructorId (see canManageSession).
  const loadRole = async () => {
    try {
      const userId = await AsyncStorage.getItem('users_id');
      if (!userId) return;
      const response = await authFetch(`/users/${userId}/permissions`);
      if (response.ok) {
        const data = await response.json();
        const adminStatus = !!data?.permissions?.is_admin;
        setIsAdmin(adminStatus);
        if (!adminStatus) {
          const statusResponse = await authFetch(`/admin/check-instructor-status/${userId}`);
          if (statusResponse.ok) {
            const statusData = await statusResponse.json();
            if (statusData.is_instructor && statusData.instructor_id != null) {
              setMyInstructorId(statusData.instructor_id);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error loading role for sessions screen:', error);
    }
  };

  // Non-admins manage sessions for: (a) classes they lead (every session), or
  // (b) sessions where they've been assigned as substitute/makeup instructor
  // (just that session). Everything else is read-only — e.g. a one-session
  // substitute can't cancel or edit notes on the lead instructor's other sessions.
  const canManageSession = (session) => {
    if (isAdmin) return true;
    if (myInstructorId == null) return false;
    if (classInfo?.instructor_id === myInstructorId) return true;
    return session.instructor_id === myInstructorId;
  };

  // Whole-class actions (e.g. creating a brand-new unlinked makeup session)
  // are limited to admins and the class's own lead instructor.
  const canManageClass = isAdmin || (myInstructorId != null && classInfo?.instructor_id === myInstructorId);

  // A one-session substitute should only see the session(s) they're assigned
  // to — not the lead instructor's whole roster. Admins and the lead
  // instructor still see every session for the class.
  const visibleSessions = useMemo(
    () => sessions.filter((s) => canManageSession(s)),
    [sessions, isAdmin, myInstructorId, classInfo]
  );

  const loadClassInfo = async () => {
    if (!classId) return;
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}`);
      if (response.ok) {
        const data = await response.json();
        setClassInfo(data.class || null);
        setSessions((data.class && data.class.sessions) || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load class sessions');
      }
    } catch (error) {
      console.error('Error loading group class sessions:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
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
      console.error('Error loading instructors for sessions screen:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  // ---- Inline notes (PUT /admin/group-lessons/sessions/<id>/notes) -------
  const toggleNotes = async (session) => {
    const id = session.session_id;
    if (expandedNotesId === id) {
      setExpandedNotesId(null);
      return;
    }
    setExpandedNotesId(id);
    if (!noteDrafts[id]?.loaded) {
      try {
        const response = await authFetch(`/admin/group-lessons/sessions/${id}/notes`);
        if (response.ok) {
          const data = await response.json();
          setNoteDrafts((d) => ({
            ...d,
            [id]: {
              agenda_covered: data.agenda_covered || '',
              instructor_notes: data.instructor_notes || '',
              loaded: true,
            },
          }));
        }
      } catch (error) {
        console.error('Error loading group session notes:', error);
      }
    }
  };

  const updateNoteDraft = (sessionId, field, value) => {
    setNoteDrafts((d) => ({ ...d, [sessionId]: { ...(d[sessionId] || {}), [field]: value } }));
  };

  const saveNotes = async (session) => {
    const id = session.session_id;
    const draft = noteDrafts[id] || {};
    setSavingNotesId(id);
    try {
      const response = await authFetch(`/admin/group-lessons/sessions/${id}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agenda_covered: draft.agenda_covered || '',
          instructor_notes: draft.instructor_notes || '',
        }),
      });
      if (response.ok) {
        WebCompatibleAlert.alert('Saved', `Notes for session #${session.session_number} updated — substitutes can pick up right where the lead left off.`);
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to save notes');
      }
    } catch (error) {
      console.error('Error saving group session notes:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setSavingNotesId(null);
    }
  };

  // ---- Substitute instructor (PUT .../sessions/<id>/instructor) ----------
  const openSubstitutePicker = (session) => setSubstitutePickerSession(session);

  // Picker selection only stages the change — confirm before it goes out to the roster
  const confirmAssignSubstitute = (value) => {
    const session = substitutePickerSession;
    if (!session) return;
    const instructorId = value === '' ? null : Number(value);
    const instructor = instructorId ? instructors.find((i) => i.instructor_id === instructorId) : null;
    setSubstitutePickerSession(null);
    setConfirmSubstituteModal({ instructorId, instructor, session });
  };

  const renderConfirmSubstituteModal = () => {
    if (!confirmSubstituteModal) return null;
    const { instructorId, instructor, session } = confirmSubstituteModal;
    const isAssigning = !!instructorId;
    const instructorName = instructor ? `${instructor.first_name} ${instructor.last_name}` : null;
    return (
      <Modal
        visible={!!confirmSubstituteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmSubstituteModal(null)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalCard}>
            <View style={[styles.confirmModalIconWrap, { backgroundColor: isAssigning ? '#f0fdf4' : '#fff7ed' }]}>
              <Ionicons name={isAssigning ? 'swap-horizontal' : 'person-remove-outline'} size={32} color={isAssigning ? '#16a34a' : '#f59e0b'} />
            </View>
            <Text style={styles.confirmModalTitle}>
              {isAssigning ? 'Assign Substitute?' : 'Clear Substitute?'}
            </Text>
            <View style={styles.confirmModalInfoBox}>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="person-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>
                  {isAssigning ? instructorName : 'Revert to lead instructor'}
                </Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="calendar-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>
                  Session #{session.session_number} · {session.session_date}
                </Text>
              </View>
            </View>
            <Text style={styles.confirmModalNote}>
              The enrolled roster will be notified by email.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => setConfirmSubstituteModal(null)}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: isAssigning ? '#16a34a' : '#f59e0b' }]}
                onPress={() => { setConfirmSubstituteModal(null); assignSubstitute(instructorId, session); }}
              >
                <Ionicons name="checkmark" size={16} color="#fff" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>
                  {isAssigning ? 'Assign' : 'Clear'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderSubstituteConflictModal = () => {
    if (!substituteConflictModal) return null;
    const { instructorId, instructorName, session, unavailableDates, alternatives } = substituteConflictModal;
    const realAlternatives = alternatives.filter(
      (a) => (a.name || '').trim().toLowerCase() !== 'any instructor'
    );

    const pickDifferentInstructor = () => {
      setSubstituteConflictModal(null);
      openSubstitutePicker(session);
    };

    return (
      <Modal
        visible={!!substituteConflictModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSubstituteConflictModal(null)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.conflictCard}>
            <View style={styles.conflictIconWrap}>
              <Ionicons name="alert-circle" size={34} color="#d97706" />
            </View>
            <Text style={styles.confirmModalTitle}>Availability Conflict</Text>
            <Text style={styles.conflictSubtitle}>
              <Text style={{ fontWeight: '700' }}>{instructorName}</Text> isn't marked available for session #{session.session_number} on{' '}
              {formatPrettyDate(unavailableDates[0] || session.session_date)} at {formatTime12(String(session.start_time).slice(0, 5))}.
            </Text>

            {realAlternatives.length > 0 && (
              <View style={styles.conflictAltBox}>
                <Text style={styles.conflictAltHeader}>Instructors with availability</Text>
                {realAlternatives.slice(0, 3).map((a, idx) => (
                  <View key={a.name} style={[styles.conflictAltRow, idx === 0 && { borderTopWidth: 0 }]}>
                    <View style={styles.conflictAltNameWrap}>
                      <Ionicons name="person-circle-outline" size={18} color="#0284c7" />
                      <Text style={styles.conflictAltName} numberOfLines={1}>{a.name}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => { setSubstituteConflictModal(null); assignSubstitute(instructorId, session, true); }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Assign Anyway</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: '#0284c7' }]}
                onPress={pickDifferentInstructor}
              >
                <Ionicons name="people-outline" size={18} color="#fff" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>Pick Different Instructor</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const assignSubstitute = async (instructorId, session, force = false) => {
    if (!session) return;
    setAssigningSubstituteId(session.session_id);
    try {
      const response = await authFetch(`/admin/group-lessons/sessions/${session.session_id}/instructor`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructor_id: instructorId, force }),
      });
      if (response.ok) {
        // Update the row immediately — the follow-up loadClassInfo() reconciles
        // with the server in the background, but window.alert() blocks the JS
        // thread on web until dismissed, so don't make the user wait on it too.
        const newInstructor = instructorId ? instructors.find((i) => i.instructor_id === instructorId) : null;
        const effectiveName = newInstructor
          ? `${newInstructor.first_name} ${newInstructor.last_name}`
          : classInfo?.instructor_name;
        setSessions((prev) => prev.map((s) => (
          s.session_id === session.session_id
            ? {
                ...s,
                instructor_id: instructorId,
                is_substitute: !!instructorId && instructorId !== classInfo?.instructor_id,
                effective_instructor_name: effectiveName,
              }
            : s
        )));
        WebCompatibleAlert.alert(
          'Success',
          instructorId
            ? `Substitute assigned for session #${session.session_number} — the enrolled roster has been notified by email.`
            : `Substitute cleared for session #${session.session_number} — it reverts to the lead instructor.`
        );
        loadClassInfo();
      } else {
        const errorData = await response.json();
        if (errorData.error === 'instructor_schedule_conflict') {
          const instructor = instructors.find((i) => i.instructor_id === instructorId);
          setSubstituteConflictModal({
            instructorId,
            instructorName: instructor ? `${instructor.first_name} ${instructor.last_name}` : 'This instructor',
            session,
            unavailableDates: errorData.unavailable_dates || [],
            alternatives: errorData.alternative_instructors || [],
          });
        } else {
          WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to assign substitute instructor');
        }
      }
    } catch (error) {
      console.error('Error assigning substitute instructor:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setAssigningSubstituteId(null);
    }
  };

  // ---- Cancel session (PUT .../sessions/<id>/cancel) ----------------------
  const openCancelModal = (session) => setCancelModal({ ...emptyCancelModal, visible: true, session });
  const closeCancelModal = () => setCancelModal(emptyCancelModal);

  const submitCancel = async () => {
    const { session, reason, makeupSessionId } = cancelModal;
    if (!session) return;
    if (!reason.trim()) {
      WebCompatibleAlert.alert('Reason required', 'Please enter a reason for cancelling this session — it goes out in the notice to the roster.');
      return;
    }
    setCancelling(true);
    try {
      const response = await authFetch(`/admin/group-lessons/sessions/${session.session_id}/cancel`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: reason.trim(),
          makeup_session_id: makeupSessionId ? Number(makeupSessionId) : null,
        }),
      });
      if (response.ok) {
        WebCompatibleAlert.alert('Session Cancelled', `Session #${session.session_number} has been cancelled and the roster notified by email.`);
        closeCancelModal();
        await loadClassInfo();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to cancel session');
      }
    } catch (error) {
      console.error('Error cancelling group session:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setCancelling(false);
    }
  };

  // ---- Makeup session (POST .../classes/<id>/makeup-session) -------------
  const openMakeupModal = (fromSession = null) => setMakeupModal({ ...emptyMakeupModal, visible: true, fromSession });
  const closeMakeupModal = () => setMakeupModal(emptyMakeupModal);

  const submitMakeup = async () => {
    const { fromSession, sessionDate, startTime, instructorId } = makeupModal;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate.trim())) {
      WebCompatibleAlert.alert('Invalid date', 'Enter the makeup session date as YYYY-MM-DD.');
      return;
    }
    if (!/^\d{1,2}:\d{2}$/.test(startTime.trim())) {
      WebCompatibleAlert.alert('Invalid time', 'Enter the start time as HH:MM (24-hour).');
      return;
    }
    setCreatingMakeup(true);
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}/makeup-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_date: sessionDate.trim(),
          start_time: startTime.trim(),
          instructor_id: instructorId,
          link_from_session_id: fromSession ? fromSession.session_id : null,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        WebCompatibleAlert.alert(
          'Makeup Session Created',
          `Session #${data.session_number} scheduled for ${sessionDate.trim()} at ${startTime.trim()}` +
            (fromSession ? ` and linked as the makeup for session #${fromSession.session_number}.` : '.')
        );
        closeMakeupModal();
        await loadClassInfo();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to create makeup session');
      }
    } catch (error) {
      console.error('Error creating makeup session:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setCreatingMakeup(false);
    }
  };

  // ---- Derived picker option lists ---------------------------------------
  // Substitutes (and makeup-session instructors) must hold a specialty in this
  // class's subject — same rule the backend enforces on PUT .../instructor.
  const eligibleInstructors = useMemo(() => {
    const subjectName = classInfo?.subject_name;
    if (!subjectName) return instructors;
    return instructors.filter((i) =>
      (i.specialty_names || '')
        .split(',')
        .map((n) => n.trim().toLowerCase())
        .includes(subjectName.toLowerCase())
    );
  }, [instructors, classInfo]);

  const instructorPickerOptions = [{ label: 'Unassigned (revert to lead instructor)', value: '' }]
    .concat(eligibleInstructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) })));

  // Only genuine makeup slots (session_number beyond the class's original
  // total_sessions run, created via "Schedule Makeup") are valid link
  // targets — regular weekly sessions are already occupying their own slot
  // and can't double as a makeup for a different cancelled session.
  const makeupCandidateOptions = [{ label: 'No linked makeup', value: '' }]
    .concat(
      sessions
        .filter((s) =>
          s.session_id !== cancelModal.session?.session_id
          && s.status === 'scheduled'
          && s.session_number > (classInfo?.total_sessions || 10)
        )
        .map((s) => ({
          label: `#${s.session_number} — ${s.session_date} at ${s.start_time}`,
          value: String(s.session_id),
        }))
    );

  // ---- Shared pieces (reused by both the card list and the web table) ----
  const renderSessionActions = (session, { isCancelled, isExpanded, assigningThis, linkedMakeup, canManage }) => (
    <View style={styles.sessionActions}>
      {canManage && (
        <TouchableOpacity style={styles.actionButton} onPress={() => toggleNotes(session)}>
          <Ionicons name={isExpanded ? 'chevron-up' : 'document-text-outline'} size={15} color="#0284c7" />
          <Text style={[styles.actionButtonText, { color: '#0284c7' }]}>Notes</Text>
        </TouchableOpacity>
      )}
      {!isCancelled && canManage && (
        <>
          {isAdmin && (
            <TouchableOpacity
              style={[styles.actionButton, assigningThis && styles.actionButtonDisabled]}
              onPress={() => openSubstitutePicker(session)}
              disabled={assigningThis}
            >
              <Ionicons name="people-outline" size={15} color="#7AC143" />
              <Text style={[styles.actionButtonText, { color: '#7AC143' }]}>Substitute</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.actionButton} onPress={() => openCancelModal(session)}>
            <Ionicons name="close-circle-outline" size={15} color="#f44336" />
            <Text style={[styles.actionButtonText, { color: '#f44336' }]}>Cancel</Text>
          </TouchableOpacity>
        </>
      )}
      {isCancelled && !linkedMakeup && canManage && (
        <TouchableOpacity style={styles.actionButton} onPress={() => openMakeupModal(session)}>
          <Ionicons name="calendar-outline" size={15} color="#FF9800" />
          <Text style={[styles.actionButtonText, { color: '#FF9800' }]}>Schedule Makeup</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const renderNotesPanel = (session) => {
    const draft = noteDrafts[session.session_id] || { agenda_covered: '', instructor_notes: '' };
    const savingNotes = savingNotesId === session.session_id;
    return (
      <View style={styles.notesPanel}>
        <Text style={styles.notesLabel}>Agenda Covered</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={draft.agenda_covered}
          onChangeText={(text) => updateNoteDraft(session.session_id, 'agenda_covered', text)}
          placeholder="What this session covered..."
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
        <Text style={[styles.notesLabel, { marginTop: 12 }]}>Instructor Notes</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={draft.instructor_notes}
          onChangeText={(text) => updateNoteDraft(session.session_id, 'instructor_notes', text)}
          placeholder="Notes for the next instructor (e.g. a substitute) to pick up where this one left off..."
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
        <TouchableOpacity
          style={[styles.saveNotesButton, savingNotes && styles.actionButtonDisabled]}
          onPress={() => saveNotes(session)}
          disabled={savingNotes}
        >
          <Ionicons name="save-outline" size={16} color="#fff" />
          <Text style={styles.saveNotesButtonText}>{savingNotes ? 'Saving...' : 'Save Notes'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderSessionCard = (session) => {
    const statusColor = SESSION_STATUS_COLORS[session.status] || '#94a3b8';
    const linkedMakeup = session.reschedule_to_session_id
      ? sessions.find((s) => s.session_id === session.reschedule_to_session_id)
      : null;
    const isExpanded = expandedNotesId === session.session_id;
    const assigningThis = assigningSubstituteId === session.session_id;
    const isCancelled = session.status === 'cancelled';

    return (
      <View key={session.session_id} style={styles.sessionCard}>
        <View style={styles.sessionCardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sessionTitle}>Session #{session.session_number}</Text>
            <Text style={styles.sessionMeta}>{session.session_date} · {session.start_time}–{session.end_time}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: statusColor + '22' }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>{statusLabel(session.status)}</Text>
          </View>
        </View>

        <View style={styles.sessionDetailsRow}>
          <Ionicons name="person-outline" size={14} color="#64748b" />
          <Text style={styles.sessionDetailText}>{session.effective_instructor_name || 'Unassigned'}</Text>
          {session.is_substitute && (
            <View style={[styles.badge, styles.inlineBadge, { backgroundColor: '#0284c722' }]}>
              <Text style={[styles.badgeText, { color: '#0284c7' }]}>Substitute</Text>
            </View>
          )}
        </View>

        {isCancelled && (
          <View style={styles.cancelledBanner}>
            <Ionicons name="alert-circle-outline" size={15} color="#b91c1c" />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.cancelledReason}>{session.cancellation_reason || 'No reason provided'}</Text>
              {linkedMakeup && (
                <Text style={styles.cancelledMakeup}>
                  Makeup: Session #{linkedMakeup.session_number} on {linkedMakeup.session_date} at {linkedMakeup.start_time}
                </Text>
              )}
            </View>
          </View>
        )}

        {!!session.notes && (
          <View style={styles.sessionDetailsRow}>
            <Ionicons name="information-circle-outline" size={14} color="#64748b" />
            <Text style={styles.sessionDetailText} numberOfLines={2}>{session.notes}</Text>
          </View>
        )}

        {renderSessionActions(session, { isCancelled, isExpanded, assigningThis, linkedMakeup, canManage: canManageSession(session) })}

        {isExpanded && renderNotesPanel(session)}
      </View>
    );
  };

  const renderSessionTableHeader = () => (
    <View style={styles.tableHeader}>
      <Text style={[styles.tableHeaderText, { flex: 1.4 }]}>Session</Text>
      <Text style={[styles.tableHeaderText, { flex: 1 }]}>Status</Text>
      <Text style={[styles.tableHeaderText, { flex: 1.8 }]}>Instructor</Text>
      <Text style={[styles.tableHeaderText, { flex: 2.2 }]}>Details</Text>
      <Text style={[styles.tableHeaderText, { flex: 2.4, textAlign: 'right' }]}>Actions</Text>
    </View>
  );

  const renderSessionTableRow = (session, index) => {
    const statusColor = SESSION_STATUS_COLORS[session.status] || '#94a3b8';
    const linkedMakeup = session.reschedule_to_session_id
      ? sessions.find((s) => s.session_id === session.reschedule_to_session_id)
      : null;
    const isExpanded = expandedNotesId === session.session_id;
    const assigningThis = assigningSubstituteId === session.session_id;
    const isCancelled = session.status === 'cancelled';

    return (
      <View key={session.session_id}>
        <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
          <View style={{ flex: 1.4 }}>
            <Text style={styles.tableCell} numberOfLines={1}>Session #{session.session_number}</Text>
            <Text style={styles.tableCellSub} numberOfLines={1}>{session.session_date} · {session.start_time}–{session.end_time}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={[styles.badge, { alignSelf: 'flex-start', backgroundColor: statusColor + '22' }]}>
              <Text style={[styles.badgeText, { color: statusColor }]}>{statusLabel(session.status)}</Text>
            </View>
          </View>
          <View style={{ flex: 1.8 }}>
            <Text style={styles.tableCell} numberOfLines={1}>{session.effective_instructor_name || 'Unassigned'}</Text>
            {session.is_substitute && (
              <View style={[styles.badge, { alignSelf: 'flex-start', marginTop: 4, backgroundColor: '#0284c722' }]}>
                <Text style={[styles.badgeText, { color: '#0284c7' }]}>Substitute</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 2.2 }}>
            {isCancelled ? (
              <>
                <Text style={[styles.tableCell, styles.tableCellSub]} numberOfLines={2}>
                  {session.cancellation_reason || 'No reason provided'}
                </Text>
                {linkedMakeup && (
                  <Text style={styles.tableCellSub} numberOfLines={2}>
                    Makeup: #{linkedMakeup.session_number} — {linkedMakeup.session_date} at {linkedMakeup.start_time}
                  </Text>
                )}
              </>
            ) : (
              <Text style={[styles.tableCell, styles.tableCellSub]} numberOfLines={2}>{session.notes || '—'}</Text>
            )}
          </View>
          <View style={{ flex: 2.4, alignItems: 'flex-end' }}>
            {renderSessionActions(session, { isCancelled, isExpanded, assigningThis, linkedMakeup, canManage: canManageSession(session) })}
          </View>
        </View>
        {isExpanded && <View style={styles.tableNotesPanelWrap}>{renderNotesPanel(session)}</View>}
      </View>
    );
  };

  const className = classInfo?.name || classNameParam || 'Class Sessions';
  const makeupCount = visibleSessions.filter((s) => s.session_number > (classInfo?.total_sessions || 10)).length;

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="calendar" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle} numberOfLines={1}>{className}</Text>
          </View>
          {canManageClass ? (
            <TouchableOpacity style={styles.makeupHeaderButton} onPress={() => openMakeupModal(null)}>
              <Ionicons name="add-circle-outline" size={20} color="#FF9800" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 36, height: 36 }} />
          )}
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {loading ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color="#0284c7" />
                <Text style={styles.loadingText}>Loading sessions...</Text>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{classInfo?.total_sessions || 10}</Text>
                    <Text style={styles.summaryStatLabel}>Regular Sessions</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{makeupCount}</Text>
                    <Text style={styles.summaryStatLabel}>Makeup Sessions</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{visibleSessions.filter((s) => s.status === 'cancelled').length}</Text>
                    <Text style={styles.summaryStatLabel}>Cancelled</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{classInfo?.instructor_name ? '✓' : '—'}</Text>
                    <Text style={styles.summaryStatLabel}>Lead: {classInfo?.instructor_name || 'Unassigned'}</Text>
                  </View>
                </View>
              </View>

              {visibleSessions.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyCard}>
                    <Ionicons name="calendar-outline" size={64} color="#94a3b8" />
                    <Text style={styles.emptyText}>No sessions generated yet</Text>
                    <Text style={styles.emptySubtext}>
                      Sessions are generated when the class is created or rescheduled.
                    </Text>
                  </View>
                </View>
              ) : isWeb ? (
                <View style={styles.tableContainer}>
                  {renderSessionTableHeader()}
                  {visibleSessions.map(renderSessionTableRow)}
                </View>
              ) : (
                visibleSessions.map(renderSessionCard)
              )}
            </>
          )}
        </ScrollView>

        <ListPickerModal
          visible={!!substitutePickerSession}
          title={substitutePickerSession ? `Substitute — Session #${substitutePickerSession.session_number}` : 'Substitute Instructor'}
          options={instructorPickerOptions}
          selectedValue={substitutePickerSession?.instructor_id ? String(substitutePickerSession.instructor_id) : ''}
          onSelect={(value) => confirmAssignSubstitute(value)}
          onClose={() => setSubstitutePickerSession(null)}
        />
        {renderConfirmSubstituteModal()}
        {renderSubstituteConflictModal()}

        {/* ---- Cancel session modal (reason + optional link to makeup) ---- */}
        <Modal visible={cancelModal.visible} animationType="slide" transparent onRequestClose={closeCancelModal}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Cancel Session {cancelModal.session ? `#${cancelModal.session.session_number}` : ''}
                </Text>
                <TouchableOpacity onPress={closeCancelModal}>
                  <Ionicons name="close" size={24} color="#cbd5e1" />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.modalBody}>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Reason <Text style={styles.required}>*</Text></Text>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={cancelModal.reason}
                    onChangeText={(text) => setCancelModal((m) => ({ ...m, reason: text }))}
                    placeholder="e.g. Instructor unavailable, facility closure..."
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                  />
                  <Text style={styles.helpText}>This reason is included in the cancellation email sent to the enrolled roster.</Text>
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Link to Existing Makeup Session</Text>
                  <TouchableOpacity style={styles.pickerButton} onPress={() => setMakeupLinkPickerVisible(true)}>
                    <Text style={styles.pickerButtonText}>
                      {cancelModal.makeupSessionId
                        ? makeupCandidateOptions.find((o) => o.value === cancelModal.makeupSessionId)?.label
                        : 'No linked makeup'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#666" />
                  </TouchableOpacity>
                  <Text style={styles.helpText}>Optional — or leave blank and create a new makeup session afterward.</Text>
                </View>
              </ScrollView>
              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeCancelModal}>
                  <Text style={styles.cancelButtonText}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.destructiveButton, cancelling && styles.actionButtonDisabled]}
                  onPress={submitCancel}
                  disabled={cancelling}
                >
                  <Text style={styles.saveButtonText}>{cancelling ? 'Cancelling...' : 'Cancel Session'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <ListPickerModal
          visible={makeupLinkPickerVisible}
          title="Link to Existing Makeup Session"
          options={makeupCandidateOptions}
          selectedValue={cancelModal.makeupSessionId}
          onSelect={(value) => setCancelModal((m) => ({ ...m, makeupSessionId: value }))}
          onClose={() => setMakeupLinkPickerVisible(false)}
        />

        {/* ---- Create makeup session modal ---- */}
        <Modal visible={makeupModal.visible} animationType="slide" transparent onRequestClose={closeMakeupModal}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {makeupModal.fromSession ? `Makeup for Session #${makeupModal.fromSession.session_number}` : 'New Makeup Session'}
                </Text>
                <TouchableOpacity onPress={closeMakeupModal}>
                  <Ionicons name="close" size={24} color="#cbd5e1" />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.modalBody}>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Session Date <Text style={styles.required}>*</Text></Text>
                  {isWeb ? (
                    React.createElement('input', {
                      type: 'date',
                      value: makeupModal.sessionDate || '',
                      onChange: (e) => setMakeupModal((m) => ({ ...m, sessionDate: e.target.value })),
                      style: {
                        width: '100%',
                        boxSizing: 'border-box',
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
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
                      <TouchableOpacity style={styles.pickerButton} onPress={() => setMakeupDatePickerVisible(true)}>
                        <Text style={[styles.pickerButtonText, !makeupModal.sessionDate && { color: '#94a3b8' }]}>
                          {makeupModal.sessionDate ? formatPrettyDate(makeupModal.sessionDate) : 'Select a date'}
                        </Text>
                        <Ionicons name="calendar-outline" size={18} color="#0284c7" />
                      </TouchableOpacity>
                      {makeupDatePickerVisible && DateTimePicker && (
                        <DateTimePicker
                          value={makeupModal.sessionDate ? new Date(`${makeupModal.sessionDate}T00:00:00`) : new Date()}
                          mode="date"
                          display={Platform.OS === 'ios' ? 'inline' : 'default'}
                          onChange={(event, selected) => {
                            setMakeupDatePickerVisible(Platform.OS === 'ios');
                            if (selected) {
                              const iso = selected.toISOString().slice(0, 10);
                              setMakeupModal((m) => ({ ...m, sessionDate: iso }));
                            }
                          }}
                        />
                      )}
                    </>
                  )}
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Start Time <Text style={styles.required}>*</Text></Text>
                  <TouchableOpacity style={styles.pickerButton} onPress={() => setMakeupTimePickerVisible(true)}>
                    <Text style={[styles.pickerButtonText, !makeupModal.startTime && { color: '#94a3b8' }]}>
                      {makeupModal.startTime ? formatTime12(makeupModal.startTime) : 'Select time'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#666" />
                  </TouchableOpacity>
                  <Text style={styles.helpText}>End time is derived from the class's session length.</Text>
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Instructor</Text>
                  <TouchableOpacity style={styles.pickerButton} onPress={() => setMakeupInstructorPickerVisible(true)}>
                    <Text style={styles.pickerButtonText}>
                      {makeupModal.instructorId
                        ? instructorPickerOptions.find((o) => o.value === String(makeupModal.instructorId))?.label
                        : 'Use class lead instructor'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#666" />
                  </TouchableOpacity>
                </View>
              </ScrollView>
              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelButton} onPress={closeMakeupModal}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveButton, creatingMakeup && styles.actionButtonDisabled]}
                  onPress={submitMakeup}
                  disabled={creatingMakeup}
                >
                  <Text style={styles.saveButtonText}>{creatingMakeup ? 'Creating...' : 'Create Makeup Session'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <ListPickerModal
          visible={makeupInstructorPickerVisible}
          title="Makeup Session Instructor"
          options={[{ label: 'Use class lead instructor', value: '' }].concat(
            eligibleInstructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) }))
          )}
          selectedValue={makeupModal.instructorId ? String(makeupModal.instructorId) : ''}
          onSelect={(value) => setMakeupModal((m) => ({ ...m, instructorId: value === '' ? null : Number(value) }))}
          onClose={() => setMakeupInstructorPickerVisible(false)}
        />

        <ListPickerModal
          visible={makeupTimePickerVisible}
          title="Makeup Session Start Time"
          options={HOUR_OPTIONS}
          selectedValue={makeupModal.startTime}
          onSelect={(value) => setMakeupModal((m) => ({ ...m, startTime: value }))}
          onClose={() => setMakeupTimePickerVisible(false)}
        />
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  confirmModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },
  confirmModalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  confirmModalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 16,
    textAlign: 'center',
  },
  confirmModalInfoBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  confirmModalInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmModalInfoText: { fontSize: 13, color: '#334155', fontWeight: '500', flex: 1 },
  confirmModalNote: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 20,
    fontStyle: 'italic',
  },
  confirmModalButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  confirmModalCancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  confirmModalConfirmBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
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
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  makeupHeaderButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  content: { flex: 1, paddingHorizontal: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryStat: { alignItems: 'center', flex: 1 },
  summaryStatValue: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  summaryStatLabel: { fontSize: 11, color: '#64748b', marginTop: 2, textAlign: 'center' },
  sessionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  // Web tabular layout — mirrors GroupClassRosterScreen's table conventions
  tableContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tableRowAlt: { backgroundColor: '#f8fafc' },
  tableCell: { fontSize: 13, color: '#1e293b' },
  tableCellSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  tableNotesPanelWrap: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  sessionCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 },
  sessionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  sessionMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  inlineBadge: { marginLeft: 8 },
  sessionDetailsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  sessionDetailText: { fontSize: 12, color: '#475569', marginLeft: 6, flex: 1 },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
    marginBottom: 6,
  },
  cancelledReason: { fontSize: 12, color: '#b91c1c', fontWeight: '600', lineHeight: 16 },
  cancelledMakeup: { fontSize: 12, color: '#7f1d1d', marginTop: 4, lineHeight: 16 },
  sessionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginRight: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  actionButtonDisabled: { opacity: 0.5 },
  actionButtonText: { fontSize: 12, marginLeft: 4, fontWeight: '600' },
  notesPanel: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  notesLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  saveNotesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 12,
  },
  saveNotesButtonText: { color: '#fff', fontWeight: '700', fontSize: 13, marginLeft: 6 },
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
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 40, marginBottom: 40 },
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
  emptySubtext: { color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },

  // Modal styles — mirror GroupSeasonManagementScreen's form-modal conventions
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
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a', flex: 1, marginRight: 10 },
  modalBody: { padding: 20, maxHeight: 380 },
  inputGroup: { marginBottom: 18 },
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
  textArea: { height: 80, textAlignVertical: 'top' },
  helpText: { fontSize: 12, color: '#94a3b8', marginTop: 6, lineHeight: 16 },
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
    borderColor: 'rgba(122, 193, 67, 1)',
  },
  destructiveButton: {
    backgroundColor: 'rgba(244, 67, 54, 0.9)',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 67, 54, 1)',
  },
  saveButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});

export default GroupClassSessionsScreen;
