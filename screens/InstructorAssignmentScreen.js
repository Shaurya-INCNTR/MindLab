import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  FlatList, 
  ActivityIndicator,
  RefreshControl,
  Platform,
  Modal,
  TextInput
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

/**
 * InstructorAssignmentScreen
 * 
 * Admin screen to:
 * 1. View all lessons pending instructor assignment
 * 2. See available instructors for each lesson type
 * 3. Assign instructors to lessons
 */
const InstructorAssignmentScreen = ({ navigation, route }) => {
  const { adminId } = route.params || {};
  
  const [pendingAssignments, setPendingAssignments] = useState([]);
  const [lessonTypes, setLessonTypes] = useState([]);
  const [selectedLessonType, setSelectedLessonType] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Assignment modal
  const [assignmentModalVisible, setAssignmentModalVisible] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [availableInstructors, setAvailableInstructors] = useState([]);
  const [loadingInstructors, setLoadingInstructors] = useState(false);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [assigning, setAssigning] = useState(false);
  
  // Date/Time selection for assignment
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [assignAll, setAssignAll] = useState(false);
  const [siblingLessons, setSiblingLessons] = useState([]);
  
  // Day-of-week selection for weekly bookings
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(null);
  const [instructorsByDay, setInstructorsByDay] = useState([]);
  const [loadingDayInstructors, setLoadingDayInstructors] = useState(false);
  const [relatedBookings, setRelatedBookings] = useState([]);  // All related weekly bookings
  const [targetDates, setTargetDates] = useState([]);  // Calculated target dates for new day of week
  const [allowPartialAssignment, setAllowPartialAssignment] = useState(false);  // When user confirms partial availability
  
  const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  // Helper function to format date nicely (e.g., "Wed, Feb 12, 2026")
  const formatDateNice = (dateStr) => {
    if (!dateStr) return 'TBD';
    try {
      // Handle ISO format with T
      const cleanDate = dateStr.split('T')[0];
      const date = new Date(cleanDate + 'T12:00:00'); // Add noon to avoid timezone issues
      return date.toLocaleDateString('en-US', { 
        weekday: 'short', 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
    } catch (e) {
      return dateStr;
    }
  };

  // Helper function to format time nicely (e.g., "9:00 AM")
  const formatTimeNice = (timeStr) => {
    if (!timeStr) return 'TBD';
    try {
      // Handle HH:MM:SS or HH:MM format
      const parts = timeStr.split(':');
      let hours = parseInt(parts[0], 10);
      const minutes = parts[1] || '00';
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${hours}:${minutes} ${ampm}`;
    } catch (e) {
      return timeStr;
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedLessonType) {
      loadPendingAssignments(selectedLessonType.type_id);
    } else {
      loadPendingAssignments();
    }
  }, [selectedLessonType]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load lesson types
      const typesResponse = await fetch(buildApiUrl('/lesson-types'));
      if (typesResponse.ok) {
        const data = await typesResponse.json();
        setLessonTypes(data.lesson_types || []);
      }
      
      // Load all pending assignments
      await loadPendingAssignments();
    } catch (error) {
      console.error('Error loading data:', error);
      WebCompatibleAlert.alert('Error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const loadPendingAssignments = async (lessonTypeId = null) => {
    try {
      let url = buildApiUrl('/pending-instructor-assignments');
      if (lessonTypeId) {
        url += `?lesson_type_id=${lessonTypeId}`;
      }
      
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setPendingAssignments(data.pending_assignments || []);
      }
    } catch (error) {
      console.error('Error loading pending assignments:', error);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPendingAssignments(selectedLessonType?.type_id);
    setRefreshing(false);
  }, [selectedLessonType]);

  const openAssignmentModal = async (lesson) => {
    setSelectedLesson(lesson);
    setSelectedInstructor(null);
    setAssignAll(false);
    setSelectedDayOfWeek(null);
    setInstructorsByDay([]);
    setTargetDates([]);
    setAllowPartialAssignment(false);
    
    // Find sibling lessons (same purchase, pending assignment)
    const siblings = pendingAssignments.filter(
      a => a.purchase_id === lesson.purchase_id && a.scheduled_id !== lesson.scheduled_id
    );
    setSiblingLessons(siblings);
    
    // For weekly bookings, find all related bookings (same student, same type, no instructor)
    if (lesson.source_type === 'weekly_booking') {
      const relatedWeeklyBookings = pendingAssignments.filter(
        a => a.source_type === 'weekly_booking' &&
             a.student_name === lesson.student_name &&
             a.lesson_type_id === lesson.lesson_type_id
      );
      setRelatedBookings(relatedWeeklyBookings);
      //console.log(`Found ${relatedWeeklyBookings.length} related weekly bookings`);
    } else {
      setRelatedBookings([]);
    }
    
    setAssignmentModalVisible(true);
    
   // console.log('Opening assignment for lesson:', lesson);
   // console.log('lesson_type_id:', lesson.lesson_type_id);
    
    // Calculate next date for preferred day of week
    const getNextDayOfWeek = (dayName) => {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const targetDay = days.indexOf(dayName);
      if (targetDay === -1) return null;
      
      const today = new Date();
      const currentDay = today.getDay();
      let daysUntil = targetDay - currentDay;
      if (daysUntil <= 0) daysUntil += 7; // Next week if today or past
      
      const nextDate = new Date(today);
      nextDate.setDate(today.getDate() + daysUntil);
      return nextDate.toISOString().split('T')[0];
    };
    
    // Set default date/time from lesson preferences
    // Format date to YYYY-MM-DD (strip time portion if present)
    const formatDate = (dateStr) => {
      if (!dateStr) return '';
      // Handle ISO format (2026-02-14T00:00:00)
      if (dateStr.includes('T')) {
        return dateStr.split('T')[0];
      }
      return dateStr;
    };
    
    // Format time to HH:MM (strip seconds if present)
    const formatTime = (timeStr) => {
      if (!timeStr) return '';
      // Handle HH:MM:SS format
      const parts = timeStr.split(':');
      if (parts.length >= 2) {
        return `${parts[0]}:${parts[1]}`;
      }
      return timeStr;
    };
    
    if (lesson.preferred_date) {
      setSelectedDate(formatDate(lesson.preferred_date));
    } else if (lesson.preferred_day_of_week) {
      const nextDate = getNextDayOfWeek(lesson.preferred_day_of_week);
      setSelectedDate(nextDate || '');
    } else {
      setSelectedDate('');
    }
    setSelectedTime(formatTime(lesson.preferred_time) || '');
    
    // Load available instructors for this lesson type and preferred date/time
    setLoadingInstructors(true);
    try {
      let url = buildApiUrl(`/available-instructors-for-assignment?lesson_type_id=${lesson.lesson_type_id}`);
      if (lesson.preferred_date) {
        url += `&date=${lesson.preferred_date}`;
      }
      if (lesson.preferred_time) {
        url += `&time=${lesson.preferred_time}`;
      }
      url += `&duration_minutes=${lesson.duration_minutes || 60}`;
      
      //console.log('Fetching instructors from:', url);
      
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        //console.log('Available instructors:', data.instructors);
        // Filter out "Any Instructor" placeholder - we only want real instructors for assignment
        const realInstructors = (data.instructors || []).filter(
          inst => !(inst.first_name === 'Any' && inst.last_name === 'Instructor')
        );
        setAvailableInstructors(realInstructors);
      } else {
        console.error('Failed to fetch instructors:', response.status);
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
    } finally {
      setLoadingInstructors(false);
    }
  };

  // Load instructors available on a specific day of week (for weekly bookings)
  const loadInstructorsByDayOfWeek = async (dayName, lessonTypeId) => {
    setLoadingDayInstructors(true);
    setInstructorsByDay([]);
    setSelectedInstructor(null);
    setSelectedTime('');
    
    // Calculate target dates based on related bookings' original dates and the new day of week
    const dayMapping = {
      'Monday': 0, 'Tuesday': 1, 'Wednesday': 2, 'Thursday': 3,
      'Friday': 4, 'Saturday': 5, 'Sunday': 6
    };
    const targetDay = dayMapping[dayName];
    
    // Calculate new dates for each related booking
    const calculatedTargetDates = relatedBookings.map(booking => {
      const originalDateStr = booking.preferred_date?.split('T')[0] || booking.lesson_date?.split('T')[0];
      if (!originalDateStr) return null;
      
      const originalDate = new Date(originalDateStr + 'T12:00:00');
      const currentDayOfWeek = originalDate.getDay(); // 0=Sunday, 1=Monday, etc.
      
      // Get start of week (Monday)
      const adjustedDay = currentDayOfWeek === 0 ? 6 : currentDayOfWeek - 1; // Convert to Mon=0
      const weekStart = new Date(originalDate);
      weekStart.setDate(originalDate.getDate() - adjustedDay);
      
      // Calculate new date in same week (Mon=0, so Saturday=5)
      const newDate = new Date(weekStart);
      newDate.setDate(weekStart.getDate() + targetDay);
      
      return newDate.toISOString().split('T')[0];
    }).filter(d => d !== null);
    
    setTargetDates(calculatedTargetDates);
    //console.log(`Calculated target dates for ${dayName}:`, calculatedTargetDates);
    
    try {
      // Build URL with target dates
      let url = buildApiUrl(`/available-instructors-by-day?lesson_type_id=${lessonTypeId}&day_of_week=${dayName}`);
      if (calculatedTargetDates.length > 0) {
        url += `&target_dates=${calculatedTargetDates.join(',')}`;
      }
      
      const response = await fetch(url);
      
      if (response.ok) {
        const data = await response.json();
        // Filter out the "Any Instructor" placeholder - we're assigning real instructors here
        const realInstructors = (data.instructors || []).filter(
          inst => !(inst.first_name === 'Any' && inst.last_name === 'Instructor')
        );
        setInstructorsByDay(realInstructors);
      } else {
        console.error('Failed to fetch instructors by day:', response.status);
        setInstructorsByDay([]);
      }
    } catch (error) {
      console.error('Error loading instructors by day:', error);
      setInstructorsByDay([]);
    } finally {
      setLoadingDayInstructors(false);
    }
  };

  const handleAssignInstructor = async () => {
    if (!selectedLesson || !selectedInstructor) {
      WebCompatibleAlert.alert('Error', 'Please select an instructor');
      return;
    }
    
    const isWeeklyBooking = selectedLesson.source_type === 'weekly_booking';
    
    // For weekly bookings, we need day of week and time
    if (isWeeklyBooking) {
      if (!selectedDayOfWeek) {
        WebCompatibleAlert.alert('Error', 'Please select a day of the week');
        return;
      }
      if (!selectedTime) {
        WebCompatibleAlert.alert('Error', 'Please select a time slot');
        return;
      }
    } else {
      // For package lessons, we need specific date and time
      if (!selectedDate) {
        WebCompatibleAlert.alert('Error', 'Please select a date for the lesson');
        return;
      }
      if (!selectedTime) {
        WebCompatibleAlert.alert('Error', 'Please select a time for the lesson');
        return;
      }
    }

    try {
      setAssigning(true);
      
      if (assignAll && siblingLessons.length > 0) {
        // Bulk assign to all lessons in this package
        const allScheduledIds = [selectedLesson.scheduled_id, ...siblingLessons.map(l => l.scheduled_id)];
        
        const response = await fetch(buildApiUrl('/assign-instructor-bulk'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scheduled_ids: allScheduledIds,
            instructor_id: selectedInstructor.instructor_id,
            base_date: selectedDate,
            base_time: selectedTime,
            assigned_by: adminId,
            notes: 'Bulk assignment'
          })
        });

        const data = await response.json();

        if (response.ok) {
          WebCompatibleAlert.alert(
            'Success!',
            `Instructor ${selectedInstructor.first_name} ${selectedInstructor.last_name} has been assigned to all ${allScheduledIds.length} lessons.`
          );
          setAssignmentModalVisible(false);
          await loadPendingAssignments(selectedLessonType?.type_id);
        } else {
          WebCompatibleAlert.alert('Error', data.error || 'Failed to assign instructor');
        }
      } else {
        // Single assignment - check if it's a weekly booking or package lesson
        const isWeeklyBooking = selectedLesson.source_type === 'weekly_booking';
        
        // Check if we're rescheduling to instructor's available dates
        const rescheduleToDate = selectedInstructor.reschedule_to_dates && selectedInstructor.reschedule_to_dates.length > 0
          ? selectedInstructor.reschedule_to_dates[0]  // Use first available date
          : null;
        
        const requestBody = isWeeklyBooking 
          ? {
              booking_id: selectedLesson.lesson_id,
              source_type: 'weekly_booking',
              instructor_id: selectedInstructor.instructor_id,
              new_day_of_week: selectedDayOfWeek,  // New day of week for weekly recurring
              assigned_time: selectedTime,
              availability_id: selectedInstructor.availability_id || null,
              assigned_by: adminId,
              allow_partial: allowPartialAssignment,  // Allow partial assignment if user confirmed
              reschedule_to_date: rescheduleToDate,  // Override date if rescheduling to available date
              notes: ''
            }
          : {
              scheduled_id: selectedLesson.scheduled_id,
              source_type: 'package',
              instructor_id: selectedInstructor.instructor_id,
              assigned_date: selectedDate,
              assigned_time: selectedTime,
              availability_id: selectedInstructor.availability?.availability_id || null,
              assigned_by: adminId,
              notes: ''
            };
        
        const response = await fetch(buildApiUrl('/assign-instructor'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        const data = await response.json();

        if (response.ok) {
          const updatedCount = data.updated_count || 1;
          const skippedCount = data.skipped_count || 0;
          
          let successMessage = `Instructor ${selectedInstructor.first_name} ${selectedInstructor.last_name} has been assigned to ${updatedCount} lesson(s).`;
          if (skippedCount > 0) {
            successMessage += `\n\n${skippedCount} lesson(s) still need instructor assignment - they will appear in the list.`;
          }
          
          WebCompatibleAlert.alert('Success!', successMessage);
          setAssignmentModalVisible(false);
          await loadPendingAssignments(selectedLessonType?.type_id);
        } else {
          // Check if it's a missing dates error
          if (data.missing_dates && data.missing_dates.length > 0) {
            WebCompatibleAlert.alert(
              'Instructor Not Available',
              `${selectedInstructor.first_name} ${selectedInstructor.last_name} is NOT available on:\n\n${data.missing_dates.map(d => formatDateNice(d)).join('\n')}\n\nPlease choose a different instructor or time slot.`
            );
          } else {
            WebCompatibleAlert.alert('Error', data.error || data.message || 'Failed to assign instructor');
          }
        }
      }
    } catch (error) {
      console.error('Error assigning instructor:', error);
      WebCompatibleAlert.alert('Error', 'Failed to assign instructor');
    } finally {
      setAssigning(false);
    }
  };

  const groupedAssignments = pendingAssignments.reduce((acc, assignment) => {
    // For weekly bookings, group by student + lesson_type to combine multiple bookings for same student
    // For package lessons, group by purchase_id + student_name
    const isWeeklyBooking = assignment.source_type === 'weekly_booking';
    const key = isWeeklyBooking 
      ? `weekly_${assignment.student_id}_${assignment.lesson_type_id}` 
      : `package_${assignment.purchase_id}_${assignment.student_name}`;
    
    if (!acc[key]) {
      acc[key] = {
        purchase_id: assignment.purchase_id,
        student_name: assignment.student_name,
        student_email: assignment.student_email,
        lesson_type_name: assignment.lesson_type_name,
        category_name: assignment.category_name || (isWeeklyBooking ? 'Weekly Booking' : null),
        total_classes: assignment.total_classes || 1,
        source_type: assignment.source_type,
        lessons: []
      };
    }
    acc[key].lessons.push(assignment);
    return acc;
  }, {});

  const renderPurchaseGroup = ({ item }) => {
    const group = groupedAssignments[item];
    const isWeeklyBooking = group.source_type === 'weekly_booking';
    const lessonCount = group.lessons.length;
    
    return (
      <View style={styles.purchaseCard}>
        <View style={styles.purchaseHeader}>
          <View style={styles.studentInfo}>
            <Text style={styles.studentName}>{group.student_name}</Text>
            <Text style={styles.studentEmail}>{group.student_email}</Text>
          </View>
          <View style={[styles.packageBadge, isWeeklyBooking && styles.weeklyBadge]}>
            <Text style={[styles.packageBadgeText, isWeeklyBooking && styles.weeklyBadgeText]}>
              {isWeeklyBooking 
                ? `⚠️ Needs Instructor Assignment${lessonCount > 1 ? ` (${lessonCount} lessons)` : ''}` 
                : `${group.category_name} • ${group.total_classes} classes`
              }
            </Text>
          </View>
        </View>
        
        <View style={styles.lessonTypeRow}>
          <Ionicons name="school-outline" size={16} color={ACCENT_CYAN} />
          <Text style={styles.lessonTypeName}>{group.lesson_type_name}</Text>
        </View>
        
        <View style={styles.lessonsContainer}>
          {group.lessons.map((lesson, index) => {
            const isWeeklyBooking = lesson.source_type === 'weekly_booking';
            const lessonKey = isWeeklyBooking ? lesson.lesson_id : lesson.scheduled_id;
            
            return (
              <TouchableOpacity
                key={lessonKey}
                style={styles.lessonItem}
                onPress={() => openAssignmentModal(lesson)}
              >
                <View style={styles.lessonNumberBadge}>
                  <Text style={styles.lessonNumber}>
                    {isWeeklyBooking ? (index + 1) : lesson.lesson_number}
                  </Text>
                </View>
                <View style={styles.lessonDetails}>
                  <Text style={styles.lessonPreference}>
                    {isWeeklyBooking 
                      ? `${formatDateNice(lesson.preferred_date)} @ ${formatTimeNice(lesson.preferred_time)}`
                      : `${lesson.preferred_day_of_week || 'Any day'} @ ${lesson.preferred_time || 'Any time'}`
                    }
                  </Text>
                  <Text style={styles.lessonDuration}>
                    {isWeeklyBooking ? 'Weekly Booking - Needs Instructor' : `${lesson.duration_minutes} min`}
                  </Text>
                </View>
                <View style={styles.assignButton}>
                  <Ionicons name="person-add-outline" size={18} color={ACCENT_CYAN} />
                  <Text style={styles.assignButtonText}>Assign</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  const renderInstructorItem = (instructor) => (
    <TouchableOpacity
      key={instructor.instructor_id}
      style={[
        styles.instructorItem,
        selectedInstructor?.instructor_id === instructor.instructor_id && styles.instructorItemSelected
      ]}
      onPress={() => setSelectedInstructor(instructor)}
    >
      <View style={styles.instructorAvatar}>
        <Ionicons name="person" size={24} color={ACCENT_CYAN} />
      </View>
      <View style={styles.instructorInfo}>
        <Text style={styles.instructorName}>
          {instructor.first_name} {instructor.last_name}
        </Text>
        <Text style={styles.instructorEmail}>{instructor.email}</Text>
        <View style={styles.instructorStats}>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={12} color="#FFD700" />
            <Text style={styles.ratingText}>{instructor.rating || 'N/A'}</Text>
          </View>
          <Text style={styles.rateText}>${instructor.hourly_rate}/hr</Text>
        </View>
        {instructor.availability && (
          <Text style={styles.availabilityText}>
            Available: {instructor.availability.start_time} - {instructor.availability.end_time}
          </Text>
        )}
      </View>
      {selectedInstructor?.instructor_id === instructor.instructor_id && (
        <Ionicons name="checkmark-circle" size={24} color={ACCENT_CYAN} />
      )}
    </TouchableOpacity>
  );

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
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="person-add" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Assign Instructors</Text>
            </View>
            <View style={styles.headerRight}>
              <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
              <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
                <Ionicons name="refresh" size={20} color="#0f172a" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Stats Card */}
          <View style={styles.statsCard}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{pendingAssignments.length}</Text>
              <Text style={styles.statLabel}>Pending</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{Object.keys(groupedAssignments).length}</Text>
              <Text style={styles.statLabel}>Students</Text>
            </View>
          </View>

          {/* Filter Tabs */}
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            style={styles.filterTabs}
            contentContainerStyle={styles.filterTabsContent}
          >
            <TouchableOpacity
              style={[styles.filterTab, !selectedLessonType && styles.filterTabActive]}
              onPress={() => setSelectedLessonType(null)}
            >
              <Text style={[styles.filterTabText, !selectedLessonType && styles.filterTabTextActive]}>
                All Types
              </Text>
            </TouchableOpacity>
            {lessonTypes.map(type => (
              <TouchableOpacity
                key={type.type_id}
                style={[styles.filterTab, selectedLessonType?.type_id === type.type_id && styles.filterTabActive]}
                onPress={() => setSelectedLessonType(type)}
              >
                <Text style={[
                  styles.filterTabText, 
                  selectedLessonType?.type_id === type.type_id && styles.filterTabTextActive
                ]}>
                  {type.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Pending Assignments List */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
              <Text style={styles.loadingText}>Loading pending assignments...</Text>
            </View>
          ) : pendingAssignments.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="checkmark-circle-outline" size={64} color={BRAND_GREEN} />
              <Text style={styles.emptyText}>All Caught Up!</Text>
              <Text style={styles.emptySubtext}>No lessons pending instructor assignment</Text>
            </View>
          ) : (
            <FlatList
              data={Object.keys(groupedAssignments)}
              renderItem={renderPurchaseGroup}
              keyExtractor={(item) => item}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={ACCENT_CYAN}
                />
              }
            />
          )}
        </SafeAreaView>

        {/* Assignment Modal */}
        <Modal
          visible={assignmentModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setAssignmentModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Assign Instructor</Text>
                <TouchableOpacity onPress={() => setAssignmentModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#0f172a" />
                </TouchableOpacity>
              </View>
              
              <ScrollView 
                style={styles.modalScrollContent} 
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
              >
              {selectedLesson && (
                <View style={styles.lessonSummary}>
                  <Text style={styles.summaryTitle}>Lesson Details</Text>
                  <Text style={styles.summaryText}>
                    Student: {selectedLesson.student_name}
                  </Text>
                  <Text style={styles.summaryText}>
                    Type: {selectedLesson.lesson_type_name}
                  </Text>
                  {selectedLesson.source_type !== 'weekly_booking' && (
                    <Text style={styles.summaryText}>
                      Lesson #{selectedLesson.lesson_number} of {selectedLesson.total_classes}
                    </Text>
                  )}
                  <Text style={styles.summaryText}>
                    {selectedLesson.source_type === 'weekly_booking' 
                      ? `Originally Booked: ${formatDateNice(selectedLesson.preferred_date)} @ ${formatTimeNice(selectedLesson.preferred_time)}`
                      : `Preferred: ${selectedLesson.preferred_day_of_week || 'Any'} @ ${selectedLesson.preferred_time || 'Any'}`
                    }
                  </Text>
                  {selectedLesson.source_type === 'weekly_booking' && (
                    <View>
                      <Text style={[styles.summaryText, {color: '#ff9800', fontStyle: 'italic'}]}>
                        ⚠️ Select a new day and time below to find available instructors
                      </Text>
                      {relatedBookings.length > 1 && (
                        <Text style={[styles.summaryText, {color: ACCENT_CYAN, marginTop: 4}]}>
                          📅 {relatedBookings.length} weekly lessons need instructor assignment
                        </Text>
                      )}
                    </View>
                  )}
                </View>
              )}
              
              {/* Assign All Toggle */}
              {siblingLessons.length > 0 && (
                <TouchableOpacity
                  style={[styles.assignAllToggle, assignAll && styles.assignAllToggleActive]}
                  onPress={() => setAssignAll(!assignAll)}
                >
                  <Ionicons 
                    name={assignAll ? 'checkbox' : 'square-outline'} 
                    size={22} 
                    color={assignAll ? ACCENT_CYAN : 'rgba(255,255,255,0.6)'} 
                  />
                  <Text style={[styles.assignAllText, assignAll && styles.assignAllTextActive]}>
                    Assign this instructor to all {siblingLessons.length + 1} lessons
                  </Text>
                </TouchableOpacity>
              )}
              
              {/* WEEKLY BOOKING: Day of Week Selection */}
              {selectedLesson?.source_type === 'weekly_booking' ? (
                <View style={styles.dateTimeSection}>
                  <Text style={styles.dateTimeSectionTitle}>
                    Select New Day & Time for Weekly Lessons
                  </Text>
                  <Text style={[styles.summaryText, {marginBottom: 8, color: '#ff9800'}]}>
                    Choose a day when an instructor is available. All {relatedBookings.length} weekly lessons will be rescheduled.
                  </Text>
                  
                  {/* Show target dates when day is selected */}
                  {targetDates.length > 0 && (
                    <View style={styles.targetDatesContainer}>
                      <Text style={styles.targetDatesLabel}>
                        Will be scheduled for these {selectedDayOfWeek}s:
                      </Text>
                      <Text style={styles.targetDatesText}>
                        {targetDates.map(d => formatDateNice(d)).join(' • ')}
                      </Text>
                    </View>
                  )}
                  
                  {/* Days of Week Row */}
                  <View style={styles.daysOfWeekRow}>
                    {DAYS_OF_WEEK.map((day) => (
                      <TouchableOpacity
                        key={day}
                        style={[
                          styles.dayButton,
                          selectedDayOfWeek === day && styles.dayButtonSelected
                        ]}
                        onPress={() => {
                          setSelectedDayOfWeek(day);
                          loadInstructorsByDayOfWeek(day, selectedLesson.lesson_type_id);
                        }}
                      >
                        <Text style={[
                          styles.dayButtonText,
                          selectedDayOfWeek === day && styles.dayButtonTextSelected
                        ]}>
                          {day.substring(0, 3)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  
                  {/* Instructors available on selected day */}
                  {selectedDayOfWeek && (
                    <View style={styles.instructorsByDayContainer}>
                      <Text style={styles.instructorsTitle}>
                        Instructors Available on {selectedDayOfWeek}s
                      </Text>
                      
                      {loadingDayInstructors ? (
                        <View style={styles.loadingInstructors}>
                          <ActivityIndicator size="small" color={ACCENT_CYAN} />
                          <Text style={styles.loadingInstructorsText}>Loading instructors...</Text>
                        </View>
                      ) : instructorsByDay.length === 0 ? (
                        <View style={styles.noInstructors}>
                          <Ionicons name="alert-circle-outline" size={32} color="rgba(255,255,255,0.5)" />
                          <Text style={styles.noInstructorsText}>
                            No instructors available on {selectedDayOfWeek}s
                          </Text>
                        </View>
                      ) : (
                        <ScrollView style={styles.instructorsList} nestedScrollEnabled>
                          {instructorsByDay.map((instructor) => {
                            const coversAll = instructor.covers_all;
                            const coveredDates = instructor.covered_dates || [];
                            const missingDates = instructor.missing_dates || [];
                            const hasDateInfo = coveredDates.length > 0 || missingDates.length > 0;
                            
                            return (
                            <View key={instructor.instructor_id} style={[
                              styles.instructorDayCard,
                              hasDateInfo && !coversAll && styles.instructorDayCardWarning
                            ]}>
                              <View style={styles.instructorDayHeader}>
                                <Ionicons name="person" size={20} color={coversAll === false ? '#ff9800' : ACCENT_CYAN} />
                                <Text style={styles.instructorDayName}>
                                  {instructor.first_name} {instructor.last_name}
                                </Text>
                                {hasDateInfo && (
                                  <View style={[
                                    styles.coverageBadge,
                                    coversAll ? styles.coverageBadgeGreen : styles.coverageBadgeOrange
                                  ]}>
                                    <Text style={styles.coverageBadgeText}>
                                      {coversAll ? `✓ All ${coveredDates.length} dates` : `${coveredDates.length}/${targetDates.length} dates`}
                                    </Text>
                                  </View>
                                )}
                              </View>
                              
                              {/* Show date coverage details */}
                              {hasDateInfo && (
                                <View style={styles.dateCoverageSection}>
                                  {coveredDates.length > 0 && (
                                    <View style={styles.datesRow}>
                                      <Ionicons name="checkmark-circle" size={14} color={BRAND_GREEN} />
                                      <Text style={[styles.datesText, {color: BRAND_GREEN}]}>
                                        Available: {coveredDates.map(d => formatDateNice(d)).join(', ')}
                                      </Text>
                                    </View>
                                  )}
                                  {missingDates.length > 0 && (
                                    <View style={styles.datesRow}>
                                      <Ionicons name="close-circle" size={14} color="#f44336" />
                                      <Text style={[styles.datesText, {color: '#f44336'}]}>
                                        NOT Available: {missingDates.map(d => formatDateNice(d)).join(', ')}
                                      </Text>
                                    </View>
                                  )}
                                  {/* Show other available dates if instructor has availability on other dates */}
                                  {instructor.available_dates && instructor.available_dates.length > 0 && coveredDates.length === 0 && (
                                    <View style={[styles.datesRow, { marginTop: 4 }]}>
                                      <Ionicons name="calendar" size={14} color={ACCENT_CYAN} />
                                      <Text style={[styles.datesText, {color: ACCENT_CYAN}]}>
                                        Available on other {selectedDayOfWeek}s: {instructor.available_dates.slice(0, 3).map(d => formatDateNice(d)).join(', ')}{instructor.available_dates.length > 3 ? ` (+${instructor.available_dates.length - 3} more)` : ''}
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              )}
                              
                              <Text style={styles.instructorDaySubtext}>
                                {coveredDates.length > 0 
                                  ? `Available time slots for ${coveredDates.map(d => formatDateNice(d)).join(', ')}:`
                                  : `General ${selectedDayOfWeek} availability (not available for requested dates):`
                                }
                              </Text>
                              <View style={styles.timeSlotsRow}>
                                {(instructor.time_slots || []).map((slot, idx) => (
                                  <TouchableOpacity
                                    key={idx}
                                    style={[
                                      styles.timeSlotButton,
                                      selectedInstructor?.instructor_id === instructor.instructor_id && 
                                      selectedTime === slot.start_time && styles.timeSlotButtonSelected,
                                      !coversAll && styles.timeSlotButtonWarning
                                    ]}
                                    onPress={() => {
                                      if (!coversAll && missingDates.length > 0) {
                                        // Check if instructor has available dates we can use instead
                                        const hasAlternateDates = instructor.available_dates && instructor.available_dates.length > 0;
                                        const isFullReschedule = coveredDates.length === 0 && hasAlternateDates;
                                        
                                        if (isFullReschedule) {
                                          // Instructor not available on ANY target dates, but has other dates
                                          const firstAvailableDate = instructor.available_dates[0];
                                          WebCompatibleAlert.alert(
                                            'Reschedule Required',
                                            `${instructor.first_name} is NOT available on:\n${missingDates.map(d => formatDateNice(d)).join('\n')}\n\nBut IS available on:\n${formatDateNice(firstAvailableDate)}\n\nThe lesson will be rescheduled to this date.`,
                                            [
                                              { 
                                                text: 'Reschedule & Assign', 
                                                onPress: () => {
                                                  setAllowPartialAssignment(true);
                                                  setSelectedInstructor({
                                                    ...instructor,
                                                    availability_id: slot.availability_id,
                                                    covered_dates: [],
                                                    missing_dates: missingDates,
                                                    reschedule_to_dates: instructor.available_dates
                                                  });
                                                  setSelectedTime(slot.start_time);
                                                }
                                              },
                                              { text: 'Cancel', style: 'cancel' }
                                            ]
                                          );
                                        } else {
                                          // Partial coverage - some dates covered, some missing
                                          WebCompatibleAlert.alert(
                                            'Partial Availability',
                                            `${instructor.first_name} is NOT available on:\n${missingDates.map(d => formatDateNice(d)).join('\n')}\n\nYou'll need to assign a different instructor for those dates afterward.`,
                                            [
                                              { 
                                                text: 'Continue Anyway', 
                                                onPress: () => {
                                                  setAllowPartialAssignment(true);
                                                  setSelectedInstructor({
                                                    ...instructor,
                                                    availability_id: slot.availability_id,
                                                    covered_dates: coveredDates,
                                                    missing_dates: missingDates
                                                  });
                                                  setSelectedTime(slot.start_time);
                                                }
                                              },
                                              { text: 'Cancel', style: 'cancel' }
                                            ]
                                          );
                                        }
                                      } else {
                                        setAllowPartialAssignment(false);
                                        setSelectedInstructor({
                                          ...instructor,
                                          availability_id: slot.availability_id
                                        });
                                        setSelectedTime(slot.start_time);
                                      }
                                    }}
                                  >
                                    <Text style={[
                                      styles.timeSlotText,
                                      selectedInstructor?.instructor_id === instructor.instructor_id && 
                                      selectedTime === slot.start_time && styles.timeSlotTextSelected
                                    ]}>
                                      {slot.start_time?.substring(0, 5)} - {slot.end_time?.substring(0, 5)}
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            </View>
                          )})}
                        </ScrollView>
                      )}
                    </View>
                  )}
                  
                  {/* Show selected instructor/time summary */}
                  {selectedInstructor && selectedTime && (
                    <View style={styles.selectionSummary}>
                      <Ionicons name="checkmark-circle" size={20} color={BRAND_GREEN} />
                      <Text style={styles.selectionSummaryText}>
                        Selected: {selectedInstructor.first_name} {selectedInstructor.last_name} on {selectedDayOfWeek}s at {selectedTime}
                      </Text>
                    </View>
                  )}
                </View>
              ) : (
                /* PACKAGE BOOKING: Date/Time Selection (original flow) */
                <View style={styles.dateTimeSection}>
                  <Text style={styles.dateTimeSectionTitle}>
                    {assignAll ? 'First Lesson Schedule (others will follow weekly)' : 'Schedule Lesson'}
                  </Text>
                  <View style={styles.dateTimeRow}>
                    <View style={styles.dateTimeInput}>
                      <Text style={styles.dateTimeLabel}>Date *</Text>
                      <TextInput
                        style={styles.dateTimeTextInput}
                        value={selectedDate}
                        onChangeText={setSelectedDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                      />
                    </View>
                    <View style={styles.dateTimeInput}>
                      <Text style={styles.dateTimeLabel}>Time *</Text>
                      <TextInput
                        style={styles.dateTimeTextInput}
                        value={selectedTime}
                        onChangeText={setSelectedTime}
                        placeholder="HH:MM"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                      />
                    </View>
                  </View>
                  {/* Search Instructors Button */}
                  <TouchableOpacity
                    style={styles.searchInstructorsButton}
                    onPress={async () => {
                      if (!selectedDate || !selectedTime) {
                        WebCompatibleAlert.alert('Error', 'Please enter both date and time');
                        return;
                      }
                      setLoadingInstructors(true);
                      try {
                        let url = buildApiUrl(`/available-instructors-for-assignment?lesson_type_id=${selectedLesson.lesson_type_id}`);
                        url += `&date=${selectedDate}`;
                        url += `&time=${selectedTime}`;
                        url += `&duration_minutes=${selectedLesson.duration_minutes || 60}`;
                        
                        const response = await fetch(url);
                        if (response.ok) {
                          const data = await response.json();
                          // Filter out "Any Instructor" placeholder - we only want real instructors for assignment
                          const realInstructors = (data.instructors || []).filter(
                            inst => !(inst.first_name === 'Any' && inst.last_name === 'Instructor')
                          );
                          setAvailableInstructors(realInstructors);
                          setSelectedInstructor(null);
                        }
                      } catch (error) {
                        console.error('Error loading instructors:', error);
                      } finally {
                        setLoadingInstructors(false);
                      }
                    }}
                  >
                    <Ionicons name="search" size={18} color="#000" />
                    <Text style={styles.searchInstructorsButtonText}>Search Available Instructors</Text>
                  </TouchableOpacity>
                  
                  <Text style={styles.instructorsTitle}>Available Instructors</Text>
                  
                  {loadingInstructors ? (
                    <View style={styles.loadingInstructors}>
                      <ActivityIndicator size="small" color={ACCENT_CYAN} />
                      <Text style={styles.loadingInstructorsText}>Loading instructors...</Text>
                    </View>
                  ) : availableInstructors.length === 0 ? (
                    <View style={styles.noInstructors}>
                      <Ionicons name="alert-circle-outline" size={32} color="rgba(255,255,255,0.5)" />
                      <Text style={styles.noInstructorsText}>
                        No instructors available for this time slot
                      </Text>
                    </View>
                  ) : (
                    <ScrollView style={styles.instructorsList}>
                      {availableInstructors.map(renderInstructorItem)}
                    </ScrollView>
                  )}
                </View>
              )}
              </ScrollView>
              
              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setAssignmentModalVisible(false)}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmButton, !selectedInstructor && styles.confirmButtonDisabled]}
                  onPress={handleAssignInstructor}
                  disabled={!selectedInstructor || assigning}
                >
                  {assigning ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text style={styles.confirmButtonText}>Assign</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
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
    paddingTop: Platform.OS === 'ios' ? 10 : 45,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 19,
    letterSpacing: 0.3,
  },
  refreshButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  
  // Stats Card
  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: ACCENT_CYAN,
  },
  statLabel: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 16,
  },
  
  // Filter Tabs
  filterTabs: {
    maxHeight: 50,
    marginBottom: 8,
  },
  filterTabsContent: {
    paddingHorizontal: 16,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterTabActive: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  filterTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  filterTabTextActive: {
    color: '#000',
  },
  
  // List
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  purchaseCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  purchaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  studentEmail: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  packageBadge: {
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.35)',
  },
  weeklyBadge: {
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
    borderColor: 'rgba(220, 38, 38, 0.4)',
  },
  packageBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#b45309',
  },
  weeklyBadgeText: {
    color: '#b91c1c',
  },
  lessonTypeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  lessonTypeName: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT_CYAN,
    marginLeft: 8,
  },
  lessonsContainer: {
    gap: 8,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
  },
  lessonNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: ACCENT_CYAN,
  },
  lessonDetails: {
    flex: 1,
  },
  lessonPreference: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
  },
  lessonDuration: {
    fontSize: 11,
    color: '#475569',
  },
  assignButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  assignButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: ACCENT_CYAN,
    marginLeft: 4,
  },
  
  // Empty & Loading States
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#0f172a',
    fontSize: 16,
    marginTop: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
  },
  
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    padding: 20,
    paddingBottom: 0,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalScrollContent: {
    flexGrow: 0,
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  lessonSummary: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: ACCENT_CYAN,
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 4,
  },
  instructorsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  loadingInstructors: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadingInstructorsText: {
    color: '#475569',
    marginLeft: 8,
  },
  noInstructors: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  noInstructorsText: {
    color: '#475569',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  instructorsList: {
    maxHeight: 250,
  },
  instructorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instructorItemSelected: {
    borderColor: ACCENT_CYAN,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
  },
  instructorAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  instructorInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  instructorEmail: {
    fontSize: 12,
    color: '#475569',
  },
  instructorStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  ratingText: {
    fontSize: 12,
    color: '#FFD700',
    marginLeft: 4,
  },
  rateText: {
    fontSize: 12,
    color: BRAND_GREEN,
  },
  availabilityText: {
    fontSize: 11,
    color: ACCENT_CYAN,
    marginTop: 2,
  },
  
  // Modal Buttons
  modalButtons: {
    flexDirection: 'row',
    marginTop: 8,
    paddingTop: 12,
    paddingBottom: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  cancelButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cancelButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: ACCENT_CYAN,
  },
  confirmButtonDisabled: {
    backgroundColor: 'rgba(2, 132, 199, 0.3)',
  },
  confirmButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '700',
  },
  
  // Assign All Toggle
  assignAllToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  assignAllToggleActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderColor: ACCENT_CYAN,
  },
  assignAllText: {
    color: '#475569',
    fontSize: 14,
    marginLeft: 10,
    flex: 1,
  },
  assignAllTextActive: {
    color: ACCENT_CYAN,
    fontWeight: '600',
  },
  
  // Date/Time Section
  dateTimeSection: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dateTimeSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT_CYAN,
    marginBottom: 10,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateTimeInput: {
    flex: 1,
  },
  dateTimeLabel: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
  },
  dateTimeTextInput: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#0f172a',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInstructorsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 12,
    gap: 8,
  },
  searchInstructorsButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '600',
  },
  // Day of Week Selection Styles
  daysOfWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dayButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    marginHorizontal: 2,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  dayButtonSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  dayButtonText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  dayButtonTextSelected: {
    color: '#000',
  },
  instructorsByDayContainer: {
    marginTop: 8,
  },
  instructorDayCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instructorDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  instructorDayName: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  instructorDaySubtext: {
    color: '#475569',
    fontSize: 12,
    marginBottom: 8,
  },
  timeSlotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeSlotButton: {
    backgroundColor: 'rgba(2,132,199,0.15)',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeSlotButtonSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  timeSlotButtonWarning: {
    borderColor: 'rgba(255,152,0,0.5)',
    backgroundColor: 'rgba(255,152,0,0.1)',
  },
  timeSlotText: {
    color: ACCENT_CYAN,
    fontSize: 13,
    fontWeight: '500',
  },
  timeSlotTextSelected: {
    color: '#000',
  },
  selectionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(122, 193, 67, 0.15)',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.3)',
  },
  selectionSummaryText: {
    color: BRAND_GREEN,
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  // New styles for date coverage
  instructorDayCardWarning: {
    borderColor: 'rgba(255,152,0,0.5)',
    backgroundColor: 'rgba(255,152,0,0.08)',
  },
  coverageBadge: {
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  coverageBadgeGreen: {
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
  },
  coverageBadgeOrange: {
    backgroundColor: 'rgba(255, 152, 0, 0.2)',
  },
  coverageBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0f172a',
  },
  dateCoverageSection: {
    marginTop: 8,
    marginBottom: 8,
    paddingLeft: 4,
  },
  datesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 4,
  },
  datesText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 16,
  },
  targetDatesContainer: {
    backgroundColor: 'rgba(2,132,199,0.1)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  targetDatesLabel: {
    color: '#475569',
    fontSize: 12,
    marginBottom: 4,
  },
  targetDatesText: {
    color: ACCENT_CYAN,
    fontSize: 13,
    fontWeight: '500',
  },
});

export default InstructorAssignmentScreen;
