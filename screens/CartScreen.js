import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  Modal,
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const GOLD_COLOR = '#FFD700';
const BRONZE_COLOR = '#CD7F32';

const CartScreen = ({ route, navigation }) => {
  // Add parameter validation and default values
  const params = route?.params || {};
  const { 
    lessonType,
    lesson, 
    instructor = {}, 
    selectedDate, 
    selectedTime,
    selectedTimeSlot = {}, 
    studentInfo = {}, 
    selectedPackage = {}, 
    selectedSubject = {},
    cartSession = {},
    userInfo = {},
    reservedSlot = {},
    selectedSlots = [],
    isRecurring = false,
    classCount,
    selectedLevel = null,
    level_id = null
  } = params;
  
  // Validate required parameters
  const lessonInfo = lessonType || lesson;
  

  
  // Check if we have the required booking information based on booking type
  const hasRequiredBookingInfo = isRecurring 
    ? (selectedSlots && selectedSlots.length > 0) 
    : (selectedDate && selectedTime);
  
  // Early return if essential data is missing
  if (!lessonInfo || !instructor || !selectedPackage || !hasRequiredBookingInfo) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.errorContainer}>
              <Ionicons name="warning" size={48} color="#1e293b" />
              <Text style={styles.errorText}>Missing booking information</Text>
              <TouchableOpacity 
                style={styles.errorButton} 
                onPress={() => navigation.navigate('BrowsePrivateLessons')}
              >
                <Text style={styles.errorButtonText}>Go Back</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  const [cartExpiry, setCartExpiry] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);

  useEffect(() => {
    // Set cart expiry (30 minutes from now)
    const expiryTime = new Date(Date.now() + 30 * 60 * 1000);
    setCartExpiry(expiryTime);

    // Update timer every second
    const timer = setInterval(() => {
      const now = new Date();
      const diff = expiryTime - now;
      
      if (diff <= 0) {
        clearInterval(timer);
        handleCartExpired();
      } else {
        const minutes = Math.floor(diff / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        setTimeRemaining(`${minutes}:${seconds.toString().padStart(2, '0')}`);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleCartExpired = () => {
    WebCompatibleAlert.alert(
      'Cart Expired',
      'Your cart has expired. Please start the booking process again.',
      [{ text: 'OK', onPress: () => navigation.navigate('BrowsePrivateLessons') }]
    );
  };

  const handleModifyBooking = (section) => {
    switch (section) {
      case 'instructor':
        navigation.navigate('InstructorSelection', { lessonType: lessonInfo });
        break;
      case 'datetime':
        navigation.navigate('DateTimeSelection', { lessonType: lessonInfo, instructor, userInfo });
        break;
      case 'student':
        navigation.navigate('StudentSelection', { lessonType: lessonInfo, instructor, selectedDate, selectedTime, selectedTimeSlot, userInfo });
        break;
      case 'package':
        navigation.navigate('LessonPackageSelection', { lessonType: lessonInfo, instructor, selectedDate, selectedTime, selectedTimeSlot, studentInfo, userInfo });
        break;
    }
  };

  const handleProceedToPayment = async () => {
    try {
      // Get user ID from multiple sources
      const userId = userInfo?.users_id || userInfo?.user_id;
      
      if (!userId) {
        WebCompatibleAlert.alert('Authentication Error', 'User ID is missing. Please log in again.');
        return;
      }
      
      // Prepare booking data based on whether it's recurring or single class
      const bookingData = {
        users_id: userId, // Add the missing users_id field
        instructor_id: instructor.instructor_id || instructor.id,
        type_id: lessonInfo.type_id || lessonInfo.id,
        level_id: level_id || selectedLevel?.level_id || null,
        student_name: studentInfo.studentName || studentInfo.name,
        student_age: studentInfo.studentAge || studentInfo.age,
        student_email: studentInfo.studentEmail || studentInfo.email,
        duration_hours: lessonInfo.duration || 1.0,
        total_price: selectedPackage.price,
        payment_method: 'card',
        special_requests: studentInfo.specialRequests || '',
        is_recurring: isRecurring,
        class_count: selectedPackage.classCount || 1
      };

      // Add scheduling info based on booking type
      if (isRecurring && selectedSlots && selectedSlots.length > 0) {
        // Multi-class booking - send array of selected slots
        bookingData.selected_slots = selectedSlots.map(slot => ({
          date: slot.date,
          time: slot.time?.start_time || slot.time?.time,
          availability_id: slot.time?.availability_id
        }));
      } else {
        // Single class booking - send single date/time
        bookingData.selected_date = selectedDate;
        bookingData.selected_time = selectedTime;
      }
      
      // Update cart with booking details
      const addToCartResponse = await fetch(buildApiUrl(`/booking-cart/${cartSession.session_id}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bookingData),
      });

      if (addToCartResponse.ok) {
        const cartItem = await addToCartResponse.json();
        
        navigation.navigate('Payment', {
          lessonType: lessonInfo,
          lesson: lessonInfo,
          instructor,
          selectedDate,
          selectedTime,
          selectedTimeSlot,
          studentInfo,
          selectedPackage,
          selectedSubject,
          cartSession,
          cartItem,
          userInfo,
          reservedSlot,
          isRecurring,
          selectedSlots,
          classCount,
          selectedLevel,
          level_id: level_id || selectedLevel?.level_id || null
        });
      } else {
        const errorData = await addToCartResponse.json().catch(() => ({}));
        console.error('Cart update failed:', addToCartResponse.status, errorData);
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to update booking cart');
      }
    } catch (error) {
      console.error('Error adding to cart:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    }
  };

  const handleCancelBooking = () => {
    setShowCancelModal(true);
  };

  const confirmCancelBooking = () => {
    setShowCancelModal(false);
    navigation.navigate('BrowsePrivateLessons');
  };

  const formatDate = (date) => {
    try {
      if (!date) return 'No date selected';
      
      let dateString;
      if (typeof date === 'string') {
        dateString = date;
      } else if (date.dateString) {
        // Handle date objects with dateString property
        dateString = date.dateString;
      } else if (date instanceof Date) {
        dateString = date.toISOString().split('T')[0]; // Get YYYY-MM-DD
      } else {
        dateString = String(date);
      }
      
      // Parse date string manually to avoid timezone issues
      const dateParts = dateString.split('T')[0].split('-'); // Handle both "2025-09-29" and "2025-09-29T00:00:00"
      if (dateParts.length === 3) {
        const year = parseInt(dateParts[0]);
        const month = parseInt(dateParts[1]) - 1; // JavaScript months are 0-indexed
        const day = parseInt(dateParts[2]);
        
        // Create date in local timezone to avoid UTC conversion
        const dateObj = new Date(year, month, day);
        
        const formatted = dateObj.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        });
        
        return formatted;
      } else {
        // Fallback for unexpected format
        const dateObj = new Date(dateString);
        return dateObj.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        });
      }
    } catch (error) {
      console.error('❌ Error formatting date:', error);
      return 'Invalid date';
    }
  };

  const formatTime = (time) => {
    try {
      if (!time) return 'No time selected';
      return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('Error formatting time:', error);
      return 'Invalid time';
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
              <Ionicons name="cart" size={20} color="#1e293b" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Review Booking</Text>
            </View>
            <TouchableOpacity onPress={handleCancelBooking} style={styles.cancelButton}>
              <Ionicons name="close" size={24} color="#1e293b" />
            </TouchableOpacity>
          </View>

          {/* Timer */}
          <View style={styles.timerContainer}>
            <Ionicons name="time" size={16} color="#1e293b" />
            <Text style={styles.timerText}>Cart expires in: {timeRemaining}</Text>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Lesson Summary */}
            <View style={styles.summaryCard}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Booking Summary</Text>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>Pending</Text>
                </View>
              </View>

              {/* Package Details */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionHeaderLeft}>
                    <Ionicons name="library" size={18} color={selectedPackage.tierColor} />
                    <Text style={styles.sectionTitle}>Package Details</Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => handleModifyBooking('package')}
                    style={styles.modifyButton}
                  >
                    <Text style={styles.modifyText}>Modify</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.packageInfo}>
                  <View style={styles.packageTier}>
                    <Ionicons 
                      name={selectedPackage.tier === 'Gold' ? 'star' : 'medal'} 
                      size={16} 
                      color={selectedPackage.tierColor || ACCENT_CYAN} 
                    />
                    <Text style={[styles.tierText, { color: selectedPackage.tierColor || ACCENT_CYAN }]}>
                      {selectedPackage.tier || 'Standard'} Package
                    </Text>
                  </View>
                  <Text style={styles.packageDetail}>
                    {selectedPackage.classCount || 1} Class{(selectedPackage.classCount || 1) > 1 ? 'es' : ''} • {selectedPackage.duration || 60} min each
                  </Text>
                  <Text style={styles.packageDetail}>Subject: {selectedSubject.name || 'General'}</Text>
                  <Text style={styles.packagePrice}>${(selectedPackage.price || 0).toFixed(2)}</Text>
                  {(selectedPackage.classCount || 1) > 1 && (
                    <Text style={styles.perClassNote}>
                      ${((selectedPackage.price || 0) / (selectedPackage.classCount || 1)).toFixed(2)} per class
                    </Text>
                  )}
                </View>
              </View>

              {/* Instructor Details */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionHeaderLeft}>
                    <Ionicons name="person" size={18} color="#1e293b" />
                    <Text style={styles.sectionTitle}>Instructor</Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => handleModifyBooking('instructor')}
                    style={styles.modifyButton}
                  >
                    <Text style={styles.modifyText}>Change</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.instructorInfo}>
                  <View style={styles.instructorHeader}>
                    <View style={styles.instructorAvatar}>
                      <Text style={styles.avatarText}>
                        {(instructor.full_name || instructor.name || 'Unknown').split(' ').map(n => n?.[0] || '').join('') || 'U'}
                      </Text>
                    </View>
                    <View style={styles.instructorDetails}>
                      <Text style={styles.instructorName}>{instructor.full_name || instructor.name || 'Unknown Instructor'}</Text>
                    </View>
                  </View>
                  <Text style={styles.instructorExperience}>
                    {instructor.experience_years || 0} years experience
                  </Text>
                </View>
              </View>

              {/* Date & Time */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionHeaderLeft}>
                    <Ionicons name="calendar" size={18} color="#1e293b" />
                    <Text style={styles.sectionTitle}>
                      {isRecurring ? 'Class Schedule' : 'Date & Time'}
                    </Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => handleModifyBooking('datetime')}
                    style={styles.modifyButton}
                  >
                    <Text style={styles.modifyText}>Change</Text>
                  </TouchableOpacity>
                </View>
                {isRecurring ? (
                  <View style={styles.multiClassSchedule}>
                    <Text style={styles.scheduleSubtitle}>
                      {selectedSlots.length} classes scheduled:
                    </Text>
                    {selectedSlots.map((slot, index) => (
                      <View key={slot.slotId || index} style={styles.classSlot}>
                        <View style={styles.classNumber}>
                          <Text style={styles.classNumberText}>{index + 1}</Text>
                        </View>
                        <View style={styles.classDetails}>
                          <Text style={styles.classDate}>{slot.displayDate}</Text>
                          <Text style={styles.classTime}>
                            {slot.time?.start_time && slot.time?.end_time 
                              ? `${slot.time.start_time} - ${slot.time.end_time}`
                              : slot.time?.display || 'Time TBD'
                            }
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.dateTimeInfo}>
                    <Text style={styles.dateText}>{formatDate(selectedDate)}</Text>
                    <Text style={styles.timeText}>{formatTime(selectedTime)}</Text>
                  </View>
                )}
              </View>

              {/* Student Information */}
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionHeaderLeft}>
                    <Ionicons name="school" size={18} color="#1e293b" />
                    <Text style={styles.sectionTitle}>Student Information</Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => handleModifyBooking('student')}
                    style={styles.modifyButton}
                  >
                    <Text style={styles.modifyText}>Edit</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.studentInfo}>
                  <Text style={styles.studentName}>{studentInfo.studentName || studentInfo.name || 'Student'}</Text>
                  <Text style={styles.studentDetail}>Age: {studentInfo.studentAge || studentInfo.age || 'Not specified'}</Text>
                  <Text style={styles.studentDetail}>Email: {studentInfo.studentEmail || studentInfo.email || 'Not provided'}</Text>
                  {studentInfo.specialRequests && (
                    <Text style={styles.studentDetail}>
                      Special Requests: {studentInfo.specialRequests}
                    </Text>
                  )}
                </View>
              </View>

              {/* Pricing Breakdown */}
              <View style={styles.pricingContainer}>
                <Text style={styles.pricingTitle}>Pricing Breakdown</Text>
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>
                    {selectedPackage.tier || 'Standard'} Package ({selectedPackage.classCount || 1} class{(selectedPackage.classCount || 1) > 1 ? 'es' : ''})
                  </Text>
                  <Text style={styles.pricingValue}>${(selectedPackage.price || 0).toFixed(2)}</Text>
                </View>
                <View style={styles.pricingRow}>
                  <Text style={styles.pricingLabel}>Taxes & Fees</Text>
                  <Text style={styles.pricingValue}>$0.00</Text>
                </View>
                <View style={[styles.pricingRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>${(selectedPackage.price || 0).toFixed(2)}</Text>
                </View>
              </View>
            </View>

            {/* Important Notes */}
            <View style={styles.notesCard}>
              <Text style={styles.notesTitle}>Important Notes</Text>
              <View style={styles.noteItem}>
                <Ionicons name="information-circle" size={16} color={ACCENT_CYAN} />
                <Text style={styles.noteText}>
                  Classes must be used within 6 months of purchase
                </Text>
              </View>
              <View style={styles.noteItem}>
                <Ionicons name="calendar" size={16} color={ACCENT_CYAN} />
                <Text style={styles.noteText}>
                  24-hour cancellation policy applies
                </Text>
              </View>
              <View style={styles.noteItem}>
                <Ionicons name="refresh" size={16} color={ACCENT_CYAN} />
                <Text style={styles.noteText}>
                  Unused classes can be rescheduled up to 2 times
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Proceed Button */}
          <View style={styles.proceedContainer}>
            <TouchableOpacity
              style={styles.proceedButton}
              onPress={handleProceedToPayment}
            >
              <Text style={styles.proceedButtonText}>
                Proceed to Payment • ${(selectedPackage.price || 0).toFixed(2)}
              </Text>
              <Ionicons name="arrow-forward" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>

          {/* Cancel Confirmation Modal */}
          <Modal
            visible={showCancelModal}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowCancelModal(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Ionicons name="warning" size={48} color={ACCENT_CYAN} />
                <Text style={styles.modalTitle}>Cancel Booking?</Text>
                <Text style={styles.modalText}>
                  Are you sure you want to cancel this booking? All entered information will be lost.
                </Text>
                <View style={styles.modalButtons}>
                  <TouchableOpacity
                    style={styles.modalCancelButton}
                    onPress={() => setShowCancelModal(false)}
                  >
                    <Text style={styles.modalCancelText}>Keep Booking</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalConfirmButton}
                    onPress={confirmCancelBooking}
                  >
                    <Text style={styles.modalConfirmText}>Yes, Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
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
    marginBottom: 8,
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
  cancelButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timerText: {
    color: '#1e293b',
    fontWeight: '600',
    fontSize: 14,
    marginLeft: 6,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
  },
  statusBadge: {
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionContainer: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginLeft: 8,
  },
  modifyButton: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  modifyText: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '600',
  },
  packageInfo: {
    paddingLeft: 26,
  },
  packageTier: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  tierText: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 6,
  },
  packageDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  packagePrice: {
    fontSize: 18,
    fontWeight: '700',
    color: BRAND_GREEN,
    marginTop: 4,
  },
  perClassNote: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 2,
  },
  instructorInfo: {
    paddingLeft: 26,
  },
  instructorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  instructorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },
  instructorDetails: {
    flex: 1,
  },
  instructorName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 2,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: 12,
    color: '#475569',
    marginLeft: 4,
  },
  instructorExperience: {
    fontSize: 13,
    color: '#475569',
  },
  dateTimeInfo: {
    paddingLeft: 26,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  timeText: {
    fontSize: 14,
    color: '#475569',
  },
  studentInfo: {
    paddingLeft: 26,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
  },
  studentDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 3,
  },
  pricingContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  pricingTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 12,
  },
  pricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pricingLabel: {
    fontSize: 14,
    color: '#475569',
  },
  pricingValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },
  totalRow: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '700',
    color: BRAND_GREEN,
  },
  notesCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  notesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 12,
  },
  noteItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  noteText: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 8,
    flex: 1,
    lineHeight: 18,
  },
  proceedContainer: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  proceedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND_GREEN,
    paddingVertical: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  proceedButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    maxWidth: 300,
    width: '100%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 8,
  },
  modalText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#0f172a',
    fontWeight: '600',
    fontSize: 14,
  },
  modalConfirmButton: {
    flex: 1,
    backgroundColor: '#ff4444',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalConfirmText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  errorText: {
    color: '#1e293b',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  errorButton: {
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 0,
  },
  errorButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 16,
  },
  multiClassSchedule: {
    marginTop: 4,
  },
  scheduleSubtitle: {
    color: '#475569',
    fontSize: 13,
    marginBottom: 12,
    fontWeight: '500',
  },
  classSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  classNumber: {
    backgroundColor: '#0284c7',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  classNumberText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  classDetails: {
    flex: 1,
  },
  classDate: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  classTime: {
    color: '#475569',
    fontSize: 12,
  },
});

export default CartScreen;
