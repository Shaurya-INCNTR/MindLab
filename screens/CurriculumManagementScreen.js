/**
 * CurriculumManagementScreen
 * --------------------------
 * Admin screen to CRUD Levels and Skills (badges) for each subject (lesson type).
 *
 * Layout:
 *   - Top: subject picker (horizontal chips)
 *   - Body: list of Levels for that subject
 *       Each level row is expandable -> shows Skills with their badges
 *   - "Add level" and "Add skill" buttons open a small editor modal
 *
 * Works on both web and mobile (responsive).
 *
 * Endpoints:
 *   GET    /lesson-types
 *   GET    /admin/lesson-types/:typeId/levels
 *   POST   /admin/lesson-types/:typeId/levels
 *   PUT    /admin/levels/:levelId
 *   DELETE /admin/levels/:levelId
 *   GET    /admin/levels/:levelId/skills
 *   POST   /admin/levels/:levelId/skills
 *   PUT    /admin/skills/:skillId
 *   DELETE /admin/skills/:skillId
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Modal,
  SafeAreaView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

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

const ICON_CHOICES = [
  'ribbon-outline', 'medal-outline', 'trophy-outline', 'star-outline',
  'school-outline', 'book-outline', 'rocket-outline', 'flash-outline',
  'sparkles-outline', 'flame-outline', 'shield-checkmark-outline',
  'extension-puzzle-outline', 'bulb-outline', 'compass-outline',
  'musical-notes-outline', 'color-palette-outline', 'calculator-outline',
  'language-outline', 'analytics-outline',
];

const COLOR_CHOICES = [
  '#16a34a', '#0ea5e9', '#8b5cf6', '#ec4899',
  '#f59e0b', '#ef4444', '#14b8a6', '#6366f1',
  '#84cc16', '#f97316', '#a855f7', '#0f172a',
];

const CurriculumManagementScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 700;

  const [lessonTypes, setLessonTypes] = useState([]);
  const [selectedTypeId, setSelectedTypeId] = useState(null);
  const [loadingTypes, setLoadingTypes] = useState(true);

  const [levels, setLevels] = useState([]);
  const [loadingLevels, setLoadingLevels] = useState(false);
  const [expandedLevelId, setExpandedLevelId] = useState(null);
  const [skillsByLevel, setSkillsByLevel] = useState({}); // { levelId: [...] }

  const [levelEditor, setLevelEditor] = useState(null); // { mode, data }
  const [skillEditor, setSkillEditor] = useState(null); // { mode, levelId, data }

  // --- load subjects -------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(buildApiUrl('/lesson-types'));
        const data = await res.json();
        const types = data.lesson_types || [];
        setLessonTypes(types);
        if (types.length && selectedTypeId == null) {
          const chess = types.find(t => (t.name || '').toLowerCase() === 'chess');
          setSelectedTypeId((chess || types[0]).type_id);
        }
      } catch (e) {
        WebCompatibleAlert.alert('Error', 'Failed to load subjects.');
      } finally {
        setLoadingTypes(false);
      }
    })();
  }, []);

  // --- load levels for selected subject ------------------------------
  const loadLevels = useCallback(async (typeId) => {
    if (!typeId) return;
    try {
      setLoadingLevels(true);
      const res = await fetch(buildApiUrl(`/admin/lesson-types/${typeId}/levels`));
      const data = await res.json();
      setLevels(data.levels || []);
      setSkillsByLevel({});
      setExpandedLevelId(null);
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Failed to load levels.');
    } finally {
      setLoadingLevels(false);
    }
  }, []);

  useEffect(() => {
    if (selectedTypeId != null) loadLevels(selectedTypeId);
  }, [selectedTypeId, loadLevels]);

  // --- load skills for a level (lazy on expand) ----------------------
  const loadSkills = async (levelId) => {
    try {
      const res = await fetch(buildApiUrl(`/admin/levels/${levelId}/skills`));
      const data = await res.json();
      setSkillsByLevel(prev => ({ ...prev, [levelId]: data.skills || [] }));
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Failed to load skills.');
    }
  };

  const toggleLevel = (levelId) => {
    if (expandedLevelId === levelId) {
      setExpandedLevelId(null);
    } else {
      setExpandedLevelId(levelId);
      if (!skillsByLevel[levelId]) loadSkills(levelId);
    }
  };

  // --- Level CRUD ---------------------------------------------------
  const openLevelEditor = (level = null) => {
    setLevelEditor({
      mode: level ? 'edit' : 'create',
      data: level
        ? { ...level }
        : { name: '', description: '', sort_order: (levels.length + 1) * 10, is_active: true },
    });
  };

  const saveLevel = async () => {
    const { mode, data } = levelEditor || {};
    if (!data || !data.name?.trim()) {
      WebCompatibleAlert.alert('Required', 'Level name is required.');
      return;
    }
    try {
      const url = mode === 'edit'
        ? buildApiUrl(`/admin/levels/${data.level_id}`)
        : buildApiUrl(`/admin/lesson-types/${selectedTypeId}/levels`);
      const res = await fetch(url, {
        method: mode === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name.trim(),
          description: data.description ?? '',
          sort_order: parseInt(data.sort_order ?? 0, 10) || 0,
          is_active: !!data.is_active,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Save failed.');
      }
      setLevelEditor(null);
      loadLevels(selectedTypeId);
    } catch (e) {
      WebCompatibleAlert.alert('Error', e.message || 'Could not save level.');
    }
  };

  const deleteLevel = (level) => {
    WebCompatibleAlert.alert(
      'Delete level?',
      `Delete "${level.name}" and ALL its skills + badge awards? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetch(buildApiUrl(`/admin/levels/${level.level_id}`), {
                method: 'DELETE',
              });
              if (!res.ok) throw new Error('Delete failed.');
              loadLevels(selectedTypeId);
            } catch (e) {
              WebCompatibleAlert.alert('Error', e.message || 'Could not delete.');
            }
          },
        },
      ]
    );
  };

  // --- Skill CRUD ---------------------------------------------------
  const openSkillEditor = (levelId, skill = null) => {
    const existing = skillsByLevel[levelId] || [];
    setSkillEditor({
      mode: skill ? 'edit' : 'create',
      levelId,
      data: skill
        ? { ...skill }
        : {
            name: '',
            description: '',
            icon: 'ribbon-outline',
            badge_color: '#16a34a',
            sort_order: (existing.length + 1) * 10,
            is_active: true,
          },
    });
  };

  const saveSkill = async () => {
    const { mode, levelId, data } = skillEditor || {};
    if (!data || !data.name?.trim()) {
      WebCompatibleAlert.alert('Required', 'Skill name is required.');
      return;
    }
    try {
      const url = mode === 'edit'
        ? buildApiUrl(`/admin/skills/${data.skill_id}`)
        : buildApiUrl(`/admin/levels/${levelId}/skills`);
      const res = await fetch(url, {
        method: mode === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name.trim(),
          description: data.description ?? '',
          icon: data.icon || 'ribbon-outline',
          badge_color: data.badge_color || '#16a34a',
          sort_order: parseInt(data.sort_order ?? 0, 10) || 0,
          is_active: !!data.is_active,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Save failed.');
      }
      setSkillEditor(null);
      loadSkills(levelId);
      loadLevels(selectedTypeId); // refresh skill counts
    } catch (e) {
      WebCompatibleAlert.alert('Error', e.message || 'Could not save skill.');
    }
  };

  const deleteSkill = (levelId, skill) => {
    WebCompatibleAlert.alert(
      'Delete skill?',
      `Delete badge "${skill.name}" and all awards of it? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetch(buildApiUrl(`/admin/skills/${skill.skill_id}`), {
                method: 'DELETE',
              });
              if (!res.ok) throw new Error('Delete failed.');
              loadSkills(levelId);
              loadLevels(selectedTypeId);
            } catch (e) {
              WebCompatibleAlert.alert('Error', e.message || 'Could not delete.');
            }
          },
        },
      ]
    );
  };

  // -----------------------------------------------------------------
  return (
    <SafeAreaView style={styles.safe}>
      <LinearGradient colors={['#0f172a', '#1e293b']} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Curriculum</Text>
          <Text style={styles.headerSub}>Levels & Badges per subject</Text>
        </View>
      </LinearGradient>

      {/* Subject picker */}
      <View style={styles.subjectBar}>
        {loadingTypes ? (
          <ActivityIndicator color={C.primary} />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {lessonTypes.map(t => (
              <TouchableOpacity
                key={t.type_id}
                onPress={() => setSelectedTypeId(t.type_id)}
                style={[
                  styles.chip,
                  selectedTypeId === t.type_id && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    selectedTypeId === t.type_id && styles.chipTextActive,
                  ]}
                >
                  {t.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Levels list */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Levels</Text>
          <TouchableOpacity onPress={() => openLevelEditor(null)} style={styles.addBtn}>
            <Ionicons name="add" size={16} color="#fff" />
            <Text style={styles.addBtnText}>Add level</Text>
          </TouchableOpacity>
        </View>

        {loadingLevels ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={C.primary} size="large" />
          </View>
        ) : levels.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="layers-outline" size={36} color={C.slate} />
            <Text style={styles.emptyText}>No levels yet. Add the first one.</Text>
          </View>
        ) : (
          levels.map(lvl => {
            const isOpen = expandedLevelId === lvl.level_id;
            const skills = skillsByLevel[lvl.level_id] || [];
            return (
              <View key={lvl.level_id} style={styles.levelCard}>
                <TouchableOpacity
                  style={styles.levelHead}
                  activeOpacity={0.85}
                  onPress={() => toggleLevel(lvl.level_id)}
                >
                  <Ionicons
                    name={isOpen ? 'chevron-down' : 'chevron-forward'}
                    size={20}
                    color={C.slate}
                  />
                  <View style={{ flex: 1, marginLeft: 6 }}>
                    <Text style={styles.levelName}>
                      {lvl.name}
                      {!lvl.is_active && (
                        <Text style={styles.inactiveTag}>  (inactive)</Text>
                      )}
                    </Text>
                    {!!lvl.description && (
                      <Text style={styles.levelDesc} numberOfLines={isOpen ? 0 : 1}>
                        {lvl.description}
                      </Text>
                    )}
                  </View>
                  <View style={styles.skillCountBadge}>
                    <Ionicons name="ribbon" size={12} color={C.primaryDark} />
                    <Text style={styles.skillCountText}>{lvl.skill_count || 0}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => openLevelEditor(lvl)}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="create-outline" size={18} color={C.slate} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => deleteLevel(lvl)}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={C.red} />
                  </TouchableOpacity>
                </TouchableOpacity>

                {isOpen && (
                  <View style={styles.skillsArea}>
                    <View style={styles.skillsHeader}>
                      <Text style={styles.skillsTitle}>Skills (badges)</Text>
                      <TouchableOpacity
                        onPress={() => openSkillEditor(lvl.level_id, null)}
                        style={[styles.addBtn, { backgroundColor: C.primaryDark }]}
                      >
                        <Ionicons name="add" size={14} color="#fff" />
                        <Text style={[styles.addBtnText, { fontSize: 12 }]}>Add skill</Text>
                      </TouchableOpacity>
                    </View>

                    {!skillsByLevel[lvl.level_id] ? (
                      <ActivityIndicator color={C.primary} style={{ marginVertical: 10 }} />
                    ) : skills.length === 0 ? (
                      <Text style={styles.emptyHint}>No skills yet. Add the first one.</Text>
                    ) : (
                      <View style={styles.skillGrid}>
                        {skills.map(s => (
                          <View
                            key={s.skill_id}
                            style={[
                              styles.skillTile,
                              { borderColor: s.badge_color || C.primary },
                            ]}
                          >
                            <Ionicons
                              name={s.icon || 'ribbon-outline'}
                              size={26}
                              color={s.badge_color || C.primary}
                            />
                            <Text style={styles.skillTileName} numberOfLines={2}>
                              {s.name}
                            </Text>
                            <View style={styles.skillActions}>
                              <TouchableOpacity
                                onPress={() => openSkillEditor(lvl.level_id, s)}
                                style={styles.iconBtnSm}
                              >
                                <Ionicons name="create-outline" size={14} color={C.slate} />
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() => deleteSkill(lvl.level_id, s)}
                                style={styles.iconBtnSm}
                              >
                                <Ionicons name="trash-outline" size={14} color={C.red} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Level editor modal */}
      <EditorModal
        visible={!!levelEditor}
        title={levelEditor?.mode === 'edit' ? 'Edit Level' : 'Add Level'}
        onClose={() => setLevelEditor(null)}
        onSave={saveLevel}
      >
        {levelEditor && (
          <>
            <Field
              label="Name *"
              value={levelEditor.data.name}
              onChange={(v) => setLevelEditor(s => ({ ...s, data: { ...s.data, name: v } }))}
              placeholder="e.g. Intermediate"
            />
            <Field
              label="Description"
              value={levelEditor.data.description || ''}
              onChange={(v) => setLevelEditor(s => ({ ...s, data: { ...s.data, description: v } }))}
              placeholder="What does this level cover?"
              multiline
            />
            <Field
              label="Sort order"
              value={String(levelEditor.data.sort_order ?? 0)}
              onChange={(v) => setLevelEditor(s => ({ ...s, data: { ...s.data, sort_order: v.replace(/[^0-9]/g, '') } }))}
              keyboardType="numeric"
            />
            <ToggleRow
              label="Active"
              value={!!levelEditor.data.is_active}
              onChange={(v) => setLevelEditor(s => ({ ...s, data: { ...s.data, is_active: v } }))}
            />
          </>
        )}
      </EditorModal>

      {/* Skill editor modal */}
      <EditorModal
        visible={!!skillEditor}
        title={skillEditor?.mode === 'edit' ? 'Edit Skill' : 'Add Skill'}
        onClose={() => setSkillEditor(null)}
        onSave={saveSkill}
      >
        {skillEditor && (
          <>
            <Field
              label="Name *"
              value={skillEditor.data.name}
              onChange={(v) => setSkillEditor(s => ({ ...s, data: { ...s.data, name: v } }))}
              placeholder="e.g. Knight Fork"
            />
            <Field
              label="Description"
              value={skillEditor.data.description || ''}
              onChange={(v) => setSkillEditor(s => ({ ...s, data: { ...s.data, description: v } }))}
              placeholder="What does the student learn / demonstrate?"
              multiline
            />

            <Text style={styles.fieldLabel}>Icon</Text>
            <View style={styles.iconPicker}>
              {ICON_CHOICES.map(ic => (
                <TouchableOpacity
                  key={ic}
                  onPress={() => setSkillEditor(s => ({ ...s, data: { ...s.data, icon: ic } }))}
                  style={[
                    styles.iconChoice,
                    skillEditor.data.icon === ic && {
                      borderColor: skillEditor.data.badge_color || C.primary,
                      backgroundColor: (skillEditor.data.badge_color || C.primary) + '20',
                    },
                  ]}
                >
                  <Ionicons
                    name={ic}
                    size={22}
                    color={skillEditor.data.icon === ic ? (skillEditor.data.badge_color || C.primary) : C.slate}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Color</Text>
            <View style={styles.colorPicker}>
              {COLOR_CHOICES.map(co => (
                <TouchableOpacity
                  key={co}
                  onPress={() => setSkillEditor(s => ({ ...s, data: { ...s.data, badge_color: co } }))}
                  style={[
                    styles.colorChoice,
                    { backgroundColor: co },
                    skillEditor.data.badge_color === co && styles.colorChoiceActive,
                  ]}
                >
                  {skillEditor.data.badge_color === co && (
                    <Ionicons name="checkmark" size={14} color="#fff" />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <Field
              label="Sort order"
              value={String(skillEditor.data.sort_order ?? 0)}
              onChange={(v) => setSkillEditor(s => ({ ...s, data: { ...s.data, sort_order: v.replace(/[^0-9]/g, '') } }))}
              keyboardType="numeric"
            />
            <ToggleRow
              label="Active"
              value={!!skillEditor.data.is_active}
              onChange={(v) => setSkillEditor(s => ({ ...s, data: { ...s.data, is_active: v } }))}
            />
          </>
        )}
      </EditorModal>
    </SafeAreaView>
  );
};

// ---------------- Helpers ----------------

const Field = ({ label, value, onChange, multiline, keyboardType, placeholder }) => (
  <View style={{ marginBottom: 12 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor="#94a3b8"
      multiline={!!multiline}
      keyboardType={keyboardType || 'default'}
      style={[styles.input, multiline && { minHeight: 70, textAlignVertical: 'top' }]}
    />
  </View>
);

const ToggleRow = ({ label, value, onChange }) => (
  <TouchableOpacity
    onPress={() => onChange(!value)}
    style={styles.toggleRow}
    activeOpacity={0.7}
  >
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={[styles.toggle, value && styles.toggleOn]}>
      <View style={[styles.toggleKnob, value && styles.toggleKnobOn]} />
    </View>
  </TouchableOpacity>
);

const EditorModal = ({ visible, title, onClose, onSave, children }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <View style={styles.editorCard}>
        <View style={styles.editorHead}>
          <Text style={styles.editorTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={C.slate} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {children}
        </ScrollView>
        <View style={styles.editorFoot}>
          <TouchableOpacity onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onSave} style={styles.saveBtn}>
            <Text style={styles.saveText}>Save</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.pageBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  backBtn: { padding: 6, marginRight: 6 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#cbd5e1', fontSize: 12 },

  subjectBar: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    marginRight: 8,
    backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: C.primaryLight, borderColor: C.primary },
  chipText: { color: C.slate, fontWeight: '600' },
  chipTextActive: { color: C.primaryDark },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: C.slateDark },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  loadingBox: { padding: 30, alignItems: 'center' },
  emptyBox: { padding: 30, alignItems: 'center' },
  emptyText: { color: C.slate, marginTop: 8 },
  emptyHint: { color: C.slate, fontStyle: 'italic', padding: 10 },

  levelCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },
  levelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  levelName: { fontSize: 15, fontWeight: '700', color: C.slateDark },
  inactiveTag: { color: C.amber, fontWeight: '600', fontSize: 12 },
  levelDesc: { color: C.slate, fontSize: 12, marginTop: 2 },
  skillCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    marginHorizontal: 6,
  },
  skillCountText: { fontWeight: '700', color: C.primaryDark, fontSize: 12 },
  iconBtn: { padding: 6 },
  iconBtnSm: { padding: 4 },

  skillsArea: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.pageBg,
  },
  skillsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  skillsTitle: { fontWeight: '700', color: C.slateDark, fontSize: 13 },
  skillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skillTile: {
    width: 130,
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  skillTileName: {
    fontSize: 12,
    fontWeight: '600',
    color: C.slateDark,
    textAlign: 'center',
    marginTop: 4,
  },
  skillActions: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 6,
  },

  // editor modal
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  editorCard: {
    backgroundColor: '#fff',
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderRadius: 12,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 10px 30px rgba(15, 23, 42, 0.25)' }
      : {
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }),
  },
  editorHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  editorTitle: { fontSize: 16, fontWeight: '700', color: C.slateDark },
  editorFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  cancelText: { color: C.slate, fontWeight: '700' },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: C.primary,
  },
  saveText: { color: '#fff', fontWeight: '700' },

  fieldLabel: { fontSize: 12, fontWeight: '700', color: C.slate, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: C.slateDark,
    backgroundColor: '#fff',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  toggle: {
    width: 40, height: 22, borderRadius: 11, backgroundColor: '#e2e8f0',
    padding: 2, justifyContent: 'center',
  },
  toggleOn: { backgroundColor: C.primary },
  toggleKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' },
  toggleKnobOn: { transform: [{ translateX: 18 }] },

  iconPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  iconChoice: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  colorPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  colorChoice: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorChoiceActive: { borderColor: '#0f172a' },
});

export default CurriculumManagementScreen;
