/**
 * GroupLessonNotesModal
 * ----------------------
 * "Lesson Notes" modal for one student's enrollment in a group class —
 * the Group Lessons equivalent of BookingNotesCell's private-lesson modal.
 *
 * Shows:
 *   - Badges earned for this subject (read-only, from student_skill_awards)
 *   - A persistent "Notes about <student>" field
 *       (group_class_enrollments.notes, one per enrollment)
 *   - A sidebar of this class's sessions with prev/next navigation
 *       ("Session X of Y" + "Most recent"), each with its own editable
 *       Agenda Covered / Instructor Notes (group_session_notes — shared
 *       across the whole class, same data as GroupClassSessionsScreen)
 *
 * Backend endpoints:
 *   PUT /admin/group-lessons/enrollments/<enrollment_id>/notes
 *   GET/PUT /admin/group-lessons/sessions/<session_id>/notes
 *
 * Available to admins and staff instructors alike — none of these writes
 * touch enrollment status, seats, or payment.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from './WebCompatibleAlert';

const COLOR_PRIMARY = '#0284c7';
const COLOR_BORDER = '#e2e8f0';
const COLOR_SLATE = '#64748b';
const COLOR_SLATE_DARK = '#0f172a';
const COLOR_BLUE = '#0284c7';
const COLOR_BLUE_BG = '#e0f2fe';
const COLOR_BADGE = '#7AC143';

const SESSION_STATUS_COLORS = {
  scheduled: '#0284c7',
  completed: '#4CAF50',
  cancelled: '#f44336',
  rescheduled: '#FF9800',
};

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const todayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

// Parse a 'YYYY-MM-DD' string as a local date (avoids the UTC-midnight
// off-by-one that `new Date('YYYY-MM-DD')` introduces near month/day
// boundaries in timezones behind UTC).
const formatDateLabel = (isoDate) => {
  if (!isoDate) return '';
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  if (isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const formatDateShort = (isoDate) => {
  if (!isoDate) return '';
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  if (isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
const formatTime = (t) => {
  if (!t) return '';
  const [hh, mm] = String(t).split(':');
  const h = parseInt(hh, 10);
  if (isNaN(h)) return t;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm || '00'} ${period}`;
};

const GroupLessonNotesModal = ({ visible, enrollment, classInfo, className, onClose, onSaved }) => {
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 700;

  const [mobileView, setMobileView] = useState('list'); // 'list' | 'detail' (narrow only)
  const [search, setSearch] = useState('');

  // Persistent per-student note (group_class_enrollments.notes)
  const [studentNote, setStudentNote] = useState('');
  const [savingStudentNote, setSavingStudentNote] = useState(false);

  // Per-session shared notes (group_session_notes)
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionNoteDrafts, setSessionNoteDrafts] = useState({});
  const [loadingSessionId, setLoadingSessionId] = useState(null);
  const [savingSessionId, setSavingSessionId] = useState(null);

  const sessions = useMemo(() => {
    return [...(classInfo?.sessions || [])].sort((a, b) => (a.session_number || 0) - (b.session_number || 0));
  }, [classInfo]);

  const enrollmentId = enrollment?.enrollment_id;

  // Reset state when the modal opens for a (new) enrollment.
  useEffect(() => {
    if (!visible || !enrollment) return;
    setStudentNote(enrollment.notes || '');
    setSearch('');
    setMobileView('list');

    const today = todayStr();
    const past = sessions.filter((s) => s.session_date && s.session_date <= today);
    const initial = past.length ? past[past.length - 1] : sessions[0];
    setSelectedSessionId(initial ? initial.session_id : null);
  }, [visible, enrollmentId]);

  // Lazily load shared agenda/instructor notes for the selected session.
  useEffect(() => {
    if (!visible || !selectedSessionId) return;
    if (sessionNoteDrafts[selectedSessionId]?.loaded) return;

    let cancelled = false;
    setLoadingSessionId(selectedSessionId);
    authFetch(`/admin/group-lessons/sessions/${selectedSessionId}/notes`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setSessionNoteDrafts((prev) => ({
          ...prev,
          [selectedSessionId]: {
            agenda_covered: data.agenda_covered || '',
            instructor_notes: data.instructor_notes || '',
            loaded: true,
          },
        }));
      })
      .catch((e) => console.warn('Failed to load group session notes:', e))
      .finally(() => {
        if (!cancelled) setLoadingSessionId((id) => (id === selectedSessionId ? null : id));
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, selectedSessionId]);

  const saving = savingStudentNote || savingSessionId != null;

  const handleClose = () => {
    if (saving) return;
    onClose && onClose();
  };

  const saveStudentNote = async () => {
    if (!enrollmentId) return;
    setSavingStudentNote(true);
    try {
      const res = await authFetch(`/admin/group-lessons/enrollments/${enrollmentId}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: studentNote }),
      });
      if (res.ok) {
        if (onSaved) onSaved();
      } else {
        const err = await res.json().catch(() => ({}));
        WebCompatibleAlert.alert('Error', err.message || err.error || 'Failed to save notes');
      }
    } catch (e) {
      console.error('Error saving enrollment notes:', e);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setSavingStudentNote(false);
    }
  };

  const updateSessionDraft = (sessionId, field, value) => {
    setSessionNoteDrafts((prev) => ({ ...prev, [sessionId]: { ...(prev[sessionId] || {}), [field]: value } }));
  };

  const saveSessionNote = async (sessionId) => {
    const draft = sessionNoteDrafts[sessionId] || {};
    setSavingSessionId(sessionId);
    try {
      const res = await authFetch(`/admin/group-lessons/sessions/${sessionId}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agenda_covered: draft.agenda_covered || '',
          instructor_notes: draft.instructor_notes || '',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        WebCompatibleAlert.alert('Error', err.message || err.error || 'Failed to save session notes');
      }
    } catch (e) {
      console.error('Error saving group session notes:', e);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setSavingSessionId(null);
    }
  };

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      const label = `session ${s.session_number} ${formatDateLabel(s.session_date)} ${formatTime(s.start_time)} ${s.status}`.toLowerCase();
      return label.includes(q);
    });
  }, [sessions, search]);

  const activeIndex = useMemo(
    () => sessions.findIndex((s) => s.session_id === selectedSessionId),
    [sessions, selectedSessionId]
  );
  const activeSession = activeIndex >= 0 ? sessions[activeIndex] : null;

  const gotoPrev = () => {
    if (activeIndex > 0) setSelectedSessionId(sessions[activeIndex - 1].session_id);
  };
  const gotoNext = () => {
    if (activeIndex >= 0 && activeIndex < sessions.length - 1) {
      setSelectedSessionId(sessions[activeIndex + 1].session_id);
    }
  };
  const gotoLatest = () => {
    const today = todayStr();
    const past = sessions.filter((s) => s.session_date && s.session_date <= today);
    const target = past.length ? past[past.length - 1] : sessions[0];
    if (target) setSelectedSessionId(target.session_id);
  };

  const badges = enrollment?.awarded_skills || [];
  const subjectLabel = classInfo?.name || className || '';

  const renderSidebar = () => (
    <>
      <View style={styles.sidebarSearchWrap}>
        <Ionicons name="search" size={14} color={COLOR_SLATE} style={{ marginRight: 6 }} />
        <TextInput
          style={styles.sidebarSearch}
          placeholder="Search sessions..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={setSearch}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={16} color={COLOR_SLATE} />
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }}>
        {filteredSessions.map((s) => {
          const isActive = selectedSessionId === s.session_id;
          const color = SESSION_STATUS_COLORS[s.status] || '#94a3b8';
          return (
            <TouchableOpacity
              key={s.session_id}
              style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
              onPress={() => { setSelectedSessionId(s.session_id); if (isNarrow) setMobileView('detail'); }}
            >
              <View style={[styles.sidebarPip, { backgroundColor: color }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.sidebarItemText, isActive && styles.sidebarItemTextActive]} numberOfLines={1}>
                  Session #{s.session_number} · {formatDateShort(s.session_date)}
                  {s.start_time ? `  ·  ${formatTime(s.start_time)}` : ''}
                </Text>
                <Text style={[styles.sidebarItemSub, isActive && { color: '#dbeafe' }]} numberOfLines={1}>
                  {statusLabel(s.status)}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
        {filteredSessions.length === 0 ? (
          <Text style={styles.sidebarEmpty}>No sessions match.</Text>
        ) : null}
      </ScrollView>
    </>
  );

  const renderPaneHeader = () => (
    <View style={styles.paneHeader}>
      {isNarrow ? (
        <TouchableOpacity style={styles.navBtn} onPress={() => setMobileView('list')}>
          <Ionicons name="arrow-back" size={18} color={COLOR_SLATE_DARK} />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        style={[styles.navBtn, activeIndex <= 0 && styles.navBtnDisabled]}
        onPress={gotoPrev}
        disabled={activeIndex <= 0}
      >
        <Ionicons name="chevron-back" size={18} color={activeIndex <= 0 ? '#cbd5e1' : COLOR_SLATE_DARK} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.navBtn, (activeIndex < 0 || activeIndex >= sessions.length - 1) && styles.navBtnDisabled]}
        onPress={gotoNext}
        disabled={activeIndex < 0 || activeIndex >= sessions.length - 1}
      >
        <Ionicons
          name="chevron-forward"
          size={18}
          color={(activeIndex < 0 || activeIndex >= sessions.length - 1) ? '#cbd5e1' : COLOR_SLATE_DARK}
        />
      </TouchableOpacity>
      <View style={{ flex: 1 }} />
      <Text style={styles.paneCounter} numberOfLines={1}>
        {activeIndex < 0 ? `${sessions.length} sessions` : `Session ${activeIndex + 1} of ${sessions.length}`}
      </Text>
      {!isNarrow ? (
        <TouchableOpacity style={styles.latestBtn} onPress={gotoLatest}>
          <Ionicons name="time-outline" size={14} color={COLOR_BLUE} style={{ marginRight: 4 }} />
          <Text style={styles.latestBtnText}>Most recent</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const renderSessionEditor = () => {
    if (!activeSession) {
      return (
        <Text style={[styles.modalHelp, { paddingVertical: 18, textAlign: 'center' }]}>
          No sessions scheduled for this class yet.
        </Text>
      );
    }
    const draft = sessionNoteDrafts[activeSession.session_id] || { agenda_covered: '', instructor_notes: '' };
    const loadingThis = loadingSessionId === activeSession.session_id;
    const savingThis = savingSessionId === activeSession.session_id;
    const statusColor = SESSION_STATUS_COLORS[activeSession.status] || '#94a3b8';

    return (
      <View>
        <View style={styles.lessonHeader}>
          <Text style={styles.lessonHeaderTitle}>
            Session #{activeSession.session_number} · {formatDateLabel(activeSession.session_date)}
            {activeSession.start_time ? ` · ${formatTime(activeSession.start_time)}` : ''}
          </Text>
          <View style={[styles.statusPill, { borderColor: statusColor, backgroundColor: statusColor + '15' }]}>
            <Text style={[styles.statusPillText, { color: statusColor }]}>{statusLabel(activeSession.status)}</Text>
          </View>
        </View>

        {activeSession.status === 'cancelled' && activeSession.cancellation_reason ? (
          <View style={styles.cancelledBanner}>
            <Ionicons name="alert-circle" size={16} color="#b91c1c" style={{ marginRight: 8, marginTop: 1 }} />
            <Text style={styles.cancelledReason}>{activeSession.cancellation_reason}</Text>
          </View>
        ) : null}

        {loadingThis ? (
          <View style={{ paddingVertical: 24, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={COLOR_PRIMARY} />
          </View>
        ) : (
          <>
            <Text style={styles.fieldLabel}>Agenda Covered</Text>
            <TextInput
              style={styles.input}
              multiline
              value={draft.agenda_covered}
              onChangeText={(v) => updateSessionDraft(activeSession.session_id, 'agenda_covered', v)}
              placeholder="What was taught in this session..."
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
            />

            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Instructor Notes</Text>
            <TextInput
              style={styles.input}
              multiline
              value={draft.instructor_notes}
              onChangeText={(v) => updateSessionDraft(activeSession.session_id, 'instructor_notes', v)}
              placeholder="Additional notes, follow-ups, student progress..."
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary, savingThis && { opacity: 0.6 }]}
                onPress={() => saveSessionNote(activeSession.session_id)}
                disabled={savingThis}
              >
                {savingThis ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                    <Text style={styles.btnPrimaryText}>Save</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle} numberOfLines={1}>Lesson Notes</Text>
              <Text style={styles.modalSubtitle} numberOfLines={1}>
                {enrollment?.learner_name}{enrollment?.learner_name && subjectLabel ? '  •  ' : ''}{subjectLabel}
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} disabled={saving} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={COLOR_SLATE_DARK} />
            </TouchableOpacity>
          </View>

          {badges.length > 0 ? (
            <View style={styles.badgeStripWrap}>
              <View style={styles.badgeStripHeader}>
                <Ionicons name="ribbon" size={14} color={COLOR_BADGE} style={{ marginRight: 6 }} />
                <Text style={styles.badgeStripTitle}>Badges Earned</Text>
                <Text style={styles.badgeStripCount}>{badges.length}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeStrip}>
                {badges.map((b) => {
                  const color = b.badge_color || COLOR_BADGE;
                  return (
                    <View key={b.skill_id} style={[styles.badgeChip, { borderColor: color, backgroundColor: color + '15' }]}>
                      <Ionicons name="ribbon-outline" size={14} color={color} style={{ marginRight: 6 }} />
                      <Text style={styles.badgeChipText} numberOfLines={1}>{b.name}</Text>
                      {b.level_name ? <Text style={styles.badgeChipLevel} numberOfLines={1}> · {b.level_name}</Text> : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <View style={styles.studentNoteWrap}>
            <Text style={styles.fieldLabel}>Notes about {enrollment?.learner_name}</Text>
            <TextInput
              style={[styles.input, styles.studentNoteInput]}
              multiline
              value={studentNote}
              onChangeText={setStudentNote}
              placeholder="Progress notes, things to follow up on next session..."
              placeholderTextColor="#94a3b8"
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary, savingStudentNote && { opacity: 0.6 }]}
                onPress={saveStudentNote}
                disabled={savingStudentNote}
              >
                {savingStudentNote ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                    <Text style={styles.btnPrimaryText}>Save Notes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.body, isNarrow && styles.bodyNarrow]}>
            {(!isNarrow || mobileView === 'list') && (
              <View style={[styles.sidebar, isNarrow && styles.sidebarNarrow]}>
                {renderSidebar()}
              </View>
            )}
            {(!isNarrow || mobileView === 'detail') && (
              <View style={styles.pane}>
                {renderPaneHeader()}
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
                  {renderSessionEditor()}
                </ScrollView>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '95%',
    maxWidth: 1100,
    height: '92%',
    maxHeight: '92%',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingTop: 18,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLOR_SLATE_DARK },
  modalSubtitle: { fontSize: 13, color: COLOR_SLATE, marginTop: 2 },
  modalHelp: { fontSize: 12, color: COLOR_SLATE, paddingHorizontal: 18 },
  iconBtn: { padding: 4, marginLeft: 8 },

  badgeStripWrap: {
    borderTopWidth: 1,
    borderTopColor: COLOR_BORDER,
    borderBottomWidth: 1,
    borderBottomColor: COLOR_BORDER,
    backgroundColor: '#fafafa',
    paddingTop: 8,
    paddingBottom: 10,
  },
  badgeStripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  badgeStripTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_SLATE_DARK,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  badgeStripCount: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_BADGE,
    marginLeft: 8,
  },
  badgeStrip: {
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginHorizontal: 4,
    maxWidth: 220,
  },
  badgeChipText: { fontSize: 12, fontWeight: '600', color: COLOR_SLATE_DARK },
  badgeChipLevel: { fontSize: 11, color: COLOR_SLATE },

  studentNoteWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLOR_BORDER,
  },
  studentNoteInput: {
    minHeight: 70,
    maxHeight: 120,
  },

  body: {
    flex: 1,
    flexDirection: 'row',
  },
  bodyNarrow: { flexDirection: 'column' },
  sidebar: {
    width: 260,
    borderRightWidth: 1,
    borderRightColor: COLOR_BORDER,
    backgroundColor: '#f8fafc',
  },
  sidebarNarrow: { width: '100%', flex: 1, borderRightWidth: 0 },
  sidebarSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    margin: 8,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLOR_BORDER,
  },
  sidebarSearch: {
    flex: 1,
    fontSize: 13,
    color: COLOR_SLATE_DARK,
    paddingVertical: 0,
    outlineStyle: 'none',
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 6,
    marginBottom: 2,
    borderRadius: 6,
  },
  sidebarItemActive: { backgroundColor: COLOR_BLUE },
  sidebarPip: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  sidebarItemText: { fontSize: 13, fontWeight: '600', color: COLOR_SLATE_DARK },
  sidebarItemTextActive: { color: '#fff' },
  sidebarItemSub: { fontSize: 11, color: COLOR_SLATE, marginTop: 1 },
  sidebarEmpty: {
    padding: 16,
    fontSize: 12,
    fontStyle: 'italic',
    color: COLOR_SLATE,
    textAlign: 'center',
  },

  pane: { flex: 1, minWidth: 0 },
  paneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLOR_BORDER,
    backgroundColor: '#fff',
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLOR_BORDER,
    backgroundColor: '#fff',
    marginRight: 6,
  },
  navBtnDisabled: { backgroundColor: '#f1f5f9' },
  paneCounter: { fontSize: 11, color: COLOR_SLATE, marginRight: 10 },
  latestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLOR_BLUE,
    backgroundColor: COLOR_BLUE_BG,
  },
  latestBtnText: { fontSize: 11, fontWeight: '700', color: COLOR_BLUE },

  lessonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  lessonHeaderTitle: { fontSize: 14, fontWeight: '700', color: COLOR_SLATE_DARK, flex: 1 },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    marginLeft: 8,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  cancelledReason: { fontSize: 12, color: '#b91c1c', fontWeight: '600', lineHeight: 16, flex: 1 },

  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_SLATE,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    minHeight: 110,
    maxHeight: 260,
    borderWidth: 1,
    borderColor: COLOR_BORDER,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLOR_SLATE_DARK,
    backgroundColor: '#f8fafc',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
    marginBottom: 10,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    minWidth: 92,
  },
  btnPrimary: { backgroundColor: COLOR_PRIMARY },
  btnPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});

export default GroupLessonNotesModal;
