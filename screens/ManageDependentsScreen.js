import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator, Platform, Dimensions, Switch
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import { buildApiUrl } from '../config/apiConfig';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const { width } = Dimensions.get('window');

const ManageDependentsScreen = ({ route, navigation }) => {
  const { users_id, firstname, lastname, email } = route.params || {};

  const [dependents, setDependents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [childFirst, setChildFirst] = useState('');
  const [childLast, setChildLast] = useState('');
  const [childDob, setChildDob] = useState('');
  const [relationship, setRelationship] = useState('parent');
  const [school, setSchool] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [dismissalMethod, setDismissalMethod] = useState('');
  const [homeroomTeacher, setHomeroomTeacher] = useState('');
  const [photoRelease, setPhotoRelease] = useState(false);
  const [adminNote, setAdminNote] = useState('');

  // Edit state
  const [editingId, setEditingId] = useState(null);

  const fetchDependents = useCallback(async () => {
    if (!users_id) return;
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`/dependents/${users_id}`));
      const data = await response.json();
      if (response.ok) {
        setDependents(data.dependents || []);
      }
    } catch (error) {
      console.error('Error fetching dependents:', error);
    } finally {
      setLoading(false);
    }
  }, [users_id]);

  useEffect(() => {
    fetchDependents();
  }, [fetchDependents]);

  const resetForm = () => {
    setChildFirst('');
    setChildLast('');
    setChildDob('');
    setRelationship('parent');
    setSchool('');
    setGradeLevel('');
    setDismissalMethod('');
    setHomeroomTeacher('');
    setPhotoRelease(false);
    setAdminNote('');
    setEditingId(null);
    setShowAddForm(false);
  };

  // Format DOB input as user types (MM/DD/YYYY → YYYY-MM-DD)
  const formatDobInput = (text) => {
    // Strip non-digits
    const digits = text.replace(/\D/g, '');
    let formatted = '';
    if (digits.length <= 2) {
      formatted = digits;
    } else if (digits.length <= 4) {
      formatted = digits.slice(0, 2) + '/' + digits.slice(2);
    } else {
      formatted = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4, 8);
    }
    setChildDob(formatted);
  };

  const parseDobToISO = (display) => {
    // Convert MM/DD/YYYY to YYYY-MM-DD
    const parts = display.split('/');
    if (parts.length !== 3 || parts[2].length !== 4) return null;
    const month = parts[0].padStart(2, '0');
    const day = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}-${day}`;
  };

  const isoToDisplay = (iso) => {
    // Convert YYYY-MM-DD to MM/DD/YYYY
    if (!iso) return '';
    const parts = iso.split('T')[0].split('-');
    if (parts.length !== 3) return iso;
    return `${parts[1]}/${parts[2]}/${parts[0]}`;
  };

  const validateAge = (isoDate) => {
    const dob = new Date(isoDate + 'T00:00:00');
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age;
  };

  const handleSave = async () => {
    if (!childFirst.trim() || !childLast.trim() || !childDob.trim()) {
      WebCompatibleAlert.alert('Missing Information', 'Please fill in all fields.');
      return;
    }

    const isoDate = parseDobToISO(childDob);
    if (!isoDate) {
      WebCompatibleAlert.alert('Invalid Date', 'Please enter date of birth as MM/DD/YYYY.');
      return;
    }

    const age = validateAge(isoDate);
    if (age >= 18) {
      WebCompatibleAlert.alert('Age Restriction', 'Dependents must be under 18 years old.');
      return;
    }
    if (age < 0) {
      WebCompatibleAlert.alert('Invalid Date', 'Date of birth cannot be in the future.');
      return;
    }

    setSaving(true);
    try {
      const body = {
        parent_users_id: users_id,
        first_name: childFirst.trim(),
        last_name: childLast.trim(),
        date_of_birth: isoDate,
        relationship,
        school: school.trim() || null,
        grade_level: gradeLevel.trim() || null,
        dismissal_method: dismissalMethod || null,
        homeroom_teacher_name_number: homeroomTeacher.trim() || null,
        photo_release: photoRelease ? 1 : 0,
        admin_note: adminNote.trim() || null
      };

      let response;
      if (editingId) {
        response = await fetch(buildApiUrl(`/dependents/update/${editingId}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
      } else {
        response = await fetch(buildApiUrl('/dependents'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
      }

      const data = await response.json();
      if (response.ok) {
        WebCompatibleAlert.alert('Success', data.message || 'Dependent saved.');
        resetForm();
        fetchDependents();
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not save dependent.');
      }
    } catch (error) {
      console.error('Error saving dependent:', error);
      WebCompatibleAlert.alert('Error', 'Unable to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (dep) => {
    setChildFirst(dep.first_name);
    setChildLast(dep.last_name);
    setChildDob(isoToDisplay(dep.date_of_birth));
    setRelationship(dep.relationship || 'parent');
    setSchool(dep.school || '');
    setGradeLevel(dep.grade_level || '');
    setDismissalMethod(dep.dismissal_method || '');
    setHomeroomTeacher(dep.homeroom_teacher_name_number || '');
    setPhotoRelease(dep.photo_release === 1 || dep.photo_release === true);
    setAdminNote(dep.admin_note || '');
    setEditingId(dep.dependent_id);
    setShowAddForm(true);
  };

  const handleDelete = (dep) => {
    WebCompatibleAlert.alert(
      'Remove Dependent',
      `Are you sure you want to remove ${dep.first_name} ${dep.last_name} from your account?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(
                buildApiUrl(`/dependents/delete/${dep.dependent_id}?parent_users_id=${users_id}`),
                { method: 'DELETE' }
              );
              const data = await response.json();
              if (response.ok) {
                WebCompatibleAlert.alert('Success', `${dep.first_name} ${dep.last_name} has been removed.`);
                fetchDependents();
              } else if (data.has_bookings) {
                WebCompatibleAlert.alert(
                  'Cannot Remove',
                  data.error || `${dep.first_name} has lesson bookings and cannot be removed.`
                );
              } else {
                WebCompatibleAlert.alert('Error', data.error || 'Could not remove dependent.');
              }
            } catch (error) {
              console.error('Error deleting dependent:', error);
              WebCompatibleAlert.alert('Error', 'Unable to remove dependent. Please try again.');
            }
          }
        }
      ]
    );
  };

  const renderDependentCard = (dep) => {
    return (
      <View key={dep.dependent_id} style={styles.depCard}>
        <View style={styles.depInfo}>
          <View style={styles.depAvatar}>
            <Ionicons name="person" size={22} color={ACCENT_CYAN} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.depName}>{dep.first_name} {dep.last_name}</Text>
            <Text style={styles.depDetail}>Age: {dep.age}  •  {dep.relationship === 'guardian' ? 'Guardian' : 'Parent'}</Text>
            <Text style={styles.depDetail}>DOB: {isoToDisplay(dep.date_of_birth)}</Text>
            {dep.school ? <Text style={styles.depDetail}>School: {dep.school}</Text> : null}
            {dep.grade_level ? <Text style={styles.depDetail}>Grade: {dep.grade_level}</Text> : null}
          </View>
        </View>
        <View style={styles.depActions}>
          <TouchableOpacity style={styles.depBtn} onPress={() => handleEdit(dep)}>
            <Ionicons name="create-outline" size={18} color={ACCENT_CYAN} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.depBtn} onPress={() => handleDelete(dep)}>
            <Ionicons name="trash-outline" size={18} color="#ff6b6b" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
        <SafeAreaView style={styles.safe}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Dependents</Text>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Info Banner */}
            <View style={styles.infoBanner}>
              <Ionicons name="information-circle" size={20} color={ACCENT_CYAN} />
              <Text style={styles.infoText}>
                Add your children (under 18) here so you can book lessons on their behalf.
              </Text>
            </View>

            {/* Dependents List */}
            {loading ? (
              <ActivityIndicator size="large" color={BRAND_GREEN} style={{ marginTop: 40 }} />
            ) : dependents.length === 0 && !showAddForm ? (
              <View style={styles.emptyState}>
                <Ionicons name="people-outline" size={60} color="#94a3b8" />
                <Text style={styles.emptyTitle}>No Dependents Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Add your child to start booking lessons for them.
                </Text>
              </View>
            ) : (
              dependents.map(renderDependentCard)
            )}

            {/* Add Button */}
            {!showAddForm && (
              <TouchableOpacity style={styles.addButton} onPress={() => { resetForm(); setShowAddForm(true); }}>
                <Ionicons name="add-circle" size={22} color={BRAND_GREEN} />
                <Text style={styles.addButtonText}>Add Dependent</Text>
              </TouchableOpacity>
            )}

            {/* Add/Edit Form */}
            {showAddForm && (
              <View style={styles.formCard}>
                <Text style={styles.formTitle}>
                  {editingId ? 'Edit Dependent' : 'Add New Dependent'}
                </Text>

                <Text style={styles.label}>First Name</Text>
                <TextInput
                  style={styles.input}
                  value={childFirst}
                  onChangeText={setChildFirst}
                  placeholder="First name"
                  placeholderTextColor="#888"
                />

                <Text style={styles.label}>Last Name</Text>
                <TextInput
                  style={styles.input}
                  value={childLast}
                  onChangeText={setChildLast}
                  placeholder="Last name"
                  placeholderTextColor="#888"
                />

                <Text style={styles.label}>Date of Birth</Text>
                <TextInput
                  style={styles.input}
                  value={childDob}
                  onChangeText={formatDobInput}
                  placeholder="MM/DD/YYYY"
                  placeholderTextColor="#888"
                  keyboardType="number-pad"
                  maxLength={10}
                />

                <Text style={styles.label}>Relationship</Text>
                <View style={styles.relationRow}>
                  <TouchableOpacity
                    style={[styles.relationChip, relationship === 'parent' && styles.relationChipActive]}
                    onPress={() => setRelationship('parent')}
                  >
                    <Text style={[styles.relationText, relationship === 'parent' && styles.relationTextActive]}>
                      Parent
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.relationChip, relationship === 'guardian' && styles.relationChipActive]}
                    onPress={() => setRelationship('guardian')}
                  >
                    <Text style={[styles.relationText, relationship === 'guardian' && styles.relationTextActive]}>
                      Guardian
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Optional Fields */}
                <View style={styles.sectionDivider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>Additional Info (Optional)</Text>
                  <View style={styles.dividerLine} />
                </View>

                <Text style={styles.label}>School</Text>
                <TextInput
                  style={styles.input}
                  value={school}
                  onChangeText={setSchool}
                  placeholder="School name"
                  placeholderTextColor="#888"
                />

                <Text style={styles.label}>Grade Level</Text>
                <TextInput
                  style={styles.input}
                  value={gradeLevel}
                  onChangeText={setGradeLevel}
                  placeholder="e.g. 3, K, Pre-K"
                  placeholderTextColor="#888"
                />

                <Text style={styles.label}>Dismissal Method</Text>
                <View style={styles.relationRow}>
                  {['', 'Walker', 'Car rider', 'Bus', 'Late bus', 'After care'].map((method) => (
                    <TouchableOpacity
                      key={method || 'none'}
                      style={[styles.relationChip, dismissalMethod === method && styles.relationChipActive]}
                      onPress={() => setDismissalMethod(method)}
                    >
                      <Text style={[styles.relationText, dismissalMethod === method && styles.relationTextActive]}>
                        {method || 'None'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Homeroom Teacher (Name / Number)</Text>
                <TextInput
                  style={styles.input}
                  value={homeroomTeacher}
                  onChangeText={setHomeroomTeacher}
                  placeholder="Teacher name and/or room number"
                  placeholderTextColor="#888"
                />

                <Text style={styles.label}>Photo Release</Text>
                <View style={styles.switchRow}>
                  <Switch
                    value={photoRelease}
                    onValueChange={setPhotoRelease}
                    trackColor={{ false: 'rgba(255,255,255,0.15)', true: 'rgba(122,193,67,0.5)' }}
                    thumbColor={photoRelease ? BRAND_GREEN : '#888'}
                  />
                  <Text style={styles.switchLabel}>
                    {photoRelease ? 'Allowed' : 'Not allowed'}
                  </Text>
                </View>

                <Text style={styles.label}>Notes</Text>
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={adminNote}
                  onChangeText={setAdminNote}
                  placeholder="Any additional notes (allergies, special needs, etc.)"
                  placeholderTextColor="#888"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />

                <View style={styles.formActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={resetForm}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.saveBtnText}>{editingId ? 'Update' : 'Add'}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  gradient: { flex: 1 },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  scrollContent: { flex: 1, paddingHorizontal: 16 },
  infoBanner: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(2,132,199,0.1)',
    borderRadius: 10, padding: 12, marginTop: 16, gap: 10,
    borderWidth: 1, borderColor: 'rgba(2,132,199,0.2)',
  },
  infoText: { flex: 1, color: '#475569', fontSize: 13, lineHeight: 18 },
  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyTitle: { color: '#1e293b', fontSize: 18, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { color: '#475569', fontSize: 14, marginTop: 8, textAlign: 'center' },
  depCard: {
    backgroundColor: '#ffffff', borderRadius: 12,
    padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#e2e8f0',
  },
  depInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  depAvatar: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(2,132,199,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },
  depName: { color: '#0f172a', fontSize: 16, fontWeight: '600' },
  depDetail: { color: '#475569', fontSize: 13, marginTop: 2 },
  depActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 10 },
  depBtn: {
    padding: 8, borderRadius: 8, backgroundColor: '#f1f5f9',
  },
  addButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: 20, paddingVertical: 14, borderRadius: 12,
    backgroundColor: 'rgba(122,193,67,0.2)', borderWidth: 1, borderColor: BRAND_GREEN,
  },
  addButtonText: { color: '#0f172a', fontSize: 15, fontWeight: '600' },
  formCard: {
    backgroundColor: '#ffffff', borderRadius: 14,
    padding: 18, marginTop: 20, borderWidth: 1, borderColor: '#e2e8f0',
  },
  formTitle: { color: '#0f172a', fontSize: 17, fontWeight: '700', marginBottom: 16 },
  label: { color: '#475569', fontSize: 13, marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: '#f8fafc', borderRadius: 10,
    padding: 12, color: '#0f172a', fontSize: 15,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  relationRow: { flexDirection: 'row', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  relationChip: {
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc',
  },
  relationChipActive: { borderColor: BRAND_GREEN, backgroundColor: 'rgba(122,193,67,0.2)' },
  relationText: { color: '#475569', fontSize: 14 },
  relationTextActive: { color: '#0f172a', fontWeight: '600' },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 24 },
  cancelBtn: {
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  cancelBtnText: { color: '#475569', fontSize: 14, fontWeight: '600' },
  saveBtn: {
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10,
    backgroundColor: BRAND_GREEN, minWidth: 80, alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  sectionDivider: {
    flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 4,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e2e8f0' },
  dividerText: { color: '#475569', fontSize: 12, marginHorizontal: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  switchLabel: { color: '#475569', fontSize: 14 },
  multilineInput: { minHeight: 70, paddingTop: 12 },
});

export default ManageDependentsScreen;
