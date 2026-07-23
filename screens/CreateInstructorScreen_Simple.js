import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  FlatList,
  ActivityIndicator,
  Animated,
  Easing
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const CreateInstructorScreen = ({ navigation, route }) => {
  const { instructor, mode, returnTo } = route.params || {};
  const isEditing = !!instructor;
  const isAvailabilityMode = mode === 'availability';

  // Form state
  const [formData, setFormData] = useState({
    firstName: instructor?.first_name || '',
    lastName: instructor?.last_name || '',
    email: instructor?.email || '',
    phone: instructor?.phone || '',
    bio: instructor?.bio || '',
    experience: instructor?.experience || '',
    hourlyRate: instructor?.hourly_rate?.toString() || '',
  });

  // UI state
  const [specialtyModalVisible, setSpecialtyModalVisible] = useState(false);
  const [allSpecialties, setAllSpecialties] = useState([]);
  const [selectedSpecialties, setSelectedSpecialties] = useState([]);
  const [availabilitySlots, setAvailabilitySlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ total: 0, done: 0, created: 0, skipped: 0, failed: 0, visible: false });
  const progressAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const pct = progress.total > 0 ? progress.done / progress.total : 0;
    Animated.timing(progressAnim, {
      toValue: pct,
      duration: 200,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [progress.done, progress.total]);

  // Availability form state
  const [selectedDates, setSelectedDates] = useState([]);
  const [dateTimeRanges, setDateTimeRanges] = useState({});
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [defaultTimeRange, setDefaultTimeRange] = useState({
    start_time: '09:00',
    end_time: '17:00',
    duration_minutes: '60'
  });

  // Swipe selection state
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectionStart, setSelectionStart] = useState(null);
  const [selectionEnd, setSelectionEnd] = useState(null);
  const [previewSelection, setPreviewSelection] = useState([]);
  const [touchStartTime, setTouchStartTime] = useState(null);

  // Bulk date range entry (From / To)
  const [bulkFromDate, setBulkFromDate] = useState('');
  const [bulkToDate, setBulkToDate] = useState('');

  // Availability tab: 'calendar' (pick individual dates) or 'range' (bulk date range — any past or future dates)
  const [availabilityTab, setAvailabilityTab] = useState('calendar');

  // Date-range picker modal state ('from' | 'to' | null)
  const [datePickerTarget, setDatePickerTarget] = useState(null);
  const [pickerMonth, setPickerMonth] = useState(new Date());

  useEffect(() => {
   // console.log('useEffect running - fetching specialties...');
    fetchSpecialties();
    if (isEditing && instructor) {
      loadInstructorSpecialties();
      // Populate form data with existing instructor information
      setFormData({
        firstName: instructor.first_name || '',
        lastName: instructor.last_name || '',
        email: instructor.email || '',
        phone: instructor.phone || '',
        bio: instructor.bio || '',
        experience: instructor.experience || '',
        hourlyRate: instructor.hourly_rate ? instructor.hourly_rate.toString() : '',
      });
    }
  }, []);

  // Debug log to see current state
  useEffect(() => {
   // console.log('allSpecialties updated:', allSpecialties);
  }, [allSpecialties]);

  // Auto-expand calendar in availability mode for better mobile web experience
  useEffect(() => {
    if (isAvailabilityMode) {
      setShowCalendar(true);
    }
  }, [isAvailabilityMode]);

  // Function to load existing availability slots for the instructor
  const loadExistingAvailability = async (instructorId, date) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructor-availability?instructor_id=${instructorId}&date_from=${date}&date_to=${date}`));
      if (response.ok) {
        const data = await response.json();
        return data.availability || [];
      }
    } catch (error) {
      console.error('Error loading existing availability:', error);
    }
    return [];
  };

  // Function to find the next available time range
  const findNextAvailableTime = (existingSlots, duration = 60) => {
    const workingStart = 9; // 9 AM
    const workingEnd = 17; // 5 PM
    
    // Sort existing slots by start time
    const sortedSlots = existingSlots
      .map(slot => ({
        start: parseInt(slot.start_time.split(':')[0]),
        end: parseInt(slot.end_time.split(':')[0])
      }))
      .sort((a, b) => a.start - b.start);
    
    // Find the first available time range
    let currentTime = workingStart;
    
    for (const slot of sortedSlots) {
      if (currentTime < slot.start) {
        // Found a gap before this slot - suggest from current time to slot start or end of day
        const availableEnd = Math.min(slot.start, workingEnd);
        const suggestedStart = String(currentTime).padStart(2, '0') + ':00';
        const suggestedEnd = String(availableEnd).padStart(2, '0') + ':00';
        return { start_time: suggestedStart, end_time: suggestedEnd };
      }
      currentTime = Math.max(currentTime, slot.end);
    }
    
    // Check if there's time after the last slot
    if (currentTime < workingEnd) {
      const suggestedStart = String(currentTime).padStart(2, '0') + ':00';
      const suggestedEnd = String(workingEnd).padStart(2, '0') + ':00';
      return { start_time: suggestedStart, end_time: suggestedEnd };
    }
    
    // No available time found, return a minimal slot
    return { start_time: '09:00', end_time: '10:00' };
  };

  // Function to handle adding a date with intelligent time suggestions
  const handleAddDateWithSuggestions = async (dateString) => {
    if (!instructor?.instructor_id) {
      // If no instructor (new creation), use default times
      return;
    }

    try {
      // Load existing availability for this instructor and date
      const existingSlots = await loadExistingAvailability(instructor.instructor_id, dateString);
      
      if (existingSlots.length > 0) {
        // Find the next available time slot
        const suggestedTimes = findNextAvailableTime(existingSlots);

        // Update the default time range for this specific date, preserving the
        // user's chosen duration (suggestedTimes only carries start/end).
        setDateTimeRanges(prev => ({
          ...prev,
          [dateString]: {
            ...defaultTimeRange,
            ...suggestedTimes,
          }
        }));
        
       // console.log(`📅 Smart time suggestion for ${dateString}:`, suggestedTimes);
       // console.log(`📅 Existing slots:`, existingSlots.map(s => `${s.start_time}-${s.end_time}`));
      }
    } catch (error) {
      console.error('Error getting time suggestions:', error);
      // Fall back to default times
    }
  };

  const fetchSpecialties = async () => {
    try {
     // console.log('Fetching specialties from:', buildApiUrl('/admin/lesson-types'));
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
     // console.log('Response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
       // console.log('Raw response data:', data);
        
        // The API returns { "lesson_types": [...] }, so we need to extract the array
        const specialties = data.lesson_types || data;
       // console.log('Extracted specialties:', specialties);
        
        if (Array.isArray(specialties) && specialties.length > 0) {
          setAllSpecialties(specialties);
         // console.log('Successfully set specialties:', specialties);
        } else {
          console.error('No specialties found in response');
        }
      } else {
        console.error('Failed to fetch specialties, status:', response.status);
      }
    } catch (error) {
      console.error('Error fetching specialties:', error);
    }
  };

  const loadInstructorSpecialties = async () => {
    try {
      const response = await fetch(buildApiUrl(`/admin/instructors/${instructor.instructor_id || instructor.id}`));
      if (response.ok) {
        const data = await response.json();
        const instructorData = data.instructor || data; // Handle both formats
        
       // console.log('Loaded instructor data for specialties:', instructorData);
        
        // Parse specialty information from the instructor data
        if (instructorData.specialty_ids && instructorData.specialty_names) {
          let ids, names;
          
          // Handle different data formats
          if (Array.isArray(instructorData.specialty_ids)) {
            ids = instructorData.specialty_ids;
          } else if (typeof instructorData.specialty_ids === 'string') {
            ids = instructorData.specialty_ids.split(',').map(id => parseInt(id));
          } else {
            ids = [];
          }
          
          if (typeof instructorData.specialty_names === 'string') {
            names = instructorData.specialty_names.split(', ');
          } else {
            names = [];
          }
          
          const specialties = ids.map((id, index) => ({
            id: id,
            name: names[index] || `Specialty ${id}`,
            type_id: id
          }));
          
         // console.log('Setting selected specialties:', specialties);
          setSelectedSpecialties(specialties);
        } else {
         // console.log('No specialty data found in instructor response');
          setSelectedSpecialties([]);
        }
      }
    } catch (error) {
      console.error('Error loading instructor specialties:', error);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSpecialtyToggle = (specialty) => {
    setSelectedSpecialties(prev => {
      const specialtyId = specialty.type_id || specialty.id;
      const isSelected = prev.find(s => (s.type_id || s.id) === specialtyId);
      if (isSelected) {
        return prev.filter(s => (s.type_id || s.id) !== specialtyId);
      } else {
        return [...prev, specialty];
      }
    });
  };

  const generateCalendarDays = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add all days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const dateString = date.toISOString().split('T')[0];
      const isToday = new Date().toDateString() === date.toDateString();
      const isPast = date < new Date().setHours(0, 0, 0, 0);
      const isSelected = selectedDates.includes(dateString);
      
      days.push({
        day,
        date,
        dateString,
        isToday,
        isPast,
        isSelected
      });
    }
    
    return days;
  };

  const handleDateSelect = async (dateString) => {
    if (isSelecting) return; // Don't handle single taps during swipe selection
    
    setSelectedDates(prev => {
      if (prev.includes(dateString)) {
        // Remove date
        const newDates = prev.filter(d => d !== dateString);
        const newRanges = { ...dateTimeRanges };
        delete newRanges[dateString];
        setDateTimeRanges(newRanges);
        return newDates;
      } else {
        // Add date with intelligent time suggestions
        handleAddDateWithSuggestions(dateString);
        // Set initial default time range (will be updated by handleAddDateWithSuggestions if instructor exists)
        const newRanges = {
          ...dateTimeRanges,
          [dateString]: { ...defaultTimeRange }
        };
        setDateTimeRanges(newRanges);
        return [...prev, dateString].sort();
      }
    });
  };

  const handleSwipeStart = (dateString) => {
   // console.log('🔥 Starting swipe selection from:', dateString);
    setIsSelecting(true);
    setSelectionStart(dateString);
    setSelectionEnd(dateString);
    setPreviewSelection([dateString]);
    setTouchStartTime(Date.now());
  };

  const handleSwipeMove = (dateString) => {
    if (!isSelecting || !selectionStart) return;
    
   // console.log('👆 Moving to date:', dateString);
    setSelectionEnd(dateString);
    
    // Calculate date range between start and end
    const startDate = new Date(selectionStart + 'T00:00:00');
    const endDate = new Date(dateString + 'T00:00:00');
    const rangeDates = [];
    
    const minDate = startDate <= endDate ? startDate : endDate;
    const maxDate = startDate <= endDate ? endDate : startDate;
    
    const currentDate = new Date(minDate);
    while (currentDate <= maxDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      // Calendar tab is future-only; past dates are added via the Date Range tab
      if (currentDate >= new Date().setHours(0, 0, 0, 0)) {
        rangeDates.push(dateStr);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
   // console.log('📅 Preview selection:', rangeDates);
    setPreviewSelection(rangeDates);
  };

  const handleSwipeEnd = () => {
   // console.log('✋ Ending swipe selection');
    
    const touchDuration = Date.now() - (touchStartTime || 0);
    
    // If it was a quick tap (less than 200ms) and only one date, treat as regular tap
    if (touchDuration < 200 && previewSelection.length <= 1) {
     // console.log('⚡ Quick tap detected, treating as regular date selection');
      if (selectionStart) {
        handleDateSelect(selectionStart);
      }
    } else if (previewSelection.length > 0) {
     // console.log('📝 Adding range selection:', previewSelection);
      // Add all dates in the range
      setSelectedDates(prev => {
        const newDates = [...new Set([...prev, ...previewSelection])].sort();
        
        // Add time ranges for new dates
        const newRanges = { ...dateTimeRanges };
        previewSelection.forEach(dateString => {
          if (!newRanges[dateString]) {
            newRanges[dateString] = { ...defaultTimeRange };
          }
        });
        setDateTimeRanges(newRanges);
        
        return newDates;
      });
    }

    // Reset swipe selection state
    setIsSelecting(false);
    setSelectionStart(null);
    setSelectionEnd(null);
    setPreviewSelection([]);
    setTouchStartTime(null);
  };

  const isDateInPreview = (dateString) => {
    return previewSelection.includes(dateString);
  };

  const updateTimeRange = (dateString, field, value) => {
    setDateTimeRanges(prev => ({
      ...prev,
      [dateString]: {
        ...prev[dateString],
        [field]: value
      }
    }));
  };

  const removeDate = (dateString) => {
    setSelectedDates(prev => prev.filter(d => d !== dateString));
    const newRanges = { ...dateTimeRanges };
    delete newRanges[dateString];
    setDateTimeRanges(newRanges);
  };

  // Validate YYYY-MM-DD format
  const isValidDateString = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00').getTime());

  // Open the date-range picker modal for either 'from' or 'to' field
  const openDatePicker = (target) => {
    const seed = target === 'from'
      ? (bulkFromDate && isValidDateString(bulkFromDate) ? new Date(bulkFromDate + 'T00:00:00') : new Date())
      : (bulkToDate && isValidDateString(bulkToDate) ? new Date(bulkToDate + 'T00:00:00') : new Date());
    setPickerMonth(new Date(seed.getFullYear(), seed.getMonth(), 1));
    setDatePickerTarget(target);
  };

  const closeDatePicker = () => setDatePickerTarget(null);

  const handlePickerDateSelect = (dateString) => {
    if (datePickerTarget === 'from') {
      setBulkFromDate(dateString);
    } else if (datePickerTarget === 'to') {
      setBulkToDate(dateString);
    }
    setDatePickerTarget(null);
  };

  const navigatePickerMonth = (direction) => {
    setPickerMonth(prev => {
      const m = new Date(prev);
      m.setMonth(prev.getMonth() + direction);
      return m;
    });
  };

  // Generate days for the date-range picker calendar (no past/future restriction)
  const generatePickerDays = () => {
    const year = pickerMonth.getFullYear();
    const month = pickerMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();
    const days = [];
    for (let i = 0; i < startingDayOfWeek; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      const dateString = date.toISOString().split('T')[0];
      const isToday = new Date().toDateString() === date.toDateString();
      days.push({ day: d, dateString, isToday });
    }
    return days;
  };

  // Add all dates in the inclusive range [bulkFromDate, bulkToDate] to selectedDates
  // using the default time range. Past dates are allowed.
  const handleAddDateRange = () => {
    if (!isValidDateString(bulkFromDate) || !isValidDateString(bulkToDate)) {
      WebCompatibleAlert.alert('Invalid Dates', 'Please enter valid From and To dates in YYYY-MM-DD format.');
      return;
    }
    const start = new Date(bulkFromDate + 'T00:00:00');
    const end = new Date(bulkToDate + 'T00:00:00');
    if (end < start) {
      WebCompatibleAlert.alert('Invalid Range', 'To date must be on or after From date.');
      return;
    }
    // Safety cap to prevent runaway loops
    const MAX_DAYS = 366 * 3;
    const dayDiff = Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
    if (dayDiff > MAX_DAYS) {
      WebCompatibleAlert.alert('Range Too Large', `Please select a range of ${MAX_DAYS} days or less.`);
      return;
    }

    const rangeDates = [];
    const cur = new Date(start);
    while (cur <= end) {
      rangeDates.push(cur.toISOString().split('T')[0]);
      cur.setDate(cur.getDate() + 1);
    }

    setSelectedDates(prev => {
      const merged = [...new Set([...prev, ...rangeDates])].sort();
      return merged;
    });
    setDateTimeRanges(prev => {
      const next = { ...prev };
      rangeDates.forEach(d => {
        if (!next[d]) next[d] = { ...defaultTimeRange };
      });
      return next;
    });
  };

  const navigateMonth = (direction) => {
    setCurrentMonth(prev => {
      const newMonth = new Date(prev);
      newMonth.setMonth(prev.getMonth() + direction);
      return newMonth;
    });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString('en-US', { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
  };

  const formatTime = (timeString) => {
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:${minutes} ${period}`;
  };

  const handleSaveInstructor = async () => {
    // Different validation based on mode
    if (isAvailabilityMode) {
      // For availability mode, only validate that dates are selected
      if (selectedDates.length === 0) {
        WebCompatibleAlert.alert('No Availability Selected', 'Please select at least one availability date');
        return;
      }
    } else {
      // For full instructor creation/editing, validate all fields
      if (!formData.firstName.trim() || !formData.lastName.trim() || !formData.email.trim() || !formData.phone.trim()) {
        WebCompatibleAlert.alert('Required Fields', 'Please fill in all required fields (First Name, Last Name, Email, Phone)');
        return;
      }

     // console.log('Current selectedSpecialties before validation:', selectedSpecialties);
     // console.log('selectedSpecialties.length:', selectedSpecialties.length);
      
      if (selectedSpecialties.length === 0) {
        WebCompatibleAlert.alert('Specialties Required', 'Please select at least one specialty for this instructor');
        return;
      }
    }

    setLoading(true);

    try {
      let response;
      
      if (isAvailabilityMode && isEditing) {
        // Build the full list of slots first, then POST them in parallel batches
        const instructorId = instructor.instructor_id || instructor.id;
        const slotsToCreate = [];

        for (const dateString of selectedDates) {
          const startTime = dateTimeRanges[dateString]?.start_time || '09:00';
          const endTime = dateTimeRanges[dateString]?.end_time || '17:00';
          const durationMinutes = parseInt(dateTimeRanges[dateString]?.duration_minutes || '60');

          const startMinutes = parseInt(startTime.split(':')[0]) * 60 + parseInt(startTime.split(':')[1]);
          const endMinutes = parseInt(endTime.split(':')[0]) * 60 + parseInt(endTime.split(':')[1]);

          for (let currentMinutes = startMinutes; currentMinutes < endMinutes; currentMinutes += durationMinutes) {
            const slotStartHour = Math.floor(currentMinutes / 60);
            const slotStartMin = currentMinutes % 60;
            const slotEndMinutes = currentMinutes + durationMinutes;
            const slotEndHour = Math.floor(slotEndMinutes / 60);
            const slotEndMin = slotEndMinutes % 60;

            const slotStartTime = `${slotStartHour.toString().padStart(2, '0')}:${slotStartMin.toString().padStart(2, '0')}`;
            const slotEndTime = `${slotEndHour.toString().padStart(2, '0')}:${slotEndMin.toString().padStart(2, '0')}`;

            slotsToCreate.push({
              instructor_id: instructorId,
              availability_date: dateString,
              start_time: slotStartTime,
              end_time: slotEndTime,
              duration_minutes: durationMinutes,
              is_available: true,
              is_recurring: false,
              recurrence_type: null,
              recurrence_end_date: null,
            });
          }
        }

        const totalSlots = slotsToCreate.length;
        setProgress({ total: totalSlots, done: 0, created: 0, skipped: 0, failed: 0, visible: true });

        let totalSlotsCreated = 0;
        let totalSlotsSkipped = 0;
        let totalSlotsFailed = 0;
        let firstErrorMessage = '';

        const CONCURRENCY = 8;
        let cursor = 0;
        const worker = async () => {
          while (cursor < slotsToCreate.length) {
            const idx = cursor++;
            const slot = slotsToCreate[idx];
            try {
              const slotResponse = await fetch(buildApiUrl('/admin/instructor-availability'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(slot),
              });
              if (!slotResponse.ok) {
                totalSlotsFailed++;
                if (!firstErrorMessage) {
                  try {
                    const err = await slotResponse.json();
                    firstErrorMessage = err.message || `Failed slot ${slot.start_time}-${slot.end_time} on ${slot.availability_date}`;
                  } catch (_) {
                    firstErrorMessage = `Failed slot ${slot.start_time}-${slot.end_time} on ${slot.availability_date}`;
                  }
                }
              } else {
                let slotResult = {};
                try { slotResult = await slotResponse.json(); } catch (_) {}
                if (slotResult && slotResult.skipped) totalSlotsSkipped++;
                else totalSlotsCreated++;
              }
            } catch (error) {
              totalSlotsFailed++;
              if (!firstErrorMessage) firstErrorMessage = `Network error on ${slot.availability_date} ${slot.start_time}-${slot.end_time}`;
            } finally {
              setProgress(prev => ({
                ...prev,
                done: prev.done + 1,
                created: totalSlotsCreated,
                skipped: totalSlotsSkipped,
                failed: totalSlotsFailed,
              }));
            }
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(CONCURRENCY, slotsToCreate.length) }, () => worker())
        );

        const allRequestsSuccessful = totalSlotsFailed === 0;

        // Small delay so users see 100% before the modal closes
        await new Promise(r => setTimeout(r, 350));
        setProgress(prev => ({ ...prev, visible: false }));

        response = {
          ok: allRequestsSuccessful,
          json: async () => {
            let message;
            if (!allRequestsSuccessful) {
              message = `Created ${totalSlotsCreated}, skipped ${totalSlotsSkipped}, failed ${totalSlotsFailed}. First error: ${firstErrorMessage}`;
            } else if (totalSlots === 0) {
              // No slots were even generated (e.g. smart-suggestion narrowed the window to nothing,
              // or the start/end/duration combination yields zero slots for the picked date).
              message = `No availability was added. The chosen date(s) had no open time within the selected start/end/duration — typically because the instructor already has slots covering that window. Adjust the Default Time Range above (or use the Date Range tab) and try again.`;
            } else if (totalSlotsCreated === 0 && totalSlotsSkipped > 0) {
              message = `No new availability was added. All ${totalSlotsSkipped} slot${totalSlotsSkipped === 1 ? '' : 's'} already existed for the selected date(s) and time range, so nothing was overwritten.`;
            } else {
              message = `Successfully created ${totalSlotsCreated} availability slot${totalSlotsCreated === 1 ? '' : 's'}` +
                (totalSlotsSkipped > 0 ? ` (${totalSlotsSkipped} already existed and were skipped)` : '');
            }
            return {
              message,
              created: totalSlotsCreated,
              skipped: totalSlotsSkipped,
              failed: totalSlotsFailed,
            };
          }
        };
      } else {
        // Full instructor data update/creation
        const actingUserId = await AsyncStorage.getItem('users_id');
        const instructorData = {
          first_name: formData.firstName,
          last_name: formData.lastName,
          email: formData.email,
          phone: formData.phone,
          bio: formData.bio,
          experience: formData.experience,
          hourly_rate: parseFloat(formData.hourlyRate) || 0,
          acting_user_id: actingUserId,
          specialty_ids: selectedSpecialties.map(s => s.type_id || s.id),
          availability: selectedDates.map(dateString => ({
            availability_date: dateString,
            start_time: dateTimeRanges[dateString]?.start_time || '09:00',
            end_time: dateTimeRanges[dateString]?.end_time || '17:00',
            duration_minutes: parseInt(dateTimeRanges[dateString]?.duration_minutes || '60'),
            is_recurring: false,
            recurrence_type: null,
            recurrence_end_date: null
          }))
        };

        if (isEditing) {
          response = await fetch(buildApiUrl(`/admin/instructors/${instructor.instructor_id || instructor.id}`), {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(instructorData),
          });
        } else {
          response = await fetch(buildApiUrl('/admin/instructors/create-complete'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(instructorData),
          });
        }
      }

      if (response.ok) {
        const result = await response.json();
        const successMessage = isAvailabilityMode 
          ? (result?.message || 'Availability added successfully!')
          : `Instructor ${isEditing ? 'updated' : 'created'} successfully!`;
        
        WebCompatibleAlert.alert(
          'Success',
          successMessage,
          [
            {
              text: 'OK',
              onPress: () => {
                if (returnTo) {
                  navigation.navigate(returnTo);
                } else {
                  navigation.goBack();
                }
              }
            }
          ]
        );
      } else {
        const error = await response.json();
        WebCompatibleAlert.alert('Error', error.error || error.message || `Failed to ${isAvailabilityMode ? 'add availability' : (isEditing ? 'update' : 'create') + ' instructor'}`);
      }
    } catch (error) {
      console.error(`Error ${isAvailabilityMode ? 'adding availability' : (isEditing ? 'updating' : 'creating') + ' instructor'}:`, error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderSpecialtyModal = () => (
    <Modal
      visible={specialtyModalVisible}
      transparent={true}
      animationType="slide"
      onRequestClose={() => setSpecialtyModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Specialties</Text>
            <TouchableOpacity
              onPress={() => setSpecialtyModalVisible(false)}
              style={styles.modalCloseButton}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          {/* Debug info */}
          <Text style={{ fontSize: 12, color: '#666', marginBottom: 10 }}>
            Debug: {allSpecialties.length} specialties loaded
          </Text>

          <FlatList
            data={allSpecialties}
            keyExtractor={(item) => (item.type_id || item.id).toString()}
            renderItem={({ item }) => {
              const itemId = item.type_id || item.id;
              const isSelected = selectedSpecialties.find(s => (s.type_id || s.id) === itemId);
              return (
                <TouchableOpacity
                  style={[
                    styles.specialtyItem,
                    isSelected && styles.selectedSpecialtyItem
                  ]}
                  onPress={() => handleSpecialtyToggle(item)}
                >
                  <Text style={[
                    styles.specialtyItemText,
                    isSelected && styles.selectedSpecialtyText
                  ]}>
                    {item.name}
                  </Text>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={20} color="#7AC143" />
                  )}
                </TouchableOpacity>
              );
            }}
            style={styles.specialtyList}
          />

          <TouchableOpacity
            style={styles.modalConfirmButton}
            onPress={() => {
              setFormData(prev => ({ ...prev, specialties: selectedSpecialties }));
              setSpecialtyModalVisible(false);
            }}
          >
            <Text style={styles.modalConfirmText}>
              Confirm ({selectedSpecialties.length} selected)
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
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
              onPress={() => navigation.goBack()} 
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name={isAvailabilityMode ? "calendar" : (isEditing ? "create" : "person-add")} size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>
                {isAvailabilityMode ? 'Add Availability' : (isEditing ? 'Edit Instructor' : 'Create Instructor')}
              </Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>
              {isAvailabilityMode ? 'Add Availability' : (isEditing ? 'Edit Instructor' : 'New Instructor')}
            </Text>
            <Text style={styles.subtitle}>
              {isAvailabilityMode 
                ? `Adding availability for ${instructor?.first_name} ${instructor?.last_name}`
                : (isEditing 
                  ? `Editing ${instructor?.first_name} ${instructor?.last_name}`
                  : 'Add a new instructor to the system'
                )
              }
            </Text>
          </View>

          {/* Content */}
          <ScrollView 
            style={styles.content}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Personal Information - Hidden in availability mode */}
            {!isAvailabilityMode && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Personal Information</Text>
              
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={styles.label}>
                    First Name <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={formData.firstName}
                    onChangeText={(value) => handleInputChange('firstName', value)}
                    placeholder="First name"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.label}>
                    Last Name <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={formData.lastName}
                    onChangeText={(value) => handleInputChange('lastName', value)}
                    placeholder="Last name"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={styles.label}>
                    Email <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={formData.email}
                    onChangeText={(value) => handleInputChange('email', value)}
                    placeholder="Email address"
                    placeholderTextColor="#94a3b8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.label}>
                    Phone <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={formData.phone}
                    onChangeText={(value) => handleInputChange('phone', value)}
                    placeholder="Phone number"
                    placeholderTextColor="#94a3b8"
                    keyboardType="phone-pad"
                  />
                </View>
              </View>
            </View>
            )}

            {/* Professional Details + Specialties - Hidden in availability mode */}
            {!isAvailabilityMode && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Professional Details</Text>
              
              <View style={styles.formRow}>
                <View style={[styles.formCol, { flex: 2 }]}>
                  <Text style={styles.label}>Bio</Text>
                  <TextInput
                    style={[styles.input, styles.textAreaCompact]}
                    value={formData.bio}
                    onChangeText={(value) => handleInputChange('bio', value)}
                    placeholder="Instructor bio"
                    placeholderTextColor="#94a3b8"
                    multiline
                    numberOfLines={3}
                  />
                </View>
                <View style={styles.formCol}>
                  <Text style={styles.label}>Experience</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.experience}
                    onChangeText={(value) => handleInputChange('experience', value)}
                    placeholder="Years of experience"
                    placeholderTextColor="#94a3b8"
                  />
                  <View style={{ height: 8 }} />
                  <Text style={styles.label}>Hourly Rate ($)</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.hourlyRate}
                    onChangeText={(value) => handleInputChange('hourlyRate', value)}
                    placeholder="Hourly rate"
                    placeholderTextColor="#94a3b8"
                    keyboardType="numeric"
                  />
                </View>
              </View>

              {/* Specialties inline */}
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={styles.label}>
                    Specialties <Text style={styles.required}>*</Text>
                  </Text>
                  <TouchableOpacity
                    style={styles.selectorButton}
                    onPress={() => setSpecialtyModalVisible(true)}
                  >
                    <View style={styles.selectorContent}>
                      <Ionicons name="school" size={18} color="#0f172a" />
                      <Text style={styles.selectorText}>
                        {selectedSpecialties.length > 0
                          ? `${selectedSpecialties.length} specialties selected`
                          : allSpecialties.length === 0
                            ? 'Loading...'
                            : 'Select specialties'
                        }
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="rgba(255, 255, 255, 0.7)" />
                  </TouchableOpacity>
                </View>
                <View style={styles.formCol}>
                  {selectedSpecialties.length > 0 && (
                    <View style={styles.selectedItems}>
                      {selectedSpecialties.map((specialty) => (
                        <View key={specialty.type_id || specialty.id} style={styles.selectedItem}>
                          <Text style={styles.selectedItemText}>{specialty.name}</Text>
                          <TouchableOpacity
                            onPress={() => handleSpecialtyToggle(specialty)}
                            style={styles.removeButton}
                          >
                            <Ionicons name="close-circle" size={14} color="#FF6B6B" />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            </View>
            )}

            {/* Availability */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Initial Availability
              </Text>
              <Text style={styles.sectionSubtitle}>
                Select dates and set time ranges for each day
              </Text>
              <View style={styles.instructionCard}>
                <Ionicons name="information-circle" size={20} color="#7AC143" />
                <Text style={styles.instructionText}>
                  Tap to select individual dates, or long-press a date then tap another to select a range
                </Text>
              </View>

              {/* Default Time Range */}
              <View style={styles.defaultTimeSection}>
                <Text style={styles.label}>Default Time Range for Selected Dates</Text>
                <View style={styles.timeRow}>
                  <View style={styles.timeInputGroup}>
                    <Text style={styles.timeLabel}>Start Time</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={defaultTimeRange.start_time}
                      onChangeText={(text) => setDefaultTimeRange({...defaultTimeRange, start_time: text})}
                      placeholder="09:00"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.timeInputGroup}>
                    <Text style={styles.timeLabel}>End Time</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={defaultTimeRange.end_time}
                      onChangeText={(text) => setDefaultTimeRange({...defaultTimeRange, end_time: text})}
                      placeholder="17:00"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.timeInputGroup}>
                    <Text style={styles.timeLabel}>Duration</Text>
                    <TextInput
                      style={styles.timeInput}
                      value={defaultTimeRange.duration_minutes}
                      onChangeText={(text) => setDefaultTimeRange({...defaultTimeRange, duration_minutes: text})}
                      placeholder="60"
                      placeholderTextColor="#94a3b8"
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>

              {/* Tabs: Pick Individual Dates vs Date Range (works for past or future) */}
              <View style={styles.tabsContainer}>
                <TouchableOpacity
                  style={[styles.tabButton, availabilityTab === 'calendar' && styles.tabButtonActive]}
                  onPress={() => setAvailabilityTab('calendar')}
                >
                  <Ionicons
                    name="calendar"
                    size={16}
                    color={availabilityTab === 'calendar' ? '#fff' : '#0f172a'}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.tabButtonText, availabilityTab === 'calendar' && styles.tabButtonTextActive]}>
                    Pick Individual Dates (Future)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.tabButton, availabilityTab === 'range' && styles.tabButtonActive]}
                  onPress={() => setAvailabilityTab('range')}
                >
                  <Ionicons
                    name="swap-horizontal"
                    size={16}
                    color={availabilityTab === 'range' ? '#fff' : '#0f172a'}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.tabButtonText, availabilityTab === 'range' && styles.tabButtonTextActive]}>
                    Date Range (Past or Future)
                  </Text>
                </TouchableOpacity>
              </View>

              {availabilityTab === 'range' && (
                <View style={styles.defaultTimeSection}>
                  <Text style={styles.label}>Add Availability by Date Range</Text>
                  <Text style={styles.sectionSubtitle}>
                    Pick a From and To date (past or future) to add every day in the
                    range using the default time range above. Existing slots will be
                    skipped, not overwritten.
                  </Text>
                  <View style={styles.timeRow}>
                    <View style={styles.timeInputGroup}>
                      <Text style={styles.timeLabel}>From Date</Text>
                      <TouchableOpacity
                        style={[styles.timeInput, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                        onPress={() => openDatePicker('from')}
                      >
                        <Text style={{ color: bulkFromDate ? '#0f172a' : '#94a3b8', fontSize: 14 }}>
                          {bulkFromDate ? formatDate(bulkFromDate) : 'Select date'}
                        </Text>
                        <Ionicons name="calendar" size={18} color="#64748b" />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.timeInputGroup}>
                      <Text style={styles.timeLabel}>To Date</Text>
                      <TouchableOpacity
                        style={[styles.timeInput, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                        onPress={() => openDatePicker('to')}
                      >
                        <Text style={{ color: bulkToDate ? '#0f172a' : '#94a3b8', fontSize: 14 }}>
                          {bulkToDate ? formatDate(bulkToDate) : 'Select date'}
                        </Text>
                        <Ionicons name="calendar" size={18} color="#64748b" />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.timeInputGroup}>
                      <Text style={styles.timeLabel}> </Text>
                      <TouchableOpacity
                        style={[styles.timeInput, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#7AC143' }]}
                        onPress={handleAddDateRange}
                      >
                        <Text style={{ color: '#fff', fontWeight: '600' }}>Add Date Range</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}

              {availabilityTab === 'calendar' && (
              <>
              {/* Calendar Toggle */}
              <TouchableOpacity
                style={styles.calendarToggle}
                onPress={() => setShowCalendar(!showCalendar)}
              >
                <View style={styles.selectorContent}>
                  <Ionicons name="calendar" size={20} color="#0f172a" />
                  <Text style={styles.selectorText}>
                    {selectedDates.length > 0
                      ? `${selectedDates.length} dates selected`
                      : 'Select availability dates'
                    }
                  </Text>
                </View>
                <Ionicons 
                  name={showCalendar ? "chevron-up" : "chevron-down"} 
                  size={20} 
                  color="rgba(255, 255, 255, 0.7)" 
                />
              </TouchableOpacity>

              {/* Calendar */}
              {showCalendar && (
                <View style={styles.calendar}>
                  
                  {/* Selection Status */}
                  {isSelecting && (
                    <View style={styles.selectionStatus}>
                      <Ionicons name="hand-left" size={16} color="#7AC143" />
                      <Text style={styles.selectionStatusText}>
                        Range selection mode: Tap end date ({previewSelection.length} dates)
                      </Text>
                    </View>
                  )}
                  {/* Month Navigation */}
                  <View style={styles.monthHeader}>
                    <TouchableOpacity 
                      style={styles.monthNavButton}
                      onPress={() => navigateMonth(-1)}
                    >
                      <Ionicons name="chevron-back" size={24} color="#0f172a" />
                    </TouchableOpacity>
                    <Text style={styles.monthTitle}>
                      {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </Text>
                    <TouchableOpacity 
                      style={styles.monthNavButton}
                      onPress={() => navigateMonth(1)}
                    >
                      <Ionicons name="chevron-forward" size={24} color="#0f172a" />
                    </TouchableOpacity>
                  </View>

                  {/* Days of Week Header */}
                  <View style={styles.daysHeader}>
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                      <Text key={day} style={styles.dayHeaderText}>{day}</Text>
                    ))}
                  </View>

                  {/* Calendar Grid */}
                  <View style={styles.calendarGrid}>
                    {generateCalendarDays().map((dayInfo, index) => {
                      const isInPreview = dayInfo && isDateInPreview(dayInfo.dateString);
                      
                      return (
                        <TouchableOpacity
                          key={index}
                          style={[
                            styles.calendarDay,
                            dayInfo?.isToday && styles.todayDay,
                            dayInfo?.isSelected && styles.selectedDay,
                            dayInfo?.isPast && styles.pastDay,
                            isInPreview && styles.previewDay,
                          ]}
                          onPress={() => {
                            if (dayInfo && !dayInfo.isPast) {
                              if (isSelecting) {
                                // If in selection mode, extend the range
                                handleSwipeMove(dayInfo.dateString);
                                handleSwipeEnd();
                              } else {
                                // Regular single date selection (future only — use Date Range tab for past)
                                handleDateSelect(dayInfo.dateString);
                              }
                            }
                          }}
                          onLongPress={() => {
                            if (dayInfo && !dayInfo.isPast) {
                              // Start range selection mode (future only)
                              handleSwipeStart(dayInfo.dateString);
                            }
                          }}
                          activeOpacity={0.7}
                          disabled={!dayInfo || dayInfo.isPast}
                          delayLongPress={300}
                        >
                          <Text style={[
                            styles.calendarDayText,
                            dayInfo?.isToday && styles.todayDayText,
                            dayInfo?.isSelected && styles.selectedDayText,
                            dayInfo?.isPast && styles.pastDayText,
                            isInPreview && styles.previewDayText,
                          ]}>
                            {dayInfo?.day || ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
              </>
              )}

              {/* Selected Dates with Time Ranges */}
              {selectedDates.length > 0 && (
                <View style={styles.selectedDatesList}>
                  <Text style={styles.label}>Selected Dates & Time Ranges:</Text>
                  {selectedDates.map((dateString) => (
                    <View key={dateString} style={styles.dateTimeCard}>
                      <View style={styles.dateHeader}>
                        <Text style={styles.dateText}>
                          {formatDate(dateString)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => removeDate(dateString)}
                          style={styles.removeDateButton}
                        >
                          <Ionicons name="close-circle" size={20} color="#FF6B6B" />
                        </TouchableOpacity>
                      </View>
                      <View style={styles.timeRow}>
                        <View style={styles.timeInputGroup}>
                          <Text style={styles.timeLabel}>Start</Text>
                          <TextInput
                            style={styles.timeInput}
                            value={dateTimeRanges[dateString]?.start_time || '09:00'}
                            onChangeText={(text) => updateTimeRange(dateString, 'start_time', text)}
                            placeholder="09:00"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                        <View style={styles.timeInputGroup}>
                          <Text style={styles.timeLabel}>End</Text>
                          <TextInput
                            style={styles.timeInput}
                            value={dateTimeRanges[dateString]?.end_time || '17:00'}
                            onChangeText={(text) => updateTimeRange(dateString, 'end_time', text)}
                            placeholder="17:00"
                            placeholderTextColor="#94a3b8"
                          />
                        </View>
                        <View style={styles.timeInputGroup}>
                          <Text style={styles.timeLabel}>Duration</Text>
                          <TextInput
                            style={styles.timeInput}
                            value={dateTimeRanges[dateString]?.duration_minutes || '60'}
                            onChangeText={(text) => updateTimeRange(dateString, 'duration_minutes', text)}
                            placeholder="60"
                            placeholderTextColor="#94a3b8"
                            keyboardType="numeric"
                          />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={{ height: 30 }} />
          </ScrollView>

          {/* Create Button */}
          <View style={styles.createButtonContainer}>
            <TouchableOpacity
              style={[styles.createButton, loading && styles.disabledButton]}
              onPress={handleSaveInstructor}
              disabled={loading}
            >
              <Text style={styles.createButtonText}>
                {loading 
                  ? (isAvailabilityMode ? 'Adding Availability...' : (isEditing ? 'Updating...' : 'Creating...'))
                  : (isAvailabilityMode ? 'Add Availability' : (isEditing ? 'Update Instructor' : 'Create Instructor'))
                }
              </Text>
              {!loading && <Ionicons name="checkmark" size={20} color="#fff" />}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {renderSpecialtyModal()}

        {/* Date Range Picker Modal */}
        <Modal
          visible={datePickerTarget !== null}
          transparent={true}
          animationType="fade"
          onRequestClose={closeDatePicker}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.pickerModalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {datePickerTarget === 'from' ? 'Select From Date' : 'Select To Date'}
                </Text>
                <TouchableOpacity onPress={closeDatePicker} style={styles.modalCloseButton}>
                  <Ionicons name="close" size={24} color="#666" />
                </TouchableOpacity>
              </View>

              <View style={styles.monthHeader}>
                <TouchableOpacity style={styles.monthNavButton} onPress={() => navigatePickerMonth(-1)}>
                  <Ionicons name="chevron-back" size={24} color="#0f172a" />
                </TouchableOpacity>
                <Text style={styles.monthTitle}>
                  {pickerMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </Text>
                <TouchableOpacity style={styles.monthNavButton} onPress={() => navigatePickerMonth(1)}>
                  <Ionicons name="chevron-forward" size={24} color="#0f172a" />
                </TouchableOpacity>
              </View>

              <View style={styles.daysHeader}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                  <Text key={d} style={styles.dayHeaderText}>{d}</Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {generatePickerDays().map((dayInfo, idx) => {
                  const isSelected = dayInfo && (
                    (datePickerTarget === 'from' && dayInfo.dateString === bulkFromDate) ||
                    (datePickerTarget === 'to' && dayInfo.dateString === bulkToDate)
                  );
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.calendarDay,
                        dayInfo?.isToday && styles.todayDay,
                        isSelected && styles.selectedDay,
                      ]}
                      onPress={() => dayInfo && handlePickerDateSelect(dayInfo.dateString)}
                      activeOpacity={0.7}
                      disabled={!dayInfo}
                    >
                      <Text style={[
                        styles.calendarDayText,
                        dayInfo?.isToday && styles.todayDayText,
                        isSelected && styles.selectedDayText,
                      ]}>
                        {dayInfo?.day || ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </Modal>

        {/* Processing / Progress Modal */}
        <Modal
          visible={progress.visible}
          transparent
          animationType="fade"
          onRequestClose={() => {}}
        >
          <View style={styles.progressOverlay}>
            <View style={styles.progressCard}>
              <View style={styles.progressIconWrap}>
                <ActivityIndicator size="large" color="#16a34a" />
              </View>
              <Text style={styles.progressTitle}>Adding Availability</Text>
              <Text style={styles.progressSubtitle}>
                Processing slots in parallel. Please wait…
              </Text>

              <View style={styles.progressBarTrack}>
                <Animated.View
                  style={[
                    styles.progressBarFill,
                    {
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>

              <Text style={styles.progressCount}>
                {progress.done} / {progress.total} slots
                {progress.total > 0 ? `  •  ${Math.round((progress.done / progress.total) * 100)}%` : ''}
              </Text>

              <View style={styles.progressStatsRow}>
                <View style={styles.progressStat}>
                  <Ionicons name="checkmark-circle" size={16} color="#16a34a" />
                  <Text style={styles.progressStatText}>{progress.created} created</Text>
                </View>
                <View style={styles.progressStat}>
                  <Ionicons name="time-outline" size={16} color="#f59e0b" />
                  <Text style={styles.progressStatText}>{progress.skipped} skipped</Text>
                </View>
                {progress.failed > 0 && (
                  <View style={styles.progressStat}>
                    <Ionicons name="alert-circle" size={16} color="#ef4444" />
                    <Text style={styles.progressStatText}>{progress.failed} failed</Text>
                  </View>
                )}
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
    paddingVertical: 8,
    paddingTop: 40,
    marginBottom: 6,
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
  },
  headerRight: {
    width: 32,
  },
  titleContainer: {
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
    fontWeight: '500',
    marginTop: 2,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  formCol: {
    flex: 1,
  },
  inputGroup: {
    marginBottom: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  required: {
    color: '#FF6B6B',
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  textAreaCompact: {
    height: 80,
    textAlignVertical: 'top',
  },
  selectorButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectorText: {
    fontSize: 16,
    color: '#0f172a',
    marginLeft: 8,
  },
  selectedItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    gap: 8,
  },
  selectedItem: {
    backgroundColor: 'rgba(122, 193, 67, 0.3)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.5)',
  },
  selectedItemText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '600',
    marginRight: 6,
  },
  removeButton: {
    marginLeft: 4,
  },
  createButtonContainer: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#7AC143',
    paddingVertical: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  disabledButton: {
    backgroundColor: 'rgba(122, 193, 67, 0.5)',
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxHeight: '70%',
  },
  pickerModalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxWidth: 480,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  modalCloseButton: {
    padding: 4,
  },
  specialtyList: {
    maxHeight: 300,
  },
  specialtyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#f5f5f5',
  },
  selectedSpecialtyItem: {
    backgroundColor: 'rgba(122, 193, 67, 0.1)',
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  specialtyItemText: {
    fontSize: 16,
    color: '#333',
  },
  selectedSpecialtyText: {
    color: '#7AC143',
    fontWeight: '600',
  },
  modalConfirmButton: {
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  modalConfirmText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  // Availability styles
  sectionSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
    fontWeight: '500',
  },
  instructionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(122, 193, 67, 0.15)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.3)',
  },
  instructionText: {
    color: '#475569',
    fontSize: 13,
    marginLeft: 8,
    flex: 1,
    lineHeight: 18,
  },
  defaultTimeSection: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  timeInputGroup: {
    flex: 1,
  },
  timeLabel: {
    color: '#1e293b',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  timeInput: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    textAlign: 'center',
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  tabButtonActive: {
    backgroundColor: '#0f172a',
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  tabButtonTextActive: {
    color: '#ffffff',
  },
  calendarToggle: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  calendar: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  selectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
    borderRadius: 8,
    padding: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.4)',
  },
  selectionStatusText: {
    color: '#0f172a',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  monthNavButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  monthTitle: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '700',
  },
  daysHeader: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  dayHeaderText: {
    flex: 1,
    textAlign: 'center',
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 8,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  calendarDay: {
    width: '13.5%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    marginBottom: 4,
    minHeight: 44,
  },
  todayDay: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderWidth: 1,
    borderColor: '#0284c7',
  },
  selectedDay: {
    backgroundColor: '#7AC143',
  },
  pastDay: {
    opacity: 0.3,
  },
  previewDay: {
    backgroundColor: 'rgba(122, 193, 67, 0.6)',
    borderWidth: 2,
    borderColor: '#7AC143',
    borderStyle: 'dashed',
  },
  calendarDayText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '500',
  },
  todayDayText: {
    color: '#0284c7',
    fontWeight: '700',
  },
  selectedDayText: {
    color: '#fff',
    fontWeight: '700',
  },
  pastDayText: {
    color: '#475569',
  },
  previewDayText: {
    color: '#fff',
    fontWeight: '600',
  },
  selectedDatesList: {
    marginTop: 16,
  },
  dateTimeCard: {
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.4)',
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dateText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '700',
  },
  removeDateButton: {
    padding: 4,
  },
  // Progress modal
  progressOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  progressCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  progressIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  progressTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  progressSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 20,
  },
  progressBarTrack: {
    width: '100%',
    height: 10,
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#16a34a',
    borderRadius: 999,
  },
  progressCount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 14,
  },
  progressStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
  },
  progressStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#f8fafc',
    borderRadius: 999,
  },
  progressStatText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
    marginLeft: 4,
  },
});

export default CreateInstructorScreen;
