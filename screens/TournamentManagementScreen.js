import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity,
  TextInput, Modal, FlatList, Platform, ActivityIndicator, Switch,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import SystemSettings from '../utils/SystemSettings';
import ActivityTracker from '../utils/ActivityTracker';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Load DateTimePicker only on native — it throws on web
let DateTimePicker = null;
if (Platform.OS !== 'web') {
  try { DateTimePicker = require('@react-native-community/datetimepicker').default; } catch (_) {}
}

const IS_WEB = Platform.OS === 'web';

const C = {
  bg1: '#f8fafc', bg2: '#f1f5f9', bg3: '#e2e8f0', bg4: '#cbd5e1',
  white: '#ffffff',
  charcoal: '#0f172a',
  slate: '#475569',
  muted: '#94a3b8',
  border: '#e2e8f0',
  borderFocus: '#0284c7',
  blue: '#0284c7',
  blueLt: '#e0f2fe',
  green: '#059669',
  red: '#dc2626',
  redLt: '#fef2f2',
  amber: '#d97706',
  amberLt: '#fffbeb',
};

const TIME_CONTROL_OPTIONS = [
  'Classical','Rapid','Blitz','Bullet','Armageddon',
  'Correspondence','Fischer Random','King of the Hill',
  'Three-Check','Atomic','Horde','Racing Kings','Antichess','Custom',
];

const FORM_KEY = 'tournamentFormData_v2';

function formatDateDisplay(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

const DEFAULT_TIERS = [
  { label: 'Early Bird', fee: '', days_before: '14' },
  { label: 'Standard', fee: '', days_before: '5' },
  { label: 'Day-Of', fee: '', days_before: '0' },
];

export default function TournamentManagementScreen({ navigation }) {
  // ── form fields ───────────────────────────────────────────────
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [format, setFormat] = useState('');
  const [timeControlType, setTimeControlType] = useState('');
  const [timeControlDuration, setTimeControlDuration] = useState('');
  const [sections, setSections] = useState('');
  const [rounds, setRounds] = useState('');
  const [prizes, setPrizes] = useState('');
  const [level, setLevel] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [entryFee, setEntryFee] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');

  // ── tiered pricing ────────────────────────────────────────────
  const [useTiers, setUseTiers] = useState(false);
  const [tiers, setTiers] = useState([...DEFAULT_TIERS]);

  // ── ui state ──────────────────────────────────────────────────
  const [openDateField, setOpenDateField] = useState(null);
  const [showTimeControlModal, setShowTimeControlModal] = useState(false);
  const [errors, setErrors] = useState({});
  const [errorBanner, setErrorBanner] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    loadSaved();
    checkMaintenance();
  }, []);

  const checkMaintenance = async () => {
    const isMaint = await SystemSettings.isMaintenanceMode();
    if (isMaint) WebCompatibleAlert.alert('Maintenance Mode', 'Some features may be unavailable.');
  };

  const loadSaved = async () => {
    try {
      const raw = await AsyncStorage.getItem(FORM_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      const age = (Date.now() - new Date(d.ts).getTime()) / 3600000;
      if (age > 24) return;
      setName(d.name || '');
      setDescription(d.description || '');
      setStartDate(d.startDate || '');
      setEndDate(d.endDate || '');
      setStartTime(d.startTime || '');
      setFormat(d.format || '');
      setTimeControlType(d.timeControlType || '');
      setTimeControlDuration(d.timeControlDuration || '');
      setSections(d.sections || '');
      setRounds(d.rounds || '');
      setPrizes(d.prizes || '');
      setLevel(d.level || '');
      setTargetAudience(d.targetAudience || '');
      setEntryFee(d.entryFee || '');
      setMaxParticipants(d.maxParticipants || '');
      setUseTiers(d.useTiers || false);
      setTiers(d.tiers || [...DEFAULT_TIERS]);
      setRestored(true);
    } catch (_) {}
  };

  const saveDraft = useCallback(async () => {
    try {
      await AsyncStorage.setItem(FORM_KEY, JSON.stringify({
        name, description, startDate, endDate, startTime,
        format, timeControlType, timeControlDuration, sections, rounds,
        prizes, level, targetAudience, entryFee, maxParticipants, useTiers, tiers,
        ts: new Date().toISOString(),
      }));
    } catch (_) {}
  }, [name, description, startDate, endDate, startTime, format,
      timeControlType, timeControlDuration, sections, rounds, prizes, level,
      targetAudience, entryFee, maxParticipants, useTiers, tiers]);

  useEffect(() => { saveDraft(); }, [saveDraft]);

  const clearForm = async () => {
    await AsyncStorage.removeItem(FORM_KEY);
    setName(''); setDescription(''); setStartDate('');
    setEndDate(''); setStartTime(''); setFormat(''); setTimeControlType('');
    setTimeControlDuration(''); setSections(''); setRounds(''); setPrizes('');
    setLevel(''); setTargetAudience(''); setEntryFee(''); setMaxParticipants('');
    setUseTiers(false); setTiers([...DEFAULT_TIERS]);
    setErrors({}); setErrorBanner(''); setRestored(false);
  };

  // ── date field renderer ───────────────────────────────────────
  const renderDateField = (fieldKey, value, setter, { placeholder = 'YYYY-MM-DD', required = false } = {}) => {
    const hasError = !!errors[fieldKey];
    if (IS_WEB) {
      return React.createElement('input', {
        type: 'date',
        value: value || '',
        onChange: (e) => { setter(e.target.value); setErrors(prev => ({ ...prev, [fieldKey]: null })); },
        style: {
          width: '100%', boxSizing: 'border-box',
          backgroundColor: hasError ? '#fef2f2' : C.white,
          border: `1.5px solid ${hasError ? C.red : C.border}`,
          borderRadius: 10, padding: '11px 14px',
          color: value ? C.charcoal : C.muted,
          fontSize: 15, fontFamily: 'inherit', outline: 'none',
          cursor: 'pointer',
        },
      });
    }
    return (
      <>
        <TouchableOpacity
          style={[styles.input, hasError && styles.inputError]}
          onPress={() => setOpenDateField(fieldKey)}
          activeOpacity={0.7}
        >
          <Text style={[styles.inputText, !value && styles.placeholderText]}>
            {value ? formatDateDisplay(value) : placeholder}
          </Text>
          <Ionicons name="calendar-outline" size={18} color={C.blue} />
        </TouchableOpacity>
        {openDateField === fieldKey && DateTimePicker && (
          <DateTimePicker
            value={value ? new Date(`${value}T00:00:00`) : new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event, selected) => {
              setOpenDateField(Platform.OS === 'ios' ? fieldKey : null);
              if (selected) {
                setter(selected.toISOString().slice(0, 10));
                setErrors(prev => ({ ...prev, [fieldKey]: null }));
              }
            }}
          />
        )}
      </>
    );
  };

  // ── tier helpers ──────────────────────────────────────────────
  const updateTier = (idx, key, val) => {
    setTiers(prev => prev.map((t, i) => i === idx ? { ...t, [key]: val } : t));
  };
  const addTier = () => setTiers(prev => [...prev, { label: '', fee: '', days_before: '' }]);
  const removeTier = (idx) => setTiers(prev => prev.filter((_, i) => i !== idx));

  // ── validation ────────────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!name.trim()) e.name = 'Tournament name is required';
    if (!startDate) e.startDate = 'Start date is required';
    if (!endDate) e.endDate = 'End date is required';
    if (startDate && endDate && endDate < startDate) e.endDate = 'End date must be on or after start date';
    if (useTiers) {
      tiers.forEach((t, i) => {
        if (!t.fee || isNaN(parseFloat(t.fee))) e[`tier_fee_${i}`] = 'Enter a valid price';
        if (t.days_before === '' || isNaN(parseInt(t.days_before))) e[`tier_days_${i}`] = 'Enter days';
      });
    } else {
      if (entryFee && isNaN(parseFloat(entryFee))) e.entryFee = 'Enter a valid amount';
    }
    if (maxParticipants && (!/^\d+$/.test(maxParticipants.trim()) || parseInt(maxParticipants, 10) < 1)) {
      e.maxParticipants = 'Enter a valid whole number';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── submit ────────────────────────────────────────────────────
  const handleCreate = async () => {
    const canCreate = await SystemSettings.canCreateTournaments();
    if (!canCreate) {
      WebCompatibleAlert.alert('Disabled', 'Tournament creation is disabled by the system administrator.');
      return;
    }
    setErrorBanner('');
    if (!validate()) { setErrorBanner('Please fix the errors below before creating the tournament.'); return; }

    setIsCreating(true);
    try {
      const payload = {
        tournament_name: name.trim(),
        tournament_description: description.trim() || null,
        status: 'ACTIVE',
        start_date: startDate,
        end_date: endDate,
        start_time: startTime.trim() || null,
        format_type: format.trim() || null,
        time_control_type: timeControlType || null,
        time_control_duration: timeControlDuration.trim() || null,
        sections: sections.trim() || null,
        rounds: rounds.trim() || null,
        prizes: prizes.trim() || null,
        tournament_level: level.trim() || null,
        target_audience: targetAudience.trim() || null,
        entry_fee: useTiers ? 0 : (parseFloat(entryFee) || 0),
        number_of_participants: maxParticipants.trim() ? parseInt(maxParticipants, 10) : null,
        pricing_tiers: useTiers
          ? tiers
              .map(t => ({ label: t.label.trim() || 'Tier', fee: parseFloat(t.fee), days_before: parseInt(t.days_before) }))
              .sort((a, b) => b.days_before - a.days_before)
          : null,
      };

      const res = await fetch(buildApiUrl('tournaments'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.status === 201) {
        await clearForm();
        navigation.goBack();
      } else {
        setErrorBanner(data.error || 'Failed to create tournament. Please try again.');
      }
    } catch {
      setErrorBanner('Could not connect to server. Check your connection and try again.');
    } finally {
      setIsCreating(false);
    }
  };

  // ── render helpers ────────────────────────────────────────────
  const renderSectionCard = (title, icon, children) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name={icon} size={18} color={C.blue} style={{ marginRight: 8 }} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      <View style={styles.cardBody}>{children}</View>
    </View>
  );

  const renderField = (label, required, children, errorKey) => (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>
        {label}{required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      {children}
      {errorKey && errors[errorKey] ? <Text style={styles.errorText}>{errors[errorKey]}</Text> : null}
    </View>
  );

  const renderTextInput = (value, setter, { placeholder = '', multiline = false, keyboard = 'default', errorKey = null } = {}) => (
    <TextInput
      style={[styles.input, multiline && styles.multilineInput, errors[errorKey] && styles.inputError]}
      value={value}
      onChangeText={(v) => { setter(v); if (errorKey) setErrors(p => ({ ...p, [errorKey]: null })); }}
      placeholder={placeholder}
      placeholderTextColor={C.muted}
      multiline={multiline}
      numberOfLines={multiline ? 3 : 1}
      keyboardType={keyboard}
      autoCorrect={false}
    />
  );

  return (
    <ActivityTracker>
      <LinearGradient colors={[C.bg1, C.bg2, C.bg3, C.bg4]} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color={C.charcoal} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="trophy" size={20} color={C.charcoal} style={{ marginRight: 8 }} />
              <Text style={styles.headerTitle}>Create Tournament</Text>
            </View>
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => WebCompatibleAlert.alert('Clear Form', 'Reset all fields?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: clearForm },
              ])}
            >
              <Ionicons name="refresh" size={20} color={C.slate} />
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={IS_WEB ? undefined : Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Restored draft banner */}
              {restored && (
                <View style={styles.infoBanner}>
                  <Ionicons name="information-circle-outline" size={16} color={C.blue} />
                  <Text style={styles.infoBannerText}>Previous draft restored.</Text>
                  <TouchableOpacity onPress={() => setRestored(false)}>
                    <Ionicons name="close" size={16} color={C.blue} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Error banner */}
              {!!errorBanner && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color={C.red} />
                  <Text style={styles.errorBannerText}>{errorBanner}</Text>
                  <TouchableOpacity onPress={() => setErrorBanner('')}>
                    <Ionicons name="close" size={16} color={C.red} />
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Basic Information ─────────────────────────── */}
              {renderSectionCard('Basic Information', 'document-text-outline', <>
                {renderField('Tournament Name', true,
                  renderTextInput(name, setName, { placeholder: 'e.g. July Rapid Open', errorKey: 'name' }),
                  'name'
                )}
                {renderField('Description', false,
                  renderTextInput(description, setDescription, { placeholder: 'Optional — shown on the registration page', multiline: true })
                )}
              </>)}

              {/* ── Schedule ──────────────────────────────────── */}
              {renderSectionCard('Schedule', 'calendar-outline', <>
                {renderField('Start Date', true,
                  renderDateField('startDate', startDate, setStartDate, { placeholder: 'Select start date', required: true }),
                  'startDate'
                )}
                {renderField('End Date', true,
                  renderDateField('endDate', endDate, setEndDate, { placeholder: 'Select end date', required: true }),
                  'endDate'
                )}
                {renderField('Start Time', false,
                  renderTextInput(startTime, setStartTime, { placeholder: 'HH:MM  (e.g. 09:00)' })
                )}
              </>)}

              {/* ── Tournament Details ────────────────────────── */}
              {renderSectionCard('Tournament Details', 'chess-outline', <>
                {renderField('Format', false,
                  renderTextInput(format, setFormat, { placeholder: 'e.g. Swiss System, Round Robin' })
                )}
                {renderField('Time Control Type', false, <>
                  <TouchableOpacity
                    style={[styles.input, styles.pickerRow]}
                    onPress={() => setShowTimeControlModal(true)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.inputText, !timeControlType && styles.placeholderText]}>
                      {timeControlType || 'Select time control type'}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color={C.slate} />
                  </TouchableOpacity>
                </>)}
                {renderField('Time Control Duration', false,
                  renderTextInput(timeControlDuration, setTimeControlDuration, { placeholder: 'e.g. 90+30, 15+10, 5+3' })
                )}
                {renderField('Sections', false,
                  renderTextInput(sections, setSections, { placeholder: 'e.g. Open, Under 1600, Under 1200' })
                )}
                {renderField('Rounds', false,
                  renderTextInput(rounds, setRounds, { placeholder: 'e.g. 6 Rounds' })
                )}
                {renderField('Max Participants', false,
                  renderTextInput(maxParticipants, setMaxParticipants, { placeholder: 'Leave blank for unlimited', keyboard: 'numeric', errorKey: 'maxParticipants' }),
                  'maxParticipants'
                )}
                {renderField('Prizes', false,
                  renderTextInput(prizes, setPrizes, { placeholder: 'e.g. Trophies for Top 3, $500 in Cash', multiline: true })
                )}
                {renderField('Level', false,
                  renderTextInput(level, setLevel, { placeholder: 'e.g. Beginner, Intermediate, Open' })
                )}
                {renderField('Target Audience', false,
                  renderTextInput(targetAudience, setTargetAudience, { placeholder: 'e.g. Kids, Adults, All' })
                )}
              </>)}

              {/* ── Pricing ───────────────────────────────────── */}
              {renderSectionCard('Registration & Pricing', 'pricetag-outline', <>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.switchLabel}>Tiered Pricing</Text>
                    <Text style={styles.switchDesc}>Charge more the later someone registers</Text>
                  </View>
                  <Switch
                    value={useTiers}
                    onValueChange={setUseTiers}
                    trackColor={{ false: '#cbd5e1', true: C.blue }}
                    thumbColor="#fff"
                  />
                </View>

                {!useTiers && (
                  renderField('Entry Fee ($)', false,
                    renderTextInput(entryFee, setEntryFee, {
                      placeholder: '0.00', keyboard: 'decimal-pad', errorKey: 'entryFee'
                    }),
                    'entryFee'
                  )
                )}

                {useTiers && (
                  <View style={styles.tiersWrap}>
                    <Text style={styles.tiersHint}>
                      Set price tiers from most advance notice (lowest price) to day-of (highest price).
                      The applicable price is determined automatically at registration time.
                    </Text>

                    {tiers.map((t, i) => (
                      <View key={i} style={styles.tierCard}>
                        <View style={styles.tierHeaderRow}>
                          <View style={styles.tierBadge}>
                            <Text style={styles.tierBadgeText}>Tier {i + 1}</Text>
                          </View>
                          {tiers.length > 1 && (
                            <TouchableOpacity onPress={() => removeTier(i)} style={styles.tierRemove}>
                              <Ionicons name="close-circle" size={20} color={C.red} />
                            </TouchableOpacity>
                          )}
                        </View>

                        <View style={styles.tierRow}>
                          <View style={[styles.fieldWrap, { flex: 2, marginRight: 10 }]}>
                            <Text style={styles.fieldLabel}>Label</Text>
                            <TextInput
                              style={styles.input}
                              value={t.label}
                              onChangeText={v => updateTier(i, 'label', v)}
                              placeholder="e.g. Early Bird"
                              placeholderTextColor={C.muted}
                            />
                          </View>
                          <View style={[styles.fieldWrap, { flex: 1 }]}>
                            <Text style={styles.fieldLabel}>Price ($) <Text style={styles.req}>*</Text></Text>
                            <TextInput
                              style={[styles.input, errors[`tier_fee_${i}`] && styles.inputError]}
                              value={t.fee}
                              onChangeText={v => { updateTier(i, 'fee', v); setErrors(p => ({ ...p, [`tier_fee_${i}`]: null })); }}
                              placeholder="0.00"
                              placeholderTextColor={C.muted}
                              keyboardType="decimal-pad"
                            />
                            {errors[`tier_fee_${i}`] && <Text style={styles.errorText}>{errors[`tier_fee_${i}`]}</Text>}
                          </View>
                        </View>

                        <View style={[styles.fieldWrap, { marginTop: 4 }]}>
                          <Text style={styles.fieldLabel}>Applies when ≥ <Text style={{ color: C.blue, fontWeight: '700' }}>{t.days_before || '?'}</Text> days until start <Text style={styles.req}>*</Text></Text>
                          <View style={styles.daysRow}>
                            <TextInput
                              style={[styles.input, styles.daysInput, errors[`tier_days_${i}`] && styles.inputError]}
                              value={t.days_before}
                              onChangeText={v => { updateTier(i, 'days_before', v); setErrors(p => ({ ...p, [`tier_days_${i}`]: null })); }}
                              placeholder="e.g. 14"
                              placeholderTextColor={C.muted}
                              keyboardType="numeric"
                            />
                            <Text style={styles.daysSuffix}> days before tournament</Text>
                          </View>
                          {errors[`tier_days_${i}`] && <Text style={styles.errorText}>{errors[`tier_days_${i}`]}</Text>}
                        </View>
                      </View>
                    ))}

                    <TouchableOpacity style={styles.addTierBtn} onPress={addTier}>
                      <Ionicons name="add-circle-outline" size={18} color={C.blue} />
                      <Text style={styles.addTierText}>Add Another Tier</Text>
                    </TouchableOpacity>

                    <View style={styles.tierExample}>
                      <Ionicons name="information-circle-outline" size={15} color={C.blue} />
                      <Text style={styles.tierExampleText}>
                        Example: $50 if 14+ days away · $70 if 5+ days away · $100 if less than 5 days away
                      </Text>
                    </View>
                  </View>
                )}
              </>)}

              {/* ── Action Buttons ────────────────────────────── */}
              <View style={styles.actions}>
                <TouchableOpacity style={styles.cancelButton} onPress={() => navigation.goBack()} disabled={isCreating}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.createButton, isCreating && { opacity: 0.7 }]}
                  onPress={handleCreate}
                  disabled={isCreating}
                >
                  {isCreating
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <>
                        <Ionicons name="trophy" size={18} color="#fff" style={{ marginRight: 6 }} />
                        <Text style={styles.createButtonText}>Create Tournament</Text>
                      </>
                  }
                </TouchableOpacity>
              </View>

              <View style={{ height: 40 }} />
            </ScrollView>
          </KeyboardAvoidingView>

          {/* Time Control modal */}
          <Modal visible={showTimeControlModal} transparent animationType="fade">
            <TouchableOpacity
              style={styles.modalOverlay}
              activeOpacity={1}
              onPress={() => setShowTimeControlModal(false)}
            >
              <View style={styles.modalBox}>
                <Text style={styles.modalTitle}>Time Control Type</Text>
                <FlatList
                  data={TIME_CONTROL_OPTIONS}
                  keyExtractor={i => i}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[styles.modalItem, timeControlType === item && styles.modalItemActive]}
                      onPress={() => { setTimeControlType(item); setShowTimeControlModal(false); }}
                    >
                      <Text style={[styles.modalItemText, timeControlType === item && styles.modalItemTextActive]}>
                        {item}
                      </Text>
                      {timeControlType === item && <Ionicons name="checkmark" size={18} color={C.blue} />}
                    </TouchableOpacity>
                  )}
                  ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: C.border }} />}
                />
              </View>
            </TouchableOpacity>
          </Modal>
        </SafeAreaView>
      </LinearGradient>
    </ActivityTracker>
  );
}

const CARD_SHADOW = IS_WEB
  ? { boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }
  : { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4, elevation: 2 };

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backBtn: { padding: 4, marginRight: 4 },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: C.charcoal },
  clearBtn: { padding: 4 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16 },

  infoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.blueLt, borderRadius: 10, padding: 12, marginBottom: 12,
  },
  infoBannerText: { flex: 1, fontSize: 13, color: C.blue },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: C.redLt, borderRadius: 10, padding: 12, marginBottom: 12,
  },
  errorBannerText: { flex: 1, fontSize: 13, color: C.red },

  card: {
    backgroundColor: C.white,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: '#f8fafc',
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: C.charcoal, letterSpacing: 0.3 },
  cardBody: { padding: 16 },

  fieldWrap: { marginBottom: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: C.slate, marginBottom: 6, letterSpacing: 0.3 },
  req: { color: C.red },
  errorText: { fontSize: 11, color: C.red, marginTop: 4 },

  input: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: C.charcoal,
  },
  inputError: { borderColor: C.red, backgroundColor: C.redLt },
  inputText: { flex: 1, fontSize: 15, color: C.charcoal },
  placeholderText: { color: C.muted },
  multilineInput: { height: 80, textAlignVertical: 'top', paddingTop: 11 },
  pickerRow: { flexDirection: 'row', justifyContent: 'space-between' },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '600', color: C.charcoal, marginBottom: 2 },
  switchDesc: { fontSize: 12, color: C.slate },

  tiersWrap: { marginTop: 4 },
  tiersHint: { fontSize: 12, color: C.slate, lineHeight: 18, marginBottom: 14 },
  tierCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  tierHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  tierBadge: {
    backgroundColor: C.blueLt,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tierBadgeText: { fontSize: 11, fontWeight: '700', color: C.blue, letterSpacing: 0.5 },
  tierRemove: { padding: 2 },
  tierRow: { flexDirection: 'row' },
  daysRow: { flexDirection: 'row', alignItems: 'center' },
  daysInput: { width: 80, marginRight: 8, flexDirection: undefined },
  daysSuffix: { fontSize: 13, color: C.slate },
  addTierBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 10, paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: C.blue, borderRadius: 10,
    borderStyle: 'dashed', marginBottom: 12, justifyContent: 'center',
  },
  addTierText: { fontSize: 14, color: C.blue, fontWeight: '600' },
  tierExample: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6,
    backgroundColor: C.blueLt, borderRadius: 8, padding: 10,
  },
  tierExampleText: { flex: 1, fontSize: 11, color: C.blue, lineHeight: 16 },

  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: 'center',
    backgroundColor: C.white,
  },
  cancelButtonText: { fontSize: 15, fontWeight: '600', color: C.slate },
  createButton: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.blue,
  },
  createButtonText: { fontSize: 15, fontWeight: '700', color: '#fff' },

  // Time Control modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center', alignItems: 'center',
  },
  modalBox: {
    backgroundColor: C.white, borderRadius: 16,
    width: IS_WEB ? 360 : '85%', maxHeight: '70%',
    paddingTop: 16, overflow: 'hidden',
    ...(IS_WEB ? { boxShadow: '0 8px 32px rgba(0,0,0,0.15)' } : {
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15, shadowRadius: 12, elevation: 8,
    }),
  },
  modalTitle: {
    fontSize: 16, fontWeight: '700', color: C.charcoal,
    paddingHorizontal: 20, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  modalItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 13, paddingHorizontal: 20,
  },
  modalItemActive: { backgroundColor: C.blueLt },
  modalItemText: { fontSize: 15, color: C.charcoal },
  modalItemTextActive: { color: C.blue, fontWeight: '600' },
});
