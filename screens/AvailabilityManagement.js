import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  RefreshControl,
  FlatList,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { buildApiUrl } from '../config/apiConfig';

const AvailabilityManagement = ({ navigation, route }) => {
  const { instructorId, userId, isPersonalView } = route?.params || {};
 // console.log('🎯 AvailabilityManagement - Route Params:', { instructorId, userId, isPersonalView });
  
  const [availability, setAvailability] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [isPersonalViewMode, setIsPersonalViewMode] = useState(false);
  const [filters, setFilters] = useState({
    instructor_id: null, // Will be set in useEffect if needed
    date_from: new Date().toISOString().split('T')[0],
    date_to: null,
    is_available: null,
  });
  const [collapsedInstructors, setCollapsedInstructors] = useState(new Set());
  
  useEffect(() => {
    const initializeScreen = async () => {
      // Check if this is a personal view for a specific instructor
      const personalViewMode = !!(isPersonalView && instructorId);
      setIsPersonalViewMode(personalViewMode);
     // console.log('🎯 AvailabilityManagement - Personal View Mode:', personalViewMode, 'isPersonalView:', isPersonalView, 'instructorId:', instructorId);
      
      // Load instructors first
      const loadedInstructors = await loadInstructors(personalViewMode, instructorId);
      
      // Then set up filters and selected instructor
      if (route.params?.instructorId) {
        // Set filters first
        const newFilters = { 
          instructor_id: route.params.instructorId,
          date_from: new Date().toISOString().split('T')[0],
          date_to: null,
          is_available: null,
        };
        setFilters(newFilters);
        
        // Find and set the selected instructor
       // console.log('🎯 AvailabilityManagement - Looking for instructor with ID:', route.params.instructorId);
       // console.log('🎯 AvailabilityManagement - Available instructors:', loadedInstructors.map(i => ({ id: i.instructor_id, name: i.name })));
        
        const targetInstructor = loadedInstructors.find(
          instructor => Number(instructor.instructor_id) === Number(route.params.instructorId)
        );
        
       // console.log('🎯 AvailabilityManagement - Target instructor found:', targetInstructor);
        
        if (targetInstructor) {
          setSelectedInstructor(targetInstructor);
        }
        
        // Ensure the selected instructor's section is not collapsed
        setCollapsedInstructors(prev => {
          const newCollapsed = new Set(prev);
          newCollapsed.delete(route.params.instructorId);
          return newCollapsed;
        });
      } else {
        // No instructor selected, load all availability
        loadAvailability();
      }
    };
    
    initializeScreen();
    
    // Bulk action handling removed - now using dedicated screen navigation
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [filters]);

  // Separate useEffect to handle instructor selection after instructors are loaded
  useEffect(() => {
    if (instructors.length > 0 && route.params?.instructorId && !selectedInstructor) {
      const targetInstructor = instructors.find(
        instructor => instructor.instructor_id == route.params.instructorId
      );
      
      if (targetInstructor) {
        setSelectedInstructor(targetInstructor);
      }
    }
  }, [instructors, route.params?.instructorId, selectedInstructor]);

  const loadInstructors = async (personalViewMode = false, targetInstructorId = null) => {
    try {
      const response = await fetch(buildApiUrl('/admin/instructors'));
      if (response.ok) {
        const data = await response.json();
        let activeInstructors = data.instructors.filter(i => i.is_active === 1);
        
        // Filter instructors for personal view - only show the current instructor
        if (personalViewMode && targetInstructorId) {
         // console.log('🎯 AvailabilityManagement - Filtering instructors for personal view. Original count:', activeInstructors.length);
         // console.log('🎯 AvailabilityManagement - instructorId to filter by:', targetInstructorId, '(type:', typeof targetInstructorId, ')');
         // console.log('🎯 AvailabilityManagement - All instructor IDs:', activeInstructors.map(i => ({ id: i.instructor_id, type: typeof i.instructor_id })));
          
          activeInstructors = activeInstructors.filter(
            instructor => Number(instructor.instructor_id) === Number(targetInstructorId)
          );
         // console.log('🎯 AvailabilityManagement - Filtered instructors count:', activeInstructors.length);
         // console.log('🎯 AvailabilityManagement - Filtered instructors:', activeInstructors.map(i => i.name));
        }
        
        setInstructors(activeInstructors);
        
        // Return the loaded instructors so we can use them immediately
        return activeInstructors;
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      return [];
    }
  };

  const loadAvailability = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      
      Object.keys(filters).forEach(key => {
        if (filters[key] !== null && filters[key] !== '') {
          queryParams.append(key, filters[key]);
        }
      });

      const apiUrl = buildApiUrl(`/admin/instructor-availability?${queryParams}`);

      const response = await fetch(apiUrl);
      if (response.ok) {
        const data = await response.json();
        setAvailability(data.availability);
      } else {
        Alert.alert('Error', 'Failed to load availability');
      }
    } catch (error) {
      console.error('Error loading availability:', error);
      Alert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAvailability();
    setRefreshing(false);
  };

  const handleAddAvailability = () => {
    if (selectedInstructor) {
      navigation.navigate('CreateInstructorScreen_Simple', {
        instructor: selectedInstructor,
        mode: 'availability',
        returnTo: 'AvailabilityManagement'
      });
    }
  };

  const openEditModal = (slot) => {
    const instructor = instructors.find(i => i.instructor_id === slot.instructor_id);
    if (instructor) {
      navigation.navigate('CreateInstructorScreen_Simple', {
        instructor: instructor,
        mode: 'edit-availability',
        availabilitySlot: slot,
        returnTo: 'AvailabilityManagement'
      });
    }
  };

  const handleSave = async () => {
    if (!formData.instructor_id) {
      Alert.alert('Error', 'Please select an instructor');
      return;
    }

    try {
      const payload = {
        instructor_id: formData.instructor_id,
        availability_date: formData.availability_date.toISOString().split('T')[0],
        start_time: formData.start_time,
        end_time: formData.end_time,
        duration_minutes: formData.duration_minutes,
        is_available: formData.is_available ? 1 : 0,
        is_recurring: formData.is_recurring ? 1 : 0,
        recurrence_type: formData.recurrence_type,
        recurrence_end_date: formData.recurrence_end_date ? 
          formData.recurrence_end_date.toISOString().split('T')[0] : null,
      };

      const url = editingSlot
        ? buildApiUrl(`/admin/instructor-availability/${editingSlot.availability_id}`)
        : buildApiUrl('/admin/instructor-availability');
      
      const method = editingSlot ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        Alert.alert(
          'Success',
          `Availability ${editingSlot ? 'updated' : 'created'} successfully`
        );
        setModalVisible(false);
        loadAvailability();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.error || 'Failed to save availability');
      }
    } catch (error) {
      console.error('Error saving availability:', error);
      Alert.alert('Error', 'Network error occurred');
    }
  };

  const handleDelete = (slot) => {
    Alert.alert(
      'Confirm Deletion',
      `Delete this availability slot on ${slot.availability_date} from ${slot.start_time} to ${slot.end_time}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteSlot(slot.availability_id),
        },
      ]
    );
  };

  const deleteSlot = async (availabilityId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructor-availability/${availabilityId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        Alert.alert('Success', 'Availability slot deleted successfully');
        loadAvailability();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.error || 'Failed to delete availability slot');
      }
    } catch (error) {
      console.error('Error deleting availability slot:', error);
      Alert.alert('Error', 'Network error occurred');
    }
  };

  const onDateChange = (event, selectedDate) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setFormData({ ...formData, availability_date: selectedDate });
    }
  };

  const onTimeChange = (event, selectedTime) => {
    setShowTimePicker({ show: false, field: null });
    if (selectedTime && showTimePicker.field) {
      const timeString = selectedTime.toTimeString().slice(0, 5);
      setFormData({ ...formData, [showTimePicker.field]: timeString });
    }
  };

  const formatTime = (timeString) => {
    if (!timeString) return '';
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const toggleInstructorCollapse = (instructorId) => {
    const newCollapsed = new Set(collapsedInstructors);
    if (newCollapsed.has(instructorId)) {
      newCollapsed.delete(instructorId);
    } else {
      newCollapsed.add(instructorId);
    }
    setCollapsedInstructors(newCollapsed);
  };

  const groupAvailabilityByInstructor = () => {
    // Get the target instructor ID from route params or filters
    const targetInstructorId = route.params?.instructorId || filters.instructor_id;
    
    const grouped = availability.reduce((acc, slot) => {
      const key = slot.instructor_id;
      if (!acc[key]) {
        acc[key] = {
          instructor: {
            instructor_id: slot.instructor_id,
            first_name: slot.first_name,
            last_name: slot.last_name,
            email: slot.email,
          },
          slots: [],
        };
      }
      acc[key].slots.push(slot);
      return acc;
    }, {});

    let result = Object.values(grouped);

    // CRITICAL: If coming from "Schedule" button (specific instructor), show ONLY that instructor
    if (targetInstructorId) {
      const beforeCount = result.length;
      result = result.filter(group => 
        group.instructor.instructor_id == targetInstructorId
      );
     // console.log(`INSTRUCTOR FILTER: ${beforeCount} instructors → ${result.length} instructors (target: ${targetInstructorId})`);
    }

    return result.sort((a, b) => 
      `${a.instructor.first_name} ${a.instructor.last_name}`.localeCompare(
        `${b.instructor.first_name} ${b.instructor.last_name}`
      )
    );
  };

  const renderAvailabilityGroup = ({ item: group }) => {
    const isCollapsed = collapsedInstructors.has(group.instructor.instructor_id);
    const availableSlots = group.slots.filter(slot => slot.is_available === 1).length;
    const bookedSlots = group.slots.length - availableSlots;

    return (
      <View style={styles.instructorGroup}>
        <TouchableOpacity 
          style={styles.instructorHeader}
          onPress={() => toggleInstructorCollapse(group.instructor.instructor_id)}
          activeOpacity={0.7}
        >
          <View style={styles.instructorInfo}>
            <Text style={styles.instructorName}>
              {group.instructor.first_name} {group.instructor.last_name}
            </Text>
            <Text style={styles.instructorEmail}>{group.instructor.email}</Text>
            <View style={styles.slotsStats}>
              <Text style={styles.availableSlots}>{availableSlots} available</Text>
              <Text style={styles.bookedSlots}>{bookedSlots} booked</Text>
            </View>
          </View>
          <View style={styles.collapseButton}>
            <Ionicons 
              name="chevron-down" 
              size={24} 
              color="#666" 
              style={[
                styles.chevronIcon,
                { transform: [{ rotate: isCollapsed ? '0deg' : '180deg' }] }
              ]}
            />
          </View>
        </TouchableOpacity>
        
        {!isCollapsed && (
          <View style={styles.slotsList}>
            {group.slots.map((slot) => (
          <View key={slot.availability_id} style={styles.slotItem}>
            <View style={styles.slotInfo}>
              <Text style={styles.slotDate}>{slot.availability_date}</Text>
              <Text style={styles.slotTime}>
                {formatTime(slot.start_time)} - {formatTime(slot.end_time)}
              </Text>
              <Text style={styles.slotDuration}>{slot.duration_minutes} minutes</Text>
            </View>
            
            <View style={styles.slotStatus}>
              <View style={[
                styles.statusIndicator,
                { backgroundColor: slot.is_available === 1 ? '#4CAF50' : '#f44336' }
              ]} />
              <Text style={[
                styles.statusText,
                { color: slot.is_available === 1 ? '#4CAF50' : '#f44336' }
              ]}>
                {slot.is_available === 1 ? 'Available' : 'Blocked'}
              </Text>
              {slot.is_recurring === 1 && (
                <Ionicons name="repeat" size={16} color="#FF9800" style={styles.recurringIcon} />
              )}
            </View>
            
            <View style={styles.slotActions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => openEditModal(slot)}
              >
                <Ionicons name="create" size={16} color="#2196F3" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => handleDelete(slot)}
              >
                <Ionicons name="trash" size={16} color="#f44336" />
              </TouchableOpacity>
            </View>
          </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  const renderFormModal = () => (
    <Modal
      visible={modalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingSlot ? 'Edit Availability' : 'Add Availability Slot'}
            </Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {!editingSlot && (
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Instructor</Text>
                <ScrollView style={styles.instructorList} nestedScrollEnabled>
                  {instructors.map((instructor) => (
                    <TouchableOpacity
                      key={instructor.instructor_id}
                      style={[
                        styles.instructorOption,
                        formData.instructor_id === instructor.instructor_id &&
                          styles.instructorOptionActive,
                      ]}
                      onPress={() => setFormData({ ...formData, instructor_id: instructor.instructor_id })}
                    >
                      <Text style={styles.instructorOptionText}>
                        {instructor.first_name} {instructor.last_name}
                      </Text>
                      {formData.instructor_id === instructor.instructor_id && (
                        <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Date</Text>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowDatePicker(true)}
              >
                <Text style={styles.dateText}>
                  {formData.availability_date.toLocaleDateString()}
                </Text>
                <Ionicons name="calendar" size={20} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeInputGroup}>
                <Text style={styles.label}>Start Time</Text>
                <TouchableOpacity
                  style={styles.timeInput}
                  onPress={() => setShowTimePicker({ show: true, field: 'start_time' })}
                >
                  <Text style={styles.timeText}>{formatTime(formData.start_time)}</Text>
                  <Ionicons name="time" size={20} color="#666" />
                </TouchableOpacity>
              </View>

              <View style={styles.timeInputGroup}>
                <Text style={styles.label}>End Time</Text>
                <TouchableOpacity
                  style={styles.timeInput}
                  onPress={() => setShowTimePicker({ show: true, field: 'end_time' })}
                >
                  <Text style={styles.timeText}>{formatTime(formData.end_time)}</Text>
                  <Ionicons name="time" size={20} color="#666" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Duration (minutes)</Text>
              <TextInput
                style={styles.input}
                value={formData.duration_minutes.toString()}
                onChangeText={(text) => setFormData({ ...formData, duration_minutes: parseInt(text) || 60 })}
                keyboardType="numeric"
                placeholder="60"
              />
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.label}>Available for Booking</Text>
              <TouchableOpacity
                style={[styles.switch, formData.is_available && styles.switchActive]}
                onPress={() => setFormData({ ...formData, is_available: !formData.is_available })}
              >
                <View style={[styles.switchThumb, formData.is_available && styles.switchThumbActive]} />
              </TouchableOpacity>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.label}>Recurring</Text>
              <TouchableOpacity
                style={[styles.switch, formData.is_recurring && styles.switchActive]}
                onPress={() => setFormData({ ...formData, is_recurring: !formData.is_recurring })}
              >
                <View style={[styles.switchThumb, formData.is_recurring && styles.switchThumbActive]} />
              </TouchableOpacity>
            </View>

            {formData.is_recurring && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Recurrence Type</Text>
                  <View style={styles.recurrenceOptions}>
                    {['daily', 'weekly', 'monthly'].map((type) => (
                      <TouchableOpacity
                        key={type}
                        style={[
                          styles.recurrenceOption,
                          formData.recurrence_type === type && styles.recurrenceOptionActive,
                        ]}
                        onPress={() => setFormData({ ...formData, recurrence_type: type })}
                      >
                        <Text style={styles.recurrenceOptionText}>
                          {type.charAt(0).toUpperCase() + type.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Recurrence End Date</Text>
                  <TouchableOpacity
                    style={styles.dateInput}
                    onPress={() => {
                      // You would implement a separate date picker for recurrence end date
                      setFormData({ 
                        ...formData, 
                        recurrence_end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) 
                      });
                    }}
                  >
                    <Text style={styles.dateText}>
                      {formData.recurrence_end_date 
                        ? formData.recurrence_end_date.toLocaleDateString()
                        : 'Select end date'
                      }
                    </Text>
                    <Ionicons name="calendar" size={20} color="#666" />
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setModalVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSave}
            >
              <Text style={styles.saveButtonText}>
                {editingSlot ? 'Update' : 'Create'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {showDatePicker && (
        <DateTimePicker
          value={formData.availability_date}
          mode="date"
          display="default"
          onChange={onDateChange}
          minimumDate={new Date()}
        />
      )}

      {showTimePicker.show && (
        <DateTimePicker
          value={new Date(`2000-01-01T${formData[showTimePicker.field]}:00`)}
          mode="time"
          display="default"
          onChange={onTimeChange}
        />
      )}
    </Modal>
  );

  const groupedData = groupAvailabilityByInstructor();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>
            {isPersonalViewMode ? 'My Availability' : 'Availability Management'}
          </Text>
          {selectedInstructor ? (
            <Text style={styles.headerSubtitle}>
              {selectedInstructor.first_name} {selectedInstructor.last_name}
            </Text>
          ) : route.params?.instructorId ? (
            <Text style={styles.headerSubtitle}>
              Loading instructor... (ID: {route.params.instructorId})
            </Text>
          ) : (
            <Text style={styles.headerSubtitle}>
              All Instructors
            </Text>
          )}
        </View>
        <View style={styles.headerRight} />
      </View>

      {/* Add Availability Button */}
      {selectedInstructor && (
        <View style={styles.addAvailabilitySection}>
          <TouchableOpacity
            style={styles.addAvailabilityButton}
            onPress={() => handleAddAvailability()}
          >
            <Ionicons name="calendar-outline" size={20} color="#fff" />
            <Text style={styles.addAvailabilityText}>
              {isPersonalViewMode 
                ? 'Add My Availability' 
                : `Add Availability for ${selectedInstructor.first_name}`
              }
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.filtersContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {!isPersonalViewMode && filters.instructor_id && (
            <TouchableOpacity
              style={styles.clearFilterButton}
              onPress={() => {
                setFilters(prev => ({ 
                  ...prev, 
                  instructor_id: null 
                }));
                setSelectedInstructor(null);
              }}
            >
              <Ionicons name="close-circle" size={16} color="#ff4444" />
              <Text style={styles.clearFilterText}>Show All Instructors</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.collapseAllButton}
            onPress={() => {
              if (collapsedInstructors.size === 0) {
                // Collapse all
                const allInstructorIds = groupedData.map(group => group.instructor.instructor_id);
                setCollapsedInstructors(new Set(allInstructorIds));
              } else {
                // Expand all
                setCollapsedInstructors(new Set());
              }
            }}
          >
            <Ionicons 
              name={collapsedInstructors.size === 0 ? "chevron-up-outline" : "chevron-down-outline"} 
              size={16} 
              color="#666" 
            />
            <Text style={styles.collapseAllText}>
              {collapsedInstructors.size === 0 ? "Collapse All" : "Expand All"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filters.is_available === null && styles.filterChipActive]}
            onPress={() => setFilters({ ...filters, is_available: null })}
          >
            <Text style={styles.filterChipText}>All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filters.is_available === true && styles.filterChipActive]}
            onPress={() => setFilters({ ...filters, is_available: true })}
          >
            <Text style={styles.filterChipText}>Available</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterChip, filters.is_available === false && styles.filterChipActive]}
            onPress={() => setFilters({ ...filters, is_available: false })}
          >
            <Text style={styles.filterChipText}>Blocked</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Summary Stats */}
      {!loading && groupedData.length > 0 && (
        <View style={styles.summaryStats}>
          <Text style={styles.summaryText}>
            {groupedData.length} instructor{groupedData.length !== 1 ? 's' : ''} • {availability.length} total slots
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text>Loading availability...</Text>
        </View>
      ) : groupedData.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={60} color="#ccc" />
          <Text style={styles.emptyText}>
            {isPersonalViewMode ? 'You have no availability slots set' : 'No availability slots found'}
          </Text>
          {selectedInstructor && (
            <TouchableOpacity
              style={styles.addFirstButton}
              onPress={() => handleAddAvailability()}
            >
              <Text style={styles.addFirstButtonText}>
                {isPersonalViewMode 
                  ? 'Add My First Availability Slot'
                  : `Add Availability for ${selectedInstructor.first_name}`
                }
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={groupedData}
          keyExtractor={(item) => item.instructor.instructor_id.toString()}
          renderItem={renderAvailabilityGroup}
          style={styles.availabilityList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 40,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
    fontStyle: 'italic',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  headerRight: {
    width: 24,
  },
  addAvailabilitySection: {
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  addAvailabilityButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 12,
    shadowColor: '#4CAF50',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  addAvailabilityText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  filtersContainer: {
    backgroundColor: '#fff',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  summaryStats: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  summaryText: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
  },
  clearFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffe6e6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#ff4444',
  },
  clearFilterText: {
    fontSize: 12,
    color: '#ff4444',
    marginLeft: 4,
    fontWeight: '600',
  },
  collapseAllButton: {
    backgroundColor: '#e3f2fd',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2196f3',
  },
  collapseAllText: {
    fontSize: 12,
    color: '#2196f3',
    marginLeft: 4,
    fontWeight: '500',
  },
  filterChip: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
  },
  filterChipActive: {
    backgroundColor: '#4CAF50',
  },
  filterChipText: {
    fontSize: 14,
    color: '#333',
  },
  availabilityList: {
    flex: 1,
    padding: 15,
  },
  instructorGroup: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  instructorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  instructorInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  instructorEmail: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  slotsStats: {
    flexDirection: 'row',
    gap: 10,
  },
  availableSlots: {
    fontSize: 12,
    color: '#4CAF50',
    fontWeight: '500',
  },
  bookedSlots: {
    fontSize: 12,
    color: '#ff9800',
    fontWeight: '500',
  },
  collapseButton: {
    padding: 5,
  },
  chevronIcon: {
    transition: 'transform 0.2s ease-in-out',
  },
  slotCount: {
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '500',
  },
  slotsList: {
    padding: 15,
  },
  slotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
  },
  slotInfo: {
    flex: 1,
  },
  slotDate: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 2,
  },
  slotTime: {
    fontSize: 13,
    color: '#666',
    marginBottom: 2,
  },
  slotDuration: {
    fontSize: 12,
    color: '#999',
  },
  slotStatus: {
    alignItems: 'center',
    marginRight: 15,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  recurringIcon: {
    marginTop: 2,
  },
  slotActions: {
    flexDirection: 'row',
  },
  actionButton: {
    padding: 8,
    marginLeft: 5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    marginTop: 15,
    marginBottom: 20,
  },
  addFirstButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 5,
  },
  addFirstButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 10,
    width: '90%',
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  modalBody: {
    padding: 20,
    maxHeight: 400,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  instructorList: {
    maxHeight: 120,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  instructorOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  instructorOptionActive: {
    backgroundColor: '#e8f5e8',
  },
  instructorOptionText: {
    fontSize: 15,
    color: '#333',
  },
  dateInput: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  dateText: {
    fontSize: 16,
    color: '#333',
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  timeInputGroup: {
    width: '48%',
  },
  timeInput: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  timeText: {
    fontSize: 16,
    color: '#333',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  switch: {
    width: 50,
    height: 25,
    borderRadius: 12.5,
    backgroundColor: '#ddd',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  switchActive: {
    backgroundColor: '#4CAF50',
  },
  switchThumb: {
    width: 21,
    height: 21,
    borderRadius: 10.5,
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
  },
  switchThumbActive: {
    alignSelf: 'flex-end',
  },
  recurrenceOptions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  recurrenceOption: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 5,
    width: '30%',
    alignItems: 'center',
  },
  recurrenceOptionActive: {
    backgroundColor: '#4CAF50',
  },
  recurrenceOptionText: {
    fontSize: 14,
    color: '#333',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 5,
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 5,
  },
  saveButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '500',
  },
});

export default AvailabilityManagement;