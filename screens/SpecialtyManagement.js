import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  RefreshControl,
  FlatList,
  SafeAreaView,
  Animated,
  Dimensions,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

const { width, height } = Dimensions.get('window');
const isMobile = width < 768;

const SpecialtyManagement = ({ navigation, route }) => {
  const { instructorId, userId, isPersonalView } = route?.params || {};
  
  const [specialties, setSpecialties] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [lessonTypes, setLessonTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [selectedLessonType, setSelectedLessonType] = useState(null);
  
  // Table state
  const [tableSearch, setTableSearch] = useState('');
  const [sortCol, setSortCol] = useState('instructor');
  const [sortDir, setSortDir] = useState('asc');
  const [filterInstructor, setFilterInstructor] = useState('all');
  
  // Check if this is a personal view for a specific instructor
  const isPersonalViewMode = !!(isPersonalView && instructorId);

  // Floating animations for background shapes
  const floatAnim1 = useRef(new Animated.Value(0)).current;
  const floatAnim2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadData();

    // Start floating animations
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim1, {
          toValue: 1,
          duration: 6000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim1, {
          toValue: 0,
          duration: 6000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim2, {
          toValue: 1,
          duration: 8000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim2, {
          toValue: 0,
          duration: 8000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [specialtiesResponse, instructorsResponse, lessonTypesResponse] = await Promise.all([
        fetch(buildApiUrl('/admin/instructor-specialties')),
        fetch(buildApiUrl('/admin/instructors')),
        fetch(buildApiUrl('/admin/lesson-types')),
      ]);

      if (specialtiesResponse.ok) {
        const specialtiesData = await specialtiesResponse.json();
        
        // Filter specialties for personal view
        if (isPersonalViewMode) {
          // Only show specialties for the current instructor
          const filteredSpecialties = specialtiesData.specialties.filter(
            specialty => Number(specialty.instructor_id) === Number(instructorId)
          );
          setSpecialties(filteredSpecialties);
        } else {
          setSpecialties(specialtiesData.specialties);
        }
      }

      if (instructorsResponse.ok) {
        const instructorsData = await instructorsResponse.json();
        
        // Filter instructors for personal view
        if (isPersonalViewMode) {
          // Only show the current instructor
          const currentInstructor = instructorsData.instructors.find(
            i => Number(i.instructor_id) === Number(instructorId) && i.is_active === 1
          );
          setInstructors(currentInstructor ? [currentInstructor] : []);
        } else {
          setInstructors(instructorsData.instructors.filter(i => i.is_active === 1));
        }
      }

      if (lessonTypesResponse.ok) {
        const lessonTypesData = await lessonTypesResponse.json();
        setLessonTypes(lessonTypesData.lesson_types.filter(t => t.is_active === 1));
      }
    } catch (error) {
      console.error('Error loading data:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const openAssignModal = () => {
    // Check if instructor has any available specialties to request in personal view mode
    if (isPersonalViewMode) {
      const availableSpecialties = getAvailableLessonTypes();
      if (availableSpecialties.length === 0) {
        WebCompatibleAlert.alert(
          'All Specialties Assigned',
          'You already have all available specialties assigned to your account. Contact an administrator if you need additional specialty types.',
          [{ text: 'OK' }]
        );
        return;
      }
    }
    
    // console.log(('🔴 Opening assign modal');
    // console.log(('🔴 isPersonalViewMode:', isPersonalViewMode);
    // console.log(('🔴 instructors:', instructors);
    // console.log(('🔴 lessonTypes:', lessonTypes);
    
    // Pre-select current instructor in personal view mode
    if (isPersonalViewMode && instructors.length > 0) {
      // console.log(('🔴 Pre-selecting instructor:', instructors[0]);
      setSelectedInstructor(instructors[0]); // Should be the current instructor
    } else {
      setSelectedInstructor(null);
    }
    setSelectedLessonType(null);
    
    // console.log(('🔴 About to set modal visible');
    setAssignModalVisible(true);
  };

  const handleAssignSpecialty = async () => {
    if (!selectedInstructor || !selectedLessonType) {
      WebCompatibleAlert.alert('Error', 'Please select both an instructor and a lesson type');
      return;
    }

    try {
      const response = await fetch(buildApiUrl('/admin/instructor-specialties'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          instructor_id: selectedInstructor.instructor_id,
          type_id: selectedLessonType.type_id,
        }),
      });

      if (response.ok) {
        const successMessage = isPersonalViewMode 
          ? 'Specialty request submitted successfully! An administrator will review your request.'
          : 'Specialty assigned successfully';
        WebCompatibleAlert.alert('Success', successMessage);
        setAssignModalVisible(false);
        loadData();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to assign specialty');
      }
    } catch (error) {
      console.error('Error assigning specialty:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleRemoveSpecialty = (specialty) => {
    WebCompatibleAlert.alert(
      'Confirm Removal',
      `Remove ${specialty.lesson_type_name} specialty from ${specialty.first_name} ${specialty.last_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeSpecialty(specialty.instructor_id, specialty.type_id),
        },
      ]
    );
  };

  const removeSpecialty = async (instructorId, typeId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructor-specialties/${instructorId}/${typeId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Specialty removed successfully');
        loadData();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to remove specialty');
      }
    } catch (error) {
      console.error('Error removing specialty:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  // Group specialties by instructor
  const groupedSpecialties = specialties.reduce((acc, specialty) => {
    const key = `${specialty.instructor_id}`;
    if (!acc[key]) {
      acc[key] = {
        instructor: {
          instructor_id: specialty.instructor_id,
          first_name: specialty.first_name,
          last_name: specialty.last_name,
          email: specialty.email,
        },
        specialties: [],
      };
    }
    acc[key].specialties.push(specialty);
    return acc;
  }, {});

  // Hoverable row component for table
  const HoverRow = useCallback(({ children, style }) => {
    const [hovered, setHovered] = useState(false);
    return (
      <View
        style={[style, hovered && styles.tableRowHover]}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {children}
      </View>
    );
  }, []);

  // Get available lesson types for the current instructor (excluding ones they already have)
  const getAvailableLessonTypes = () => {
    if (!isPersonalViewMode || !instructorId) {
      return lessonTypes; // Show all for admin view
    }
    
    // Get current instructor's existing specialty type IDs
    const currentInstructorSpecialties = specialties.filter(
      specialty => Number(specialty.instructor_id) === Number(instructorId)
    );
    const existingTypeIds = currentInstructorSpecialties.map(s => s.type_id);
    
    // Filter out lesson types that the instructor already has
    return lessonTypes.filter(lessonType => !existingTypeIds.includes(lessonType.type_id));
  };

  const renderSpecialtyGroup = (group) => (
    <View key={group.instructor.instructor_id} style={styles.instructorCard}>
      <View style={styles.instructorHeader}>
        <View style={styles.instructorInfo}>
          <View style={styles.instructorNameContainer}>
            <Ionicons name="person" size={16} color="#475569" />
            <Text style={styles.instructorName}>
              {group.instructor.first_name} {group.instructor.last_name}
            </Text>
          </View>
          <Text style={styles.instructorEmail}>{group.instructor.email}</Text>
        </View>
        <View style={styles.specialtyCountBadge}>
          <Text style={styles.specialtyCount}>
            {group.specialties.length}
          </Text>
        </View>
      </View>

      <View style={styles.specialtiesContainer}>
        {group.specialties.map((specialty) => (
          <View key={`${specialty.instructor_id}-${specialty.type_id}`} style={styles.specialtyItem}>
            <View style={styles.specialtyInfo}>
              <View style={styles.specialtyHeader}>
                <Ionicons name="star" size={14} color="#FFD700" />
                <Text style={styles.specialtyName}>{specialty.lesson_type_name}</Text>
              </View>
              <Text style={styles.specialtyDescription}>{specialty.description}</Text>
              <Text style={styles.specialtyPrice}>Base Price: ${specialty.base_price}</Text>
            </View>
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => handleRemoveSpecialty(specialty)}
            >
              <Ionicons name="trash" size={18} color="#ff6b6b" />
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </View>
  );

  const renderAssignModal = () => {
    // console.log(('🔴 Rendering assign modal, visible:', assignModalVisible);
    // console.log(('🔴 Modal data check - instructors:', instructors?.length, 'lessonTypes:', lessonTypes?.length);
    
    if (!assignModalVisible) {
      return null;
    }
    
    // Safety check - don't render modal if data isn't loaded
    const availableLessonTypes = getAvailableLessonTypes();
    if (!instructors || !lessonTypes || instructors.length === 0 || lessonTypes.length === 0) {
      // console.log(('🔴 Data not ready for modal, returning null');
      return null;
    }
    
    return (
      <Modal
        visible={assignModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setAssignModalVisible(false)}
      >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {isPersonalViewMode ? 'Request New Specialty' : 'Assign Specialty'}
            </Text>
            <TouchableOpacity onPress={() => setAssignModalVisible(false)}>
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <Text style={styles.sectionTitle}>
              {isPersonalViewMode ? 'Instructor' : 'Select Instructor'}
            </Text>
            <ScrollView style={styles.selectionList} nestedScrollEnabled>
              {instructors && instructors.length > 0 ? instructors.map((instructor) => {
                try {
                  return (
                <TouchableOpacity
                  key={instructor.instructor_id}
                  style={[
                    styles.selectionItem,
                    selectedInstructor?.instructor_id === instructor.instructor_id &&
                      styles.selectionItemActive,
                    isPersonalViewMode && styles.selectionItemDisabled,
                  ]}
                  onPress={() => !isPersonalViewMode && setSelectedInstructor(instructor)}
                  disabled={isPersonalViewMode}
                >
                  <View style={styles.selectionInfo}>
                    <Text style={styles.selectionName}>
                      {instructor.first_name} {instructor.last_name}
                    </Text>
                    <Text style={styles.selectionEmail}>{instructor.email}</Text>
                  </View>
                  {selectedInstructor?.instructor_id === instructor.instructor_id && (
                    <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
                  )}
                </TouchableOpacity>
                  );
                } catch (error) {
                  console.error('🔴 Error rendering instructor:', error);
                  return null;
                }
              }) : (
                <View style={styles.emptySelection}>
                  <Text style={styles.emptySelectionText}>Loading instructors...</Text>
                </View>
              )}
            </ScrollView>

            <Text style={styles.sectionTitle}>Select Lesson Type</Text>
            <ScrollView style={styles.selectionList} nestedScrollEnabled>
              {getAvailableLessonTypes().length > 0 ? (
                getAvailableLessonTypes().map((lessonType) => (
                  <TouchableOpacity
                    key={lessonType.type_id}
                    style={[
                      styles.selectionItem,
                      selectedLessonType?.type_id === lessonType.type_id &&
                        styles.selectionItemActive,
                    ]}
                    onPress={() => setSelectedLessonType(lessonType)}
                  >
                    <View style={styles.selectionInfo}>
                      <Text style={styles.selectionName}>{lessonType.name}</Text>
                      <Text style={styles.selectionDescription}>{lessonType.description}</Text>
                      <Text style={styles.selectionPrice}>Base Price: ${lessonType.base_price}</Text>
                    </View>
                    {selectedLessonType?.type_id === lessonType.type_id && (
                      <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
                    )}
                  </TouchableOpacity>
                ))
              ) : (
                <View style={styles.emptySelection}>
                  <Text style={styles.emptySelectionText}>
                    {isPersonalViewMode 
                      ? 'You already have all available specialties assigned!' 
                      : 'No lesson types available'
                    }
                  </Text>
                </View>
              )}
            </ScrollView>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setAssignModalVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.assignButton,
                (!selectedInstructor || !selectedLessonType) && styles.assignButtonDisabled,
              ]}
              onPress={handleAssignSpecialty}
              disabled={!selectedInstructor || !selectedLessonType}
            >
              <Text style={styles.assignButtonText}>
                {isPersonalViewMode ? 'Request Specialty' : 'Assign Specialty'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    );
  };

  const groupedData = Object.values(groupedSpecialties);

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        {/* Floating background shapes */}
        <Animated.View
          style={[
            styles.floatingShape1,
            {
              transform: [
                {
                  translateY: floatAnim1.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 30],
                  }),
                },
                {
                  translateX: floatAnim1.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 20],
                  }),
                },
              ],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.floatingShape2,
            {
              transform: [
                {
                  translateY: floatAnim2.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -25],
                  }),
                },
                {
                  translateX: floatAnim2.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -15],
                  }),
                },
              ],
            },
          ]}
        />

        <SafeAreaView style={styles.safeArea}>
          {/* Enhanced Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              onPress={() => navigation.goBack()} 
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="star" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>
                {isPersonalViewMode ? 'My Specialties' : 'Specialty Management'}
              </Text>
            </View>
            <AllBookingsCard navigation={navigation} />
          </View>

          {/* Title Section */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>
              {isPersonalViewMode ? 'My Specialties' : 'Manage Specialties'}
            </Text>
            <Text style={styles.subtitle}>
              {isPersonalViewMode 
                ? `${specialties.length} specialty assignment${specialties.length !== 1 ? 's' : ''}`
                : `${specialties.length} specialty assignment${specialties.length !== 1 ? 's' : ''} • ${groupedData.length} instructor${groupedData.length !== 1 ? 's' : ''}`
              }
            </Text>
          </View>

          {/* Add New Specialty Button */}
          <View style={styles.addSpecialtySection}>
            <TouchableOpacity
              style={styles.addSpecialtyButton}
              onPress={openAssignModal}
            >
              <LinearGradient
                colors={['#7AC143', '#5A9533']}
                style={styles.addButtonGradient}
              >
                <Ionicons name="star-outline" size={24} color="#fff" />
                <Text style={styles.addButtonText}>
                  {isPersonalViewMode ? 'Request New Specialty' : 'New Specialty Assignment'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Content */}
          <ScrollView
            style={styles.content}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          >
            {loading ? (
              <View style={styles.loadingContainer}>
                <View style={styles.loadingCard}>
                  <Ionicons name="hourglass-outline" size={48} color="rgba(255, 255, 255, 0.8)" />
                  <Text style={styles.loadingText}>Loading specialties...</Text>
                </View>
              </View>
            ) : specialties.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyCard}>
                  <Ionicons name="star-outline" size={64} color="rgba(255, 255, 255, 0.6)" />
                  <Text style={styles.emptyText}>
                    {isPersonalViewMode ? 'No specialties assigned to you' : 'No specialty assignments found'}
                  </Text>
                  <Text style={styles.emptySubtext}>
                    {isPersonalViewMode 
                      ? 'Contact an administrator to have specialties assigned to your account.'
                      : 'Get started by assigning your first specialty!'
                    }
                  </Text>
                  {!isPersonalViewMode && (
                    <TouchableOpacity
                      style={styles.emptyActionButton}
                      onPress={openAssignModal}
                    >
                      <LinearGradient
                        colors={['#7AC143', '#5A9533']}
                        style={styles.emptyActionGradient}
                      >
                        <Ionicons name="star-outline" size={20} color="#fff" />
                        <Text style={styles.emptyActionText}>Assign First Specialty</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (() => {
              // Build flat table data from specialties
              let tableData = specialties.map(s => ({
                ...s,
                instructor_name: `${s.first_name} ${s.last_name}`,
              }));

              // Apply search filter
              if (tableSearch) {
                const q = tableSearch.toLowerCase();
                tableData = tableData.filter(s =>
                  s.instructor_name.toLowerCase().includes(q) ||
                  (s.lesson_type_name || '').toLowerCase().includes(q) ||
                  (s.description || '').toLowerCase().includes(q) ||
                  (s.email || '').toLowerCase().includes(q)
                );
              }

              // Apply instructor filter
              if (filterInstructor !== 'all') {
                tableData = tableData.filter(s => String(s.instructor_id) === filterInstructor);
              }

              // Apply sort
              const toggleSort = (col) => {
                if (sortCol === col) {
                  setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                } else {
                  setSortCol(col);
                  setSortDir('asc');
                }
              };

              tableData.sort((a, b) => {
                let valA, valB;
                switch (sortCol) {
                  case 'instructor':
                    valA = a.instructor_name.toLowerCase();
                    valB = b.instructor_name.toLowerCase();
                    break;
                  case 'specialty':
                    valA = (a.lesson_type_name || '').toLowerCase();
                    valB = (b.lesson_type_name || '').toLowerCase();
                    break;
                  case 'description':
                    valA = (a.description || '').toLowerCase();
                    valB = (b.description || '').toLowerCase();
                    break;
                  case 'price':
                    valA = parseFloat(a.base_price) || 0;
                    valB = parseFloat(b.base_price) || 0;
                    break;
                  default:
                    valA = a.instructor_name.toLowerCase();
                    valB = b.instructor_name.toLowerCase();
                }
                if (valA < valB) return sortDir === 'asc' ? -1 : 1;
                if (valA > valB) return sortDir === 'asc' ? 1 : -1;
                return 0;
              });

              // Get unique instructors for filter
              const uniqueInstructors = Object.values(groupedSpecialties).map(g => g.instructor);

              const SortHeader = ({ label, col, flex, center }) => (
                <TouchableOpacity
                  style={[styles.tableHeaderCell, { flex }, center && { justifyContent: 'center' }]}
                  onPress={() => toggleSort(col)}
                >
                  <Text style={styles.tableHeaderText}>{label}</Text>
                  {sortCol === col && (
                    <Ionicons
                      name={sortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                      size={12}
                      color="#0284c7"
                    />
                  )}
                </TouchableOpacity>
              );

              return (
                <View style={styles.tableContainer}>
                  {/* Search & Filter Bar */}
                  <View style={styles.tableToolbar}>
                    <View style={styles.tableSearchBox}>
                      <Ionicons name="search" size={16} color="#64748b" />
                      <TextInput
                        style={styles.tableSearchInput}
                        placeholder="Search instructor, specialty..."
                        placeholderTextColor="#64748b"
                        value={tableSearch}
                        onChangeText={setTableSearch}
                      />
                      {tableSearch ? (
                        <TouchableOpacity onPress={() => setTableSearch('')}>
                          <Ionicons name="close-circle" size={16} color="#64748b" />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    {!isPersonalViewMode && (
                      <View style={styles.tableFilterBox}>
                        <Ionicons name="filter" size={14} color="#64748b" />
                        <TouchableOpacity
                          style={[styles.tableFilterChip, filterInstructor === 'all' && styles.tableFilterChipActive]}
                          onPress={() => setFilterInstructor('all')}
                        >
                          <Text style={[styles.tableFilterChipText, filterInstructor === 'all' && styles.tableFilterChipTextActive]}>All</Text>
                        </TouchableOpacity>
                        {uniqueInstructors.map(inst => (
                          <TouchableOpacity
                            key={inst.instructor_id}
                            style={[styles.tableFilterChip, filterInstructor === String(inst.instructor_id) && styles.tableFilterChipActive]}
                            onPress={() => setFilterInstructor(filterInstructor === String(inst.instructor_id) ? 'all' : String(inst.instructor_id))}
                          >
                            <Text style={[styles.tableFilterChipText, filterInstructor === String(inst.instructor_id) && styles.tableFilterChipTextActive]}>
                              {inst.first_name} {inst.last_name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>

                  {/* Results count */}
                  <Text style={styles.tableResultCount}>
                    {tableData.length} assignment{tableData.length !== 1 ? 's' : ''}
                    {tableSearch || filterInstructor !== 'all' ? ' (filtered)' : ''}
                  </Text>

                  <ScrollView horizontal={!isMobile} showsHorizontalScrollIndicator={!isMobile} contentContainerStyle={{ flexGrow: 1 }}>
                  <View style={{ flex: 1, minWidth: isMobile ? undefined : 600 }}>
                  {/* Table Header */}
                  <View style={styles.tableHeader}>
                    {!isPersonalViewMode && <SortHeader label="Instructor" col="instructor" flex={2} />}
                    <SortHeader label="Specialty" col="specialty" flex={2} />
                    {!isMobile && <SortHeader label="Description" col="description" flex={3} />}
                    <SortHeader label={isMobile ? 'Price' : 'Base Price'} col="price" flex={1} center />
                    <View style={[styles.tableHeaderCell, { flex: 0.8, justifyContent: 'center' }]}>
                      <Text style={styles.tableHeaderText}>Actions</Text>
                    </View>
                  </View>

                  {/* Table Rows */}
                  {tableData.length > 0 ? tableData.map((s, idx) => (
                    <HoverRow key={`${s.instructor_id}-${s.type_id}`} style={[styles.tableRow, idx % 2 === 0 && styles.tableRowAlt]}>
                      {!isPersonalViewMode && (
                        <View style={[styles.tableCell, { flex: 2 }]}>
                          <Ionicons name="person-circle-outline" size={isMobile ? 14 : 16} color="#FF9500" style={{ marginRight: isMobile ? 4 : 6 }} />
                          <Text style={[styles.tableCellText, isMobile && { fontSize: 12 }]} numberOfLines={1}>{s.instructor_name}</Text>
                        </View>
                      )}
                      <View style={[styles.tableCell, { flex: 2 }]}>
                        <Ionicons name="star" size={isMobile ? 12 : 14} color="#FFD700" style={{ marginRight: isMobile ? 4 : 6 }} />
                        <Text style={[styles.tableCellText, isMobile && { fontSize: 12 }]} numberOfLines={1}>{s.lesson_type_name}</Text>
                      </View>
                      {!isMobile && (
                        <View style={[styles.tableCell, { flex: 3 }]}>
                          <Text style={[styles.tableCellText, { color: '#64748b' }]} numberOfLines={1}>{s.description || '—'}</Text>
                        </View>
                      )}
                      <View style={[styles.tableCell, { flex: 1, justifyContent: 'center' }]}>
                        <Text style={[styles.tableCellText, { color: '#10B981', fontWeight: '700' }, isMobile && { fontSize: 12 }]}>${s.base_price}</Text>
                      </View>
                      <View style={[styles.tableCell, { flex: 0.8, justifyContent: 'center' }]}>
                        <TouchableOpacity onPress={() => handleRemoveSpecialty(s)}>
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </HoverRow>
                  )) : (
                    <View style={styles.tableEmptyRow}>
                      <Ionicons name="search" size={20} color="#475569" />
                      <Text style={styles.tableEmptyText}>No assignments match your search</Text>
                    </View>
                  )}
                  </View>
                  </ScrollView>
                </View>
              );
            })()}
          </ScrollView>

          {renderAssignModal()}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradientBackground: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  floatingShape1: {
    position: 'absolute',
    top: height * 0.1,
    right: width * 0.1,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    zIndex: 0,
  },
  floatingShape2: {
    position: 'absolute',
    bottom: height * 0.3,
    left: width * 0.05,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    zIndex: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    zIndex: 1,
  },
  backButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 25,
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  headerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  headerText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headerRight: {
    width: 50,
  },
  titleContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
    zIndex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    fontWeight: '500',
  },
  addSpecialtySection: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    zIndex: 1,
  },
  addSpecialtyButton: {
    borderRadius: 25,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  addButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 30,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 10,
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  specialtiesList: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  instructorCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backdropFilter: 'blur(10px)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  instructorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  instructorInfo: {
    flex: 1,
  },
  instructorNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  instructorName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginLeft: 8,
  },
  instructorEmail: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  specialtyCountBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  specialtyCount: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '700',
  },
  specialtiesContainer: {
    padding: 20,
  },
  specialtyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  specialtyInfo: {
    flex: 1,
  },
  specialtyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  specialtyName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginLeft: 6,
  },
  specialtyDescription: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 5,
    lineHeight: 18,
  },
  specialtyPrice: {
    fontSize: 14,
    color: '#7AC143',
    fontWeight: '600',
  },
  removeButton: {
    backgroundColor: 'rgba(255, 107, 107, 0.2)',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
  },
  // Table styles
  tableContainer: {
    marginHorizontal: 20,
    marginBottom: 24,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tableToolbar: {
    marginBottom: 12,
    gap: 10,
  },
  tableSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  tableSearchInput: {
    flex: 1,
    color: '#0f172a',
    fontSize: 14,
    padding: 0,
    outlineStyle: 'none',
  },
  tableFilterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  tableFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tableFilterChipActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderColor: 'rgba(2, 132, 199, 0.5)',
  },
  tableFilterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  tableFilterChipTextActive: {
    color: '#0284c7',
  },
  tableResultCount: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#e2e8f0',
    marginBottom: 2,
  },
  tableHeaderCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  tableRowHover: {
    backgroundColor: '#e0f2fe',
  },
  tableCell: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tableCellText: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '500',
  },
  tableEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  tableEmptyText: {
    fontSize: 14,
    color: '#475569',
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  loadingText: {
    fontSize: 16,
    color: '#475569',
    fontWeight: '600',
    marginTop: 15,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 25,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    maxWidth: 320,
  },
  emptyText: {
    fontSize: 18,
    color: '#1e293b',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 20,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 25,
    lineHeight: 20,
  },
  emptyActionButton: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  emptyActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 25,
  },
  emptyActionText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 25,
    width: '100%',
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 25,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(2, 132, 199, 0.2)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#E55100',
  },
  modalBody: {
    padding: 25,
    maxHeight: 450,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#E55100',
    marginBottom: 15,
    marginTop: 20,
  },
  selectionList: {
    maxHeight: 180,
    marginBottom: 25,
  },
  selectionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 15,
    marginBottom: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  selectionItemActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    borderColor: '#0284c7',
    borderWidth: 2,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  selectionItemDisabled: {
    opacity: 0.6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  emptySelection: {
    padding: 20,
    alignItems: 'center',
  },
  emptySelectionText: {
    color: '#475569',
    fontSize: 14,
  },
  selectionInfo: {
    flex: 1,
  },
  selectionName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E2E2E',
    marginBottom: 3,
  },
  selectionEmail: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  selectionDescription: {
    fontSize: 13,
    color: '#666',
    marginBottom: 3,
    lineHeight: 18,
  },
  selectionPrice: {
    fontSize: 14,
    color: '#E55100',
    fontWeight: '600',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 25,
    borderTopWidth: 1,
    borderTopColor: 'rgba(2, 132, 199, 0.2)',
  },
  cancelButton: {
    backgroundColor: 'rgba(128, 128, 128, 0.15)',
    paddingHorizontal: 25,
    paddingVertical: 15,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(128, 128, 128, 0.3)',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  assignButton: {
    backgroundColor: '#E55100',
    paddingHorizontal: 25,
    paddingVertical: 15,
    borderRadius: 15,
    shadowColor: '#E55100',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  assignButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  assignButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '700',
  },
});

export default SpecialtyManagement;
