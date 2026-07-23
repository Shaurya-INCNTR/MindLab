/**
 * BookingNotesCell
 * ----------------
 * Shared "Notes" cell used in:
 *   - BookingManagementScreen   (admin All Bookings)
 *   - InstructorClassesDetail   (admin Instructor Classes)
 *   - InstructorBookingsScreen  (instructor / staff My Bookings)
 *
 * Clicking "Notes" opens a tabbed modal:
 *   - One tab per lesson date for the (student, dependent, subject [, level])
 *   - One "All" read-only tab stacking every lesson's notes
 *   - Each per-date tab has two editable fields:
 *       Agenda Covered   (what the instructor taught that day)
 *       Instructor Notes (additional comments)
 *   - Persisted per booking_id in the `lesson_notes` table.
 *
 * Backend endpoints:
 *   GET  /bookings/lesson-notes?student_id&dependent_id&type_id&level_id
 *   PUT  /bookings/<booking_id>/lesson-note
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from './WebCompatibleAlert';

const COLOR_PRIMARY = '#16a34a';
const COLOR_BORDER = '#e2e8f0';
const COLOR_SLATE = '#64748b';
const COLOR_SLATE_DARK = '#0f172a';
const COLOR_BLUE = '#0284c7';
const COLOR_BLUE_BG = '#e0f2fe';

const ALL_TAB = '__all__';

const formatDateLabel = (iso) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return iso;
  }
};
const formatDateShort = (iso) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch (e) {
    return iso;
  }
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

const BookingNotesCell = ({
  studentId,
  dependentId = null,
  typeId,
  levelId = null,
  subjectName = '',
  studentName = '',
  initialNote, // legacy prop kept for compat; controls "has note" dot only
  currentUserId,
  currentUserName,
  readOnly = false,
  compact = false,
  iconOnly = false,
  onSaved,
}) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lessons, setLessons] = useState([]);
  const [drafts, setDrafts] = useState({}); // { [booking_id]: { agenda, notes } }
  const [activeTab, setActiveTab] = useState(null); // booking_id or ALL_TAB
  const [search, setSearch] = useState('');
  const [badges, setBadges] = useState([]); // flattened earned skills
  const [hasAnyNote, setHasAnyNote] = useState(!!(initialNote && initialNote.trim()));
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'detail' (only used when isNarrow)
  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 700;

  const canEdit = !readOnly && !!studentId && !!typeId;

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    params.append('student_id', String(studentId));
    if (dependentId !== null && dependentId !== undefined && dependentId !== '') {
      params.append('dependent_id', String(dependentId));
    }
    params.append('type_id', String(typeId));
    if (levelId !== null && levelId !== undefined && levelId !== '') {
      params.append('level_id', String(levelId));
    }
    return params.toString();
  }, [studentId, dependentId, typeId, levelId]);

  const fetchLessons = useCallback(async () => {
    if (!studentId || !typeId) return;
    try {
      setLoading(true);
      const res = await fetch(buildApiUrl(`/bookings/lesson-notes?${buildQuery()}`));
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data.lessons) ? data.lessons : [];
        setLessons(list);
        const initDrafts = {};
        list.forEach(l => {
          initDrafts[l.booking_id] = {
            agenda: l.agenda_covered || '',
            notes: l.instructor_notes || '',
          };
        });
        setDrafts(initDrafts);
        setHasAnyNote(list.some(l =>
          (l.agenda_covered && l.agenda_covered.trim()) ||
          (l.instructor_notes && l.instructor_notes.trim())
        ));
        // Default to most recent past lesson, else first lesson, else All
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const past = list
          .filter(l => l.lesson_date && new Date(l.lesson_date) <= today)
          .sort((a, b) => new Date(b.lesson_date) - new Date(a.lesson_date));
        const initial = past[0]?.booking_id ?? list[0]?.booking_id ?? ALL_TAB;
        setActiveTab(initial);
      }
    } catch (e) {
      console.warn('Failed to load lesson notes:', e);
    } finally {
      setLoading(false);
    }
  }, [studentId, typeId, buildQuery]);

  const fetchBadges = useCallback(async () => {
    if (!studentId || !typeId) return;
    try {
      const params = new URLSearchParams();
      params.append('student_id', String(studentId));
      params.append('type_id', String(typeId));
      if (dependentId !== null && dependentId !== undefined && dependentId !== '') {
        params.append('dependent_id', String(dependentId));
      }
      const res = await fetch(buildApiUrl(`/learner/skill-progress?${params.toString()}`));
      if (res.ok) {
        const data = await res.json();
        const flat = [];
        (data.levels || []).forEach(lvl => {
          (lvl.skills || []).forEach(s => {
            if (s.awarded) flat.push({ ...s, level_name: lvl.level_name });
          });
        });
        setBadges(flat);
      }
    } catch (e) {
      console.warn('Failed to load badges:', e);
    }
  }, [studentId, typeId, dependentId]);

  const openModal = async () => {
    setModalVisible(true);
    fetchBadges();
    await fetchLessons();
  };

  const closeModal = () => {
    if (saving) return;
    setModalVisible(false);
    setMobileView('list');
  };

  const updateDraft = (bookingId, field, value) => {
    setDrafts(prev => ({
      ...prev,
      [bookingId]: { ...(prev[bookingId] || {}), [field]: value },
    }));
  };

  const saveTab = async (bookingId) => {
    const d = drafts[bookingId] || {};
    try {
      setSaving(true);
      const res = await fetch(buildApiUrl(`/bookings/${bookingId}/lesson-note`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agenda_covered: d.agenda || '',
          instructor_notes: d.notes || '',
          updated_by_user_id: currentUserId || null,
          updated_by_name: currentUserName || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Save failed (${res.status})`);
      }
      const saved = await res.json();
      setLessons(prev => prev.map(l => l.booking_id === bookingId ? {
        ...l,
        agenda_covered: saved.agenda_covered ?? d.agenda ?? '',
        instructor_notes: saved.instructor_notes ?? d.notes ?? '',
        updated_by_name: saved.updated_by_name || currentUserName || null,
        updated_at: saved.updated_at || null,
      } : l));
      setHasAnyNote(true);
      if (typeof onSaved === 'function') {
        onSaved({ note: (d.agenda || '') + (d.notes ? '\n' + d.notes : '') });
      }
    } catch (e) {
      WebCompatibleAlert.alert('Error', e.message || 'Could not save note.');
    } finally {
      setSaving(false);
    }
  };

  const sortedLessons = useMemo(
    () => [...lessons]
      .filter(l => l.lesson_date && !isNaN(new Date(l.lesson_date).getTime()))
      .sort((a, b) => new Date(a.lesson_date) - new Date(b.lesson_date)),
    [lessons]
  );
  const activeLesson = useMemo(
    () => activeTab && activeTab !== ALL_TAB
      ? lessons.find(l => l.booking_id === activeTab)
      : null,
    [lessons, activeTab]
  );

  // -------------------------------- Trigger UI --------------------------------
  const trigger = (
    <TouchableOpacity
      style={iconOnly ? styles.iconTrigger : styles.linkWrap}
      onPress={openModal}
      disabled={loading}
      activeOpacity={0.6}
      hitSlop={iconOnly ? { top: 8, bottom: 8, left: 8, right: 8 } : undefined}
    >
      {loading && !modalVisible ? (
        <ActivityIndicator size="small" color={COLOR_PRIMARY} />
      ) : iconOnly ? (
        <View>
          <Ionicons name="create-outline" size={18} color={COLOR_PRIMARY} />
          {hasAnyNote && <View style={styles.iconDot} />}
        </View>
      ) : (
        <>
          <Text style={compact ? styles.linkTextCompact : styles.linkText}>Notes</Text>
          {hasAnyNote && <View style={styles.linkDot} />}
        </>
      )}
    </TouchableOpacity>
  );

  // -------------------------------- Modal -------------------------------------
  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedLessons;
    return sortedLessons.filter(l => {
      const label = `${formatDateLabel(l.lesson_date)} ${formatTime(l.lesson_time)} ${l.level_name || ''}`.toLowerCase();
      return label.includes(q);
    });
  }, [sortedLessons, search]);

  const grouped = useMemo(() => {
    const groups = [];
    let currentKey = null;
    let currentGroup = null;
    filteredLessons.forEach(l => {
      const d = new Date(l.lesson_date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const label = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (key !== currentKey) {
        currentGroup = { key, label, items: [] };
        groups.push(currentGroup);
        currentKey = key;
      }
      currentGroup.items.push(l);
    });
    return groups;
  }, [filteredLessons]);

  const todayMs = useMemo(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0); return t.getTime();
  }, [modalVisible]);

  const activeIndex = useMemo(
    () => sortedLessons.findIndex(l => l.booking_id === activeTab),
    [sortedLessons, activeTab]
  );
  const gotoPrev = () => {
    if (activeIndex > 0) setActiveTab(sortedLessons[activeIndex - 1].booking_id);
  };
  const gotoNext = () => {
    if (activeIndex >= 0 && activeIndex < sortedLessons.length - 1) {
      setActiveTab(sortedLessons[activeIndex + 1].booking_id);
    }
  };
  const gotoLatest = () => {
    const past = sortedLessons.filter(l => new Date(l.lesson_date).getTime() <= todayMs);
    const target = past.length ? past[past.length - 1] : sortedLessons[0];
    if (target) setActiveTab(target.booking_id);
  };

  const renderSidebarInner = () => (
    <>
      <View style={styles.sidebarSearchWrap}>
        <Ionicons name="search" size={14} color={COLOR_SLATE} style={{ marginRight: 6 }} />
        <TextInput
          style={styles.sidebarSearch}
          placeholder="Search dates…"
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
        <TouchableOpacity
          style={[styles.sidebarAll, activeTab === ALL_TAB && styles.sidebarItemActive]}
          onPress={() => { setActiveTab(ALL_TAB); if (isNarrow) setMobileView('detail'); }}
        >
          <Ionicons
            name="list-outline"
            size={16}
            color={activeTab === ALL_TAB ? '#fff' : COLOR_SLATE_DARK}
            style={{ marginRight: 8 }}
          />
          <Text style={[styles.sidebarItemText, activeTab === ALL_TAB && styles.sidebarItemTextActive]}>
            All notes
          </Text>
          <Text style={[styles.sidebarCount, activeTab === ALL_TAB && { color: '#fff' }]}>
            {sortedLessons.length}
          </Text>
        </TouchableOpacity>

        {grouped.map(g => (
          <View key={g.key}>
            <Text style={styles.sidebarGroupHeader}>{g.label}</Text>
            {g.items.map(l => {
              const isActive = activeTab === l.booking_id;
              const hasContent = (l.agenda_covered && l.agenda_covered.trim())
                || (l.instructor_notes && l.instructor_notes.trim());
              const ms = l.lesson_date ? new Date(l.lesson_date).getTime() : 0;
              const isPast = ms <= todayMs;
              return (
                <TouchableOpacity
                  key={l.booking_id}
                  style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
                  onPress={() => { setActiveTab(l.booking_id); if (isNarrow) setMobileView('detail'); }}
                >
                  <View style={[styles.sidebarPip, { backgroundColor: isPast ? COLOR_SLATE : COLOR_BLUE }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[styles.sidebarItemText, isActive && styles.sidebarItemTextActive]}
                      numberOfLines={1}
                    >
                      {formatDateShort(l.lesson_date)}
                      {l.lesson_time ? `  ·  ${formatTime(l.lesson_time)}` : ''}
                    </Text>
                    {l.level_name ? (
                      <Text
                        style={[styles.sidebarItemSub, isActive && { color: '#dbeafe' }]}
                        numberOfLines={1}
                      >
                        {l.level_name}
                      </Text>
                    ) : null}
                  </View>
                  {hasContent ? (
                    <View style={[styles.sidebarDot, isActive && { backgroundColor: '#fff' }]} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        {filteredLessons.length === 0 ? (
          <Text style={styles.sidebarEmpty}>No lessons match.</Text>
        ) : null}
      </ScrollView>
    </>
  );

  const renderPaneHeader = () => (
    <View style={styles.paneHeader}>
      {isNarrow ? (
        <TouchableOpacity
          style={styles.navBtn}
          onPress={() => setMobileView('list')}
        >
          <Ionicons name="arrow-back" size={18} color={COLOR_SLATE_DARK} />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity
        style={[styles.navBtn, activeIndex <= 0 && styles.navBtnDisabled]}
        onPress={gotoPrev}
        disabled={activeIndex <= 0 || activeTab === ALL_TAB}
      >
        <Ionicons name="chevron-back" size={18} color={activeIndex <= 0 ? '#cbd5e1' : COLOR_SLATE_DARK} />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.navBtn, (activeIndex < 0 || activeIndex >= sortedLessons.length - 1) && styles.navBtnDisabled]}
        onPress={gotoNext}
        disabled={activeIndex < 0 || activeIndex >= sortedLessons.length - 1 || activeTab === ALL_TAB}
      >
        <Ionicons
          name="chevron-forward"
          size={18}
          color={(activeIndex < 0 || activeIndex >= sortedLessons.length - 1) ? '#cbd5e1' : COLOR_SLATE_DARK}
        />
      </TouchableOpacity>
      <View style={{ flex: 1 }} />
      <Text style={styles.paneCounter} numberOfLines={1}>
        {activeTab === ALL_TAB || activeIndex < 0
          ? `${sortedLessons.length} lessons`
          : `Lesson ${activeIndex + 1} of ${sortedLessons.length}`}
      </Text>
      {!isNarrow ? (
        <TouchableOpacity style={styles.latestBtn} onPress={gotoLatest}>
          <Ionicons name="time-outline" size={14} color={COLOR_BLUE} style={{ marginRight: 4 }} />
          <Text style={styles.latestBtnText}>Most recent</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const renderEditableTab = () => {
    if (!activeLesson) return null;
    const d = drafts[activeLesson.booking_id] || { agenda: '', notes: '' };
    return (
      <View>
        <View style={styles.lessonHeader}>
          <Text style={styles.lessonHeaderTitle}>
            {formatDateLabel(activeLesson.lesson_date)}
            {activeLesson.lesson_time ? ` · ${formatTime(activeLesson.lesson_time)}` : ''}
          </Text>
          {activeLesson.level_name ? (
            <View style={styles.levelPill}>
              <Text style={styles.levelPillText}>{activeLesson.level_name}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>Agenda Covered</Text>
        <TextInput
          style={styles.input}
          multiline
          value={d.agenda}
          onChangeText={(v) => updateDraft(activeLesson.booking_id, 'agenda', v)}
          editable={canEdit && !saving}
          placeholder={canEdit ? 'What was taught in this lesson…' : '—'}
          placeholderTextColor="#94a3b8"
          textAlignVertical="top"
        />

        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Instructor Notes</Text>
        <TextInput
          style={styles.input}
          multiline
          value={d.notes}
          onChangeText={(v) => updateDraft(activeLesson.booking_id, 'notes', v)}
          editable={canEdit && !saving}
          placeholder={canEdit ? 'Additional notes, follow-ups, student progress…' : '—'}
          placeholderTextColor="#94a3b8"
          textAlignVertical="top"
        />

        {(activeLesson.updated_by_name || activeLesson.updated_at) ? (
          <Text style={styles.metaText}>
            Last edited
            {activeLesson.updated_by_name ? ` by ${activeLesson.updated_by_name}` : ''}
            {activeLesson.updated_at ? ` • ${activeLesson.updated_at}` : ''}
          </Text>
        ) : null}

        {canEdit && (
          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.btn, styles.btnPrimary, saving && { opacity: 0.6 }]}
              onPress={() => saveTab(activeLesson.booking_id)}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="save-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={styles.btnPrimaryText}>Save</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderAllTab = () => {
    const populated = sortedLessons.filter(l =>
      (l.agenda_covered && l.agenda_covered.trim()) ||
      (l.instructor_notes && l.instructor_notes.trim())
    );
    if (populated.length === 0) {
      return (
        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
          <Text style={{ color: COLOR_SLATE, fontStyle: 'italic' }}>
            No notes recorded yet for any lesson.
          </Text>
        </View>
      );
    }
    return (
      <View>
        {populated.map(l => (
          <View key={l.booking_id} style={styles.allItem}>
            <View style={styles.lessonHeader}>
              <Text style={styles.lessonHeaderTitle}>
                {formatDateLabel(l.lesson_date)}
                {l.lesson_time ? ` · ${formatTime(l.lesson_time)}` : ''}
              </Text>
              {l.level_name ? (
                <View style={styles.levelPill}>
                  <Text style={styles.levelPillText}>{l.level_name}</Text>
                </View>
              ) : null}
            </View>
            {l.agenda_covered && l.agenda_covered.trim() ? (
              <>
                <Text style={styles.allFieldLabel}>Agenda Covered</Text>
                <Text style={styles.allFieldValue}>{l.agenda_covered}</Text>
              </>
            ) : null}
            {l.instructor_notes && l.instructor_notes.trim() ? (
              <>
                <Text style={[styles.allFieldLabel, { marginTop: 8 }]}>Instructor Notes</Text>
                <Text style={styles.allFieldValue}>{l.instructor_notes}</Text>
              </>
            ) : null}
            {(l.updated_by_name || l.updated_at) ? (
              <Text style={styles.metaText}>
                {l.updated_by_name ? `by ${l.updated_by_name}` : ''}
                {l.updated_at ? ` • ${l.updated_at}` : ''}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    );
  };

  const modal = (
    <Modal
      visible={modalVisible}
      transparent
      animationType="fade"
      onRequestClose={closeModal}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle} numberOfLines={1}>Lesson Notes</Text>
              {(studentName || subjectName) ? (
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {studentName}{studentName && subjectName ? '  •  ' : ''}{subjectName}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={closeModal} disabled={saving} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={COLOR_SLATE_DARK} />
            </TouchableOpacity>
          </View>

          {badges.length > 0 ? (
            <View style={styles.badgeStripWrap}>
              <View style={styles.badgeStripHeader}>
                <Ionicons name="ribbon" size={14} color={COLOR_PRIMARY} style={{ marginRight: 6 }} />
                <Text style={styles.badgeStripTitle}>
                  Badges Earned
                </Text>
                <Text style={styles.badgeStripCount}>{badges.length}</Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.badgeStrip}
              >
                {badges.map(b => {
                  const color = b.badge_color || COLOR_PRIMARY;
                  return (
                    <View
                      key={b.skill_id}
                      style={[styles.badgeChip, { borderColor: color, backgroundColor: color + '15' }]}
                    >
                      <Ionicons
                        name={b.icon || 'ribbon-outline'}
                        size={14}
                        color={color}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.badgeChipText} numberOfLines={1}>{b.name}</Text>
                      {b.level_name ? (
                        <Text style={styles.badgeChipLevel} numberOfLines={1}> · {b.level_name}</Text>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {loading ? (
            <View style={{ paddingVertical: 40, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={COLOR_PRIMARY} />
            </View>
          ) : sortedLessons.length === 0 ? (
            <Text style={[styles.modalHelp, { paddingVertical: 18, textAlign: 'center' }]}>
              No lessons found for this subject{levelId ? ' / level' : ''}.
            </Text>
          ) : (
            <View style={[styles.body, isNarrow && styles.bodyNarrow]}>
              {(!isNarrow || mobileView === 'list') && (
                <View style={[styles.sidebar, isNarrow && styles.sidebarNarrow]}>
                  {renderSidebarInner()}
                </View>
              )}
              {(!isNarrow || mobileView === 'detail') && (
                <View style={styles.pane}>
                  {renderPaneHeader()}
                  <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
                    {activeTab === ALL_TAB ? renderAllTab() : renderEditableTab()}
                  </ScrollView>
                </View>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return (
    <>
      {trigger}
      {modal}
    </>
  );
};

const styles = StyleSheet.create({
  linkWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLOR_PRIMARY,
    textDecorationLine: 'underline',
  },
  linkTextCompact: {
    fontSize: 11,
    fontWeight: '600',
    color: COLOR_PRIMARY,
    textDecorationLine: 'underline',
  },
  linkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLOR_PRIMARY,
    marginLeft: 4,
  },
  iconTrigger: {
    padding: 2,
  },
  iconDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLOR_PRIMARY,
    borderWidth: 1,
    borderColor: '#fff',
  },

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
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLOR_SLATE_DARK,
  },
  modalSubtitle: {
    fontSize: 13,
    color: COLOR_SLATE,
    marginTop: 2,
  },
  modalHelp: {
    fontSize: 12,
    color: COLOR_SLATE,
    paddingHorizontal: 18,
  },
  iconBtn: {
    padding: 4,
    marginLeft: 8,
  },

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
    color: COLOR_PRIMARY,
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
  badgeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLOR_SLATE_DARK,
  },
  badgeChipLevel: {
    fontSize: 11,
    color: COLOR_SLATE,
  },

  body: {
    flex: 1,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLOR_BORDER,
  },
  bodyNarrow: {
    flexDirection: 'column',
  },
  sidebar: {
    width: 260,
    borderRightWidth: 1,
    borderRightColor: COLOR_BORDER,
    backgroundColor: '#f8fafc',
  },
  sidebarNarrow: {
    width: '100%',
    flex: 1,
    borderRightWidth: 0,
  },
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
  sidebarAll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 8,
    marginBottom: 6,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLOR_BORDER,
  },
  sidebarGroupHeader: {
    fontSize: 10,
    fontWeight: '700',
    color: COLOR_SLATE,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 6,
    borderRadius: 6,
  },
  sidebarItemActive: {
    backgroundColor: COLOR_BLUE,
  },
  sidebarPip: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 8,
  },
  sidebarItemText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLOR_SLATE_DARK,
  },
  sidebarItemTextActive: {
    color: '#fff',
  },
  sidebarItemSub: {
    fontSize: 11,
    color: COLOR_SLATE,
    marginTop: 1,
  },
  sidebarDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLOR_PRIMARY,
    marginLeft: 6,
  },
  sidebarCount: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_SLATE,
    marginLeft: 6,
  },
  sidebarEmpty: {
    padding: 16,
    fontSize: 12,
    fontStyle: 'italic',
    color: COLOR_SLATE,
    textAlign: 'center',
  },

  pane: {
    flex: 1,
    minWidth: 0,
  },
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
  navBtnDisabled: {
    backgroundColor: '#f1f5f9',
  },
  paneCounter: {
    fontSize: 11,
    color: COLOR_SLATE,
    marginRight: 10,
  },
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
  latestBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_BLUE,
  },
  lessonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  lessonHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLOR_SLATE_DARK,
    flex: 1,
  },
  levelPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: COLOR_BLUE_BG,
    borderWidth: 1,
    borderColor: COLOR_BLUE,
    marginLeft: 8,
  },
  levelPillText: {
    color: COLOR_BLUE,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_SLATE,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    minHeight: 140,
    maxHeight: 320,
    borderWidth: 1,
    borderColor: COLOR_BORDER,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLOR_SLATE_DARK,
    backgroundColor: '#f8fafc',
  },
  metaText: {
    marginTop: 8,
    fontSize: 11,
    color: COLOR_SLATE,
    fontStyle: 'italic',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 14,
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
  btnPrimary: {
    backgroundColor: COLOR_PRIMARY,
  },
  btnPrimaryText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },

  allItem: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLOR_BORDER,
    backgroundColor: '#f8fafc',
    marginBottom: 10,
  },
  allFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLOR_SLATE,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  allFieldValue: {
    fontSize: 13,
    color: COLOR_SLATE_DARK,
    marginTop: 2,
    lineHeight: 18,
  },
});

export default BookingNotesCell;
