import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  FlatList,
  Dimensions,
  Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

const { width: screenWidth } = Dimensions.get('window');
const isWeb = Platform.OS === 'web';

const LessonChangesScreen = ({ navigation }) => {
  // Search state
  const [searchParams, setSearchParams] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    email: '',
  });
  const [searching, setSearching] = useState(false);
  const [students, setStudents] = useState([]);
  const [searchPerformed, setSearchPerformed] = useState(false);

  // Selected student state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [allBookings, setAllBookings] = useState([]); // Store all bookings before filtering
  
  // Subject selection state
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  
  // Booking search state
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');

  // Admin user info
  const [adminUserId, setAdminUserId] = useState(null);
  const [changeReason, setChangeReason] = useState('');
  const [showReasonDropdown, setShowReasonDropdown] = useState(false);
  
  // Predefined reschedule reasons
  const rescheduleReasons = [
    'Student requested time change',
    'Instructor unavailable',
    'Schedule conflict',
    'Weather/Emergency',
    'Instructor sick/unavailable',
    'Student sick/unavailable',
    'Facility unavailable',
    'Administrative adjustment',
    'Other',
  ];

  // Selected booking state
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [loadingInstructors, setLoadingInstructors] = useState(false);
  const [availableInstructors, setAvailableInstructors] = useState([]);

  // Selected instructor state
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [instructorAvailability, setInstructorAvailability] = useState([]);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  // Selected new slot state
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [rescheduling, setRescheduling] = useState(false);

  // Cascade reschedule state
  const [relatedBookings, setRelatedBookings] = useState([]);
  const [cascadeChanges, setCascadeChanges] = useState([]);
  const [showCascadeModal, setShowCascadeModal] = useState(false);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [isEarlierDate, setIsEarlierDate] = useState(false);

  // Current step: 'search' | 'students' | 'subjects' | 'bookings' | 'instructors' | 'availability' | 'confirm'
  const [currentStep, setCurrentStep] = useState('search');

  // Load admin user ID on mount
  useEffect(() => {
    const loadAdminInfo = async () => {
      const userId = await AsyncStorage.getItem('users_id');
      setAdminUserId(userId);
    };
    loadAdminInfo();
  }, []);

  const searchStudents = async () => {
    if (!searchParams.firstName && !searchParams.lastName && !searchParams.dateOfBirth && !searchParams.email) {
      WebCompatibleAlert.alert('Error', 'Please enter at least one search criteria');
      return;
    }

    setSearching(true);
    setSearchPerformed(true);
    try {
      const queryParams = new URLSearchParams();
      if (searchParams.firstName) queryParams.append('first_name', searchParams.firstName);
      if (searchParams.lastName) queryParams.append('last_name', searchParams.lastName);
      if (searchParams.dateOfBirth) queryParams.append('date_of_birth', searchParams.dateOfBirth);
      if (searchParams.email) queryParams.append('email', searchParams.email);

      const response = await fetch(buildApiUrl(`/admin/search-students?${queryParams.toString()}`));
      if (response.ok) {
        const data = await response.json();
        setStudents(data.students || []);
        if (data.students && data.students.length > 0) {
          setCurrentStep('students');
        }
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to search students');
      }
    } catch (error) {
      console.error('Error searching students:', error);
      WebCompatibleAlert.alert('Error', 'An error occurred while searching');
    } finally {
      setSearching(false);
    }
  };

  const selectStudent = async (student) => {
    setSelectedStudent(student);
    setLoadingSubjects(true);
    setCurrentStep('subjects');

    try {
      // For dependents, fetch bookings under the parent's ID
      const fetchId = student.is_dependent ? student.parent_users_id : student.id;
      const response = await fetch(buildApiUrl(`/admin/student-bookings/${fetchId}`));
      if (response.ok) {
        const data = await response.json();
        let fetchedBookings = data.bookings || [];
        
        // If dependent, filter bookings to only show ones matching the dependent's name
        if (student.is_dependent) {
          const depName = `${student.first_name} ${student.last_name}`.toLowerCase();
          fetchedBookings = fetchedBookings.filter(b => 
            b.student_name && b.student_name.toLowerCase() === depName
          );
        }
        
        // Store all bookings
        setAllBookings(fetchedBookings);
        
        // Extract unique subjects from bookings
        const subjectMap = new Map();
        fetchedBookings.forEach(booking => {
          const subjectName = booking.lesson_type_name || booking.subject || 'Unknown';
          const subjectId = booking.lesson_type_id || booking.type_id || subjectName;
          if (!subjectMap.has(subjectId)) {
            subjectMap.set(subjectId, {
              id: subjectId,
              name: subjectName,
              count: 1
            });
          } else {
            subjectMap.get(subjectId).count++;
          }
        });
        
        setSubjects(Array.from(subjectMap.values()));
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load student bookings');
      }
    } catch (error) {
      console.error('Error loading bookings:', error);
      WebCompatibleAlert.alert('Error', 'An error occurred while loading bookings');
    } finally {
      setLoadingSubjects(false);
    }
  };

  // Select a subject and filter bookings
  const selectSubject = (subject) => {
    setSelectedSubject(subject);
    setBookingSearchQuery('');
    
    // Filter bookings by selected subject
    const filteredBookings = allBookings.filter(booking => {
      const bookingSubjectId = booking.lesson_type_id || booking.type_id;
      const bookingSubjectName = booking.lesson_type_name || booking.subject;
      return bookingSubjectId === subject.id || bookingSubjectName === subject.name;
    });
    
    setBookings(filteredBookings);
    setCurrentStep('bookings');
  };

  const selectBooking = async (booking) => {
    setSelectedBooking(booking);
    setLoadingInstructors(true);
    setCurrentStep('instructors');

    //console.log('Selected booking:', booking);
    //console.log('Fetching instructors for lesson_type_id:', booking.lesson_type_id);

    try {
      // Pass booking_id to exclude current booking when calculating availability
      const response = await fetch(buildApiUrl(`/admin/instructors-for-lesson-type/${booking.lesson_type_id}?exclude_booking_id=${booking.id}`));
      if (response.ok) {
        const data = await response.json();
        //console.log('Instructors returned:', data.instructors);
        setAvailableInstructors(data.instructors || []);
      } else {
        const errorText = await response.text();
        console.error('Error response:', errorText);
        WebCompatibleAlert.alert('Error', 'Failed to load available instructors');
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      WebCompatibleAlert.alert('Error', 'An error occurred while loading instructors');
    } finally {
      setLoadingInstructors(false);
    }
  };

  // Fetch additional month availability and merge with existing slots
  const fetchMonthAvailability = async (monthDate) => {
    if (!selectedInstructor) return;
    const y = monthDate.getFullYear();
    const m = monthDate.getMonth() + 1;
    try {
      const response = await fetch(buildApiUrl(`/instructor/${selectedInstructor.id}/availability?year=${y}&month=${m}`));
      if (response.ok) {
        const data = await response.json();
        const newSlots = data.availability || [];
        setInstructorAvailability(prev => {
          // Merge without duplicates (key by date + start_time)
          const existing = new Set(prev.map(s => `${s.date}_${s.start_time}`));
          const unique = newSlots.filter(s => !existing.has(`${s.date}_${s.start_time}`));
          return [...prev, ...unique];
        });
      }
    } catch (error) {
      console.error('Error fetching month availability:', error);
    }
  };

  const selectInstructor = async (instructor) => {
    setSelectedInstructor(instructor);
    setLoadingAvailability(true);
    setCurrentStep('availability');

    try {
      // Determine which months to fetch - current month + booking's month (if different) + next month
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      
      const monthsToFetch = new Set();
      monthsToFetch.add(`${currentYear}-${currentMonth}`);
      
      // Add next month
      const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
      const nextMonthYear = currentMonth === 12 ? currentYear + 1 : currentYear;
      monthsToFetch.add(`${nextMonthYear}-${nextMonth}`);
      
      // Add the booking's month if we have a selected booking
      if (selectedBooking) {
        const bookingDate = new Date(selectedBooking.lesson_date || selectedBooking.date);
        if (!isNaN(bookingDate.getTime())) {
          const bookingYear = bookingDate.getFullYear();
          const bookingMonth = bookingDate.getMonth() + 1;
          monthsToFetch.add(`${bookingYear}-${bookingMonth}`);
        }
      }
      
      // Fetch all months in parallel
      const fetchPromises = [...monthsToFetch].map(ym => {
        const [y, m] = ym.split('-');
        return fetch(buildApiUrl(`/instructor/${instructor.id}/availability?year=${y}&month=${m}`))
          .then(res => res.ok ? res.json() : { availability: [] })
          .catch(() => ({ availability: [] }));
      });
      
      const results = await Promise.all(fetchPromises);
      const allSlots = results.flatMap(data => data.availability || []);
        
      // Filter out past slots - only show future availability
      const futureSlots = allSlots.filter(slot => {
        // Parse date without timezone conversion
        const dateString = slot.date;
        let slotYear, slotMonth, slotDay;
        if (dateString.includes('T') || dateString.includes(' ')) {
          const datePart = dateString.split('T')[0].split(' ')[0];
          [slotYear, slotMonth, slotDay] = datePart.split('-').map(Number);
        } else {
          [slotYear, slotMonth, slotDay] = dateString.split('-').map(Number);
        }
        
        const now = new Date();
        const todayYear = now.getFullYear();
        const todayMonth = now.getMonth() + 1;
        const todayDay = now.getDate();
        
        // Compare dates
        if (slotYear > todayYear) return true;
        if (slotYear < todayYear) return false;
        if (slotMonth > todayMonth) return true;
        if (slotMonth < todayMonth) return false;
        if (slotDay > todayDay) return true;
        if (slotDay < todayDay) return false;
        
        // Same day - check if time is in the future
        const [hours, minutes] = slot.start_time.split(':').map(Number);
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        
        if (hours > currentHour) return true;
        if (hours < currentHour) return false;
        return minutes > currentMinute;
      });
      
      setInstructorAvailability(futureSlots);
      setSelectedCalendarDate(null);
      setCalendarMonth(new Date());
    } catch (error) {
      console.error('Error loading availability:', error);
      WebCompatibleAlert.alert('Error', 'An error occurred while loading availability');
    } finally {
      setLoadingAvailability(false);
    }
  };

  const selectSlot = (slot) => {
    setSelectedSlot(slot);
    // Don't auto-advance - let user review the comparison first
  };
  
  // Check if new date is earlier than original
  const checkIfEarlierDate = (originalDate, newDate) => {
    const orig = new Date(originalDate);
    const newD = new Date(newDate);
    return newD < orig;
  };

  // Fetch related bookings for cascade
  const fetchRelatedBookings = async () => {
    if (!selectedBooking) return;
    
    setLoadingRelated(true);
    try {
      const url = buildApiUrl(`/admin/related-bookings/${selectedBooking.id}`);
      console.log('🌐 Fetching related bookings from:', url);
      const response = await fetch(url);
      console.log('📡 Response status:', response.status);
      if (response.ok) {
        const data = await response.json();
        console.log('📦 Related bookings data:', data);
        return data;
      } else {
        const errorText = await response.text();
        console.error('❌ API Error:', errorText);
      }
    } catch (error) {
      console.error('Error fetching related bookings:', error);
    } finally {
      setLoadingRelated(false);
    }
    return null;
  };

  // Calculate cascade changes for all subsequent bookings
  const calculateCascadeChanges = (originalDate, newDate, relatedList) => {
    const origDate = new Date(originalDate);
    const newD = new Date(newDate);
    const daysDiff = Math.round((origDate - newD) / (1000 * 60 * 60 * 24)); // Days moved earlier
    
    if (daysDiff <= 0) return []; // Not moving earlier
    
    return relatedList.map(booking => {
      const bookingDate = new Date(booking.booking_date);
      bookingDate.setDate(bookingDate.getDate() - daysDiff);
      return {
        booking_id: booking.id,
        original_date: booking.booking_date,
        new_date: bookingDate.toISOString().split('T')[0],
        original_time: booking.start_time,
        new_time: booking.start_time, // Same time
        instructor_name: booking.instructor_name,
        lesson_type: booking.lesson_type_name
      };
    });
  };
  
  const proceedToConfirm = async () => {
    if (!selectedSlot) return;
    
    // Check if moving to earlier date
    const originalDate = selectedBooking?.booking_date;
    const newDate = selectedSlot?.date;
    const movingEarlier = checkIfEarlierDate(originalDate, newDate);
    setIsEarlierDate(movingEarlier);
    
    console.log('🔍 Cascade Check:', { originalDate, newDate, movingEarlier, bookingId: selectedBooking?.id });
    
    if (movingEarlier) {
      // Fetch related bookings
      const relatedData = await fetchRelatedBookings();
      
      console.log('📦 Related Bookings Response:', relatedData);
      
      if (relatedData && relatedData.related_bookings && relatedData.related_bookings.length > 0 && relatedData.is_weekly_series) {
        // Calculate cascade changes
        const changes = calculateCascadeChanges(originalDate, newDate, relatedData.related_bookings);
        console.log('✅ Cascade changes calculated:', changes);
        setRelatedBookings(relatedData.related_bookings);
        setCascadeChanges(changes);
        setShowCascadeModal(true);
        return; // Don't proceed to confirm yet - show cascade modal
      } else {
        console.log('⚠️ No cascade - conditions not met:', {
          hasRelatedData: !!relatedData,
          relatedCount: relatedData?.related_bookings?.length || 0,
          isWeeklySeries: relatedData?.is_weekly_series
        });
      }
    }
    
    // No cascade needed - proceed normally
    setRelatedBookings([]);
    setCascadeChanges([]);
    setCurrentStep('confirm');
  };

  // Handle cascade confirmation
  const confirmCascadeAndProceed = () => {
    setShowCascadeModal(false);
    setCurrentStep('confirm');
  };

  // Cancel cascade and just do single reschedule
  const skipCascade = () => {
    setShowCascadeModal(false);
    setCascadeChanges([]);
    setRelatedBookings([]);
    setCurrentStep('confirm');
  };

  const confirmReschedule = async () => {
    if (!changeReason) {
      WebCompatibleAlert.alert('Required', 'Please select a reason for rescheduling');
      return;
    }
    
    setRescheduling(true);
    try {
      // Check if we have cascade changes to apply
      if (cascadeChanges.length > 0) {
        // Use cascade reschedule endpoint
        const response = await fetch(buildApiUrl('/admin/cascade-reschedule'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            primary_booking_id: selectedBooking.id,
            new_instructor_id: selectedInstructor.id,
            new_date: selectedSlot.date,
            new_time: selectedSlot.start_time,
            cascade_bookings: cascadeChanges.map(c => ({
              booking_id: c.booking_id,
              new_date: c.new_date,
              new_time: c.new_time
            })),
            changed_by: adminUserId,
            change_reason: changeReason + ' (Cascade adjustment)',
          }),
        });

        if (response.ok) {
          const result = await response.json();
          WebCompatibleAlert.alert(
            'Success', 
            `${result.results.length} lessons rescheduled successfully!`, 
            [{ text: 'OK', onPress: () => resetFlow() }]
          );
        } else {
          const error = await response.json();
          WebCompatibleAlert.alert('Error', error.error || 'Failed to reschedule lessons');
        }
      } else {
        // Single booking reschedule
        const response = await fetch(buildApiUrl('/admin/reschedule-booking'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            booking_id: selectedBooking.id,
            new_instructor_id: selectedInstructor.id,
            new_date: selectedSlot.date,
            new_time: selectedSlot.start_time,
            changed_by: adminUserId,
            change_reason: changeReason,
          }),
        });

        if (response.ok) {
          WebCompatibleAlert.alert('Success', 'Lesson rescheduled successfully', [
            { text: 'OK', onPress: () => resetFlow() }
          ]);
        } else {
          const error = await response.json();
          WebCompatibleAlert.alert('Error', error.message || 'Failed to reschedule lesson');
        }
      }
    } catch (error) {
      console.error('Error rescheduling:', error);
      WebCompatibleAlert.alert('Error', 'An error occurred while rescheduling');
    } finally {
      setRescheduling(false);
    }
  };

  const resetFlow = () => {
    setSearchParams({ firstName: '', lastName: '', dateOfBirth: '', email: '' });
    setStudents([]);
    setSearchPerformed(false);
    setSelectedStudent(null);
    setSubjects([]);
    setSelectedSubject(null);
    setAllBookings([]);
    setBookings([]);
    setBookingSearchQuery('');
    setSelectedBooking(null);
    setAvailableInstructors([]);
    setSelectedInstructor(null);
    setInstructorAvailability([]);
    setSelectedCalendarDate(null);
    setCalendarMonth(new Date());
    setSelectedSlot(null);
    setChangeReason('');
    setRelatedBookings([]);
    setCascadeChanges([]);
    setShowCascadeModal(false);
    setIsEarlierDate(false);
    setCurrentStep('search');
  };

  const goBack = () => {
    switch (currentStep) {
      case 'students':
        setCurrentStep('search');
        break;
      case 'subjects':
        setSelectedStudent(null);
        setSubjects([]);
        setAllBookings([]);
        setCurrentStep('students');
        break;
      case 'bookings':
        setSelectedSubject(null);
        setBookings([]);
        setBookingSearchQuery('');
        setCurrentStep('subjects');
        break;
      case 'instructors':
        setSelectedBooking(null);
        setAvailableInstructors([]);
        setCurrentStep('bookings');
        break;
      case 'availability':
        setSelectedInstructor(null);
        setInstructorAvailability([]);
        setCurrentStep('instructors');
        break;
      case 'confirm':
        setSelectedSlot(null);
        setCurrentStep('availability');
        break;
      default:
        navigation.goBack();
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    // Handle both ISO date strings and date-only strings
    // Parse as local date to avoid timezone issues
    let date;
    if (dateString.includes('T') || dateString.includes(' ')) {
      // For datetime strings like "2025-12-22 00:00:00" or "2025-12-22T00:00:00"
      const datePart = dateString.split('T')[0].split(' ')[0];
      const [year, month, day] = datePart.split('-').map(Number);
      date = new Date(year, month - 1, day); // month is 0-indexed
    } else {
      // For date-only strings like "2025-12-22"
      const [year, month, day] = dateString.split('-').map(Number);
      date = new Date(year, month - 1, day);
    }
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatTime = (timeString) => {
    if (!timeString) return '';
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const formattedHour = hour % 12 || 12;
    return `${formattedHour}:${minutes} ${ampm}`;
  };

  const renderSearchForm = () => (
    <View style={styles.searchForm}>
      <Text style={styles.sectionTitle}>SEARCH STUDENT</Text>
      
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>First Name</Text>
        <TextInput
          style={styles.input}
          value={searchParams.firstName}
          onChangeText={(text) => setSearchParams({ ...searchParams, firstName: text })}
          placeholder="Enter first name"
          placeholderTextColor="#64748b"
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Last Name</Text>
        <TextInput
          style={styles.input}
          value={searchParams.lastName}
          onChangeText={(text) => setSearchParams({ ...searchParams, lastName: text })}
          placeholder="Enter last name"
          placeholderTextColor="#64748b"
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Date of Birth (YYYY-MM-DD)</Text>
        <TextInput
          style={styles.input}
          value={searchParams.dateOfBirth}
          onChangeText={(text) => setSearchParams({ ...searchParams, dateOfBirth: text })}
          placeholder="1990-01-15"
          placeholderTextColor="#64748b"
        />
      </View>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Email</Text>
        <TextInput
          style={styles.input}
          value={searchParams.email}
          onChangeText={(text) => setSearchParams({ ...searchParams, email: text })}
          placeholder="Enter email"
          placeholderTextColor="#64748b"
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </View>

      <TouchableOpacity style={styles.searchButton} onPress={searchStudents} disabled={searching}>
        {searching ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="search" size={20} color="#fff" />
            <Text style={styles.searchButtonText}>Search</Text>
          </>
        )}
      </TouchableOpacity>

      {searchPerformed && students.length === 0 && !searching && (
        <Text style={styles.noResults}>No students found matching your criteria</Text>
      )}
    </View>
  );

  const renderStudentsList = () => (
    <View style={styles.listContainer}>
      <Text style={styles.sectionTitle}>SELECT STUDENT ({students.length} found)</Text>
      <ScrollView style={styles.listScroll}>
        {students.map((student) => (
          <TouchableOpacity
            key={`${student.id}-${student.is_dependent ? 'dep' : 'user'}-${student.first_name}`}
            style={styles.listItem}
            onPress={() => selectStudent(student)}
          >
            <View style={[styles.listItemIcon, student.is_dependent && { backgroundColor: 'rgba(2, 132, 199, 0.15)' }]}>
              <Ionicons name={student.is_dependent ? "school" : "person"} size={24} color="#0284c7" />
            </View>
            <View style={styles.listItemContent}>
              <Text style={styles.listItemTitle}>{student.first_name} {student.last_name}</Text>
              {student.is_dependent ? (
                <Text style={{ color: '#0284c7', fontSize: 12, fontWeight: '600' }}>Dependent of {student.parent_name}</Text>
              ) : (
                <Text style={styles.listItemSubtitle}>{student.email}</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={20} color="#64748b" />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );

  // Render subject selection list
  const renderSubjectsList = () => (
    <View style={styles.listContainer}>
      <Text style={styles.sectionTitle}>
        SELECT SUBJECT FOR {selectedStudent?.first_name?.toUpperCase()} {selectedStudent?.last_name?.toUpperCase()}
      </Text>
      <Text style={{ color: '#475569', fontSize: 13, marginBottom: 16, paddingHorizontal: 4 }}>
        Which subject's lessons would you like to change?
      </Text>
      {loadingSubjects ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      ) : subjects.length === 0 ? (
        <Text style={styles.noResults}>No bookings found for this student</Text>
      ) : (
        <ScrollView style={styles.listScroll}>
          {subjects.map((subject) => (
            <TouchableOpacity
              key={subject.id}
              style={styles.listItem}
              onPress={() => selectSubject(subject)}
            >
              <View style={[styles.listItemIcon, { backgroundColor: 'rgba(16, 185, 129, 0.2)' }]}>
                <Ionicons name="book" size={24} color="#10B981" />
              </View>
              <View style={styles.listItemContent}>
                <Text style={[styles.listItemTitle, { fontSize: 16 }]}>{subject.name}</Text>
                <Text style={styles.listItemSubtitle}>
                  {subject.count} booking{subject.count !== 1 ? 's' : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#64748b" />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );

  const renderBookingsList = () => {
    // Month name mappings (full to abbreviated)
    const monthMappings = {
      'january': 'jan', 'february': 'feb', 'march': 'mar', 'april': 'apr',
      'may': 'may', 'june': 'jun', 'july': 'jul', 'august': 'aug',
      'september': 'sep', 'october': 'oct', 'november': 'nov', 'december': 'dec'
    };
    
    // Day name mappings (full to abbreviated)
    const dayMappings = {
      'sunday': 'sun', 'monday': 'mon', 'tuesday': 'tue', 'wednesday': 'wed',
      'thursday': 'thu', 'friday': 'fri', 'saturday': 'sat'
    };
    
    // Filter bookings based on search query
    const getFilteredBookings = () => {
      if (!bookingSearchQuery.trim()) return bookings;
      
      let query = bookingSearchQuery.toLowerCase().trim();
      
      // Convert full month names to abbreviated in query
      Object.keys(monthMappings).forEach(fullMonth => {
        if (query.includes(fullMonth)) {
          query = query.replace(fullMonth, monthMappings[fullMonth]);
        }
      });
      
      // Convert full day names to abbreviated in query
      Object.keys(dayMappings).forEach(fullDay => {
        if (query.includes(fullDay)) {
          query = query.replace(fullDay, dayMappings[fullDay]);
        }
      });
      
      return bookings.filter(booking => {
        // Format date for searching
        const dateStr = formatDate(booking.booking_date).toLowerCase();
        const timeStr = formatTime(booking.start_time).toLowerCase();
        const lessonType = (booking.lesson_type_name || '').toLowerCase();
        const instructor = (booking.instructor_name || '').toLowerCase();
        const studentName = (booking.student_name || '').toLowerCase();
        
        // Get day name from date (both full and abbreviated)
        let dayNameFull = '';
        let dayNameShort = '';
        if (booking.booking_date) {
          try {
            const datePart = booking.booking_date.includes('T') 
              ? booking.booking_date.split('T')[0] 
              : booking.booking_date.split(' ')[0];
            const [year, month, day] = datePart.split('-').map(Number);
            const date = new Date(year, month - 1, day);
            dayNameFull = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
            dayNameShort = date.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
          } catch (e) {}
        }
        
        return dateStr.includes(query) ||
               timeStr.includes(query) ||
               lessonType.includes(query) ||
               instructor.includes(query) ||
               studentName.includes(query) ||
               dayNameFull.includes(query) ||
               dayNameShort.includes(query);
      });
    };

    const filteredBookings = getFilteredBookings();

    return (
      <View style={styles.listContainer}>
        {/* Subject header */}
        {selectedSubject && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            padding: 12,
            marginBottom: 12,
            borderRadius: 8,
            borderLeftWidth: 3,
            borderLeftColor: '#10B981',
          }}>
            <Ionicons name="book" size={20} color="#10B981" />
            <Text style={{ color: '#10B981', fontSize: 14, fontWeight: '600', marginLeft: 8 }}>
              {selectedSubject.name}
            </Text>
            <Text style={{ color: '#475569', fontSize: 12, marginLeft: 8 }}>
              ({bookings.length} lesson{bookings.length !== 1 ? 's' : ''})
            </Text>
          </View>
        )}
        
        <Text style={styles.sectionTitle}>
          SELECT LESSON TO CHANGE
        </Text>
        
        {/* Search box - Prominent styling */}
        <View style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#ffffff',
          borderRadius: 14,
          paddingHorizontal: 18,
          marginBottom: 18,
          borderWidth: 2,
          borderColor: '#0284c7',
          shadowColor: '#0284c7',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.2,
          shadowRadius: 10,
          elevation: 5,
        }}>
          <Ionicons name="search" size={26} color="#0284c7" />
          <TextInput
            style={{
              flex: 1,
              color: '#0f172a',
              fontSize: 17,
              paddingVertical: 18,
              paddingHorizontal: 14,
              fontWeight: '500',
            }}
            value={bookingSearchQuery}
            onChangeText={setBookingSearchQuery}
            placeholder="🔍 Search by date (March, Tuesday), time, instructor..."
            placeholderTextColor="#0284c7"
          />
          {bookingSearchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setBookingSearchQuery('')}>
              <Ionicons name="close-circle" size={26} color="#0284c7" />
            </TouchableOpacity>
          )}
        </View>
        
        {filteredBookings.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 32 }}>
            <Ionicons name="search-outline" size={48} color="#64748b" />
            <Text style={[styles.noResults, { marginTop: 12 }]}>
              {bookingSearchQuery 
                ? `No bookings found matching "${bookingSearchQuery}"` 
                : 'No bookings found for this subject'}
            </Text>
          </View>
        ) : (
          <ScrollView style={styles.listScroll}>
            {filteredBookings.map((booking) => (
              <TouchableOpacity
                key={booking.id}
                style={[styles.listItem, booking.needs_instructor && styles.listItemNeedsInstructor]}
                onPress={() => selectBooking(booking)}
              >
                <View style={[
                  styles.listItemIcon, 
                  { backgroundColor: booking.needs_instructor ? 'rgba(255, 152, 0, 0.2)' : 'rgba(16, 185, 129, 0.2)' }
                ]}>
                  <Ionicons 
                    name={booking.needs_instructor ? "alert-circle" : "calendar"} 
                    size={24} 
                    color={booking.needs_instructor ? "#ff9800" : "#10B981"} 
                  />
                </View>
                <View style={styles.listItemContent}>
                  <Text style={[styles.listItemTitle, { fontSize: 16 }]}>{booking.lesson_type_name}</Text>
                  <Text style={styles.listItemSubtitle}>
                    {formatDate(booking.booking_date)} at {formatTime(booking.start_time)}
                  </Text>
                  {booking.student_name && (
                    <Text style={{ color: '#0284c7', fontWeight: '700', fontSize: 13, marginTop: 2 }}>
                      {booking.student_name}
                    </Text>
                  )}
                  <Text style={[
                    styles.listItemMeta, 
                    booking.needs_instructor && { color: '#ff9800', fontWeight: '600' }
                  ]}>
                    {booking.instructor_name || 'No Instructor'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#64748b" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>
    );
  };

  const renderInstructorsList = () => (
    <View style={styles.listContainer}>
      <Text style={styles.sectionTitle}>SELECT NEW INSTRUCTOR</Text>
      <Text style={styles.sectionSubtitle}>For: {selectedBooking?.lesson_type_name}</Text>
      {loadingInstructors ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      ) : availableInstructors.length === 0 ? (
        <Text style={styles.noResults}>No instructors available for this lesson type</Text>
      ) : (
        <ScrollView style={styles.listScroll}>
          {availableInstructors.map((instructor) => {
            const hasAvailability = instructor.has_availability;
            return (
              <TouchableOpacity
                key={instructor.id}
                style={[
                  styles.listItem,
                  !hasAvailability && styles.listItemDisabled
                ]}
                onPress={() => hasAvailability && selectInstructor(instructor)}
                disabled={!hasAvailability}
              >
                <View style={[
                  styles.listItemIcon, 
                  { backgroundColor: hasAvailability ? 'rgba(139, 92, 246, 0.2)' : 'rgba(100, 116, 139, 0.2)' }
                ]}>
                  <Ionicons name="school" size={24} color={hasAvailability ? "#8B5CF6" : "#64748b"} />
                </View>
                <View style={styles.listItemContent}>
                  <Text style={[
                    styles.listItemTitle,
                    !hasAvailability && styles.listItemTitleDisabled
                  ]}>{instructor.full_name}</Text>
                  <Text style={[
                    styles.listItemSubtitle,
                    !hasAvailability && styles.listItemSubtitleDisabled
                  ]}>
                    {hasAvailability 
                      ? `${instructor.available_slots_count} slot${instructor.available_slots_count !== 1 ? 's' : ''} available`
                      : 'No availability'
                    }
                  </Text>
                </View>
                {hasAvailability ? (
                  <Ionicons name="chevron-forward" size={20} color="#64748b" />
                ) : (
                  <Ionicons name="close-circle" size={20} color="#64748b" />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  const renderAvailabilityCalendar = () => {
    // Get days with availability
    const availableDates = new Set();
    const slotsByDate = {};
    
    // Debug: log all slots to see what we're getting
    //console.log('All slots from API:', instructorAvailability);
    
    instructorAvailability.forEach(slot => {
      const dateStr = slot.date.split('T')[0].split(' ')[0];
      //console.log(`Slot: ${dateStr} ${slot.start_time}, is_available=${slot.is_available}, has_booking=${slot.has_booking}`);
      
      // Backend already handles is_available logic (combines DB is_available AND no booking)
      // So we just need to check if is_available is truthy
      if (slot.is_available) {
        availableDates.add(dateStr);
        if (!slotsByDate[dateStr]) {
          slotsByDate[dateStr] = [];
        }
        slotsByDate[dateStr].push(slot);
      }
    });
    
    // Get slots for selected date
    const selectedDateSlots = selectedCalendarDate ? (slotsByDate[selectedCalendarDate] || []) : [];
    
    // Calendar helper functions
    const getDaysInMonth = (date) => {
      const year = date.getFullYear();
      const month = date.getMonth();
      const firstDay = new Date(year, month, 1);
      const lastDay = new Date(year, month + 1, 0);
      const daysInMonth = lastDay.getDate();
      const startDayOfWeek = firstDay.getDay();
      return { daysInMonth, startDayOfWeek, year, month };
    };
    
    const { daysInMonth, startDayOfWeek, year, month } = getDaysInMonth(calendarMonth);
    
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                        'July', 'August', 'September', 'October', 'November', 'December'];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    const goToPrevMonth = () => {
      const newMonth = new Date(year, month - 1, 1);
      setCalendarMonth(newMonth);
      setSelectedCalendarDate(null);
      // Fetch availability for this month if not already loaded
      fetchMonthAvailability(newMonth);
    };
    
    const goToNextMonth = () => {
      const newMonth = new Date(year, month + 1, 1);
      setCalendarMonth(newMonth);
      setSelectedCalendarDate(null);
      // Fetch availability for this month if not already loaded
      fetchMonthAvailability(newMonth);
    };
    
    const renderCalendarDays = () => {
      const days = [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Empty cells for days before the first day of month
      for (let i = 0; i < startDayOfWeek; i++) {
        days.push(<View key={`empty-${i}`} style={styles.calendarDayEmpty} />);
      }
      
      // Days of the month
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const hasSlots = availableDates.has(dateStr);
        const isSelected = selectedCalendarDate === dateStr;
        const dateObj = new Date(year, month, day);
        const isPast = dateObj < today;
        
        days.push(
          <TouchableOpacity
            key={day}
            style={[
              styles.calendarDay,
              hasSlots && !isPast && styles.calendarDayAvailable,
              isSelected && styles.calendarDaySelected,
              isPast && styles.calendarDayPast,
            ]}
            onPress={() => !isPast && hasSlots && setSelectedCalendarDate(dateStr)}
            disabled={isPast || !hasSlots}
          >
            <Text style={[
              styles.calendarDayText,
              hasSlots && !isPast && styles.calendarDayTextAvailable,
              isSelected && styles.calendarDayTextSelected,
              isPast && styles.calendarDayTextPast,
            ]}>{day}</Text>
            {hasSlots && !isPast && (
              <View style={[
                styles.calendarDayDot,
                isSelected && styles.calendarDayDotSelected,
              ]} />
            )}
          </TouchableOpacity>
        );
      }
      
      return days;
    };
    
    return (
      <View style={styles.calendarContainer}>
        <Text style={styles.sectionTitle}>SELECT NEW TIME SLOT</Text>
        <Text style={styles.sectionSubtitle}>Instructor: {selectedInstructor?.full_name}</Text>
        
        {/* Current Booking Info */}
        {selectedBooking && (
          <View style={styles.currentBookingInfo}>
            <Ionicons name="swap-horizontal" size={18} color="#f59e0b" />
            <Text style={styles.currentBookingText}>
              Changing from: {new Date(selectedBooking.booking_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} at {(() => {
                const timeParts = selectedBooking.start_time.split(':');
                const hours = parseInt(timeParts[0]);
                const minutes = timeParts[1];
                const ampm = hours >= 12 ? 'PM' : 'AM';
                const displayHours = hours % 12 || 12;
                return `${displayHours}:${minutes} ${ampm}`;
              })()}
            </Text>
          </View>
        )}
        
        {loadingAvailability ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0284c7" />
          </View>
        ) : instructorAvailability.length === 0 ? (
          <Text style={styles.noResults}>No availability found for this instructor</Text>
        ) : (
          <>
            {/* Calendar Header */}
            <View style={styles.calendarHeader}>
              <TouchableOpacity onPress={goToPrevMonth} style={styles.calendarNavButton}>
                <Ionicons name="chevron-back" size={24} color="#0f172a" />
              </TouchableOpacity>
              <Text style={styles.calendarMonthText}>
                {monthNames[month]} {year}
              </Text>
              <TouchableOpacity onPress={goToNextMonth} style={styles.calendarNavButton}>
                <Ionicons name="chevron-forward" size={24} color="#0f172a" />
              </TouchableOpacity>
            </View>
            
            {/* Day Names */}
            <View style={styles.calendarWeekRow}>
              {dayNames.map(day => (
                <Text key={day} style={styles.calendarWeekDay}>{day}</Text>
              ))}
            </View>
            
            {/* Calendar Grid */}
            <View style={styles.calendarGrid}>
              {renderCalendarDays()}
            </View>
            
            {/* Legend */}
            <View style={styles.calendarLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                <Text style={styles.legendText}>Available</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#64748b' }]} />
                <Text style={styles.legendText}>Unavailable</Text>
              </View>
            </View>
            
            {/* Time Slots for Selected Date */}
            {selectedCalendarDate && (
              <View style={styles.timeSlotsContainer}>
                <Text style={styles.timeSlotsTitle}>
                  Available Times for {formatDate(selectedCalendarDate)}
                </Text>
                {isWeb ? (
                  <View style={styles.timeSlotsGrid}>
                    {selectedDateSlots.map((slot, index) => (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.timeSlotChipWeb,
                          selectedSlot?.start_time === slot.start_time && 
                          selectedSlot?.date === slot.date && styles.timeSlotChipSelected
                        ]}
                        onPress={() => selectSlot(slot)}
                      >
                        <Ionicons 
                          name="time" 
                          size={16} 
                          color={selectedSlot?.start_time === slot.start_time && 
                                 selectedSlot?.date === slot.date ? '#fff' : '#10B981'} 
                        />
                        <Text style={[
                          styles.timeSlotChipText,
                          selectedSlot?.start_time === slot.start_time && 
                          selectedSlot?.date === slot.date && styles.timeSlotChipTextSelected
                        ]}>
                          {formatTime(slot.start_time)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.timeSlotsScroll}>
                    {selectedDateSlots.map((slot, index) => (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.timeSlotChip,
                          selectedSlot?.start_time === slot.start_time && 
                          selectedSlot?.date === slot.date && styles.timeSlotChipSelected
                        ]}
                        onPress={() => selectSlot(slot)}
                      >
                        <Ionicons 
                          name="time" 
                          size={16} 
                          color={selectedSlot?.start_time === slot.start_time && 
                                 selectedSlot?.date === slot.date ? '#fff' : '#10B981'} 
                        />
                        <Text style={[
                          styles.timeSlotChipText,
                          selectedSlot?.start_time === slot.start_time && 
                          selectedSlot?.date === slot.date && styles.timeSlotChipTextSelected
                        ]}>
                          {formatTime(slot.start_time)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}
            
            {/* Booking Comparison Table - shows when time slot is selected */}
            {selectedSlot && selectedBooking && (
              <View style={{
                marginTop: 20,
                backgroundColor: '#ffffff',
                borderRadius: 12,
                borderWidth: 2,
                borderColor: '#0284c7',
                overflow: 'hidden',
              }}>
                <View style={{
                  backgroundColor: '#0284c7',
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                }}>
                  <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '700', textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 }}>
                    📋 Booking Change Summary
                  </Text>
                </View>
                
                {/* Table Header */}
                <View style={{
                  flexDirection: 'row',
                  backgroundColor: '#f1f5f9',
                  borderBottomWidth: 1,
                  borderBottomColor: '#e2e8f0',
                }}>
                  <View style={{ flex: 1, padding: 12, borderRightWidth: 1, borderRightColor: '#e2e8f0' }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748b', textAlign: 'center' }}>ORIGINAL</Text>
                  </View>
                  <View style={{ flex: 1, padding: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748b', textAlign: 'center' }}>REVISED</Text>
                  </View>
                </View>
                
                {/* Date Row */}
                <View style={{
                  flexDirection: 'row',
                  borderBottomWidth: 1,
                  borderBottomColor: '#e2e8f0',
                }}>
                  <View style={{ flex: 1, padding: 12, borderRightWidth: 1, borderRightColor: '#e2e8f0', backgroundColor: '#fef2f2' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Date</Text>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#dc2626' }}>
                      {formatDate(selectedBooking.booking_date)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, padding: 12, backgroundColor: '#f0fdf4' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Date</Text>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#16a34a' }}>
                      {formatDate(selectedSlot.date)}
                    </Text>
                  </View>
                </View>
                
                {/* Time Row */}
                <View style={{
                  flexDirection: 'row',
                  borderBottomWidth: 1,
                  borderBottomColor: '#e2e8f0',
                }}>
                  <View style={{ flex: 1, padding: 12, borderRightWidth: 1, borderRightColor: '#e2e8f0', backgroundColor: '#fef2f2' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Time</Text>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#dc2626' }}>
                      {formatTime(selectedBooking.start_time)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, padding: 12, backgroundColor: '#f0fdf4' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Time</Text>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#16a34a' }}>
                      {formatTime(selectedSlot.start_time)}
                    </Text>
                  </View>
                </View>
                
                {/* Instructor Row */}
                <View style={{
                  flexDirection: 'row',
                }}>
                  <View style={{ flex: 1, padding: 12, borderRightWidth: 1, borderRightColor: '#e2e8f0', backgroundColor: '#fef2f2' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Instructor</Text>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: '#dc2626' }}>
                      {selectedBooking.instructor_name || 'Not assigned'}
                    </Text>
                  </View>
                  <View style={{ flex: 1, padding: 12, backgroundColor: '#f0fdf4' }}>
                    <Text style={{ fontSize: 11, color: '#64748b', marginBottom: 2 }}>Instructor</Text>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: '#16a34a' }}>
                      {selectedInstructor?.full_name || 'Same instructor'}
                    </Text>
                  </View>
                </View>
                
                {/* Continue Button */}
                <TouchableOpacity
                  style={{
                    backgroundColor: '#0284c7',
                    paddingVertical: 14,
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'center',
                  }}
                  onPress={proceedToConfirm}
                >
                  <Text style={{ color: '#ffffff', fontSize: 15, fontWeight: '700', marginRight: 8 }}>
                    Continue to Confirm
                  </Text>
                  <Ionicons name="arrow-forward" size={20} color="#ffffff" />
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>
    );
  };

  const renderConfirmation = () => (
    <View style={styles.confirmContainer}>
      <Text style={styles.sectionTitle}>CONFIRM RESCHEDULE</Text>
      
      <View style={styles.confirmCard}>
        <Text style={styles.confirmLabel}>Student</Text>
        <Text style={styles.confirmValue}>{selectedStudent?.first_name} {selectedStudent?.last_name}</Text>
      </View>

      <View style={styles.confirmCard}>
        <Text style={styles.confirmLabel}>Lesson Type</Text>
        <Text style={styles.confirmValue}>{selectedBooking?.lesson_type_name}</Text>
      </View>

      <View style={styles.confirmCard}>
        <Text style={styles.confirmLabel}>Original Booking</Text>
        <Text style={styles.confirmValue}>
          {formatDate(selectedBooking?.booking_date)} at {formatTime(selectedBooking?.start_time)}
        </Text>
        <Text style={styles.confirmMeta}>Instructor: {selectedBooking?.instructor_name}</Text>
      </View>

      <View style={styles.arrowContainer}>
        <Ionicons name="arrow-down" size={32} color="#0284c7" />
      </View>

      <View style={[styles.confirmCard, styles.confirmCardNew]}>
        <Text style={styles.confirmLabel}>New Booking</Text>
        <Text style={styles.confirmValue}>
          {formatDate(selectedSlot?.date)} at {formatTime(selectedSlot?.start_time)}
        </Text>
        <Text style={styles.confirmMeta}>Instructor: {selectedInstructor?.full_name}</Text>
      </View>

      {/* Cascade Changes Summary */}
      {cascadeChanges.length > 0 && (
        <View style={styles.cascadeSummaryCard}>
          <View style={styles.cascadeSummaryHeader}>
            <Ionicons name="layers" size={20} color="#0284c7" />
            <Text style={styles.cascadeSummaryTitle}>
              + {cascadeChanges.length} Additional Lesson{cascadeChanges.length > 1 ? 's' : ''} Will Be Adjusted
            </Text>
          </View>
          <View style={styles.cascadeSummaryList}>
            {cascadeChanges.map((change, index) => (
              <View key={index} style={styles.cascadeSummaryItem}>
                <Text style={styles.cascadeSummaryOld}>{formatDate(change.original_date)}</Text>
                <Ionicons name="arrow-forward" size={14} color="#64748b" />
                <Text style={styles.cascadeSummaryNew}>{formatDate(change.new_date)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Reason for Reschedule *</Text>
        <TouchableOpacity
          style={styles.dropdownButton}
          onPress={() => setShowReasonDropdown(!showReasonDropdown)}
        >
          <Text style={changeReason ? styles.dropdownButtonText : styles.dropdownPlaceholder}>
            {changeReason || 'Select a reason...'}
          </Text>
          <Ionicons 
            name={showReasonDropdown ? "chevron-up" : "chevron-down"} 
            size={20} 
            color="#64748b" 
          />
        </TouchableOpacity>
        
        {showReasonDropdown && (
          <View style={styles.dropdownList}>
            <ScrollView style={styles.dropdownScroll} nestedScrollEnabled={true}>
              {rescheduleReasons.map((reason, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.dropdownItem,
                    changeReason === reason && styles.dropdownItemSelected
                  ]}
                  onPress={() => {
                    setChangeReason(reason);
                    setShowReasonDropdown(false);
                  }}
                >
                  <Text style={[
                    styles.dropdownItemText,
                    changeReason === reason && styles.dropdownItemTextSelected
                  ]}>{reason}</Text>
                  {changeReason === reason && (
                    <Ionicons name="checkmark" size={18} color="#0284c7" />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </View>

      <Text style={styles.noPaymentNote}>
        <Ionicons name="checkmark-circle" size={16} color="#10B981" /> No payment required for rescheduling
      </Text>

      <TouchableOpacity
        style={styles.confirmButton}
        onPress={confirmReschedule}
        disabled={rescheduling}
      >
        {rescheduling ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="checkmark" size={20} color="#fff" />
            <Text style={styles.confirmButtonText}>
              {cascadeChanges.length > 0 
                ? `Confirm All ${cascadeChanges.length + 1} Changes` 
                : 'Confirm Reschedule'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderCurrentStep = () => {
    switch (currentStep) {
      case 'search':
        return renderSearchForm();
      case 'students':
        return renderStudentsList();
      case 'subjects':
        return renderSubjectsList();
      case 'bookings':
        return renderBookingsList();
      case 'instructors':
        return renderInstructorsList();
      case 'availability':
        return renderAvailabilityCalendar();
      case 'confirm':
        return renderConfirmation();
      default:
        return renderSearchForm();
    }
  };

  const getStepTitle = () => {
    switch (currentStep) {
      case 'search': return 'Search Student';
      case 'students': return 'Select Student';
      case 'subjects': return 'Select Subject';
      case 'bookings': return 'Select Booking';
      case 'instructors': return 'Select Instructor';
      case 'availability': return 'Select Time';
      case 'confirm': return 'Confirm';
      default: return 'Lesson Changes';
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
            <TouchableOpacity style={styles.backBtn} onPress={goBack}>
              <Ionicons name="arrow-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>LESSON CHANGES</Text>
              <Text style={styles.headerSubtitle}>{getStepTitle()}</Text>
            </View>
            <View style={styles.headerRight}>
              <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
              <TouchableOpacity style={styles.resetBtn} onPress={resetFlow}>
                <Ionicons name="refresh" size={22} color="#475569" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Progress Indicator */}
          <View style={styles.progressContainer}>
            {['search', 'students', 'subjects', 'bookings', 'instructors', 'availability', 'confirm'].map((step, index) => {
              const steps = ['search', 'students', 'subjects', 'bookings', 'instructors', 'availability', 'confirm'];
              const currentIndex = steps.indexOf(currentStep);
              return (
                <View
                  key={step}
                  style={[
                    styles.progressDot,
                    currentStep === step && styles.progressDotActive,
                    currentIndex > index && styles.progressDotCompleted,
                  ]}
                />
              );
            })}
          </View>

          {/* Content */}
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {renderCurrentStep()}
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>

      {/* Cascade Confirmation Modal */}
      <Modal
        visible={showCascadeModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCascadeModal(false)}
      >
        <View style={styles.cascadeModalOverlay}>
          <View style={styles.cascadeModalContent}>
            <LinearGradient
              colors={['#0284c7', '#0369a1']}
              style={styles.cascadeModalHeader}
            >
              <Ionicons name="calendar-outline" size={28} color="#fff" />
              <Text style={styles.cascadeModalTitle}>Weekly Series Detected</Text>
            </LinearGradient>
            
            <ScrollView style={styles.cascadeModalBody}>
              <Text style={styles.cascadeModalDescription}>
                This lesson is part of a weekly recurring series. Moving it to an earlier date will automatically adjust all subsequent lessons.
              </Text>
              
              {/* Primary Change */}
              <View style={styles.cascadePrimaryChange}>
                <Text style={styles.cascadeSectionLabel}>YOUR CHANGE</Text>
                <View style={styles.cascadeChangeRow}>
                  <View style={styles.cascadeOldDate}>
                    <Ionicons name="close-circle" size={18} color="#ef4444" />
                    <Text style={styles.cascadeOldText}>
                      {formatDate(selectedBooking?.booking_date)} @ {formatTime(selectedBooking?.start_time)}
                    </Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#0284c7" />
                  <View style={styles.cascadeNewDate}>
                    <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                    <Text style={styles.cascadeNewText}>
                      {formatDate(selectedSlot?.date)} @ {formatTime(selectedSlot?.start_time)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Cascade Changes */}
              {cascadeChanges.length > 0 && (
                <View style={styles.cascadeList}>
                  <Text style={styles.cascadeSectionLabel}>
                    AUTO-ADJUSTMENTS ({cascadeChanges.length} lessons)
                  </Text>
                  {cascadeChanges.map((change, index) => (
                    <View key={index} style={styles.cascadeChangeRow}>
                      <View style={styles.cascadeOldDate}>
                        <Text style={styles.cascadeOldText}>
                          {formatDate(change.original_date)}
                        </Text>
                      </View>
                      <Ionicons name="arrow-forward" size={16} color="#64748b" />
                      <View style={styles.cascadeNewDate}>
                        <Text style={styles.cascadeNewText}>
                          {formatDate(change.new_date)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <Text style={styles.cascadeNote}>
                <Ionicons name="information-circle" size={14} color="#64748b" /> 
                All lessons will keep the same time slot with the same instructor.
              </Text>
            </ScrollView>

            <View style={styles.cascadeModalActions}>
              <TouchableOpacity
                style={styles.cascadeSkipBtn}
                onPress={skipCascade}
              >
                <Text style={styles.cascadeSkipText}>Skip & Change Only This Lesson</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cascadeConfirmBtn}
                onPress={confirmCascadeAndProceed}
              >
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text style={styles.cascadeConfirmText}>Apply All Changes</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'web' ? 16 : 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  resetBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#334155',
  },
  progressDotActive: {
    width: 24,
    backgroundColor: '#0284c7',
  },
  progressDotCompleted: {
    backgroundColor: '#10B981',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  searchForm: {
    gap: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 16,
  },
  currentBookingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    gap: 8,
  },
  currentBookingText: {
    color: '#f59e0b',
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reasonInput: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  dropdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dropdownButtonText: {
    fontSize: 16,
    color: '#0f172a',
  },
  dropdownPlaceholder: {
    fontSize: 16,
    color: '#64748b',
  },
  dropdownList: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  dropdownScroll: {
    maxHeight: 200,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  dropdownItemSelected: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  dropdownItemText: {
    fontSize: 15,
    color: '#0f172a',
  },
  dropdownItemTextSelected: {
    color: '#0284c7',
    fontWeight: '600',
  },
  // Calendar styles
  calendarContainer: {
    flex: 1,
    ...(isWeb && {
      maxWidth: 500,
      alignSelf: 'center',
      width: '100%',
    }),
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  calendarNavButton: {
    padding: 8,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  calendarMonthText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  calendarWeekDay: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 8,
  },
  calendarDay: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    ...(isWeb && {
      maxWidth: 70,
      maxHeight: 70,
    }),
  },
  calendarDayEmpty: {
    width: '14.28%',
    aspectRatio: 1,
    ...(isWeb && {
      maxWidth: 70,
      maxHeight: 70,
    }),
  },
  calendarDayAvailable: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: 8,
  },
  calendarDaySelected: {
    backgroundColor: '#10B981',
    borderRadius: 8,
  },
  calendarDayPast: {
    opacity: 0.3,
  },
  calendarDayText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
  },
  calendarDayTextAvailable: {
    color: '#10B981',
    fontWeight: '600',
  },
  calendarDayTextSelected: {
    color: '#fff',
    fontWeight: '700',
  },
  calendarDayTextPast: {
    color: '#475569',
  },
  calendarDayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#10B981',
    marginTop: 2,
  },
  calendarDayDotSelected: {
    backgroundColor: '#fff',
  },
  calendarLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    color: '#475569',
  },
  timeSlotsContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  timeSlotsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
  },
  timeSlotsScroll: {
    flexDirection: 'row',
  },
  timeSlotChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  timeSlotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  timeSlotChipWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    width: '48%',
  },
  timeSlotChipSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  timeSlotChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#10B981',
  },
  timeSlotChipTextSelected: {
    color: '#fff',
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginTop: 8,
  },
  searchButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  noResults: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 24,
  },
  listContainer: {
    flex: 1,
  },
  listScroll: {
    flex: 1,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  listItemIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  listItemContent: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  listItemTitleDisabled: {
    color: '#64748b',
  },
  listItemSubtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
  listItemSubtitleDisabled: {
    color: '#475569',
  },
  listItemDisabled: {
    opacity: 0.6,
    backgroundColor: 'rgba(30, 41, 59, 0.5)',
  },
  listItemNeedsInstructor: {
    borderColor: 'rgba(255, 152, 0, 0.4)',
    borderWidth: 1,
    backgroundColor: 'rgba(255, 152, 0, 0.05)',
  },
  listItemMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  confirmContainer: {
    gap: 12,
  },
  confirmCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  confirmCardNew: {
    borderColor: 'rgba(2, 132, 199, 0.3)',
    backgroundColor: 'rgba(2, 132, 199, 0.05)',
  },
  confirmLabel: {
    fontSize: 11,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  confirmValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  confirmMeta: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
  },
  arrowContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  noPaymentNote: {
    fontSize: 14,
    color: '#10B981',
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10B981',
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginTop: 8,
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  // Cascade Modal Styles
  cascadeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  cascadeModalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: '100%',
    maxWidth: 500,
    maxHeight: '80%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  cascadeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 20,
  },
  cascadeModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
  },
  cascadeModalBody: {
    padding: 20,
    maxHeight: 400,
  },
  cascadeModalDescription: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 22,
    marginBottom: 20,
  },
  cascadePrimaryChange: {
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  cascadeSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  cascadeList: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  cascadeChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  cascadeOldDate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  cascadeOldText: {
    fontSize: 13,
    color: '#64748b',
    textDecorationLine: 'line-through',
  },
  cascadeNewDate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  cascadeNewText: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '600',
  },
  cascadeNote: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 8,
  },
  cascadeModalActions: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 12,
  },
  cascadeSkipBtn: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  cascadeSkipText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '600',
  },
  cascadeConfirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 10,
    backgroundColor: '#0284c7',
  },
  cascadeConfirmText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  // Cascade Summary in Confirm Screen
  cascadeSummaryCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    padding: 16,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  cascadeSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cascadeSummaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0284c7',
  },
  cascadeSummaryList: {
    gap: 8,
  },
  cascadeSummaryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
    borderRadius: 8,
  },
  cascadeSummaryOld: {
    fontSize: 13,
    color: '#64748b',
    textDecorationLine: 'line-through',
    flex: 1,
  },
  cascadeSummaryNew: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
});

export default LessonChangesScreen;
