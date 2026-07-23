import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  SafeAreaView,
  Dimensions,
  TextInput,
  Modal,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import BookingNotesCell from '../components/BookingNotesCell';
import BookingBadgesCell from '../components/BookingBadgesCell';

const { width } = Dimensions.get('window');

const InstructorBookingsScreen = ({ navigation, route }) => {
  const { width: screenWidth } = useWindowDimensions();
  const isMobile = screenWidth < 600;
  
  const [bookings, setBookings] = useState([]);
  const [filteredBookings, setFilteredBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedDate, setSelectedDate] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [specialties, setSpecialties] = useState([]);
  
  // Calendar state
  const [viewMode, setViewMode] = useState('calendar'); // 'list' or 'calendar' - default to calendar
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [availability, setAvailability] = useState([]);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null);
  const [dayBookings, setDayBookings] = useState([]);
  
  const { instructorId, instructorName } = route.params;

  // Current user (for stamping "updated_by" on shared subject notes)
  const [currentUser, setCurrentUser] = useState({ id: null, name: '' });
  useEffect(() => {
    (async () => {
      try {
        const [uid, fn, ln] = await Promise.all([
          AsyncStorage.getItem('users_id'),
          AsyncStorage.getItem('firstname'),
          AsyncStorage.getItem('lastname'),
        ]);
        setCurrentUser({
          id: uid || null,
          name: `${fn || ''} ${ln || ''}`.trim(),
        });
      } catch (e) {}
    })();
  }, []);

  useEffect(() => {
    loadBookings();
    loadAvailability();
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [currentMonth]);

  useEffect(() => {
    applyFilters();
  }, [bookings, searchQuery, selectedSpecialty, selectedStatus, selectedDate]);

  const loadBookings = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`/instructor/${instructorId}/bookings`));
      
      if (response.ok) {
        const data = await response.json();
        const sortedBookings = sortBookings(data.bookings);
        setBookings(sortedBookings);
        
        // Extract unique specialties
        const uniqueSpecialties = [...new Set(sortedBookings.map(booking => 
          booking.lesson_type_name || 'General'
        ))];
        setSpecialties(uniqueSpecialties);
      } else {
        Alert.alert('Error', 'Failed to load bookings');
      }
    } catch (error) {
      console.error('Error loading bookings:', error);
      Alert.alert('Error', 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  };

  const loadAvailability = async () => {
    try {
      const year = currentMonth.getFullYear();
      const month = currentMonth.getMonth() + 1; // JavaScript months are 0-indexed
      
      const response = await fetch(buildApiUrl(`/instructor/${instructorId}/availability?year=${year}&month=${month}`));
      
      if (response.ok) {
        const data = await response.json();
        // console.log('🔍 Availability API Response:', JSON.stringify(data, null, 2));
        // console.log('🔍 Availability array length:', data.availability ? data.availability.length : 0);
        
        if (data.availability && data.availability.length > 0) {
          // Log first few records to see structure
          // console.log('🔍 Sample availability records:');
          data.availability.slice(0, 5).forEach((avail, index) => {
            // console.log(`🔍 Record ${index}:`, JSON.stringify(avail, null, 2));
          });
        }
        
        setAvailability(data.availability || []);
      } else {
        console.error('Failed to load availability');
        setAvailability([]);
      }
    } catch (error) {
      console.error('Error loading availability:', error);
      setAvailability([]);
    }
  };

  const sortBookings = (bookingsToSort) => {
    return bookingsToSort.sort((a, b) => {
      // First sort by specialty (lesson type)
      const specialtyA = a.lesson_type_name || 'General';
      const specialtyB = b.lesson_type_name || 'General';
      
      if (specialtyA !== specialtyB) {
        return specialtyA.localeCompare(specialtyB);
      }
      
      // Then by date (most recent first)
      const dateA = new Date(a.lesson_date || 0);
      const dateB = new Date(b.lesson_date || 0);
      
      if (dateA.getTime() !== dateB.getTime()) {
        return dateB.getTime() - dateA.getTime();
      }
      
      // Then by time
      const timeA = a.lesson_time || '00:00';
      const timeB = b.lesson_time || '00:00';
      
      return timeB.localeCompare(timeA);
    });
  };

  const applyFilters = () => {
    let filtered = [...bookings];

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(booking =>
        booking.student_name?.toLowerCase().includes(query) ||
        booking.student_email?.toLowerCase().includes(query) ||
        booking.lesson_type_name?.toLowerCase().includes(query)
      );
    }

    // Specialty filter
    if (selectedSpecialty !== 'all') {
      filtered = filtered.filter(booking =>
        (booking.lesson_type_name || 'General') === selectedSpecialty
      );
    }

    // Status filter
    if (selectedStatus !== 'all') {
      filtered = filtered.filter(booking => booking.status === selectedStatus);
    }

    // Date filter
    if (selectedDate !== 'all') {
      const today = new Date();
      today.setHours(0, 0, 0, 0); // Reset to start of day
      const todayStr = getLocalDateString(today);
      
      // Debug log
      // console.log(`Date filter: ${selectedDate}, Today: ${todayStr}`);
      
      switch (selectedDate) {
        case 'today':
          filtered = filtered.filter(booking => {
            if (!booking.lesson_date) return false;
            const isToday = booking.lesson_date === todayStr;
            // console.log(`Booking ${booking.booking_id}: ${booking.lesson_date} is today? ${isToday}`);
            return isToday;
          });
          break;
        case 'week':
          // Show lessons from today to next 7 days
          const endOfWeek = new Date(today);
          endOfWeek.setDate(today.getDate() + 7);
          const endOfWeekStr = getLocalDateString(endOfWeek);
          // console.log(`Week range: ${todayStr} to ${endOfWeekStr}`);
          filtered = filtered.filter(booking => {
            if (!booking.lesson_date) return false;
            const inRange = booking.lesson_date >= todayStr && booking.lesson_date <= endOfWeekStr;
            // console.log(`Booking ${booking.booking_id}: ${booking.lesson_date} in week range? ${inRange}`);
            return inRange;
          });
          break;
        case 'month':
          // Show lessons from today to next 30 days
          const endOfMonth = new Date(today);
          endOfMonth.setDate(today.getDate() + 30);
          const endOfMonthStr = getLocalDateString(endOfMonth);
          // console.log(`Month range: ${todayStr} to ${endOfMonthStr}`);
          filtered = filtered.filter(booking => {
            if (!booking.lesson_date) return false;
            const inRange = booking.lesson_date >= todayStr && booking.lesson_date <= endOfMonthStr;
            // console.log(`Booking ${booking.booking_id}: ${booking.lesson_date} in month range? ${inRange}`);
            return inRange;
          });
          break;
        case 'past':
          // Show past lessons (before today)
          // console.log(`Past lessons: before ${todayStr}`);
          filtered = filtered.filter(booking => {
            if (!booking.lesson_date) return false;
            const isPast = booking.lesson_date < todayStr;
            // console.log(`Booking ${booking.booking_id}: ${booking.lesson_date} is past? ${isPast}`);
            return isPast;
          });
          break;
      }
      
      // console.log(`Filtered bookings after date filter: ${filtered.length}`);
    }

    setFilteredBookings(filtered);
  };

  const groupBookingsBySpecialty = (bookingsToGroup) => {
    const groups = {};
    bookingsToGroup.forEach(booking => {
      const specialty = booking.lesson_type_name || 'General';
      if (!groups[specialty]) {
        groups[specialty] = [];
      }
      groups[specialty].push(booking);
    });
    return groups;
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedSpecialty('all');
    setSelectedStatus('all');
    setSelectedDate('all');
    setShowFilters(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadBookings();
    await loadAvailability();
    setRefreshing(false);
  };

  // Calendar utility functions
  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Add empty slots for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add all days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }
    
    return days;
  };

  const getDayStatus = (date) => {
    if (!date) return 'empty';
    
    const dateStr = getLocalDateString(date);
    // console.log(`🔍 getDayStatus for ${dateStr}`);
    
    // Check availability data for this specific date
    const dayAvailability = availability.filter(avail => avail.date === dateStr);
    // console.log(`🔍 ${dateStr} - Found ${dayAvailability.length} availability records:`, dayAvailability);
    
    if (dayAvailability.length === 0) {
      // console.log(`🔍 ${dateStr} - No availability data, returning unavailable`);
      return 'unavailable'; // No availability data = gray
    }
    
    // Check if any slot on this day has bookings
    const hasBookings = dayAvailability.some(avail => avail.has_booking);
    // console.log(`🔍 ${dateStr} - Has bookings: ${hasBookings}`);
    
    if (hasBookings) {
      // console.log(`🔍 ${dateStr} - Returning 'booked' (blue)`);
      return 'booked'; // Blue - has bookings
    }
    
    // Check if instructor is available on this day (any slot is available)
    const isAvailable = dayAvailability.some(avail => avail.is_available);
    // console.log(`🔍 ${dateStr} - Is available: ${isAvailable}`);
    
    if (isAvailable) {
      // console.log(`🔍 ${dateStr} - Returning 'available' (green)`);
      return 'available'; // Green - available but no bookings
    }
    
    // console.log(`🔍 ${dateStr} - Returning 'unavailable' (gray)`);
    return 'unavailable'; // Gray - not available
  };

  const handleDateSelect = (date) => {
    if (!date) return;
    
    const dateStr = getLocalDateString(date);
    setSelectedCalendarDate(date);
    
    // Filter bookings for the selected date
    const dayBookingsFiltered = bookings.filter(booking => 
      booking.lesson_date && booking.lesson_date === dateStr
    );
    
    // Sort bookings by start time (increasing order) - proper time comparison
    const sortedDayBookings = dayBookingsFiltered.sort((a, b) => {
      const timeA = a.lesson_time || '00:00';
      const timeB = b.lesson_time || '00:00';
      
      // Convert time strings to comparable format
      const parseTime = (timeStr) => {
        // Handle different time formats: "9:00", "09:00", "9:00 AM", "09:00:00"
        let cleanTime = timeStr.trim();
        
        // Remove seconds if present (e.g., "09:00:00" -> "09:00")
        if (cleanTime.match(/^\d{1,2}:\d{2}:\d{2}$/)) {
          cleanTime = cleanTime.substring(0, 5);
        }
        
        // Handle AM/PM format
        if (cleanTime.includes('AM') || cleanTime.includes('PM') || cleanTime.includes('am') || cleanTime.includes('pm')) {
          const timeParts = cleanTime.replace(/[ap]m/i, '').trim().split(':');
          let hours = parseInt(timeParts[0]);
          const minutes = parseInt(timeParts[1] || 0);
          
          if ((cleanTime.toLowerCase().includes('pm') && hours !== 12) || 
              (cleanTime.toLowerCase().includes('am') && hours === 12)) {
            if (cleanTime.toLowerCase().includes('pm') && hours !== 12) {
              hours += 12;
            } else if (cleanTime.toLowerCase().includes('am') && hours === 12) {
              hours = 0;
            }
          }
          
          return hours * 60 + minutes; // Convert to minutes for comparison
        } else {
          // Handle 24-hour format: "9:00", "09:00", "21:00"
          const timeParts = cleanTime.split(':');
          const hours = parseInt(timeParts[0]);
          const minutes = parseInt(timeParts[1] || 0);
          
          return hours * 60 + minutes; // Convert to minutes for comparison
        }
      };
      
      const minutesA = parseTime(timeA);
      const minutesB = parseTime(timeB);
      
      return minutesA - minutesB;
    });
    
    setDayBookings(sortedDayBookings);
  };

  const navigateMonth = (direction) => {
    const newMonth = new Date(currentMonth);
    newMonth.setMonth(currentMonth.getMonth() + direction);
    setCurrentMonth(newMonth);
    setSelectedCalendarDate(null);
    setDayBookings([]);
  };

  // Helper function to get consistent date string without timezone issues
  const getLocalDateString = (date) => {
    if (!date) return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Helper function to parse date string consistently
  const parseLocalDate = (dateString) => {
    if (!dateString) return null;
    const parts = dateString.split('-');
    return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'No date';
    // Parse date as local date to avoid timezone shifts
    const dateParts = dateString.split('-');
    const date = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatTime = (timeString) => {
    if (!timeString) return 'No time';
    // Handle different time formats
    if (timeString.includes(':')) {
      const [hours, minutes] = timeString.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour % 12 || 12;
      return `${displayHour}:${minutes} ${ampm}`;
    }
    return timeString;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'confirmed': return '#4CAF50';
      case 'pending': return '#FF9800';
      case 'completed': return '#2196F3';
      case 'cancelled': return '#F44336';
      default: return '#757575';
    }
  };

  const getPaymentStatusColor = (paymentStatus) => {
    switch (paymentStatus) {
      case 'paid': return '#4CAF50';
      case 'pending': return '#FF9800';
      case 'refunded': return '#9C27B0';
      default: return '#757575';
    }
  };

  const renderBookingCard = (booking) => (
    <View key={booking.booking_id} style={styles.bookingCard}>
      <View style={styles.bookingHeader}>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName}>{booking.student_name}</Text>
          <Text style={styles.studentEmail}>{booking.student_email}</Text>
          {booking.student_age && (
            <Text style={styles.studentAge}>Age: {booking.student_age}</Text>
          )}
        </View>
        <View style={styles.statusContainer}>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(booking.status) }]}>
            <Text style={styles.statusText}>{booking.status}</Text>
          </View>
          <View style={[styles.paymentBadge, { backgroundColor: getPaymentStatusColor(booking.payment_status) }]}>
            <Text style={styles.paymentText}>{booking.payment_status}</Text>
          </View>
        </View>
      </View>

      <View style={styles.lessonDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={16} color="#666" />
          <Text style={styles.detailText}>{formatDate(booking.lesson_date)}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={16} color="#666" />
          <Text style={styles.detailText}>{formatTime(booking.lesson_time)}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="book-outline" size={16} color="#666" />
          <Text style={styles.detailText}>{booking.lesson_type_name || 'General Lesson'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={16} color="#666" />
          <Text style={styles.detailText}>{booking.duration_hours}h</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="cash-outline" size={16} color="#666" />
          <Text style={styles.detailText}>${booking.price}</Text>
        </View>
      </View>

      {booking.special_requests && (
        <View style={styles.specialRequestsContainer}>
          <Text style={styles.specialRequestsLabel}>Special Requests:</Text>
          <Text style={styles.specialRequestsText}>{booking.special_requests}</Text>
        </View>
      )}

      <View style={styles.bookingFooter}>
        <Text style={styles.bookingId}>ID: {booking.booking_id}</Text>
        <Text style={styles.createdDate}>
          Booked: {new Date(booking.created_at).toLocaleDateString()}
        </Text>
      </View>
    </View>
  );

  const renderSpecialtyGroup = (specialty, groupBookings) => (
    <View key={specialty} style={styles.specialtyGroup}>
      <Text style={styles.specialtyTitle}>{specialty} ({groupBookings.length})</Text>
      {/* Simple Table */}
      <View style={styles.simpleTable}>
        {/* Header Row */}
        <View style={styles.simpleTableRow}>
          <Text style={[styles.simpleTableHeader, { flex: 2 }]}>Student</Text>
          <Text style={[styles.simpleTableHeader, { flex: 1.5 }]}>Subject</Text>
          <Text style={[styles.simpleTableHeader, { flex: 1.5 }]}>Date</Text>
          <Text style={[styles.simpleTableHeader, { flex: 1 }]}>Time</Text>
          <Text style={[styles.simpleTableHeader, { flex: 0.8, textAlign: 'right' }]}>Price</Text>
          <Text style={[styles.simpleTableHeader, { flex: 1, textAlign: 'right' }]}>Status</Text>
          <Text style={[styles.simpleTableHeader, { flex: isMobile ? 1.4 : 2.2, textAlign: 'center' }]}>Notes / Badges</Text>
        </View>
        {/* Data Rows */}
        {groupBookings.map((booking, index) => (
          <View key={booking.booking_id} style={[styles.simpleTableRow, index % 2 === 1 && styles.simpleTableRowAlt]}>
            <Text style={[styles.simpleTableCell, { flex: 2 }]} numberOfLines={1}>{booking.student_name}</Text>
            <Text style={[styles.simpleTableCell, { flex: 1.5 }]} numberOfLines={1}>{booking.lesson_type_name || '-'}</Text>
            <Text style={[styles.simpleTableCell, { flex: 1.5 }]} numberOfLines={1}>{formatDate(booking.lesson_date)}</Text>
            <Text style={[styles.simpleTableCell, { flex: 1 }]} numberOfLines={1}>{formatTime(booking.lesson_time)}</Text>
            <Text style={[styles.simpleTableCell, { flex: 0.8, textAlign: 'right', color: '#0284c7' }]}>${booking.price}</Text>
            <Text style={[styles.simpleTableCell, { flex: 1, textAlign: 'right', color: getStatusColor(booking.status) }]}>{booking.status}</Text>
            <View style={{ flex: isMobile ? 1.4 : 2.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <BookingNotesCell
                studentId={booking.student_id}
                dependentId={booking.dependent_id ?? null}
                typeId={booking.type_id}
                subjectName={booking.lesson_type_name || ''}
                studentName={booking.student_name || ''}
                initialNote={booking.admin_notes || ''}
                currentUserId={currentUser.id}
                currentUserName={currentUser.name}
                compact={isMobile}
                onSaved={({ note }) => {
                  setBookings(prev => prev.map(b => {
                    const same =
                      b.student_id === booking.student_id &&
                      (b.dependent_id ?? null) === (booking.dependent_id ?? null) &&
                      b.type_id === booking.type_id;
                    return same ? { ...b, admin_notes: note } : b;
                  }));
                }}
              />
              <Text style={{ color: '#cbd5e1', fontSize: 12 }}>|</Text>
              <BookingBadgesCell
                studentId={booking.student_id}
                dependentId={booking.dependent_id ?? null}
                typeId={booking.type_id}
                subjectName={booking.lesson_type_name || ''}
                learnerName={booking.student_name || ''}
                instructorId={instructorId || null}
                compact={isMobile}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  const renderFilterModal = () => (
    <Modal
      visible={showFilters}
      transparent
      animationType="slide"
      onRequestClose={() => setShowFilters(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter Bookings</Text>
            <TouchableOpacity onPress={() => setShowFilters(false)}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.filterContent}>
            {/* Specialty Filter */}
            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Specialty</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterOptions}>
                <TouchableOpacity 
                  style={[styles.filterButton, selectedSpecialty === 'all' && styles.filterButtonActive]}
                  onPress={() => setSelectedSpecialty('all')}
                >
                  <Text style={[styles.filterButtonText, selectedSpecialty === 'all' && styles.filterButtonTextActive]}>
                    All
                  </Text>
                </TouchableOpacity>
                {specialties.map(specialty => (
                  <TouchableOpacity 
                    key={specialty}
                    style={[styles.filterButton, selectedSpecialty === specialty && styles.filterButtonActive]}
                    onPress={() => setSelectedSpecialty(specialty)}
                  >
                    <Text style={[styles.filterButtonText, selectedSpecialty === specialty && styles.filterButtonTextActive]}>
                      {specialty}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Status Filter */}
            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Status</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterOptions}>
                {['all', 'pending', 'confirmed', 'completed', 'cancelled'].map(status => (
                  <TouchableOpacity 
                    key={status}
                    style={[styles.filterButton, selectedStatus === status && styles.filterButtonActive]}
                    onPress={() => setSelectedStatus(status)}
                  >
                    <Text style={[styles.filterButtonText, selectedStatus === status && styles.filterButtonTextActive]}>
                      {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Date Filter */}
            <View style={styles.filterSection}>
              <Text style={styles.filterLabel}>Date Range</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterOptions}>
                {[
                  { key: 'all', label: 'All Time' },
                  { key: 'today', label: 'Today' },
                  { key: 'week', label: 'Next 7 Days' },
                  { key: 'month', label: 'Next 30 Days' },
                  { key: 'past', label: 'Past Lessons' }
                ].map(date => (
                  <TouchableOpacity 
                    key={date.key}
                    style={[styles.filterButton, selectedDate === date.key && styles.filterButtonActive]}
                    onPress={() => setSelectedDate(date.key)}
                  >
                    <Text style={[styles.filterButtonText, selectedDate === date.key && styles.filterButtonTextActive]}>
                      {date.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
              <Text style={styles.clearButtonText}>Clear All</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.applyButton} onPress={() => setShowFilters(false)}>
              <Text style={styles.applyButtonText}>Apply</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCalendar = () => {
    const days = getDaysInMonth(currentMonth);
    const monthYear = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return (
      <View style={styles.calendarContainer}>
        {/* Calendar Header */}
        <View style={styles.calendarHeader}>
          <TouchableOpacity onPress={() => navigateMonth(-1)} style={styles.navButton}>
            <Ionicons name="chevron-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.monthYear}>{monthYear}</Text>
          <TouchableOpacity onPress={() => navigateMonth(1)} style={styles.navButton}>
            <Ionicons name="chevron-forward" size={24} color="#0f172a" />
          </TouchableOpacity>
        </View>

        {/* Weekday Headers */}
        <View style={styles.weekHeader}>
          {weekDays.map(day => (
            <View key={day} style={styles.weekDayHeader}>
              <Text style={styles.weekDayText}>{day}</Text>
            </View>
          ))}
        </View>

        {/* Calendar Grid */}
        <View style={styles.calendarGrid}>
          {days.map((date, index) => {
            if (!date) {
              return <View key={index} style={styles.emptyDay} />;
            }

            const status = getDayStatus(date);
            const isSelected = selectedCalendarDate && 
              date.toISOString().split('T')[0] === selectedCalendarDate.toISOString().split('T')[0];

            let dayStyle = [styles.calendarDay];
            let textStyle = [styles.calendarDayText];

            switch (status) {
              case 'booked':
                dayStyle.push(styles.bookedDay);
                textStyle.push(styles.bookedDayText);
                break;
              case 'available':
                dayStyle.push(styles.availableDay);
                textStyle.push(styles.availableDayText);
                break;
              case 'unavailable':
                dayStyle.push(styles.unavailableDay);
                textStyle.push(styles.unavailableDayText);
                break;
            }

            if (isSelected) {
              dayStyle.push(styles.selectedDay);
            }

            return (
              <TouchableOpacity
                key={index}
                style={dayStyle}
                onPress={() => handleDateSelect(date)}
                disabled={status === 'unavailable'}
              >
                <Text style={textStyle}>{date.getDate()}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Legend */}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#2196F3' }]} />
            <Text style={styles.legendText}>Has Bookings</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#4CAF50' }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#9E9E9E' }]} />
            <Text style={styles.legendText}>Unavailable</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderDayBookings = () => {
    if (!selectedCalendarDate) return null;

    const selectedDateStr = selectedCalendarDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const dayStatus = getDayStatus(selectedCalendarDate);

    return (
      <View style={styles.dayBookingsContainer}>
        <View style={styles.dayBookingsHeader}>
          <Text style={styles.dayBookingsTitle}>
            {dayBookings.length > 0 ? `Bookings for ${selectedDateStr}` : selectedDateStr}
          </Text>
          {dayBookings.length > 0 && (
            <Text style={styles.dayBookingsCount}>({dayBookings.length} booking{dayBookings.length !== 1 ? 's' : ''})</Text>
          )}
        </View>
        
        {dayBookings.length === 0 ? (
          <View style={styles.noBookingsMessage}>
            {dayStatus === 'available' ? (
              <Text style={styles.noBookingsText}>No bookings yet for this day. You are available but no students have booked lessons.</Text>
            ) : dayStatus === 'booked' ? (
              <Text style={styles.noBookingsText}>Bookings data not available for this day.</Text>
            ) : (
              <Text style={styles.noBookingsText}>You are not available on this day.</Text>
            )}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayBookingsList}>
            {dayBookings.map(booking => (
              <View key={booking.booking_id} style={styles.dayBookingCard}>
                <View style={styles.dayBookingHeader}>
                  <Text style={styles.dayBookingStudent}>{booking.student_name}</Text>
                  <View style={[styles.dayBookingStatus, { backgroundColor: getStatusColor(booking.status) }]}>
                    <Text style={styles.dayBookingStatusText}>{booking.status}</Text>
                  </View>
                </View>
                <Text style={styles.dayBookingTime}>{formatTime(booking.lesson_time)}</Text>
                <Text style={styles.dayBookingType}>{booking.lesson_type_name || 'General'}</Text>
                <Text style={styles.dayBookingEmail}>{booking.student_email}</Text>
                {booking.student_age && (
                  <Text style={styles.dayBookingAge}>Age: {booking.student_age}</Text>
                )}
                <Text style={styles.dayBookingPrice}>${booking.price}</Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    );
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
            <TouchableOpacity 
              style={styles.backButton} 
              onPress={() => navigation.goBack()}
            >
              <View style={styles.glassButton}>
                <Ionicons name="arrow-back" size={24} color="#0f172a" />
              </View>
            </TouchableOpacity>
            <View style={styles.headerContent}>
              <Text style={styles.headerTitle}>My Bookings</Text>
              {instructorName && (
                <Text style={styles.headerSubtitle}>{instructorName}</Text>
              )}
            </View>
            <TouchableOpacity 
              style={styles.refreshButton} 
              onPress={onRefresh}
            >
              <View style={styles.glassButton}>
                <Ionicons name="refresh" size={24} color="#0f172a" />
              </View>
            </TouchableOpacity>
          </View>

          {/* Search and Filter Bar */}
          <View style={styles.searchFilterContainer}>
            <View style={styles.searchContainer}>
              <View style={styles.searchInputContainer}>
                <Ionicons name="search" size={20} color="rgba(255,255,255,0.7)" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search students, lessons..."
                  placeholderTextColor="rgba(255,255,255,0.7)"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.7)" />
                  </TouchableOpacity>
                ) : null}
              </View>
              <TouchableOpacity 
                style={[styles.filterButton, (selectedSpecialty !== 'all' || selectedStatus !== 'all' || selectedDate !== 'all') && styles.filterButtonActive]}
                onPress={() => setShowFilters(true)}
              >
                <Ionicons name="options" size={20} color="#fff" />
                {(selectedSpecialty !== 'all' || selectedStatus !== 'all' || selectedDate !== 'all') && (
                  <View style={styles.filterIndicator} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* View Toggle */}
          <View style={styles.viewToggleContainer}>
            <View style={styles.viewToggle}>
              <TouchableOpacity 
                style={[styles.viewToggleButton, viewMode === 'list' && styles.viewToggleButtonActive]}
                onPress={() => setViewMode('list')}
              >
                <Ionicons name="list" size={18} color={viewMode === 'list' ? '#fff' : 'rgba(255,255,255,0.7)'} />
                <Text style={[styles.viewToggleText, viewMode === 'list' && styles.viewToggleTextActive]}>List</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.viewToggleButton, viewMode === 'calendar' && styles.viewToggleButtonActive]}
                onPress={() => setViewMode('calendar')}
              >
                <Ionicons name="calendar" size={18} color={viewMode === 'calendar' ? '#fff' : 'rgba(255,255,255,0.7)'} />
                <Text style={[styles.viewToggleText, viewMode === 'calendar' && styles.viewToggleTextActive]}>Calendar</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Content */}
          <ScrollView
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            contentContainerStyle={styles.scrollContent}
          >
            {loading ? (
              <View style={styles.loadingContainer}>
                <Text style={styles.loadingText}>Loading your bookings...</Text>
              </View>
            ) : viewMode === 'calendar' ? (
              <View>
                {renderCalendar()}
                {renderDayBookings()}
              </View>
            ) : filteredBookings.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="calendar-outline" size={64} color="rgba(255,255,255,0.5)" />
                <Text style={styles.emptyTitle}>
                  {bookings.length === 0 ? 'No Bookings Yet' : 'No Matching Bookings'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {bookings.length === 0 
                    ? 'Students haven\'t booked any lessons with you yet.' 
                    : 'Try adjusting your search or filter criteria.'}
                </Text>
                {bookings.length > 0 && (
                  <TouchableOpacity style={styles.clearFiltersButton} onPress={clearFilters}>
                    <Text style={styles.clearFiltersText}>Clear Filters</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.bookingsContainer}>
                <Text style={styles.sectionTitle}>
                  {filteredBookings.length} Booking{filteredBookings.length !== 1 ? 's' : ''} Found
                </Text>
                {Object.entries(groupBookingsBySpecialty(filteredBookings)).map(([specialty, groupBookings]) =>
                  renderSpecialtyGroup(specialty, groupBookings)
                )}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
      
      {renderFilterModal()}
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
  },
  backButton: {
    width: 40,
  },
  refreshButton: {
    width: 40,
  },
  glassButton: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderRadius: 20,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerContent: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0,0,0,0.1)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  searchFilterContainer: {
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 25,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '500',
  },
  filterButton: {
    backgroundColor: '#ffffff',
    borderRadius: 25,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
  },
  filterButtonActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
  },
  filterIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4CAF50',
  },
  clearFiltersButton: {
    backgroundColor: '#ffffff',
    borderRadius: 15,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  clearFiltersText: {
    color: '#0f172a',
    fontWeight: '600',
    fontSize: 14,
    textAlign: 'center',
  },
  loadingContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 15,
    padding: 30,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  loadingText: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    fontWeight: '500',
  },
  emptyContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 15,
    padding: 40,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 200,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 15,
    marginBottom: 5,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 22,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 15,
    textShadowColor: 'rgba(0,0,0,0.1)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  bookingsContainer: {
    paddingTop: 10,
  },
  specialtyGroup: {
    marginBottom: 25,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
  },
  specialtyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0284c7',
    marginBottom: 8,
  },
  specialtyCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    backgroundColor: 'rgba(2, 132, 199, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  // Simple Table styles
  simpleTable: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    overflow: 'hidden',
  },
  simpleTableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  simpleTableRowAlt: {
    backgroundColor: '#ffffff',
  },
  simpleTableHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
  },
  simpleTableCell: {
    fontSize: 13,
    color: '#0f172a',
  },
  bookingCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 15,
    padding: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 15,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 3,
  },
  studentEmail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  studentAge: {
    fontSize: 12,
    color: '#888',
  },
  statusContainer: {
    alignItems: 'flex-end',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
    textTransform: 'uppercase',
  },
  paymentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  paymentText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
    textTransform: 'uppercase',
  },
  lessonDetails: {
    marginBottom: 15,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 10,
    fontWeight: '500',
  },
  specialRequestsContainer: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  specialRequestsLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#666',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  specialRequestsText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
  },
  bookingFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  bookingId: {
    fontSize: 12,
    color: '#888',
    fontWeight: '500',
  },
  createdDate: {
    fontSize: 12,
    color: '#888',
  },
  
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    minHeight: '50%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  filterContent: {
    flex: 1,
    padding: 20,
  },
  filterSection: {
    marginBottom: 25,
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  filterOptions: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  filterButton: {
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 8,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  filterButtonActive: {
    backgroundColor: '#FF6633',
    borderColor: '#FF6633',
  },
  filterButtonText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  filterButtonTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    gap: 15,
  },
  clearButton: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  clearButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  applyButton: {
    flex: 1,
    backgroundColor: '#FF6633',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },

  // View Toggle Styles
  viewToggleContainer: {
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 25,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  viewToggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  viewToggleButtonActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
  },
  viewToggleText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
    marginLeft: 6,
  },
  viewToggleTextActive: {
    color: '#0f172a',
    fontWeight: '700',
  },

  // Calendar Styles
  calendarContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 15,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  navButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  monthYear: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    flex: 1,
  },
  weekHeader: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f5',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  weekDayHeader: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#fff',
  },
  emptyDay: {
    width: width / 7,
    height: 45,
  },
  calendarDay: {
    width: width / 7,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: '#f0f0f0',
  },
  selectedDay: {
    borderWidth: 2,
    borderColor: '#FF6633',
    backgroundColor: 'rgba(255, 102, 51, 0.1)',
  },
  calendarDayText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  bookedDay: {
    backgroundColor: '#2196F3',
  },
  bookedDayText: {
    color: '#fff',
    fontWeight: '700',
  },
  availableDay: {
    backgroundColor: '#4CAF50',
  },
  availableDayText: {
    color: '#fff',
    fontWeight: '600',
  },
  unavailableDay: {
    backgroundColor: '#f5f5f5',
  },
  unavailableDayText: {
    color: '#9E9E9E',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 15,
    backgroundColor: '#f9f9f9',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 6,
  },
  legendText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },

  // Day Bookings Styles
  dayBookingsContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 15,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 5,
  },
  dayBookingsHeader: {
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayBookingsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    flex: 1,
  },
  dayBookingsCount: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: '600',
  },
  dayBookingsList: {
    paddingVertical: 15,
    paddingLeft: 20,
  },
  dayBookingCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginRight: 15,
    width: 200,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  dayBookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  dayBookingStudent: {
    fontSize: 14,
    fontWeight: '700',
    color: '#333',
    flex: 1,
  },
  dayBookingStatus: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 8,
  },
  dayBookingStatusText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#fff',
    textTransform: 'uppercase',
  },
  dayBookingTime: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284c7',
    marginBottom: 4,
  },
  dayBookingType: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  dayBookingEmail: {
    fontSize: 11,
    color: '#888',
    marginBottom: 4,
  },
  dayBookingAge: {
    fontSize: 11,
    color: '#888',
    marginBottom: 4,
  },
  dayBookingPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4CAF50',
  },

  // No Bookings Message Styles
  noBookingsMessage: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f9f9f9',
  },
  noBookingsText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    fontStyle: 'italic',
  },
});

export default InstructorBookingsScreen;
