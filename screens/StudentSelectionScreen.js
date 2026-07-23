import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const StudentSelectionScreen = ({ route, navigation }) => {
  const { 
    lessonType, 
    lesson, 
    instructor, 
    selectedPackage,
    selectedSubject,
    selectedDate, 
    selectedTime, 
    selectedTimeSlot,
    selectedDayOfWeek,
    isRecurring,
    selectedSlots,
    classCount,
    userInfo,
    cartSession,
    reservedSlot
  } = route.params || {};
  const lessonInfo = lessonType || lesson; // Handle both parameter names
  

  const [studentName, setStudentName] = useState('');
  const [studentAge, setStudentAge] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [isNewStudent, setIsNewStudent] = useState(true);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Dependent picker state
  const [dependents, setDependents] = useState([]);
  const [bookingFor, setBookingFor] = useState('myself'); // 'myself' or dependent_id
  const [selectedDependent, setSelectedDependent] = useState(null);

  useEffect(() => {
    loadUserData();
  }, []);

  // Fetch dependents for the logged-in parent
  useEffect(() => {
    const fetchDependents = async () => {
      try {
        let userId = userInfo?.users_id;
        if (!userId) {
          const stored = await AsyncStorage.getItem('userInfo');
          if (stored) userId = JSON.parse(stored).users_id;
        }
        if (!userId) return;
        const response = await fetch(buildApiUrl(`/dependents/${userId}`));
        const data = await response.json();
        if (response.ok && data.dependents && data.dependents.length > 0) {
          setDependents(data.dependents);
        }
      } catch (error) {
        console.warn('Could not fetch dependents:', error);
      }
    };
    fetchDependents();
  }, [userInfo]);

  // When bookingFor changes, auto-fill form fields
  const handleBookingForChange = (value) => {
    setBookingFor(value);
    if (value === 'myself') {
      setSelectedDependent(null);
      // Restore user's own info
      if (userData) {
        const uName = `${userData.firstName || userData.first_name || userData.firstname || ''} ${userData.lastName || userData.last_name || userData.lastname || ''}`.trim();
        setStudentName(uName);
        setStudentEmail(userData.email || '');
        setStudentAge('');
      }
    } else {
      const dep = dependents.find(d => d.dependent_id === value);
      if (dep) {
        setSelectedDependent(dep);
        setStudentName(`${dep.first_name} ${dep.last_name}`);
        setStudentAge(dep.age ? dep.age.toString() : '');
        // Use parent's email for the dependent
        setStudentEmail(userData?.email || userInfo?.email || '');
      }
    }
  };

  const loadUserData = async () => {
    try {
      // Use passed userInfo if available, otherwise load from AsyncStorage
      let user = userInfo;
      
      if (!user) {
        const storedUserInfo = await AsyncStorage.getItem('userInfo');
        if (storedUserInfo) {
          user = JSON.parse(storedUserInfo);
        }
      }
      
      // Try to load previously entered student form data
      let lastStudentData = null;
      try {
        const storedStudentData = await AsyncStorage.getItem('lastStudentFormData');
        if (storedStudentData) {
          lastStudentData = JSON.parse(storedStudentData);
          // console.log(('Loaded previous student form data:', lastStudentData);
        }
      } catch (error) {
        console.warn('Could not load previous student form data:', error);
      }
      
      if (user) {
        setUserData(user);
        
        // Priority for pre-population:
        // 1. Previously entered student form data (from last booking attempt)
        // 2. User account information
        
        if (lastStudentData) {
          // Pre-fill with last entered student information
          setStudentName(lastStudentData.name || '');
          setStudentEmail(lastStudentData.email || '');
          setStudentAge(lastStudentData.age ? lastStudentData.age.toString() : '');
          setSpecialRequests(lastStudentData.specialRequests || '');
          // console.log(('Pre-populated form with previous student data');
        } else {
          // Fall back to user account information
          if (user.firstName || user.first_name || user.firstname) {
            setStudentName(`${user.firstName || user.first_name || user.firstname || ''} ${user.lastName || user.last_name || user.lastname || ''}`.trim());
          }
          if (user.email) {
            setStudentEmail(user.email);
          }
          // console.log(('Pre-populated form with user account data');
        }
      } else if (lastStudentData) {
        // Even without user account, pre-fill with last student data
        setStudentName(lastStudentData.name || '');
        setStudentEmail(lastStudentData.email || '');
        setStudentAge(lastStudentData.age ? lastStudentData.age.toString() : '');
        setSpecialRequests(lastStudentData.specialRequests || '');
        // console.log(('Pre-populated form with previous student data (no user account)');
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Helper function to format date safely without timezone issues
  const formatDateSafe = (date) => {
    try {
      if (!date) return 'TBD';
      
      let dateString;
      if (typeof date === 'string') {
        dateString = date;
      } else if (date.dateString) {
        dateString = date.dateString;
      } else if (date instanceof Date) {
        dateString = date.toISOString().split('T')[0];
      } else {
        dateString = String(date);
      }
      
      // Parse date manually to avoid timezone shifts
      const dateParts = dateString.split('T')[0].split('-');
      if (dateParts.length === 3) {
        const year = parseInt(dateParts[0]);
        const month = parseInt(dateParts[1]) - 1; // JavaScript months are 0-indexed
        const day = parseInt(dateParts[2]);
        
        // Create date in local timezone
        const dateObj = new Date(year, month, day);
        
        return dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        });
      } else {
        // Fallback
        const dateObj = new Date(dateString);
        return dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric'
        });
      }
    } catch (error) {
      console.error('Error formatting date safely:', error);
      return 'Invalid date';
    }
  };

  const validateForm = () => {
    if (!studentName.trim()) {
      Alert.alert('Missing Information', 'Please enter the student name');
      return false;
    }
    
    if (!studentAge.trim()) {
      Alert.alert('Missing Information', 'Please enter the student age');
      return false;
    }
    
    const age = parseInt(studentAge);
    if (isNaN(age) || age < 1 || age > 120) {
      Alert.alert('Invalid Age', 'Please enter a valid age between 1 and 120');
      return false;
    }
    
    if (!studentEmail.trim()) {
      Alert.alert('Missing Information', 'Please enter the student email');
      return false;
    }
    
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(studentEmail.trim())) {
      Alert.alert('Invalid Email', 'Please enter a valid email address');
      return false;
    }

    // Check age restrictions if applicable
    if (lessonInfo.has_age_restriction) {
      const minAge = lessonInfo.min_age || 0;
      const maxAge = lessonInfo.max_age || 999;
      
      if (age < minAge || age > maxAge) {
        Alert.alert(
          'Age Restriction', 
          `This lesson is for ages ${minAge}-${maxAge}. The student must be within this age range.`
        );
        return false;
      }
    }
    
    return true;
  };

  const handleContinue = async () => {
    if (!validateForm()) return;
    
    const studentInfo = {
      name: studentName.trim(),
      age: parseInt(studentAge),
      email: studentEmail.trim().toLowerCase(),
      specialRequests: specialRequests.trim(),
      dependent_id: selectedDependent ? selectedDependent.dependent_id : null,
      is_dependent: !!selectedDependent
    };

    // Store student form data for future pre-population
    try {
      await AsyncStorage.setItem('lastStudentFormData', JSON.stringify(studentInfo));
      // console.log(('Stored student form data for pre-population');
    } catch (error) {
      console.error('Error storing student form data:', error);
    }
    
    navigation.navigate('Cart', { 
      lessonType: lessonInfo,
      lesson: lessonInfo, 
      instructor, 
      selectedPackage,
      selectedSubject,
      selectedDate,
      selectedTime,
      selectedTimeSlot,
      selectedDayOfWeek,
      isRecurring,
      selectedSlots,
      classCount,
      studentInfo,
      userInfo,
      cartSession,
      reservedSlot // Pass through reservation info
    });
  };

  const calculateTotalPrice = () => {
    if (selectedPackage && selectedPackage.price != null) {
      return parseFloat(selectedPackage.price).toFixed(2);
    }
    const hourlyRate = parseFloat(instructor.hourly_rate);
    const duration = parseFloat(lessonInfo.duration || 1);
    return (hourlyRate * duration).toFixed(2);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradientBackground}>
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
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
              <Text style={styles.headerText}>Student Information</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Student Details</Text>
            <Text style={styles.subtitle}>Enter information for the student taking this lesson</Text>
          </View>

          {/* Progress Indicator */}
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <View style={[styles.progressStep, styles.completedStep]}>
                <Text style={styles.stepNumber}>1</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={[styles.progressStep, styles.completedStep]}>
                <Text style={styles.stepNumber}>2</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={[styles.progressStep, styles.completedStep]}>
                <Text style={styles.stepNumber}>3</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={[styles.progressStep, styles.currentStep]}>
                <Text style={styles.stepNumber}>4</Text>
              </View>
            </View>
            <View style={styles.progressLabels}>
              <Text style={styles.progressLabel}>Lesson</Text>
              <Text style={styles.progressLabel}>Instructor</Text>
              <Text style={styles.progressLabel}>Schedule</Text>
              <Text style={[styles.progressLabel, styles.currentLabel]}>Student</Text>
            </View>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Booking Summary */}
            <View style={styles.bookingSummary}>
              <Text style={styles.summaryTitle}>Booking Summary</Text>
              <View style={styles.summaryDetails}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Lesson:</Text>
                  <Text style={styles.summaryValue}>{lessonInfo.name}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Instructor:</Text>
                  <Text style={styles.summaryValue}>{instructor?.full_name}</Text>
                </View>
                {selectedPackage && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Package:</Text>
                    <Text style={styles.summaryValue}>
                      {selectedPackage.classCount} {selectedPackage.classCount === 1 ? 'Class' : 'Classes'} - {selectedSubject?.name}
                    </Text>
                  </View>
                )}
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    {isRecurring ? 'Schedule:' : 'Date & Time:'}
                  </Text>
                  <Text style={styles.summaryValue}>
                    {isRecurring && selectedSlots && selectedSlots.length > 0
                      ? `${selectedSlots.length} classes scheduled`
                      : isRecurring 
                        ? `${selectedDayOfWeek !== undefined && ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][selectedDayOfWeek] || 'Day TBD'} at ${selectedTime || 'Time TBD'}`
                        : selectedDate && selectedTime
                          ? `${formatDateSafe(selectedDate)} at ${selectedTime}`
                          : selectedDate
                          ? `${formatDateSafe(selectedDate)} - Time TBD`
                          : 'Date & Time TBD'
                    }
                  </Text>
                </View>
                
                {/* Detailed Schedule Display for Recurring Bookings */}
                {isRecurring && selectedSlots && selectedSlots.length > 0 && (
                  <View style={styles.scheduleDetailsContainer}>
                    <Text style={styles.scheduleDetailsTitle}>Class Schedule:</Text>
                    {selectedSlots.map((slot, index) => (
                      <View key={slot.slotId || index} style={styles.scheduleItem}>
                        <Text style={styles.scheduleDate}>{slot.displayDate}</Text>
                        <Text style={styles.scheduleTime}>
                          {slot.time?.display || `${slot.time?.start_time} - ${slot.time?.end_time}`}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
                
                <View style={[styles.summaryRow, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total:</Text>
                  <Text style={styles.totalValue}>${calculateTotalPrice()}</Text>
                </View>
              </View>
            </View>

            {/* Booking For Picker - only show if parent has dependents */}
            {dependents.length > 0 && (
              <View style={styles.formContainer}>
                <Text style={styles.formTitle}>Booking For</Text>
                <Text style={{ color: '#475569', fontSize: 13, marginBottom: 12 }}>
                  Who is this lesson for?
                </Text>
                <TouchableOpacity
                  style={[styles.bookingForOption, bookingFor === 'myself' && styles.bookingForOptionActive]}
                  onPress={() => handleBookingForChange('myself')}
                >
                  <View style={[styles.bookingForRadio, bookingFor === 'myself' && styles.bookingForRadioActive]}>
                    {bookingFor === 'myself' && <View style={styles.bookingForRadioDot} />}
                  </View>
                  <Ionicons name="person" size={18} color={bookingFor === 'myself' ? '#166534' : '#475569'} />
                  <Text style={[styles.bookingForText, bookingFor === 'myself' && styles.bookingForTextActive]}>
                    Myself
                  </Text>
                </TouchableOpacity>
                {dependents.map(dep => (
                  <TouchableOpacity
                    key={dep.dependent_id}
                    style={[styles.bookingForOption, bookingFor === dep.dependent_id && styles.bookingForOptionActive]}
                    onPress={() => handleBookingForChange(dep.dependent_id)}
                  >
                    <View style={[styles.bookingForRadio, bookingFor === dep.dependent_id && styles.bookingForRadioActive]}>
                      {bookingFor === dep.dependent_id && <View style={styles.bookingForRadioDot} />}
                    </View>
                    <Ionicons name="people" size={18} color={bookingFor === dep.dependent_id ? '#166534' : '#475569'} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.bookingForText, bookingFor === dep.dependent_id && styles.bookingForTextActive]}>
                        {dep.first_name} {dep.last_name}
                      </Text>
                      <Text style={{ color: '#475569', fontSize: 12 }}>Age {dep.age}  •  Dependent</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Student Information Form */}
            <View style={styles.formContainer}>
              <Text style={styles.formTitle}>Student Information</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Full Name *</Text>
                <TextInput
                  style={styles.textInput}
                  value={studentName}
                  onChangeText={setStudentName}
                  placeholder="Enter student's full name"
                  placeholderTextColor="#94a3b8"
                  autoCapitalize="words"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Age *</Text>
                <TextInput
                  style={styles.textInput}
                  value={studentAge}
                  onChangeText={setStudentAge}
                  placeholder="Enter student's age"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={3}
                />
                {lessonInfo.has_age_restriction && (
                  <Text style={styles.ageRestriction}>
                    This lesson is for ages {lessonInfo.min_age || 0}-{lessonInfo.max_age || '∞'}
                  </Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email Address *</Text>
                <TextInput
                  style={styles.textInput}
                  value={studentEmail}
                  onChangeText={setStudentEmail}
                  placeholder="Enter email address"
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.inputHint}>
                  We'll send lesson confirmations and updates to this email
                </Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Special Requests (Optional)</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  value={specialRequests}
                  onChangeText={setSpecialRequests}
                  placeholder="Any special accommodations, learning preferences, or requests..."
                  placeholderTextColor="#94a3b8"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>
            </View>

            {/* Information Box */}
            <View style={styles.infoBox}>
              <Ionicons name="information-circle" size={24} color={ACCENT_CYAN} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoTitle}>Privacy & Safety</Text>
                <Text style={styles.infoText}>
                  Student information is kept confidential and used only for lesson coordination. 
                  We follow strict privacy guidelines to protect personal data.
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Continue Button */}
          <View style={styles.continueContainer}>
            <TouchableOpacity
              style={styles.continueButton}
              onPress={handleContinue}
            >
              <Text style={styles.continueButtonText}>Continue to Cart</Text>
              <Ionicons name="arrow-forward" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  bookingForOption: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 12, borderRadius: 10, marginBottom: 8,
    borderWidth: 1, borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  bookingForOptionActive: {
    borderColor: '#7AC143', backgroundColor: '#ecfccb',
  },
  bookingForRadio: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: '#94a3b8',
    alignItems: 'center', justifyContent: 'center',
  },
  bookingForRadioActive: { borderColor: '#7AC143' },
  bookingForRadioDot: {
    width: 10, height: 10, borderRadius: 5, backgroundColor: '#7AC143',
  },
  bookingForText: { color: '#0f172a', fontSize: 15 },
  bookingForTextActive: { color: '#0f172a', fontWeight: '700' },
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
    borderColor: '#cbd5e1',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    color: '#0f172a',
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
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 20,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginTop: 4,
  },
  progressContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  progressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  progressStep: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  completedStep: {
    backgroundColor: BRAND_GREEN,
    borderColor: BRAND_GREEN,
  },
  currentStep: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  stepNumber: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#cbd5e1',
    marginHorizontal: 8,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  progressLabel: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
  },
  currentLabel: {
    color: '#0f172a',
    fontWeight: '700',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  bookingSummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  summaryDetails: {
    marginTop: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
    flex: 1,
  },
  summaryValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  totalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  totalLabel: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '700',
  },
  totalValue: {
    fontSize: 18,
    color: BRAND_GREEN,
    fontWeight: '700',
  },
  scheduleDetailsContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  scheduleDetailsTitle: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    marginBottom: 8,
  },
  scheduleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  scheduleDate: {
    fontSize: 12,
    color: '#1e293b',
    fontWeight: '500',
  },
  scheduleTime: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '400',
  },
  moreClassesText: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 4,
  },
  formContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: 14,
  },
  inputHint: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 6,
    fontStyle: 'italic',
  },
  ageRestriction: {
    fontSize: 12,
    color: ACCENT_CYAN,
    marginTop: 6,
    fontWeight: '600',
  },
  infoBox: {
    backgroundColor: '#e0f2fe',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  infoTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  infoText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  continueContainer: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
});

export default StudentSelectionScreen;
