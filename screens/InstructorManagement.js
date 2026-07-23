import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Modal,
  RefreshControl,
  Image,
  Switch,
  SafeAreaView,
  Animated,
  Dimensions,
  Platform,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import AllBookingsCard from '../components/AllBookingsCard';

const { width, height } = Dimensions.get('window');
const isMobile = width < 768;
const IS_WEB = Platform.OS === 'web';

// Match WelcomeScreen color theme
const BRAND_ORANGE = '#FF8C42';
const BRAND_GREEN = '#7AC143';
const ACCENT_CYAN = '#0284c7';

const InstructorManagement = ({ navigation, route }) => {
  const [instructors, setInstructors] = useState([]);
  const [filteredInstructors, setFilteredInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filterModal, setFilterModal] = useState(false);
  const [activeTab, setActiveTab] = useState('active'); // 'active' or 'inactive'
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [filters, setFilters] = useState({
    specialty: '',
    is_active: null,
    sort_by: 'first_name',
    sort_order: 'ASC',
  });
  const [lessonTypes, setLessonTypes] = useState([]);
  const [cardPositions, setCardPositions] = useState({});
  
  // Ref for the ScrollView to enable programmatic scrolling
  const scrollViewRef = useRef(null);

  // Floating animations for background shapes
  const floatAnim1 = useRef(new Animated.Value(0)).current;
  const floatAnim2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    loadInstructors();
    loadLessonTypes();
    
    // Handle navigation params for creating new instructor
    if (route.params?.action === 'create') {
      navigation.navigate('CreateInstructorScreen');
    }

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

  useEffect(() => {
    filterInstructors();
  }, [searchText, instructors, activeTab]);

  const loadInstructors = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams({
        search: searchText,
        specialty: filters.specialty,
        sort_by: filters.sort_by,
        sort_order: filters.sort_order,
      });
      
      if (filters.is_active !== null) {
        queryParams.append('is_active', filters.is_active.toString());
      }

      const response = await fetch(buildApiUrl(`/admin/instructors?${queryParams}`));
      if (response.ok) {
        const data = await response.json();
        setInstructors(data.instructors);
        setFilteredInstructors(data.instructors);
      } else {
        Alert.alert('Error', 'Failed to load instructors');
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      Alert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const loadLessonTypes = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setLessonTypes(data.lesson_types);
      }
    } catch (error) {
      console.error('Error loading lesson types:', error);
    }
  };

  const filterInstructors = () => {
    let filtered = instructors;
    
    // Filter by active/inactive tab
    if (activeTab === 'active') {
      filtered = filtered.filter(instructor => instructor.is_active === 1);
    } else if (activeTab === 'inactive') {
      filtered = filtered.filter(instructor => instructor.is_active === 0);
    }
    
    // Filter by search text
    if (searchText) {
      filtered = filtered.filter(instructor =>
        instructor.first_name.toLowerCase().includes(searchText.toLowerCase()) ||
        instructor.last_name.toLowerCase().includes(searchText.toLowerCase()) ||
        instructor.email.toLowerCase().includes(searchText.toLowerCase())
      );
    }
    
    // Ensure the filtered list is sorted by first name for alphabet navigation
    filtered = filtered.sort((a, b) => {
      const nameA = a.first_name.toLowerCase();
      const nameB = b.first_name.toLowerCase();
      return nameA.localeCompare(nameB);
    });
    
    setFilteredInstructors(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInstructors();
    setRefreshing(false);
  };

  const handleDeleteInstructor = (instructorId, instructorName) => {
    Alert.alert(
      'Confirm Deactivation',
      `Are you sure you want to deactivate ${instructorName}? This will make them unavailable for new bookings.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: () => deleteInstructor(instructorId),
        },
      ]
    );
  };

  const deleteInstructor = async (instructorId) => {
    try {
      const actingUserId = await AsyncStorage.getItem('users_id');
      const response = await fetch(buildApiUrl(`/admin/instructors/${instructorId}`), {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          acting_user_id: actingUserId,
        }),
      });

      if (response.ok) {
        Alert.alert('Success', 'Instructor deactivated successfully');
        loadInstructors();
      } else {
        Alert.alert('Error', 'Failed to deactivate instructor');
      }
    } catch (error) {
      console.error('Error deleting instructor:', error);
      Alert.alert('Error', 'Network error occurred');
    }
  };

  const toggleInstructorStatus = async (instructorId, currentStatus) => {
    try {
      const actingUserId = await AsyncStorage.getItem('users_id');
      const response = await fetch(buildApiUrl(`/admin/instructors/${instructorId}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          is_active: currentStatus ? 0 : 1,
          acting_user_id: actingUserId,
        }),
      });

      if (response.ok) {
        loadInstructors();
      } else {
        Alert.alert('Error', 'Failed to update instructor status');
      }
    } catch (error) {
      console.error('Error updating instructor status:', error);
      Alert.alert('Error', 'Network error occurred');
    }
  };

  const applyFilters = () => {
    setFilterModal(false);
    loadInstructors();
  };

  const resetFilters = () => {
    setFilters({
      specialty: '',
      is_active: null,
      sort_by: 'first_name',
      sort_order: 'ASC',
    });
    setSearchText('');
  };

  const renderTabs = () => {
    const activeCount = instructors.filter(i => i.is_active === 1).length;
    const inactiveCount = instructors.filter(i => i.is_active === 0).length;

    return (
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'active' && styles.activeTab]}
          onPress={() => setActiveTab('active')}
        >
          <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>
            Active ({activeCount})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'inactive' && styles.activeTab]}
          onPress={() => setActiveTab('inactive')}
        >
          <Text style={[styles.tabText, activeTab === 'inactive' && styles.activeTabText]}>
            Inactive ({inactiveCount})
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderAlphabetIndex = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    
    // Get available letters from current filtered instructors
    const availableLetters = new Set(
      filteredInstructors.map(instructor => 
        instructor.first_name.charAt(0).toUpperCase()
      )
    );

    return (
      <View style={styles.alphabetContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.alphabetScrollContent}>
          {alphabet.map(letter => {
            const isAvailable = availableLetters.has(letter);
            const isSelected = selectedLetter === letter;
            
            return (
              <TouchableOpacity
                key={letter}
                style={[
                  styles.alphabetLetter,
                  isSelected && styles.alphabetLetterSelected,
                  !isAvailable && styles.alphabetLetterDisabled
                ]}
                onPress={() => scrollToLetter(letter)}
                disabled={!isAvailable}
              >
                <Text style={[
                  styles.alphabetLetterText,
                  isSelected && styles.alphabetLetterTextSelected,
                  !isAvailable && styles.alphabetLetterTextDisabled
                ]}>
                  {letter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const scrollToLetter = (letter) => {
    setSelectedLetter(letter);
    
    // Find the first instructor whose name starts with the selected letter
    const targetInstructor = filteredInstructors.find(instructor => {
      const firstLetter = instructor.first_name.charAt(0).toUpperCase();
      return firstLetter === letter;
    });
    
    if (targetInstructor && scrollViewRef.current) {
      const targetPosition = cardPositions[targetInstructor.instructor_id];
      
      if (targetPosition !== undefined) {
        // Use the measured position
        scrollViewRef.current.scrollTo({
          y: Math.max(0, targetPosition - 50), // Subtract 50 for some padding
          animated: true
        });
      } else {
        // Fallback to index-based calculation if position not measured yet
        const targetIndex = filteredInstructors.findIndex(instructor => 
          instructor.instructor_id === targetInstructor.instructor_id
        );
        
        if (targetIndex !== -1) {
          // Conservative estimate for scroll position
          const estimatedPosition = targetIndex * 180; // Average card height
          scrollViewRef.current.scrollTo({
            y: Math.max(0, estimatedPosition),
            animated: true
          });
        }
      }
    }

    // Clear selection after a short delay
    setTimeout(() => setSelectedLetter(null), 1000);
  };

  // Hoverable row component for table
  const HoverRow = useCallback(({ children, style }) => {
    const [hovered, setHovered] = useState(false);
    return (
      <View
        style={[style, hovered && styles.tblRowHover]}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {children}
      </View>
    );
  }, []);

  // Table sort state
  const [tblSortCol, setTblSortCol] = useState('name');
  const [tblSortDir, setTblSortDir] = useState('asc');

  const renderInstructorCard = (instructor, index) => (
    <View 
      key={instructor.instructor_id} 
      style={styles.instructorCard}
      onLayout={(event) => {
        const { y } = event.nativeEvent.layout;
        setCardPositions(prev => ({
          ...prev,
          [instructor.instructor_id]: y
        }));
      }}
    >
      <View style={styles.instructorHeader}>
        <View style={styles.instructorInfo}>
          {instructor.profile_image_url ? (
            <Image
              source={{ uri: instructor.profile_image_url }}
              style={styles.profileImage}
            />
          ) : (
            <View style={styles.profileImagePlaceholder}>
              <Ionicons name="person" size={28} color="#64748b" />
            </View>
          )}
          <View style={styles.instructorDetails}>
            <Text style={styles.instructorName}>
              {instructor.first_name} {instructor.last_name}
            </Text>
            <Text style={styles.instructorEmail}>{instructor.email}</Text>
            <Text style={styles.instructorPhone}>{instructor.phone || 'No phone'}</Text>
            <View style={styles.rateContainer}>
              <Text style={styles.instructorRate}>
                ${instructor.hourly_rate}
              </Text>
              <Text style={styles.rateLabel}>/hour</Text>
            </View>
          </View>
        </View>
        
        <View style={styles.instructorActions}>
          <View style={styles.statusBadge}>
            <View style={[styles.statusDot, { backgroundColor: instructor.is_active === 1 ? '#10B981' : '#64748b' }]} />
            <Text style={styles.statusText}>{instructor.is_active === 1 ? 'Active' : 'Inactive'}</Text>
          </View>
          <Switch
            value={instructor.is_active === 1}
            onValueChange={() => toggleInstructorStatus(instructor.instructor_id, instructor.is_active === 1)}
            trackColor={{ false: '#374151', true: 'rgba(16, 185, 129, 0.3)' }}
            thumbColor={instructor.is_active === 1 ? '#10B981' : '#9ca3af'}
            style={styles.statusSwitch}
          />
        </View>
      </View>

      {(instructor.specialty_names || instructor.bio) && (
        <View style={styles.instructorMeta}>
          {instructor.specialty_names && (
            <View style={styles.specialtiesContainer}>
              <Ionicons name="school-outline" size={14} color={ACCENT_CYAN} />
              <Text style={styles.specialties}>{instructor.specialty_names}</Text>
            </View>
          )}
          {instructor.bio && (
            <Text style={styles.bio} numberOfLines={2}>
              {instructor.bio}
            </Text>
          )}
        </View>
      )}

      <View style={styles.instructorFooter}>
        <TouchableOpacity
          style={[styles.actionButton, styles.editButton]}
          onPress={() => navigation.navigate('CreateInstructorScreen', { instructor })}
        >
          <Ionicons name="create-outline" size={16} color={ACCENT_CYAN} />
          <Text style={[styles.actionButtonText, { color: ACCENT_CYAN }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.viewButton]}
          onPress={() => navigation.navigate('InstructorDetail', { instructorId: instructor.instructor_id })}
        >
          <Ionicons name="eye-outline" size={16} color="#10B981" />
          <Text style={[styles.actionButtonText, { color: '#10B981' }]}>View</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.scheduleButton]}
          onPress={() => navigation.navigate('AvailabilityManagement', { instructorId: instructor.instructor_id })}
        >
          <Ionicons name="calendar-outline" size={16} color={ACCENT_CYAN} />
          <Text style={[styles.actionButtonText, { color: ACCENT_CYAN }]}>Schedule</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteButton]}
          onPress={() => handleDeleteInstructor(instructor.instructor_id, `${instructor.first_name} ${instructor.last_name}`)}
        >
          <Ionicons name="trash-outline" size={16} color="#ef4444" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderFilterModal = () => (
    <Modal
      visible={filterModal}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setFilterModal(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter Instructors</Text>
            <TouchableOpacity onPress={() => setFilterModal(false)}>
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <Text style={styles.filterLabel}>Specialty</Text>
            <View style={styles.filterOptions}>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.specialty === '' && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, specialty: '' })}
              >
                <Text style={styles.filterOptionText}>All Specialties</Text>
              </TouchableOpacity>
              {lessonTypes.map((type) => (
                <TouchableOpacity
                  key={type.type_id}
                  style={[
                    styles.filterOption,
                    filters.specialty === type.name && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({ ...filters, specialty: type.name })}
                >
                  <Text style={styles.filterOptionText}>{type.name}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.filterLabel}>Status</Text>
            <View style={styles.filterOptions}>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.is_active === null && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, is_active: null })}
              >
                <Text style={styles.filterOptionText}>All Statuses</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.is_active === true && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, is_active: true })}
              >
                <Text style={styles.filterOptionText}>Active Only</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.is_active === false && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, is_active: false })}
              >
                <Text style={styles.filterOptionText}>Inactive Only</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.filterLabel}>Sort By</Text>
            <View style={styles.filterOptions}>
              {[
                { key: 'first_name', label: 'First Name' },
                { key: 'last_name', label: 'Last Name' },
                { key: 'email', label: 'Email' },
                { key: 'hourly_rate', label: 'Hourly Rate' },
                { key: 'created_at', label: 'Date Added' },
              ].map((sortOption) => (
                <TouchableOpacity
                  key={sortOption.key}
                  style={[
                    styles.filterOption,
                    filters.sort_by === sortOption.key && styles.filterOptionActive,
                  ]}
                  onPress={() => setFilters({ ...filters, sort_by: sortOption.key })}
                >
                  <Text style={styles.filterOptionText}>{sortOption.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.filterLabel}>Sort Order</Text>
            <View style={styles.filterOptions}>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.sort_order === 'ASC' && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, sort_order: 'ASC' })}
              >
                <Text style={styles.filterOptionText}>Ascending</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterOption,
                  filters.sort_order === 'DESC' && styles.filterOptionActive,
                ]}
                onPress={() => setFilters({ ...filters, sort_order: 'DESC' })}
              >
                <Text style={styles.filterOptionText}>Descending</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.resetButton} onPress={resetFilters}>
              <Text style={styles.resetButtonText}>Reset</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.applyButton} onPress={applyFilters}>
              <Text style={styles.applyButtonText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              onPress={() => navigation.goBack()} 
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={22} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerText}>INSTRUCTOR MANAGEMENT</Text>
            </View>
            <View style={styles.headerRight}>
              <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
              <TouchableOpacity 
                style={styles.headerIconButton}
                onPress={onRefresh}
              >
                <Ionicons name="refresh" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
          </View>

          {IS_WEB ? (
            /* Web compact toolbar */
            <View style={styles.webToolbar}>
              <View style={styles.webToolbarRow}>
                <Text style={styles.webPageTitle}>Instructors</Text>
                <Text style={styles.webPageCount}>
                  {filteredInstructors.length} {activeTab}
                </Text>
                <View style={{ width: 16 }} />
                {renderTabs()}
                <View style={{ flex: 1 }} />
                <TouchableOpacity
                  style={styles.webAddButton}
                  onPress={() => navigation.navigate('CreateInstructorScreen')}
                >
                  <Ionicons name="person-add" size={15} color="#fff" />
                  <Text style={styles.webAddButtonText}>Add Instructor</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.webSearchRow}>
                <View style={[styles.searchInputContainer, styles.webSearchInputContainer]}>
                  <Ionicons name="search" size={16} color="#64748b" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search instructors..."
                    placeholderTextColor="#94a3b8"
                    value={searchText}
                    onChangeText={setSearchText}
                  />
                  {searchText.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchText('')}>
                      <Ionicons name="close-circle" size={16} color="#64748b" />
                    </TouchableOpacity>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.filterButton}
                  onPress={() => setFilterModal(true)}
                >
                  <Ionicons name="options-outline" size={18} color="#0f172a" />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              {/* Welcome Section */}
              <View style={styles.welcomeSection}>
                <Text style={styles.welcomeGreeting}>Manage</Text>
                <Text style={styles.welcomeName}>Instructors</Text>
                <Text style={styles.welcomeSubtitle}>
                  {filteredInstructors.length} instructor{filteredInstructors.length !== 1 ? 's' : ''} {activeTab}
                </Text>
              </View>

              {/* Tabs Section */}
              {renderTabs()}

              {/* Add Instructor Button */}
              <View style={styles.addInstructorSection}>
                <TouchableOpacity
                  style={styles.addInstructorButton}
                  onPress={() => navigation.navigate('CreateInstructorScreen')}
                >
                  <View style={styles.addButtonContent}>
                    <View style={styles.addButtonIcon}>
                      <Ionicons name="person-add" size={20} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.addButtonText}>Add New Instructor</Text>
                      <Text style={styles.addButtonSubtext}>Create a new instructor profile</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#94a3b8" style={styles.addButtonArrow} />
                  </View>
                </TouchableOpacity>
              </View>

              {/* Search and Filter Section */}
              <View style={styles.searchSection}>
                <View style={styles.searchContainer}>
                  <View style={styles.searchInputContainer}>
                    <Ionicons name="search" size={18} color="#64748b" />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search instructors..."
                      placeholderTextColor="#94a3b8"
                      value={searchText}
                      onChangeText={setSearchText}
                    />
                    {searchText.length > 0 && (
                      <TouchableOpacity onPress={() => setSearchText('')}>
                        <Ionicons name="close-circle" size={18} color="#64748b" />
                      </TouchableOpacity>
                    )}
                  </View>
                  <TouchableOpacity
                    style={styles.filterButton}
                    onPress={() => setFilterModal(true)}
                  >
                    <Ionicons name="options-outline" size={20} color="#0f172a" />
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}

          {/* Alphabet Index Navigation */}
          {!searchText && filteredInstructors.length > 0 && renderAlphabetIndex()}

          {/* Content */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.content}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          >
            {loading ? (
              <View style={styles.loadingContainer}>
                <View style={styles.loadingCard}>
                  <Ionicons name="hourglass-outline" size={48} color="#475569" />
                  <Text style={styles.loadingText}>Loading instructors...</Text>
                </View>
              </View>
            ) : filteredInstructors.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyCard}>
                  <Ionicons name="people-outline" size={64} color="#64748b" />
                  <Text style={styles.emptyText}>No instructors found</Text>
                  <Text style={styles.emptySubtext}>
                    {searchText ? 'Try adjusting your search criteria' : 'Get started by adding your first instructor!'}
                  </Text>
                  {!searchText && (
                    <TouchableOpacity
                      style={styles.emptyActionButton}
                      onPress={() => navigation.navigate('CreateInstructorScreen')}
                    >
                      <LinearGradient
                        colors={['#7AC143', '#5A9533']}
                        style={styles.emptyActionGradient}
                      >
                        <Ionicons name="person-add" size={20} color="#fff" />
                        <Text style={styles.emptyActionText}>Add First Instructor</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (() => {
              // Sort the filtered instructors for table
              const toggleSort = (col) => {
                if (tblSortCol === col) {
                  setTblSortDir(tblSortDir === 'asc' ? 'desc' : 'asc');
                } else {
                  setTblSortCol(col);
                  setTblSortDir('asc');
                }
              };

              const sortedInstructors = [...filteredInstructors].sort((a, b) => {
                let valA, valB;
                switch (tblSortCol) {
                  case 'name':
                    valA = `${a.first_name} ${a.last_name}`.toLowerCase();
                    valB = `${b.first_name} ${b.last_name}`.toLowerCase();
                    break;
                  case 'email':
                    valA = (a.email || '').toLowerCase();
                    valB = (b.email || '').toLowerCase();
                    break;
                  case 'phone':
                    valA = (a.phone || '').toLowerCase();
                    valB = (b.phone || '').toLowerCase();
                    break;
                  case 'rate':
                    valA = parseFloat(a.hourly_rate) || 0;
                    valB = parseFloat(b.hourly_rate) || 0;
                    break;
                  case 'specialties':
                    valA = (a.specialty_names || '').toLowerCase();
                    valB = (b.specialty_names || '').toLowerCase();
                    break;
                  case 'status':
                    valA = a.is_active ? 1 : 0;
                    valB = b.is_active ? 1 : 0;
                    break;
                  default:
                    valA = `${a.first_name} ${a.last_name}`.toLowerCase();
                    valB = `${b.first_name} ${b.last_name}`.toLowerCase();
                }
                if (valA < valB) return tblSortDir === 'asc' ? -1 : 1;
                if (valA > valB) return tblSortDir === 'asc' ? 1 : -1;
                return 0;
              });

              const SortHeader = ({ label, col, flex, center }) => (
                <TouchableOpacity
                  style={[styles.tblHeaderCell, { flex }, center && { justifyContent: 'center' }]}
                  onPress={() => toggleSort(col)}
                >
                  <Text style={styles.tblHeaderText}>{label}</Text>
                  {tblSortCol === col && (
                    <Ionicons
                      name={tblSortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                      size={12}
                      color="#0284c7"
                    />
                  )}
                </TouchableOpacity>
              );

              if (isMobile) {
                // Mobile: simple single-row list — Name, Status, Actions only
                return (
                  <View style={styles.tblContainer}>
                    <Text style={styles.tblResultCount}>
                      {sortedInstructors.length} instructor{sortedInstructors.length !== 1 ? 's' : ''}
                    </Text>
                    {/* Mobile header */}
                    <View style={styles.mobHeader}>
                      <Text style={[styles.mobHeaderText, { flex: 1 }]}>Name</Text>
                      <Text style={[styles.mobHeaderText, { width: 50, textAlign: 'center' }]}>Status</Text>
                      <Text style={[styles.mobHeaderText, { width: 120, textAlign: 'center' }]}>Actions</Text>
                    </View>
                    {sortedInstructors.map((instructor, idx) => (
                      <View key={instructor.instructor_id} style={[styles.mobRow, idx % 2 === 0 && styles.mobRowAlt]}>
                        <View style={styles.mobNameCell}>
                          {instructor.profile_image_url ? (
                            <Image source={{ uri: instructor.profile_image_url }} style={styles.mobAvatar} />
                          ) : (
                            <View style={styles.mobAvatarPlaceholder}>
                              <Ionicons name="person" size={12} color="#64748b" />
                            </View>
                          )}
                          <Text style={styles.mobName} numberOfLines={1}>
                            {instructor.first_name} {instructor.last_name}
                          </Text>
                        </View>
                        <View style={{ width: 50, alignItems: 'center' }}>
                          <View style={[styles.tblStatusBadge, instructor.is_active === 1 ? styles.tblStatusActive : styles.tblStatusInactive]}>
                            <Text style={[styles.tblStatusText, instructor.is_active === 1 ? styles.tblStatusTextActive : styles.tblStatusTextInactive]}>
                              {instructor.is_active === 1 ? 'On' : 'Off'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.mobActions}>
                          <TouchableOpacity style={styles.mobActionBtn} onPress={() => navigation.navigate('CreateInstructorScreen', { instructor })}>
                            <Ionicons name="create-outline" size={14} color={ACCENT_CYAN} />
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.mobActionBtn} onPress={() => navigation.navigate('InstructorDetail', { instructorId: instructor.instructor_id })}>
                            <Ionicons name="eye-outline" size={14} color="#10B981" />
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.mobActionBtn} onPress={() => navigation.navigate('AvailabilityManagement', { instructorId: instructor.instructor_id })}>
                            <Ionicons name="calendar-outline" size={14} color="#FF9500" />
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.mobActionBtn} onPress={() => toggleInstructorStatus(instructor.instructor_id, instructor.is_active === 1)}>
                            <Ionicons name={instructor.is_active === 1 ? 'toggle-sharp' : 'toggle-outline'} size={14} color={instructor.is_active === 1 ? '#10B981' : '#64748b'} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                );
              }

              // Desktop: full table layout
              return (
                <View style={styles.tblContainer}>
                  {/* Results count */}
                  <Text style={styles.tblResultCount}>
                    {sortedInstructors.length} instructor{sortedInstructors.length !== 1 ? 's' : ''}
                  </Text>

                  <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
                  <View style={{ flex: 1, minWidth: 850 }}>
                  {/* Table Header */}
                  <View style={styles.tblHeader}>
                    <SortHeader label="Name" col="name" flex={2} />
                    <SortHeader label="Email" col="email" flex={2.5} />
                    <SortHeader label="Phone" col="phone" flex={1.5} />
                    <SortHeader label="Rate" col="rate" flex={1} center />
                    <SortHeader label="Specialties" col="specialties" flex={2.5} />
                    <SortHeader label="Status" col="status" flex={1} center />
                    <View style={[styles.tblHeaderCell, { flex: 2, justifyContent: 'center' }]}>
                      <Text style={styles.tblHeaderText}>Actions</Text>
                    </View>
                  </View>

                  {/* Table Rows */}
                  {sortedInstructors.map((instructor, idx) => (
                    <HoverRow key={instructor.instructor_id} style={[styles.tblRow, idx % 2 === 0 && styles.tblRowAlt]}>
                      <View style={[styles.tblCell, { flex: 2 }]}>
                        {instructor.profile_image_url ? (
                          <Image
                            source={{ uri: instructor.profile_image_url }}
                            style={styles.tblProfileImg}
                          />
                        ) : (
                          <View style={styles.tblProfilePlaceholder}>
                            <Ionicons name="person" size={14} color="#64748b" />
                          </View>
                        )}
                        <Text style={[styles.tblCellText, { fontWeight: '600' }]} numberOfLines={1}>
                          {instructor.first_name} {instructor.last_name}
                        </Text>
                      </View>
                      <View style={[styles.tblCell, { flex: 2.5 }]}>
                        <Text style={[styles.tblCellText, { color: '#475569' }]} numberOfLines={1}>{instructor.email}</Text>
                      </View>
                      <View style={[styles.tblCell, { flex: 1.5 }]}>
                        <Text style={[styles.tblCellText, { color: '#475569' }]} numberOfLines={1}>{instructor.phone || '—'}</Text>
                      </View>
                      <View style={[styles.tblCell, { flex: 1, justifyContent: 'center' }]}>
                        <Text style={[styles.tblCellText, { color: BRAND_GREEN, fontWeight: '700' }]}>${instructor.hourly_rate}</Text>
                      </View>
                      <View style={[styles.tblCell, { flex: 2.5 }]}>
                        <Text style={[styles.tblCellText, { color: ACCENT_CYAN, fontSize: 12 }]} numberOfLines={1}>
                          {instructor.specialty_names || '—'}
                        </Text>
                      </View>
                      <View style={[styles.tblCell, { flex: 1, justifyContent: 'center' }]}>
                        <View style={[styles.tblStatusBadge, instructor.is_active === 1 ? styles.tblStatusActive : styles.tblStatusInactive]}>
                          <Text style={[styles.tblStatusText, instructor.is_active === 1 ? styles.tblStatusTextActive : styles.tblStatusTextInactive]}>
                            {instructor.is_active === 1 ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.tblCell, { flex: 2, flexDirection: 'row', justifyContent: 'center', gap: 8 }]}>
                        <TouchableOpacity
                          style={styles.tblActionBtn}
                          onPress={() => navigation.navigate('CreateInstructorScreen', { instructor })}
                        >
                          <Ionicons name="create-outline" size={15} color={ACCENT_CYAN} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.tblActionBtn}
                          onPress={() => navigation.navigate('InstructorDetail', { instructorId: instructor.instructor_id })}
                        >
                          <Ionicons name="eye-outline" size={15} color="#10B981" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.tblActionBtn}
                          onPress={() => navigation.navigate('AvailabilityManagement', { instructorId: instructor.instructor_id })}
                        >
                          <Ionicons name="calendar-outline" size={15} color="#FF9500" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.tblActionBtn}
                          onPress={() => toggleInstructorStatus(instructor.instructor_id, instructor.is_active === 1)}
                        >
                          <Ionicons name={instructor.is_active === 1 ? 'toggle-sharp' : 'toggle-outline'} size={15} color={instructor.is_active === 1 ? '#10B981' : '#64748b'} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.tblActionBtn}
                          onPress={() => handleDeleteInstructor(instructor.instructor_id, `${instructor.first_name} ${instructor.last_name}`)}
                        >
                          <Ionicons name="trash-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </HoverRow>
                  ))}
                  </View>
                  </ScrollView>
                </View>
              );
            })()}
          </ScrollView>

          {renderFilterModal()}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  gradientBackground: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  
  // Header Styles
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    color: '#64748b',
    fontWeight: '600',
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Welcome Section
  welcomeSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 24,
    paddingTop: 32,
    paddingBottom: 24,
  },
  welcomeGreeting: {
    fontSize: 32,
    color: '#64748b',
    fontWeight: '300',
    letterSpacing: -1,
  },
  welcomeName: {
    fontSize: 32,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -1,
  },
  welcomeSubtitle: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 8,
  },

  // Compact web toolbar (replaces welcome + tabs + add card + search on web)
  webToolbar: {
    paddingHorizontal: 40,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  webToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  webPageTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  webPageCount: {
    fontSize: 13,
    color: '#64748b',
  },
  webAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  webAddButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  webSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  webSearchInputContainer: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  
  // Add Instructor Section
  addInstructorSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 20,
    ...(Platform.OS === 'web' && {
      maxWidth: 400,
    }),
  },
  addInstructorButton: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.4)',
    overflow: 'hidden',
  },
  addButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 16,
  },
  addButtonIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRAND_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  addButtonSubtext: {
    color: '#64748b',
    fontSize: 13,
    marginTop: 2,
  },
  addButtonArrow: {
    marginLeft: 'auto',
  },
  
  // Search Section
  searchSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 16,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    marginLeft: 12,
    fontSize: 15,
    color: '#0f172a',
    fontWeight: '400',
  },
  filterButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  
  // Content
  content: {
    flex: 1,
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
  },
  
  // Loading & Empty States
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 80,
  },
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: {
    color: '#475569',
    fontSize: 15,
    fontWeight: '500',
    marginTop: 16,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 80,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 320,
  },
  emptyText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyActionButton: {
    marginTop: 24,
    borderRadius: 12,
  },
  emptyActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  emptyActionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  
  // Instructor Cards
  instructorsList: {
    paddingBottom: 40,
    ...(Platform.OS === 'web' && {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 16,
      maxWidth: 1400,
      alignSelf: 'center',
      width: '100%',
    }),
  },
  instructorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...(Platform.OS === 'web' && {
      width: 'calc(25% - 12px)',
      marginBottom: 0,
    }),
  },
  instructorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    ...(Platform.OS === 'web' && {
      flexDirection: 'column',
      alignItems: 'center',
    }),
  },
  instructorInfo: {
    flexDirection: 'row',
    flex: 1,
    ...(Platform.OS === 'web' && {
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
    }),
  },
  profileImage: {
    width: 56,
    height: 56,
    borderRadius: 14,
    marginRight: 16,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    ...(Platform.OS === 'web' && {
      width: 48,
      height: 48,
      marginRight: 0,
      marginBottom: 10,
    }),
  },
  profileImagePlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...(Platform.OS === 'web' && {
      width: 48,
      height: 48,
      marginRight: 0,
      marginBottom: 10,
    }),
  },
  instructorDetails: {
    flex: 1,
    justifyContent: 'center',
    ...(Platform.OS === 'web' && {
      alignItems: 'center',
    }),
  },
  instructorName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
    letterSpacing: -0.3,
    ...(Platform.OS === 'web' && {
      fontSize: 14,
      textAlign: 'center',
    }),
  },
  instructorEmail: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 2,
    ...(Platform.OS === 'web' && {
      fontSize: 11,
      textAlign: 'center',
    }),
  },
  instructorPhone: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 4,
    ...(Platform.OS === 'web' && {
      fontSize: 11,
      textAlign: 'center',
    }),
  },
  rateContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  instructorRate: {
    fontSize: 18,
    color: BRAND_GREEN,
    fontWeight: '700',
  },
  rateLabel: {
    fontSize: 12,
    color: 'rgba(122, 193, 67, 0.7)',
    marginLeft: 2,
  },
  instructorActions: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    ...(Platform.OS === 'web' && {
      alignItems: 'center',
      marginTop: 8,
    }),
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statusSwitch: {
    transform: [{ scale: 0.85 }],
  },
  instructorMeta: {
    marginBottom: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  specialtiesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  specialties: {
    fontSize: 13,
    color: '#475569',
    flex: 1,
  },
  bio: {
    fontSize: 13,
    color: '#64748b',
    fontStyle: 'italic',
    lineHeight: 18,
    marginTop: 4,
  },
  instructorFooter: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    ...(Platform.OS === 'web' && {
      flexWrap: 'wrap',
      gap: 6,
    }),
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
    ...(Platform.OS === 'web' && {
      flex: 'none',
      width: 'calc(50% - 3px)',
      paddingVertical: 8,
      paddingHorizontal: 8,
    }),
  },
  editButton: {
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  viewButton: {
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  scheduleButton: {
    borderColor: 'rgba(255, 140, 66, 0.2)',
  },
  deleteButton: {
    flex: 0,
    paddingHorizontal: 12,
    borderColor: 'rgba(239, 68, 68, 0.2)',
    ...(Platform.OS === 'web' && {
      width: 'calc(50% - 3px)',
    }),
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
    ...(Platform.OS === 'web' && {
      fontSize: 11,
    }),
  },

  // Table Styles
  tblContainer: {
    marginBottom: 24,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tblResultCount: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 8,
  },
  tblHeader: {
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
  tblHeaderCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tblHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tblRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tblRowAlt: {
    backgroundColor: '#f8fafc',
  },
  tblRowHover: {
    backgroundColor: '#e0f2fe',
  },
  // Mobile list styles
  mobHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 2,
    borderBottomColor: '#e2e8f0',
    marginBottom: 2,
  },
  mobHeaderText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  mobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  mobRowAlt: {
    backgroundColor: '#f8fafc',
  },
  mobNameCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  mobAvatar: {
    width: 24,
    height: 24,
    borderRadius: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  mobAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  mobName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
  },
  mobActions: {
    width: 120,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  mobActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tblCell: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tblCellText: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '500',
  },
  tblProfileImg: {
    width: 28,
    height: 28,
    borderRadius: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tblProfilePlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tblStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    alignItems: 'center',
  },
  tblStatusActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  tblStatusInactive: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  tblStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tblStatusTextActive: {
    color: '#10B981',
  },
  tblStatusTextInactive: {
    color: '#EF4444',
  },
  tblActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tblSpecialtyWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  tblSpecialtyChip: {
    backgroundColor: 'rgba(0, 212, 255, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.25)',
  },
  tblSpecialtyChipText: {
    fontSize: 10,
    color: ACCENT_CYAN,
    fontWeight: '600',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
  },
  modalBody: {
    padding: 20,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 12,
    marginTop: 16,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  filterOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterOption: {
    backgroundColor: '#f8fafc',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterOptionActive: {
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
    borderColor: ACCENT_CYAN,
  },
  filterOptionText: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: '500',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 12,
  },
  resetButton: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resetButtonText: {
    fontSize: 15,
    color: '#475569',
    fontWeight: '600',
  },
  applyButton: {
    flex: 1,
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: 15,
    color: '#000',
    fontWeight: '700',
  },
  
  // Tab Styles
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    marginHorizontal: Platform.OS === 'web' ? 0 : 20,
    marginBottom: Platform.OS === 'web' ? 0 : 20,
    padding: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...(Platform.OS === 'web' && {
      maxWidth: 260,
    }),
  },
  tab: {
    flex: 1,
    paddingVertical: Platform.OS === 'web' ? 6 : 12,
    paddingHorizontal: Platform.OS === 'web' ? 12 : 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: {
    backgroundColor: ACCENT_CYAN,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  activeTabText: {
    color: '#000',
    fontWeight: '700',
  },
  
  // Alphabet Index Styles
  alphabetContainer: {
    marginHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 16,
  },
  alphabetScrollContent: {
    paddingHorizontal: 4,
  },
  alphabetLetter: {
    backgroundColor: '#ffffff',
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  alphabetLetterSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  alphabetLetterDisabled: {
    backgroundColor: 'transparent',
    borderColor: '#f1f5f9',
  },
  alphabetLetterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  alphabetLetterTextSelected: {
    color: '#000',
    fontWeight: '700',
  },
  alphabetLetterTextDisabled: {
    color: '#cbd5e1',
  },
});

export default InstructorManagement;