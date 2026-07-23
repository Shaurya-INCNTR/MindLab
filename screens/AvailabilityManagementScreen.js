import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  FlatList,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { buildApiUrl } from '../config/apiConfig';
import AllBookingsCard from '../components/AllBookingsCard';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const { width } = Dimensions.get('window');

const AvailabilityManagementScreen = ({ navigation, route }) => {
 // console.log('🎯 AvailabilityManagementScreen - ENTIRE route object:', route);
  const { instructorId, userId, isPersonalView } = route?.params || {};
 // console.log('🎯 AvailabilityManagementScreen - Route Params:', { instructorId, userId, isPersonalView });
 // console.log('🎯 AvailabilityManagementScreen - Route params exist?', !!route?.params);
 // console.log('🎯 AvailabilityManagementScreen - instructorId type:', typeof instructorId, 'value:', instructorId);
 // console.log('🎯 AvailabilityManagementScreen - isPersonalView type:', typeof isPersonalView, 'value:', isPersonalView);
  const [instructors, setInstructors] = useState([]);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isPersonalViewMode, setIsPersonalViewMode] = useState(false);
  
  // Form state for adding availability
  const [newAvailability, setNewAvailability] = useState({
    availability_date: '',
    start_time: '',
    end_time: '',
    duration_minutes: '60',
    is_recurring: false,
    recurrence_type: 'weekly',
    recurrence_end_date: '',
  });

  useEffect(() => {
    const initializeScreen = async () => {
      // Check if this is a personal view for a specific instructor
     // console.log('🎯 AvailabilityManagementScreen - Before personal view calculation:');
     // console.log('🎯 AvailabilityManagementScreen - isPersonalView:', isPersonalView, 'truthy?', !!isPersonalView);
     // console.log('🎯 AvailabilityManagementScreen - instructorId:', instructorId, 'truthy?', !!instructorId);
      
      const personalViewMode = !!(isPersonalView && instructorId);
      setIsPersonalViewMode(personalViewMode);
     // console.log('🎯 AvailabilityManagementScreen - Personal View Mode FINAL:', personalViewMode);
      
      await loadInstructors(personalViewMode, instructorId);
    };
    
    initializeScreen();
  }, []);

  useEffect(() => {
    if (selectedInstructor) {
      loadInstructorAvailability(selectedInstructor.instructor_id);
    }
  }, [selectedInstructor]);

  // Refresh data when screen comes back into focus (e.g., after adding availability)
  useFocusEffect(
    React.useCallback(() => {
      if (selectedInstructor) {
        loadInstructorAvailability(selectedInstructor.instructor_id);
      }
    }, [selectedInstructor])
  );

  const loadInstructors = async (personalViewMode = false, targetInstructorId = null) => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('/instructors'));
      const data = await response.json();
      
      if (response.ok) {
        let instructorsList = data.instructors || [];
        
        // Filter instructors for personal view - only show the current instructor
        if (personalViewMode && targetInstructorId) {
         // console.log('🎯 AvailabilityManagementScreen - Filtering instructors for personal view. Original count:', instructorsList.length);
         // console.log('🎯 AvailabilityManagementScreen - instructorId to filter by:', targetInstructorId, '(type:', typeof targetInstructorId, ')');
         // console.log('🎯 AvailabilityManagementScreen - All instructor IDs:', instructorsList.map(i => ({ id: i.instructor_id, type: typeof i.instructor_id, name: i.name })));
          
          instructorsList = instructorsList.filter(
            instructor => Number(instructor.instructor_id) === Number(targetInstructorId)
          );
         // console.log('🎯 AvailabilityManagementScreen - Filtered instructors count:', instructorsList.length);
         // console.log('🎯 AvailabilityManagementScreen - Filtered instructors:', instructorsList.map(i => i.name));
        }
        
        setInstructors(instructorsList);
        if (instructorsList && instructorsList.length > 0) {
          setSelectedInstructor(instructorsList[0]);
        }
      } else {
        Alert.alert('Error', 'Failed to load instructors');
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      Alert.alert('Error', 'Network error loading instructors');
    } finally {
      setLoading(false);
    }
  };

  const loadInstructorAvailability = async (instructorId) => {
    try {
      setLoading(true);
      const today = new Date();
      const endDate = new Date(today);
      endDate.setDate(today.getDate() + 120); // Next 120 days (about 4 months)
      
      const params = new URLSearchParams({
        instructor_id: instructorId,
        date_from: today.toISOString().split('T')[0],
        date_to: endDate.toISOString().split('T')[0]
      });
      
      const url = buildApiUrl(`/admin/instructor-availability?${params}`);
     // console.log('🔍 Loading availability with URL:', url);
     // console.log('📅 Date range:', today.toISOString().split('T')[0], 'to', endDate.toISOString().split('T')[0]);
     // console.log('👨‍🏫 Instructor ID:', instructorId);
      
      const response = await fetch(url);
      const data = await response.json();
      
     // console.log('📡 API Response status:', response.status);
     // console.log('📊 Full response data:', JSON.stringify(data, null, 2));
     // console.log('🎯 Availability array length:', data.availability?.length || 0);
      
      if (response.ok) {
        const availabilityData = data.availability || [];
       // console.log('Raw availability data:', availabilityData);
        
        // Sanitize data to prevent rendering errors
        const sanitizedData = availabilityData.map(item => ({
          ...item,
          availability_id: item.availability_id || 0,
          availability_date: item.availability_date || '',
          start_time: item.start_time || '00:00',
          end_time: item.end_time || '00:00',
          duration_minutes: item.duration_minutes || 60,
          is_available: item.is_available !== undefined ? item.is_available : true,
          is_recurring: !!item.is_recurring,
          recurrence_type: item.recurrence_type || null
        }));
        
       // console.log('Sanitized availability data:', sanitizedData);
        setAvailability(sanitizedData);
      } else {
        console.warn('Failed to load availability:', data);
        setAvailability([]);
      }
    } catch (error) {
      console.error('Error loading availability:', error);
      setAvailability([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInstructors(isPersonalViewMode, instructorId);
    if (selectedInstructor) {
      await loadInstructorAvailability(selectedInstructor.instructor_id);
    }
    setRefreshing(false);
  };

  const handleAddAvailabilityNavigation = () => {
    if (selectedInstructor) {
      navigation.navigate('CreateInstructorScreen', {
        instructor: selectedInstructor,
        mode: 'availability',
        returnTo: 'AvailabilityManagement'
      });
    }
  };

  const handleDeleteAvailability = (availabilityId) => {
    Alert.alert(
      'Delete Availability',
      'Are you sure you want to delete this availability slot?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteAvailability(availabilityId),
        },
      ]
    );
  };

  const deleteAvailability = async (availabilityId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructor-availability/${availabilityId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        Alert.alert('Success', 'Availability deleted successfully');
        // Reload availability
        loadInstructorAvailability(selectedInstructor.instructor_id);
      } else {
        const data = await response.json();
        Alert.alert('Error', data.error || 'Failed to delete availability');
      }
    } catch (error) {
      console.error('Error deleting availability:', error);
      Alert.alert('Error', 'Network error deleting availability');
    }
  };

  const formatDate = (dateString) => {
    try {
      if (!dateString) return 'Invalid Date';
      const date = new Date(dateString + 'T00:00:00');
      return date.toLocaleDateString('en-US', { 
        weekday: 'short', 
        month: 'short', 
        day: 'numeric',
        year: 'numeric'
      });
    } catch (error) {
      console.error('Error formatting date:', dateString, error);
      return 'Invalid Date';
    }
  };

  const formatTime = (timeString) => {
    try {
      if (!timeString) return '00:00';
      const timeStr = String(timeString);
      const [hours, minutes] = timeStr.split(':');
      const hour = parseInt(hours) || 0;
      const period = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      return `${displayHour}:${minutes || '00'} ${period}`;
    } catch (error) {
      console.error('Error formatting time:', timeString, error);
      return '00:00';
    }
  };

  const renderInstructorCard = ({ item }) => (
    <TouchableOpacity
      style={[
        styles.instructorCard,
        selectedInstructor?.instructor_id === item.instructor_id && styles.selectedInstructorCard
      ]}
      onPress={() => setSelectedInstructor(item)}
    >
      <View style={styles.instructorInfo}>
        <Text style={styles.instructorName}>{item.full_name}</Text>
        <Text style={styles.instructorSpecialties}>
          {item.specialties?.join(', ') || 'No specialties'}
        </Text>
      </View>
      {selectedInstructor?.instructor_id === item.instructor_id && (
        <Ionicons name="checkmark-circle" size={24} color={BRAND_GREEN} />
      )}
    </TouchableOpacity>
  );

  const renderAvailabilityCard = ({ item }) => {
    try {
      if (!item) {
        console.warn('Availability item is null/undefined');
        return null;
      }

      const isAvailable = (item.is_available === 1 || item.is_available === true);
      
      return (
        <View style={styles.availabilityCard}>
          <View style={styles.availabilityHeader}>
            <View style={styles.dateTimeInfo}>
              <Text style={styles.availabilityDate}>{formatDate(item.availability_date)}</Text>
              <Text style={styles.availabilityTime}>
                {formatTime(item.start_time)} - {formatTime(item.end_time)}
              </Text>
            </View>
            <View style={styles.availabilityActions}>
              <View style={[styles.statusBadge, isAvailable ? styles.availableBadge : styles.unavailableBadge]}>
                <Text style={styles.statusText}>
                  {isAvailable ? 'Available' : 'Booked'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDeleteAvailability(item.availability_id)}
              >
                <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
              </TouchableOpacity>
            </View>
          </View>
          
          <View style={styles.availabilityDetails}>
            <Text style={styles.availabilityDuration}>{item.duration_minutes || 0} minutes</Text>
            {item.is_recurring && (
              <View style={styles.recurringBadge}>
                <Ionicons name="repeat" size={14} color={ACCENT_CYAN} />
                <Text style={styles.recurringText}>{item.recurrence_type || 'recurring'}</Text>
              </View>
            )}
          </View>
        </View>
      );
    } catch (error) {
      console.error('Error rendering availability card:', error, item);
      return (
        <View style={styles.availabilityCard}>
          <Text style={styles.availabilityDate}>Error rendering availability slot</Text>
        </View>
      );
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="calendar" size={20} color="#1e293b" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>
                {isPersonalViewMode ? 'My Availability' : 'Availability Management'}
              </Text>
            </View>
            <AllBookingsCard navigation={navigation} />
          </View>

          {/* Add Availability Button */}
          {selectedInstructor && (
            <View style={styles.addAvailabilitySection}>
              <TouchableOpacity
                style={styles.addAvailabilityButton}
                onPress={() => handleAddAvailabilityNavigation()}
              >
                <Ionicons name="calendar-outline" size={20} color="#1e293b" />
                <Text style={styles.addAvailabilityText}>
                  {isPersonalViewMode 
                    ? 'Add My Availability' 
                    : `Add Availability for ${selectedInstructor.first_name}`}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <ScrollView
            style={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            showsVerticalScrollIndicator={false}
          >
            {/* Instructor Selection */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Select Instructor</Text>
              <FlatList
                horizontal
                data={instructors}
                renderItem={renderInstructorCard}
                keyExtractor={(item) => item.instructor_id.toString()}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.instructorsList}
              />
            </View>

            {/* Availability List */}
            {selectedInstructor && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleContainer}>
                    <Text style={styles.sectionTitle}>
                      Availability for {selectedInstructor.full_name}
                    </Text>
                    <Text style={styles.sectionSubtitle}>
                      {availability.length} available time slots
                    </Text>
                  </View>
                  
                  {/* Add Availability Button */}
                  <TouchableOpacity 
                    style={styles.addAvailabilityButtonTop}
                    onPress={() => handleAddAvailabilityNavigation()}
                  >
                    <Ionicons name="add-circle" size={20} color="#1e293b" />
                    <Text style={styles.addAvailabilityButtonTextTop}>Add</Text>
                  </TouchableOpacity>
                </View>
                
                {availability.length > 0 ? (
                  <FlatList
                    data={availability}
                    renderItem={renderAvailabilityCard}
                    keyExtractor={(item, index) => item?.availability_id?.toString() || `availability-${index}`}
                    scrollEnabled={false}
                    contentContainerStyle={styles.availabilityList}
                  />
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="calendar-outline" size={48} color="#64748b" />
                    <Text style={styles.emptyStateText}>No availability slots found</Text>
                    <Text style={styles.emptyStateSubtext}>
                      {isPersonalViewMode 
                        ? 'You have no availability slots set' 
                        : 'Add availability slots for this instructor'}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    paddingTop: 45,
    marginBottom: 12,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    color: '#1e293b',
    fontWeight: '700',
    fontSize: 19,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  addButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 20,
  },
  instructorsList: {
    paddingRight: 20,
  },
  instructorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 160,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectedInstructorCard: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
  },
  instructorInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  instructorSpecialties: {
    fontSize: 12,
    color: '#475569',
  },
  availabilityList: {
    gap: 12,
  },
  availabilityCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  availabilityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dateTimeInfo: {
    flex: 1,
  },
  availabilityDate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  availabilityTime: {
    fontSize: 14,
    color: '#475569',
  },
  availabilityActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  availableBadge: {
    backgroundColor: BRAND_GREEN,
  },
  unavailableBadge: {
    backgroundColor: '#FF6B6B',
  },
  statusText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
  deleteButton: {
    padding: 4,
  },
  availabilityDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  availabilityDuration: {
    fontSize: 12,
    color: '#475569',
  },
  recurringBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  recurringText: {
    fontSize: 12,
    color: ACCENT_CYAN,
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    fontSize: 18,
    color: '#1e293b',
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: width - 40,
    maxHeight: '80%',
    overflow: 'hidden',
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
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalForm: {
    flex: 1,
    padding: 20,
  },
  selectedInstructorInfo: {
    marginBottom: 20,
    padding: 16,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
  },
  selectedInstructorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginTop: 4,
  },
  formGroup: {
    marginBottom: 20,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  formGroupHalf: {
    flex: 1,
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 8,
  },
  formInput: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  checkboxLabel: {
    fontSize: 16,
    color: '#0f172a',
    marginLeft: 12,
  },
  recurrenceOptions: {
    flexDirection: 'row',
    gap: 8,
  },
  recurrenceOption: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  selectedRecurrenceOption: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  recurrenceOptionText: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '500',
  },
  selectedRecurrenceOptionText: {
    color: '#fff',
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#475569',
    fontWeight: '600',
  },
  addAvailabilityButton: {
    flex: 2,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 0,
    backgroundColor: ACCENT_CYAN,
  },
  addAvailabilityButtonText: {
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  sectionTitleContainer: {
    flex: 1,
  },
  addAvailabilityButtonTop: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 0,
    marginLeft: 12,
  },
  addAvailabilityButtonTextTop: {
    fontSize: 12,
    color: '#1e293b',
    fontWeight: '600',
    marginLeft: 6,
  },
  addAvailabilityButtonSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 0,
    marginTop: 16,
    marginHorizontal: 20,
  },
  addAvailabilityButtonTextSmall: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default AvailabilityManagementScreen;
