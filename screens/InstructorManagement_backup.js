import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';

const { width, height } = Dimensions.get('window');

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
      const response = await fetch(buildApiUrl(`/admin/instructors/${instructorId}`), {
        method: 'DELETE',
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
      const response = await fetch(buildApiUrl(`/admin/instructors/${instructorId}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          is_active: currentStatus ? 0 : 1,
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
              <Ionicons name="person" size={30} color="#666" />
            </View>
          )}
          <View style={styles.instructorDetails}>
            <Text style={styles.instructorName}>
              {instructor.first_name} {instructor.last_name}
            </Text>
            <Text style={styles.instructorEmail}>{instructor.email}</Text>
            <Text style={styles.instructorPhone}>{instructor.phone || 'No phone'}</Text>
            <Text style={styles.instructorRate}>
              ${instructor.hourly_rate}/hour
            </Text>
          </View>
        </View>
        
        <View style={styles.instructorActions}>
          <Switch
            value={instructor.is_active === 1}
            onValueChange={() => toggleInstructorStatus(instructor.instructor_id, instructor.is_active === 1)}
            trackColor={{ false: '#767577', true: '#4CAF50' }}
            thumbColor={instructor.is_active === 1 ? '#fff' : '#f4f3f4'}
          />
        </View>
      </View>

      <View style={styles.instructorMeta}>
        <Text style={styles.specialties}>
          Specialties: {instructor.specialty_names || 'None assigned'}
        </Text>
        {instructor.bio && (
          <Text style={styles.bio} numberOfLines={2}>
            {instructor.bio}
          </Text>
        )}
      </View>

      <View style={styles.instructorFooter}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => navigation.navigate('CreateInstructorScreen', { instructor })}
        >
          <Ionicons name="create" size={16} color="#2196F3" />
          <Text style={[styles.actionButtonText, { color: '#2196F3' }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => navigation.navigate('InstructorDetail', { instructorId: instructor.instructor_id })}
        >
          <Ionicons name="eye" size={16} color="#4CAF50" />
          <Text style={[styles.actionButtonText, { color: '#4CAF50' }]}>View</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => navigation.navigate('AvailabilityManagement', { instructorId: instructor.instructor_id })}
        >
          <Ionicons name="calendar" size={16} color="#E65100" />
          <Text style={[styles.actionButtonText, { color: '#E65100', fontWeight: '700' }]}>Schedule</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleDeleteInstructor(instructor.instructor_id, `${instructor.first_name} ${instructor.last_name}`)}
        >
          <Ionicons name="trash" size={16} color="#f44336" />
          <Text style={[styles.actionButtonText, { color: '#f44336' }]}>Delete</Text>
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
        colors={['#0f172a', '#1e293b', '#334155', '#475569']}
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
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="people" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Instructor Management</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title Section */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Manage Instructors</Text>
            <Text style={styles.subtitle}>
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
              <LinearGradient
                colors={['#7AC143', '#5A9533']}
                style={styles.addButtonGradient}
              >
                <Ionicons name="person-add" size={24} color="#fff" />
                <Text style={styles.addButtonText}>Add New Instructor</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>

          {/* Search and Filter Section */}
          <View style={styles.searchSection}>
            <View style={styles.searchContainer}>
              <View style={styles.searchInputContainer}>
                <Ionicons name="search" size={20} color="rgba(255, 255, 255, 0.7)" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search instructors..."
                  placeholderTextColor="rgba(255, 255, 255, 0.6)"
                  value={searchText}
                  onChangeText={setSearchText}
                />
                {searchText.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchText('')}>
                    <Ionicons name="close-circle" size={20} color="rgba(255, 255, 255, 0.7)" />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                style={styles.filterButton}
                onPress={() => setFilterModal(true)}
              >
                <Ionicons name="filter" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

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
                  <Ionicons name="hourglass-outline" size={48} color="rgba(255, 255, 255, 0.8)" />
                  <Text style={styles.loadingText}>Loading instructors...</Text>
                </View>
              </View>
            ) : filteredInstructors.length === 0 ? (
              <View style={styles.emptyContainer}>
                <View style={styles.emptyCard}>
                  <Ionicons name="people-outline" size={64} color="rgba(255, 255, 255, 0.6)" />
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
            ) : (
              <View style={styles.instructorsList}>
                {filteredInstructors.map((instructor, index) => renderInstructorCard(instructor, index))}
              </View>
            )}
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
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    paddingTop: 45,
    marginBottom: 12,
    zIndex: 1,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 19,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerRight: {
    width: 32,
  },
  titleContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
    zIndex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.9)',
    lineHeight: 20,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginTop: 4,
  },
  addInstructorSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
    zIndex: 1,
  },
  addInstructorButton: {
    borderRadius: 16,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  addButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
    letterSpacing: 0.5,
  },
  searchSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
    zIndex: 1,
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
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: '#fff',
    fontWeight: '500',
  },
  filterButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 100,
  },
  loadingCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 100,
  },
  emptyCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    maxWidth: 300,
  },
  emptyText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyActionButton: {
    marginTop: 20,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  emptyActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  emptyActionText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  instructorsList: {
    paddingBottom: 20,
  },
  instructorCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  instructorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  instructorInfo: {
    flexDirection: 'row',
    flex: 1,
  },
  profileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  profileImagePlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  instructorDetails: {
    flex: 1,
  },
  instructorName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  instructorEmail: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 2,
  },
  instructorPhone: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 2,
  },
  instructorRate: {
    fontSize: 16,
    color: '#7AC143',
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  instructorActions: {
    justifyContent: 'center',
  },
  instructorMeta: {
    marginBottom: 12,
  },
  specialties: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 6,
    fontWeight: '500',
  },
  bio: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  instructorFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
    paddingTop: 12,
    marginTop: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  actionButtonText: {
    fontSize: 12,
    color: '#fff',
    marginLeft: 6,
    fontWeight: '600',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 140, 66, 0.3)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#E55100',
  },
  closeButton: {
    fontSize: 24,
    color: '#E55100',
    fontWeight: 'bold',
  },
  modalBody: {
    padding: 20,
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#E55100',
    marginBottom: 10,
    marginTop: 15,
  },
  filterOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  filterOption: {
    backgroundColor: 'rgba(255, 140, 66, 0.15)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 140, 66, 0.3)',
  },
  filterOptionActive: {
    backgroundColor: 'rgba(255, 140, 66, 0.35)',
    borderColor: '#FF8C42',
    borderWidth: 2,
  },
  filterOptionText: {
    fontSize: 14,
    color: '#2E2E2E',
    fontWeight: '600',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 140, 66, 0.3)',
  },
  resetButton: {
    backgroundColor: 'rgba(128, 128, 128, 0.2)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(128, 128, 128, 0.3)',
  },
  resetButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  applyButton: {
    backgroundColor: 'rgba(255, 140, 66, 0.8)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FF8C42',
  },
  applyButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '700',
  },
  // Tab styles
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 25,
    marginHorizontal: 20,
    marginBottom: 15,
    padding: 4,
    backdropFilter: 'blur(10px)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTab: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.8)',
  },
  activeTabText: {
    color: '#E55100',
    fontWeight: '700',
  },
  // Alphabet Index styles
  alphabetContainer: {
    marginHorizontal: 20,
    marginBottom: 15,
  },
  alphabetScrollContent: {
    paddingHorizontal: 5,
  },
  alphabetLetter: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    width: 35,
    height: 35,
    borderRadius: 17.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  alphabetLetterSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderColor: '#E55100',
    borderWidth: 2,
    transform: [{ scale: 1.1 }],
    shadowColor: '#E55100',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  alphabetLetterDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  alphabetLetterText: {
    fontSize: 14,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.8)',
  },
  alphabetLetterTextSelected: {
    color: '#E55100',
    fontSize: 16,
  },
  alphabetLetterTextDisabled: {
    color: 'rgba(255, 255, 255, 0.3)',
    fontWeight: '500',
  },
});

export default InstructorManagement;