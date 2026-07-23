import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

// Cache for student and lesson type data (30 minute TTL)
const dataCache = {
  students: { data: null, timestamp: null },
  lessonTypes: { data: null, timestamp: null },
  instructors: {}, // keyed by lessonTypeName
  CACHE_TTL: 30 * 60 * 1000, // 30 minutes in milliseconds
  
  isValid(key) {
    const cached = this[key];
    if (!cached || !cached.data || !cached.timestamp) return false;
    return (Date.now() - cached.timestamp) < this.CACHE_TTL;
  },
  
  isInstructorCacheValid(lessonTypeName) {
    const cached = this.instructors[lessonTypeName];
    if (!cached || !cached.data || !cached.timestamp) return false;
    return (Date.now() - cached.timestamp) < this.CACHE_TTL;
  },
  
  set(key, data) {
    this[key] = { data, timestamp: Date.now() };
  },
  
  setInstructors(lessonTypeName, data) {
    this.instructors[lessonTypeName] = { data, timestamp: Date.now() };
  },
  
  get(key) {
    return this[key].data;
  },
  
  getInstructors(lessonTypeName) {
    return this.instructors[lessonTypeName]?.data;
  },
  
  clear(key) {
    if (key) {
      this[key] = { data: null, timestamp: null };
    } else {
      this.students = { data: null, timestamp: null };
      this.lessonTypes = { data: null, timestamp: null };
      this.instructors = {};
    }
  }
};

const AdminStudentRegistration = ({ navigation }) => {
  const [currentStep, setCurrentStep] = useState(1); // 1: Student, 2: Booking Type, 3: Lesson Type, 4: Instructor, 5: Package (web), 6: Schedule (web)
  const [loading, setLoading] = useState(false);
  
  // Step 1: Student Selection
  const [students, setStudents] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [allStudents, setAllStudents] = useState([]);
  
  // Dependent selection
  const [showDependentModal, setShowDependentModal] = useState(false);
  const [pendingParent, setPendingParent] = useState(null);
  const [selectedDependent, setSelectedDependent] = useState(null);
  
  // Step 2: Booking Type Selection
  const [bookingType, setBookingType] = useState(null); // 'weekly' or 'specific'
  
  // Step 3: Lesson Type Selection
  const [lessonTypes, setLessonTypes] = useState([]);
  const [selectedLessonType, setSelectedLessonType] = useState(null);

  // Step 3b: Curriculum Level Selection (per lesson type)
  const [levels, setLevels] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState(null);
  const [loadingLevels, setLoadingLevels] = useState(false);
  
  // Step 4: Instructor Selection
  const [instructors, setInstructors] = useState([]);
  const [selectedInstructor, setSelectedInstructor] = useState(null);
  
  // Step 5: Package Selection (Web only)
  const [packages, setPackages] = useState([]);
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [loadingPackages, setLoadingPackages] = useState(false);
  
  // Step 6: Weekly Schedule (Web only)
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [weeklyStartDate, setWeeklyStartDate] = useState('');
  const [weeklyEndDate, setWeeklyEndDate] = useState('');
  const [projectedWeeklyDates, setProjectedWeeklyDates] = useState([]);
  const [skippedClosureDates, setSkippedClosureDates] = useState([]); // [{date,label}]
  const [closureDatesMap, setClosureDatesMap] = useState({}); // {YYYY-MM-DD: label}
  
  // Specific Date Availability (Web only)
  const [availabilitySummary, setAvailabilitySummary] = useState(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [availabilitySlots, setAvailabilitySlots] = useState([]); // Full slots data
  const [selectedSpecificDate, setSelectedSpecificDate] = useState(null); // Selected date string for time display
  const [selectedSpecificSlots, setSelectedSpecificSlots] = useState([]); // Array of selected slots [{date, time: {start_time, availability_id}}]
  const [calendarMonth, setCalendarMonth] = useState(new Date()); // Current month being displayed
  
  // Availability Conflict Modal
  const [showAvailabilityConflict, setShowAvailabilityConflict] = useState(false);
  const [availabilityConflictData, setAvailabilityConflictData] = useState(null);
  const [validatingAvailability, setValidatingAvailability] = useState(false);
  const [skipAvailabilityCheck, setSkipAvailabilityCheck] = useState(false);
  
  // Flow state
  const [bookingData, setBookingData] = useState({});
  
  const getIconForLessonType = (icon) => {
    const iconMap = {
      'brain-outline': 'bulb-outline',
      'calculator-outline': 'calculator-outline',
      'code-slash-outline': 'code-slash-outline',
      'game-controller-outline': 'game-controller-outline',
      'school-outline': 'school-outline'
    };
    return iconMap[icon] || 'school-outline';
  };

  useEffect(() => {
    loadStudents();
    loadLessonTypes();
  }, []);

  useEffect(() => {
    // Filter students based on search query - only show dropdown when 3+ characters typed
    if (searchQuery.trim().length < 3) {
      setFilteredStudents([]);
      setShowDropdown(false);
    } else {
      const q = searchQuery.toLowerCase();
      const filtered = allStudents.filter(student => {
        // Match student name
        if (student.student_name.toLowerCase().includes(q)) {
          return true;
        }
        // Match email
        if (student.email && student.email.toLowerCase().includes(q)) {
          return true;
        }
        // Match DOB (format: YYYY-MM-DD or MM/DD/YYYY etc)
        if (student.dob && student.dob.toString().includes(q)) {
          return true;
        }
        return false;
      });
      setFilteredStudents(filtered);
      setShowDropdown(filtered.length > 0);
    }
  }, [searchQuery, allStudents]);

  // Transform students data to create a flat list of all individual students (including dependents)
  useEffect(() => {
    // Create a flat list of students from the loaded data
    const flatStudents = [];
    
    students.forEach(user => {
      // If user has dependents, add each dependent as a student entry
      if (user.dependents && user.dependents.length > 0) {
        user.dependents.forEach(dep => {
          flatStudents.push({
            id: `dep_${dep.dependent_id}`,
            student_name: `${dep.first_name} ${dep.last_name}`,
            email: user.email, // Parent's email
            dob: dep.dob || dep.date_of_birth || null,
            parent_id: user.users_id,
            parent_name: user.name,
            dependent_id: dep.dependent_id,
            isDependent: true,
            originalUser: user,
            dependent: dep
          });
        });
      }
      
      // Also add the user themselves if they're a student type
      if (user.user_type === 'student') {
        flatStudents.push({
          id: `user_${user.users_id}`,
          student_name: user.name,
          email: user.email,
          dob: user.dob || user.date_of_birth || null,
          users_id: user.users_id,
          isDependent: false,
          originalUser: user
        });
      }
    });
    
    setAllStudents(flatStudents);
  }, [students]);

  const loadStudents = async (forceRefresh = false) => {
    try {
      // Check cache first (unless force refresh)
      if (!forceRefresh && dataCache.isValid('students')) {
        const cachedStudents = dataCache.get('students');
        setStudents(cachedStudents);
        setFilteredStudents(cachedStudents);
        return;
      }
      
      setLoading(true);
      const response = await fetch(buildApiUrl('/admin/students'));
      
      if (response.ok) {
        const data = await response.json();
        const studentData = data.students || [];
        // Cache the data
        dataCache.set('students', studentData);
        setStudents(studentData);
        setFilteredStudents(studentData);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load students');
      }
    } catch (error) {
      console.error('Error loading students:', error);
      WebCompatibleAlert.alert('Error', 'Network error while loading students');
    } finally {
      setLoading(false);
    }
  };

  const loadLessonTypes = async (forceRefresh = false) => {
    try {
      // Check cache first (unless force refresh)
      if (!forceRefresh && dataCache.isValid('lessonTypes')) {
        const cachedLessonTypes = dataCache.get('lessonTypes');
        setLessonTypes(cachedLessonTypes);
        return;
      }
      
      // Use /lesson-types endpoint which only returns active lesson types
      const response = await fetch(buildApiUrl('/lesson-types'));
      
      if (response.ok) {
        const data = await response.json();
        const lessonTypeData = data.lesson_types || [];
        // Cache the data
        dataCache.set('lessonTypes', lessonTypeData);
        setLessonTypes(lessonTypeData);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load lesson types');
      }
    } catch (error) {
      console.error('Error loading lesson types:', error);
      WebCompatibleAlert.alert('Error', 'Network error while loading lesson types');
    }
  };

  const loadInstructorsForSpecialty = async (lessonTypeName, lessonTypeObj = null, forceRefresh = false) => {
    try {
      setLoading(true);

      // Use the passed lessonTypeObj or fall back to selectedLessonType
      const lessonType = lessonTypeObj || selectedLessonType;
      const lessonId = lessonType?.type_id || lessonType?.lesson_id;

      // Packages are always re-fetched fresh, even when the instructor roster
      // itself comes from cache below — an admin can add/edit a package in
      // Package Management mid-session, and baking package availability into
      // the 30-minute instructor cache showed stale "No packages configured"
      // results for a package that had just been created.
      const fetchFreshPackages = async () => {
        if (!lessonId) return [];
        try {
          const packagesResponse = await fetch(buildApiUrl(`/lesson-packages/${lessonId}`));
          if (packagesResponse.ok) {
            const packagesData = await packagesResponse.json();
            return packagesData.packages || [];
          }
        } catch (err) {
          console.error('Error fetching packages:', err);
        }
        return [];
      };

      const mergePackages = (instructorList, allPackages) => instructorList.map((instructor) => {
        const instructorPackages = allPackages.filter(pkg =>
          pkg.instructor_id && String(pkg.instructor_id) === String(instructor.instructor_id)
        );
        return {
          ...instructor,
          hasAvailability: true, // Assume available, check on selection if needed
          hasPackages: instructorPackages.length > 0,
          packageCount: instructorPackages.length,
        };
      });

      // Check cache first (unless force refresh) — only the instructor roster
      // itself is cached; package availability is always fetched fresh above.
      if (!forceRefresh && dataCache.isInstructorCacheValid(lessonTypeName)) {
        const cachedInstructors = dataCache.getInstructors(lessonTypeName);
        const allPackages = await fetchFreshPackages();
        setInstructors(mergePackages(cachedInstructors, allPackages));
        setLoading(false);
        return;
      }

      const response = await fetch(buildApiUrl(`/instructors/by-specialty/${lessonTypeName}`));

      if (response.ok) {
        const data = await response.json();
        const instructors = data.instructors || [];
        const allPackages = await fetchFreshPackages();

        // Cache only the raw instructor roster (rarely changes) — package
        // availability is never cached, see fetchFreshPackages above.
        dataCache.setInstructors(lessonTypeName, instructors);
        setInstructors(mergePackages(instructors, allPackages));
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load instructors');
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      WebCompatibleAlert.alert('Error', 'Network error while loading instructors');
    } finally {
      setLoading(false);
    }
  };

  // Handle changing schedule from conflict modal (legacy)
  const handleChangeSchedule = (newDay, newTime) => {
    setShowAvailabilityConflict(false);
    setAvailabilityConflictData(null);
    WebCompatibleAlert.alert(
      'Schedule Updated',
      `Day changed to ${newDay} at ${newTime}. Please select an instructor again.`,
      [{ text: 'OK' }]
    );
  };

  // Handle selecting alternative instructor from conflict modal
  const handleSelectAlternativeInstructor = (altInstructor) => {
    const fullInstructor = instructors.find(i => i.instructor_id === altInstructor.instructor_id);
    if (fullInstructor) {
      setSelectedInstructor(fullInstructor);
      setBookingData(prev => ({ ...prev, instructor: fullInstructor }));
    }
    setShowAvailabilityConflict(false);
    setAvailabilityConflictData(null);
  };

  const handleStudentSelect = (student) => {
    if (student.user_type === 'parent' && student.dependents && student.dependents.length > 0) {
      // Parent with dependents — ask who the lesson is for
      setPendingParent(student);
      setShowDependentModal(true);
    } else {
      // Regular student or parent with no dependents
      setSelectedStudent(student);
      setSelectedDependent(null);
      setBookingData(prev => ({ ...prev, student }));
    }
  };

  const handleDependentChoice = (choice, dependent = null) => {
    if (choice === 'self') {
      // Lesson is for the parent themselves
      setSelectedStudent(pendingParent);
      setSelectedDependent(null);
      setBookingData(prev => ({ ...prev, student: pendingParent }));
    } else if (choice === 'dependent' && dependent) {
      // Lesson is for a dependent — override name so downstream screens use dependent's name
      const studentWithDependent = {
        ...pendingParent,
        name: `${dependent.first_name} ${dependent.last_name}`,
        student_name: `${dependent.first_name} ${dependent.last_name}`,
        selectedDependent: dependent,
        dependent_id: dependent.dependent_id,
        parent_id: pendingParent.users_id,
        parent_name: pendingParent.name,
      };
      setSelectedStudent(studentWithDependent);
      setSelectedDependent(dependent);
      setBookingData(prev => ({ ...prev, student: studentWithDependent }));
    }
    setShowDependentModal(false);
    setPendingParent(null);
  };

  const handleLessonTypeSelect = (lessonType) => {
    setSelectedLessonType(lessonType);
    setSelectedLevel(null);
    setLevels([]);
    setBookingData(prev => ({ ...prev, lessonType, level: null }));
    loadLevelsForLessonType(lessonType);
    loadInstructorsForSpecialty(lessonType.name, lessonType);
  };

  // Load curriculum levels for the chosen lesson type. If the subject has any
  // active levels, the user must pick one before advancing past Step 3.
  // Also pre-selects the student's most recently used level for this subject
  // (sticky default) when available.
  const loadLevelsForLessonType = async (lessonTypeObj) => {
    const typeId = lessonTypeObj?.type_id;
    if (!typeId) { setLevels([]); return; }
    setLoadingLevels(true);
    try {
      const response = await fetch(buildApiUrl(`/lesson-types/${typeId}/levels`));
      if (!response.ok) { setLevels([]); return; }
      const data = await response.json();
      const lvls = data.levels || [];
      setLevels(lvls);
      if (lvls.length === 0) return;

      // Sticky default: try to fetch the student's last-used level for this subject
      const studentId = selectedStudent?.users_id || selectedStudent?.parent_id;
      const depId = selectedDependent?.dependent_id || selectedStudent?.dependent_id || '';
      if (studentId) {
        try {
          const qs = new URLSearchParams({ type_id: String(typeId) });
          if (depId) qs.set('dependent_id', String(depId));
          const r = await fetch(buildApiUrl(`/students/${studentId}/last-level?${qs.toString()}`));
          if (r.ok) {
            const j = await r.json();
            const last = j.level_id ? lvls.find(l => l.level_id === j.level_id) : null;
            if (last) {
              setSelectedLevel(last);
              setBookingData(prev => ({ ...prev, level: last }));
            }
          }
        } catch (_) { /* sticky lookup is best-effort */ }
      }
    } catch (error) {
      console.error('Error loading levels:', error);
      setLevels([]);
    } finally {
      setLoadingLevels(false);
    }
  };

  const handleInstructorSelect = (instructor) => {
    setSelectedInstructor(instructor);
    setBookingData(prev => ({ ...prev, instructor }));
    setSelectedSpecificSlots([]); // Reset selected slots when instructor changes
    
    // On web, auto-advance to next step based on booking type
    if (isWeb && selectedLessonType) {
      if (bookingType === 'weekly') {
        // Weekly booking: load packages and go to package selection
        loadPackagesForInstructor(instructor, selectedLessonType);
        setCurrentStep(5);
      } else if (bookingType === 'specific') {
        // Specific date: load packages AND availability, then go to package selection
        loadPackagesForInstructor(instructor, selectedLessonType);
        loadAvailabilityForInstructor(instructor);
        setCurrentStep(5);
      }
    }
  };

  // Load packages for selected instructor and lesson type (Web only)
  const loadPackagesForInstructor = async (instructorObj, lessonTypeObj) => {
    try {
      setLoadingPackages(true);
      const lessonId = lessonTypeObj?.type_id || lessonTypeObj?.lesson_id;
      if (!lessonId) return;
      
      const response = await fetch(buildApiUrl(`/lesson-packages/${lessonId}`));
      if (response.ok) {
        const data = await response.json();
        const allPkgs = data.packages || [];
        
        //console.log('All packages from API:', allPkgs);
        
        // Filter packages for this instructor
        const instructorId = instructorObj?.instructor_id;
        const filteredPkgs = allPkgs.filter(pkg => 
          pkg.instructor_id && String(pkg.instructor_id) === String(instructorId)
        );
        
        //console.log('Filtered packages for instructor', instructorId, ':', filteredPkgs);
        
        setPackages(filteredPkgs);
      }
    } catch (error) {
      console.error('Error loading packages:', error);
    } finally {
      setLoadingPackages(false);
    }
  };

  // Load availability for instructor (Specific Date flow) - stores full slots for interactive selection
  const loadAvailabilityForInstructor = async (instructorObj) => {
    if (!instructorObj?.instructor_id) return;
    
    setLoadingAvailability(true);
    setSelectedSpecificDate(null);
    setSelectedSpecificSlots([]);
    
    try {
      const today = new Date();
      const endDate = new Date(today);
      endDate.setDate(today.getDate() + 60); // Next 60 days for more options
      
      const params = new URLSearchParams({
        start_date: today.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0]
      });
      
      const response = await fetch(buildApiUrl(`/instructors/${instructorObj.instructor_id}/availability?${params}`));
      const data = await response.json();
      
      if (response.ok && data.availability_slots) {
        // Store full slots for interactive selection
        setAvailabilitySlots(data.availability_slots);
        
        // Group slots by date
        const slotsByDate = {};
        data.availability_slots.forEach(slot => {
          if (!slotsByDate[slot.availability_date]) {
            slotsByDate[slot.availability_date] = [];
          }
          slotsByDate[slot.availability_date].push(slot);
        });
        
        const sortedDates = Object.keys(slotsByDate).sort();
        
        // Create all available dates (not just 5)
        const allAvailableDates = sortedDates.map(dateString => {
          const [year, month, day] = dateString.split('-').map(Number);
          const date = new Date(year, month - 1, day);
          return {
            dateString,
            displayDate: date.toLocaleDateString('en-US', { 
              weekday: 'short', 
              month: 'short', 
              day: 'numeric' 
            }),
            slotsCount: slotsByDate[dateString].length
          };
        });
        
        setAvailabilitySummary({
          totalAvailableDates: sortedDates.length,
          totalTimeSlots: data.availability_slots.length,
          allAvailableDates,
          nextAvailableDates: allAvailableDates.slice(0, 5),
          slotsByDate,
          earliestDate: sortedDates[0],
          latestDate: sortedDates[sortedDates.length - 1]
        });
      } else {
        setAvailabilitySlots([]);
        setAvailabilitySummary({
          totalAvailableDates: 0,
          totalTimeSlots: 0,
          allAvailableDates: [],
          nextAvailableDates: [],
          slotsByDate: {},
          earliestDate: null,
          latestDate: null
        });
      }
    } catch (error) {
      console.error('Error fetching availability:', error);
      setAvailabilitySlots([]);
      setAvailabilitySummary(null);
    } finally {
      setLoadingAvailability(false);
    }
  };
  
  // Get time slots for selected date, grouped by time of day
  const getTimeSlotsForDate = (dateString) => {
    if (!availabilitySummary?.slotsByDate?.[dateString]) return { morning: [], afternoon: [], evening: [] };
    
    const slots = availabilitySummary.slotsByDate[dateString];
    const grouped = { morning: [], afternoon: [], evening: [] };
    
    slots.forEach(slot => {
      const hour = parseInt(slot.start_time.split(':')[0], 10);
      const slotInfo = {
        start_time: slot.start_time,
        availability_id: slot.availability_id,
        displayTime: formatTime12Hour(slot.start_time)
      };
      
      if (hour < 12) {
        grouped.morning.push(slotInfo);
      } else if (hour < 17) {
        grouped.afternoon.push(slotInfo);
      } else {
        grouped.evening.push(slotInfo);
      }
    });
    
    // Sort each group numerically (start_time may be "8:00:00" or "08:00:00")
    const toMinutes = (t) => {
      const [h, m] = String(t).split(':');
      return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
    };
    ['morning', 'afternoon', 'evening'].forEach(period => {
      grouped[period].sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
    });
    
    return grouped;
  };
  
  // Format time to 12-hour format
  const formatTime12Hour = (time24) => {
    const [hours, minutes] = time24.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };
  
  // Calendar helper functions
  const getCalendarDays = (year, month) => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay(); // 0 = Sunday
    
    const days = [];
    
    // Add empty cells for days before the first of the month
    for (let i = 0; i < startingDay; i++) {
      days.push({ day: null, dateString: null });
    }
    
    // Add days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      days.push({ day, dateString });
    }
    
    return days;
  };
  
  const isDateAvailable = (dateString) => {
    if (!availabilitySummary?.slotsByDate) return false;
    return !!availabilitySummary.slotsByDate[dateString];
  };
  
  const getSlotCountForDate = (dateString) => {
    if (!availabilitySummary?.slotsByDate?.[dateString]) return 0;
    return availabilitySummary.slotsByDate[dateString].length;
  };
  
  const isPastDate = (dateString) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [year, month, day] = dateString.split('-').map(Number);
    const checkDate = new Date(year, month - 1, day);
    return checkDate < today;
  };
  
  const navigateMonth = (direction) => {
    setCalendarMonth(prev => {
      const newMonth = new Date(prev);
      newMonth.setMonth(newMonth.getMonth() + direction);
      return newMonth;
    });
  };
  
  // Get required class count from selected package
  const getRequiredSlotCount = () => {
    if (!selectedPackage) return 1;
    return parseInt(selectedPackage.classes) || parseInt(selectedPackage.class_count) || parseInt(selectedPackage.classCount) || 1;
  };
  
  // Check if a slot is already selected
  const isSlotSelected = (dateString, startTime) => {
    return selectedSpecificSlots.some(
      slot => slot.date === dateString && slot.time.start_time === startTime
    );
  };
  
  // Toggle slot selection
  const toggleSlotSelection = (dateString, timeSlot) => {
    const isCurrentlySelected = isSlotSelected(dateString, timeSlot.start_time);
    const requiredCount = getRequiredSlotCount();
    
    if (isCurrentlySelected) {
      // Remove the slot
      setSelectedSpecificSlots(prev => 
        prev.filter(slot => !(slot.date === dateString && slot.time.start_time === timeSlot.start_time))
      );
    } else {
      // Add the slot if we haven't reached the limit
      if (selectedSpecificSlots.length < requiredCount) {
        setSelectedSpecificSlots(prev => [
          ...prev,
          {
            date: dateString,
            time: {
              start_time: timeSlot.start_time,
              availability_id: timeSlot.availability_id
            }
          }
        ]);
      }
    }
  };
  
  // Get count of slots selected for a specific date
  const getSelectedSlotsForDate = (dateString) => {
    return selectedSpecificSlots.filter(slot => slot.date === dateString).length;
  };

  // Days and times for weekly schedule
  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayNameMap = { 'Mon': 'Monday', 'Tue': 'Tuesday', 'Wed': 'Wednesday', 'Thu': 'Thursday', 'Fri': 'Friday', 'Sat': 'Saturday', 'Sun': 'Sunday' };
  const timeSlots = [];
  for (let h = 8; h <= 21; h++) {
    timeSlots.push(`${h.toString().padStart(2, '0')}:00`);
    if (h < 21) timeSlots.push(`${h.toString().padStart(2, '0')}:30`);
  }

  // Calculate weekly end date based on start date and class count
  const calculateWeeklyEndDate = (startDateStr, classCount) => {
    if (!startDateStr || !classCount) return '';
    // Parse date as local timezone
    const [year, month, day] = startDateStr.split('-').map(Number);
    const startDate = new Date(year, month - 1, day);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + ((classCount - 1) * 7));
    // Format as YYYY-MM-DD
    const y = endDate.getFullYear();
    const m = String(endDate.getMonth() + 1).padStart(2, '0');
    const d = String(endDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Get next occurrence of selected day from start date
  const getFirstClassDate = (startDateStr, dayAbbrev) => {
    if (!startDateStr || !dayAbbrev) return '';
    const dayIndex = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };
    const targetDay = dayIndex[dayAbbrev];
    // Parse date as local timezone (avoid UTC midnight issue)
    const [year, month, day] = startDateStr.split('-').map(Number);
    const startDate = new Date(year, month - 1, day);
    const currentDay = startDate.getDay();
    let daysToAdd = targetDay - currentDay;
    if (daysToAdd < 0) daysToAdd += 7;
    const firstClass = new Date(startDate);
    firstClass.setDate(firstClass.getDate() + daysToAdd);
    // Format as YYYY-MM-DD
    const y = firstClass.getFullYear();
    const m = String(firstClass.getMonth() + 1).padStart(2, '0');
    const d = String(firstClass.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Fetch closure days once when entering weekly scheduling step
  useEffect(() => {
    if (bookingType !== 'weekly') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(buildApiUrl('/closure-days'));
        const data = await res.json();
        if (cancelled) return;
        const map = {};
        (data.closure_days || []).forEach((c) => {
          if (c.closure_date) map[c.closure_date] = c.label || 'Closure';
        });
        setClosureDatesMap(map);
      } catch (e) {
        // Soft-fail; backend will still gate
      }
    })();
    return () => { cancelled = true; };
  }, [bookingType]);

  // Recalculate end date AND explicit lesson-date list (skipping closure days, extending count) when inputs change
  useEffect(() => {
    if (bookingType === 'weekly' && weeklyStartDate && selectedPackage && selectedDayOfWeek) {
      const classCount = parseInt(selectedPackage.classes) || parseInt(selectedPackage.class_count) || parseInt(selectedPackage.classCount) || 1;
      const firstClassDate = getFirstClassDate(weeklyStartDate, selectedDayOfWeek);
      if (!firstClassDate) return;

      const dates = [];
      const skipped = [];
      const [fy, fm, fd] = firstClassDate.split('-').map(Number);
      let cursor = new Date(fy, fm - 1, fd);
      // Safety cap: search up to classCount*3 weeks forward
      const maxIterations = classCount * 3 + 10;
      for (let i = 0; i < maxIterations && dates.length < classCount; i++) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${d}`;
        if (closureDatesMap[iso]) {
          skipped.push({ date: iso, label: closureDatesMap[iso] });
        } else {
          dates.push(iso);
        }
        cursor.setDate(cursor.getDate() + 7);
      }

      setProjectedWeeklyDates(dates);
      setSkippedClosureDates(skipped);
      setWeeklyEndDate(dates.length ? dates[dates.length - 1] : '');
    }
  }, [selectedPackage, weeklyStartDate, selectedDayOfWeek, bookingType, closureDatesMap]);

  // Set default start date to today when reaching schedule step
  useEffect(() => {
    if (currentStep === 6 && !weeklyStartDate) {
      const today = new Date().toISOString().split('T')[0];
      setWeeklyStartDate(today);
    }
  }, [currentStep]);

  const handleNextStep = () => {
    if (currentStep === 1 && !selectedStudent) {
      WebCompatibleAlert.alert('Selection Required', 'Please select a student');
      return;
    }
    if (currentStep === 2 && !bookingType) {
      WebCompatibleAlert.alert('Selection Required', 'Please select a booking type');
      return;
    }
    if (currentStep === 3 && !selectedLessonType) {
      WebCompatibleAlert.alert('Selection Required', 'Please select a lesson type');
      return;
    }
    if (currentStep === 3 && levels.length > 0 && !selectedLevel) {
      WebCompatibleAlert.alert('Selection Required', `Please select a level for ${selectedLessonType?.name}`);
      return;
    }
    if (currentStep === 4 && !selectedInstructor) {
      WebCompatibleAlert.alert('Selection Required', 'Please select an instructor');
      return;
    }
    
    if (currentStep === 4) {
      const navStudent = selectedDependent ? {
        ...selectedStudent,
        name: `${selectedDependent.first_name} ${selectedDependent.last_name}`,
        student_name: `${selectedDependent.first_name} ${selectedDependent.last_name}`,
        dependent_id: selectedDependent.dependent_id,
        parent_id: selectedStudent.parent_id || selectedStudent.users_id,
        parent_name: selectedStudent.parent_name || selectedStudent.name,
      } : selectedStudent;

      if (bookingType === 'weekly') {
        // Navigate to LessonPackageSelection with weekly flag
        navigation.navigate('LessonPackageSelection', {
          lessonType: selectedLessonType,
          instructor: selectedInstructor,
          userInfo: navStudent,
          isAdminBooking: true,
          isWeeklyRecurring: true,
          selectedLevel: selectedLevel,
          level_id: selectedLevel?.level_id || null,
        });
      } else {
        // Navigate to package selection and date/time selection (existing flow)
        navigation.navigate('LessonPackageSelection', {
          lessonType: selectedLessonType,
          instructor: selectedInstructor,
          userInfo: navStudent,
          isAdminBooking: true,
          selectedLevel: selectedLevel,
          level_id: selectedLevel?.level_id || null,
        });
      }
    } else {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  // Check if we're on web platform
  const isWeb = Platform.OS === 'web';

  // For web: handle continuing to payment
  // For specific booking with date/time selected, go directly to Payment
  // For weekly booking with all steps complete, go to Payment
  const handleContinueToPayment = () => {
    const navStudent = selectedDependent ? {
      ...selectedStudent,
      name: `${selectedDependent.first_name} ${selectedDependent.last_name}`,
      student_name: `${selectedDependent.first_name} ${selectedDependent.last_name}`,
      dependent_id: selectedDependent.dependent_id,
      parent_id: selectedStudent.parent_id || selectedStudent.users_id,
      parent_name: selectedStudent.parent_name || selectedStudent.name,
    } : selectedStudent;
    
    // For "specific" booking type with date/time selected - go directly to Payment
    if (bookingType === 'specific') {
      if (!selectedStudent || !selectedLessonType || !selectedInstructor || !selectedPackage) {
        WebCompatibleAlert.alert('Selection Required', 'Please complete all steps');
        return;
      }
      
      const requiredSlots = getRequiredSlotCount();
      if (selectedSpecificSlots.length !== requiredSlots) {
        WebCompatibleAlert.alert('Selection Required', `Please select ${requiredSlots} time slot${requiredSlots > 1 ? 's' : ''}`);
        return;
      }
      
      // Navigate directly to Payment with the selected slots
      const classCount = requiredSlots;
      navigation.navigate('Payment', {
        lessonType: selectedLessonType,
        instructor: selectedInstructor,
        userInfo: navStudent,
        isAdminBooking: true,
        isRecurring: classCount > 1,
        selectedDate: selectedSpecificSlots[0]?.date,
        selectedTime: selectedSpecificSlots[0]?.time?.start_time,
        selectedSlots: selectedSpecificSlots,
        classCount: classCount,
        selectedLevel: selectedLevel,
        level_id: selectedLevel?.level_id || null,
        selectedPackage: {
          ...selectedPackage,
          price: selectedPackage.price,
          classCount: classCount,
          class_count: classCount,
          classes: classCount,
        },
        selectedSubject: { name: selectedLessonType?.name },
      });
      return;
    }
    
    // For weekly booking, require all fields including package and schedule
    if (!selectedStudent || !bookingType || !selectedLessonType || !selectedInstructor || !selectedPackage) {
      WebCompatibleAlert.alert('Selection Required', 'Please complete all steps');
      return;
    }
    
    if (bookingType === 'weekly' && (!selectedDayOfWeek || !selectedTime || !weeklyStartDate)) {
      WebCompatibleAlert.alert('Selection Required', 'Please complete the schedule details');
      return;
    }

    if (bookingType === 'weekly') {
      // Navigate directly to payment with all the data
      // API returns 'classes' field, not 'class_count'
      const classCount = parseInt(selectedPackage.classes) || parseInt(selectedPackage.class_count) || parseInt(selectedPackage.classCount) || 1;
      const firstClassDate = getFirstClassDate(weeklyStartDate, selectedDayOfWeek);
      
      navigation.navigate('Payment', {
        lessonType: selectedLessonType,
        instructor: selectedInstructor,
        userInfo: navStudent,
        isAdminBooking: true,
        isWeeklyRecurring: true,
        selectedLevel: selectedLevel,
        level_id: selectedLevel?.level_id || null,
        selectedPackage: {
          ...selectedPackage,
          price: selectedPackage.price,
          classCount: classCount,
          class_count: classCount,
          classes: classCount,
        },
        weeklySchedule: {
          dayOfWeek: selectedDayOfWeek,
          fullDayName: dayNameMap[selectedDayOfWeek],
          time: selectedTime,
          startDate: firstClassDate,
          endDate: weeklyEndDate,
          classCount: classCount,
          lessonDates: projectedWeeklyDates,
          skippedClosureDates: skippedClosureDates,
        },
        selectedSubject: { name: selectedLessonType?.name },
      });
    } else {
      // Fallback: For specific date booking without date/time, go to package selection screen
      navigation.navigate('LessonPackageSelection', {
        lessonType: selectedLessonType,
        instructor: selectedInstructor,
        userInfo: navStudent,
        isAdminBooking: true,
        selectedLevel: selectedLevel,
        level_id: selectedLevel?.level_id || null,
      });
    }
  };

  // For web: render a compact accordion section header
  const renderWebSectionHeader = (stepNum, title, icon, isCompleted, isActive, summary, onEdit) => (
    <TouchableOpacity
      style={[
        webStyles.sectionHeader,
        isActive && webStyles.sectionHeaderActive,
        isCompleted && !isActive && webStyles.sectionHeaderCompleted
      ]}
      onPress={isCompleted && !isActive ? onEdit : undefined}
      disabled={!isCompleted || isActive}
    >
      <View style={webStyles.sectionHeaderLeft}>
        <View style={[
          webStyles.stepBadge,
          isCompleted && webStyles.stepBadgeCompleted,
          isActive && webStyles.stepBadgeActive
        ]}>
          {isCompleted && !isActive ? (
            <Ionicons name="checkmark" size={14} color="#000" />
          ) : (
            <Text style={[webStyles.stepBadgeText, (isCompleted || isActive) && webStyles.stepBadgeTextActive]}>{stepNum}</Text>
          )}
        </View>
        <View>
          <Text style={[webStyles.sectionTitle, isActive && webStyles.sectionTitleActive]}>{title}</Text>
          {isCompleted && !isActive && summary && (
            <Text style={webStyles.sectionSummary}>{summary}</Text>
          )}
        </View>
      </View>
      {isCompleted && !isActive && (
        <View style={webStyles.editButton}>
          <Ionicons name="pencil" size={14} color="#0284c7" />
          <Text style={webStyles.editButtonText}>Edit</Text>
        </View>
      )}
      {isActive && (
        <Ionicons name="chevron-down" size={20} color="#0284c7" />
      )}
    </TouchableOpacity>
  );

  const renderProgressIndicator = () => (
    <View style={styles.progressContainer}>
      {[1, 2, 3, 4].map((step) => (
        <View key={step} style={styles.progressStep}>
          <View style={[
            styles.progressDot, 
            currentStep >= step ? styles.progressDotActive : styles.progressDotInactive
          ]}>
            <Text style={[
              styles.progressNumber,
              currentStep >= step ? styles.progressNumberActive : styles.progressNumberInactive
            ]}>{step}</Text>
          </View>
          <Text style={[
            styles.progressLabel,
            currentStep >= step ? styles.progressLabelActive : styles.progressLabelInactive
          ]}>
            {step === 1 ? 'Student' : step === 2 ? 'Schedule' : step === 3 ? 'Lesson' : 'Instructor'}
          </Text>
        </View>
      ))}
    </View>
  );

  const renderStudentCard = ({ item: student }) => (
    <TouchableOpacity
      style={[
        styles.card,
        selectedStudent?.users_id === student.users_id && styles.selectedCard
      ]}
      onPress={() => handleStudentSelect(student)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.iconContainer}>
          <Ionicons name={student.user_type === 'parent' ? 'people' : 'person'} size={24} color="#0284c7" />
        </View>
        <View style={styles.cardInfo}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.cardTitle}>{student.name}</Text>
            <View style={{ backgroundColor: student.user_type === 'parent' ? 'rgba(2,132,199,0.2)' : 'rgba(255,255,255,0.1)', paddingHorizontal: 6, paddingVertical: 2 }}>
              <Text style={{ color: student.user_type === 'parent' ? '#0284c7' : '#94a3b8', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>{student.user_type}</Text>
            </View>
          </View>
          <Text style={styles.cardSubtitle}>{student.email}</Text>
          {student.cell_number && (
            <Text style={styles.cardDetail}>{student.cell_number}</Text>
          )}
          {student.dependents && student.dependents.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 }}>
              <Ionicons name="people-outline" size={12} color="#0284c7" />
              <Text style={{ color: '#0284c7', fontSize: 11, fontWeight: '600' }}>
                {student.dependents.length} dependent{student.dependents.length > 1 ? 's' : ''}: {student.dependents.map(d => d.first_name).join(', ')}
              </Text>
            </View>
          )}
        </View>
      </View>
      {selectedStudent?.users_id === student.users_id && (
        <View style={styles.selectedIndicator}>
          <Ionicons name="checkmark-circle" size={24} color="#0284c7" />
          {selectedDependent && (
            <Text style={{ color: '#0284c7', fontSize: 11, fontWeight: '600', marginTop: 2 }}>
              For: {selectedDependent.first_name}
            </Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );

  const renderLessonTypeCard = ({ item: lessonType }) => (
    <TouchableOpacity
      style={[
        styles.card,
        selectedLessonType?.type_id === lessonType.type_id && styles.selectedCard
      ]}
      onPress={() => handleLessonTypeSelect(lessonType)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.iconContainer}>
          <Ionicons name={getIconForLessonType(lessonType.icon) || 'book'} size={24} color="#0284c7" />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>{lessonType.name}</Text>
          <Text style={styles.cardSubtitle}>{lessonType.description}</Text>
          <Text style={styles.cardPrice}>${parseFloat(lessonType.base_price || 0).toFixed(2)} per session</Text>
        </View>
      </View>
      {selectedLessonType?.type_id === lessonType.type_id && (
        <View style={styles.selectedIndicator}>
          <Ionicons name="checkmark-circle" size={24} color="#0284c7" />
        </View>
      )}
    </TouchableOpacity>
  );

  const renderInstructorCard = ({ item: instructor }) => {
    // Check if instructor is selectable (has both availability and packages)
    const isSelectable = instructor.hasAvailability && instructor.hasPackages;
    const statusMessage = !instructor.hasAvailability 
      ? 'No availability' 
      : !instructor.hasPackages 
        ? 'No packages configured' 
        : null;
    
    return (
      <TouchableOpacity
        style={[
          styles.card,
          selectedInstructor?.instructor_id === instructor.instructor_id && styles.selectedCard,
          !isSelectable && styles.unavailableCard
        ]}
        onPress={() => {
          if (!instructor.hasAvailability) {
            WebCompatibleAlert.alert(
              'No Availability',
              'This instructor has no available slots in the next 30 days. Please select another instructor or contact them to add availability.',
              [{ text: 'OK' }]
            );
            return;
          }
          if (!instructor.hasPackages) {
            WebCompatibleAlert.alert(
              'No Packages',
              `${instructor.first_name} ${instructor.last_name} doesn't have any packages configured for this subject yet. Please select another instructor or choose "Any Instructor" for generic packages.`,
              [{ text: 'OK' }]
            );
            return;
          }
          handleInstructorSelect(instructor);
        }}
        disabled={!isSelectable}
      >
        <View style={styles.cardHeader}>
          <View style={styles.iconContainer}>
            <Ionicons 
              name={isSelectable ? "person-outline" : "person"} 
              size={24} 
              color={isSelectable ? "#0284c7" : "rgba(255,255,255,0.3)"} 
            />
          </View>
          <View style={styles.cardInfo}>
            <Text style={[
              styles.cardTitle,
              !isSelectable && styles.unavailableText
            ]}>
              {instructor.first_name} {instructor.last_name}
            </Text>
            <Text style={[
              styles.cardSubtitle,
              !isSelectable && styles.unavailableText
            ]}>
              {instructor.email}
            </Text>
            {instructor.bio && (
              <Text style={[
                styles.cardDetail,
                !isSelectable && styles.unavailableText
              ]} numberOfLines={2}>
                {instructor.bio}
              </Text>
            )}
            {statusMessage && (
              <Text style={styles.availabilityStatus}>
                {statusMessage}
              </Text>
            )}
            {!instructor.hasPackages && (
              <TouchableOpacity
                onPress={() => navigation.navigate('PackageManagement')}
                style={{ marginTop: 4 }}
              >
                <Text style={{ color: '#0284c7', fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' }}>
                  Manage Packages →
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        {selectedInstructor?.instructor_id === instructor.instructor_id && (
          <View style={styles.selectedIndicator}>
            <Ionicons name="checkmark-circle" size={24} color="#0284c7" />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  // ============== WEB LAYOUT ==============
  if (isWeb) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradient}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Student Registration</Text>
            <AllBookingsCard navigation={navigation} />
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
            {/* Step 1: Student Selection */}
            <View style={webStyles.section}>
              {renderWebSectionHeader(
                1,
                'Select Student',
                'person',
                !!selectedStudent,
                currentStep === 1,
                selectedStudent ? `${selectedStudent.name}${selectedStudent.parent_name ? ` (Parent: ${selectedStudent.parent_name})` : ''}` : null,
                () => setCurrentStep(1)
              )}
              
              {currentStep === 1 && (
                <View style={webStyles.sectionContent}>
                  {loading ? (
                    <ActivityIndicator size="large" color="#0284c7" style={{ marginVertical: 20 }} />
                  ) : (
                    <>
                      {/* Search Bar */}
                      <View style={{ zIndex: 1000, marginBottom: 12 }}>
                        <View style={[styles.searchContainer, { marginBottom: 0 }]}>
                          <Ionicons name="search" size={20} color="#64748b" />
                          <TextInput
                            style={styles.searchInput}
                            placeholder="Search by student name, email, or DOB..."
                            placeholderTextColor="#94a3b8"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            autoCorrect={false}
                          />
                          {searchQuery.length > 0 && (
                            <TouchableOpacity onPress={() => { setSearchQuery(''); setShowDropdown(false); }}>
                              <Ionicons name="close-circle" size={20} color="#94a3b8" />
                            </TouchableOpacity>
                          )}
                        </View>
                        
                        {/* Dropdown */}
                        {showDropdown && filteredStudents.length > 0 && (
                          <View style={webStyles.dropdown}>
                            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 200 }}>
                              {filteredStudents.map((student) => (
                                <TouchableOpacity
                                  key={student.id}
                                  style={[webStyles.dropdownItem, selectedStudent?.id === student.id && webStyles.dropdownItemSelected]}
                                  onPress={() => {
                                    if (student.isDependent) {
                                      setSelectedStudent({
                                        ...student.originalUser,
                                        name: student.student_name,
                                        student_name: student.student_name,
                                        dependent_id: student.dependent_id,
                                        parent_id: student.parent_id,
                                        parent_name: student.parent_name,
                                        id: student.id
                                      });
                                      setSelectedDependent(student.dependent);
                                    } else {
                                      setSelectedStudent({ ...student.originalUser, name: student.student_name, id: student.id });
                                      setSelectedDependent(null);
                                    }
                                    setShowDropdown(false);
                                    setSearchQuery(student.student_name);
                                    setCurrentStep(2); // Auto-advance
                                  }}
                                >
                                  <View style={webStyles.dropdownItemIcon}>
                                    <Ionicons name="person" size={18} color="#0284c7" />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={webStyles.dropdownItemName}>{student.student_name}</Text>
                                    {student.dob && <Text style={webStyles.dropdownItemSub}>DOB: {student.dob}</Text>}
                                    <Text style={webStyles.dropdownItemSub}>{student.email}</Text>
                                  </View>
                                </TouchableOpacity>
                              ))}
                            </ScrollView>
                          </View>
                        )}
                        
                        {searchQuery.length >= 3 && filteredStudents.length === 0 && (
                          <Text style={{ color: '#64748b', fontSize: 12, marginTop: 8 }}>No students found</Text>
                        )}
                        {searchQuery.length < 3 && !selectedStudent && (
                          <Text style={{ color: '#64748b', fontSize: 12, marginTop: 8 }}>Type at least 3 characters to search</Text>
                        )}
                      </View>
                      
                      {/* Selected student chip */}
                      {selectedStudent && (
                        <View style={webStyles.selectedChip}>
                          <Ionicons name="person-circle" size={24} color="#0284c7" />
                          <Text style={webStyles.selectedChipText}>{selectedStudent.name}</Text>
                          <TouchableOpacity onPress={() => { setSelectedStudent(null); setSelectedDependent(null); setSearchQuery(''); }}>
                            <Ionicons name="close-circle" size={20} color="#94a3b8" />
                          </TouchableOpacity>
                        </View>
                      )}
                      
                      {selectedStudent && (
                        <TouchableOpacity style={webStyles.nextStepButton} onPress={() => setCurrentStep(2)}>
                          <Text style={webStyles.nextStepButtonText}>Continue</Text>
                          <Ionicons name="arrow-forward" size={16} color="#000" />
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </View>
              )}
            </View>

            {/* Step 2: Schedule Type */}
            <View style={[webStyles.section, currentStep < 2 && webStyles.sectionDisabled]}>
              {renderWebSectionHeader(
                2,
                'Schedule Type',
                'calendar',
                !!bookingType,
                currentStep === 2,
                bookingType === 'weekly' ? 'Weekly Recurring' : bookingType === 'specific' ? 'Specific Date & Time' : null,
                () => setCurrentStep(2)
              )}
              
              {currentStep === 2 && (
                <View style={webStyles.sectionContent}>
                  <View style={webStyles.optionsRow}>
                    <TouchableOpacity
                      style={[webStyles.optionCard, bookingType === 'specific' && webStyles.optionCardSelected]}
                      onPress={() => { setBookingType('specific'); setCurrentStep(3); }}
                    >
                      <Ionicons name="calendar-outline" size={28} color={bookingType === 'specific' ? '#0284c7' : '#475569'} />
                      <Text style={[webStyles.optionTitle, bookingType === 'specific' && webStyles.optionTitleSelected]}>Specific Date & Time</Text>
                      <Text style={webStyles.optionDesc}>Choose exact dates and times</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      style={[webStyles.optionCard, bookingType === 'weekly' && webStyles.optionCardSelected]}
                      onPress={() => { setBookingType('weekly'); setCurrentStep(3); }}
                    >
                      <Ionicons name="repeat-outline" size={28} color={bookingType === 'weekly' ? '#0284c7' : '#475569'} />
                      <Text style={[webStyles.optionTitle, bookingType === 'weekly' && webStyles.optionTitleSelected]}>Weekly Recurring</Text>
                      <Text style={webStyles.optionDesc}>Same day & time every week</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Step 3: Lesson Type */}
            <View style={[webStyles.section, currentStep < 3 && webStyles.sectionDisabled]}>
              {renderWebSectionHeader(
                3,
                'Lesson Type',
                'book',
                !!selectedLessonType && (levels.length === 0 || !!selectedLevel),
                currentStep === 3,
                selectedLessonType
                  ? `${selectedLessonType.name}${selectedLevel ? ` — ${selectedLevel.name}` : ''} · $${parseFloat(selectedLessonType.base_price || 0).toFixed(2)}/session`
                  : null,
                () => setCurrentStep(3)
              )}
              
              {currentStep === 3 && (
                <View style={webStyles.sectionContent}>
                  <View style={webStyles.lessonTypeGrid}>
                    {lessonTypes.map((lt) => (
                      <TouchableOpacity
                        key={lt.type_id || lt.id}
                        style={[webStyles.lessonTypeCard, selectedLessonType?.type_id === lt.type_id && webStyles.lessonTypeCardSelected]}
                        onPress={() => {
                          handleLessonTypeSelect(lt);
                          // Auto-advance only if this subject has no curriculum levels;
                          // otherwise stay on Step 3 so user can pick a level.
                          // levels state may not be populated yet, so defer the decision.
                        }}
                      >
                        <View style={webStyles.lessonTypeIcon}>
                          <Ionicons name={getIconForLessonType(lt.icon)} size={22} color="#0284c7" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={webStyles.lessonTypeName}>{lt.name}</Text>
                          <Text style={webStyles.lessonTypePrice}>${parseFloat(lt.base_price || 0).toFixed(2)}/session</Text>
                        </View>
                        {selectedLessonType?.type_id === lt.type_id && (
                          <Ionicons name="checkmark-circle" size={20} color="#0284c7" />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Level picker — shows only when a lesson type is chosen and that subject has levels defined */}
                  {selectedLessonType && (loadingLevels || levels.length > 0) && (
                    <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        Curriculum Level
                      </Text>
                      {loadingLevels ? (
                        <ActivityIndicator size="small" color="#0284c7" style={{ marginVertical: 10 }} />
                      ) : (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                          {levels.map((lvl) => {
                            const isSel = selectedLevel?.level_id === lvl.level_id;
                            return (
                              <TouchableOpacity
                                key={lvl.level_id}
                                style={{
                                  paddingVertical: 10,
                                  paddingHorizontal: 14,
                                  borderRadius: 8,
                                  borderWidth: 1.5,
                                  borderColor: isSel ? '#16a34a' : '#cbd5e1',
                                  backgroundColor: isSel ? '#dcfce7' : '#fff',
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                                onPress={() => {
                                  setSelectedLevel(lvl);
                                  setBookingData(prev => ({ ...prev, level: lvl }));
                                  setCurrentStep(4);
                                }}
                              >
                                {isSel && <Ionicons name="checkmark-circle" size={16} color="#16a34a" />}
                                <Text style={{ fontWeight: '600', color: isSel ? '#166534' : '#334155' }}>{lvl.name}</Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                      {selectedLevel?.description ? (
                        <Text style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>{selectedLevel.description}</Text>
                      ) : null}
                    </View>
                  )}

                  {/* If the subject has no levels at all, allow advancing automatically */}
                  {selectedLessonType && !loadingLevels && levels.length === 0 && currentStep === 3 && (
                    <TouchableOpacity
                      style={{ alignSelf: 'flex-end', marginTop: 12, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: '#0284c7', borderRadius: 6 }}
                      onPress={() => setCurrentStep(4)}
                    >
                      <Text style={{ color: '#fff', fontWeight: '600' }}>Continue</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* Step 4: Instructor */}
            <View style={[webStyles.section, currentStep < 4 && webStyles.sectionDisabled]}>
              {renderWebSectionHeader(
                4,
                'Select Instructor',
                'person',
                !!selectedInstructor,
                currentStep === 4,
                selectedInstructor ? `${selectedInstructor.first_name} ${selectedInstructor.last_name}` : null,
                () => setCurrentStep(4)
              )}
              
              {currentStep === 4 && (
                <View style={webStyles.sectionContent}>
                  {loading ? (
                    <ActivityIndicator size="large" color="#0284c7" style={{ marginVertical: 20 }} />
                  ) : instructors.length > 0 ? (
                    <View style={webStyles.instructorGrid}>
                      {instructors.map((inst) => {
                        const isSelectable = inst.hasAvailability && inst.hasPackages;
                        const statusMessage = !inst.hasAvailability 
                          ? 'No availability' 
                          : !inst.hasPackages 
                            ? 'No packages configured' 
                            : null;
                        
                        return (
                          <TouchableOpacity
                            key={inst.instructor_id}
                            style={[
                              webStyles.instructorCard,
                              selectedInstructor?.instructor_id === inst.instructor_id && webStyles.instructorCardSelected,
                              !isSelectable && webStyles.instructorCardDisabled
                            ]}
                            onPress={() => {
                              if (!inst.hasAvailability) {
                                WebCompatibleAlert.alert('No Availability', 'This instructor has no available slots.');
                                return;
                              }
                              if (!inst.hasPackages) {
                                WebCompatibleAlert.alert('No Packages', `${inst.first_name} ${inst.last_name} doesn't have any packages for this subject. Choose "Any Instructor" for generic packages.`);
                                return;
                              }
                              handleInstructorSelect(inst);
                            }}
                            disabled={!isSelectable}
                          >
                            <View style={webStyles.instructorIcon}>
                              <Ionicons name="person" size={20} color={isSelectable ? "#0284c7" : "#cbd5e1"} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[webStyles.instructorName, !isSelectable && { color: '#94a3b8' }]}>
                                {inst.first_name} {inst.last_name}
                              </Text>
                              <Text style={webStyles.instructorEmail}>{inst.email}</Text>
                              {statusMessage && <Text style={{ color: '#ef4444', fontSize: 11 }}>{statusMessage}</Text>}
                              {!inst.hasPackages && (
                                <TouchableOpacity onPress={() => navigation.navigate('PackageManagement')}>
                                  <Text style={{ color: '#0284c7', fontSize: 11, fontWeight: '600', textDecorationLine: 'underline', marginTop: 2 }}>
                                    Manage Packages →
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </View>
                            {selectedInstructor?.instructor_id === inst.instructor_id && (
                              <Ionicons name="checkmark-circle" size={20} color="#0284c7" />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={{ color: '#64748b', textAlign: 'center', marginVertical: 20 }}>
                      No instructors available for {selectedLessonType?.name}
                    </Text>
                  )}
                </View>
              )}
            </View>

            {/* Step 5: Package Selection (For BOTH weekly and specific) */}
            <View style={[webStyles.section, currentStep < 5 && webStyles.sectionDisabled]}>
              {renderWebSectionHeader(
                5,
                'Choose Package',
                'pricetag',
                !!selectedPackage,
                currentStep === 5,
                selectedPackage ? `${parseInt(selectedPackage.classes) || parseInt(selectedPackage.class_count) || 0} Classes - $${parseFloat(selectedPackage.price || 0).toFixed(2)}` : null,
                () => { loadPackagesForInstructor(selectedInstructor, selectedLessonType); setCurrentStep(5); }
              )}
              
              {currentStep === 5 && (
                <View style={webStyles.sectionContent}>
                  {loadingPackages ? (
                    <ActivityIndicator size="large" color="#0284c7" style={{ marginVertical: 20 }} />
                  ) : packages.length > 0 ? (
                    <View style={webStyles.packageGrid}>
                      {packages.map((pkg) => {
                        // API returns 'classes', not 'class_count'
                        const classCount = parseInt(pkg.classes) || parseInt(pkg.class_count) || parseInt(pkg.classCount) || 1;
                        const price = parseFloat(pkg.price || 0);
                        const perClass = price / classCount;
                        const tierName = pkg.tier || pkg.tier_name || pkg.category_name || 'Standard';
                        
                        return (
                          <TouchableOpacity
                            key={pkg.package_id}
                            style={[
                              webStyles.packageCard,
                              selectedPackage?.package_id === pkg.package_id && webStyles.packageCardSelected
                            ]}
                            onPress={() => { 
                              setSelectedPackage(pkg);
                              setSelectedSpecificSlots([]); // Reset selected slots when package changes
                              // Go to step 6 for specific (Date & Time) or step 6 for weekly (Weekly Schedule)
                              setCurrentStep(6);
                            }}
                          >
                            <View style={webStyles.packageBadge}>
                              <Ionicons name="star" size={12} color="#000" />
                              <Text style={webStyles.packageBadgeText}>{tierName}</Text>
                            </View>
                            <Text style={webStyles.packageClasses}>{classCount} Classes</Text>
                            <Text style={webStyles.packagePrice}>${price.toFixed(2)}</Text>
                            <Text style={webStyles.packagePerClass}>${perClass.toFixed(2)}/class</Text>
                            {selectedPackage?.package_id === pkg.package_id && (
                              <View style={webStyles.packageCheckmark}>
                                <Ionicons name="checkmark-circle" size={20} color="#0284c7" />
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={{ color: '#64748b', textAlign: 'center', marginVertical: 20 }}>
                      No packages available for this instructor
                    </Text>
                  )}
                </View>
              )}
            </View>

            {/* Step 6: Date & Time Selection (Specific Date only) - INTERACTIVE */}
            {bookingType === 'specific' && (
              <View style={[webStyles.section, currentStep < 6 && webStyles.sectionDisabled]}>
                {renderWebSectionHeader(
                  6,
                  'Select Date & Time',
                  'calendar',
                  selectedSpecificSlots.length === getRequiredSlotCount(),
                  currentStep === 6,
                  selectedSpecificSlots.length > 0 
                    ? `${selectedSpecificSlots.length} of ${getRequiredSlotCount()} slots selected`
                    : null,
                  () => { loadAvailabilityForInstructor(selectedInstructor); setCurrentStep(6); }
                )}
                
                {currentStep === 6 && selectedInstructor && selectedPackage && (
                  <View style={webStyles.sectionContent}>
                    {/* Progress Bar */}
                    <View style={webStyles.slotProgressCompact}>
                      <Ionicons 
                        name={selectedSpecificSlots.length === getRequiredSlotCount() ? "checkmark-circle" : "information-circle"} 
                        size={16} 
                        color={selectedSpecificSlots.length === getRequiredSlotCount() ? "#22c55e" : "#0284c7"} 
                      />
                      <Text style={webStyles.slotProgressTextCompact}>
                        {selectedSpecificSlots.length}/{getRequiredSlotCount()} slots
                      </Text>
                      {selectedSpecificSlots.length > 0 && (
                        <TouchableOpacity onPress={() => setSelectedSpecificSlots([])}>
                          <Text style={webStyles.clearSlotsTextInline}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    
                    {loadingAvailability ? (
                      <ActivityIndicator size="large" color="#0284c7" style={{ marginVertical: 20 }} />
                    ) : availabilitySummary ? (
                      <View style={webStyles.dateTimeRow}>
                        {/* LEFT: Compact Calendar */}
                        <View style={webStyles.calendarColumnCompact}>
                          {availabilitySummary.allAvailableDates?.length > 0 && (
                            <>
                              {/* Calendar Header */}
                              <View style={webStyles.calendarHeaderCompact}>
                                <TouchableOpacity onPress={() => navigateMonth(-1)}>
                                  <Ionicons name="chevron-back" size={16} color="#0f172a" />
                                </TouchableOpacity>
                                <Text style={webStyles.calendarMonthTitleCompact}>
                                  {calendarMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                                </Text>
                                <TouchableOpacity onPress={() => navigateMonth(1)}>
                                  <Ionicons name="chevron-forward" size={16} color="#0f172a" />
                                </TouchableOpacity>
                              </View>
                              
                              {/* Day Labels */}
                              <View style={webStyles.calendarWeekHeaderCompact}>
                                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => (
                                  <Text key={i} style={webStyles.calendarDayLabelCompact}>{day}</Text>
                                ))}
                              </View>
                              
                              {/* Calendar Grid */}
                              <View style={webStyles.calendarGridCompact}>
                                {getCalendarDays(calendarMonth.getFullYear(), calendarMonth.getMonth()).map((item, index) => {
                                  if (!item.day) {
                                    return <View key={`empty-${index}`} style={webStyles.calendarDayCellCompact} />;
                                  }
                                  
                                  const isAvailable = isDateAvailable(item.dateString);
                                  const isPast = isPastDate(item.dateString);
                                  const isSelected = selectedSpecificDate === item.dateString;
                                  const hasSelectedSlot = selectedSpecificSlots.some(s => s.date === item.dateString);
                                  
                                  return (
                                    <TouchableOpacity
                                      key={item.dateString}
                                      style={[
                                        webStyles.calendarDayCellCompact,
                                        isAvailable && !isPast && webStyles.calendarDayCellAvailableCompact,
                                        isSelected && webStyles.calendarDayCellSelectedCompact,
                                        hasSelectedSlot && !isSelected && webStyles.calendarDayCellHasSlot,
                                        isPast && webStyles.calendarDayCellPastCompact,
                                      ]}
                                      onPress={() => isAvailable && !isPast && setSelectedSpecificDate(item.dateString)}
                                      disabled={!isAvailable || isPast}
                                    >
                                      <Text style={[
                                        webStyles.calendarDayTextCompact,
                                        isAvailable && !isPast && webStyles.calendarDayTextAvailableCompact,
                                        isSelected && webStyles.calendarDayTextSelectedCompact,
                                        hasSelectedSlot && !isSelected && webStyles.calendarDayTextHasSlot,
                                        isPast && webStyles.calendarDayTextPastCompact,
                                      ]}>
                                        {item.day}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                              
                              {/* Legend */}
                              <View style={webStyles.calendarLegendCompact}>
                                <View style={webStyles.calendarLegendItemCompact}>
                                  <View style={[webStyles.calendarLegendDotCompact, { backgroundColor: '#22c55e' }]} />
                                  <Text style={webStyles.calendarLegendTextCompact}>Avail</Text>
                                </View>
                                <View style={webStyles.calendarLegendItemCompact}>
                                  <View style={[webStyles.calendarLegendDotCompact, { backgroundColor: '#f59e0b' }]} />
                                  <Text style={webStyles.calendarLegendTextCompact}>Booked</Text>
                                </View>
                              </View>
                            </>
                          )}
                        </View>
                        
                        {/* RIGHT: Time Slots + Selected */}
                        <View style={webStyles.timeSlotsColumn}>
                          {/* Time Selection */}
                          {selectedSpecificDate ? (
                            <View style={webStyles.timeSlotsPanel}>
                              <Text style={webStyles.timePanelTitle}>
                                {(() => {
                                  const [year, month, day] = selectedSpecificDate.split('-').map(Number);
                                  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                                })()}
                              </Text>
                              
                              {(() => {
                                const groupedTimes = getTimeSlotsForDate(selectedSpecificDate);
                                const hasSlots = groupedTimes.morning.length > 0 || groupedTimes.afternoon.length > 0 || groupedTimes.evening.length > 0;
                                const canSelectMore = selectedSpecificSlots.length < getRequiredSlotCount();
                                
                                if (!hasSlots) {
                                  return <Text style={webStyles.noSlotsText}>No slots available</Text>;
                                }
                                
                                const allSlots = [
                                  ...groupedTimes.morning.map(s => ({ ...s, period: 'AM' })),
                                  ...groupedTimes.afternoon.map(s => ({ ...s, period: 'PM' })),
                                  ...groupedTimes.evening.map(s => ({ ...s, period: 'PM' }))
                                ];
                                
                                return (
                                  <View style={webStyles.timeSlotsGridCompact}>
                                    {allSlots.map((slot) => {
                                      const isSelected = isSlotSelected(selectedSpecificDate, slot.start_time);
                                      const isDisabled = !canSelectMore && !isSelected;
                                      return (
                                        <TouchableOpacity
                                          key={slot.start_time}
                                          style={[
                                            webStyles.timeSlotCompact,
                                            isSelected && webStyles.timeSlotSelectedCompact,
                                            isDisabled && webStyles.timeSlotDisabledCompact
                                          ]}
                                          onPress={() => toggleSlotSelection(selectedSpecificDate, slot)}
                                          disabled={isDisabled}
                                        >
                                          <Text style={[
                                            webStyles.timeSlotTextCompact,
                                            isSelected && webStyles.timeSlotTextSelectedCompact
                                          ]}>
                                            {slot.displayTime}
                                          </Text>
                                          {isSelected && <Ionicons name="checkmark" size={12} color="#000" />}
                                        </TouchableOpacity>
                                      );
                                    })}
                                  </View>
                                );
                              })()}
                            </View>
                          ) : (
                            <View style={webStyles.selectDatePrompt}>
                              <Ionicons name="arrow-back" size={20} color="#94a3b8" />
                              <Text style={webStyles.selectDateText}>Select a date</Text>
                            </View>
                          )}
                          
                          {/* Selected Slots List */}
                          {selectedSpecificSlots.length > 0 && (
                            <View style={webStyles.selectedSlotsCompact}>
                              <Text style={webStyles.selectedSlotsTitleCompact}>
                                <Ionicons name="checkmark-circle" size={12} color="#22c55e" /> Selected:
                              </Text>
                              <View style={webStyles.selectedSlotsListCompact}>
                                {selectedSpecificSlots
                                  .sort((a, b) => {
                                    const dateCompare = a.date.localeCompare(b.date);
                                    if (dateCompare !== 0) return dateCompare;
                                    return a.time.start_time.localeCompare(b.time.start_time);
                                  })
                                  .map((slot, index) => {
                                    const [year, month, day] = slot.date.split('-').map(Number);
                                    const dateObj = new Date(year, month - 1, day);
                                    return (
                                      <View key={`${slot.date}-${slot.time.start_time}`} style={webStyles.selectedSlotChip}>
                                        <Text style={webStyles.selectedSlotChipText}>
                                          {dateObj.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })} {formatTime12Hour(slot.time.start_time)}
                                        </Text>
                                        <TouchableOpacity
                                          onPress={() => toggleSlotSelection(slot.date, { start_time: slot.time.start_time, availability_id: slot.time.availability_id })}
                                        >
                                          <Ionicons name="close" size={12} color="#ef4444" />
                                        </TouchableOpacity>
                                      </View>
                                    );
                                  })}
                              </View>
                            </View>
                          )}
                        </View>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', marginVertical: 20 }}>
                        <Ionicons name="calendar-outline" size={32} color="#94a3b8" />
                        <Text style={{ color: '#64748b', marginTop: 8 }}>No availability in next 60 days</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* Step 6: Weekly Schedule (Weekly only) */}
            {bookingType === 'weekly' && (
              <View style={[webStyles.section, currentStep < 6 && webStyles.sectionDisabled]}>
                {renderWebSectionHeader(
                  6,
                  'Weekly Schedule',
                  'calendar',
                  !!(selectedDayOfWeek && selectedTime && weeklyStartDate),
                  currentStep === 6,
                  selectedDayOfWeek && selectedTime ? `${dayNameMap[selectedDayOfWeek]} at ${selectedTime}` : null,
                  () => setCurrentStep(6)
                )}
                
                {currentStep === 6 && (
                  <View style={webStyles.sectionContent}>
                    {/* Day of Week */}
                    <Text style={webStyles.scheduleLabel}>Day of Week</Text>
                    <View style={webStyles.dayButtonsRow}>
                      {daysOfWeek.map((day) => (
                        <TouchableOpacity
                          key={day}
                          style={[webStyles.dayButton, selectedDayOfWeek === day && webStyles.dayButtonSelected]}
                          onPress={() => setSelectedDayOfWeek(day)}
                        >
                          <Text style={[webStyles.dayButtonText, selectedDayOfWeek === day && webStyles.dayButtonTextSelected]}>
                            {day}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    
                    {/* Time - Dropdown selector */}
                    <Text style={[webStyles.scheduleLabel, { marginTop: 16 }]}>Time</Text>
                    <select
                      value={selectedTime || ''}
                      onChange={(e) => setSelectedTime(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 8,
                        padding: '12px 14px',
                        color: selectedTime ? '#0f172a' : '#94a3b8',
                        fontSize: 14,
                        width: '100%',
                        maxWidth: 200,
                        cursor: 'pointer',
                        appearance: 'none',
                        backgroundImage: 'url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2364748b\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3e%3cpolyline points=\'6 9 12 15 18 9\'%3e%3c/polyline%3e%3c/svg%3e")',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'right 12px center',
                        backgroundSize: '16px',
                        paddingRight: '40px',
                      }}
                    >
                      <option value="" disabled>Select Time</option>
                      <optgroup label="☀️ Morning (8:00 AM - 11:30 AM)">
                        {timeSlots.filter(t => parseInt(t) >= 8 && parseInt(t) < 12).map((time) => (
                          <option key={time} value={time}>{time}</option>
                        ))}
                      </optgroup>
                      <optgroup label="🌤️ Afternoon (12:00 PM - 4:30 PM)">
                        {timeSlots.filter(t => parseInt(t) >= 12 && parseInt(t) < 17).map((time) => (
                          <option key={time} value={time}>{time}</option>
                        ))}
                      </optgroup>
                      <optgroup label="🌙 Evening (5:00 PM - 9:00 PM)">
                        {timeSlots.filter(t => parseInt(t) >= 17).map((time) => (
                          <option key={time} value={time}>{time}</option>
                        ))}
                      </optgroup>
                    </select>
                    
                    {/* Start Date - Calendar picker for web */}
                    <Text style={[webStyles.scheduleLabel, { marginTop: 16 }]}>Start Date</Text>
                    <input
                      type="date"
                      value={weeklyStartDate}
                      onChange={(e) => setWeeklyStartDate(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 8,
                        padding: '12px 14px',
                        color: '#0f172a',
                        fontSize: 14,
                        width: '100%',
                        maxWidth: 200,
                        cursor: 'pointer',
                        colorScheme: 'light',
                      }}
                    />
                    
                    {/* Schedule Summary */}
                    {selectedDayOfWeek && selectedTime && weeklyStartDate && selectedPackage && (
                      <>
                        <View style={webStyles.scheduleSummary}>
                          <Ionicons name="checkmark-circle" size={26} color="#22c55e" />
                          <Text style={webStyles.scheduleSummaryText}>
                            Every {dayNameMap[selectedDayOfWeek]} at {selectedTime}, starting {getFirstClassDate(weeklyStartDate, selectedDayOfWeek)} through {weeklyEndDate}
                          </Text>
                        </View>
                        {skippedClosureDates.length > 0 && (
                          <View style={{
                            marginTop: 10,
                            padding: 12,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: '#fde68a',
                            backgroundColor: '#fffbeb',
                            flexDirection: 'row',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}>
                            <Ionicons name="information-circle" size={20} color="#b45309" />
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: '#92400e', fontSize: 13, fontWeight: '700', marginBottom: 2 }}>
                                Closure days skipped (schedule extended to keep {projectedWeeklyDates.length} classes):
                              </Text>
                              {skippedClosureDates.map((s) => (
                                <Text key={s.date} style={{ color: '#92400e', fontSize: 12 }}>
                                  • {s.date} — {s.label}
                                </Text>
                              ))}
                            </View>
                          </View>
                        )}
                      </>
                    )}
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          {/* Continue to Payment Button - Fixed at bottom */}
          <View style={webStyles.bottomBar}>
            {bookingType === 'weekly' ? (
              <TouchableOpacity
                style={[
                  webStyles.continueButton,
                  (!selectedStudent || !bookingType || !selectedLessonType || !selectedInstructor || !selectedPackage || !selectedDayOfWeek || !selectedTime || !weeklyStartDate) && webStyles.continueButtonDisabled
                ]}
                onPress={handleContinueToPayment}
                disabled={!selectedStudent || !bookingType || !selectedLessonType || !selectedInstructor || !selectedPackage || !selectedDayOfWeek || !selectedTime || !weeklyStartDate}
              >
                <Text style={webStyles.continueButtonText}>Continue to Payment</Text>
                <Ionicons name="arrow-forward" size={20} color="#000" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  webStyles.continueButton,
                  (!selectedStudent || !bookingType || !selectedLessonType || !selectedInstructor || !selectedPackage || selectedSpecificSlots.length !== getRequiredSlotCount()) && webStyles.continueButtonDisabled
                ]}
                onPress={handleContinueToPayment}
                disabled={!selectedStudent || !bookingType || !selectedLessonType || !selectedInstructor || !selectedPackage || selectedSpecificSlots.length !== getRequiredSlotCount()}
              >
                <Text style={webStyles.continueButtonText}>Continue to Payment</Text>
                <Ionicons name="arrow-forward" size={20} color="#000" />
              </TouchableOpacity>
            )}
          </View>
        </LinearGradient>

        {/* Dependent Modal - keep for web too */}
        <Modal
          visible={showDependentModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => { setShowDependentModal(false); setPendingParent(null); }}
        >
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <View style={{ backgroundColor: '#ffffff', width: '100%', maxWidth: 400, borderLeftWidth: 4, borderLeftColor: '#0284c7', borderRadius: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' }}>
                <Text style={{ color: '#0f172a', fontSize: 16, fontWeight: '700' }}>Who is this lesson for?</Text>
                <TouchableOpacity onPress={() => { setShowDependentModal(false); setPendingParent(null); }}>
                  <Ionicons name="close" size={24} color="#94a3b8" />
                </TouchableOpacity>
              </View>
              <View style={{ padding: 16 }}>
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', padding: 14, marginBottom: 8, borderRadius: 8 }}
                  onPress={() => handleDependentChoice('self')}
                >
                  <Ionicons name="person" size={20} color="#0284c7" style={{ marginRight: 12 }} />
                  <Text style={{ color: '#0f172a', flex: 1 }}>{pendingParent?.name} (themselves)</Text>
                </TouchableOpacity>
                {pendingParent?.dependents?.map((dep) => (
                  <TouchableOpacity
                    key={dep.dependent_id}
                    style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(2, 132, 199, 0.08)', padding: 14, marginBottom: 8, borderRadius: 8 }}
                    onPress={() => handleDependentChoice('dependent', dep)}
                  >
                    <Ionicons name="school" size={20} color="#0284c7" style={{ marginRight: 12 }} />
                    <Text style={{ color: '#0f172a', flex: 1 }}>{dep.first_name} {dep.last_name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // ============== MOBILE LAYOUT (Original) ==============
  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradient}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => {
              if (currentStep === 1) {
                navigation.goBack();
              } else {
                handlePrevStep();
              }
            }}
          >
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Student Registration</Text>
          <AllBookingsCard navigation={navigation} />
        </View>

        {/* Progress Indicator */}
        {renderProgressIndicator()}

        {/* Student Name Banner - shown on steps 2, 3, 4 */}
        {currentStep > 1 && selectedStudent && (
          <View style={styles.studentBanner}>
            <Ionicons name="person-circle" size={22} color={ACCENT_CYAN} />
            <Text style={styles.studentBannerText}>
              Booking for: <Text style={styles.studentBannerName}>{selectedStudent?.name}</Text>
            </Text>
            {selectedStudent?.parent_name && (
              <Text style={styles.studentBannerParent}>(Parent: {selectedStudent.parent_name})</Text>
            )}
          </View>
        )}

        {/* Content */}
        <View style={styles.content}>
          {/* Step 1: Student Selection */}
          {currentStep === 1 && (
            <>
              {loading ? (
                <View style={styles.stepContainer}>
                  <Text style={styles.stepTitle}>Select Student</Text>
                  <Text style={styles.stepSubtitle}>Choose a student to register for lessons</Text>
                  <ActivityIndicator size="large" color="#0284c7" style={styles.loader} />
                </View>
              ) : (
                <View style={{ flex: 1, padding: 16 }}>
                  <Text style={styles.stepTitle}>Select Student</Text>
                  <Text style={styles.stepSubtitle}>Choose a student to register for lessons</Text>
                  
                  {/* Search Bar with Dropdown */}
                  <View style={{ marginTop: 16, zIndex: 1000 }}>
                    <View style={[styles.searchContainer, { marginBottom: 0 }]}>
                      <Ionicons name="search" size={20} color="#64748b" />
                      <TextInput
                        style={styles.searchInput}
                        placeholder="Search by student name, email, or DOB..."
                        placeholderTextColor="#94a3b8"
                        value={searchQuery}
                        onChangeText={(text) => {
                          setSearchQuery(text);
                        }}
                        autoCorrect={false}
                      />
                      {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => {
                          setSearchQuery('');
                          setShowDropdown(false);
                        }}>
                          <Ionicons name="close-circle" size={20} color="#94a3b8" />
                        </TouchableOpacity>
                      )}
                    </View>
                    
                    {/* Dropdown Results */}
                    {showDropdown && filteredStudents.length > 0 && (
                      <View style={{
                        backgroundColor: '#ffffff',
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: 'rgba(2, 132, 199, 0.3)',
                        maxHeight: 300,
                        marginTop: 4,
                        overflow: 'hidden'
                      }}>
                        <ScrollView nestedScrollEnabled={true} keyboardShouldPersistTaps="handled">
                          {filteredStudents.map((student) => (
                            <TouchableOpacity
                              key={student.id}
                              style={{
                                padding: 14,
                                borderBottomWidth: 1,
                                borderBottomColor: '#e2e8f0',
                                flexDirection: 'row',
                                alignItems: 'center',
                                backgroundColor: selectedStudent?.id === student.id ? 'rgba(2, 132, 199, 0.1)' : 'transparent'
                              }}
                              onPress={() => {
                                // Handle selection based on whether it's a dependent or direct student
                                if (student.isDependent) {
                                  // Set up as booking for dependent
                                  setSelectedStudent({
                                    ...student.originalUser,
                                    name: student.student_name,
                                    student_name: student.student_name,
                                    dependent_id: student.dependent_id,
                                    parent_id: student.parent_id,
                                    parent_name: student.parent_name,
                                    id: student.id
                                  });
                                  setSelectedDependent(student.dependent);
                                } else {
                                  // Direct student selection
                                  setSelectedStudent({
                                    ...student.originalUser,
                                    name: student.student_name,
                                    id: student.id
                                  });
                                  setSelectedDependent(null);
                                }
                                setShowDropdown(false);
                                setSearchQuery(student.student_name);
                              }}
                            >
                              <View style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                                backgroundColor: 'rgba(2, 132, 199, 0.15)',
                                justifyContent: 'center',
                                alignItems: 'center',
                                marginRight: 12
                              }}>
                                <Ionicons name="person" size={20} color="#0284c7" />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={{ color: '#0f172a', fontSize: 15, fontWeight: '600' }}>{student.student_name}</Text>
                                {student.dob && (
                                  <Text style={{ color: '#64748b', fontSize: 12 }}>
                                    DOB: {student.dob}
                                  </Text>
                                )}
                                <Text style={{ color: '#94a3b8', fontSize: 11 }}>{student.email}</Text>
                              </View>
                              {selectedStudent?.id === student.id && (
                                <Ionicons name="checkmark-circle" size={22} color="#0284c7" />
                              )}
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                    
                    {/* No results message */}
                    {searchQuery.length >= 3 && filteredStudents.length === 0 && (
                      <View style={{
                        backgroundColor: '#f8fafc',
                        borderRadius: 8,
                        padding: 16,
                        marginTop: 4,
                        alignItems: 'center'
                      }}>
                        <Ionicons name="search-outline" size={24} color="#94a3b8" />
                        <Text style={{ color: '#64748b', fontSize: 13, marginTop: 8 }}>
                          No students found matching "{searchQuery}"
                        </Text>
                      </View>
                    )}
                    
                    {/* Helper text */}
                    {searchQuery.length < 3 && !selectedStudent && (
                      <Text style={{ color: '#64748b', fontSize: 12, marginTop: 8, textAlign: 'center' }}>
                        Type at least 3 characters to search by name, email, or DOB
                      </Text>
                    )}
                  </View>
                  
                  {/* Selected Student Card */}
                  {selectedStudent && (
                    <View style={{
                      marginTop: 24,
                      backgroundColor: 'rgba(2, 132, 199, 0.08)',
                      borderRadius: 12,
                      padding: 16,
                      borderWidth: 1,
                      borderColor: 'rgba(2, 132, 199, 0.2)'
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <Ionicons name="checkmark-circle" size={20} color="#0284c7" />
                        <Text style={{ color: '#0284c7', fontSize: 13, fontWeight: '600', marginLeft: 8, textTransform: 'uppercase', letterSpacing: 1 }}>
                          Selected Student
                        </Text>
                      </View>
                      
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{
                          width: 50,
                          height: 50,
                          borderRadius: 25,
                          backgroundColor: 'rgba(2, 132, 199, 0.15)',
                          justifyContent: 'center',
                          alignItems: 'center',
                          marginRight: 14
                        }}>
                          <Ionicons name="person" size={26} color="#0284c7" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: '#0f172a', fontSize: 18, fontWeight: '700' }}>{selectedStudent.name}</Text>
                          <Text style={{ color: '#64748b', fontSize: 13 }}>{selectedStudent.email}</Text>
                          {selectedDependent && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                              <Ionicons name="school" size={14} color="#0284c7" />
                              <Text style={{ color: '#0284c7', fontSize: 12, marginLeft: 4 }}>
                                Booking for: {selectedDependent.first_name} {selectedDependent.last_name}
                              </Text>
                            </View>
                          )}
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedStudent(null);
                            setSelectedDependent(null);
                            setSearchQuery('');
                          }}
                          style={{ padding: 8 }}
                        >
                          <Ionicons name="close-circle" size={24} color="#94a3b8" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              )}
            </>
          )}

          {/* Step 2: Booking Type Selection */}
          {currentStep === 2 && (
            <ScrollView style={styles.flatList} contentContainerStyle={styles.listContainer}>
              <View style={styles.headerComponent}>
                <Text style={styles.stepTitle}>Schedule Type</Text>
                <Text style={styles.stepSubtitle}>How would you like to schedule lessons for {selectedStudent?.name}?</Text>
              </View>
              
              {/* Booking Type Options */}
              <View style={styles.bookingTypeContainer}>
                <TouchableOpacity
                  style={[styles.bookingTypeCard, bookingType === 'specific' && styles.bookingTypeCardSelected]}
                  onPress={() => setBookingType('specific')}
                >
                  <Ionicons name="calendar-outline" size={32} color={bookingType === 'specific' ? ACCENT_CYAN : '#fff'} />
                  <Text style={[styles.bookingTypeTitle, bookingType === 'specific' && styles.bookingTypeTitleSelected]}>
                    Specific Date & Time
                  </Text>
                  <Text style={styles.bookingTypeDesc}>
                    Book lessons on specific dates. Choose exact dates and times for each lesson.
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.bookingTypeCard, bookingType === 'weekly' && styles.bookingTypeCardSelected]}
                  onPress={() => setBookingType('weekly')}
                >
                  <Ionicons name="repeat-outline" size={32} color={bookingType === 'weekly' ? ACCENT_CYAN : '#fff'} />
                  <Text style={[styles.bookingTypeTitle, bookingType === 'weekly' && styles.bookingTypeTitleSelected]}>
                    Weekly Recurring
                  </Text>
                  <Text style={styles.bookingTypeDesc}>
                    Same day & time every week. Great for ongoing lessons.
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {/* Step 3: Lesson Type Selection */}
          {currentStep === 3 && (
            <FlatList
              data={lessonTypes}
              keyExtractor={(item) => item.type_id?.toString() || item.id?.toString()}
              renderItem={renderLessonTypeCard}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContainer}
              style={styles.flatList}
              ListHeaderComponent={() => (
                <View style={styles.headerComponent}>
                  <Text style={styles.stepTitle}>Select Lesson Type</Text>
                  <Text style={styles.stepSubtitle}>Choose the type of lesson for {selectedStudent?.name}</Text>
                </View>
              )}
              ListFooterComponent={() => (
                selectedLessonType && (loadingLevels || levels.length > 0) ? (
                  <View style={{
                    marginTop: 12,
                    marginHorizontal: 4,
                    backgroundColor: '#ffffff',
                    borderRadius: 14,
                    padding: 16,
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                  }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Curriculum Level
                    </Text>
                    <Text style={{ fontSize: 13, color: '#475569', marginBottom: 10 }}>
                      Pick the level that matches {selectedStudent?.name || 'the student'}
                    </Text>
                    {loadingLevels ? (
                      <ActivityIndicator size="small" color="#0284c7" style={{ marginVertical: 10 }} />
                    ) : (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                        {levels.map((lvl) => {
                          const isSel = selectedLevel?.level_id === lvl.level_id;
                          return (
                            <TouchableOpacity
                              key={lvl.level_id}
                              onPress={() => setSelectedLevel(lvl)}
                              style={{
                                paddingVertical: 10,
                                paddingHorizontal: 14,
                                borderRadius: 999,
                                borderWidth: 2,
                                borderColor: isSel ? '#16a34a' : '#cbd5e1',
                                backgroundColor: isSel ? '#16a34a' : '#f8fafc',
                                marginRight: 8,
                                marginBottom: 8,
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
                ) : null
              )}
            />
          )}

          {/* Step 4: Instructor Selection */}
          {currentStep === 4 && (
            <>
              {loading ? (
                <View style={styles.stepContainer}>
                  <Text style={styles.stepTitle}>Select Instructor</Text>
                  <Text style={styles.stepSubtitle}>
                    Choose an instructor for {selectedLessonType?.name} lessons
                  </Text>
                  <ActivityIndicator size="large" color="#fff" style={styles.loader} />
                </View>
              ) : instructors.length > 0 ? (
                <FlatList
                  data={instructors}
                  keyExtractor={(item) => item.instructor_id?.toString()}
                  renderItem={renderInstructorCard}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.listContainer}
                  style={styles.flatList}
                  ListHeaderComponent={() => (
                    <View style={styles.headerComponent}>
                      <Text style={styles.stepTitle}>Select Instructor</Text>
                      <Text style={styles.stepSubtitle}>
                        Choose an instructor for {selectedLessonType?.name} lessons
                      </Text>
                    </View>
                  )}
                />
              ) : (
                <View style={styles.stepContainer}>
                  <Text style={styles.stepTitle}>Select Instructor</Text>
                  <Text style={styles.stepSubtitle}>
                    Choose an instructor for {selectedLessonType?.name} lessons
                  </Text>
                  <View style={styles.emptyContainer}>
                    <Ionicons name="person-remove" size={64} color="rgba(255, 255, 255, 0.5)" />
                    <Text style={styles.emptyText}>
                      No instructors available for {selectedLessonType?.name}
                    </Text>
                  </View>
                </View>
              )}
            </>
          )}
        </View>

        {/* Next Button */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              (currentStep === 1 && !selectedStudent) ||
              (currentStep === 2 && !bookingType) ||
              (currentStep === 3 && !selectedLessonType) ||
              (currentStep === 4 && !selectedInstructor) ? styles.nextButtonDisabled : null
            ]}
            onPress={handleNextStep}
            disabled={
              (currentStep === 1 && !selectedStudent) ||
              (currentStep === 2 && !bookingType) ||
              (currentStep === 3 && !selectedLessonType) ||
              (currentStep === 4 && !selectedInstructor)
            }
          >
            <Text style={styles.nextButtonText}>
              {currentStep === 4 ? 'Continue to Booking' : 'Next'}
            </Text>
            <Ionicons name="arrow-forward" size={20} color="#0f172a" />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Dependent Selection Modal */}
      <Modal
        visible={showDependentModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setShowDependentModal(false);
          setPendingParent(null);
        }}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#ffffff', width: '100%', maxWidth: 400, borderLeftWidth: 4, borderLeftColor: '#0284c7' }}>
            {/* Modal Header */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.1)' }}>
              <Text style={{ color: '#1e293b', fontSize: 16, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 }}>Who is this lesson for?</Text>
              <TouchableOpacity onPress={() => { setShowDependentModal(false); setPendingParent(null); }}>
                <Ionicons name="close" size={24} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 16 }}>
              <Text style={{ color: '#94a3b8', fontSize: 13, marginBottom: 16 }}>
                {pendingParent?.name} is a parent account. Select who the lesson is for:
              </Text>

              {/* Book for parent themselves */}
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.03)', padding: 14, marginBottom: 8 }}
                onPress={() => handleDependentChoice('self')}
              >
                <View style={{ width: 36, height: 36, backgroundColor: 'rgba(2,132,199,0.15)', justifyContent: 'center', alignItems: 'center', marginRight: 12 }}>
                  <Ionicons name="person" size={20} color="#0284c7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#1e293b', fontSize: 14, fontWeight: '600' }}>{pendingParent?.name}</Text>
                  <Text style={{ color: '#94a3b8', fontSize: 11 }}>Book for themselves</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
              </TouchableOpacity>

              {/* Divider */}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 12 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(0,0,0,0.1)' }} />
                <Text style={{ color: '#64748b', fontSize: 11, marginHorizontal: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Dependents</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(0,0,0,0.1)' }} />
              </View>

              {/* Dependent list */}
              {pendingParent?.dependents?.map((dep) => (
                <TouchableOpacity
                  key={dep.dependent_id}
                  style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(2,132,199,0.08)', padding: 14, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: '#0284c7' }}
                  onPress={() => handleDependentChoice('dependent', dep)}
                >
                  <View style={{ width: 36, height: 36, backgroundColor: 'rgba(2,132,199,0.15)', justifyContent: 'center', alignItems: 'center', marginRight: 12 }}>
                    <Ionicons name="school" size={20} color="#0284c7" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#1e293b', fontSize: 14, fontWeight: '600' }}>{dep.first_name} {dep.last_name}</Text>
                    <Text style={{ color: '#0284c7', fontSize: 11 }}>Dependent</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#0284c7" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Availability Conflict Modal */}
      <Modal
        visible={showAvailabilityConflict}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowAvailabilityConflict(false)}
      >
        <View style={styles.conflictModalOverlay}>
          <View style={styles.conflictModalContent}>
            <View style={styles.conflictModalHeader}>
              <View style={styles.conflictIconContainer}>
                <Ionicons name="warning-outline" size={32} color="#f59e0b" />
              </View>
              <Text style={styles.conflictTitle}>Instructor Unavailable</Text>
              <TouchableOpacity 
                style={styles.conflictCloseBtn}
                onPress={() => setShowAvailabilityConflict(false)}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
            
            {availabilityConflictData && (
              <ScrollView style={styles.conflictScrollView} showsVerticalScrollIndicator={false}>
                {/* Current Selection Summary */}
                <View style={styles.conflictInfoBox}>
                  <Text style={styles.conflictInfoTitle}>Selected Schedule</Text>
                  <Text style={styles.conflictInfoText}>
                    <Ionicons name="person-outline" size={16} color={ACCENT_CYAN} /> {availabilityConflictData.instructor?.first_name} {availabilityConflictData.instructor?.last_name}
                  </Text>
                  <Text style={styles.conflictInfoText}>
                    <Ionicons name="calendar-outline" size={16} color={ACCENT_CYAN} /> {availabilityConflictData.selectedDay} at {availabilityConflictData.selectedTime}
                  </Text>
                </View>
                
                {/* Conflict Message */}
                <View style={styles.conflictMessage}>
                  <Ionicons name="alert-circle" size={20} color="#f59e0b" />
                  <Text style={styles.conflictMessageText}>
                    {availabilityConflictData.message}
                  </Text>
                </View>
                
                {/* Section: Instructor's Available Slots */}
                {availabilityConflictData.instructor_available_slots && availabilityConflictData.instructor_available_slots.length > 0 && (
                  <View style={styles.conflictSection}>
                    <Text style={styles.conflictSectionTitle}>
                      <Ionicons name="time-outline" size={18} color={ACCENT_CYAN} /> {availabilityConflictData.instructor?.first_name}'s Available Slots
                    </Text>
                    <Text style={styles.conflictSectionSubtitle}>
                      Tap a slot to change your booking schedule (swipe to see more →)
                    </Text>
                    <ScrollView 
                      horizontal 
                      showsHorizontalScrollIndicator={true}
                      nestedScrollEnabled={true}
                      style={styles.slotsScrollView}
                      contentContainerStyle={styles.slotsContentContainer}
                    >
                      {availabilityConflictData.instructor_available_slots.slice(0, 15).map((slot, index) => {
                        const dayName = slot.day_name || 'Unknown';
                        const dateStr = slot.availability_date || '';
                        const startTime = slot.start_time ? slot.start_time.substring(0, 5) : '';
                        
                        return (
                          <TouchableOpacity
                            key={index}
                            style={styles.slotCard}
                            onPress={() => handleChangeSchedule(dayName, startTime)}
                          >
                            <Text style={styles.slotDay}>{dayName}</Text>
                            <Text style={styles.slotDate}>{dateStr}</Text>
                            <Text style={styles.slotTime}>{startTime}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
                
                {/* Section: Alternative Instructors */}
                {availabilityConflictData.alternative_instructors && availabilityConflictData.alternative_instructors.length > 0 && (
                  <View style={styles.conflictSection}>
                    <Text style={styles.conflictSectionTitle}>
                      <Ionicons name="people-outline" size={18} color={ACCENT_CYAN} /> Alternative Instructors
                    </Text>
                    <Text style={styles.conflictSectionSubtitle}>
                      Available on {availabilityConflictData.selectedDay} at {availabilityConflictData.selectedTime}
                    </Text>
                    {availabilityConflictData.alternative_instructors.map((altInst, index) => (
                      <TouchableOpacity
                        key={altInst.instructor_id}
                        style={styles.altInstructorCard}
                        onPress={() => handleSelectAlternativeInstructor(altInst)}
                      >
                        <View style={styles.altInstructorInfo}>
                          <Ionicons name="person-circle-outline" size={36} color={ACCENT_CYAN} />
                          <View style={styles.altInstructorText}>
                            <Text style={styles.altInstructorName}>{altInst.name}</Text>
                            <Text style={styles.altInstructorCoverage}>
                              {altInst.coverage_percent}% coverage ({altInst.available_count} of {altInst.total_requested} dates)
                            </Text>
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={24} color="rgba(255,255,255,0.5)" />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                
                {/* Proceed Anyway Button */}
                <TouchableOpacity
                  style={styles.proceedAnywayBtn}
                  onPress={() => {
                    setSelectedInstructor(availabilityConflictData.instructor);
                    setBookingData(prev => ({ ...prev, instructor: availabilityConflictData.instructor }));
                    setSkipAvailabilityCheck(true);  // Flag to skip availability check on Payment screen
                    setShowAvailabilityConflict(false);
                    setAvailabilityConflictData(null);
                  }}
                >
                  <Ionicons name="alert-circle-outline" size={20} color="#f59e0b" />
                  <Text style={styles.proceedAnywayText}>Proceed Anyway (Assign instructor later)</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Loading Overlay for Availability Check */}
      {validatingAvailability && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={ACCENT_CYAN} />
            <Text style={styles.loadingText}>Checking availability...</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

// Theme colors matching HomeScreen
const ACCENT_CYAN = '#0284c7';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backButton: {
    padding: 8,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  headerSpacer: {
    width: 40,
  },
  progressContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 40,
    paddingVertical: 20,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  progressStep: {
    alignItems: 'center',
  },
  progressDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressDotActive: {
    backgroundColor: ACCENT_CYAN,
  },
  progressDotInactive: {
    backgroundColor: '#e2e8f0',
  },
  progressNumber: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  progressNumberActive: {
    color: '#ffffff',
  },
  progressNumberInactive: {
    color: '#64748b',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  progressLabelActive: {
    color: '#0f172a',
  },
  progressLabelInactive: {
    color: '#64748b',
  },
  studentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
    borderRadius: 0,
    marginHorizontal: 20,
    marginBottom: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    gap: 8,
  },
  studentBannerText: {
    color: '#475569',
    fontSize: 14,
  },
  studentBannerName: {
    color: ACCENT_CYAN,
    fontWeight: '700',
    fontSize: 15,
  },
  studentBannerParent: {
    color: '#64748b',
    fontSize: 12,
    marginLeft: 4,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  stepContainer: {
    flex: 1,
  },
  flatList: {
    flex: 1,
  },
  headerComponent: {
    marginBottom: 20,
  },
  stepTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  stepSubtitle: {
    fontSize: 15,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: '#0f172a',
    fontSize: 16,
  },
  listContainer: {
    paddingBottom: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  selectedCard: {
    borderWidth: 2,
    borderColor: ACCENT_CYAN,
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
  },
  unavailableCard: {
    opacity: 0.5,
    backgroundColor: '#f8fafc',
  },
  unavailableText: {
    color: '#94a3b8',
  },
  availabilityStatus: {
    fontSize: 12,
    color: '#ef4444',
    fontStyle: 'italic',
    marginTop: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  cardDetail: {
    fontSize: 13,
    color: '#64748b',
  },
  cardPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#22c55e',
    marginTop: 4,
  },
  selectedIndicator: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
  loader: {
    marginTop: 50,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    marginTop: 16,
  },
  buttonContainer: {
    padding: 20,
  },
  nextButton: {
    backgroundColor: ACCENT_CYAN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 0,
    shadowColor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  nextButtonDisabled: {
    backgroundColor: 'rgba(2, 132, 199, 0.4)',
    shadowOpacity: 0,
  },
  nextButtonText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#000',
    marginRight: 8,
  },
  
  // Booking Type Styles
  bookingTypeContainer: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 8,
  },
  bookingTypeCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  bookingTypeCardSelected: {
    borderColor: ACCENT_CYAN,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  bookingTypeTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
    marginTop: 12,
    marginBottom: 6,
  },
  bookingTypeTitleSelected: {
    color: ACCENT_CYAN,
  },
  bookingTypeDesc: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 20,
  },
  
  // Availability Conflict Modal Styles
  conflictModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  conflictModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  conflictModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  conflictIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  conflictTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#f59e0b',
  },
  conflictCloseBtn: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  conflictScrollView: {
    padding: 16,
  },
  conflictInfoBox: {
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  conflictInfoTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  conflictInfoText: {
    fontSize: 15,
    color: '#0f172a',
    marginBottom: 4,
  },
  conflictMessage: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  conflictMessageText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: '#fbbf24',
    lineHeight: 20,
  },
  conflictSection: {
    marginBottom: 16,
  },
  conflictSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0284c7',
    marginBottom: 4,
  },
  conflictSectionSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 12,
  },
  slotsScrollView: {
    marginHorizontal: -4,
    flexGrow: 0,
  },
  slotsContentContainer: {
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  slotCard: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 6,
    alignItems: 'center',
    minWidth: 90,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
  },
  slotDay: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0284c7',
    marginBottom: 2,
  },
  slotDate: {
    fontSize: 11,
    color: '#475569',
    marginBottom: 4,
  },
  slotTime: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  altInstructorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  altInstructorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  altInstructorText: {
    marginLeft: 12,
    flex: 1,
  },
  altInstructorName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 2,
  },
  altInstructorCoverage: {
    fontSize: 12,
    color: '#475569',
  },
  proceedAnywayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    padding: 14,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  proceedAnywayText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#f59e0b',
    fontWeight: '500',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#0f172a',
  },
});

// Web-specific styles
const webStyles = StyleSheet.create({
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionDisabled: {
    opacity: 0.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#f8fafc',
  },
  sectionHeaderActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(2, 132, 199, 0.2)',
  },
  sectionHeaderCompleted: {
    backgroundColor: 'rgba(2, 132, 199, 0.05)',
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  stepBadgeCompleted: {
    backgroundColor: '#0284c7',
  },
  stepBadgeActive: {
    backgroundColor: '#0284c7',
  },
  stepBadgeText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600',
  },
  stepBadgeTextActive: {
    color: '#ffffff',
  },
  sectionTitle: {
    color: '#475569',
    fontSize: 15,
    fontWeight: '600',
  },
  sectionTitleActive: {
    color: '#0f172a',
  },
  sectionSummary: {
    color: '#0284c7',
    fontSize: 13,
    marginTop: 2,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 6,
  },
  editButtonText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionContent: {
    padding: 16,
    paddingTop: 12,
  },
  dropdown: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  dropdownItemSelected: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
  },
  dropdownItemIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  dropdownItemName: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
  },
  dropdownItemSub: {
    color: '#64748b',
    fontSize: 11,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
  },
  selectedChipText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  nextStepButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginTop: 12,
    alignSelf: 'flex-end',
    gap: 6,
  },
  nextStepButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  optionCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  optionCardSelected: {
    borderColor: '#0284c7',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  optionTitle: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'center',
  },
  optionTitleSelected: {
    color: '#0284c7',
  },
  optionDesc: {
    color: '#64748b',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  lessonTypeGrid: {
    gap: 8,
  },
  lessonTypeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  lessonTypeCardSelected: {
    borderColor: '#0284c7',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  lessonTypeIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  lessonTypeName: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '600',
  },
  lessonTypePrice: {
    color: '#22c55e',
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  instructorGrid: {
    gap: 8,
  },
  instructorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  instructorCardSelected: {
    borderColor: '#0284c7',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  instructorCardDisabled: {
    opacity: 0.5,
  },
  instructorIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  instructorName: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
  },
  instructorEmail: {
    color: '#64748b',
    fontSize: 12,
  },
  // Package styles
  packageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  packageCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    minWidth: 140,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    position: 'relative',
  },
  packageCardSelected: {
    borderColor: '#22c55e',
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
  },
  packageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fbbf24',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    alignSelf: 'flex-start',
    gap: 4,
    marginBottom: 8,
  },
  packageBadgeText: {
    color: '#000',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  packageClasses: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  packagePrice: {
    color: '#22c55e',
    fontSize: 20,
    fontWeight: '700',
  },
  packagePerClass: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 4,
  },
  packageCheckmark: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  // Schedule styles
  scheduleLabel: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dayButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dayButtonSelected: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  dayButtonText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '600',
  },
  dayButtonTextSelected: {
    color: '#ffffff',
  },
  // Time grouped layout (Morning/Afternoon/Evening)
  timeGroupContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  timeGroup: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
  },
  timeGroupLabel: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timeGroupButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  timeChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#f1f5f9',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeChipSelected: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  timeChipText: {
    color: '#0f172a',
    fontSize: 11,
    fontWeight: '500',
  },
  timeChipTextSelected: {
    color: '#ffffff',
  },
  // Legacy time grid styles (kept for compatibility)
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  timeGridButton: {
    width: 'calc(25% - 6px)',
    minWidth: 60,
    paddingVertical: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  timeGridButtonSelected: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  timeGridButtonText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '600',
  },
  timeGridButtonTextSelected: {
    color: '#ffffff',
  },
  // Legacy time styles (kept for compatibility)
  timeScrollView: {
    marginHorizontal: -4,
  },
  timeButtonsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 4,
  },
  timeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeButtonSelected: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  timeButtonText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '500',
  },
  timeButtonTextSelected: {
    color: '#ffffff',
  },
  dateInput: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#0f172a',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  scheduleSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    gap: 12,
    borderWidth: 2,
    borderColor: '#22c55e',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  scheduleSummaryText: {
    color: '#166534',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    lineHeight: 22,
  },
  // Availability styles (Specific Date flow)
  availabilityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  availabilityInstructorName: {
    color: '#1e293b',
    fontSize: 16,
    fontWeight: '700',
  },
  availabilityLessonRate: {
    color: '#22c55e',
    fontSize: 13,
    marginTop: 2,
  },
  availabilityDetails: {
    gap: 16,
  },
  availabilityStats: {
    flexDirection: 'row',
    gap: 12,
  },
  availabilityStat: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
  },
  availabilityStatNumber: {
    color: '#22c55e',
    fontSize: 28,
    fontWeight: '700',
  },
  availabilityStatLabel: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    marginTop: 4,
  },
  nextAvailableDates: {
    marginTop: 4,
  },
  nextAvailableTitle: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dateChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  dateChipText: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '500',
  },
  
  // Interactive Date Selection
  dateSelectionSection: {
    marginTop: 16,
  },
  dateSelectionTitle: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  dateChipsScroll: {
    marginHorizontal: -8,
  },
  selectableDateChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    minWidth: 90,
  },
  selectableDateChipSelected: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderColor: '#0284c7',
  },
  selectableDateChipText: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: '600',
  },
  selectableDateChipTextSelected: {
    color: '#0284c7',
  },
  selectableDateChipSlots: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 10,
    marginTop: 2,
  },
  selectableDateChipSlotsSelected: {
    color: 'rgba(2, 132, 199, 0.8)',
  },
  
  // Calendar Styles
  calendarSection: {
    marginTop: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  calendarNavButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  calendarMonthTitle: {
    color: '#1e293b',
    fontSize: 16,
    fontWeight: '600',
  },
  calendarWeekHeader: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calendarDayLabel: {
    flex: 1,
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    fontWeight: '500',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 2,
  },
  calendarDayCell: {
    width: '14.28%', // 100% / 7 days
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayCellAvailable: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderRadius: 8,
  },
  calendarDayCellSelected: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
  },
  calendarDayCellPast: {
    opacity: 0.3,
  },
  calendarDayText: {
    color: 'rgba(255, 255, 255, 0.3)',
    fontSize: 14,
    fontWeight: '500',
  },
  calendarDayTextAvailable: {
    color: '#22c55e',
    fontWeight: '600',
  },
  calendarDayTextSelected: {
    color: '#000',
    fontWeight: '700',
  },
  calendarDayTextPast: {
    color: 'rgba(255, 255, 255, 0.2)',
  },
  calendarDayTextUnavailable: {
    color: 'rgba(255, 255, 255, 0.3)',
  },
  calendarSlotCount: {
    color: 'rgba(34, 197, 94, 0.8)',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
  },
  calendarSlotCountSelected: {
    color: 'rgba(0, 0, 0, 0.6)',
  },
  calendarLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  calendarLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  calendarLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  calendarLegendText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 11,
  },
  
  // Interactive Time Selection
  timeSelectionSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  timeSelectionTitle: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },
  timeGroupsContainer: {
    gap: 16,
  },
  timeGroup: {
    marginBottom: 8,
  },
  timeGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  timeGroupTitle: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '500',
  },
  timeSlotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeSlotButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    minWidth: 85,
    alignItems: 'center',
  },
  timeSlotButtonSelected: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderColor: '#0284c7',
  },
  timeSlotText: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: '500',
  },
  timeSlotTextSelected: {
    color: '#0284c7',
    fontWeight: '600',
  },
  
  // Selected Slot Summary
  selectedSlotSummary: {
    marginTop: 16,
    padding: 12,
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedSlotText: {
    color: '#22c55e',
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  
  // Multi-select slot progress styles
  slotProgressContainer: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 10,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
  },
  slotProgressInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slotProgressText: {
    color: '#0284c7',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    marginLeft: 10,
  },
  clearSlotsButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderRadius: 6,
  },
  clearSlotsText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '600',
  },
  
  // Time slot disabled state
  timeSlotButtonDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    opacity: 0.5,
  },
  timeSlotTextDisabled: {
    color: 'rgba(255, 255, 255, 0.3)',
  },
  
  // Selected slots summary list
  selectedSlotsSummary: {
    marginTop: 16,
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  selectedSlotsSummaryTitle: {
    color: '#22c55e',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  selectedSlotsList: {
    gap: 8,
  },
  selectedSlotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  selectedSlotItemText: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: '500',
  },
  removeSlotButton: {
    padding: 4,
  },
  
  // Compact Side-by-Side Layout Styles
  slotProgressCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  slotProgressTextCompact: {
    color: '#0284c7',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  clearSlotsTextInline: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '600',
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 16,
  },
  calendarColumnCompact: {
    width: 220,
    flexShrink: 0,
  },
  calendarHeaderCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarMonthTitleCompact: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: '600',
  },
  calendarWeekHeaderCompact: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calendarDayLabelCompact: {
    flex: 1,
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 10,
    fontWeight: '500',
  },
  calendarGridCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDayCellCompact: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayCellAvailableCompact: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderRadius: 4,
  },
  calendarDayCellSelectedCompact: {
    backgroundColor: '#0284c7',
    borderRadius: 4,
  },
  calendarDayCellHasSlot: {
    backgroundColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: 4,
  },
  calendarDayCellPastCompact: {
    opacity: 0.3,
  },
  calendarDayTextCompact: {
    color: 'rgba(255, 255, 255, 0.3)',
    fontSize: 12,
    fontWeight: '500',
  },
  calendarDayTextAvailableCompact: {
    color: '#22c55e',
    fontWeight: '600',
  },
  calendarDayTextSelectedCompact: {
    color: '#000',
    fontWeight: '700',
  },
  calendarDayTextHasSlot: {
    color: '#f59e0b',
    fontWeight: '700',
  },
  calendarDayTextPastCompact: {
    color: 'rgba(255, 255, 255, 0.2)',
  },
  calendarLegendCompact: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  calendarLegendItemCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  calendarLegendDotCompact: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  calendarLegendTextCompact: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 9,
  },
  timeSlotsColumn: {
    flex: 1,
    minWidth: 0,
  },
  timeSlotsPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  timePanelTitle: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  noSlotsText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 8,
  },
  timeSlotsGridCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  timeSlotCompact: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeSlotSelectedCompact: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  timeSlotDisabledCompact: {
    opacity: 0.3,
  },
  timeSlotTextCompact: {
    color: '#1e293b',
    fontSize: 11,
    fontWeight: '500',
  },
  timeSlotTextSelectedCompact: {
    color: '#000',
    fontWeight: '600',
  },
  selectDatePrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 8,
  },
  selectDateText: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 13,
  },
  selectedSlotsCompact: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.2)',
  },
  selectedSlotsTitleCompact: {
    color: '#22c55e',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
  },
  selectedSlotsListCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  selectedSlotChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 4,
    gap: 4,
  },
  selectedSlotChipText: {
    color: '#1e293b',
    fontSize: 11,
    fontWeight: '500',
  },
  
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingVertical: 14,
    gap: 8,
  },
  continueButtonDisabled: {
    backgroundColor: 'rgba(2, 132, 199, 0.3)',
  },
  continueButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default AdminStudentRegistration;
