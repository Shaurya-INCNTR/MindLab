import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  SafeAreaView,
  Animated,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  useWindowDimensions,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialIcons, Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';
import { logout } from '../utils/authFetch';

const ACCENT_CYAN = '#0284c7';
const DEEP_PURPLE = '#7C3AED';
const MEDIUM_TEXT = '#475569';

const { width } = Dimensions.get('window');

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  email: '',
  dob: '',
  cell_number: '',
  address1: '',
  address2: '',
  address3: '',
  city: '',
  state: '',
  zip: '',
  user_type: 'parent',
  password: 'Welcome123',
};

const StudentDatabaseScreen = ({ navigation }) => {
  const { width: winWidth } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const numColumns = isWeb ? (winWidth >= 1400 ? 3 : winWidth >= 900 ? 2 : 1) : 1;
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('firstname');
  const [sortOrder, setSortOrder] = useState('ASC');
  const [refreshing, setRefreshing] = useState(false);

  // Age filter
  const [ageFilter, setAgeFilter] = useState('all');
  const [showAgeFilter, setShowAgeFilter] = useState(false);
  const [customMinAge, setCustomMinAge] = useState('');
  const [customMaxAge, setCustomMaxAge] = useState('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [formLoading, setFormLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Dependent creation mode
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [createError, setCreateError] = useState('');

  const [createMode, setCreateMode] = useState('adult'); // 'adult' | 'dependent'
  const [parentSearchText, setParentSearchText] = useState('');
  const [parentSearchResults, setParentSearchResults] = useState([]);
  const [selectedParent, setSelectedParent] = useState(null);
  const [dependentForm, setDependentForm] = useState({ first_name: '', last_name: '', dob: '', relationship: 'parent' });
  const [dependentDobError, setDependentDobError] = useState('');
  const [showNoDobConfirm, setShowNoDobConfirm] = useState(false);

  // Expanded card
  const [expandedCard, setExpandedCard] = useState(null);
  const [expandedDependents, setExpandedDependents] = useState({}); // { users_id: [dependents] }
  const [loadingDependents, setLoadingDependents] = useState(false);
  const detailModalScale = useRef(new Animated.Value(0.85)).current;
  const detailModalOpacity = useRef(new Animated.Value(0)).current;

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchStudents();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [sortBy, sortOrder, ageFilter, customMinAge, customMaxAge]);

  useEffect(() => {
    if (!isWeb) return;
    if (expandedCard) {
      detailModalScale.setValue(0.85);
      detailModalOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(detailModalScale, { toValue: 1, friction: 8, tension: 80, useNativeDriver: true }),
        Animated.timing(detailModalOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [expandedCard, isWeb]);

  const handleLogout = async () => {
    await logout(navigation);
  };

  const fetchStudents = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams({
        search: searchText,
        sort_by: sortBy,
        sort_order: sortOrder,
      });

      if (ageFilter !== 'all') {
        if (ageFilter === 'custom') {
          if (customMinAge) queryParams.append('min_age', customMinAge);
          if (customMaxAge) queryParams.append('max_age', customMaxAge);
        } else {
          const ageRanges = {
            '5-8': { min: 5, max: 8 },
            '9-12': { min: 9, max: 12 },
            '13-17': { min: 13, max: 17 },
            '18-25': { min: 18, max: 25 },
            '26-35': { min: 26, max: 35 },
            '36+': { min: 36, max: null },
          };
          if (ageRanges[ageFilter]) {
            queryParams.append('min_age', ageRanges[ageFilter].min);
            if (ageRanges[ageFilter].max) {
              queryParams.append('max_age', ageRanges[ageFilter].max);
            }
          }
        }
      }

      const url = buildApiUrl(`/students?${queryParams.toString()}`);
      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setStudents(data.students || []);
      } else {
        console.error('Failed to fetch students:', data);
        WebCompatibleAlert.alert('Error', data.error || 'Failed to fetch students');
        setStudents([]);
      }
    } catch (error) {
      console.error('Error fetching students:', error);
      WebCompatibleAlert.alert('Error', 'Network error while fetching students');
      setStudents([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchStudents();
  };

  const handleSearch = () => fetchStudents();

  const clearSearch = () => {
    setSearchText('');
    setTimeout(() => fetchStudents(), 100);
  };

  const clearAgeFilter = () => {
    setAgeFilter('all');
    setCustomMinAge('');
    setCustomMaxAge('');
    setShowAgeFilter(false);
  };

  // ─── Expand card & fetch dependents ───
  const handleExpandCard = async (usersId, dependentsCount) => {
    if (expandedCard === usersId) {
      setExpandedCard(null);
      return;
    }
    setExpandedCard(usersId);
    // Fetch dependents if this user has any and we haven't cached them yet
    if (dependentsCount > 0 && !expandedDependents[usersId]) {
      setLoadingDependents(true);
      try {
        const response = await fetch(buildApiUrl(`/dependents/${usersId}`));
        const data = await response.json();
        if (response.ok) {
          setExpandedDependents((prev) => ({ ...prev, [usersId]: data.dependents || [] }));
        }
      } catch (e) {
        console.error('Error fetching dependents:', e);
      } finally {
        setLoadingDependents(false);
      }
    }
  };

  const applyCustomAgeFilter = () => {
    if (customMinAge || customMaxAge) {
      setAgeFilter('custom');
      setShowAgeFilter(false);
    }
  };

  const calculateAge = (dateOfBirth) => {
    if (!dateOfBirth) return null;
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
    return age;
  };

  const handleSortChange = (newSortBy) => {
    if (sortBy === newSortBy) {
      setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortBy(newSortBy);
      setSortOrder('ASC');
    }
  };

  const formatAddress = (s) => {
    const parts = [s.address_line_1, s.city, s.state, s.zip].filter((p) => p && p.trim());
    return parts.length > 0 ? parts.join(', ') : 'No address';
  };

  const formatDate = (d) => {
    if (!d) return 'N/A';
    try {
      return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch { return d; }
  };

  // ─── DOB helpers ───
  const formatDobInput = (text) => {
    const c = text.replace(/\D/g, '');
    let f = '';
    if (c.length > 0) f = c.substring(0, 2);
    if (c.length > 2) f += '/' + c.substring(2, 4);
    if (c.length > 4) f += '/' + c.substring(4, 8);
    return f;
  };

  const dobDisplayToISO = (display) => {
    if (!display) return '';
    const p = display.split('/');
    if (p.length === 3 && p[2].length === 4) return `${p[2]}-${p[0].padStart(2, '0')}-${p[1].padStart(2, '0')}`;
    return display;
  };

  const isoToDobDisplay = (iso) => {
    if (!iso) return '';
    const p = iso.split('-');
    if (p.length === 3) return `${p[1]}/${p[2]}/${p[0]}`;
    return iso;
  };

  // ─── CRUD handlers ───
  const openCreateModal = () => {
    setFormData({ ...EMPTY_FORM });
    setCreateMode('adult');
    setParentSearchText('');
    setParentSearchResults([]);
    setSelectedParent(null);
    setDependentForm({ first_name: '', last_name: '', dob: '', relationship: 'parent' });
    setShowCreateModal(true);
  };

  const openEditModal = (student) => {
    setSelectedStudent(student);
    setFormData({
      first_name: student.firstname || '',
      last_name: student.lastname || '',
      email: student.email || '',
      dob: isoToDobDisplay(student.date_of_birth || ''),
      cell_number: student.cell_number || '',
      address1: student.address_line_1 || '',
      address2: student.address_line_2 || '',
      address3: student.address_line_3 || '',
      city: student.city || '',
      state: student.state || '',
      zip: student.zip || '',
      user_type: student.user_type || 'student',
      password: '',
    });
    setShowEditModal(true);
  };

  const handleCreateStudent = async () => {
    setCreateError('');
    const missing = [];
    if (!formData.first_name) missing.push('First Name');
    if (!formData.last_name) missing.push('Last Name');
    if (!formData.email) missing.push('Email');
    if (!formData.password) missing.push('Password');
    if (missing.length > 0) {
      setCreateError(`Required field${missing.length > 1 ? 's' : ''} missing: ${missing.join(', ')}.`);
      return;
    }
    setFormLoading(true);
    try {
      const actingUserId = await AsyncStorage.getItem('users_id');
      const payload = { ...formData, dob: dobDisplayToISO(formData.dob), acting_user_id: actingUserId };
      const response = await fetch(buildApiUrl('/students/admin-create'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.ok) {
        WebCompatibleAlert.alert('Success', data.message || 'Account created successfully');
        setShowCreateModal(false);
        setCreateError('');
        fetchStudents();
      } else {
        setCreateError(data.error || 'Failed to create account');
      }
    } catch (e) {
      console.error('Create student error:', e);
      setCreateError('Network error — please try again.');
    } finally {
      setFormLoading(false);
    }
  };

  // ─── Parent Search (for dependent tab) ───
  const searchParents = async (text) => {
    setParentSearchText(text);
    if (text.length < 2) {
      setParentSearchResults([]);
      return;
    }
    try {
      const url = buildApiUrl(`/students?search=${encodeURIComponent(text)}&sort_by=firstname&sort_order=ASC`);
      const response = await fetch(url);
      const data = await response.json();
      if (response.ok) {
        // Only show active adults (18+)
        const adults = (data.students || []).filter((s) => {
          const age = calculateAge(s.date_of_birth);
          return age === null || age >= 18;
        });
        setParentSearchResults(adults);
      }
    } catch (e) {
      console.error('Parent search error:', e);
    }
  };

  const handleCreateDependent = async () => {
    setCreateError('');
    if (!selectedParent) {
      setCreateError('Please select a parent account first.');
      return;
    }
    if (!dependentForm.first_name || !dependentForm.last_name) {
      setCreateError("Child's first and last name are required.");
      return;
    }
    const isoDob = dobDisplayToISO(dependentForm.dob);
    if (dependentForm.dob && !isoDob) {
      setDependentDobError('Please enter a valid date (MM/DD/YYYY).');
      return;
    }
    setDependentDobError('');

    if (!isoDob) {
      setShowNoDobConfirm(true);
      return;
    }
    doCreateDependent(isoDob);
  };

  const doCreateDependent = async (isoDob) => {
    setFormLoading(true);
    try {
      const actingUserId = await AsyncStorage.getItem('users_id');
      const payload = {
        parent_users_id: selectedParent.users_id,
        first_name: dependentForm.first_name,
        last_name: dependentForm.last_name,
        date_of_birth: isoDob,
        relationship: dependentForm.relationship,
        acting_user_id: actingUserId,
      };
      const response = await fetch(buildApiUrl('/dependents'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.ok) {
        WebCompatibleAlert.alert(
          'Success',
          `${dependentForm.first_name} added as dependent of ${selectedParent.firstname} ${selectedParent.lastname}`
        );
        setShowCreateModal(false);
        fetchStudents();
      } else {
        setCreateError(data.error || 'Failed to add dependent');
      }
    } catch (e) {
      console.error('Create dependent error:', e);
      setCreateError('Network error — please try again.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateStudent = async () => {
    if (!selectedStudent) return;
    if (!formData.first_name || !formData.last_name || !formData.email) {
      WebCompatibleAlert.alert('Error', 'First name, last name, and email are required.');
      return;
    }
    setFormLoading(true);
    try {
      const actingUserId = await AsyncStorage.getItem('users_id');
      const payload = { ...formData, dob: dobDisplayToISO(formData.dob), acting_user_id: actingUserId };
      if (!payload.password) delete payload.password;
      const response = await fetch(buildApiUrl(`/students/${selectedStudent.users_id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Student updated successfully');
        setShowEditModal(false);
        setExpandedCard(null);
        fetchStudents();
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to update student');
      }
    } catch (e) {
      console.error('Update student error:', e);
      WebCompatibleAlert.alert('Error', 'Network error');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeactivate = (student) => {
    const isActive = student.status === 'active';
    WebCompatibleAlert.alert(
      isActive ? 'Deactivate Student' : 'Reactivate Student',
      `Are you sure you want to ${isActive ? 'deactivate' : 'reactivate'} ${student.firstname} ${student.lastname}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isActive ? 'Deactivate' : 'Reactivate',
          style: isActive ? 'destructive' : 'default',
          onPress: async () => {
            try {
              const actingUserId = await AsyncStorage.getItem('users_id');
              const response = await fetch(buildApiUrl(`/students/${student.users_id}/deactivate`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: isActive ? 'inactive' : 'active', acting_user_id: actingUserId }),
              });
              const data = await response.json();
              if (response.ok) {
                WebCompatibleAlert.alert('Success', data.message);
                fetchStudents();
              } else {
                WebCompatibleAlert.alert('Error', data.error || 'Failed to update status');
              }
            } catch (e) {
              WebCompatibleAlert.alert('Error', 'Network error');
            }
          },
        },
      ]
    );
  };

  const handleDelete = (student) => {
    WebCompatibleAlert.alert(
      'Delete Student',
      `Are you sure you want to delete ${student.firstname} ${student.lastname}? This action cannot be easily undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const actingUserId = await AsyncStorage.getItem('users_id');
              const response = await fetch(buildApiUrl(`/students/${student.users_id}`), {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ acting_user_id: actingUserId }),
              });
              const data = await response.json();
              if (response.ok) {
                WebCompatibleAlert.alert('Success', 'Student deleted');
                setExpandedCard(null);
                fetchStudents();
              } else {
                WebCompatibleAlert.alert('Error', data.error || 'Failed to delete');
              }
            } catch (e) {
              WebCompatibleAlert.alert('Error', 'Network error');
            }
          },
        },
      ]
    );
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return '#22c55e';
      case 'inactive': return '#f59e0b';
      case 'deleted': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return 'unfold-more';
    return sortOrder === 'ASC' ? 'keyboard-arrow-up' : 'keyboard-arrow-down';
  };

  // ─── Detail row ───
  const DetailRow = ({ label, value }) => (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );

  // ─── Expanded detail content (used inline on native, inside modal on web) ───
  const renderExpandedDetail = (student, age) => (
    <View style={styles.expandedSection}>
      <View style={styles.expandedDivider} />

      <View style={styles.fieldGrid}>
        <DetailRow label="Full Name" value={`${student.firstname || ''} ${student.lastname || ''}`} />
        <DetailRow label="Email" value={student.email} />
        <DetailRow label="Phone" value={student.cell_number || 'N/A'} />
        <DetailRow label="DOB" value={student.date_of_birth ? formatDate(student.date_of_birth) : 'N/A'} />
        <DetailRow label="Age" value={age !== null ? `${age} years` : 'N/A'} />
        <DetailRow label="Type" value={student.user_type || 'N/A'} />
        <DetailRow label="Status" value={student.status || 'N/A'} />
        <DetailRow label="Address" value={formatAddress(student)} />
        {student.address_line_2 ? <DetailRow label="Address 2" value={student.address_line_2} /> : null}
        {student.address_line_3 ? <DetailRow label="Address 3" value={student.address_line_3} /> : null}
        <DetailRow label="City" value={student.city || 'N/A'} />
        <DetailRow label="State" value={student.state || 'N/A'} />
        <DetailRow label="ZIP" value={student.zip || 'N/A'} />
        <DetailRow label="Created" value={formatDate(student.created_date)} />
        <DetailRow label="Updated" value={formatDate(student.updated_date)} />
      </View>

      {student.dependents_count > 0 && (
        <View style={styles.dependentsSection}>
          <View style={styles.dependentsSectionHeader}>
            <Ionicons name="people" size={16} color={ACCENT_CYAN} />
            <Text style={styles.dependentsSectionTitle}>
              Dependents ({student.dependents_count})
            </Text>
          </View>

          {loadingDependents && !expandedDependents[student.users_id] ? (
            <ActivityIndicator size="small" color={ACCENT_CYAN} style={{ marginVertical: 10 }} />
          ) : (expandedDependents[student.users_id] || []).length > 0 ? (
            (expandedDependents[student.users_id]).map((dep) => (
              <View key={dep.dependent_id} style={styles.dependentCard}>
                <View style={styles.dependentCardHeader}>
                  <View style={styles.dependentAvatar}>
                    <Text style={styles.dependentAvatarText}>
                      {(dep.first_name || '?')[0]}{(dep.last_name || '?')[0]}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dependentName}>{dep.first_name} {dep.last_name}</Text>
                    <View style={styles.dependentMeta}>
                      {dep.date_of_birth && (
                        <Text style={styles.dependentMetaText}>
                          DOB: {formatDate(dep.date_of_birth)}
                        </Text>
                      )}
                      {dep.age != null && (
                        <Text style={styles.dependentMetaText}> · Age {dep.age}</Text>
                      )}
                      <Text style={styles.dependentMetaText}> · {dep.relationship || 'parent'}</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.viewDependentLessonsBtn}
                  onPress={() => {
                    setExpandedCard(null);
                    navigation.navigate('StudentDetail', {
                      studentId: student.users_id,
                      studentName: `${dep.first_name} ${dep.last_name}`,
                      dependentId: dep.dependent_id,
                      dependentName: `${dep.first_name} ${dep.last_name}`,
                      parentName: `${student.firstname} ${student.lastname}`,
                    });
                  }}
                >
                  <Ionicons name="book-outline" size={14} color="#fff" />
                  <Text style={styles.viewDependentLessonsText}>View Enrolled Lessons</Text>
                  <Ionicons name="arrow-forward" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <Text style={styles.noDependentsText}>No dependents found</Text>
          )}
        </View>
      )}

      <View style={styles.actionRow}>
        <TouchableOpacity style={[styles.actionBtn, styles.editBtn]} onPress={() => openEditModal(student)}>
          <Ionicons name="create-outline" size={16} color="#fff" />
          <Text style={styles.actionBtnText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, student.status === 'active' ? styles.deactivateBtn : styles.activateBtn]}
          onPress={() => handleDeactivate(student)}
        >
          <Ionicons name={student.status === 'active' ? 'pause-circle-outline' : 'play-circle-outline'} size={16} color="#fff" />
          <Text style={styles.actionBtnText}>{student.status === 'active' ? 'Deactivate' : 'Activate'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, styles.deleteBtn]} onPress={() => handleDelete(student)}>
          <Ionicons name="trash-outline" size={16} color="#fff" />
          <Text style={styles.actionBtnText}>Delete</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.viewProfileBtn}
        onPress={() => {
          setExpandedCard(null);
          navigation.navigate('StudentDetail', {
            studentId: student.users_id,
            studentName: `${student.firstname} ${student.lastname}`,
          });
        }}
      >
        <Text style={styles.viewProfileText}>View Full Profile & Lessons</Text>
        <Ionicons name="arrow-forward" size={16} color={ACCENT_CYAN} />
      </TouchableOpacity>
    </View>
  );

  // ─── Student Card ───
  const renderStudentCard = ({ item: student }) => {
    const isExpanded = expandedCard === student.users_id;
    const age = calculateAge(student.date_of_birth);

    return (
      <View style={[styles.studentCard, isWeb && styles.studentCardWeb, isWeb && numColumns > 1 && { flex: 1 / numColumns, marginHorizontal: 6 }]}>
        <TouchableOpacity
          style={styles.cardTouchable}
          onPress={() => handleExpandCard(student.users_id, student.dependents_count)}
          activeOpacity={0.85}
        >
          <View style={[styles.cardContent, isWeb && styles.cardContentWeb]}>
            {/* Top Row */}
            <View style={styles.cardHeader}>
              <View style={styles.studentInfo}>
                <View style={[styles.avatarContainer, isWeb && styles.avatarContainerWeb]}>
                  <Text style={[styles.avatarText, isWeb && styles.avatarTextWeb]}>
                    {(student.firstname || '?')[0].toUpperCase()}{(student.lastname || '?')[0].toUpperCase()}
                  </Text>
                </View>
                <View style={styles.studentDetails}>
                  <Text style={[styles.studentName, isWeb && styles.studentNameWeb]} numberOfLines={1}>
                    {student.firstname || ''} {student.lastname || ''}
                  </Text>
                  <Text style={[styles.studentEmail, isWeb && styles.studentEmailWeb]} numberOfLines={1}>{student.email}</Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(student.status) }]}>  
                  <Text style={styles.statusBadgeText}>{(student.status || 'unknown').toUpperCase()}</Text>
                </View>
                {student.dependents_count > 0 && (
                  <View style={styles.dependentCountBadge}>
                    <Ionicons name="people" size={11} color="#fff" />
                    <Text style={styles.dependentCountText}>{student.dependents_count} dep</Text>
                  </View>
                )}
              </View>
            </View>

            {/* Info pills */}
            <View style={styles.cardInfoRow}>
              {age !== null && (
                <View style={styles.infoPill}>
                  <MaterialIcons name="cake" size={13} color="#475569" />
                  <Text style={styles.infoPillText}>Age {age}</Text>
                </View>
              )}
              {student.user_type && (
                <View style={[styles.infoPill, { backgroundColor: 'rgba(2,132,199,0.15)' }]}>
                  <Text style={styles.infoPillText}>{student.user_type}</Text>
                </View>
              )}
              {student.cell_number ? (
                <View style={styles.infoPill}>
                  <Ionicons name="call" size={12} color="#475569" />
                  <Text style={styles.infoPillText}>{student.cell_number}</Text>
                </View>
              ) : null}
              <View style={styles.infoPill}>
                <MaterialIcons name="event" size={13} color="#475569" />
                <Text style={styles.infoPillText}>Joined {formatDate(student.created_date)}</Text>
              </View>
            </View>

            {/* Expand chevron */}
            <View style={styles.expandIndicator}>
              <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color="#64748b" />
            </View>
          </View>
        </TouchableOpacity>

        {/* Expanded section: inline on native, modal on web */}
        {!isWeb && isExpanded && renderExpandedDetail(student, age)}
      </View>
    );
  };

  // ─── Edit Modal (unchanged adult form) ───
  const renderFormModal = (visible, onClose, onSubmit, title, submitLabel) => (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <LinearGradient colors={['#ffffff', '#f8fafc']} style={styles.modalGradient}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{title}</Text>
              <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={24} color="#0f172a" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Account Type */}
              <Text style={styles.fieldLabel}>Account Type</Text>
              <View style={styles.typeToggleRow}>
                {['parent', 'student', 'staff', 'player'].map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[styles.typeToggleBtn, formData.user_type === type && styles.typeToggleBtnActive]}
                    onPress={() => setFormData({ ...formData, user_type: type })}
                  >
                    <Text style={[styles.typeToggleText, formData.user_type === type && styles.typeToggleTextActive]}>
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Names */}
              <View style={styles.formRow}>
                <View style={styles.formHalf}>
                  <Text style={styles.fieldLabel}>First Name *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.first_name}
                    onChangeText={(v) => setFormData({ ...formData, first_name: v })}
                    placeholder="First Name"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={styles.formHalf}>
                  <Text style={styles.fieldLabel}>Last Name *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.last_name}
                    onChangeText={(v) => setFormData({ ...formData, last_name: v })}
                    placeholder="Last Name"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Email *</Text>
              <TextInput
                style={styles.formInput}
                value={formData.email}
                onChangeText={(v) => setFormData({ ...formData, email: v })}
                placeholder="email@example.com"
                placeholderTextColor="#94a3b8"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>Date of Birth</Text>
              <TextInput
                style={styles.formInput}
                value={formData.dob}
                onChangeText={(v) => setFormData({ ...formData, dob: formatDobInput(v) })}
                placeholder="MM/DD/YYYY"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                maxLength={10}
              />

              <Text style={styles.fieldLabel}>Phone Number</Text>
              <TextInput
                style={styles.formInput}
                value={formData.cell_number}
                onChangeText={(v) => setFormData({ ...formData, cell_number: v })}
                placeholder="(555) 123-4567"
                placeholderTextColor="#94a3b8"
                keyboardType="phone-pad"
              />

              <Text style={styles.fieldLabel}>Address Line 1</Text>
              <TextInput
                style={styles.formInput}
                value={formData.address1}
                onChangeText={(v) => setFormData({ ...formData, address1: v })}
                placeholder="Street address"
                placeholderTextColor="#94a3b8"
              />

              <Text style={styles.fieldLabel}>Address Line 2</Text>
              <TextInput
                style={styles.formInput}
                value={formData.address2}
                onChangeText={(v) => setFormData({ ...formData, address2: v })}
                placeholder="Apt, Suite, etc."
                placeholderTextColor="#94a3b8"
              />

              <View style={styles.formRow}>
                <View style={{ flex: 2, marginRight: 8 }}>
                  <Text style={styles.fieldLabel}>City</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.city}
                    onChangeText={(v) => setFormData({ ...formData, city: v })}
                    placeholder="City"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.fieldLabel}>State</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.state}
                    onChangeText={(v) => setFormData({ ...formData, state: v })}
                    placeholder="ST"
                    placeholderTextColor="#94a3b8"
                    maxLength={2}
                    autoCapitalize="characters"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>ZIP</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.zip}
                    onChangeText={(v) => setFormData({ ...formData, zip: v })}
                    placeholder="ZIP"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    maxLength={10}
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>New Password (leave blank to keep)</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[styles.formInput, { flex: 1 }]}
                  value={formData.password}
                  onChangeText={(v) => setFormData({ ...formData, password: v })}
                  placeholder="Leave blank to keep current"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showEditPassword}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowEditPassword((v) => !v)}
                >
                  <Ionicons name={showEditPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748b" />
                </TouchableOpacity>
              </View>

              <View style={{ height: 24 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, formLoading && { opacity: 0.6 }]}
                onPress={onSubmit}
                disabled={formLoading}
              >
                {formLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                    <Text style={styles.submitBtnText}>{submitLabel}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );

  // ─── Create Modal (with Adult / Minor tabs) ───
  const renderCreateModal = () => (
    <Modal visible={showCreateModal} animationType="slide" transparent={true} onRequestClose={() => { setShowCreateModal(false); setCreateError(''); }}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <LinearGradient colors={['#ffffff', '#f8fafc']} style={styles.modalGradient}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Register New Account</Text>
              <TouchableOpacity onPress={() => { setShowCreateModal(false); setCreateError(''); }} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={24} color="#0f172a" />
              </TouchableOpacity>
            </View>

            {/* ── Tab Switcher ── */}
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, createMode === 'adult' && styles.tabBtnActive]}
                onPress={() => setCreateMode('adult')}
              >
                <Ionicons name="person" size={16} color={createMode === 'adult' ? '#fff' : '#64748b'} />
                <Text style={[styles.tabBtnText, createMode === 'adult' && styles.tabBtnTextActive]}>Adult Account</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, createMode === 'dependent' && styles.tabBtnActive]}
                onPress={() => setCreateMode('dependent')}
              >
                <Ionicons name="people" size={16} color={createMode === 'dependent' ? '#fff' : '#64748b'} />
                <Text style={[styles.tabBtnText, createMode === 'dependent' && styles.tabBtnTextActive]}>Minor / Dependent</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {createMode === 'adult' ? (
                /* ══════════ ADULT FORM ══════════ */
                <>
                  <View style={styles.tabHint}>
                    <Ionicons name="information-circle" size={16} color={ACCENT_CYAN} />
                    <Text style={styles.tabHintText}>Create a full account for an adult (parent, student, or staff). Default password: Welcome123</Text>
                  </View>

                  <Text style={styles.fieldLabel}>Account Type</Text>
                  <View style={styles.typeToggleRow}>
                    {['parent', 'student', 'staff', 'player'].map((type) => (
                      <TouchableOpacity
                        key={type}
                        style={[styles.typeToggleBtn, formData.user_type === type && styles.typeToggleBtnActive]}
                        onPress={() => setFormData({ ...formData, user_type: type })}
                      >
                        <Text style={[styles.typeToggleText, formData.user_type === type && styles.typeToggleTextActive]}>
                          {type.charAt(0).toUpperCase() + type.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.formRow}>
                    <View style={styles.formHalf}>
                      <Text style={styles.fieldLabel}>First Name *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={formData.first_name}
                        onChangeText={(v) => setFormData({ ...formData, first_name: v })}
                        placeholder="First Name"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={styles.formHalf}>
                      <Text style={styles.fieldLabel}>Last Name *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={formData.last_name}
                        onChangeText={(v) => setFormData({ ...formData, last_name: v })}
                        placeholder="Last Name"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Email *</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.email}
                    onChangeText={(v) => setFormData({ ...formData, email: v })}
                    placeholder="email@example.com"
                    placeholderTextColor="#94a3b8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />

                  <Text style={styles.fieldLabel}>Date of Birth</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.dob}
                    onChangeText={(v) => setFormData({ ...formData, dob: formatDobInput(v) })}
                    placeholder="MM/DD/YYYY"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                    maxLength={10}
                  />

                  <Text style={styles.fieldLabel}>Phone Number</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.cell_number}
                    onChangeText={(v) => setFormData({ ...formData, cell_number: v })}
                    placeholder="(555) 123-4567"
                    placeholderTextColor="#94a3b8"
                    keyboardType="phone-pad"
                  />

                  <Text style={styles.fieldLabel}>Address Line 1</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.address1}
                    onChangeText={(v) => setFormData({ ...formData, address1: v })}
                    placeholder="Street address"
                    placeholderTextColor="#94a3b8"
                  />

                  <Text style={styles.fieldLabel}>Address Line 2</Text>
                  <TextInput
                    style={styles.formInput}
                    value={formData.address2}
                    onChangeText={(v) => setFormData({ ...formData, address2: v })}
                    placeholder="Apt, Suite, etc."
                    placeholderTextColor="#94a3b8"
                  />

                  <View style={styles.formRow}>
                    <View style={{ flex: 2, marginRight: 8 }}>
                      <Text style={styles.fieldLabel}>City</Text>
                      <TextInput
                        style={styles.formInput}
                        value={formData.city}
                        onChangeText={(v) => setFormData({ ...formData, city: v })}
                        placeholder="City"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.fieldLabel}>State</Text>
                      <TextInput
                        style={styles.formInput}
                        value={formData.state}
                        onChangeText={(v) => setFormData({ ...formData, state: v })}
                        placeholder="ST"
                        placeholderTextColor="#94a3b8"
                        maxLength={2}
                        autoCapitalize="characters"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>ZIP</Text>
                      <TextInput
                        style={styles.formInput}
                        value={formData.zip}
                        onChangeText={(v) => setFormData({ ...formData, zip: v })}
                        placeholder="ZIP"
                        placeholderTextColor="#94a3b8"
                        keyboardType="numeric"
                        maxLength={10}
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Password *</Text>
                  <View style={styles.passwordRow}>
                    <TextInput
                      style={[styles.formInput, { flex: 1 }]}
                      value={formData.password}
                      onChangeText={(v) => setFormData({ ...formData, password: v })}
                      placeholder="Password"
                      placeholderTextColor="#94a3b8"
                      secureTextEntry={!showCreatePassword}
                      autoCapitalize="none"
                    />
                    <TouchableOpacity
                      style={styles.eyeBtn}
                      onPress={() => setShowCreatePassword((v) => !v)}
                    >
                      <Ionicons name={showCreatePassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748b" />
                    </TouchableOpacity>
                  </View>

                  <View style={{ height: 24 }} />
                </>
              ) : (
                /* ══════════ DEPENDENT (MINOR) FORM ══════════ */
                <>
                  <View style={styles.tabHint}>
                    <Ionicons name="information-circle" size={16} color="#f59e0b" />
                    <Text style={styles.tabHintText}>
                      Link a minor child to an existing parent account. The parent must already have an account — create one in the "Adult Account" tab first if needed.
                    </Text>
                  </View>

                  {/* ── Step 1: Select Parent ── */}
                  <View style={styles.stepSection}>
                    <View style={styles.stepHeader}>
                      <View style={[styles.stepBadge, selectedParent && styles.stepBadgeComplete]}>
                        <Text style={styles.stepBadgeText}>{selectedParent ? '✓' : '1'}</Text>
                      </View>
                      <Text style={styles.stepTitle}>Select Parent Account</Text>
                    </View>

                    {selectedParent ? (
                      <View style={styles.selectedParentCard}>
                        <View style={styles.selectedParentInfo}>
                          <View style={styles.selectedParentAvatar}>
                            <Text style={styles.selectedParentAvatarText}>
                              {(selectedParent.firstname || '?')[0]}{(selectedParent.lastname || '?')[0]}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.selectedParentName}>
                              {selectedParent.firstname} {selectedParent.lastname}
                            </Text>
                            <Text style={styles.selectedParentEmail}>{selectedParent.email}</Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          style={styles.changeParentBtn}
                          onPress={() => {
                            setSelectedParent(null);
                            setParentSearchText('');
                            setParentSearchResults([]);
                          }}
                        >
                          <Text style={styles.changeParentBtnText}>Change</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <>
                        <View style={styles.parentSearchContainer}>
                          <MaterialIcons name="search" size={18} color="#64748b" />
                          <TextInput
                            style={styles.parentSearchInput}
                            value={parentSearchText}
                            onChangeText={searchParents}
                            placeholder="Search parent by name or email..."
                            placeholderTextColor="#94a3b8"
                            autoCapitalize="none"
                          />
                        </View>

                        {parentSearchResults.length > 0 && (
                          <View style={styles.parentResultsList}>
                            {parentSearchResults.slice(0, 5).map((parent) => (
                              <TouchableOpacity
                                key={parent.users_id}
                                style={styles.parentResultItem}
                                onPress={() => {
                                  setSelectedParent(parent);
                                  setParentSearchResults([]);
                                  setParentSearchText('');
                                }}
                              >
                                <View style={styles.parentResultAvatar}>
                                  <Text style={styles.parentResultAvatarText}>
                                    {(parent.firstname || '?')[0]}{(parent.lastname || '?')[0]}
                                  </Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.parentResultName}>
                                    {parent.firstname} {parent.lastname}
                                  </Text>
                                  <Text style={styles.parentResultEmail}>{parent.email}</Text>
                                </View>
                                {parent.dependents_count > 0 && (
                                  <View style={styles.parentResultDepBadge}>
                                    <Text style={styles.parentResultDepText}>{parent.dependents_count} dep</Text>
                                  </View>
                                )}
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}

                        {parentSearchText.length >= 2 && parentSearchResults.length === 0 && (
                          <Text style={styles.noResultsText}>No matching accounts found</Text>
                        )}
                      </>
                    )}
                  </View>

                  {/* ── Step 2: Child Details ── */}
                  <View style={[styles.stepSection, !selectedParent && { opacity: 0.4 }]}>
                    <View style={styles.stepHeader}>
                      <View style={styles.stepBadge}>
                        <Text style={styles.stepBadgeText}>2</Text>
                      </View>
                      <Text style={styles.stepTitle}>Child Details</Text>
                    </View>

                    <View style={styles.formRow}>
                      <View style={styles.formHalf}>
                        <Text style={styles.fieldLabel}>First Name *</Text>
                        <TextInput
                          style={styles.formInput}
                          value={dependentForm.first_name}
                          onChangeText={(v) => setDependentForm({ ...dependentForm, first_name: v })}
                          placeholder="Child's first name"
                          placeholderTextColor="#94a3b8"
                          editable={!!selectedParent}
                        />
                      </View>
                      <View style={styles.formHalf}>
                        <Text style={styles.fieldLabel}>Last Name *</Text>
                        <TextInput
                          style={styles.formInput}
                          value={dependentForm.last_name}
                          onChangeText={(v) => setDependentForm({ ...dependentForm, last_name: v })}
                          placeholder="Child's last name"
                          placeholderTextColor="#94a3b8"
                          editable={!!selectedParent}
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>Date of Birth</Text>
                    <TextInput
                      style={[styles.formInput, dependentDobError && { borderColor: '#ef4444' }]}
                      value={dependentForm.dob}
                      onChangeText={(v) => {
                        setDependentForm({ ...dependentForm, dob: formatDobInput(v) });
                        if (dependentDobError) setDependentDobError('');
                      }}
                      placeholder="MM/DD/YYYY (optional)"
                      placeholderTextColor="#94a3b8"
                      keyboardType="numeric"
                      maxLength={10}
                      editable={!!selectedParent}
                    />
                    {!!dependentDobError && (
                      <Text style={{ color: '#ef4444', fontSize: 12, marginTop: 4 }}>{dependentDobError}</Text>
                    )}

                    <Text style={styles.fieldLabel}>Relationship</Text>
                    <View style={styles.typeToggleRow}>
                      {['parent', 'guardian'].map((rel) => (
                        <TouchableOpacity
                          key={rel}
                          style={[styles.typeToggleBtn, dependentForm.relationship === rel && styles.typeToggleBtnActive]}
                          onPress={() => selectedParent && setDependentForm({ ...dependentForm, relationship: rel })}
                        >
                          <Text style={[styles.typeToggleText, dependentForm.relationship === rel && styles.typeToggleTextActive]}>
                            {rel.charAt(0).toUpperCase() + rel.slice(1)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={{ height: 24 }} />
                </>
              )}
            </ScrollView>

            {createError ? (
              <View style={styles.createErrorBanner}>
                <Ionicons name="alert-circle" size={18} color="#dc2626" />
                <Text style={styles.createErrorText}>{createError}</Text>
                <TouchableOpacity onPress={() => setCreateError('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={16} color="#dc2626" />
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => { setShowCreateModal(false); setCreateError(''); }}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, formLoading && { opacity: 0.6 }]}
                onPress={createMode === 'adult' ? handleCreateStudent : handleCreateDependent}
                disabled={formLoading}
              >
                {formLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                    <Text style={styles.submitBtnText}>
                      {createMode === 'adult' ? 'Create Account' : 'Add Dependent'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </View>

      {/* No-DOB confirmation modal */}
      <Modal
        visible={showNoDobConfirm}
        animationType="fade"
        transparent
        onRequestClose={() => setShowNoDobConfirm(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmIconWrap}>
              <Ionicons name="calendar-outline" size={28} color="#f59e0b" />
            </View>
            <Text style={styles.confirmTitle}>No date of birth entered</Text>
            <Text style={styles.confirmMessage}>
              Please ensure the minor's age is captured and update it later. Continue without DOB?
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnGhost]}
                onPress={() => setShowNoDobConfirm(false)}
              >
                <Text style={styles.confirmBtnGhostText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnPrimary]}
                onPress={() => {
                  setShowNoDobConfirm(false);
                  doCreateDependent(null);
                }}
              >
                <Ionicons name="checkmark-circle" size={16} color="#fff" />
                <Text style={styles.confirmBtnPrimaryText}>Continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );

  // ─── Header ───
  const renderHeader = () => (
    <View style={styles.header}>
      {/* Title */}
      <View style={styles.headerTop}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.titleContainer}>
          <MaterialIcons name="school" size={26} color={ACCENT_CYAN} />
          <Text style={styles.screenTitle}>Client Database</Text>
        </View>
        <View style={styles.headerRightActions}>
          <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
          <TouchableOpacity style={styles.signOutButton} onPress={handleLogout}>
            <Feather name="log-out" size={20} color="#475569" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Register button */}
      <TouchableOpacity style={styles.registerButton} onPress={openCreateModal}>
        <LinearGradient colors={['#0369a1', '#0284c7']} style={styles.registerGradient}>
          <Ionicons name="person-add" size={20} color="#fff" />
          <Text style={styles.registerButtonText}>Register New Student / Parent</Text>
        </LinearGradient>
      </TouchableOpacity>

      {/* Search */}
      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <MaterialIcons name="search" size={20} color="#64748b" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or email..."
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={handleSearch}
            placeholderTextColor="#94a3b8"
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={clearSearch} style={styles.clearButton}>
              <MaterialIcons name="clear" size={20} color="#64748b" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
          <MaterialIcons name="search" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Sort */}
      <View style={styles.sortContainer}>
        <Text style={styles.sortLabel}>Sort by:</Text>
        {[
          { key: 'firstname', label: 'Name' },
          { key: 'email', label: 'Email' },
          { key: 'created_date', label: 'Date Joined' },
          { key: 'age', label: 'Age' },
        ].map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={[styles.sortButton, sortBy === key && styles.activeSortButton]}
            onPress={() => handleSortChange(key)}
          >
            <Text style={[styles.sortButtonText, sortBy === key && styles.activeSortButtonText]}>{label}</Text>
            <MaterialIcons name={getSortIcon(key)} size={16} color={sortBy === key ? '#fff' : '#64748b'} />
          </TouchableOpacity>
        ))}
      </View>

      {/* Age filter */}
      <View style={styles.filterContainer}>
        <View style={styles.filterHeader}>
          <Text style={styles.filterLabel}>Filter by Age:</Text>
          <TouchableOpacity onPress={() => setShowAgeFilter(!showAgeFilter)}>
            <MaterialIcons name={showAgeFilter ? 'expand-less' : 'expand-more'} size={20} color={ACCENT_CYAN} />
          </TouchableOpacity>
        </View>
        <View style={styles.quickFilters}>
          {['all', '5-8', '9-12', '13-17', '18-25', '26-35', '36+'].map((filter) => (
            <TouchableOpacity
              key={filter}
              style={[styles.quickFilterButton, ageFilter === filter && styles.activeQuickFilterButton]}
              onPress={() => setAgeFilter(filter)}
            >
              <Text style={[styles.quickFilterText, ageFilter === filter && styles.activeQuickFilterText]}>
                {filter === 'all' ? 'All Ages' : `${filter} yrs`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {showAgeFilter && (
          <View style={styles.customAgeContainer}>
            <Text style={styles.customAgeLabel}>Custom Age Range:</Text>
            <View style={styles.customAgeInputs}>
              <View style={styles.ageInputContainer}>
                <Text style={styles.ageInputLabel}>Min:</Text>
                <TextInput
                  style={styles.ageInput}
                  value={customMinAge}
                  onChangeText={setCustomMinAge}
                  placeholder="0"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={3}
                />
              </View>
              <View style={styles.ageInputContainer}>
                <Text style={styles.ageInputLabel}>Max:</Text>
                <TextInput
                  style={styles.ageInput}
                  value={customMaxAge}
                  onChangeText={setCustomMaxAge}
                  placeholder="99"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={3}
                />
              </View>
              <TouchableOpacity style={styles.applyFilterButton} onPress={applyCustomAgeFilter}>
                <MaterialIcons name="check" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {ageFilter !== 'all' && (
          <TouchableOpacity style={styles.clearFilterButton} onPress={clearAgeFilter}>
            <MaterialIcons name="clear" size={16} color="#475569" />
            <Text style={styles.clearFilterText}>Clear Age Filter</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Count */}
      <Text style={styles.countText}>
        {students.length} student{students.length !== 1 ? 's' : ''} found
      </Text>
    </View>
  );

  // ─── Main Render ───
  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#f8fafc', '#ffffff', '#f8fafc']} style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading students...</Text>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={['#f8fafc', '#ffffff', '#f8fafc']} style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
          {renderHeader()}
          <FlatList
            data={students}
            renderItem={renderStudentCard}
            keyExtractor={(item) => item.users_id?.toString() || Math.random().toString()}
            key={`cols-${numColumns}`}
            numColumns={numColumns}
            columnWrapperStyle={numColumns > 1 ? { paddingHorizontal: 14, alignItems: 'flex-start' } : undefined}
            style={styles.studentsList}
            contentContainerStyle={styles.studentsListContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[ACCENT_CYAN]} tintColor={ACCENT_CYAN} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <MaterialIcons name="school" size={64} color="#94a3b8" />
                <Text style={styles.emptyText}>
                  {searchText ? 'No students found matching your search' : 'No students found'}
                </Text>
                <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
              </View>
            }
          />
        </KeyboardAvoidingView>
      </LinearGradient>

      {/* Create Modal (tabbed: Adult / Minor) */}
      {renderCreateModal()}

      {/* Edit Modal */}
      {renderFormModal(showEditModal, () => setShowEditModal(false), handleUpdateStudent, 'Edit Student', 'Save Changes')}

      {/* Web: Animated detail modal (instead of inline card expansion) */}
      {isWeb && (() => {
        const expandedStudent = expandedCard ? students.find(s => s.users_id === expandedCard) : null;
        const closeDetail = () => {
          Animated.parallel([
            Animated.timing(detailModalScale, { toValue: 0.85, duration: 140, useNativeDriver: true }),
            Animated.timing(detailModalOpacity, { toValue: 0, duration: 140, useNativeDriver: true }),
          ]).start(() => setExpandedCard(null));
        };
        return (
          <Modal visible={!!expandedStudent} transparent animationType="fade" onRequestClose={closeDetail}>
            <TouchableOpacity activeOpacity={1} onPress={closeDetail} style={styles.detailModalOverlay}>
              <Animated.View
                style={[
                  styles.detailModalCard,
                  { opacity: detailModalOpacity, transform: [{ scale: detailModalScale }] },
                ]}
                onStartShouldSetResponder={() => true}
              >
                {expandedStudent && (
                  <>
                    <View style={styles.detailModalHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <View style={[styles.avatarContainer, styles.avatarContainerWeb, { marginRight: 12 }]}>
                          <Text style={[styles.avatarText, styles.avatarTextWeb]}>
                            {(expandedStudent.firstname || '?')[0].toUpperCase()}{(expandedStudent.lastname || '?')[0].toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailModalTitle} numberOfLines={1}>
                            {expandedStudent.firstname} {expandedStudent.lastname}
                          </Text>
                          <Text style={styles.detailModalSubtitle} numberOfLines={1}>{expandedStudent.email}</Text>
                        </View>
                      </View>
                      <TouchableOpacity onPress={closeDetail} style={styles.modalCloseBtn}>
                        <Ionicons name="close" size={22} color="#0f172a" />
                      </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.detailModalBody} showsVerticalScrollIndicator={true}>
                      {renderExpandedDetail(expandedStudent, calculateAge(expandedStudent.date_of_birth))}
                    </ScrollView>
                  </>
                )}
              </Animated.View>
            </TouchableOpacity>
          </Modal>
        );
      })()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 16, fontSize: 16, color: MEDIUM_TEXT },

  // Header
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backButton: {
    width: 44, height: 44, borderRadius: 0,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  titleContainer: { flexDirection: 'row', alignItems: 'center', flex: 1, justifyContent: 'center' },
  headerRightActions: { flexDirection: 'row', alignItems: 'center' },
  screenTitle: {
    fontSize: 22, fontWeight: 'bold', color: '#0f172a', marginLeft: 10,
    textTransform: 'uppercase', letterSpacing: 2,
  },
  signOutButton: {
    width: 44, height: 44, borderRadius: 0,
    backgroundColor: 'rgba(0,0,0,0.05)',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
  },

  // Register
  registerButton: { marginBottom: 16, overflow: 'hidden' },
  registerGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, gap: 10,
  },
  registerButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },

  // Search
  searchContainer: { flexDirection: 'row', marginBottom: 12, alignItems: 'center' },
  searchInputContainer: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#ffffff', borderRadius: 0,
    paddingHorizontal: 14, marginRight: 10,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, height: 46, fontSize: 15, color: '#0f172a' },
  clearButton: { padding: 4 },
  searchButton: {
    backgroundColor: ACCENT_CYAN, borderRadius: 0,
    width: 46, height: 46, justifyContent: 'center', alignItems: 'center',
  },

  // Sort
  sortContainer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 },
  sortLabel: { fontSize: 13, color: MEDIUM_TEXT, marginRight: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  sortButton: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 0,
    backgroundColor: '#ffffff', marginRight: 6, marginBottom: 6,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  activeSortButton: { backgroundColor: 'rgba(0, 212, 255, 0.15)', borderColor: ACCENT_CYAN },
  sortButtonText: { fontSize: 13, color: MEDIUM_TEXT, marginRight: 4, fontWeight: '500' },
  activeSortButtonText: { color: ACCENT_CYAN },

  // Filter
  filterContainer: {
    marginTop: 8, backgroundColor: '#ffffff',
    borderRadius: 0, padding: 14,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  filterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  filterLabel: { fontSize: 13, color: ACCENT_CYAN, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  quickFilters: { flexDirection: 'row', flexWrap: 'wrap' },
  quickFilterButton: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 0,
    backgroundColor: 'rgba(0,0,0,0.04)', marginRight: 6, marginBottom: 6,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  activeQuickFilterButton: { backgroundColor: 'rgba(0, 212, 255, 0.15)', borderColor: ACCENT_CYAN },
  quickFilterText: { fontSize: 12, color: MEDIUM_TEXT, fontWeight: '500' },
  activeQuickFilterText: { color: ACCENT_CYAN },
  customAgeContainer: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  customAgeLabel: { fontSize: 12, color: MEDIUM_TEXT, fontWeight: '600', marginBottom: 8 },
  customAgeInputs: { flexDirection: 'row', alignItems: 'flex-end' },
  ageInputContainer: { flex: 1, marginRight: 10 },
  ageInputLabel: { fontSize: 11, color: MEDIUM_TEXT, marginBottom: 4, fontWeight: '500' },
  ageInput: {
    borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 0, paddingHorizontal: 10, paddingVertical: 8,
    fontSize: 14, color: '#0f172a', backgroundColor: '#ffffff',
  },
  applyFilterButton: {
    backgroundColor: ACCENT_CYAN, borderRadius: 0,
    width: 36, height: 36, justifyContent: 'center', alignItems: 'center',
  },
  clearFilterButton: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 0,
    backgroundColor: 'rgba(0,0,0,0.06)', alignSelf: 'flex-start', marginTop: 8,
  },
  clearFilterText: { fontSize: 12, color: MEDIUM_TEXT, marginLeft: 4, fontWeight: '500' },

  // Count
  countText: { fontSize: 13, color: MEDIUM_TEXT, marginTop: 10, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 1 },

  // Student list
  studentsList: { flex: 1 },
  studentsListContent: { paddingBottom: 30 },

  // Card — HomeScreen style: dark bg, left cyan border
  studentCard: {
    marginHorizontal: 20, marginBottom: 12, overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderLeftWidth: 4, borderLeftColor: ACCENT_CYAN,
  },
  studentCardWeb: {
    marginHorizontal: 20, marginBottom: 10,
    borderWidth: 1, borderColor: '#e2e8f0',
    borderLeftWidth: 3, borderLeftColor: ACCENT_CYAN,
    borderRadius: 6,
  },
  cardContentWeb: { padding: 10 },
  avatarContainerWeb: {
    width: 34, height: 34, marginRight: 10,
    backgroundColor: ACCENT_CYAN, borderColor: ACCENT_CYAN,
  },
  avatarTextWeb: { fontSize: 12, color: '#ffffff' },
  studentNameWeb: { fontSize: 14, marginBottom: 1 },
  studentEmailWeb: { fontSize: 11 },

  // Web detail modal
  detailModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  detailModalCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '88%',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 10,
  },
  detailModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  detailModalTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  detailModalSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  detailModalBody: { paddingHorizontal: 4, paddingBottom: 12 },
  cardTouchable: { flex: 1 },
  cardContent: { padding: 16 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  studentInfo: { flexDirection: 'row', flex: 1, alignItems: 'center', marginRight: 10 },
  avatarContainer: {
    width: 44, height: 44, borderRadius: 0,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: ACCENT_CYAN },
  studentDetails: { flex: 1 },
  studentName: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 2 },
  studentEmail: { fontSize: 12, color: MEDIUM_TEXT, fontWeight: '500' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 0, marginBottom: 4 },
  statusBadgeText: { fontSize: 10, fontWeight: '700', color: '#fff', letterSpacing: 1, textTransform: 'uppercase' },
  dependentCountBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 0, gap: 3, marginTop: 2,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  dependentCountText: { fontSize: 10, color: ACCENT_CYAN, fontWeight: '600' },

  // Info pills
  cardInfoRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, gap: 6 },
  infoPill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.04)',
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 0, gap: 4,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  infoPillText: { fontSize: 11, color: MEDIUM_TEXT, fontWeight: '500' },

  expandIndicator: { alignItems: 'center', marginTop: 6 },

  // Expanded
  expandedSection: { paddingHorizontal: 16, paddingBottom: 16 },
  expandedDivider: { height: 1, backgroundColor: 'rgba(0, 212, 255, 0.2)', marginBottom: 12 },
  fieldGrid: {},
  detailRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  detailLabel: { fontSize: 12, color: MEDIUM_TEXT, fontWeight: '600', flex: 1 },
  detailValue: { fontSize: 12, color: '#0f172a', fontWeight: '500', flex: 2, textAlign: 'right' },

  // Actions
  actionRow: { flexDirection: 'row', marginTop: 14, gap: 8 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 0, gap: 6,
  },
  actionBtnText: { color: '#fff', fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  editBtn: { backgroundColor: ACCENT_CYAN },
  deactivateBtn: { backgroundColor: '#f59e0b' },
  activateBtn: { backgroundColor: '#22c55e' },
  deleteBtn: { backgroundColor: '#ef4444' },

  viewProfileBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: 12, paddingVertical: 10, borderRadius: 0,
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
    borderWidth: 1, borderColor: '#e2e8f0', gap: 6,
  },
  viewProfileText: { color: ACCENT_CYAN, fontSize: 13, fontWeight: '600' },

  // Empty
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: MEDIUM_TEXT, textAlign: 'center', marginTop: 16, marginBottom: 24 },
  retryButton: { paddingHorizontal: 24, paddingVertical: 12, backgroundColor: ACCENT_CYAN, borderRadius: 0 },
  retryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  modalContainer: { width: '100%', maxWidth: 500, maxHeight: '90%', borderRadius: 0, overflow: 'hidden' },
  modalGradient: { borderRadius: 0 },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#0f172a', textTransform: 'uppercase', letterSpacing: 1 },
  modalCloseBtn: {
    width: 36, height: 36, borderRadius: 0,
    backgroundColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center', alignItems: 'center',
  },
  modalBody: { padding: 20, maxHeight: 500 },
  modalFooter: {
    flexDirection: 'row', justifyContent: 'flex-end',
    padding: 16, borderTopWidth: 1, borderTopColor: '#e2e8f0', gap: 10,
  },

  // Form
  fieldLabel: { fontSize: 12, color: '#64748b', fontWeight: '600', marginBottom: 6, marginTop: 12 },
  formInput: {
    backgroundColor: '#ffffff', borderRadius: 0,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#0f172a',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  formRow: { flexDirection: 'row', gap: 8 },
  formHalf: { flex: 1 },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  eyeBtn: {
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0',
    borderLeftWidth: 0, paddingHorizontal: 12, paddingVertical: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  createErrorBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#fef2f2', borderTopWidth: 1, borderTopColor: '#fecaca',
    borderBottomWidth: 1, borderBottomColor: '#fecaca',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  createErrorText: { flex: 1, fontSize: 13, color: '#dc2626', fontWeight: '600', lineHeight: 18 },

  typeToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  typeToggleBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 0,
    backgroundColor: '#ffffff', alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  typeToggleBtnActive: { backgroundColor: ACCENT_CYAN, borderColor: ACCENT_CYAN },
  typeToggleText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  typeToggleTextActive: { color: '#fff', fontWeight: '700' },

  cancelBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 0, backgroundColor: 'rgba(0,0,0,0.1)' },
  cancelBtnText: { color: MEDIUM_TEXT, fontSize: 14, fontWeight: '600' },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 0,
    backgroundColor: ACCENT_CYAN, gap: 6,
  },
  submitBtnText: { color: '#fff', fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },

  // Confirm dialog
  confirmOverlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  confirmCard: {
    width: '100%', maxWidth: 420, backgroundColor: '#ffffff',
    borderRadius: 12, padding: 24,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25, shadowRadius: 24, elevation: 12,
  },
  confirmIconWrap: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#fef3c7',
    justifyContent: 'center', alignItems: 'center',
    alignSelf: 'center', marginBottom: 14,
  },
  confirmTitle: {
    fontSize: 18, fontWeight: '700', color: '#0f172a',
    textAlign: 'center', marginBottom: 8,
  },
  confirmMessage: {
    fontSize: 14, color: '#475569', lineHeight: 20,
    textAlign: 'center', marginBottom: 20,
  },
  confirmActions: { flexDirection: 'row', gap: 10 },
  confirmBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, borderRadius: 8, gap: 6,
  },
  confirmBtnGhost: { backgroundColor: '#f1f5f9' },
  confirmBtnGhostText: { color: '#475569', fontSize: 14, fontWeight: '600' },
  confirmBtnPrimary: { backgroundColor: ACCENT_CYAN },
  confirmBtnPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Tabs
  tabRow: {
    flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 8,
  },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 0, gap: 6,
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  tabBtnActive: {
    backgroundColor: ACCENT_CYAN, borderColor: ACCENT_CYAN,
  },
  tabBtnText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  tabBtnTextActive: { color: '#fff', fontWeight: '700' },

  tabHint: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.04)', borderRadius: 0,
    padding: 12, gap: 8, marginBottom: 8,
  },
  tabHintText: { flex: 1, fontSize: 12, color: '#64748b', lineHeight: 18 },

  // Step sections (dependent form)
  stepSection: { marginTop: 12 },
  stepHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 },
  stepBadge: {
    width: 28, height: 28, borderRadius: 0,
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    justifyContent: 'center', alignItems: 'center',
  },
  stepBadgeComplete: { backgroundColor: '#22c55e' },
  stepBadgeText: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
  stepTitle: { fontSize: 15, color: '#0f172a', fontWeight: '700' },

  // Parent search
  parentSearchContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#ffffff', borderRadius: 0,
    paddingHorizontal: 12, gap: 8,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  parentSearchInput: { flex: 1, height: 44, fontSize: 14, color: '#0f172a' },
  parentResultsList: {
    marginTop: 8, borderRadius: 0, overflow: 'hidden',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  parentResultItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 10, gap: 10,
    backgroundColor: 'rgba(0,0,0,0.02)',
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  parentResultAvatar: {
    width: 34, height: 34, borderRadius: 0,
    backgroundColor: 'rgba(2,132,199,0.25)',
    justifyContent: 'center', alignItems: 'center',
  },
  parentResultAvatarText: { color: '#0f172a', fontSize: 12, fontWeight: '700' },
  parentResultName: { color: '#0f172a', fontSize: 13, fontWeight: '600' },
  parentResultEmail: { color: '#64748b', fontSize: 11 },
  parentResultDepBadge: {
    backgroundColor: 'rgba(2,132,199,0.15)',
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 0,
  },
  parentResultDepText: { color: '#0f172a', fontSize: 10, fontWeight: '600' },
  noResultsText: { color: '#64748b', fontSize: 13, marginTop: 10, textAlign: 'center' },

  // Selected parent card
  selectedParentCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(34,197,94,0.12)', borderRadius: 0,
    padding: 12, borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)',
  },
  selectedParentInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 },
  selectedParentAvatar: {
    width: 38, height: 38, borderRadius: 0,
    backgroundColor: '#22c55e',
    justifyContent: 'center', alignItems: 'center',
  },
  selectedParentAvatarText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  selectedParentName: { color: '#0f172a', fontSize: 14, fontWeight: '600' },
  selectedParentEmail: { color: '#64748b', fontSize: 11 },
  changeParentBtn: {
    backgroundColor: 'rgba(0,0,0,0.1)',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 0,
  },
  changeParentBtnText: { color: '#475569', fontSize: 12, fontWeight: '600' },

  // Dependents section in expanded card
  dependentsSection: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: '#e2e8f0',
  },
  dependentsSectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10,
  },
  dependentsSectionTitle: {
    fontSize: 14, fontWeight: '700', color: ACCENT_CYAN, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  dependentCard: {
    backgroundColor: 'rgba(2,132,199,0.06)',
    borderRadius: 0, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: '#e2e8f0',
    borderLeftWidth: 3, borderLeftColor: ACCENT_CYAN,
  },
  dependentCardHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  dependentAvatar: {
    width: 34, height: 34, borderRadius: 0,
    backgroundColor: 'rgba(2,132,199,0.25)',
    justifyContent: 'center', alignItems: 'center',
  },
  dependentAvatarText: { color: '#0f172a', fontSize: 12, fontWeight: '700' },
  dependentName: { color: '#0f172a', fontSize: 14, fontWeight: '600' },
  dependentMeta: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 },
  dependentMetaText: { color: '#64748b', fontSize: 11 },
  noDependentsText: { color: '#64748b', fontSize: 12, textAlign: 'center', paddingVertical: 8 },

  // View Enrolled Lessons button on dependent cards
  viewDependentLessonsBtn: {
    marginTop: 10, paddingVertical: 8, paddingHorizontal: 14,
    backgroundColor: ACCENT_CYAN, borderRadius: 0, alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  viewDependentLessonsText: {
    color: '#fff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5,
  },
});

export default StudentDatabaseScreen;
