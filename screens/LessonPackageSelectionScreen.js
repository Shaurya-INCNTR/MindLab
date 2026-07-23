import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  Alert,
  Dimensions,
  Modal,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen light theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const GOLD_COLOR = '#FFD700';
const BRONZE_COLOR = '#CD7F32';
const { width } = Dimensions.get('window');

const LessonPackageSelectionScreen = ({ route, navigation }) => {
  const { lessonType, lesson, instructor, selectedDate, selectedTime, selectedTimeSlot, studentInfo, userInfo, isAdminBooking, isWeeklyRecurring, selectedLevel: initialLevel = null, level_id: initialLevelId = null } = route.params || {};
  const lessonInfo = lessonType || lesson; // Handle both parameter names
  
  // Debug logging
  // console.log(('LessonPackageSelectionScreen params:', route.params);
  // console.log(('lessonType:', lessonType);
  // console.log(('lesson:', lesson);
  // console.log(('lessonInfo:', lessonInfo);
  // console.log(('isAdminBooking:', isAdminBooking);
  // console.log(('instructor:', instructor);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [levels, setLevels] = useState([]);
  const [loadingLevels, setLoadingLevels] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState(initialLevel);
  const level_id = selectedLevel?.level_id || initialLevelId || null;
  const [availabilitySummary, setAvailabilitySummary] = useState(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [packages, setPackages] = useState([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [subjectName, setSubjectName] = useState('');

  // Weekly recurring state
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(null);
  const [selectedWeeklyTime, setSelectedWeeklyTime] = useState(null);
  const [weeklyStartDate, setWeeklyStartDate] = useState('');
  const [weeklyEndDate, setWeeklyEndDate] = useState('');
  const [showWeeklyDatePicker, setShowWeeklyDatePicker] = useState(false);
  const [weeklyPickerMonth, setWeeklyPickerMonth] = useState(new Date());

  const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const TIME_SLOTS = [
    '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
    '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
    '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'
  ];

  // Date helper functions for weekly date picker
  const formatDateStr = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Parse 'YYYY-MM-DD' string to local Date (avoids UTC timezone shift bug)
  const parseLocalDate = (dateStr) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const getMonthName = (date) => date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // Map day name to JS weekday number (Sunday=0 ... Saturday=6)
  const dayNameToJSDay = (dayName) => {
    const map = { 'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6 };
    return map[dayName] ?? -1;
  };

  // Find first occurrence of selectedDay on or after a given date
  const getFirstClassDate = (startDateStr, dayOfWeek) => {
    if (!startDateStr || !dayOfWeek) return parseLocalDate(startDateStr);
    const date = parseLocalDate(startDateStr);
    const targetDay = dayNameToJSDay(dayOfWeek);
    if (targetDay < 0) return date;
    const currentDay = date.getDay();
    let daysToAdd = targetDay - currentDay;
    if (daysToAdd < 0) daysToAdd += 7;
    date.setDate(date.getDate() + daysToAdd);
    return date;
  };

  // Calculate end date: firstClassDate + (classCount - 1) * 7
  const calculateWeeklyEndDate = (startDateStr, dayOfWeek, classCount) => {
    if (!startDateStr) return '';
    const firstClass = getFirstClassDate(startDateStr, dayOfWeek);
    if (classCount > 1) {
      const end = new Date(firstClass.getTime());
      end.setDate(end.getDate() + ((classCount - 1) * 7));
      return formatDateStr(end);
    }
    return formatDateStr(firstClass);
  };

  const handleWeeklyDateSelect = (day) => {
    const selectedDate = new Date(weeklyPickerMonth.getFullYear(), weeklyPickerMonth.getMonth(), day);
    const formattedDate = formatDateStr(selectedDate);
    setWeeklyStartDate(formattedDate);
    // End date is recalculated by the useEffect below
    setShowWeeklyDatePicker(false);
  };

  // Recalculate end date when package, start date, or day of week changes
  useEffect(() => {
    if (isWeeklyRecurring && weeklyStartDate && selectedPackage) {
      const classCount = selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1;
      const endDate = calculateWeeklyEndDate(weeklyStartDate, selectedDayOfWeek, classCount);
      setWeeklyEndDate(endDate);
    }
  }, [selectedPackage, weeklyStartDate, selectedDayOfWeek]);

  // Filter subjects based on the selected lesson type  
  const getAllSubjects = () => [
    { name: 'Math', icon: 'calculator-outline', description: 'Algebra, Geometry, Calculus & more' },
    { name: 'Coding', icon: 'code-slash-outline', description: 'Python, JavaScript, Web Development' },
    { name: 'Video', icon: 'videocam-outline', description: 'Video editing, production & storytelling' },
    { name: 'Chess', icon: 'game-controller-outline', description: 'Strategy, tactics & tournament prep' },
    { name: 'AI', icon: 'bulb-outline', description: 'Artificial Intelligence & Machine Learning' }
  ];

  // Extract unique subjects from loaded packages
  const getAvailableSubjects = () => {
    if (!packages || packages.length === 0) {
      return getAllSubjects(); // Fallback to all subjects if no packages loaded
    }
    
    // Extract unique subjects from packages
    const uniqueSubjects = new Map();
    packages.forEach(pkg => {
      const subjectName = pkg.subject || pkg.subject_name;
      if (subjectName && !uniqueSubjects.has(subjectName)) {
        // Try to find full subject info from getAllSubjects, or create basic info
        const fullSubjectInfo = getAllSubjects().find(s => s.name === subjectName) || {
          name: subjectName,
          icon: 'book-outline',
          description: `${subjectName} lessons`
        };
        uniqueSubjects.set(subjectName, fullSubjectInfo);
      }
    });
    
    return Array.from(uniqueSubjects.values());
  };

  // Get the subject that matches the selected lesson type
  const getRelevantSubject = () => {
    if (!lessonInfo || !lessonInfo.name) return null;
    
    try {
      const allSubjects = getAllSubjects();
      // Find subject that matches the lesson type name
      return allSubjects.find(subject => 
        subject.name.toLowerCase() === lessonInfo.name.toLowerCase() ||
        lessonInfo.name.toLowerCase().includes(subject.name.toLowerCase())
      );
    } catch (error) {
      console.error('Error getting relevant subject:', error);
      return null;
    }
  };

  // Fetch packages from database
  useEffect(() => {
    const fetchPackages = async () => {
     // console.log('LessonPackageSelection: lessonInfo received:', lessonInfo);
      
      if (!lessonInfo?.lesson_id && !lessonInfo?.type_id) {
      //  console.log('LessonPackageSelection: No lesson_id or type_id found, skipping fetch');
        setLoadingPackages(false);
        return;
      }
      
      try {
        setLoadingPackages(true);
        const lessonId = lessonInfo.lesson_id || lessonInfo.type_id;
       // console.log(`LessonPackageSelection: Fetching packages for lesson ID: ${lessonId}`);
        
        const response = await fetch(buildApiUrl(`/lesson-packages/${lessonId}`));
        const data = await response.json();
        
        //console.log('LessonPackageSelection: API response:', JSON.stringify(data, null, 2));
        //console.log('LessonPackageSelection: instructor param:', JSON.stringify(instructor, null, 2));
        
        if (response.ok) {
          const pkgs = data.packages || [];
          //console.log(`LessonPackageSelection: Loaded ${pkgs.length} packages. instructor_ids:`, pkgs.map(p => p.instructor_id));
          setPackages(pkgs);
          setSubjectName(data.lesson_type || lessonInfo.name);
        } else {
          console.error('Failed to load packages:', data.error || 'Unknown error');
          Alert.alert('Error', data.error || 'Failed to load lesson packages');
        }
      } catch (error) {
        console.error('Error fetching packages:', error);
        Alert.alert('Error', 'Network error loading packages');
      } finally {
        setLoadingPackages(false);
      }
    };
    
    fetchPackages();
  }, [lessonInfo?.type_id]);

  // Fetch curriculum levels for the chosen subject (so direct-instructor flow can pick a level too)
  useEffect(() => {
    const typeId = lessonInfo?.type_id || lessonInfo?.lesson_id;
    if (!typeId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoadingLevels(true);
        const resp = await fetch(buildApiUrl(`/lesson-types/${typeId}/levels`));
        if (!resp.ok) { if (!cancelled) setLevels([]); return; }
        const data = await resp.json();
        const lvls = data.levels || [];
        if (cancelled) return;
        setLevels(lvls);
        if (initialLevelId && !selectedLevel) {
          const match = lvls.find(l => l.level_id === initialLevelId);
          if (match) setSelectedLevel(match);
        }
      } catch (e) {
        if (!cancelled) setLevels([]);
      } finally {
        if (!cancelled) setLoadingLevels(false);
      }
    })();
    return () => { cancelled = true; };
  }, [lessonInfo?.type_id]);

  // Get packages for the selected lesson type (now returns dynamic data)
  const getPackagesForSubject = (subjectName) => {
    return packages; // Return dynamic packages from database
  };

  // Legacy hardcoded package structure (keeping for fallback) - removed in favor of dynamic loading

  // Get packages for the selected lesson type
  const relevantSubject = getRelevantSubject();
  const dynamicPackages = getPackagesForSubject(relevantSubject?.name);
  const subjects = lessonInfo ? [relevantSubject].filter(Boolean) : getAvailableSubjects();

  // Auto-select the subject if there's only one relevant subject and none is selected
  useEffect(() => {
    if (relevantSubject && subjects.length === 1 && !selectedSubject) {
      setSelectedSubject(relevantSubject);
    } else if (subjects.length === 0 && lessonInfo && !selectedSubject) {
      // Auto-create and select a subject based on lesson type
      const autoSubject = {
        name: lessonInfo.name,
        description: `${lessonInfo.name} lessons`
      };
      setSelectedSubject(autoSubject);
    }
  }, [relevantSubject, selectedSubject, subjects.length, lessonInfo]);

  // Fetch instructor availability summary
  useEffect(() => {
    const fetchAvailabilitySummary = async () => {
      if (!instructor?.instructor_id) return;
      
      setLoadingAvailability(true);
      try {
        const today = new Date();
        const endDate = new Date(today);
        endDate.setDate(today.getDate() + 30); // Next 30 days
        
        const params = new URLSearchParams({
          start_date: today.toISOString().split('T')[0],
          end_date: endDate.toISOString().split('T')[0]
        });
        
        // console.log(('Fetching availability summary for instructor:', instructor.instructor_id);
        const response = await fetch(buildApiUrl(`/instructors/${instructor.instructor_id}/availability?${params}`));
        const data = await response.json();
        
        if (response.ok && data.availability_slots) {
          // Process availability data to create summary
          const uniqueDates = new Set();
          const timeSlots = new Set();
          
          data.availability_slots.forEach(slot => {
            uniqueDates.add(slot.availability_date);
            timeSlots.add(slot.start_time);
          });
          
          // Get next few available dates for display
          const sortedDates = Array.from(uniqueDates).sort();
          const nextAvailableDates = sortedDates.slice(0, 5).map(dateString => {
            const date = new Date(dateString + 'T00:00:00');
            return {
              dateString,
              displayDate: date.toLocaleDateString('en-US', { 
                weekday: 'short', 
                month: 'short', 
                day: 'numeric' 
              })
            };
          });
          
          setAvailabilitySummary({
            totalAvailableDates: uniqueDates.size,
            totalTimeSlots: data.availability_slots.length,
            nextAvailableDates,
            earliestDate: sortedDates[0],
            latestDate: sortedDates[sortedDates.length - 1]
          });
          
          // console.log(('Availability summary:', {
          //   totalDates: uniqueDates.size,
          //   totalSlots: data.availability_slots.length,
          //   nextDates: nextAvailableDates.map(d => d.displayDate)
          // });
        } else {
          console.warn('No availability data received');
          setAvailabilitySummary({
            totalAvailableDates: 0,
            totalTimeSlots: 0,
            nextAvailableDates: [],
            earliestDate: null,
            latestDate: null
          });
        }
      } catch (error) {
        console.error('Error fetching availability summary:', error);
        setAvailabilitySummary(null);
      } finally {
        setLoadingAvailability(false);
      }
    };

    fetchAvailabilitySummary();
  }, [instructor?.instructor_id]);

  const handlePackageSelect = (packageItem) => {
    // Transform package to expected structure for DateTimeSelectionScreen
    const transformedPackage = {
      ...packageItem,
      classCount: packageItem.classes || packageItem.class_count || packageItem.classCount || 1,
      // Ensure other expected fields are present
      id: packageItem.package_id || packageItem.id,
      duration: packageItem.duration || packageItem.duration_minutes || 60
    };
    
    setSelectedPackage(transformedPackage);
    // Reset subject selection when package changes
    setSelectedSubject(null);
  };

  const handleSubjectSelect = (subject) => {
    if (!selectedPackage) {
      Alert.alert('Select Package First', 'Please choose a lesson package before selecting a subject');
      return;
    }
    
    // Check if subject matches the selected package's subject
    const packageSubject = selectedPackage.subject || selectedPackage.subject_name;
    if (packageSubject && packageSubject !== subject.name) {
      Alert.alert('Subject Mismatch', `The selected ${selectedPackage.tier} package is for ${packageSubject}. Please select a different package for ${subject.name}.`);
      return;
    }
    
    setSelectedSubject(subject);
  };

  const handleContinue = async () => {
    if (!selectedPackage) {
      Alert.alert('Selection Required', 'Please select a lesson package');
      return;
    }

    if (levels.length > 0 && !selectedLevel) {
      WebCompatibleAlert.alert('Selection Required', 'Please choose a curriculum level');
      return;
    }
    
    // Weekly recurring validation
    if (isWeeklyRecurring) {
      if (!selectedDayOfWeek) {
        WebCompatibleAlert.alert('Selection Required', 'Please select a day of the week');
        return;
      }
      if (!selectedWeeklyTime) {
        WebCompatibleAlert.alert('Selection Required', 'Please select a time slot');
        return;
      }
      if (!weeklyStartDate) {
        WebCompatibleAlert.alert('Selection Required', 'Please select a start date');
        return;
      }
    }
    
    // Auto-select subject if there's only one, or use a default subject
    let finalSelectedSubject = selectedSubject;
    if (!finalSelectedSubject && subjects.length === 1) {
      finalSelectedSubject = subjects[0];
      setSelectedSubject(subjects[0]);
    } else if (!finalSelectedSubject && subjects.length === 0) {
      // Create a default subject based on lesson type name
      finalSelectedSubject = { 
        name: lessonInfo?.name || 'General',
        description: `${lessonInfo?.name || 'General'} lessons`
      };
      setSelectedSubject(finalSelectedSubject);
    }
    
    if (!lessonInfo || !instructor) {
      Alert.alert('Error', 'Missing lesson or instructor information. Please go back and try again.');
      return;
    }

    // For weekly recurring, navigate directly to Payment with weekly schedule data
    if (isWeeklyRecurring) {
      const classCount = selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1;
      // Calculate the actual first class date (snapped to the correct day of week)
      const adjustedStartDate = formatDateStr(getFirstClassDate(weeklyStartDate, selectedDayOfWeek));
      const adjustedEndDate = calculateWeeklyEndDate(weeklyStartDate, selectedDayOfWeek, classCount);
      navigation.navigate('Payment', {
        lessonType: lessonInfo,
        instructor,
        selectedPackage,
        selectedSubject: finalSelectedSubject,
        userInfo,
        studentInfo,
        isAdminBooking,
        isWeeklyRecurring: true,
        selectedLevel,
        level_id: level_id || selectedLevel?.level_id || null,
        weeklySchedule: {
          dayOfWeek: selectedDayOfWeek,
          time: selectedWeeklyTime,
          startDate: adjustedStartDate,
          endDate: adjustedEndDate,
          classCount: classCount
        }
      });
      return;
    }

    try {
      // Get user ID with comprehensive fallback logic
      // console.log(('userInfo at cart creation:', userInfo);
      let userId = userInfo?.users_id || userInfo?.user_id;
      
      // If no userId from params, try AsyncStorage as fallback
      if (!userId) {
        // console.log(('No userId in userInfo, checking AsyncStorage...');
        try {
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          const storedUserId = await AsyncStorage.getItem('users_id');
          const storedUserData = await AsyncStorage.getItem('userData');
          
          if (storedUserId) {
            userId = storedUserId;
            // console.log(('Found userId in AsyncStorage:', userId);
          } else if (storedUserData) {
            const parsedData = JSON.parse(storedUserData);
            userId = parsedData.users_id || parsedData.user_id;
            // console.log(('Found userId in stored userData:', userId);
          }
        } catch (storageError) {
          console.error('Error accessing AsyncStorage:', storageError);
        }
      }
      
      // console.log(('Final userId for cart creation:', userId);
      
      if (!userId) {
        Alert.alert('Authentication Required', 'Please log in to continue with booking.');
        return;
      }
      
      // Create booking cart session
      const cartResponse = await fetch(buildApiUrl('/booking-cart'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: userId
        }),
      });

      if (cartResponse.ok) {
        const cartData = await cartResponse.json();
        
        // Navigate to date/time selection with package info
        navigation.navigate('DateTimeSelection', { 
          lessonType: lessonInfo,
          instructor,
          selectedPackage,
          selectedSubject: finalSelectedSubject,
          userInfo,
          cartSession: cartData,
          isAdminBooking,
          selectedLevel,
          level_id: level_id || selectedLevel?.level_id || null
        });
      } else {
        Alert.alert('Error', 'Failed to create booking session');
      }
    } catch (error) {
      console.error('Error creating cart session:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    }
  };

  const renderPackageCard = (packageItem) => {
    // Map database fields to component expected format
    const mappedPackage = {
      id: packageItem.package_id || packageItem.id,
      tier: packageItem.tier,
      tierColor: packageItem.tier === 'Gold' ? GOLD_COLOR : BRONZE_COLOR,
      classCount: packageItem.classes || packageItem.class_count || packageItem.classCount,
      duration: packageItem.duration || packageItem.duration_minutes || 60,
      price: parseFloat(packageItem.price),
      title: `${packageItem.classes || packageItem.class_count || 1} ${packageItem.tier} Class${(packageItem.classes || packageItem.class_count || 1) > 1 ? 'es' : ''}`,
      description: `${packageItem.subject || packageItem.subject_name || 'Subject'} - ${packageItem.duration || packageItem.duration_minutes || 60} minutes per session`,
      savings_text: (packageItem.classes || packageItem.class_count || 1) > 1 ? 
        `Save $${(((packageItem.classes || packageItem.class_count) * 65) - packageItem.price).toFixed(0)}` : null
    };

    return (
      <TouchableOpacity
        key={mappedPackage.id}
        style={[
          styles.packageCard,
          selectedPackage?.package_id === packageItem.package_id && styles.selectedPackageCard,
          mappedPackage.tier === 'Gold' && styles.goldCard,
          mappedPackage.tier === 'Bronze' && styles.bronzeCard
        ]}
        onPress={() => handlePackageSelect(packageItem)}
        activeOpacity={0.95}
      >
        <View style={styles.packageHeader}>
          <View style={styles.tierBadge}>
            <Ionicons 
              name={mappedPackage.tier === 'Gold' ? 'star' : 'medal'} 
              size={16} 
              color={mappedPackage.tierColor} 
            />
            <Text style={[styles.tierText, { color: mappedPackage.tierColor }]}>
              {mappedPackage.tier}
            </Text>
          </View>
          
          {mappedPackage.classCount > 1 && mappedPackage.savings_text && (
            <View style={styles.savingsBadge}>
              <Text style={styles.savingsText}>{mappedPackage.savings_text}</Text>
            </View>
          )}
        </View>

        <View style={styles.packageDetails}>
          <Text style={styles.packageTitle}>
            {mappedPackage.classCount} Class{mappedPackage.classCount > 1 ? 'es' : ''}
          </Text>
          
          <View style={styles.packageSubjects}>
            <Text style={styles.subjectText}>
              {subjectName || lessonInfo?.name || 'Subject'}
            </Text>
          </View>
          
          <View style={styles.packageMeta}>
            <View style={styles.durationContainer}>
              <Ionicons name="time-outline" size={16} color="#475569" />
              <Text style={styles.durationText}>{mappedPackage.duration} min</Text>
            </View>
          </View>
          
          <Text style={styles.packageDescription}>{mappedPackage.description || mappedPackage.title}</Text>
        </View>

        <View style={styles.packageFooter}>
          <Text style={styles.packagePrice}>${mappedPackage.price.toFixed(2)}</Text>
          {mappedPackage.classCount > 1 && (
            <Text style={styles.pricePerClass}>
              ${(mappedPackage.price / mappedPackage.classCount).toFixed(2)} per class
            </Text>
          )}
        </View>

        {selectedPackage?.package_id === packageItem.package_id && (
          <View style={styles.selectedIndicator}>
            <Ionicons name="checkmark-circle" size={24} color={BRAND_GREEN} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderSubjectCard = (subject) => {
    // Check if this subject is available for the selected package
    const isAvailable = !selectedPackage || 
                        !selectedPackage.subject || 
                        selectedPackage.subject === subject.name ||
                        selectedPackage.subject_name === subject.name;
    const isSelected = selectedSubject?.name === subject.name;
    
    return (
      <TouchableOpacity
        key={subject.name}
        style={[
          styles.subjectCard,
          !isAvailable && styles.unavailableCard,
          isSelected && styles.selectedSubjectCard
        ]}
        onPress={() => handleSubjectSelect(subject)}
        disabled={!isAvailable}
        activeOpacity={0.95}
      >
        <View style={styles.subjectHeader}>
          <Ionicons 
            name={subject.icon} 
            size={32} 
            color={isAvailable ? (isSelected ? BRAND_GREEN : '#0f172a') : 'rgba(0, 0, 0, 0.4)'} 
          />
          <Text style={[
            styles.subjectName,
            !isAvailable && styles.unavailableText,
            isSelected && styles.selectedText
          ]}>
            {subject.name}
          </Text>
        </View>
        
        <Text style={[
          styles.subjectDescription,
          !isAvailable && styles.unavailableText
        ]}>
          {subject.description}
        </Text>

        {!isAvailable && (
          <Text style={styles.unavailableLabel}>
            Not available for selected package
          </Text>
        )}

        {isSelected && (
          <View style={styles.selectedSubjectIndicator}>
            <Ionicons name="checkmark-circle" size={20} color={BRAND_GREEN} />
          </View>
        )}
      </TouchableOpacity>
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
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="library" size={20} color="#1e293b" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Choose Package</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            {isAdminBooking && (
              <View style={styles.adminBookingBanner}>
                <Ionicons name="shield-checkmark" size={16} color="#fff" />
                <Text style={styles.adminBookingText}>
                  Booking for: {userInfo?.name || userInfo?.email}
                </Text>
              </View>
            )}
            <Text style={styles.title}>Select Package</Text>
            <Text style={styles.subtitle}>
              Choose your lesson package for {lessonInfo?.name || 'Private Lessons'}
            </Text>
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
              <View style={[styles.progressStep, styles.completedStep]}>
                <Text style={styles.stepNumber}>4</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={[styles.progressStep, styles.currentStep]}>
                <Text style={styles.stepNumber}>5</Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Curriculum Level — shown when the chosen subject defines levels */}
            {(loadingLevels || levels.length > 0) && (
              <View style={{
                backgroundColor: '#ffffff',
                borderRadius: 14,
                padding: 18,
                marginBottom: 20,
                marginTop: 4,
                borderWidth: 1,
                borderColor: '#cbd5e1',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.08,
                shadowRadius: 6,
                elevation: 2,
              }}>
                <Text style={[styles.sectionTitle, { marginBottom: 4 }]}>Curriculum Level</Text>
                <Text style={[styles.sectionSubtitle, { marginBottom: 10 }]}>Pick the level that matches the student</Text>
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
            {/* Package Selection */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Choose Your Package</Text>
              <Text style={styles.sectionSubtitle}>Select the number of classes and tier level</Text>
              
              <View style={styles.packagesGrid}>
                {loadingPackages ? (
                  <Text style={styles.loadingText}>Loading packages...</Text>
                ) : (() => {
                  // Check if "Any Instructor" was selected - check multiple ways
                  const isAnyInstructor = instructor?.isAnyInstructor === true || 
                                          instructor?.full_name === 'Any Instructor' || 
                                          instructor?.full_name === 'Any Available Instructor' ||
                                          (!instructor?.instructor_id && !instructor?.id);
                  const selectedInstId = instructor?.instructor_id || instructor?.id;
                  
                  let filteredPackages = packages;
                  
                  if (isAnyInstructor) {
                    // "Any Instructor" selected: show ONLY generic packages (no instructor assigned)
                    filteredPackages = packages.filter(pkg => !pkg.instructor_id);
                  } else if (selectedInstId) {
                    // Specific instructor selected: show ONLY that instructor's packages
                    filteredPackages = packages.filter(pkg => 
                      pkg.instructor_id && String(pkg.instructor_id) === String(selectedInstId)
                    );
                  } else {
                    // No instructor info at all - show generic packages
                    filteredPackages = packages.filter(pkg => !pkg.instructor_id);
                  }
                  
                  if (filteredPackages.length > 0) {
                    return filteredPackages.map(renderPackageCard);
                  } else if (packages.length > 0 && selectedInstId && !isAnyInstructor) {
                    // Specific instructor selected but no packages for them
                    const instructorName = instructor?.full_name || instructor?.name || `${instructor?.first_name || ''} ${instructor?.last_name || ''}`.trim();
                    return (
                      <View style={styles.noPackagesContainer}>
                        <Ionicons name="alert-circle-outline" size={48} color="#FF8C42" />
                        <Text style={styles.noPackagesTitle}>No Packages Available</Text>
                        <Text style={styles.noPackagesText}>
                          {instructorName} doesn't have any packages for this subject yet.
                        </Text>
                        <Text style={styles.noPackagesHint}>
                          Please go back and choose a different instructor, or select "Any Instructor" to see generic packages.
                        </Text>
                      </View>
                    );
                  } else {
                    return <Text style={styles.noDataText}>No packages available for this lesson type.</Text>;
                  }
                })()}
              </View>
            </View>

            {/* Subject Selection */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Subject Focus</Text>
              <Text style={styles.sectionSubtitle}>
                {subjects.length === 1 && selectedSubject
                  ? `Auto-selected based on your lesson choice: ${lessonInfo?.name}`
                  : subjects.length === 0 && lessonInfo
                    ? `Auto-selected: ${lessonInfo.name} lessons`
                    : selectedPackage 
                      ? `Available subjects for ${selectedPackage.tier} package:`
                      : 'Select a package first to see available subjects'
                }
              </Text>
              
              {subjects.length > 0 ? (
                <View style={styles.subjectsGrid}>
                  {subjects.map(renderSubjectCard)}
                </View>
              ) : lessonInfo ? (
                <View style={styles.autoSelectedSubject}>
                  <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                  <Text style={styles.autoSelectedText}>{lessonInfo.name}</Text>
                </View>
              ) : null}
            </View>

            {/* Weekly Schedule Details (for weekly recurring) OR Instructor Availability */}
            {isWeeklyRecurring ? (
              <View style={styles.weeklyScheduleSection}>
                <Text style={styles.summaryTitle}>
                  <Ionicons name="repeat-outline" size={20} color={ACCENT_CYAN} /> Weekly Schedule Details
                </Text>
                <Text style={styles.sectionSubtitle}>Configure your recurring lesson schedule</Text>

                {/* Day of Week Selection */}
                <Text style={styles.weeklyFieldLabel}>Day of Week</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.weeklyChipsScroll}>
                  <View style={styles.weeklyChipsRow}>
                    {DAYS_OF_WEEK.map((day) => (
                      <TouchableOpacity
                        key={day}
                        style={[
                          styles.weeklyDayChip,
                          selectedDayOfWeek === day && styles.weeklyDayChipSelected
                        ]}
                        onPress={() => setSelectedDayOfWeek(day)}
                      >
                        <Text style={[
                          styles.weeklyDayChipText,
                          selectedDayOfWeek === day && styles.weeklyDayChipTextSelected
                        ]}>{day.substring(0, 3)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>

                {/* Time Selection */}
                <Text style={styles.weeklyFieldLabel}>Time</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.weeklyChipsScroll}>
                  <View style={styles.weeklyChipsRow}>
                    {TIME_SLOTS.map((time) => (
                      <TouchableOpacity
                        key={time}
                        style={[
                          styles.weeklyTimeChip,
                          selectedWeeklyTime === time && styles.weeklyTimeChipSelected
                        ]}
                        onPress={() => setSelectedWeeklyTime(time)}
                      >
                        <Text style={[
                          styles.weeklyTimeChipText,
                          selectedWeeklyTime === time && styles.weeklyTimeChipTextSelected
                        ]}>{time}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>

                {/* Start Date */}
                <Text style={styles.weeklyFieldLabel}>Start Date</Text>
                <TouchableOpacity
                  style={styles.weeklyDateInput}
                  onPress={() => {
                    setWeeklyPickerMonth(weeklyStartDate ? parseLocalDate(weeklyStartDate) : new Date());
                    setShowWeeklyDatePicker(true);
                  }}
                >
                  {weeklyStartDate ? (
                    <Text style={styles.weeklyDateInputText}>{weeklyStartDate}</Text>
                  ) : (
                    <Text style={styles.weeklyDateInputPlaceholder}>Select start date...</Text>
                  )}
                  <Ionicons name="calendar-outline" size={20} color={ACCENT_CYAN} />
                </TouchableOpacity>

                {/* Show adjusted first class date if it differs from selected start date */}
                {weeklyStartDate && selectedDayOfWeek && (() => {
                  const firstClass = formatDateStr(getFirstClassDate(weeklyStartDate, selectedDayOfWeek));
                  if (firstClass !== weeklyStartDate) {
                    return (
                      <View style={styles.weeklyDateAdjustNote}>
                        <Ionicons name="information-circle-outline" size={16} color="#f59e0b" />
                        <Text style={styles.weeklyDateAdjustText}>
                          First {selectedDayOfWeek} is {firstClass} (adjusted from {weeklyStartDate})
                        </Text>
                      </View>
                    );
                  }
                  return null;
                })()}

                {/* End Date (auto-calculated) */}
                {weeklyEndDate ? (
                  <View style={styles.weeklyEndDateRow}>
                    <View style={styles.weeklyEndDateInfo}>
                      <Ionicons name="flag-outline" size={16} color={BRAND_GREEN} />
                      <Text style={styles.weeklyEndDateLabel}>End Date:</Text>
                      <Text style={styles.weeklyEndDateValue}>{weeklyEndDate}</Text>
                    </View>
                    {selectedPackage && (
                      <Text style={styles.weeklyEndDateNote}>
                        {selectedPackage.classCount || selectedPackage.classes || 1} weekly class{(selectedPackage.classCount || selectedPackage.classes || 1) > 1 ? 'es' : ''}
                      </Text>
                    )}
                  </View>
                ) : null}

                {/* Schedule Preview */}
                {selectedDayOfWeek && selectedWeeklyTime && weeklyStartDate && selectedPackage && (
                  <View style={styles.weeklyPreview}>
                    <Ionicons name="checkmark-circle" size={18} color={BRAND_GREEN} />
                    <Text style={styles.weeklyPreviewText}>
                      Every {selectedDayOfWeek} at {selectedWeeklyTime}, starting {formatDateStr(getFirstClassDate(weeklyStartDate, selectedDayOfWeek))}
                      {weeklyEndDate ? ` through ${weeklyEndDate}` : ''}
                    </Text>
                  </View>
                )}
              </View>
            ) : instructor ? (
              <View style={styles.availabilitySummary}>
                <Text style={styles.summaryTitle}>Instructor Availability</Text>
                <View style={styles.instructorInfo}>
                  <View style={styles.instructorHeader}>
                    <Text style={styles.instructorName}>{instructor.full_name}</Text>
                  </View>
                  <Text style={styles.instructorRate}>Lesson: ${lessonInfo?.base_price || lessonInfo?.price || 50}/session</Text>
                </View>
                
                {loadingAvailability ? (
                  <View style={styles.loadingAvailability}>
                    <Text style={styles.loadingText}>Loading availability...</Text>
                  </View>
                ) : availabilitySummary ? (
                  <View style={styles.availabilityDetails}>
                    <View style={styles.availabilityStats}>
                      <View style={styles.statItem}>
                        <Text style={styles.statNumber}>{availabilitySummary.totalAvailableDates}</Text>
                        <Text style={styles.statLabel}>Available Days</Text>
                      </View>
                      <View style={styles.statItem}>
                        <Text style={styles.statNumber}>{availabilitySummary.totalTimeSlots}</Text>
                        <Text style={styles.statLabel}>Time Slots</Text>
                      </View>
                    </View>
                    
                    {availabilitySummary.nextAvailableDates.length > 0 && (
                      <View style={styles.nextDates}>
                        <Text style={styles.nextDatesTitle}>Next Available:</Text>
                        <View style={styles.datesList}>
                          {availabilitySummary.nextAvailableDates.slice(0, 3).map((date, index) => (
                            <View key={date.dateString} style={styles.dateChip}>
                              <Text style={styles.dateChipText}>{date.displayDate}</Text>
                            </View>
                          ))}
                          {availabilitySummary.nextAvailableDates.length > 3 && (
                            <View style={styles.dateChip}>
                              <Text style={styles.dateChipText}>+{availabilitySummary.nextAvailableDates.length - 3} more</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.noAvailability}>
                    <Ionicons name="calendar-outline" size={24} color="#94a3b8" />
                    <Text style={styles.noAvailabilityText}>No availability information</Text>
                  </View>
                )}
              </View>
            ) : null}

            {/* Selection Summary */}
            {selectedPackage && (
              <View style={styles.selectionSummary}>
                <Text style={styles.summaryTitle}>Package Summary</Text>
                <View style={styles.summaryDetails}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Package:</Text>
                    <Text style={styles.summaryValue}>
                      {selectedPackage.tier} - {selectedPackage.classCount} Class{selectedPackage.classCount > 1 ? 'es' : ''}
                    </Text>
                  </View>
                  {selectedSubject && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Subject:</Text>
                      <Text style={styles.summaryValue}>{selectedSubject.name}</Text>
                    </View>
                  )}
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Duration:</Text>
                    <Text style={styles.summaryValue}>{selectedPackage.duration} min per class</Text>
                  </View>
                  <View style={[styles.summaryRow, styles.totalRow]}>
                    <Text style={styles.totalLabel}>Total:</Text>
                    <Text style={styles.totalValue}>${selectedPackage.price.toFixed(2)}</Text>
                  </View>
                  {selectedPackage.classCount > 1 && (
                    <Text style={styles.perClassNote}>
                      ${(selectedPackage.price / selectedPackage.classCount).toFixed(2)} per class
                    </Text>
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Continue Button */}
          {selectedPackage && (
            <View style={styles.continueContainer}>
              <TouchableOpacity
                style={[
                  styles.continueButton,
                  isWeeklyRecurring && (!selectedDayOfWeek || !selectedWeeklyTime || !weeklyStartDate) && styles.continueButtonDisabled
                ]}
                onPress={handleContinue}
                disabled={isWeeklyRecurring && (!selectedDayOfWeek || !selectedWeeklyTime || !weeklyStartDate)}
              >
                <Text style={styles.continueButtonText}>
                  {isWeeklyRecurring ? 'Continue to Payment' : 'Continue to Schedule'}
                </Text>
                <Ionicons name="arrow-forward" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </LinearGradient>

      {/* Weekly Date Picker Modal */}
      {isWeeklyRecurring && (
        <Modal
          visible={showWeeklyDatePicker}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowWeeklyDatePicker(false)}
        >
          <View style={styles.datePickerOverlay}>
            <View style={styles.datePickerModal}>
              <View style={styles.datePickerHeader}>
                <Text style={styles.datePickerTitle}>Select Start Date</Text>
                <TouchableOpacity onPress={() => setShowWeeklyDatePicker(false)}>
                  <Ionicons name="close" size={24} color="#0f172a" />
                </TouchableOpacity>
              </View>
              
              {/* Month Navigation */}
              <View style={styles.monthNavigation}>
                <TouchableOpacity 
                  onPress={() => {
                    const newMonth = new Date(weeklyPickerMonth);
                    newMonth.setMonth(newMonth.getMonth() - 1);
                    setWeeklyPickerMonth(newMonth);
                  }} 
                  style={styles.monthNavButton}
                >
                  <Ionicons name="chevron-back" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
                <Text style={styles.monthTitle}>{getMonthName(weeklyPickerMonth)}</Text>
                <TouchableOpacity 
                  onPress={() => {
                    const newMonth = new Date(weeklyPickerMonth);
                    newMonth.setMonth(newMonth.getMonth() + 1);
                    setWeeklyPickerMonth(newMonth);
                  }} 
                  style={styles.monthNavButton}
                >
                  <Ionicons name="chevron-forward" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
              </View>
              
              {/* Day Headers */}
              <View style={styles.calDayHeaders}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                  <Text key={day} style={styles.calDayHeader}>{day}</Text>
                ))}
              </View>
              
              {/* Calendar Grid */}
              <View style={styles.calendarGrid}>
                {Array.from({ length: getFirstDayOfMonth(weeklyPickerMonth) }).map((_, index) => (
                  <View key={`empty-${index}`} style={styles.calendarDay} />
                ))}
                {Array.from({ length: getDaysInMonth(weeklyPickerMonth) }).map((_, index) => {
                  const day = index + 1;
                  const dateStr = formatDateStr(new Date(weeklyPickerMonth.getFullYear(), weeklyPickerMonth.getMonth(), day));
                  const isSelected = dateStr === weeklyStartDate;
                  
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[
                        styles.calendarDay,
                        isSelected && styles.calendarDaySelected
                      ]}
                      onPress={() => handleWeeklyDateSelect(day)}
                    >
                      <Text style={[
                        styles.calendarDayText,
                        isSelected && styles.calendarDayTextSelected
                      ]}>
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>
      )}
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
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 19,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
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
  adminBookingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 10,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  adminBookingText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 20,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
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
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(0, 0, 0, 0.2)',
  },
  completedStep: {
    backgroundColor: BRAND_GREEN,
    borderColor: BRAND_GREEN,
  },
  currentStep: {
    backgroundcolor: ACCENT_CYAN,
    bordercolor: ACCENT_CYAN,
  },
  stepNumber: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 12,
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    marginHorizontal: 6,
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
    color: '#0f172a',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 20,
  },
  packagesGrid: {
    gap: 16,
  },
  packageCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    position: 'relative',
  },
  selectedPackageCard: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
  },
  goldCard: {
    borderLeftWidth: 4,
    borderLeftColor: GOLD_COLOR,
  },
  bronzeCard: {
    borderLeftWidth: 4,
    borderLeftColor: BRONZE_COLOR,
  },
  packageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tierText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  savingsBadge: {
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  savingsText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  packageDetails: {
    marginBottom: 16,
  },
  packageTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  packageSubjects: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
  subjectText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  packageMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationText: {
    fontSize: 12,
    color: '#475569',
    marginLeft: 4,
  },
  packageDescription: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  packageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  packagePrice: {
    fontSize: 24,
    fontWeight: '700',
    color: BRAND_GREEN,
  },
  pricePerClass: {
    fontSize: 12,
    color: '#475569',
    fontStyle: 'italic',
  },
  selectedIndicator: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  autoSelectedSubject: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4CAF50',
    marginTop: 10,
  },
  autoSelectedText: {
    fontSize: 16,
    color: '#4CAF50',
    fontWeight: '600',
    marginLeft: 10,
  },
  subjectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  subjectCard: {
    width: (width - 52) / 2,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    minHeight: 120,
    position: 'relative',
  },
  unavailableCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderColor: '#e2e8f0',
  },
  selectedSubjectCard: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
  },
  subjectHeader: {
    alignItems: 'center',
    marginBottom: 8,
  },
  subjectName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 8,
    textAlign: 'center',
  },
  subjectDescription: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 16,
  },
  unavailableText: {
    color: 'rgba(0, 0, 0, 0.4)',
  },
  selectedText: {
    color: BRAND_GREEN,
  },
  unavailableLabel: {
    fontSize: 10,
    color: 'rgba(0, 0, 0, 0.5)',
    textAlign: 'center',
    marginTop: 4,
    fontStyle: 'italic',
  },
  selectedSubjectIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  selectionSummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 16,
  },
  summaryDetails: {
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  totalRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  totalLabel: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '700',
  },
  totalValue: {
    fontSize: 20,
    color: BRAND_GREEN,
    fontWeight: '700',
  },
  perClassNote: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
  availabilitySummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instructorInfo: {
    marginBottom: 16,
  },
  instructorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  instructorName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    marginLeft: 4,
  },
  instructorRate: {
    fontSize: 16,
    color: BRAND_GREEN,
    fontWeight: '600',
  },
  loadingAvailability: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 14,
    color: '#475569',
    marginTop: 8,
  },
  noDataText: {
    fontSize: 14,
    color: '#475569',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 16,
  },
  noPackagesContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: 'rgba(255, 140, 66, 0.1)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 140, 66, 0.3)',
    marginVertical: 16,
  },
  noPackagesTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF8C42',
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
  availabilityDetails: {
    gap: 16,
  },
  availabilityStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: BRAND_GREEN,
  },
  statLabel: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    fontWeight: '500',
  },
  nextDates: {
    gap: 8,
  },
  nextDatesTitle: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  datesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateChip: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  dateChipText: {
    fontSize: 12,
    color: '#0284c7',
    fontWeight: '500',
  },
  noAvailability: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  noAvailabilityText: {
    fontSize: 14,
    color: '#475569',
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
  continueButtonDisabled: {
    backgroundColor: '#cbd5e1',
    opacity: 0.6,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  // Weekly Schedule Styles
  weeklyScheduleSection: {
    backgroundColor: 'rgba(2, 132, 199, 0.06)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.25)',
  },
  weeklyFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 10,
    marginTop: 16,
  },
  weeklyChipsScroll: {
    marginBottom: 4,
  },
  weeklyChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  weeklyDayChip: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  weeklyDayChipSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  weeklyDayChipText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0f172a',
  },
  weeklyDayChipTextSelected: {
    color: '#000',
    fontWeight: '700',
  },
  weeklyTimeChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  weeklyTimeChipSelected: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  weeklyTimeChipText: {
    fontSize: 13,
    color: '#0f172a',
  },
  weeklyTimeChipTextSelected: {
    color: '#000',
    fontWeight: '700',
  },
  weeklyDateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  weeklyDateInputText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '500',
  },
  weeklyDateInputPlaceholder: {
    color: '#94a3b8',
    fontSize: 15,
  },
  weeklyEndDateRow: {
    backgroundColor: 'rgba(122, 193, 67, 0.1)',
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.25)',
  },
  weeklyEndDateInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weeklyEndDateLabel: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  weeklyEndDateValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  weeklyEndDateNote: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    marginLeft: 24,
  },
  weeklyPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(122, 193, 67, 0.12)',
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.3)',
  },
  weeklyPreviewText: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    lineHeight: 18,
  },
  weeklyDateAdjustNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  weeklyDateAdjustText: {
    flex: 1,
    fontSize: 12,
    color: '#fbbf24',
    lineHeight: 16,
  },
  // Date Picker Modal Styles
  datePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  datePickerModal: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 380,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  datePickerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
  },
  monthNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  monthNavButton: {
    padding: 8,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  calDayHeaders: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calDayHeader: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDay: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarDaySelected: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 20,
  },
  calendarDayDisabled: {
    opacity: 0.3,
  },
  calendarDayText: {
    fontSize: 14,
    color: '#0f172a',
  },
  calendarDayTextSelected: {
    fontWeight: 'bold',
    color: '#000',
  },
  calendarDayTextDisabled: {
    color: 'rgba(0, 0, 0, 0.3)',
  },
});

export default LessonPackageSelectionScreen;
