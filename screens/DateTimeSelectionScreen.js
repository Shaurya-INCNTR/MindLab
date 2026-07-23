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
  Alert,
  Dimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const { width } = Dimensions.get('window');

const DateTimeSelectionScreen = ({ route, navigation }) => {
  // Get all params with fallbacks from navigation state
  const params = route.params || {};
  const { lessonType, instructor, userInfo, isAdminBooking } = params;
  
  // Try to recover missing parameters from navigation history, AsyncStorage, or previous state
  const getAllNavParams = async () => {
    try {
      // First try to get from current params
      let recoveredParams = {
        selectedPackage: params.selectedPackage,
        selectedSubject: params.selectedSubject,
        cartSession: params.cartSession,
      };

      // If any are missing, try navigation history
      if (!recoveredParams.selectedPackage || !recoveredParams.selectedSubject || !recoveredParams.cartSession) {
        const navState = navigation.getState();
        // Look through navigation history for missing parameters
        for (let i = navState.routes.length - 1; i >= 0; i--) {
          const route = navState.routes[i];
          if (route.params) {
            recoveredParams.selectedPackage = recoveredParams.selectedPackage || route.params.selectedPackage;
            recoveredParams.selectedSubject = recoveredParams.selectedSubject || route.params.selectedSubject;
            recoveredParams.cartSession = recoveredParams.cartSession || route.params.cartSession;
          }
        }
      }

      // If still missing, try AsyncStorage as backup
      if (!recoveredParams.selectedPackage || !recoveredParams.selectedSubject || !recoveredParams.cartSession) {
        //console.log('Attempting to recover parameters from AsyncStorage...');
        const storedBookingParams = await AsyncStorage.getItem('currentBookingParams');
        if (storedBookingParams) {
          const parsed = JSON.parse(storedBookingParams);
          recoveredParams.selectedPackage = recoveredParams.selectedPackage || parsed.selectedPackage;
          recoveredParams.selectedSubject = recoveredParams.selectedSubject || parsed.selectedSubject;
          recoveredParams.cartSession = recoveredParams.cartSession || parsed.cartSession;
          //console.log('Successfully recovered params from AsyncStorage:', {
          //  selectedPackage: !!recoveredParams.selectedPackage,
          //  selectedSubject: !!recoveredParams.selectedSubject,
          //  cartSession: !!recoveredParams.cartSession,
          //  timestamp: parsed.timestamp ? new Date(parsed.timestamp).toLocaleString() : 'unknown'
          //});
        } else {
          //console.log('No stored booking parameters found in AsyncStorage');
        }
      } else {
        //console.log('All parameters recovered from navigation state/params');
      }

      // Final validation
      const finalStatus = {
        selectedPackage: !!recoveredParams.selectedPackage,
        selectedSubject: !!recoveredParams.selectedSubject,
        cartSession: !!recoveredParams.cartSession
      };
     // console.log('Final parameter recovery status:', finalStatus);

      return recoveredParams;
    } catch (error) {
      console.error('Error in getAllNavParams:', error);
      return {
        selectedPackage: params.selectedPackage,
        selectedSubject: params.selectedSubject,
        cartSession: params.cartSession,
      };
    }
  };

  // State for recovered parameters
  const [recoveredParams, setRecoveredParams] = useState({
    selectedPackage: params.selectedPackage,
    selectedSubject: params.selectedSubject,
    cartSession: params.cartSession,
  });
  
  const { selectedPackage, selectedSubject, cartSession } = recoveredParams;
  
  // Ensure package has the expected classCount field (support both old and new structures)
  const packageClassCount = selectedPackage ? 
    (selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1) : 1;
    
  const isRecurring = selectedPackage && packageClassCount > 1;
  
  // User authentication state
  const [currentUser, setCurrentUser] = useState(null);
  const [userLoading, setUserLoading] = useState(true);
  
  // All other state variables
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState(null);
  const [selectedDays, setSelectedDays] = useState([]); // For multi-class packages
  const [selectedSlots, setSelectedSlots] = useState([]); // For multi-class specific date/time combinations
  const [availableDates, setAvailableDates] = useState([]);
  const [availableTimes, setAvailableTimes] = useState([]);
  const [calendarMonth, setCalendarMonth] = useState(new Date()); // For calendar view navigation
  const [loading, setLoading] = useState(false);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [reservedSlot, setReservedSlot] = useState(null);
  const [reservationTimer, setReservationTimer] = useState(null);
  
  // Function definitions (moved before useEffects to avoid hoisting issues)
  const generateAvailableDates = async () => {
    try {
     // console.log('generateAvailableDates called');
     // console.log('instructor_id:', instructor?.instructor_id);
      
      if (!instructor?.instructor_id && !instructor?.isAnyInstructor) {
        console.warn('No instructor ID provided');
        setAvailableDates([]);
        return;
      }
      
      // Fetch actual availability from database including past 6 months
      const today = new Date();
      const startDate = new Date(today);
      startDate.setMonth(startDate.getMonth() - 6); // Past 6 months
      const endDate = new Date(today);
      endDate.setDate(today.getDate() + 365); // Next 12 months
      
      const params = new URLSearchParams({
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0]
      });
      
      // Use aggregated endpoint for "Any Instructor", otherwise use specific instructor endpoint
      let apiUrl;
      if (instructor?.isAnyInstructor) {
        const lessonId = lessonType?.type_id || lessonType?.lesson_id;
        if (!lessonId) {
          console.warn('No lesson type ID for Any Instructor availability');
          setAvailableDates([]);
          return;
        }
        apiUrl = buildApiUrl(`/availability/by-lesson-type/${lessonId}?${params}`);
      } else {
        apiUrl = buildApiUrl(`/instructors/${instructor.instructor_id}/availability?${params}`);
      }
      
      const response = await fetch(apiUrl);
     // console.log('API response status:', response.status);
      
      const data = await response.json();
      //console.log('API response data:', data);
      
      if (response.ok && data.availability_slots) {
       // console.log('Fetched availability slots:', data.availability_slots.length);
       // console.log('Sample slots:', data.availability_slots.slice(0, 3));
        
        // The API already filters for available slots, so we can use all returned slots
        const uniqueDates = new Set();
        const dateObjects = [];
        
        data.availability_slots.forEach(slot => {
          if (!uniqueDates.has(slot.availability_date)) {
            uniqueDates.add(slot.availability_date);
            
            const date = new Date(slot.availability_date + 'T00:00:00'); // Ensure local timezone
            dateObjects.push({
              date: date,
              dateString: slot.availability_date,
              dayName: date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase(),
              displayDate: date.toLocaleDateString('en-US', { 
                weekday: 'short', 
                month: 'short', 
                day: 'numeric' 
              })
            });
          }
        });
        
        // Sort dates chronologically
        dateObjects.sort((a, b) => new Date(a.dateString) - new Date(b.dateString));
        
       //console.log('Generated available dates count:', dateObjects.length);
       // console.log('Available dates:', dateObjects.map(d => d.dateString));
        setAvailableDates(dateObjects);
        
      } else {
        console.warn('No availability data received or API error');
       // console.log('Response status:', response.status);
       // console.log('Response data:', data);
        setAvailableDates([]);
      }
      
    } catch (error) {
      console.error('Error in generateAvailableDates:', error);
      setAvailableDates([]);
    }
  };

  const releaseTimeSlot = async () => {
    if (!reservedSlot) return;
    
    try {
      // In admin booking mode, use student's ID for cleanup, otherwise use current user's ID
      const cleanupUserId = isAdminBooking && userInfo?.users_id 
        ? userInfo.users_id 
        : currentUser?.users_id || userInfo?.users_id;
        
      //console.log('Releasing time slot:', reservedSlot.booking_slot_id);
      await fetch(buildApiUrl('/availability/release'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          booking_slot_id: reservedSlot.booking_slot_id,
          student_id: cleanupUserId
        })
      });
      
      if (reservationTimer) {
        clearTimeout(reservationTimer);
        setReservationTimer(null);
      }
      
      setReservedSlot(null);
      
      // Clear stored reservation info
      try {
        await AsyncStorage.removeItem('currentReservation');
        //console.log('Cleared stored reservation info');
      } catch (storageError) {
        console.warn('Could not clear stored reservation info:', storageError);
      }
      
    } catch (error) {
      console.error('Error releasing time slot:', error);
    }
  };

  // Release individual slot reservation for multi-class bookings
  const releaseIndividualSlot = async (slot) => {
    try {
      // In admin booking mode, use student's ID, otherwise use current user's ID
      const userId = isAdminBooking && userInfo?.users_id 
        ? userInfo.users_id 
        : currentUser?.users_id || userInfo?.users_id;
      if (!userId || !slot.time?.availability_id) {
        console.warn('❌ Cannot release slot - missing user ID or availability ID:', {
          userId: userId ? 'present' : 'missing',
          availabilityId: slot.time?.availability_id || 'missing'
        });
        return;
      }

      //console.log('🔓 Releasing individual slot:', {
      //  availabilityId: slot.time.availability_id,
      //  userId: userId,
     //   date: slot.date,
     //   time: slot.time.start_time || slot.time.time,
      //  totalSelectedSlots: selectedSlots.length
     // });
      
      // Call the release endpoint to release ONLY this specific availability_id
      const response = await fetch(buildApiUrl('/availability/release'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          availability_id: slot.time.availability_id, // Use availability_id to find the reservation
          student_id: userId
        })
      });

      const responseData = await response.json();
      
      if (response.ok) {
        //console.log('✅ Successfully released individual slot reservation:', responseData);
        // Refresh availability for the current date if it matches the released slot
        if (selectedDate?.dateString === slot.date) {
          fetchAvailableTimes();
        }
      } else {
        //console.warn('❌ Failed to release individual slot:', {
        //  status: response.status,
        //  error: responseData.error || 'Unknown error',
        //  availabilityId: slot.time.availability_id
        //});
      }
    } catch (error) {
      console.error('❌ Error releasing individual slot:', error);
    }
  };

  // Utility function to clear stored booking parameters
  const clearStoredBookingParams = async () => {
    try {
      await AsyncStorage.removeItem('currentBookingParams');
     // console.log('Cleared stored booking parameters');
    } catch (error) {
      console.error('Error clearing stored booking parameters:', error);
    }
  };

  // Utility function to clear all booking-related stored data (preserves user auth data)
  const clearAllBookingData = async () => {
    try {
      await Promise.all([
        AsyncStorage.removeItem('currentBookingParams'),
        AsyncStorage.removeItem('currentReservation'),
        AsyncStorage.removeItem('lastSelectedInstructorId'),
        AsyncStorage.removeItem('lastStudentFormData')
      ]);
     // console.log('Cleared all booking-related data (preserved user authentication data)');
    } catch (error) {
      console.error('Error clearing booking data:', error);
    }
  };

  // Utility function to clear ALL data except user authentication info
  const clearAllExceptUserAuth = async () => {
    try {
      // Get all keys first
      const allKeys = await AsyncStorage.getAllKeys();
      
      // Keys to preserve (user authentication data)
      const preserveKeys = [
        'users_id',
        'userData', 
        'userEmail',
        'userFirstName',
        'userLastName',
        'userToken',
        'authToken',
        'refreshToken',
        'loginCredentials'
      ];
      
      // Filter out keys we want to preserve
      const keysToRemove = allKeys.filter(key => 
        !preserveKeys.some(preserveKey => 
          key.toLowerCase().includes(preserveKey.toLowerCase())
        )
      );
      
    //  console.log('Keys to preserve:', allKeys.filter(key => preserveKeys.some(p => key.toLowerCase().includes(p.toLowerCase()))));
    //  console.log('Keys to remove:', keysToRemove);
      
      // Remove non-auth keys
      await Promise.all(keysToRemove.map(key => AsyncStorage.removeItem(key)));
      
    //  console.log(`Cleared ${keysToRemove.length} keys, preserved user authentication data`);
    } catch (error) {
      console.error('Error in comprehensive cleanup:', error);
    }
  };

  // Clean up expired or stale reservations
  const cleanupStaleReservations = async (userId = null, forceCleanup = false) => {
    try {
      // In admin booking mode, prioritize student's ID for cleanup
      let effectiveUserId = userId;
      if (!effectiveUserId) {
        effectiveUserId = isAdminBooking && userInfo?.users_id 
          ? userInfo.users_id 
          : currentUser?.users_id || userInfo?.users_id;
      }
      
      if (effectiveUserId) {
        // Check if we should skip cleanup during active multi-class sessions
        // Look for indicators that this is an active booking session, not a fresh start
        const hasCartSession = route.params?.cartSession || recoveredParams?.cartSession;
        const hasMultiClassPackage = isRecurring || packageClassCount > 1;
        const hasActiveMultiClassSession = hasCartSession && hasMultiClassPackage;
        
        if (hasActiveMultiClassSession && !forceCleanup) {
        //  console.log('🛡️ SKIPPING cleanup - active multi-class session detected (cart session + multi-class package)');
          return;
        }
        
        // Aggressive cleanup: release all existing reservations for this student
        // This ensures no leftover reservations from previous sessions or crashes
      //  console.log('🧽 Performing startup cleanup of all student reservations');
        try {
          const cleanupResponse = await fetch(buildApiUrl('/availability/release-all-student-reservations'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              student_id: effectiveUserId
            })
          });
          
          if (cleanupResponse.ok) {
            const result = await cleanupResponse.json();
            if (result.released_count > 0) {
           //   console.log(`🧽 Startup cleanup: Released ${result.released_count} stale reservations`);
            }
          } else {
            console.warn('⚠️ Startup cleanup failed:', await cleanupResponse.text());
          }
        } catch (cleanupError) {
          console.error('❌ Error during startup cleanup:', cleanupError);
        }
      }

      // Also clean up local storage
      const storedReservation = await AsyncStorage.getItem('currentReservation');
      if (storedReservation) {
        const reservation = JSON.parse(storedReservation);
        const expiryTime = new Date(reservation.expires_at);
        const now = new Date();
        
        // If reservation has expired, remove it from storage
        if (expiryTime <= now) {
         // console.log('🗑️ Removing expired reservation from storage');
          await AsyncStorage.removeItem('currentReservation');
        }
      }
    } catch (error) {
      console.error('❌ Error cleaning up stale reservations:', error);
    }
  };
  
  // Parameter recovery and storage effect
  useEffect(() => {
    const handleParameterRecovery = async () => {
      try {
        // If we have all parameters, store them in AsyncStorage for backup
        if (params.selectedPackage && params.selectedSubject && params.cartSession) {
        //  console.log('Storing complete booking parameters to AsyncStorage');
          await AsyncStorage.setItem('currentBookingParams', JSON.stringify({
            selectedPackage: params.selectedPackage,
            selectedSubject: params.selectedSubject,
            cartSession: params.cartSession,
            timestamp: Date.now()
          }));
          setRecoveredParams({
            selectedPackage: params.selectedPackage,
            selectedSubject: params.selectedSubject,
            cartSession: params.cartSession,
          });
        } else {
          // Try to recover missing parameters
        //  console.log('Some parameters missing, attempting recovery...');
          const recovered = await getAllNavParams();
          setRecoveredParams(recovered);
          
          // Log recovery status
        //  console.log('Parameter recovery status:', {
        //    selectedPackage: !!recovered.selectedPackage,
        //    selectedSubject: !!recovered.selectedSubject,
         //   cartSession: !!recovered.cartSession
         // });
        }
      } catch (error) {
        console.error('Error in parameter recovery:', error);
      }
    };

    handleParameterRecovery();
  }, [params.selectedPackage, params.selectedSubject, params.cartSession]);

  // Handle instructor change - release previous reservations if instructor has changed
  useEffect(() => {
    const handleInstructorChange = async () => {
      try {
        // Only proceed if we have user information and instructor
        if (!instructor?.instructor_id || (!currentUser?.users_id && !userInfo?.users_id)) {
          return;
        }

        const lastInstructorId = await AsyncStorage.getItem('lastSelectedInstructorId');
        const currentInstructorId = instructor.instructor_id.toString();
        const userId = currentUser?.users_id || userInfo?.users_id;
        
      //  console.log('Instructor change check:', {
      //    lastInstructorId,
       //   currentInstructorId,
       //   userId: userId ? 'present' : 'missing',
       //   hasReservedSlot: !!reservedSlot
       // });
        
        if (lastInstructorId && currentInstructorId && lastInstructorId !== currentInstructorId) {
         // console.log(`🔄 Instructor changed from ${lastInstructorId} to ${currentInstructorId}`);
          
          // Check if we're in an active multi-class booking session
          const isActiveMultiClassSession = isRecurring && selectedSlots.length > 0;
          
          if (isActiveMultiClassSession) {
          //  console.log(`⚠️ Instructor change detected during active multi-class session with ${selectedSlots.length} selected slots`);
            //  console.log('🛡️ SKIPPING aggressive cleanup to preserve existing multi-class reservations');
            
            // Just clear single-class state but preserve multi-class selections
            setSelectedTime(null);
            setReservedSlot(null);
            
            if (reservationTimer) {
              clearTimeout(reservationTimer);
              setReservationTimer(null);
            }
            
            await AsyncStorage.removeItem('currentReservation');
            
          } else {
           // console.log('🧹 Performing aggressive cleanup - releasing all reservations for new instructor');
            
            // Use aggressive cleanup: release ALL reservations for this student to prevent any double bookings
            try {
              const releaseAllResponse = await fetch(buildApiUrl('/availability/release-all-student-reservations'), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  student_id: userId
                })
              });
              
              if (releaseAllResponse.ok) {
                const result = await releaseAllResponse.json();
              //  console.log(`✅ Successfully released ${result.released_count} reservations`);
              } else {
                console.warn('⚠️ Failed to release all reservations:', await releaseAllResponse.text());
              }
            } catch (cleanupError) {
              console.error('❌ Error during aggressive cleanup:', cleanupError);
            }

            // Clean up local state
            setSelectedTime(null);
            setReservedSlot(null);
            setSelectedSlots([]);  // Clear multi-class selections too
            
            // Clear reservation timer
            if (reservationTimer) {
              clearTimeout(reservationTimer);
              setReservationTimer(null);
            }
            
            // Clear stored reservation data
            await AsyncStorage.removeItem('currentReservation');
            
           // console.log('🕐 Cleared all local reservation state due to instructor change');
          }
        }
        
        // Store current instructor ID for next comparison
        await AsyncStorage.setItem('lastSelectedInstructorId', currentInstructorId);
        
      } catch (error) {
        console.error('❌ Error handling instructor change:', error);
      }
    };

    // Only run when we have both instructor and user information
    if (instructor?.instructor_id && (currentUser?.users_id || userInfo?.users_id)) {
      handleInstructorChange();
    }
  }, [instructor?.instructor_id, currentUser?.users_id, userInfo?.users_id]);

  // Timeout to prevent infinite loading
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (userLoading) {
        console.warn('User loading timeout - forcing completion');
        setUserLoading(false);
      }
    }, 3000); // 3 second timeout
    
    return () => clearTimeout(timeout);
  }, [userLoading]);

  // Cleanup effect
  useEffect(() => {
    return () => {
      // Clean up reservation timer on unmount
      if (reservationTimer) {
        clearTimeout(reservationTimer);
      }
    };
  }, [reservationTimer]);

  // Load user from AsyncStorage
  useEffect(() => {
    const loadUser = async () => {
      try {
      //  console.log('Loading user from AsyncStorage...');
        
        // Try multiple AsyncStorage keys to find user data
        const userId = await AsyncStorage.getItem('users_id');
        const userEmail = await AsyncStorage.getItem('userEmail');
        const userFirstName = await AsyncStorage.getItem('userFirstName');
        const userLastName = await AsyncStorage.getItem('userLastName');
        const storedUserData = await AsyncStorage.getItem('userData');
        
      //  console.log('Retrieved from AsyncStorage:', {
       //   userId,
       //   userEmail,
       //   userFirstName,
        //  userLastName,
        //  storedUserData: storedUserData ? 'present' : 'null'
       // });
       // console.log('userInfo from params:', userInfo);
        
        let effectiveUserInfo = null;
        
        // Priority 1: Use userInfo from params if it has complete data (email, firstname, lastname)
        if (userInfo && (userInfo.users_id || userInfo.user_id) && userInfo.email && userInfo.firstname) {
          effectiveUserInfo = {
            users_id: userInfo.users_id || userInfo.user_id,
            email: userInfo.email,
            firstname: userInfo.firstname || userInfo.first_name,
            lastname: userInfo.lastname || userInfo.last_name
          };
         // console.log('Using complete userInfo from route params:', effectiveUserInfo);
        }
        
        // Priority 2: Use stored userData object if available and complete
        if (!effectiveUserInfo && storedUserData) {
          try {
            const parsedUserData = JSON.parse(storedUserData);
            if ((parsedUserData.users_id || parsedUserData.user_id) && parsedUserData.email) {
              effectiveUserInfo = {
                users_id: parsedUserData.users_id || parsedUserData.user_id,
                email: parsedUserData.email,
                firstname: parsedUserData.firstname || parsedUserData.first_name,
                lastname: parsedUserData.lastname || parsedUserData.last_name
              };
            //  console.log('Using parsed userData from AsyncStorage:', effectiveUserInfo);
            }
          } catch (parseError) {
            console.warn('Error parsing stored userData:', parseError);
          }
        }
        
        // Priority 3: Use individual AsyncStorage items if complete
        if (!effectiveUserInfo && userId && userEmail && userFirstName) {
          effectiveUserInfo = {
            users_id: userId,
            email: userEmail,
            firstname: userFirstName,
            lastname: userLastName
          };
         // console.log('Using complete individual AsyncStorage items:', effectiveUserInfo);
        }
        
        // Priority 4: Use userInfo from params even if incomplete (better than nothing)
        if (!effectiveUserInfo && userInfo && (userInfo.users_id || userInfo.user_id)) {
          effectiveUserInfo = {
            users_id: userInfo.users_id || userInfo.user_id,
            email: userInfo.email,
            firstname: userInfo.firstname || userInfo.first_name,
            lastname: userInfo.lastname || userInfo.last_name
          };
         // console.log('Using incomplete userInfo from route params as fallback:', effectiveUserInfo);
        }
        
        // Priority 5: Use just userId from AsyncStorage as last resort
        if (!effectiveUserInfo && userId) {
          effectiveUserInfo = {
            users_id: userId,
            email: userEmail,
            firstname: userFirstName,
            lastname: userLastName
          };
       //   console.log('Using userId from AsyncStorage as last resort:', effectiveUserInfo);
        }
        
        // Priority 4: Last resort - try to find any stored user ID
        if (!effectiveUserInfo) {
          const allKeys = await AsyncStorage.getAllKeys();
         // console.log('All AsyncStorage keys:', allKeys);
          
          // Look for any key that might contain user ID
          for (const key of allKeys) {
            if (key.toLowerCase().includes('user') || key.toLowerCase().includes('id')) {
              const value = await AsyncStorage.getItem(key);
           //   console.log(`AsyncStorage ${key}:`, value);
            }
          }
          
          console.warn('No user ID found anywhere - user not logged in');
          effectiveUserInfo = null;
        }
        
        setCurrentUser(effectiveUserInfo);
        
        // Ensure user data is properly stored for future use
        // BUT DO NOT overwrite admin's data during admin booking for a student
        if (effectiveUserInfo && effectiveUserInfo.users_id && !isAdminBooking) {
          try {
            // Store complete user data if we have it
            if (effectiveUserInfo.email && effectiveUserInfo.firstname) {
              await AsyncStorage.setItem('userData', JSON.stringify(effectiveUserInfo));
              await AsyncStorage.setItem('users_id', effectiveUserInfo.users_id);
              await AsyncStorage.setItem('userEmail', effectiveUserInfo.email || '');
              await AsyncStorage.setItem('userFirstName', effectiveUserInfo.firstname || '');
              await AsyncStorage.setItem('userLastName', effectiveUserInfo.lastname || '');
         //     console.log('✅ Stored complete user data for future sessions');
            } else {
              // At least store the user ID
              await AsyncStorage.setItem('users_id', effectiveUserInfo.users_id);
             // console.log('✅ Stored user ID for future sessions');
            }
          } catch (storageError) {
           // console.warn('Could not store user data:', storageError);
          }
        }
        
        // Clean up any expired or stale reservations (but NOT during active multi-class sessions)
        const effectiveUserId = effectiveUserInfo?.users_id;
        if (effectiveUserId) {
          // Check if we're in an active multi-class booking session
          const hasCartSession = route.params?.cartSession || recoveredParams?.cartSession;
          const hasMultiClassPackage = isRecurring || packageClassCount > 1;
          const isActiveBookingSession = hasCartSession && hasMultiClassPackage;
          
          if (isActiveBookingSession) {
           // console.log('🛡️ SKIPPING startup cleanup - active multi-class booking session detected');
          } else {
            await cleanupStaleReservations(effectiveUserId);
          }
        }
        
      } catch (error) {
        console.error('Error loading user from AsyncStorage:', error);
        setCurrentUser(null);
      } finally {
        //console.log('Setting userLoading to false');
        setUserLoading(false);
      }
    };
    
    loadUser();
  }, [userInfo]);

  useEffect(() => {
    const loadAvailableDates = async () => {
      if (instructor && lessonType) {
        await generateAvailableDates();
      }
    };
    
    loadAvailableDates();
    
    // Cleanup function to release any reserved slots
    return () => {
      if (reservedSlot) {
        releaseTimeSlot();
      }
      if (reservationTimer) {
        clearTimeout(reservationTimer);
      }
    };
  }, [instructor, lessonType]);

  useEffect(() => {
    if (selectedDate) {
      fetchAvailableTimes();
    }
  }, [selectedDate]);

  // Remove the recurring day-based time fetching since we're using date-based selection now
  
  // Debug logging
 // console.log('DateTimeSelectionScreen params:', route.params);
 // console.log('recoveredParams state:', recoveredParams);
 // console.log('selectedPackage:', selectedPackage);
 // console.log('isRecurring:', isRecurring);
 // console.log('userLoading state:', userLoading);
//  console.log('currentUser state:', currentUser);
  
  // Additional debugging for navigation issues
 // console.log('cartSession:', cartSession);
 // console.log('selectedSubject:', selectedSubject);
 // console.log('lessonType:', lessonType?.name);
  //console.log('instructor:', instructor?.full_name);
  //console.log('selectedPackage after recovery:', selectedPackage);
  
  // Warn if critical parameters are still missing
  if (!selectedPackage) {
    console.warn('⚠️ selectedPackage is still undefined after parameter recovery');
  }
  if (!cartSession) {
    console.warn('⚠️ cartSession is still undefined after parameter recovery');
  }
  if (!selectedSubject) {
    console.warn('⚠️ selectedSubject is still undefined after parameter recovery');
  }
  
  // Show loading while loading user only
  if (userLoading) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#0f172a" />
              <Text style={styles.loadingText}>
                {userLoading ? 'Authenticating...' : 'Loading...'}
              </Text>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  // Early return if essential data is missing
  if (!instructor || !lessonType) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color="#0f172a" />
              </TouchableOpacity>
              <View style={styles.headerCenter}>
                <Text style={styles.headerText}>Error</Text>
              </View>
              <View style={styles.headerRight} />
            </View>
            <View style={styles.content}>
              <Text style={styles.errorText}>
                Missing required booking information. Please go back and try again.
                {'\n\n'}
                Debug Info:
                {'\n'}• Instructor: {instructor ? 'Found' : 'Missing'}
                {'\n'}• Lesson Type: {lessonType ? 'Found' : 'Missing'}
                {'\n'}• Package: {selectedPackage ? 'Found' : 'Missing'}
              </Text>
              <TouchableOpacity 
                style={styles.retryButton} 
                onPress={() => navigation.navigate('BrowsePrivateLessons')}
              >
                <Text style={styles.retryButtonText}>Start Over</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  const fetchAvailableTimes = async () => {
    if (!selectedDate || (!instructor?.instructor_id && !instructor?.isAnyInstructor)) return;
    
    setLoading(true);
    try {
      const startDate = selectedDate.dateString;
      const endDate = selectedDate.dateString; // Same day for single lesson
      
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate
      });
      
      // Use aggregated endpoint for "Any Instructor"
      let apiUrl;
      if (instructor?.isAnyInstructor) {
        const lessonId = lessonType?.type_id || lessonType?.lesson_id;
        apiUrl = buildApiUrl(`/availability/by-lesson-type/${lessonId}?${params}`);
      } else {
        apiUrl = buildApiUrl(`/instructors/${instructor.instructor_id}/availability?${params}`);
      }
      
      const response = await fetch(apiUrl);
      const data = await response.json();
      
      if (response.ok && data.availability_slots) {
        // Filter slots for the selected date and format them properly
        const filteredSlots = data.availability_slots.filter(slot => 
          slot.availability_date === selectedDate.dateString
        ).map(slot => ({
          ...slot,
          display: `${slot.start_time} - ${slot.end_time}`,
          is_available: true
        }));
        
        setAvailableTimes(filteredSlots);
        
        if (filteredSlots.length === 0) {
          Alert.alert('No Availability', 'No available time slots for this date');
        }
      } else {
        setAvailableTimes([]);
        Alert.alert('No Availability', 'No available time slots for this date');
      }
      
    } catch (error) {
      console.error('Error fetching available times:', error);
      Alert.alert('Error', 'Unable to load available times. Please try again.');
      setAvailableTimes([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableTimesForDay = async () => {
    if (selectedDays.length === 0 || (!instructor?.instructor_id && !instructor?.isAnyInstructor)) return;
    
    setLoading(true);
    try {
      // For multi-class packages, we need to find times that work for all selected days
      // We'll get availability for the next few weeks and filter by selected days
      const today = new Date();
      const endDate = new Date(today);
      endDate.setDate(today.getDate() + 30); // Next 30 days
      
      const params = new URLSearchParams({
        start_date: today.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0]
      });
      
      // Use aggregated endpoint for "Any Instructor"
      let apiUrl;
      if (instructor?.isAnyInstructor) {
        const lessonId = lessonType?.type_id || lessonType?.lesson_id;
        apiUrl = buildApiUrl(`/availability/by-lesson-type/${lessonId}?${params}`);
      } else {
        apiUrl = buildApiUrl(`/instructors/${instructor.instructor_id}/availability?${params}`);
      }
      
      const response = await fetch(apiUrl);
      const data = await response.json();
      
      if (response.ok && data.availability_slots) {
        // Filter slots to only show times for selected days of the week
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        
        // Create a map to group available times by time slot
        const timeSlotMap = {};
        
        data.availability_slots.forEach(slot => {
          const slotDate = new Date(slot.availability_date);
          const dayOfWeek = slotDate.getDay(); // 0 = Sunday, 1 = Monday, etc.
          
          // Only include slots for selected days
          if (selectedDays.includes(dayOfWeek)) {
            const timeKey = `${slot.start_time}-${slot.end_time}`;
            if (!timeSlotMap[timeKey]) {
              timeSlotMap[timeKey] = {
                start_time: slot.start_time,
                end_time: slot.end_time,
                display: `${slot.start_time} - ${slot.end_time}`,
                duration_minutes: slot.duration_minutes,
                is_available: true,
                availability_id: slot.availability_id, // Use first occurrence for booking
                days_available: []
              };
            }
            timeSlotMap[timeKey].days_available.push(dayNames[dayOfWeek]);
          }
        });
        
        // Convert to array and filter times that are available on ALL selected days
        const availableTimeSlots = Object.values(timeSlotMap).filter(timeSlot => {
          // Check if this time is available on all selected days (within the next few weeks)
          const requiredDays = selectedDays.map(index => dayNames[index]);
          return requiredDays.every(day => timeSlot.days_available.includes(day));
        });
        
        setAvailableTimes(availableTimeSlots);
        
        if (availableTimeSlots.length === 0) {
          const selectedDayNames = selectedDays.map(index => dayNames[index]).join(', ');
          Alert.alert('No Availability', `No time slots are available on all selected days: ${selectedDayNames}`);
        }
      } else {
        setAvailableTimes([]);
        const selectedDayNames = selectedDays.map(index => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][index]).join(', ');
        Alert.alert('No Availability', `No available time slots for selected days: ${selectedDayNames}`);
      }
      
    } catch (error) {
      console.error('Error fetching available times for recurring lessons:', error);
      Alert.alert('Error', 'Unable to load available times');
      setAvailableTimes([]);
    } finally {
      setLoading(false);
    }
  };

  const generateTimeSlots = (startTime, endTime) => {
    const slots = [];
    const start = parseTime(startTime);
    const end = parseTime(endTime);
    const duration = parseFloat(lessonType?.duration || 1); // Lesson duration in hours
    
    let currentTime = start;
    
    while (currentTime + (duration * 60) <= end) {
      const timeString = formatTime(currentTime);
      const endTimeString = formatTime(currentTime + (duration * 60));
      
      slots.push({
        time: timeString,
        endTime: endTimeString,
        display: `${timeString} - ${endTimeString}`,
        minutes: currentTime
      });
      
      currentTime += 60; // 1-hour increments
    }
    
    return slots;
  };

  const parseTime = (timeString) => {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
  };

  const formatTime = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
    return `${displayHours}:${mins.toString().padStart(2, '0')} ${period}`;
  };



  const handleTimeSelect = async (time) => {
    // Debug authentication state
    //console.log('handleTimeSelect - currentUser:', currentUser);
    //console.log('handleTimeSelect - userInfo:', userInfo);
   // console.log('handleTimeSelect - currentUser?.users_id:', currentUser?.users_id);
    
    // Validate user authentication - check multiple sources
    let userId = currentUser?.users_id || userInfo?.users_id;
    
    // In admin booking mode, always use the student's ID (userInfo), not the admin's ID (currentUser)
    if (isAdminBooking && userInfo?.users_id) {
      userId = userInfo.users_id;
    }
    
    // If no userId found, try to get it directly from AsyncStorage as last resort
    if (!userId) {
     // console.log('No userId in state, checking AsyncStorage directly...');
      try {
        // Check all possible user-related keys
        const allKeys = await AsyncStorage.getAllKeys();
       // console.log('All AsyncStorage keys during handleTimeSelect:', allKeys);
        
        const storedUserId = await AsyncStorage.getItem('users_id');
        const storedUserData = await AsyncStorage.getItem('userData');
        const userEmail = await AsyncStorage.getItem('userEmail');
        const userFirstName = await AsyncStorage.getItem('userFirstName');
        
      //  console.log('AsyncStorage user data check:', {
        //  storedUserId,
       //   storedUserData: storedUserData ? 'present' : 'null',
       //   userEmail,
       //   userFirstName
       // });
        
        if (storedUserId) {
          userId = storedUserId;
        //  console.log('Found userId in AsyncStorage:', userId);
        } else if (storedUserData) {
          const parsedData = JSON.parse(storedUserData);
          userId = parsedData.users_id || parsedData.user_id;
        //  console.log('Found userId in stored userData:', userId);
        }
      } catch (error) {
        console.error('Error checking AsyncStorage for userId:', error);
      }
    }
    
    if (!userId) {
      console.error('Authentication failed - no user ID found anywhere');
      Alert.alert(
        'Authentication Required',
        'Please log in to book lessons.',
        [{ text: 'Go to Login', onPress: () => navigation.navigate('Login') }]
      );
      return;
    }
    
  //  console.log('Authentication successful - userId:', userId);

    if (isRecurring) {
      // For multi-class packages, add this slot to the selected slots and reserve it immediately
      const newSlot = {
        date: selectedDate?.dateString,
        displayDate: selectedDate?.displayDate,
        time: time,
        slotId: `${selectedDate?.dateString}-${time.availability_id}`
      };
      
      // Check if this exact slot is already selected
      const existingSlotIndex = selectedSlots.findIndex(slot => 
        slot.date === newSlot.date && slot.time.availability_id === time.availability_id
      );
      
      if (existingSlotIndex >= 0) {
        // Remove if already selected and release the reservation
        const slotToRemove = selectedSlots[existingSlotIndex];
        //console.log('Removing already selected slot:', slotToRemove);
        
        await releaseIndividualSlot(slotToRemove);
        setSelectedSlots(prev => prev.filter((_, index) => index !== existingSlotIndex));
        setSelectedTime(null);
        
        // Refresh availability for current date
        if (selectedDate?.dateString) {
          fetchAvailableTimes();
        }
        return;
      }
      
      // Check if we've reached the class limit
      if (selectedSlots.length >= packageClassCount) {
        Alert.alert(
          'Class Limit Reached', 
          `You can only select ${packageClassCount} classes for this package. Remove a class to add a new one.`
        );
        return;
      }
      
      // Reserve this slot immediately (like single class bookings)
      setCheckingAvailability(true);
      
      try {
        //console.log('Reserving multi-class slot immediately:', time.availability_id);
        
        const response = await fetch(buildApiUrl('/availability/reserve'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            availability_id: time.availability_id,
            student_id: userId
          })
        });
        
        const data = await response.json();
        
        if (response.ok) {
         // console.log('Multi-class slot reserved successfully:', data);
          
          // Add the new slot to selected slots
          setSelectedSlots(prev => [...prev, newSlot]);
          setSelectedTime(time);
          
          // Clear date selection to allow selecting another date
          setTimeout(() => {
            setSelectedDate(null);
            setSelectedTime(null);
            setAvailableTimes([]);
          }, 500);
          
        } else if (response.status === 409) {
          Alert.alert('Slot Unavailable', 'This time slot is no longer available. Please select another time.');
          // Refresh available times
          fetchAvailableTimes();
        } else {
          Alert.alert('Booking Error', data.error || 'Unable to reserve time slot');
        }
        
      } catch (error) {
        console.error('Error reserving multi-class slot:', error);
        Alert.alert('Error', 'Unable to reserve time slot. Please try again.');
      } finally {
        setCheckingAvailability(false);
      }
      
      return;
    }

    // Single lesson logic (existing code)
    // If there's already a reserved slot, release it first
    if (reservedSlot) {
      await releaseTimeSlot();
    }
    
    // If selecting the same time, just deselect
    if (selectedTime && selectedTime.availability_id === time.availability_id) {
      setSelectedTime(null);
      return;
    }
    
    setCheckingAvailability(true);
    
    try {
      // Reserve the time slot
      const response = await fetch(buildApiUrl('/availability/reserve'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          availability_id: time.availability_id,
          student_id: userId // Use the validated userId
        })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        const newReservation = {
          booking_slot_id: data.booking_slot_id,
          availability_id: time.availability_id,
          expires_at: new Date(data.reservation_expires_at),
          instructor_id: instructor?.instructor_id
        };
        
        setSelectedTime(time);
        setReservedSlot(newReservation);
        
        // Store reservation info for cleanup in case of navigation changes
        try {
          await AsyncStorage.setItem('currentReservation', JSON.stringify(newReservation));
          //console.log('Stored current reservation info for cleanup');
        } catch (storageError) {
          console.warn('Could not store reservation info:', storageError);
        }
        
        // Set up timer to warn about expiration
        const timeUntilExpiry = new Date(data.reservation_expires_at) - new Date();
        const warningTime = Math.max(0, timeUntilExpiry - 2 * 60 * 1000); // 2 minutes before expiry
        
        if (reservationTimer) {
          clearTimeout(reservationTimer);
        }
        
        const timer = setTimeout(() => {
          Alert.alert(
            'Reservation Expiring',
            'Your time slot reservation will expire in 2 minutes. Please complete your booking soon.',
            [{ text: 'OK' }]
          );
        }, warningTime);
        
        setReservationTimer(timer);
        
      } else if (response.status === 409) {
        Alert.alert('Slot Unavailable', 'This time slot is no longer available. Please select another time.');
        // Refresh available times
        fetchAvailableTimes();
      } else {
        Alert.alert('Booking Error', data.error || 'Unable to reserve time slot');
      }
      
    } catch (error) {
      console.error('Error reserving time slot:', error);
      Alert.alert('Error', 'Unable to reserve time slot. Please try again.');
    } finally {
      setCheckingAvailability(false);
    }
  };

  const handleContinue = async () => {
    if (isRecurring) {
      if (selectedSlots.length !== packageClassCount) {
        Alert.alert(
          'Incomplete Selection',
          `Please select exactly ${packageClassCount} classes. You have selected ${selectedSlots.length}.`
        );
        return;
      }
      
      // Slots are already reserved individually through handleTimeSelect
      // Just verify we have the correct number of slots
      //(`Continuing with ${selectedSlots.length} pre-reserved slots for multi-class booking`);
    } else {
      if (!selectedDate || !selectedTime) {
        Alert.alert('Selection Required', 'Please select both a date and time to continue');
        return;
      }
      
      if (!reservedSlot) {
        Alert.alert('Reservation Required', 'Please reserve a time slot first');
        return;
      }
      
      // Check if reservation is still valid
      if (reservedSlot.expires_at < new Date()) {
        Alert.alert('Reservation Expired', 'Your time slot reservation has expired. Please select a new time.');
        setSelectedTime(null);
        setReservedSlot(null);
        fetchAvailableTimes(); // Refresh availability
        return;
      }
    }
    
    // Get the most complete user information available using priority system
    let effectiveUserInfo = null;
    
    //('Determining effective user info for navigation...');
   // console.log('currentUser:', currentUser);
   // console.log('userInfo:', userInfo);
    
    // Priority 1: Use userInfo from params if it has complete data
    if (userInfo && (userInfo.users_id || userInfo.user_id) && userInfo.email && userInfo.firstname) {
      effectiveUserInfo = userInfo;
     // console.log('Using complete userInfo from params for navigation:', effectiveUserInfo);
    }
    
    // Priority 2: Use currentUser if it has complete data
    else if (currentUser && currentUser.users_id && currentUser.email && currentUser.firstname) {
      effectiveUserInfo = currentUser;
     // console.log('Using complete currentUser for navigation:', effectiveUserInfo);
    }
    
    // Priority 3: Try to get complete data from AsyncStorage
    else {
      //console.log('User info incomplete, trying to get complete data from AsyncStorage...');
      try {
        const storedUserId = await AsyncStorage.getItem('users_id');
        const storedUserData = await AsyncStorage.getItem('userData');
        const userEmail = await AsyncStorage.getItem('userEmail');
        const userFirstName = await AsyncStorage.getItem('userFirstName');
        const userLastName = await AsyncStorage.getItem('userLastName');
        
        // Try stored userData object first
        if (storedUserData) {
          const parsedData = JSON.parse(storedUserData);
          if ((parsedData.users_id || parsedData.user_id) && parsedData.email) {
            effectiveUserInfo = {
              users_id: parsedData.users_id || parsedData.user_id,
              email: parsedData.email,
              firstname: parsedData.firstname || parsedData.first_name,
              lastname: parsedData.lastname || parsedData.last_name
            };
          //  console.log('Using stored userData for navigation:', effectiveUserInfo);
          }
        }
        
        // Fall back to individual items if userData incomplete
        if (!effectiveUserInfo && storedUserId && userEmail && userFirstName) {
          effectiveUserInfo = {
            users_id: storedUserId,
            email: userEmail,
            firstname: userFirstName,
            lastname: userLastName
          };
         // console.log('Using individual AsyncStorage items for navigation:', effectiveUserInfo);
        }
        
        // Last resort: use whatever we have even if incomplete
        if (!effectiveUserInfo) {
          effectiveUserInfo = currentUser || userInfo || {
            users_id: storedUserId,
            email: userEmail,
            firstname: userFirstName,
            lastname: userLastName
          };
          //console.log('Using fallback user info for navigation:', effectiveUserInfo);
        }
        
      } catch (error) {
        console.error('Error getting user info for navigation:', error);
        effectiveUserInfo = currentUser || userInfo;
      }
    }
    
    // Ensure all required parameters are included
    const navigationParams = {
      lessonType, 
      instructor, 
      selectedPackage: selectedPackage,
      selectedSubject: selectedSubject,
      userInfo: effectiveUserInfo,
      cartSession: cartSession,
      selectedTimeSlot: selectedTime, // Pass the whole time object
      // Curriculum level (forwarded from earlier screens; may be null)
      selectedLevel: route.params?.selectedLevel || null,
      level_id: route.params?.level_id || route.params?.selectedLevel?.level_id || null,
      // Pass appropriate scheduling info based on lesson type
      ...(isRecurring ? {
        selectedSlots: selectedSlots,
        isRecurring: true,
        classCount: packageClassCount
      } : {
        selectedDate: selectedDate?.dateString,
        selectedTime: selectedTime?.start_time || selectedTime?.time,
        isRecurring: false,
        reservedSlot: reservedSlot ? {
          ...reservedSlot,
          expires_at: reservedSlot.expires_at instanceof Date 
            ? reservedSlot.expires_at.toISOString() 
            : reservedSlot.expires_at // Handle case where it's already a string
        } : null // Pass reservation info for booking confirmation
      })
    };

    // Validate critical parameters before navigation
    if (!navigationParams.selectedPackage) {
      Alert.alert(
        'Package Information Missing',
        'The lesson package information could not be recovered. This can happen when navigating between screens. Please restart the booking process to ensure all information is properly captured.',
        [
          { text: 'Restart Booking', onPress: () => navigation.navigate('BrowsePrivateLessons') },
          { text: 'Cancel' }
        ]
      );
      return;
    }

    if (!navigationParams.cartSession) {
      Alert.alert(
        'Booking Session Lost',
        'Your booking session information could not be recovered. This can happen when navigating between screens or if the session has expired. Please restart the booking process.',
        [
          { text: 'Restart Booking', onPress: () => navigation.navigate('BrowsePrivateLessons') },
          { text: 'Cancel' }
        ]
      );
      return;
    }

    if (!navigationParams.selectedSubject) {
      Alert.alert(
        'Subject Information Missing',
        'The lesson subject information could not be recovered. Please restart the booking process to ensure all information is properly captured.',
        [
          { text: 'Restart Booking', onPress: () => navigation.navigate('BrowsePrivateLessons') },
          { text: 'Cancel' }
        ]
      );
      return;
    }

   // console.log('Navigation params for next screen:', navigationParams);
   
   // In admin booking mode, skip StudentSelection and go directly to Payment
   if (isAdminBooking) {
     navigation.navigate('Payment', {
       ...navigationParams,
       isAdminBooking: true // Ensure the flag is passed to PaymentScreen
     });
   } else {
     navigation.navigate('StudentSelection', navigationParams);
   }
  };

  const handleDateSelection = async (item) => {
    // If selecting a different date, clear time selection and release any reserved slot
    if (selectedDate?.dateString !== item.dateString) {
    //  console.log(`📅 Date changed from ${selectedDate?.dateString || 'none'} to ${item.dateString}`);
      
      // Release any current reservation since date changed
      if (reservedSlot) {
     //   console.log('📤 Releasing reserved slot due to date change');
        await releaseTimeSlot();
      }
      
      // Clear selected time since date changed
      if (selectedTime) {
        setSelectedTime(null);
     //   console.log('🕐 Cleared selected time due to date change');
      }
    }
    
    setSelectedDate(item);
  };

  // Build a set of available date strings for fast lookup
  const availableDateSet = new Set(availableDates.map(d => d.dateString));

  const renderCalendar = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const monthLabel = new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const dayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    // Build grid rows
    const rows = [];
    let cells = [];
    // Leading blanks
    for (let i = 0; i < firstDay; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
      if (cells.length === 7) {
        rows.push(cells);
        cells = [];
      }
    }
    // Trailing blanks
    if (cells.length > 0) {
      while (cells.length < 7) cells.push(null);
      rows.push(cells);
    }

    // Check if we can go to previous month (allow up to 6 months before today)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const minYear = sixMonthsAgo.getFullYear();
    const minMonth = sixMonthsAgo.getMonth();
    const canGoPrev = year > minYear || (year === minYear && month > minMonth);

    return (
      <View style={styles.calendarContainer}>
        {/* Month navigation */}
        <View style={styles.calendarHeader}>
          <TouchableOpacity
            onPress={() => {
              if (canGoPrev) {
                setCalendarMonth(new Date(year, month - 1, 1));
              }
            }}
            style={[styles.calendarNavButton, !canGoPrev && { opacity: 0.3 }]}
            disabled={!canGoPrev}
          >
            <Ionicons name="chevron-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.calendarMonthLabel}>{monthLabel}</Text>
          <TouchableOpacity
            onPress={() => setCalendarMonth(new Date(year, month + 1, 1))}
            style={styles.calendarNavButton}
          >
            <Ionicons name="chevron-forward" size={22} color="#0f172a" />
          </TouchableOpacity>
        </View>

        {/* Day-of-week headers */}
        <View style={styles.calendarDayHeaders}>
          {dayHeaders.map(dh => (
            <Text key={dh} style={styles.calendarDayHeaderText}>{dh}</Text>
          ))}
        </View>

        {/* Day grid */}
        {rows.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.calendarRow}>
            {row.map((day, colIdx) => {
              if (day === null) {
                return <View key={colIdx} style={styles.calendarCellEmpty} />;
              }
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isAvailable = availableDateSet.has(dateStr);
              const isSelected = selectedDate?.dateString === dateStr;

              return (
                <TouchableOpacity
                  key={colIdx}
                  style={[
                    styles.calendarCell,
                    isAvailable && !isSelected && styles.calendarCellAvailable,
                    isSelected && styles.calendarCellSelected,
                    !isAvailable && styles.calendarCellDisabled,
                  ]}
                  disabled={!isAvailable}
                  onPress={() => {
                    const matchedDate = availableDates.find(d => d.dateString === dateStr);
                    if (matchedDate) handleDateSelection(matchedDate);
                  }}
                >
                  <Text style={[
                    styles.calendarDayText,
                    isAvailable && !isSelected && styles.calendarDayAvailableText,
                    isSelected && styles.calendarDaySelectedText,
                    !isAvailable && styles.calendarDayDisabledText,
                  ]}>
                    {day}
                  </Text>
                  {isAvailable && !isSelected && (
                    <View style={styles.calendarAvailableDot} />
                  )}
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={14} color="#fff" style={{ marginTop: 1 }} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    );
  };

  const renderTimeSlot = ({ item }) => {
    const displayTime = item.start_time && item.end_time 
      ? `${item.start_time} - ${item.end_time}`
      : item.display;
    
    // More precise selection check
    const isSelected = selectedTime && (
      (item.availability_id && selectedTime.availability_id === item.availability_id) ||
      (item.slot_id && selectedTime.slot_id === item.slot_id) ||
      (item.time && selectedTime.time === item.time) ||
      (item.start_time && selectedTime.start_time === item.start_time)
    );
    
    const isAvailable = item.is_available !== false; // Default to available if not specified
    const isReserved = reservedSlot && reservedSlot.availability_id === item.availability_id;
    
    return (
      <TouchableOpacity
        style={[
          styles.timeSlot,
          isSelected && styles.selectedTimeSlot,
          !isAvailable && styles.disabledTimeSlot,
          isReserved && styles.reservedTimeSlot
        ]}
        onPress={() => handleTimeSelect(item)}
        disabled={checkingAvailability || !isAvailable}
      >
        <View style={{ flex: 1 }}>
          <Text style={[
            styles.timeText,
            isSelected && styles.selectedTimeText,
            !isAvailable && styles.disabledTimeText
          ]}>
            {displayTime}
          </Text>
          {instructor?.isAnyInstructor && item.instructor_name && (
            <Text style={{ fontSize: 12, color: '#aaa', marginTop: 2 }}>
              with {item.instructor_name}
            </Text>
          )}
        </View>
        {isSelected && (
          <View style={styles.slotStatusContainer}>
            <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} style={styles.timeCheckIcon} />
            {isReserved && (
              <Text style={styles.reservedText}>Reserved</Text>
            )}
          </View>
        )}
        {!isAvailable && (
          <Text style={styles.unavailableText}>Booked</Text>
        )}
        {checkingAvailability && item.availability_id === selectedTime?.availability_id && (
          <ActivityIndicator size="small" color={ACCENT_CYAN} style={styles.loadingSpinner} />
        )}
      </TouchableOpacity>
    );
  };

  try {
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
              <Ionicons name="calendar" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Schedule Lesson</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Pick Date & Time</Text>
            <Text style={styles.subtitle}>
              Schedule your lesson with {instructor?.full_name || 'your instructor'}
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
              <View style={[styles.progressStep, styles.currentStep]}>
                <Text style={styles.stepNumber}>3</Text>
              </View>
            </View>
            <View style={styles.progressLabels}>
              <Text style={styles.progressLabel}>Lesson</Text>
              <Text style={styles.progressLabel}>Instructor</Text>
              <Text style={[styles.progressLabel, styles.currentLabel]}>Schedule</Text>
            </View>
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Selected Instructor Summary */}
            {instructor && (
              <View style={styles.instructorSummary}>
                <Text style={styles.summaryTitle}>Selected Instructor</Text>
                <View style={styles.summaryRow}>
                  <View style={styles.instructorInfo}>
                    <Text style={styles.instructorName}>{instructor.full_name}</Text>
                    <Text style={styles.instructorRate}>Lesson: ${lessonType?.base_price || lessonType?.price || 50}/session</Text>
                  </View>
                </View>
              </View>
            )}

            {/* Package Summary */}
            {selectedPackage && (
              <View style={styles.packageSummary}>
                <Text style={styles.summaryTitle}>Selected Package</Text>
                <Text style={styles.packageText}>
                  {packageClassCount} {packageClassCount === 1 ? 'Class' : 'Classes'} - {selectedSubject?.name || 'Subject'}
                </Text>
                {isRecurring && (
                  <Text style={styles.recurringNote}>
                    * Recurring weekly lessons at the same day and time
                  </Text>
                )}
              </View>
            )}

            {/* Date Selection */}
            {isRecurring ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Select {packageClassCount} Class Sessions</Text>
                <Text style={styles.sectionSubtitle}>
                  Choose {packageClassCount} different dates and times for your classes ({selectedSlots.length}/{packageClassCount} selected)
                </Text>
                
                {renderCalendar()}
              </View>
            ) : (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Select Date</Text>
                {renderCalendar()}
              </View>
            )}

            {/* Time Selection */}
            {selectedDate && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  {isRecurring ? 'Select Time for This Date' : 'Select Time'}
                </Text>
                <Text style={styles.sectionSubtitle}>
                  {isRecurring 
                    ? `Available times for ${selectedDate?.displayDate} (Class ${selectedSlots.length + 1} of ${packageClassCount})`
                    : `Available times for ${selectedDate?.displayDate || 'selected date'}`
                  }
                </Text>
                
                {loading ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="small" color="#fff" />
                    <Text style={styles.loadingText}>Loading available times...</Text>
                  </View>
                ) : (
                  <View style={styles.timeSlotsContainer}>
                    <FlatList
                      data={availableTimes || []}
                      renderItem={renderTimeSlot}
                      keyExtractor={(item, index) => item?.slot_id?.toString() || item?.time || `time-${index}`}
                      numColumns={2}
                      columnWrapperStyle={availableTimes?.length > 1 ? styles.timeRow : null}
                      scrollEnabled={false}
                      ListEmptyComponent={
                        <Text style={styles.noTimesText}>No available time slots</Text>
                      }
                    />
                  </View>
                )}
                
                {checkingAvailability && (
                  <View style={styles.checkingContainer}>
                    <ActivityIndicator size="small" color={ACCENT_CYAN} />
                    <Text style={styles.checkingText}>Checking availability...</Text>
                  </View>
                )}
              </View>
            )}

            {/* Selected Classes Summary for Multi-Class Packages */}
            {isRecurring && selectedSlots.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Selected Classes ({selectedSlots.length}/{packageClassCount})</Text>
                <View style={styles.selectedSlotsContainer}>
                  {selectedSlots.map((slot, index) => (
                    <View key={slot.slotId} style={styles.selectedSlotCard}>
                      <View style={styles.slotInfo}>
                        <Text style={styles.slotNumber}>Class {index + 1}</Text>
                        <Text style={styles.slotDate}>{slot.displayDate}</Text>
                        <Text style={styles.slotTime}>
                          {slot.time.start_time && slot.time.end_time 
                            ? `${slot.time.start_time} - ${slot.time.end_time}`
                            : slot.time.display || slot.time.time
                          }
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.removeSlotButton}
                        onPress={async () => {
                         // console.log(`🗑️ User clicked X to remove slot ${index + 1}:`, {
                        //    slotId: slot.slotId,
                         //   date: slot.date,
                          //  time: slot.time.start_time || slot.time.time,
                        //    availabilityId: slot.time.availability_id,
                         //   currentTotalSlots: selectedSlots.length
                        //  });
                          
                          // Release the reservation for ONLY this specific slot
                          await releaseIndividualSlot(slot);
                          
                          // Remove from selected slots array
                          const previousCount = selectedSlots.length;
                          setSelectedSlots(prev => prev.filter((_, i) => i !== index));
                          
                          //console.log(`✅ Slot ${index + 1} removed from UI (${previousCount} → ${previousCount - 1} slots)`);
                        }}
                      >
                        <Ionicons name="close-circle" size={24} color="#FF6B6B" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
                
                {selectedSlots.length < packageClassCount && (
                  <Text style={styles.selectMoreNote}>
                    Select {packageClassCount - selectedSlots.length} more class{packageClassCount - selectedSlots.length === 1 ? '' : 'es'} to continue
                  </Text>
                )}
              </View>
            )}

            {/* Reservation Status */}
            {reservedSlot && (
              <View style={styles.reservationStatus}>
                <View style={styles.reservationHeader}>
                  <Ionicons name="time" size={16} color={ACCENT_CYAN} />
                  <Text style={styles.reservationTitle}>Time Slot Reserved</Text>
                </View>
                <Text style={styles.reservationText}>
                  Your slot is reserved for 15 minutes. Complete booking to secure your lesson.
                </Text>
              </View>
            )}

            {/* Booking Summary */}
            {((selectedDate && selectedTime && !isRecurring) || (isRecurring && selectedSlots.length === packageClassCount)) && (
              <View style={styles.bookingSummary}>
                <Text style={styles.summaryTitle}>Booking Summary</Text>
                <View style={styles.summaryDetails}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Lesson:</Text>
                    <Text style={styles.summaryValue}>{lessonType?.name || 'Unknown'}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Instructor:</Text>
                    <Text style={styles.summaryValue}>{instructor?.full_name || 'Unknown'}</Text>
                  </View>
                  {isRecurring ? (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Classes:</Text>
                      <Text style={styles.summaryValue}>{selectedSlots.length} selected</Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Date:</Text>
                        <Text style={styles.summaryValue}>{selectedDate?.displayDate || 'Not selected'}</Text>
                      </View>
                      <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Time:</Text>
                        <Text style={styles.summaryValue}>
                          {selectedTime?.start_time && selectedTime?.end_time 
                            ? `${selectedTime.start_time} - ${selectedTime.end_time}`
                            : selectedTime?.display || selectedTime?.time || 'Not selected'}
                        </Text>
                      </View>
                    </>
                  )}
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Duration:</Text>
                    <Text style={styles.summaryValue}>{selectedTime?.duration_minutes ? `${selectedTime.duration_minutes} min` : `${lessonType?.duration || 1} hour(s)`}</Text>
                  </View>
                  <View style={[styles.summaryRow, styles.totalRow]}>
                    <Text style={styles.totalLabel}>Total:</Text>
                    <Text style={styles.totalValue}>
                      ${selectedPackage?.price ? selectedPackage.price.toFixed(2) : (parseFloat(lessonType?.base_price || lessonType?.price || 50) * parseFloat(lessonType?.duration || 1)).toFixed(2)}
                    </Text>
                  </View>
                  {reservedSlot && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Status:</Text>
                      <Text style={[styles.summaryValue, { color: ACCENT_CYAN }]}>Reserved</Text>
                    </View>
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Continue Button */}
          {((selectedDate && selectedTime && !isRecurring) || (isRecurring && selectedSlots.length === packageClassCount)) && (
            <View style={styles.continueContainer}>
              <TouchableOpacity
                style={styles.continueButton}
                onPress={handleContinue}
                disabled={loading || checkingAvailability}
              >
                <Text style={styles.continueButtonText}>
                  {loading || checkingAvailability ? 'Please wait...' : 'Continue to Student Info'}
                </Text>
                {!loading && !checkingAvailability && (
                  <Ionicons name="arrow-forward" size={20} color="#fff" />
                )}
                {(loading || checkingAvailability) && (
                  <ActivityIndicator size="small" color="#fff" style={{ marginLeft: 8 }} />
                )}
              </TouchableOpacity>
            </View>
          )}
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  } catch (error) {
    console.error('DateTimeSelectionScreen render error:', error);
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color="#0f172a" />
              </TouchableOpacity>
              <View style={styles.headerCenter}>
                <Text style={styles.headerText}>Error</Text>
              </View>
              <View style={styles.headerRight} />
            </View>
            <View style={styles.content}>
              <Text style={styles.errorText}>
                An error occurred while loading the schedule. Please try again.
                {'\n\n'}
                Error: {error.message}
              </Text>
              <TouchableOpacity 
                style={styles.retryButton} 
                onPress={() => navigation.goBack()}
              >
                <Text style={styles.retryButtonText}>Go Back</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }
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
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 20,
    fontWeight: '500',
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
    backgroundColor: '#e2e8f0',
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
    backgroundcolor: ACCENT_CYAN,
    bordercolor: ACCENT_CYAN,
  },
  stepNumber: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 14,
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 8,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  progressLabel: {
    color: '#475569',
    fontSize: 12,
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
  instructorSummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  packageSummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  packageText: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '600',
    marginTop: 4,
  },
  recurringNote: {
    fontSize: 12,
    color: '#475569',
    fontStyle: 'italic',
    marginTop: 6,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  instructorInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  instructorRate: {
    fontSize: 14,
    color: '#475569',
  },
  ratingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: 14,
    color: '#0f172a',
    marginLeft: 4,
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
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
    marginBottom: 16,
  },
  datesContainer: {
    paddingVertical: 8,
  },
  // Calendar styles
  calendarContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
  },
  calendarMonthLabel: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: 0.3,
  },
  calendarDayHeaders: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  calendarDayHeaderText: {
    width: (Dimensions.get('window').width - 80) / 7,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
  },
  calendarRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 4,
  },
  calendarCellEmpty: {
    width: (Dimensions.get('window').width - 80) / 7,
    height: 44,
  },
  calendarCell: {
    width: (Dimensions.get('window').width - 80) / 7,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  calendarCellAvailable: {
    backgroundColor: '#e2e8f0',
  },
  calendarCellSelected: {
    backgroundColor: BRAND_GREEN,
  },
  calendarCellDisabled: {
    opacity: 0.25,
  },
  calendarDayText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94a3b8',
  },
  calendarDayAvailableText: {
    color: '#0f172a',
    fontWeight: '700',
  },
  calendarDaySelectedText: {
    color: '#fff',
    fontWeight: '800',
  },
  calendarDayDisabledText: {
    color: '#cbd5e1',
  },
  calendarAvailableDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: ACCENT_CYAN,
    marginTop: 2,
  },
  dateCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 100,
    alignItems: 'center',
  },
  selectedDateCard: {
    backgroundColor: 'rgba(122, 193, 67, 0.4)',
    borderColor: BRAND_GREEN,
    borderWidth: 2,
  },
  dateText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  selectedDateText: {
    color: '#fff',
    fontWeight: '700',
  },
  daysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    width: (width - 56) / 7, // 7 days per row with gaps
    minHeight: 60,
    position: 'relative',
  },
  selectedDayCard: {
    backgroundColor: 'rgba(122, 193, 67, 0.4)',
    borderColor: BRAND_GREEN,
    borderWidth: 2,
  },
  disabledDayCard: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  dayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  selectedDayText: {
    color: '#fff',
    fontWeight: '700',
  },
  disabledDayText: {
    color: '#94a3b8',
  },
  dayCheckIcon: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
  selectedDaysNote: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
  subsectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
    marginTop: 8,
  },
  selectedSlotsContainer: {
    gap: 12,
  },
  selectedSlotCard: {
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: BRAND_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slotInfo: {
    flex: 1,
  },
  slotNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND_GREEN,
    marginBottom: 4,
  },
  slotDate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 2,
  },
  slotTime: {
    fontSize: 14,
    color: '#475569',
  },
  removeSlotButton: {
    padding: 4,
  },
  selectMoreNote: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 16,
    fontStyle: 'italic',
  },
  errorText: {
    color: '#0f172a',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 50,
    paddingHorizontal: 20,
    lineHeight: 24,
  },
  retryButton: {
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 0,
    marginTop: 30,
    alignSelf: 'center',
  },
  retryButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  noTimesText: {
    color: '#475569',
    fontSize: 14,
    textAlign: 'center',
    fontStyle: 'italic',
    paddingVertical: 20,
  },
  checkIcon: {
    marginTop: 4,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadingText: {
    color: '#0f172a',
    marginLeft: 8,
    fontSize: 14,
  },
  timeSlotsContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
  },
  timeRow: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  timeSlot: {
    flex: 0.48,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  selectedTimeSlot: {
    backgroundColor: 'rgba(122, 193, 67, 0.4)',
    borderColor: BRAND_GREEN,
    borderWidth: 2,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  selectedTimeText: {
    color: '#fff',
    fontWeight: '700',
  },
  disabledTimeSlot: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  disabledTimeText: {
    color: '#94a3b8',
  },
  unavailableText: {
    fontSize: 10,
    color: '#94a3b8',
    fontStyle: 'italic',
    marginTop: 2,
  },
  timeCheckIcon: {
    marginTop: 4,
  },
  reservedTimeSlot: {
    backgroundColor: 'rgba(0, 212, 255, 0.3)',
    borderColor: ACCENT_CYAN,
    borderWidth: 2,
  },
  slotStatusContainer: {
    alignItems: 'center',
    marginTop: 4,
  },
  reservedText: {
    fontSize: 10,
    color: ACCENT_CYAN,
    fontWeight: '600',
    marginTop: 2,
  },
  loadingSpinner: {
    marginTop: 4,
  },
  checkingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  checkingText: {
    color: ACCENT_CYAN,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '600',
  },
  reservationStatus: {
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: ACCENT_CYAN,
  },
  reservationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  reservationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginLeft: 8,
  },
  reservationText: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 18,
  },
  bookingSummary: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryDetails: {
    marginTop: 8,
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
    borderRadius: 0,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  continueButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
});

export default DateTimeSelectionScreen;
