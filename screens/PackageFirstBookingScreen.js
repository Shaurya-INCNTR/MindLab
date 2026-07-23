import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  FlatList, 
  ActivityIndicator,
  TextInput,
  Platform,
  Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const GOLD_COLOR = '#FFD700';
const BRONZE_COLOR = '#CD7F32';
const { width } = Dimensions.get('window');

/**
 * PackageFirstBookingScreen
 * 
 * New workflow where students can:
 * 1. Select a lesson type
 * 2. Select a package (with pricing)
 * 3. Select preferred day(s) and time(s)
 * 4. Make payment
 * 5. Admin assigns instructor later
 */
const PackageFirstBookingScreen = ({ navigation, route }) => {
  const { userInfo } = route.params || {};
  const { firstname, lastname, email, users_id } = userInfo || {};
  
  // Step tracking
  const [currentStep, setCurrentStep] = useState(1);
  const TOTAL_STEPS = 4;
  
  // Data states
  const [lessonTypes, setLessonTypes] = useState([]);
  const [packages, setPackages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [instructors, setInstructors] = useState([]);  // NEW: Available instructors for selected lesson type
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  // Selection states
  const [selectedLessonType, setSelectedLessonType] = useState(null);
  const [selectedInstructor, setSelectedInstructor] = useState(null);  // NEW: Selected instructor filter
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [preferredSchedule, setPreferredSchedule] = useState([]);
  const [specialRequests, setSpecialRequests] = useState('');
  // Curriculum levels for the chosen lesson type (e.g. Chess: Beginner..Elite)
  const [levels, setLevels] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [loadingLevels, setLoadingLevels] = useState(false);
  
  // Student info (for guest bookings)
  const [studentName, setStudentName] = useState(firstname && lastname ? `${firstname} ${lastname}` : '');
  const [studentEmail, setStudentEmail] = useState(email || '');
  const [studentAge, setStudentAge] = useState('');

  // Booking-for selection (mirrors StudentSelectionScreen so parents can pick a dependent)
  const [dependents, setDependents] = useState([]);
  const [bookingFor, setBookingFor] = useState('myself');
  const [selectedDependent, setSelectedDependent] = useState(null);

  const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const timeSlots = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
    '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
    '18:00', '18:30', '19:00', '19:30', '20:00'
  ];

  useEffect(() => {
    loadLessonTypes();
  }, []);

  // Fetch dependents for the logged-in parent so they can book on a child's behalf
  useEffect(() => {
    const fetchDependents = async () => {
      try {
        let userId = users_id;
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
  }, [users_id]);

  const handleBookingForChange = (value) => {
    setBookingFor(value);
    if (value === 'myself') {
      setSelectedDependent(null);
      setStudentName(firstname && lastname ? `${firstname} ${lastname}` : '');
      setStudentEmail(email || '');
      setStudentAge('');
    } else {
      const dep = dependents.find(d => d.dependent_id === value);
      if (dep) {
        setSelectedDependent(dep);
        setStudentName(`${dep.first_name} ${dep.last_name}`);
        setStudentAge(dep.age ? String(dep.age) : '');
        setStudentEmail(email || '');
      }
    }
  };

  useEffect(() => {
    if (selectedLessonType) {
      loadPackagesForLessonType(selectedLessonType.type_id);
      loadInstructorsForLessonType(selectedLessonType.type_id);  // NEW
      loadLevelsForLessonType(selectedLessonType.type_id);
    } else {
      setLevels([]);
      setSelectedLevel(null);
    }
  }, [selectedLessonType]);

  const loadLevelsForLessonType = async (lessonTypeId) => {
    try {
      setLoadingLevels(true);
      setSelectedLevel(null);
      const response = await fetch(buildApiUrl(`/lesson-types/${lessonTypeId}/levels`));
      if (response.ok) {
        const data = await response.json();
        const lvls = data.levels || [];
        setLevels(lvls);
        // Sticky default: try to pre-select student's last-used level for this subject
        if (lvls.length > 0 && users_id) {
          try {
            const depId = userInfo?.dependent_id;
            const q = `?type_id=${lessonTypeId}` + (depId ? `&dependent_id=${depId}` : '');
            const lastResp = await fetch(buildApiUrl(`/students/${users_id}/last-level${q}`));
            if (lastResp.ok) {
              const lastData = await lastResp.json();
              const match = lvls.find(l => l.level_id === lastData?.level_id);
              if (match) setSelectedLevel(match);
            }
          } catch (_) { /* sticky lookup is best-effort */ }
        }
      } else {
        setLevels([]);
      }
    } catch (error) {
      console.error('Error loading levels:', error);
      setLevels([]);
    } finally {
      setLoadingLevels(false);
    }
  };

  const loadLessonTypes = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setLessonTypes(data.lesson_types || []);
      }
    } catch (error) {
      console.error('Error loading lesson types:', error);
      WebCompatibleAlert.alert('Error', 'Failed to load lesson types');
    } finally {
      setLoading(false);
    }
  };

  // NEW: Load instructors for a lesson type
  const loadInstructorsForLessonType = async (lessonTypeId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructors-for-lesson-type/${lessonTypeId}`));
      if (response.ok) {
        const data = await response.json();
        // Filter out "Any Instructor" placeholder (id=27) since we already have a hardcoded chip for it,
        // and filter out instructors who don't have any packages for this lesson type
        const allInstructors = data.instructors || [];
        const filtered = allInstructors.filter(inst => {
          const instId = inst.instructor_id || inst.id;
          // Exclude the "Any Instructor" placeholder
          if (String(instId) === '27') return false;
          return true;
        });
        setInstructors(filtered);
        setSelectedInstructor(null);  // Reset instructor selection
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      setInstructors([]);
    }
  };

  const loadPackagesForLessonType = async (lessonTypeId) => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`/lesson-packages/${lessonTypeId}`));
      if (response.ok) {
        const data = await response.json();
        const pkgs = data.packages || [];
        setPackages(pkgs);
        
        // Extract unique categories (tier from API)
        const uniqueCategories = [...new Set(pkgs.map(p => p.tier || p.category_name))].filter(Boolean);
        setCategories(uniqueCategories);
        if (uniqueCategories.length > 0) {
          setSelectedCategory(uniqueCategories[0]);
        }
      }
    } catch (error) {
      console.error('Error loading packages:', error);
    } finally {
      setLoading(false);
    }
  };

  const togglePreferredSlot = (day, time) => {
    const existingIndex = preferredSchedule.findIndex(
      s => s.day === day && s.time === time
    );
    
    if (existingIndex >= 0) {
      setPreferredSchedule(prev => prev.filter((_, i) => i !== existingIndex));
    } else {
      // Limit to package class count
      const classCount = selectedPackage?.classes || selectedPackage?.class_count;
      if (selectedPackage && preferredSchedule.length >= classCount) {
        WebCompatibleAlert.alert(
          'Schedule Full',
          `You can only select up to ${classCount} time slots for this package.`
        );
        return;
      }
      setPreferredSchedule(prev => [...prev, { day, time }]);
    }
  };

  const isSlotSelected = (day, time) => {
    return preferredSchedule.some(s => s.day === day && s.time === time);
  };

  const handleProceedToPayment = async () => {
    if (!selectedPackage) {
      WebCompatibleAlert.alert('Error', 'Please select a package');
      return;
    }
    
    if (!studentName || !studentEmail) {
      WebCompatibleAlert.alert('Error', 'Please enter student name and email');
      return;
    }

    try {
      setSubmitting(true);
      
      // Create a booking cart session first
      const cartResponse = await fetch(buildApiUrl('/booking-cart'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: users_id || `guest_${Date.now()}`
        }),
      });

      if (!cartResponse.ok) {
        WebCompatibleAlert.alert('Error', 'Failed to create booking session');
        return;
      }

      const cartData = await cartResponse.json();
      
      // Prepare student info for payment screen
      const studentInfo = {
        users_id: users_id,
        name: studentName,
        email: studentEmail,
        age: studentAge ? parseInt(studentAge) : null,
        dependent_id: selectedDependent?.dependent_id || null,
        special_requests: specialRequests,
        preferred_schedule: preferredSchedule,
        preferred_instructor_id: selectedInstructor?.instructor_id || selectedInstructor?.id || selectedPackage?.instructor_id || null,  // NEW
        preferred_instructor_name: selectedInstructor ? 
          (selectedInstructor.name || selectedInstructor.full_name || `${selectedInstructor.first_name} ${selectedInstructor.last_name}`) : 
          (selectedPackage?.instructor_name || selectedPackage?.instructor_display_name || null)  // NEW
      };

      // Navigate to PaymentScreen
      navigation.navigate('Payment', {
        lessonType: selectedLessonType,
        selectedLevel: selectedLevel,
        level_id: selectedLevel?.level_id || null,
        selectedPackage: {
          ...selectedPackage,
          // Ensure consistent field names
          class_count: selectedPackage.classes || selectedPackage.class_count,
          duration_minutes: selectedPackage.duration || selectedPackage.duration_minutes,
          price: selectedPackage.price
        },
        studentInfo: studentInfo,
        userInfo: { users_id, firstname, lastname, email },
        cartSession: cartData,
        isPackagePurchase: true, // Flag to indicate this is a package purchase (no instructor yet)
        preferredSchedule: preferredSchedule,
        selectedCategory: selectedCategory,
        preferredInstructor: selectedInstructor  // NEW: Pass instructor info
      });
      
    } catch (error) {
      console.error('Error creating cart session:', error);
      WebCompatibleAlert.alert('Error', 'Failed to proceed to payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const getStepTitle = () => {
    switch (currentStep) {
      case 1: return 'Select Lesson Type';
      case 2: return 'Choose Package';
      case 3: return 'Preferred Schedule';
      case 4: return 'Student Info & Review';
      default: return '';
    }
  };

  const canProceed = () => {
    switch (currentStep) {
      case 1:
        if (!selectedLessonType) return false;
        // If this subject defines curriculum levels, a level must be picked
        if (levels.length > 0 && !selectedLevel) return false;
        return true;
      case 2: return selectedPackage !== null;
      case 3: return true; // Schedule is optional
      case 4: return studentName && studentEmail;
      default: return false;
    }
  };

  const getCategoryColor = (categoryName) => {
    const colors = {
      'Gold': { bg: 'rgba(255, 215, 0, 0.2)', border: 'rgba(255, 215, 0, 0.5)', text: '#FFD700' },
      'Bronze': { bg: 'rgba(205, 127, 50, 0.2)', border: 'rgba(205, 127, 50, 0.5)', text: '#CD7F32' },
      'Silver': { bg: 'rgba(192, 192, 192, 0.2)', border: 'rgba(192, 192, 192, 0.5)', text: '#C0C0C0' },
      'Platinum': { bg: 'rgba(229, 228, 226, 0.2)', border: 'rgba(229, 228, 226, 0.5)', text: '#E5E4E2' },
      'Diamond': { bg: 'rgba(185, 242, 255, 0.2)', border: 'rgba(185, 242, 255, 0.5)', text: '#B9F2FF' },
    };
    return colors[categoryName] || { bg: 'rgba(0, 212, 255, 0.2)', border: 'rgba(0, 212, 255, 0.5)', text: ACCENT_CYAN };
  };

  const renderStepIndicator = () => (
    <View style={styles.stepIndicator}>
      {[1, 2, 3, 4].map(step => (
        <View key={step} style={styles.stepContainer}>
          <View style={[
            styles.stepCircle,
            currentStep >= step && styles.stepCircleActive,
            currentStep === step && styles.stepCircleCurrent
          ]}>
            {currentStep > step ? (
              <Ionicons name="checkmark" size={16} color="#fff" />
            ) : (
              <Text style={[styles.stepNumber, currentStep >= step && styles.stepNumberActive]}>
                {step}
              </Text>
            )}
          </View>
          {step < 4 && (
            <View style={[styles.stepLine, currentStep > step && styles.stepLineActive]} />
          )}
        </View>
      ))}
    </View>
  );

  const renderStep1 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.sectionTitle}>Choose Your Subject</Text>
      <Text style={styles.sectionSubtitle}>
        Select the type of lesson you want to learn
      </Text>
      
      <ScrollView style={styles.optionsList} showsVerticalScrollIndicator={false}>
        {lessonTypes.map(type => (
          <TouchableOpacity
            key={type.type_id}
            style={[
              styles.lessonTypeCard,
              selectedLessonType?.type_id === type.type_id && styles.lessonTypeCardSelected
            ]}
            onPress={() => setSelectedLessonType(type)}
          >
            <View style={styles.lessonTypeIcon}>
              <Ionicons name={type.icon || 'school-outline'} size={28} color={ACCENT_CYAN} />
            </View>
            <View style={styles.lessonTypeInfo}>
              <Text style={styles.lessonTypeName}>{type.name}</Text>
              <Text style={styles.lessonTypeDesc} numberOfLines={2}>{type.description}</Text>
            </View>
            {selectedLessonType?.type_id === type.type_id && (
              <Ionicons name="checkmark-circle" size={24} color={ACCENT_CYAN} />
            )}
          </TouchableOpacity>
        ))}

        {/* Curriculum Level picker — only shown when the chosen subject defines levels */}
        {selectedLessonType && (loadingLevels || levels.length > 0) && (
          <View style={{
            marginTop: 18,
            backgroundColor: '#ffffff',
            borderRadius: 14,
            padding: 18,
            borderWidth: 1,
            borderColor: '#cbd5e1',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 6,
            elevation: 2,
          }}>
            <Text style={[styles.sectionTitle, { fontSize: 16, color: '#0f172a' }]}>Curriculum Level</Text>
            <Text style={[styles.sectionSubtitle, { color: '#475569', marginBottom: 10 }]}>Pick the level that matches the student</Text>
            {loadingLevels ? (
              <ActivityIndicator size="small" color={ACCENT_CYAN} style={{ marginVertical: 10 }} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
                {levels.map(lvl => {
                  const isSel = selectedLevel?.level_id === lvl.level_id;
                  return (
                    <TouchableOpacity
                      key={lvl.level_id}
                      onPress={() => setSelectedLevel(lvl)}
                      style={{
                        paddingVertical: 10,
                        paddingHorizontal: 16,
                        borderRadius: 999,
                        borderWidth: 2,
                        borderColor: isSel ? '#16a34a' : '#475569',
                        backgroundColor: isSel ? '#16a34a' : '#f8fafc',
                        marginRight: 10,
                        marginBottom: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                      }}
                    >
                      {isSel && <Ionicons name="checkmark-circle" size={16} color="#ffffff" style={{ marginRight: 6 }} />}
                      <Text style={{ fontWeight: '700', fontSize: 14, color: isSel ? '#ffffff' : '#0f172a' }}>{lvl.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            {selectedLevel?.description ? (
              <Text style={{ marginTop: 4, color: '#475569', fontSize: 13 }}>{selectedLevel.description}</Text>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );

  const renderStep2 = () => {
    // First filter by instructor to determine available categories
    const selectedInstId = selectedInstructor?.instructor_id || selectedInstructor?.id;
    let instructorPackages;
    if (selectedInstId) {
      instructorPackages = packages.filter(p => 
        p.instructor_id && String(p.instructor_id) === String(selectedInstId)
      );
    } else {
      instructorPackages = packages.filter(p => !p.instructor_id);
    }

    // Derive available categories from the instructor's packages only
    const availableCategories = [...new Set(instructorPackages.map(p => p.tier || p.category_name))].filter(Boolean);

    // If selected category is not available for this instructor, reset to first available
    const effectiveCategory = availableCategories.includes(selectedCategory) 
      ? selectedCategory 
      : (availableCategories.length > 0 ? availableCategories[0] : null);

    // Filter by category
    let filteredPackages = effectiveCategory
      ? instructorPackages.filter(p => (p.tier || p.category_name) === effectiveCategory)
      : instructorPackages;
    
    // Group packages by class count
    const packagesByCount = {};
    filteredPackages.forEach(pkg => {
      const classCount = pkg.classes || pkg.class_count;
      if (!packagesByCount[classCount]) {
        packagesByCount[classCount] = [];
      }
      packagesByCount[classCount].push(pkg);
    });

    return (
      <View style={styles.stepContent}>
        <Text style={styles.sectionTitle}>Select Your Package</Text>
        <Text style={styles.sectionSubtitle}>
          {selectedLessonType?.name} - Choose a package that fits your needs
          {selectedInstructor && ` (Instructor: ${selectedInstructor.full_name || selectedInstructor.name}, ID: ${selectedInstructor.instructor_id || selectedInstructor.id})`}
        </Text>
        <Text style={{color: '#888', fontSize: 12, marginBottom: 5}}>
          Showing {Object.values(packagesByCount).flat().length} package(s)
        </Text>
        
        {/* NEW: Instructor Filter */}
        {instructors.length > 0 && (
          <View style={styles.instructorFilter}>
            <Text style={styles.instructorFilterLabel}>Preferred Instructor (Optional):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.instructorTabs}>
              <TouchableOpacity
                style={[
                  styles.instructorTab,
                  !selectedInstructor && styles.instructorTabActive
                ]}
                onPress={() => setSelectedInstructor(null)}
              >
                <Ionicons name="people-outline" size={16} color={!selectedInstructor ? '#fff' : ACCENT_CYAN} />
                <Text style={[styles.instructorTabText, !selectedInstructor && styles.instructorTabTextActive]}>
                  Any Instructor
                </Text>
              </TouchableOpacity>
              {instructors.filter(inst => {
                // Only show instructors who actually have packages
                const instId = inst.instructor_id || inst.id;
                return packages.some(p => p.instructor_id && String(p.instructor_id) === String(instId));
              }).map(inst => {
                const instId = inst.instructor_id || inst.id;
                const instName = inst.name || inst.full_name || `${inst.first_name} ${inst.last_name}`;
                const selectedInstId = selectedInstructor?.instructor_id || selectedInstructor?.id;
                const isSelected = selectedInstId && String(selectedInstId) === String(instId);
                return (
                  <TouchableOpacity
                    key={instId}
                    style={[
                      styles.instructorTab,
                      isSelected && styles.instructorTabActive
                    ]}
                    onPress={() => setSelectedInstructor({...inst, instructor_id: instId})}
                  >
                    <Ionicons name="person" size={16} color={isSelected ? '#fff' : ACCENT_CYAN} />
                    <Text style={[styles.instructorTabText, isSelected && styles.instructorTabTextActive]}>
                      {instName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}
        
        {/* Category Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryTabs}>
          {availableCategories.map(cat => {
            const colors = getCategoryColor(cat);
            return (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.categoryTab,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                  effectiveCategory === cat && styles.categoryTabActive
                ]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text style={[styles.categoryTabText, { color: colors.text }]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        
        <ScrollView style={styles.packagesList} showsVerticalScrollIndicator={false}>
          {Object.keys(packagesByCount).length > 0 ? (
            Object.keys(packagesByCount).sort((a, b) => parseInt(a) - parseInt(b)).map(count => (
              <View key={count} style={styles.packageGroup}>
                <Text style={styles.packageGroupTitle}>{count} {parseInt(count) === 1 ? 'Class' : 'Classes'}</Text>
                <View style={styles.packageCards}>
                  {packagesByCount[count].map(pkg => (
                    <TouchableOpacity
                      key={pkg.package_id}
                      style={[
                        styles.packageCard,
                        selectedPackage?.package_id === pkg.package_id && styles.packageCardSelected
                      ]}
                      onPress={() => setSelectedPackage(pkg)}
                    >
                      <View style={styles.packageHeader}>
                        <Text style={styles.packageClassCount}>{pkg.classes || pkg.class_count}</Text>
                        <Text style={styles.packageClassLabel}>classes</Text>
                      </View>
                      {/* NEW: Show instructor name if instructor-specific */}
                      {pkg.instructor_id && (
                        <Text style={styles.packageInstructor}>
                          👤 {pkg.instructor_display_name || pkg.instructor_name}
                        </Text>
                      )}
                      <Text style={styles.packagePrice}>${pkg.price}</Text>
                      <Text style={styles.packageDuration}>{pkg.duration || pkg.duration_minutes} min each</Text>
                      <Text style={styles.packagePerClass}>
                        ${(pkg.price / (pkg.classes || pkg.class_count)).toFixed(2)}/class
                      </Text>
                      {selectedPackage?.package_id === pkg.package_id && (
                        <View style={styles.selectedBadge}>
                          <Ionicons name="checkmark" size={16} color="#fff" />
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))
          ) : selectedInstructor ? (
            <View style={styles.noPackagesContainer}>
              <Ionicons name="alert-circle-outline" size={48} color="#FF8C42" />
              <Text style={styles.noPackagesTitle}>No Packages Available</Text>
              <Text style={styles.noPackagesText}>
                {selectedInstructor.full_name || selectedInstructor.name} doesn't have any packages for this subject yet.
              </Text>
              <Text style={styles.noPackagesHint}>
                Please choose a different instructor above, or select "Any Instructor" to see all available packages.
              </Text>
            </View>
          ) : (
            <View style={styles.noPackagesContainer}>
              <Ionicons name="information-circle-outline" size={48} color="#0284c7" />
              <Text style={styles.noPackagesTitle}>No Packages Available</Text>
              <Text style={styles.noPackagesText}>
                There are no packages available for this subject yet.
              </Text>
              <Text style={styles.noPackagesHint}>
                Please contact support or check back later.
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  const renderStep3 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.sectionTitle}>Preferred Schedule</Text>
      <Text style={styles.sectionSubtitle}>
        Select up to {selectedPackage?.classes || selectedPackage?.class_count || 0} preferred time slots (optional)
      </Text>
      <Text style={styles.scheduleNote}>
        An instructor will be assigned based on availability. Selected times are preferences only.
      </Text>
      
      <View style={styles.selectedSlotsContainer}>
        <Text style={styles.selectedSlotsLabel}>
          Selected: {preferredSchedule.length} / {selectedPackage?.classes || selectedPackage?.class_count || 0}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {preferredSchedule.map((slot, index) => (
            <View key={index} style={styles.selectedSlotChip}>
              <Text style={styles.selectedSlotText}>{slot.day} {slot.time}</Text>
              <TouchableOpacity onPress={() => togglePreferredSlot(slot.day, slot.time)}>
                <Ionicons name="close-circle" size={18} color={ACCENT_CYAN} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      </View>
      
      <ScrollView style={styles.scheduleGrid} showsVerticalScrollIndicator={false}>
        {daysOfWeek.map(day => (
          <View key={day} style={styles.dayRow}>
            <Text style={styles.dayLabel}>{day}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.timeSlotsRow}>
              {timeSlots.map(time => (
                <TouchableOpacity
                  key={`${day}-${time}`}
                  style={[
                    styles.timeSlot,
                    isSlotSelected(day, time) && styles.timeSlotSelected
                  ]}
                  onPress={() => togglePreferredSlot(day, time)}
                >
                  <Text style={[
                    styles.timeSlotText,
                    isSlotSelected(day, time) && styles.timeSlotTextSelected
                  ]}>{time}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ))}
      </ScrollView>
    </View>
  );

  const renderStep4 = () => (
    <ScrollView
      style={styles.stepContent}
      contentContainerStyle={{ paddingBottom: 24 }}
      showsVerticalScrollIndicator={true}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.sectionTitle}>Review & Confirm</Text>
      
      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Lesson Type</Text>
          <Text style={styles.summaryValue}>{selectedLessonType?.name}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Package</Text>
          <Text style={styles.summaryValue}>
            {selectedPackage?.classes || selectedPackage?.class_count} Classes ({selectedCategory})
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Duration</Text>
          <Text style={styles.summaryValue}>{selectedPackage?.duration || selectedPackage?.duration_minutes} min/class</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Preferred Slots</Text>
          <Text style={styles.summaryValue}>{preferredSchedule.length} selected</Text>
        </View>
        <View style={[styles.summaryRow, styles.summaryTotal]}>
          <Text style={styles.summaryTotalLabel}>Total Price</Text>
          <Text style={styles.summaryTotalValue}>${selectedPackage?.price}</Text>
        </View>
      </View>
      
      {/* Student Info Form */}
      <View style={styles.formSection}>
        {dependents.length > 0 && (
          <View style={{ marginBottom: 16 }}>
            <Text style={styles.formSectionTitle}>Booking For</Text>
            <Text style={{ color: '#475569', fontSize: 13, marginBottom: 10 }}>Who is this lesson for?</Text>
            <TouchableOpacity
              style={[bookingForStyles.option, bookingFor === 'myself' && bookingForStyles.optionActive]}
              onPress={() => handleBookingForChange('myself')}
            >
              <View style={[bookingForStyles.radio, bookingFor === 'myself' && bookingForStyles.radioActive]}>
                {bookingFor === 'myself' && <View style={bookingForStyles.radioDot} />}
              </View>
              <Ionicons name="person" size={18} color={bookingFor === 'myself' ? '#166534' : '#475569'} style={{ marginHorizontal: 8 }} />
              <Text style={bookingForStyles.text}>Myself</Text>
            </TouchableOpacity>
            {dependents.map(dep => (
              <TouchableOpacity
                key={dep.dependent_id}
                style={[bookingForStyles.option, bookingFor === dep.dependent_id && bookingForStyles.optionActive]}
                onPress={() => handleBookingForChange(dep.dependent_id)}
              >
                <View style={[bookingForStyles.radio, bookingFor === dep.dependent_id && bookingForStyles.radioActive]}>
                  {bookingFor === dep.dependent_id && <View style={bookingForStyles.radioDot} />}
                </View>
                <Ionicons name="people" size={18} color={bookingFor === dep.dependent_id ? '#166534' : '#475569'} style={{ marginHorizontal: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={bookingForStyles.text}>{dep.first_name} {dep.last_name}</Text>
                  <Text style={{ color: '#64748b', fontSize: 12 }}>{dep.age ? `Age ${dep.age}  •  ` : ''}Dependent</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <Text style={styles.formSectionTitle}>Student Information</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Full Name *</Text>
          <TextInput
            style={styles.textInput}
            value={studentName}
            onChangeText={setStudentName}
            placeholder="Enter student name"
            placeholderTextColor="rgba(255,255,255,0.5)"
          />
        </View>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Email *</Text>
          <TextInput
            style={styles.textInput}
            value={studentEmail}
            onChangeText={setStudentEmail}
            placeholder="Enter email address"
            placeholderTextColor="rgba(255,255,255,0.5)"
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Age (optional)</Text>
          <TextInput
            style={styles.textInput}
            value={studentAge}
            onChangeText={setStudentAge}
            placeholder="Enter age"
            placeholderTextColor="rgba(255,255,255,0.5)"
            keyboardType="numeric"
          />
        </View>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Special Requests (optional)</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            value={specialRequests}
            onChangeText={setSpecialRequests}
            placeholder="Any special requests or notes..."
            placeholderTextColor="rgba(255,255,255,0.5)"
            multiline
            numberOfLines={3}
          />
        </View>
      </View>
      
      <View style={styles.infoNote}>
        <Ionicons name="information-circle-outline" size={20} color={ACCENT_CYAN} />
        <Text style={styles.infoNoteText}>
          An instructor will be assigned to your lessons based on availability. 
          You will be notified once the assignment is complete.
        </Text>
      </View>
    </ScrollView>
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
            <TouchableOpacity 
              onPress={() => currentStep > 1 ? setCurrentStep(currentStep - 1) : navigation.goBack()} 
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="cube-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Package Booking</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Step Indicator */}
          {renderStepIndicator()}
          
          {/* Step Title */}
          <View style={styles.stepTitleContainer}>
            <Text style={styles.stepTitle}>{getStepTitle()}</Text>
          </View>

          {/* Step Content */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          ) : (
            <>
              {currentStep === 1 && renderStep1()}
              {currentStep === 2 && renderStep2()}
              {currentStep === 3 && renderStep3()}
              {currentStep === 4 && renderStep4()}
            </>
          )}

          {/* Navigation Buttons */}
          <View style={styles.navigationButtons}>
            {currentStep > 1 && (
              <TouchableOpacity
                style={styles.prevButton}
                onPress={() => setCurrentStep(currentStep - 1)}
              >
                <Ionicons name="arrow-back" size={20} color="#fff" />
                <Text style={styles.prevButtonText}>Back</Text>
              </TouchableOpacity>
            )}
            
            <TouchableOpacity
              style={[
                styles.nextButton,
                !canProceed() && styles.nextButtonDisabled,
                currentStep === 1 && { flex: 1 }
              ]}
              onPress={() => {
                if (currentStep < TOTAL_STEPS) {
                  setCurrentStep(currentStep + 1);
                } else {
                  handleProceedToPayment();
                }
              }}
              disabled={!canProceed() || submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Text style={styles.nextButtonText}>
                    {currentStep === TOTAL_STEPS ? 'Proceed to Payment' : 'Next'}
                  </Text>
                  {currentStep < TOTAL_STEPS && (
                    <Ionicons name="arrow-forward" size={20} color="#fff" />
                  )}
                </>
              )}
            </TouchableOpacity>
          </View>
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
    paddingTop: Platform.OS === 'ios' ? 10 : 45,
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
  },
  headerRight: {
    width: 36,
  },
  
  // Step Indicator
  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingVertical: 16,
  },
  stepContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  stepCircleActive: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  stepCircleCurrent: {
    borderWidth: 3,
    borderColor: ACCENT_CYAN,
  },
  stepNumber: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  stepNumberActive: {
    color: '#fff',
  },
  stepLine: {
    width: 40,
    height: 3,
    backgroundColor: '#cbd5e1',
    marginHorizontal: 4,
  },
  stepLineActive: {
    backgroundColor: ACCENT_CYAN,
  },
  
  // Step Title
  stepTitleContainer: {
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  
  // Step Content
  stepContent: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 16,
  },
  
  // Lesson Type Cards
  optionsList: {
    flex: 1,
  },
  lessonTypeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  lessonTypeCardSelected: {
    borderColor: ACCENT_CYAN,
    backgroundColor: '#e0f2fe',
  },
  lessonTypeIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e0f2fe',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonTypeInfo: {
    flex: 1,
  },
  lessonTypeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  lessonTypeDesc: {
    fontSize: 13,
    color: '#475569',
  },
  
  // Instructor Filter (NEW)
  instructorFilter: {
    marginBottom: 16,
  },
  instructorFilterLabel: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 8,
  },
  instructorTabs: {
    maxHeight: 50,
  },
  instructorTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#bae6fd',
    backgroundColor: '#ffffff',
    gap: 6,
  },
  instructorTabActive: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  instructorTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: ACCENT_CYAN,
  },
  instructorTabTextActive: {
    color: '#fff',
  },
  
  // Category Tabs
  categoryTabs: {
    marginBottom: 16,
    maxHeight: 50,
  },
  categoryTab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
  },
  categoryTabActive: {
    borderWidth: 2,
  },
  categoryTabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  
  // Package Cards
  packagesList: {
    flex: 1,
  },
  packageGroup: {
    marginBottom: 20,
  },
  packageGroupTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  packageCards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  packageCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    minWidth: 120,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  packageCardSelected: {
    borderColor: ACCENT_CYAN,
    borderWidth: 2,
    backgroundColor: '#e0f2fe',
  },
  packageHeader: {
    alignItems: 'center',
    marginBottom: 8,
  },
  packageClassCount: {
    fontSize: 28,
    fontWeight: '700',
    color: ACCENT_CYAN,
  },
  packageClassLabel: {
    fontSize: 12,
    color: '#475569',
  },
  packageInstructor: {
    fontSize: 12,
    color: ACCENT_CYAN,
    marginVertical: 4,
    fontWeight: '500',
  },
  noPackagesContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#fff7ed',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fed7aa',
    marginVertical: 16,
    marginHorizontal: 16,
  },
  noPackagesTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#c2410c',
    marginTop: 12,
    marginBottom: 8,
  },
  noPackagesText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 8,
  },
  noPackagesHint: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  packagePrice: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  packageDuration: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 4,
  },
  packagePerClass: {
    fontSize: 11,
    color: BRAND_GREEN,
    fontWeight: '600',
  },
  selectedBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ACCENT_CYAN,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Schedule Selection
  scheduleNote: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 12,
    fontStyle: 'italic',
  },
  selectedSlotsContainer: {
    marginBottom: 16,
  },
  selectedSlotsLabel: {
    fontSize: 14,
    color: ACCENT_CYAN,
    fontWeight: '600',
    marginBottom: 8,
  },
  selectedSlotChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0f2fe',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  selectedSlotText: {
    color: '#0c4a6e',
    fontSize: 12,
    fontWeight: '600',
    marginRight: 6,
  },
  scheduleGrid: {
    flex: 1,
  },
  dayRow: {
    marginBottom: 12,
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  timeSlotsRow: {
    flexDirection: 'row',
  },
  timeSlot: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  timeSlotSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  timeSlotText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '600',
  },
  timeSlotTextSelected: {
    color: '#ffffff',
  },
  
  // Summary Card
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  summaryTotal: {
    borderBottomWidth: 0,
    paddingTop: 12,
    marginTop: 4,
  },
  summaryTotalLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  summaryTotalValue: {
    fontSize: 24,
    fontWeight: '700',
    color: BRAND_GREEN,
  },
  
  // Form Section
  formSection: {
    marginBottom: 16,
  },
  formSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  
  // Info Note
  infoNote: {
    flexDirection: 'row',
    backgroundColor: '#e0f2fe',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  infoNoteText: {
    flex: 1,
    fontSize: 13,
    color: '#0c4a6e',
    marginLeft: 10,
    lineHeight: 18,
  },
  
  // Navigation Buttons
  navigationButtons: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  prevButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  prevButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  nextButtonDisabled: {
    backgroundColor: '#bae6fd',
  },
  nextButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  
  // Loading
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
});

const bookingForStyles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  optionActive: {
    borderColor: '#7AC143',
    backgroundColor: '#ecfccb',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: '#7AC143' },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#7AC143',
  },
  text: { color: '#0f172a', fontSize: 15, fontWeight: '600' },
});

export default PackageFirstBookingScreen;
