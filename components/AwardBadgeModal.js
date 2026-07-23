/**
 * AwardBadgeModal
 * ---------------
 * Shared modal used by:
 *   - Booking row "Badges" link (BookingManagement / InstructorClasses / InstructorBookings)
 *   - "My Students" screen (instructor) - drill-in to a learner+subject
 *   - "My Progress" screen (student / parent) - read-only view
 *
 * Shows the learner's progress for one subject: every Level, every Skill,
 * with a green check when awarded. Instructors / admins can tap a skill
 * to toggle the award.
 *
 * Backend used:
 *   GET    /learner/skill-progress?student_id&type_id[&dependent_id]
 *   POST   /instructor/student-skill-awards
 *   DELETE /instructor/student-skill-awards/<award_id>
 *
 * Props:
 *   visible        bool
 *   onClose        () => void
 *   studentId      string  (required)
 *   dependentId    number | null
 *   typeId         number  (required)
 *   subjectName    string
 *   learnerName    string
 *   instructorId   number | null   - stamped on awards when present
 *   readOnly       bool            - student/parent view
 *   onChange       () => void      - parent can refresh after a change
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from './WebCompatibleAlert';

const C = {
  primary: '#16a34a',
  primaryDark: '#15803d',
  primaryLight: '#ecfdf5',
  border: '#e2e8f0',
  slate: '#64748b',
  slateDark: '#0f172a',
  amber: '#f59e0b',
  red: '#ef4444',
  cardBg: '#ffffff',
  pageBg: '#f8fafc',
};

const AwardBadgeModal = ({
  visible,
  onClose,
  studentId,
  dependentId = null,
  typeId,
  subjectName = '',
  learnerName = '',
  instructorId = null,
  readOnly = false,
  onChange,
}) => {
  const [loading, setLoading] = useState(false);
  const [busySkillId, setBusySkillId] = useState(null);
  const [levels, setLevels] = useState([]);
  const [error, setError] = useState(null);

  const fetchProgress = useCallback(async () => {
    if (!studentId || !typeId) return;
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        student_id: String(studentId),
        type_id: String(typeId),
      });
      if (dependentId != null) params.append('dependent_id', String(dependentId));
      const res = await fetch(buildApiUrl(`/learner/skill-progress?${params.toString()}`));
      if (!res.ok) throw new Error(`Failed to load progress (${res.status})`);
      const data = await res.json();
      setLevels(data.levels || []);
    } catch (e) {
      setError(e.message || 'Could not load progress.');
    } finally {
      setLoading(false);
    }
  }, [studentId, typeId, dependentId]);

  useEffect(() => {
    if (visible) fetchProgress();
  }, [visible, fetchProgress]);

  const toggleAward = async (skill) => {
    if (readOnly) return;
    try {
      setBusySkillId(skill.skill_id);
      if (skill.awarded && skill.award_id) {
        const res = await fetch(
          buildApiUrl(`/instructor/student-skill-awards/${skill.award_id}`),
          { method: 'DELETE' }
        );
        if (!res.ok) throw new Error(`Revoke failed (${res.status})`);
      } else {
        const res = await fetch(buildApiUrl('/instructor/student-skill-awards'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: studentId,
            dependent_id: dependentId ?? null,
            skill_id: skill.skill_id,
            awarded_by_instructor_id: instructorId || null,
          }),
        });
        if (!res.ok) throw new Error(`Award failed (${res.status})`);
      }
      await fetchProgress();
      if (typeof onChange === 'function') onChange();
    } catch (e) {
      WebCompatibleAlert.alert('Error', e.message || 'Could not update badge.');
    } finally {
      setBusySkillId(null);
    }
  };

  const totalEarned = levels.reduce((s, l) => s + (l.earned_count || 0), 0);
  const totalSkills = levels.reduce((s, l) => s + (l.total_count || 0), 0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {subjectName ? `${subjectName} - Badges` : 'Badges'}
              </Text>
              {!!learnerName && (
                <Text style={styles.subtitle} numberOfLines={1}>{learnerName}</Text>
              )}
            </View>
            <View style={styles.totalsBadge}>
              <Ionicons name="medal" size={14} color={C.primaryDark} />
              <Text style={styles.totalsText}>{totalEarned}/{totalSkills}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={C.slate} />
            </TouchableOpacity>
          </View>

          {/* Body */}
          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={C.primary} />
              <Text style={{ color: C.slate, marginTop: 8 }}>Loading badges...</Text>
            </View>
          ) : error ? (
            <View style={styles.loadingBox}>
              <Ionicons name="alert-circle-outline" size={28} color={C.red} />
              <Text style={{ color: C.red, marginTop: 8, textAlign: 'center' }}>{error}</Text>
              <TouchableOpacity onPress={fetchProgress} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : levels.length === 0 ? (
            <View style={styles.loadingBox}>
              <Ionicons name="ribbon-outline" size={36} color={C.slate} />
              <Text style={{ color: C.slate, marginTop: 8, textAlign: 'center' }}>
                No levels are configured for this subject yet.
                {'\n'}Admin can add them under "Curriculum".
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 16 }}>
              {levels.map((lvl) => {
                const pct = lvl.total_count
                  ? Math.round((lvl.earned_count / lvl.total_count) * 100)
                  : 0;
                return (
                  <View key={lvl.level_id} style={styles.levelBlock}>
                    <View style={styles.levelHeader}>
                      <Text style={styles.levelName}>{lvl.name}</Text>
                      <Text style={styles.levelCount}>
                        {lvl.earned_count}/{lvl.total_count}
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>

                    {lvl.skills.length === 0 ? (
                      <Text style={styles.emptySkills}>
                        No skills configured for this level yet.
                      </Text>
                    ) : (
                      <View style={styles.skillsGrid}>
                        {lvl.skills.map((s) => {
                          const awarded = !!s.awarded;
                          const busy = busySkillId === s.skill_id;
                          return (
                            <TouchableOpacity
                              key={s.skill_id}
                              activeOpacity={readOnly ? 1 : 0.7}
                              onPress={readOnly ? undefined : () => toggleAward(s)}
                              disabled={readOnly || busy}
                              style={[
                                styles.skillCard,
                                awarded && {
                                  backgroundColor: (s.badge_color || C.primary) + '15',
                                  borderColor: s.badge_color || C.primary,
                                },
                              ]}
                            >
                              {busy ? (
                                <ActivityIndicator size="small" color={C.primary} />
                              ) : (
                                <Ionicons
                                  name={s.icon || 'ribbon-outline'}
                                  size={24}
                                  color={awarded ? (s.badge_color || C.primary) : '#94a3b8'}
                                />
                              )}
                              <Text
                                style={[
                                  styles.skillName,
                                  awarded && { color: C.slateDark, fontWeight: '700' },
                                ]}
                                numberOfLines={2}
                              >
                                {s.name}
                              </Text>
                              {awarded && (
                                <View
                                  style={[
                                    styles.checkBadge,
                                    { backgroundColor: s.badge_color || C.primary },
                                  ]}
                                >
                                  <Ionicons name="checkmark" size={12} color="#fff" />
                                </View>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          {/* Footer */}
          <View style={styles.footer}>
            {!readOnly && (
              <Text style={styles.footerHint}>Tap a badge to award / revoke.</Text>
            )}
            <TouchableOpacity onPress={onClose} style={styles.doneBtn}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: C.cardBg,
    borderRadius: 14,
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 10px 30px rgba(15, 23, 42, 0.25)' }
      : {
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 8,
  },
  title: { fontSize: 16, fontWeight: '700', color: C.slateDark },
  subtitle: { fontSize: 12, color: C.slate, marginTop: 2 },
  totalsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: C.primaryLight,
    gap: 4,
  },
  totalsText: { fontSize: 12, fontWeight: '700', color: C.primaryDark },
  closeBtn: { padding: 6, marginLeft: 4 },
  loadingBox: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  retryBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: C.primary,
    borderRadius: 8,
  },
  retryText: { color: '#fff', fontWeight: '700' },
  scroll: { paddingHorizontal: 14, paddingTop: 10 },
  levelBlock: {
    marginBottom: 16,
    backgroundColor: C.pageBg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  levelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  levelName: { fontSize: 14, fontWeight: '700', color: C.slateDark },
  levelCount: { fontSize: 12, color: C.slate, fontWeight: '600' },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: { height: 6, backgroundColor: C.primary },
  emptySkills: {
    fontSize: 12,
    color: C.slate,
    fontStyle: 'italic',
    padding: 8,
  },
  skillsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillCard: {
    width: 110,
    minHeight: 92,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  skillName: {
    fontSize: 11,
    color: C.slate,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 2,
  },
  checkBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: '#fff',
  },
  footerHint: { fontSize: 12, color: C.slate, flex: 1 },
  doneBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: C.primary,
  },
  doneText: { color: '#fff', fontWeight: '700' },
});

export default AwardBadgeModal;
