import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Animated,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import PaymentService from '../services/paymentService';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#7C3AED';
const LIGHT_GRAY = '#f8f9fa';
const PAGE_SIZE = 10;
// Flashing Payment Pending Component
const FlashingPaymentPending = () => {
  const [fadeAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    const flashAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );

    flashAnimation.start();

    return () => flashAnimation.stop();
  }, [fadeAnim]);

  return (
    <Animated.View style={[styles.paymentPendingContainer, { opacity: fadeAnim }]}>
      <Ionicons name="warning" size={14} color="#00a0cc" />
      <Text style={styles.paymentPendingText}>PAYMENT PENDING</Text>
    </Animated.View>
  );
};

const MyEnrollmentsScreen = ({ route, navigation }) => {
  const [enrollments, setEnrollments] = useState([]);
  const [packagePurchases, setPackagePurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(null); // Track which enrollment is being cancelled
  const [activeTab, setActiveTab] = useState('all'); // Track active tab
  const [currentPage, setCurrentPage] = useState(1);
  
  // PayPal payment states
  const [payingBookingId, setPayingBookingId] = useState(null);
  const [showPaypalProcessing, setShowPaypalProcessing] = useState(false);
  const [paypalOrderId, setPaypalOrderId] = useState(null);
  const [pendingPaymentEnrollment, setPendingPaymentEnrollment] = useState(null);
  const [paypalEnabled, setPaypalEnabled] = useState(false);

  // Gift card redemption against an already-existing pending booking
  const [giftCardInputBookingId, setGiftCardInputBookingId] = useState(null);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [applyingGiftCard, setApplyingGiftCard] = useState(false);

  // Get user data from route params
  const userData = route.params || {};

  // Tab configuration
  const tabs = [
    { key: 'all', label: 'All', icon: 'list' },
    { key: 'packages', label: 'Packages', icon: 'gift' },
    { key: 'pending', label: 'Pending', icon: 'time' },
    { key: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle' },
    { key: 'completed', label: 'Completed', icon: 'trophy' },
    { key: 'cancelled', label: 'Cancelled', icon: 'close-circle' },
  ];

  useFocusEffect(useCallback(() => {
    fetchEnrollments();
    checkPaypalEnabled();
  }, []));

  // Reset to page 1 whenever the active status filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab]);

  const checkPaypalEnabled = async () => {
    try {
      const enabled = await isFeatureEnabled('card_payment');
      setPaypalEnabled(enabled);
    } catch (error) {
      console.error('Error checking PayPal feature flag:', error);
      setPaypalEnabled(false);
    }
  };

  const fetchEnrollments = async () => {
    try {
      setLoading(true);
     // // console.log(('Fetching enrollments...');
      
      // Get user data
      let user = userData;
      if (!user || !user.users_id) {
       // // console.log(('No user data in route params, checking AsyncStorage...');
        const userInfo = await AsyncStorage.getItem('userInfo');
        if (!userInfo) {
          Alert.alert('Error', 'Please log in again');
          navigation.goBack();
          return;
        }
        user = JSON.parse(userInfo);
      }

      const studentId = user.users_id || user.user_id || user.id;
      //// console.log(('Student ID for enrollment fetch:', studentId);
      
      if (!studentId) {
        Alert.alert('Error', 'User ID not found. Please log in again.');
        navigation.goBack();
        return;
      }

      // Fetch regular enrollments
      const url = buildApiUrl(`/private-lesson-enrollments/${studentId}`);
     // // console.log(('Fetching from URL:', url);
      
      const response = await fetch(url);
      const data = await response.json();
      
      //// console.log(('Enrollment API response:', { status: response.status, data });

      if (response.ok) {
        setEnrollments(data.enrollments || []);
       // // console.log(('Enrollments set:', data.enrollments?.length || 0);
      } else {
        console.error('API error:', data.error);
        Alert.alert('Error', data.error || 'Failed to fetch enrollments');
      }

      // Fetch package purchases
      const packageUrl = buildApiUrl(`/package-purchases?student_id=${studentId}`);
      //console.log('Fetching package purchases from:', packageUrl);
      
      const packageResponse = await fetch(packageUrl);
      const packageData = await packageResponse.json();
      
      //console.log('Package purchases response:', packageData);
      
      if (packageResponse.ok) {
        setPackagePurchases(packageData.purchases || []);
        //console.log('Package purchases set:', packageData.purchases?.length || 0);
      }
    } catch (error) {
      console.error('Error fetching enrollments:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchEnrollments();
    setRefreshing(false);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#ff9500';
      case 'confirmed': return BRAND_GREEN;
      case 'completed': return DEEP_PURPLE;
      case 'cancelled': return '#ff3b30';
      default: return '#666';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Not scheduled';
    
    try {
      const date = new Date(dateString);
      
      // Check if the date is valid
      if (isNaN(date.getTime())) {
        return 'Invalid date';
      }
      
      // Format only the date portion (no time)
      return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (error) {
      return 'Date formatting error';
    }
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return 'Not scheduled';
    
    try {
      const date = new Date(dateString);
      
      // Check if the date is valid
      if (isNaN(date.getTime())) {
        return 'Invalid date';
      }
      
      // Format the date with time
      return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short'
      });
    } catch (error) {
      return 'Date formatting error';
    }
  };

  const formatTime = (timeValue) => {
    if (!timeValue) return 'Not set';
    
    try {
      // If it's a number (hours as decimal), convert to HH:MM format
      if (typeof timeValue === 'number') {
        const hours = Math.floor(timeValue);
        const minutes = Math.round((timeValue % 1) * 60);
        const period = hours >= 12 ? 'PM' : 'AM';
        const displayHours = hours > 12 ? hours - 12 : (hours === 0 ? 12 : hours);
        return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
      }
      
      // If it's a string that looks like "HH:MM:SS" or "HH:MM", format it
      if (typeof timeValue === 'string') {
        // Handle time strings like "14:30:00" or "14:30"
        const timeParts = timeValue.split(':');
        if (timeParts.length >= 2) {
          const hours = parseInt(timeParts[0]);
          const minutes = parseInt(timeParts[1]);
          const period = hours >= 12 ? 'PM' : 'AM';
          const displayHours = hours > 12 ? hours - 12 : (hours === 0 ? 12 : hours);
          return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
        }
        
        // If it's already formatted, return as is
        return timeValue;
      }
      
      // Fallback: convert to string
      return timeValue.toString();
    } catch (error) {
      return 'Time formatting error';
    }
  };

  const getSessionTiming = (lessonDate) => {
    if (!lessonDate) return { text: 'Not scheduled', color: '#999', icon: 'help-circle' };
    
    const sessionDate = new Date(lessonDate);
    const today = new Date();
    const timeDiff = sessionDate.getTime() - today.getTime();
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
    
    if (daysDiff < 0) {
      return { text: 'Past session', color: '#666', icon: 'checkmark-circle' };
    } else if (daysDiff === 0) {
      return { text: 'Today!', color: '#00a0cc', icon: 'flash' };
    } else if (daysDiff === 1) {
      return { text: 'Tomorrow', color: ACCENT_CYAN, icon: 'calendar' };
    } else if (daysDiff <= 7) {
      return { text: `In ${daysDiff} days`, color: BRAND_GREEN, icon: 'calendar' };
    } else {
      return { text: `In ${daysDiff} days`, color: '#4A90E2', icon: 'calendar' };
    }
  };

  // Check if lesson is within 24 hours
  const isLessonWithin24Hours = (lessonDate, lessonTime) => {
    if (!lessonDate) {
      // console.log(('🚫 No lesson date provided');
      return false;
    }
    
    try {
      // Combine date and time to get exact lesson datetime
      const lessonDateTime = new Date(lessonDate);
      // console.log(('📅 Original lesson date:', lessonDate);
      // console.log(('🕐 Original lesson time:', lessonTime);
      // console.log(('📆 Parsed lesson date:', lessonDateTime);
      
      // Handle different lesson time formats
      if (lessonTime !== null && lessonTime !== undefined) {
        let hours, minutes = 0;
        
        if (typeof lessonTime === 'number') {
          // If lessonTime is a number (like 8 for 8:00 AM)
          hours = Math.floor(lessonTime);
          minutes = Math.round((lessonTime - hours) * 60);
          // console.log(('🔢 Lesson time as number:', lessonTime, '→ hours:', hours, 'minutes:', minutes);
        } else if (typeof lessonTime === 'string' && lessonTime.includes(':')) {
          // If lessonTime is a string like "8:00"
          const timeParts = lessonTime.split(':');
          if (timeParts.length >= 2) {
            hours = parseInt(timeParts[0]);
            minutes = parseInt(timeParts[1]);
            // console.log(('📝 Lesson time as string:', lessonTime, '→ hours:', hours, 'minutes:', minutes);
          }
        } else if (typeof lessonTime === 'string') {
          // If lessonTime is just a number as string like "8"
          const timeNum = parseInt(lessonTime);
          if (!isNaN(timeNum)) {
            hours = timeNum;
            minutes = 0;
            // console.log(('🔤 Lesson time as number string:', lessonTime, '→ hours:', hours, 'minutes:', minutes);
          }
        }
        
        // Validate and set the time if we have valid hours
        if (hours !== undefined && !isNaN(hours) && hours >= 0 && hours <= 23 && 
            minutes !== undefined && !isNaN(minutes) && minutes >= 0 && minutes <= 59) {
          lessonDateTime.setHours(hours, minutes, 0, 0);
          // console.log(('⏰ Set lesson time to:', hours + ':' + String(minutes).padStart(2, '0'));
        } else {
          // console.log(('⚠️ Invalid time values - hours:', hours, 'minutes:', minutes);
        }
      } else {
        // console.log(('⚠️ No lesson time provided, using date only');
      }
      
      const now = new Date();
      const timeDifference = lessonDateTime.getTime() - now.getTime();
      const hoursDifference = timeDifference / (1000 * 60 * 60);
      
      // console.log(('🕒 Current time:', now);
      // console.log(('📅 Final lesson datetime:', lessonDateTime);
      // console.log(('⏳ Hours difference:', hoursDifference);
      // console.log(('🔍 Is within 24 hours?', hoursDifference <= 24 && hoursDifference > 0);
      
      return hoursDifference <= 24 && hoursDifference > 0; // Within 24 hours and in the future
    } catch (error) {
      console.error('❌ Error calculating lesson time difference:', error);
      return false;
    }
  };

  // Check if cancel button should be shown
  const shouldShowCancelButton = (enrollment) => {
    const paymentStatus = enrollment.payment_status ? enrollment.payment_status.toLowerCase() : '';
    const lessonStatus = enrollment.status ? enrollment.status.toLowerCase() : '';
    const isWithin24Hours = isLessonWithin24Hours(enrollment.lesson_date, enrollment.lesson_time);
    
    // console.log(('🔍 Cancel button check for booking:', enrollment.booking_id);
    // console.log(('💳 Payment status:', enrollment.payment_status, '(normalized:', paymentStatus + ')');
    // console.log(('📋 Lesson status:', enrollment.status, '(normalized:', lessonStatus + ')');
    // console.log(('⏰ Is within 24 hours:', isWithin24Hours);
    // console.log(('📅 Lesson date:', enrollment.lesson_date);
    // console.log(('🕐 Lesson time:', enrollment.lesson_time);
    
    // Don't show cancel button if:
    // 1. Payment is already paid
    // 2. Lesson is within 24 hours
    // 3. Lesson is already cancelled
    // 4. Lesson date is in the past
    const isPaid = paymentStatus === 'paid';
    const isCancelled = lessonStatus === 'cancelled';
    const isInPast = (() => {
      if (!enrollment.lesson_date) return false;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return new Date(`${String(enrollment.lesson_date).slice(0, 10)}T00:00:00`) < today;
    })();
    const shouldHide = isPaid || isWithin24Hours || isCancelled || isInPast;
    
    // console.log(('✅ Should show cancel button:', !shouldHide, '(isPaid:', isPaid, ', isWithin24Hours:', isWithin24Hours, ', isCancelled:', isCancelled + ')');
    
    return !shouldHide;
  };

  const handleCancelEnrollment = (enrollment) => {
    const enrollmentStatus = enrollment.enrollment_status || enrollment.status;
    const lessonName = enrollment.lesson_type_name || enrollment.lesson_name || 'this lesson';
    
    WebCompatibleAlert.alert(
      'Cancel Enrollment',
      `Are you sure you want to cancel your enrollment in "${lessonName}"?\n\nThis action cannot be undone.`,
      [
        {
          text: 'Cancel Enrollment',
          style: 'destructive',
          onPress: () => cancelEnrollment(enrollment.booking_id),
        },
        {
          text: 'Keep Enrollment',
          style: 'cancel',
        }
      ]
    );
  };

  const cancelEnrollment = async (bookingId) => {
    try {
      setCancelling(bookingId);
      //// console.log(('Cancelling enrollment:', bookingId);
      
      const url = buildApiUrl(`/private-lesson-enrollments/${bookingId}`);
      //// console.log(('Cancel URL:', url);
      
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: 'cancelled'
        }),
      });

      const data = await response.json();
      //// console.log(('Cancel API response:', { status: response.status, data });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Your enrollment has been cancelled successfully.');
        // Refresh the enrollments list
        await fetchEnrollments();
      } else {
        console.error('Cancel API error:', data.error);
        WebCompatibleAlert.alert('Error', data.error || 'Failed to cancel enrollment. Please try again.');
      }
    } catch (error) {
      console.error('Error cancelling enrollment:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please check your connection and try again.');
    } finally {
      setCancelling(null);
    }
  };

  // Handle Pay Now - directly open PayPal and process payment
  const handlePayNow = async (enrollment) => {
    const bookingId = enrollment.booking_id;
    const price = parseFloat(enrollment.price || 0);
    // A gift card redeemed against this booking is a payment instrument,
    // not a price reduction (enrollment.price stays the full lesson price) —
    // but PayPal should only collect what's still actually owed.
    const giftCardApplied = Math.min(parseFloat(enrollment.gift_card_redeemed_amount || 0), price);
    const amountDue = Math.max(0, price - giftCardApplied);
    const lessonName = enrollment.lesson_type_name || 'Private Lesson';

    //console.log('handlePayNow called for booking:', bookingId, 'price:', price, 'amountDue:', amountDue);

    if (price <= 0) {
      Alert.alert('Error', 'Invalid payment amount');
      return;
    }

    if (amountDue <= 0) {
      // Gift card already covers the full price - mark paid directly, no PayPal needed
      setPayingBookingId(bookingId);
      try {
        const updateResponse = await fetch(buildApiUrl(`/private-lesson-bookings/${bookingId}/payment`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payment_status: 'paid', payment_method: 'gift_card' })
        });
        if (!updateResponse.ok) {
          const errData = await updateResponse.json();
          throw new Error(errData.error || 'Failed to update booking');
        }
        setPayingBookingId(null);
        Alert.alert('Payment Complete! 🎉', 'Your gift card already covers the full price of this lesson.');
        await fetchEnrollments();
      } catch (error) {
        console.error('Gift card payment error:', error);
        setPayingBookingId(null);
        Alert.alert('Error', 'Failed to complete payment. Please contact support.');
      }
      return;
    }

    setPayingBookingId(bookingId);
    setPendingPaymentEnrollment(enrollment);
    setShowPaypalProcessing(true);

    try {
      // Create PayPal order for the remaining balance (after any gift card already applied)
      const description = `Payment for Booking #${bookingId} - ${lessonName}`;
      //console.log('Creating PayPal order:', description, 'amount:', amountDue);

      const orderResult = await PaymentService.createPayPalOrder(
        amountDue,
        description,
        'existing_booking_payment',
        `booking_${bookingId}_${Date.now()}`
      );
      
      //console.log('PayPal order result:', orderResult);
      
      if (!orderResult.success) {
        setShowPaypalProcessing(false);
        setPayingBookingId(null);
        Alert.alert('PayPal Error', orderResult.error || 'Failed to create PayPal order');
        return;
      }
      
      // Store order ID for capture
      setPaypalOrderId(orderResult.order_id);
      
      // Open PayPal in browser
      if (orderResult.approval_url) {
        if (Platform.OS === 'web') {
          window.open(orderResult.approval_url, '_blank');
        } else {
          const { Linking } = require('react-native');
          await Linking.openURL(orderResult.approval_url);
        }
      }
      
    } catch (error) {
      console.error('PayPal payment error:', error);
      setShowPaypalProcessing(false);
      setPayingBookingId(null);
      Alert.alert('Error', 'Failed to initiate PayPal payment. Please try again.');
    }
  };

  // Listen for PayPal postMessage callback (web only)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    
    const handlePayPalMessage = async (event) => {
      if (event.data && event.data.type === 'paypal_payment_success') {
        //console.log('PayPal success message received:', event.data);
        const orderId = event.data.order_id || paypalOrderId;
        
        if (orderId && pendingPaymentEnrollment) {
          await capturePayPalPayment(orderId);
        }
      }
    };
    
    window.addEventListener('message', handlePayPalMessage);
    return () => window.removeEventListener('message', handlePayPalMessage);
  }, [paypalOrderId, pendingPaymentEnrollment]);

  // Capture PayPal payment and update booking
  const capturePayPalPayment = async (orderId) => {
    //console.log('Capturing PayPal payment for order:', orderId);
    
    try {
      const captureResult = await PaymentService.capturePayPalOrder(orderId);
      //console.log('Capture result:', captureResult);
      
      if (!captureResult.success || captureResult.status !== 'COMPLETED') {
        Alert.alert('Payment Not Completed', captureResult.error || 'Please complete the payment in PayPal first.');
        return;
      }
      
      // Update booking payment status
      const bookingId = pendingPaymentEnrollment?.booking_id || payingBookingId;
      //console.log('Updating booking payment status:', bookingId);
      
      const updateResponse = await fetch(buildApiUrl(`/private-lesson-bookings/${bookingId}/payment`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_status: 'paid',
          payment_method: 'paypal',
          transaction_id: captureResult.transaction_id
        })
      });
      
      const updateData = await updateResponse.json();
      //console.log('Update response:', updateData);
      
      if (updateResponse.ok) {
        setShowPaypalProcessing(false);
        setPayingBookingId(null);
        setPaypalOrderId(null);
        setPendingPaymentEnrollment(null);
        
        const fullPrice = parseFloat(pendingPaymentEnrollment?.price || 0);
        const giftCardApplied = Math.min(parseFloat(pendingPaymentEnrollment?.gift_card_redeemed_amount || 0), fullPrice);
        const amountPaidNow = Math.max(0, fullPrice - giftCardApplied);

        if (Platform.OS === 'web') {
          window.alert(`🎉 Payment Complete!\n\nBooking ID: ${bookingId}\nAmount Paid: $${amountPaidNow}\nTransaction: ${captureResult.transaction_id}\n\nYour lesson is now confirmed!`);
        } else {
          Alert.alert('Payment Complete! 🎉', `Your payment of $${amountPaidNow} has been processed successfully. Your lesson is now confirmed!`);
        }
        
        // Refresh enrollments
        await fetchEnrollments();
      } else {
        throw new Error(updateData.error || 'Failed to update booking');
      }
      
    } catch (error) {
      console.error('Payment capture error:', error);
      setShowPaypalProcessing(false);
      Alert.alert('Error', 'Failed to complete payment. Please contact support.');
    }
  };

  // Manual verify button handler
  const handleVerifyPayment = async () => {
    if (paypalOrderId) {
      await capturePayPalPayment(paypalOrderId);
    }
  };

  const handleToggleGiftCardInput = (bookingId) => {
    if (giftCardInputBookingId === bookingId) {
      setGiftCardInputBookingId(null);
      setGiftCardCode('');
    } else {
      setGiftCardInputBookingId(bookingId);
      setGiftCardCode('');
    }
  };

  const handleApplyGiftCard = async (enrollment) => {
    const bookingId = enrollment.booking_id;
    const code = giftCardCode.trim().toUpperCase();
    if (!code) {
      WebCompatibleAlert.alert('Error', 'Please enter a gift card code.');
      return;
    }

    setApplyingGiftCard(true);
    try {
      const response = await fetch(buildApiUrl(`/private-lesson-bookings/${bookingId}/redeem-gift-card`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gift_card_code: code }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to apply gift card');
      }

      setGiftCardInputBookingId(null);
      setGiftCardCode('');

      if (data.payment_status === 'paid') {
        WebCompatibleAlert.alert('Payment Complete', `Your gift card covered the full $${parseFloat(data.deducted_amount).toFixed(2)} balance. This lesson is now paid in full.`);
      } else {
        WebCompatibleAlert.alert('Gift Card Applied', `$${parseFloat(data.deducted_amount).toFixed(2)} applied. $${parseFloat(data.remaining_due).toFixed(2)} still due — use Pay Now with PayPal to cover the rest.`);
      }

      await fetchEnrollments();
    } catch (error) {
      WebCompatibleAlert.alert('Error', error.message || 'Failed to apply gift card. Please try again.');
    } finally {
      setApplyingGiftCard(false);
    }
  };

  // Handle cancel - check if payment was already completed before dismissing
  const handleCancelPaypalModal = async () => {
    if (paypalOrderId) {
      try {
        // Check if payment was already completed on PayPal side
        const captureResult = await PaymentService.capturePayPalOrder(paypalOrderId);
        //console.log('Cancel check - capture result:', captureResult);
        
        if (captureResult.success && captureResult.status === 'COMPLETED') {
          // Payment was already completed! Update the booking
          const bookingId = pendingPaymentEnrollment?.booking_id || payingBookingId;
          //console.log('Payment was completed on PayPal! Updating booking:', bookingId);
          
          const updateResponse = await fetch(buildApiUrl(`/private-lesson-bookings/${bookingId}/payment`), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              payment_status: 'paid',
              payment_method: 'paypal',
              transaction_id: captureResult.transaction_id
            })
          });
          
          if (updateResponse.ok) {
            const fullPrice = parseFloat(pendingPaymentEnrollment?.price || 0);
            const giftCardApplied = Math.min(parseFloat(pendingPaymentEnrollment?.gift_card_redeemed_amount || 0), fullPrice);
            const amountPaidNow = Math.max(0, fullPrice - giftCardApplied);

            // Clear modal state
            setShowPaypalProcessing(false);
            setPayingBookingId(null);
            setPaypalOrderId(null);
            setPendingPaymentEnrollment(null);

            if (Platform.OS === 'web') {
              window.alert(`🎉 Payment Complete!\n\nYour payment of $${amountPaidNow} was already processed successfully. Your lesson is now confirmed!`);
            } else {
              Alert.alert('Payment Complete! 🎉', `Your payment of $${amountPaidNow} was already processed successfully. Your lesson is now confirmed!`);
            }
            
            // Refresh enrollments
            await fetchEnrollments();
            return;
          }
        }
      } catch (error) {
        //console.log('Cancel check - no payment found or error:', error.message);
        // Payment wasn't completed, just close the modal
      }
    }
    
    // No payment was made, just close the modal
    setShowPaypalProcessing(false);
    setPayingBookingId(null);
    setPaypalOrderId(null);
    setPendingPaymentEnrollment(null);
  };

  const getFilteredEnrollments = () => {
    if (activeTab === 'packages') {
      return []; // Packages are rendered separately
    }
    if (activeTab === 'all') {
      return enrollments;
    }
    return enrollments.filter(enrollment => {
      const status = enrollment.enrollment_status || enrollment.status;
      return status === activeTab;
    });
  };

  const getTabCount = (tabKey) => {
    if (tabKey === 'packages') {
      return packagePurchases.length;
    }
    if (tabKey === 'all') {
      return enrollments.length;
    }
    return enrollments.filter(enrollment => {
      const status = enrollment.enrollment_status || enrollment.status;
      return status === tabKey;
    }).length;
  };

  const renderTabBar = () => (
    <View style={styles.tabContainer}>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabScrollContent}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = getTabCount(tab.key);
          
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                isActive && styles.activeTab
              ]}
              onPress={() => setActiveTab(tab.key)}
            >
              <View style={styles.tabContent}>
                <Ionicons 
                  name={tab.icon} 
                  size={16} 
                  color={isActive ? '#000' : '#475569'} 
                />
                <Text style={[
                  styles.tabText,
                  isActive && styles.activeTabText
                ]}>
                  {tab.label}
                </Text>
                {count > 0 && (
                  <View style={[
                    styles.tabBadge,
                    isActive && styles.activeTabBadge
                  ]}>
                    <Text style={[
                      styles.tabBadgeText,
                      isActive && styles.activeTabBadgeText
                    ]}>
                      {count}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  // Lesson Type tabs — switches between this screen (Private Lessons) and
  // the separate Group Lessons enrollments screen. Purely a navigation-level
  // switcher; no group-lesson data is fetched or rendered here.
  const renderLessonTypeTabs = () => (
    <View style={styles.lessonTypeContainer}>
      <View style={[styles.lessonTypeTab, styles.lessonTypeTabActive]}>
        <Ionicons name="person" size={16} color="#fff" />
        <Text style={[styles.lessonTypeTabText, styles.lessonTypeTabTextActive]}>Private Lessons</Text>
      </View>
      <TouchableOpacity
        style={styles.lessonTypeTab}
        onPress={() => navigation.navigate('MyGroupLessons', userData || {})}
      >
        <Ionicons name="people" size={16} color={ACCENT_CYAN} />
        <Text style={styles.lessonTypeTabText}>Group Lessons</Text>
      </TouchableOpacity>
    </View>
  );

  const paginate = (list) => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return list.slice(start, start + PAGE_SIZE);
  };

  const renderPagination = (totalItems) => {
    const totalPages = Math.ceil(totalItems / PAGE_SIZE);
    if (totalPages <= 1) return null;

    const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

    return (
      <View style={styles.paginationContainer}>
        <TouchableOpacity
          style={[styles.pageNavButton, currentPage === 1 && styles.pageNavButtonDisabled]}
          onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={currentPage === 1}
        >
          <Ionicons name="chevron-back" size={18} color={currentPage === 1 ? '#cbd5e1' : ACCENT_CYAN} />
        </TouchableOpacity>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pageNumbersRow}
        >
          {pageNumbers.map((page) => (
            <TouchableOpacity
              key={page}
              style={[styles.pageNumberButton, currentPage === page && styles.pageNumberButtonActive]}
              onPress={() => setCurrentPage(page)}
            >
              <Text style={[styles.pageNumberText, currentPage === page && styles.pageNumberTextActive]}>
                {page}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity
          style={[styles.pageNavButton, currentPage === totalPages && styles.pageNavButtonDisabled]}
          onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage === totalPages}
        >
          <Ionicons name="chevron-forward" size={18} color={currentPage === totalPages ? '#cbd5e1' : ACCENT_CYAN} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderPackageCard = (pkg) => (
    <View key={pkg.purchase_id} style={[styles.enrollmentCard, { borderLeftColor: BRAND_GREEN, borderLeftWidth: 4 }]}>
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <View style={styles.titleSection}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="gift" size={20} color={BRAND_GREEN} />
              <Text style={styles.lessonName}>
                {pkg.lesson_type_name || 'Lesson Package'}
              </Text>
            </View>
            <Text style={{ color: '#888', fontSize: 12, marginTop: 4 }}>
              {pkg.category_name || 'Package'} - {pkg.package_class_count || pkg.total_classes || 1} Classes
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: pkg.payment_status === 'paid' ? BRAND_GREEN : '#f39c12' }]}>
            <Text style={styles.statusText}>{pkg.payment_status?.toUpperCase() || 'PENDING'}</Text>
          </View>
        </View>

        <View style={styles.enrollmentDetails}>
          {/* Classes Info */}
          <View style={styles.detailRow}>
            <Ionicons name="school" size={16} color={ACCENT_CYAN} />
            <Text style={styles.detailText}>
              Classes: {pkg.classes_used || 0} / {pkg.total_classes || pkg.package_class_count || 1} used
            </Text>
          </View>

          {/* Classes Remaining */}
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={16} color={DEEP_PURPLE} />
            <Text style={styles.detailText}>
              Remaining: {(pkg.total_classes || pkg.package_class_count || 1) - (pkg.classes_used || 0)} classes
            </Text>
          </View>

          {/* Price Paid */}
          <View style={styles.detailRow}>
            <Ionicons name="cash" size={16} color={BRAND_GREEN} />
            <Text style={styles.detailText}>
              Price Paid: ${parseFloat(pkg.price_paid || 0).toFixed(2)}
            </Text>
          </View>

          {/* Payment Method */}
          {pkg.payment_method && (
            <View style={styles.detailRow}>
              <Ionicons name="card" size={16} color="#8E44AD" />
              <Text style={styles.detailText}>
                Payment Method: {pkg.payment_method === 'paypal' ? 'PayPal' : pkg.payment_method}
              </Text>
            </View>
          )}

          {/* Student Name */}
          {pkg.student_name && (
            <View style={styles.detailRow}>
              <Ionicons name="person" size={16} color="#4A90E2" />
              <Text style={styles.detailText}>Student: {pkg.student_name}</Text>
            </View>
          )}

          {/* Purchase Date */}
          <View style={styles.detailRow}>
            <Ionicons name="checkmark-circle" size={16} color="#27AE60" />
            <Text style={styles.detailText}>Purchased: {formatDate(pkg.purchase_date || pkg.created_at)}</Text>
          </View>

          {/* Package Status */}
          <View style={styles.detailRow}>
            <Ionicons name="flag" size={16} color={pkg.status === 'active' ? BRAND_GREEN : '#888'} />
            <Text style={styles.detailText}>
              Status: {pkg.status?.charAt(0).toUpperCase() + pkg.status?.slice(1) || 'Active'}
            </Text>
          </View>

          {/* Preferred Schedule */}
          {pkg.preferred_schedule && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Preferred Schedule:</Text>
              <Text style={styles.notesText}>{pkg.preferred_schedule}</Text>
            </View>
          )}

          {/* Special Requests */}
          {pkg.special_requests && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Special Requests:</Text>
              <Text style={styles.notesText}>{pkg.special_requests}</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );

  const renderEnrollmentCard = (enrollment) => (
    <View key={enrollment.booking_id} style={styles.enrollmentCard}>
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <View style={styles.titleSection}>
            <Text style={styles.lessonName}>
              {enrollment.lesson_type_name || enrollment.lesson_name || 'Private Lesson'}
            </Text>
            {enrollment.lesson_date && (
              <View style={styles.timingBadge}>
                <Ionicons 
                  name={getSessionTiming(enrollment.lesson_date).icon} 
                  size={12} 
                  color={getSessionTiming(enrollment.lesson_date).color} 
                />
                <Text style={[styles.timingText, { color: getSessionTiming(enrollment.lesson_date).color }]}>
                  {getSessionTiming(enrollment.lesson_date).text}
                </Text>
              </View>
            )}
            {/* Flashing Payment Pending Indicator */}
            {enrollment.payment_status && enrollment.payment_status.toLowerCase() !== 'paid' && 
             enrollment.status && enrollment.status.toLowerCase() !== 'cancelled' && (
              <FlashingPaymentPending />
            )}
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(enrollment.enrollment_status || enrollment.status) }]}>
            <Text style={styles.statusText}>{(enrollment.enrollment_status || enrollment.status)?.toUpperCase()}</Text>
          </View>
        </View>

        {enrollment.lesson_description && (
          <Text style={styles.lessonCategory}>{enrollment.lesson_description}</Text>
        )}

        {enrollment.student_name && (
          <View style={styles.studentNameRow}>
            <Ionicons name="person" size={14} color={ACCENT_CYAN} />
            <Text style={styles.studentNameText}>Student: <Text style={{ fontWeight: '700', color: '#0f172a' }}>{enrollment.student_name}</Text></Text>
          </View>
        )}
        
        <View style={styles.enrollmentDetails}>
          {/* Session Date */}
          {enrollment.lesson_date && (
            <View style={styles.detailRow}>
              <Ionicons name="calendar" size={16} color={ACCENT_CYAN} />
              <Text style={styles.detailText}>
                Session Date: {formatDate(enrollment.lesson_date)}
              </Text>
            </View>
          )}

          {/* Session Time */}
          {enrollment.lesson_time && (
            <View style={styles.detailRow}>
              <Ionicons name="time" size={16} color={DEEP_PURPLE} />
              <Text style={styles.detailText}>
                Session Time: {formatTime(enrollment.lesson_time)}
              </Text>
            </View>
          )}

          {/* Instructor Information */}
          {(enrollment.instructor_first_name || enrollment.instructor_last_name) && (
            <View style={styles.instructorSection}>
              <View style={styles.detailRow}>
                <Ionicons name="person" size={16} color="#4A90E2" />
                <Text style={styles.detailText}>
                  Instructor: {enrollment.instructor_first_name} {enrollment.instructor_last_name}
                </Text>
              </View>
              {enrollment.instructor_phone && (
                <View style={styles.detailRow}>
                  <Ionicons name="call" size={14} color="#4A90E2" />
                  <Text style={[styles.detailText, styles.contactText]}>
                    {enrollment.instructor_phone}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Duration */}
          <View style={styles.detailRow}>
            <Ionicons name="hourglass" size={16} color={DEEP_PURPLE} />
            <Text style={styles.detailText}>
              Duration: {parseFloat(enrollment.duration_hours || enrollment.duration || 1)} hour{parseFloat(enrollment.duration_hours || enrollment.duration || 1) !== 1 ? 's' : ''}
            </Text>
          </View>
          
          {/* Price */}
          <View style={styles.detailRow}>
            <Ionicons name="cash" size={16} color={BRAND_GREEN} />
            <Text style={styles.detailText}>Price: ${parseFloat(enrollment.price || 0).toFixed(2)}</Text>
          </View>

          {/* Payment Status */}
          {enrollment.payment_status && enrollment.status && enrollment.status.toLowerCase() !== 'cancelled' && (
            <View style={styles.detailRow}>
              <Ionicons name="card" size={16} color="#8E44AD" />
              <Text style={styles.detailText}>
                Payment: {enrollment.payment_status.charAt(0).toUpperCase() + enrollment.payment_status.slice(1)}
                {enrollment.payment_method && ` (${enrollment.payment_method})`}
              </Text>
            </View>
          )}

          {/* Booking Date */}
          <View style={styles.detailRow}>
            <Ionicons name="checkmark-circle" size={16} color="#27AE60" />
            <Text style={styles.detailText}>Booked: {formatDate(enrollment.created_at)}</Text>
          </View>

          {/* Student Notes */}
          {enrollment.student_notes && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Your Notes:</Text>
              <Text style={styles.notesText}>{enrollment.student_notes}</Text>
            </View>
          )}

          {/* Special Requests */}
          {enrollment.special_requests && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Special Requests:</Text>
              <Text style={styles.notesText}>{enrollment.special_requests}</Text>
            </View>
          )}
        </View>

        <View style={styles.cardFooter}>
          {/* Pay Now Button - Show for pending payments only if PayPal is enabled */}
          {paypalEnabled && enrollment.payment_status && enrollment.payment_status.toLowerCase() !== 'paid' && 
           enrollment.status && enrollment.status.toLowerCase() !== 'cancelled' && (
            <TouchableOpacity
              style={styles.payNowButton}
              onPress={() => handlePayNow(enrollment)}
            >
              <View style={styles.payNowButtonContent}>
                <Ionicons name="logo-paypal" size={18} color="#fff" />
                <Text style={styles.payNowButtonText}>Pay Now with PayPal</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Pay with Gift Card - lets a parent redeem a gift card against an already-existing pending booking */}
          {enrollment.payment_status && enrollment.payment_status.toLowerCase() !== 'paid' &&
           enrollment.status && enrollment.status.toLowerCase() !== 'cancelled' && (
            <TouchableOpacity
              style={styles.giftCardButton}
              onPress={() => handleToggleGiftCardInput(enrollment.booking_id)}
            >
              <View style={styles.payNowButtonContent}>
                <Ionicons name="gift-outline" size={18} color={ACCENT_CYAN} />
                <Text style={styles.giftCardButtonText}>Pay with Gift Card</Text>
              </View>
            </TouchableOpacity>
          )}

          {giftCardInputBookingId === enrollment.booking_id && (
            <View style={styles.giftCardInputRow}>
              <TextInput
                style={styles.giftCardInput}
                placeholder="Gift card code"
                placeholderTextColor="#94a3b8"
                autoCapitalize="characters"
                value={giftCardCode}
                onChangeText={setGiftCardCode}
              />
              <TouchableOpacity
                style={styles.giftCardApplyButton}
                onPress={() => handleApplyGiftCard(enrollment)}
                disabled={applyingGiftCard}
              >
                <Text style={styles.giftCardApplyButtonText}>{applyingGiftCard ? 'Applying...' : 'Apply'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Cancel Button - Show only if payment not paid AND lesson not within 24 hours */}
          {shouldShowCancelButton(enrollment) && (
            <TouchableOpacity
              style={[
                styles.cancelButton,
                cancelling === enrollment.booking_id && styles.cancelButtonDisabled
              ]}
              onPress={() => handleCancelEnrollment(enrollment)}
              disabled={cancelling === enrollment.booking_id}
            >
              {cancelling === enrollment.booking_id ? (
                <View style={styles.cancelButtonContent}>
                  <ActivityIndicator size="small" color="#fff" />
                  <Text style={styles.cancelButtonText}>Cancelling...</Text>
                </View>
              ) : (
                <View style={styles.cancelButtonContent}>
                  <Ionicons name="close-circle" size={16} color="#fff" />
                  <Text style={styles.cancelButtonText}>Cancel Enrollment</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          
          {/* Show reason why cancel is not available */}
          {!shouldShowCancelButton(enrollment) && enrollment.payment_status && enrollment.payment_status.toLowerCase() !== 'paid' && isLessonWithin24Hours(enrollment.lesson_date, enrollment.lesson_time) && (
            <View style={styles.cancelDisabledInfo}>
              <Ionicons name="information-circle" size={16} color="#666" />
              <Text style={styles.cancelDisabledText}>
                Cancellation not available within 24 hours of lesson
              </Text>
            </View>
          )}
          
          {!shouldShowCancelButton(enrollment) && enrollment.payment_status && enrollment.payment_status.toLowerCase() === 'paid' && (
            <View style={styles.cancelDisabledInfo}>
              <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} />
              <Text style={styles.cancelDisabledText}>
                Payment completed - Contact support for changes
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => navigation.goBack()}
              >
                <Ionicons name="arrow-back" size={24} color="#0284c7" />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>My Enrollments</Text>
              <View style={{ width: 44 }} />
            </View>
          </View>

          {renderLessonTypeTabs()}

          <View style={styles.loadingContainer}>
            <MaterialIcons name="school" size={48} color="#0284c7" />
            <Text style={styles.loadingText}>Loading your enrollments...</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* PayPal Processing Modal */}
        <Modal
          visible={showPaypalProcessing}
          transparent={true}
          animationType="fade"
        >
          <View style={styles.paypalModalOverlay}>
            <View style={styles.paypalModalContent}>
              <View style={styles.paypalLogoContainer}>
                <Ionicons name="logo-paypal" size={48} color="#0070ba" />
              </View>
              <Text style={styles.paypalModalTitle}>PayPal Payment</Text>
              <Text style={styles.paypalModalText}>
                Complete your payment in the PayPal window.{'\n'}
                Once done, click the button below.
              </Text>
              {pendingPaymentEnrollment && (
                <Text style={styles.paypalModalAmount}>
                  Amount: ${parseFloat(pendingPaymentEnrollment.price || 0).toFixed(2)}
                </Text>
              )}
              <TouchableOpacity 
                style={styles.paypalVerifyButton}
                onPress={handleVerifyPayment}
              >
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={styles.paypalVerifyButtonText}>Verify Payment</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.paypalCancelButton}
                onPress={handleCancelPaypalModal}
              >
                <Text style={styles.paypalCancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <View style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color="#0284c7" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>My Enrollments</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity
                style={[styles.refreshButton, { marginRight: 6, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }]}
                onPress={() => navigation.navigate('MyProgress', userData || {})}
              >
                <Ionicons name="ribbon" size={18} color="#16a34a" />
                <Text style={{ color: '#16a34a', fontWeight: '700', marginLeft: 4, fontSize: 13 }}>Progress</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={onRefresh}
                disabled={refreshing}
              >
                <Ionicons name="refresh" size={24} color="#0284c7" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

      {/* Lesson Type Tabs */}
      {renderLessonTypeTabs()}

      {/* Tab Bar */}
      {renderTabBar()}

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Packages Tab */}
        {activeTab === 'packages' ? (
          packagePurchases.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="gift-outline" size={80} color="#ccc" />
              <Text style={styles.emptyTitle}>No Package Purchases</Text>
              <Text style={styles.emptySubtitle}>
                Purchase a lesson package to save on multiple classes!
              </Text>
              <TouchableOpacity
                style={styles.browseButton}
                onPress={() => navigation.navigate('BrowsePrivateLessons', userData)}
              >
                <LinearGradient
                  colors={['#00a0cc', ACCENT_CYAN]}
                  style={styles.browseGradient}
                >
                  <Ionicons name="gift" size={20} color="#000" />
                  <Text style={styles.browseButtonText}>Browse Packages</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.enrollmentsContainer}>
              <Text style={styles.sectionTitle}>
                Your Package Purchases ({packagePurchases.length})
              </Text>
              {paginate(packagePurchases).map(renderPackageCard)}
              {renderPagination(packagePurchases.length)}
            </View>
          )
        ) : getFilteredEnrollments().length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="school" size={80} color="#ccc" />
            <Text style={styles.emptyTitle}>
              {activeTab === 'all' ? 'No Enrollments Yet' : `No ${tabs.find(t => t.key === activeTab)?.label} Enrollments`}
            </Text>
            <Text style={styles.emptySubtitle}>
              {activeTab === 'all' 
                ? 'Browse our private lessons to get started with your learning journey!'
                : `You don't have any ${activeTab} enrollments at the moment.`
              }
            </Text>
            {activeTab === 'all' && (
              <TouchableOpacity
                style={styles.browseButton}
                onPress={() => navigation.navigate('BrowsePrivateLessons', userData)}
              >
                <LinearGradient
                  colors={['#00a0cc', ACCENT_CYAN]}
                  style={styles.browseGradient}
                >
                  <Ionicons name="search" size={20} color="#000" />
                  <Text style={styles.browseButtonText}>Browse Lessons</Text>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.enrollmentsContainer}>
            <Text style={styles.sectionTitle}>
              {activeTab === 'all'
                ? `Your Enrollments (${getFilteredEnrollments().length})`
                : `${tabs.find(t => t.key === activeTab)?.label} Enrollments (${getFilteredEnrollments().length})`
              }
            </Text>
            {paginate(getFilteredEnrollments()).map(renderEnrollmentCard)}
            {renderPagination(getFilteredEnrollments().length)}
          </View>
        )}
      </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'rgba(2,132,199,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(2,132,199,0.2)',
  },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'rgba(2,132,199,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(2,132,199,0.2)',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#475569',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  tabContainer: {
    backgroundColor: '#ffffff',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tabScrollContent: {
    paddingHorizontal: 8,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 4,
    borderRadius: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  activeTab: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginLeft: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  activeTabText: {
    color: '#000',
    fontWeight: '700',
  },
  tabBadge: {
    backgroundColor: 'rgba(0,212,255,0.2)',
    borderRadius: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6,
    minWidth: 20,
    alignItems: 'center',
  },
  activeTabBadge: {
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  tabBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
  },
  activeTabBadgeText: {
    color: '#000',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginVertical: 20,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  enrollmentsContainer: {
    paddingBottom: 20,
  },
  enrollmentCard: {
    marginBottom: 16,
    borderRadius: 0,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 3,
    borderLeftColor: '#0284c7',
  },
  cardContent: {
    padding: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  titleSection: {
    flex: 1,
    marginRight: 12,
  },
  timingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  timingText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  lessonName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 0,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  lessonCategory: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '600',
    marginBottom: 16,
  },
  studentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(0,212,255,0.08)',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT_CYAN,
  },
  studentNameText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  enrollmentDetails: {
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#475569',
    marginLeft: 8,
  },
  instructorSection: {
    marginBottom: 8,
    paddingLeft: 8,
  },
  contactText: {
    fontSize: 13,
    marginLeft: 6,
    opacity: 0.9,
  },
  notesSection: {
    marginTop: 12,
    padding: 12,
    backgroundColor: 'rgba(0,212,255,0.06)',
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(0,212,255,0.15)',
  },
  notesLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
  },
  notesText: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },

  // PayPal Modal Styles
  paypalModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  paypalModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 0,
    padding: 30,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paypalLogoContainer: {
    width: 80,
    height: 80,
    borderRadius: 0,
    backgroundColor: 'rgba(0, 112, 186, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  paypalModalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  paypalModalText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  paypalModalAmount: {
    fontSize: 24,
    fontWeight: '700',
    color: BRAND_GREEN,
    marginBottom: 24,
  },
  paypalVerifyButton: {
    backgroundColor: '#0070ba',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 0,
    width: '100%',
    marginBottom: 12,
  },
  paypalVerifyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
  },
  paypalCancelButton: {
    paddingVertical: 12,
  },
  paypalCancelButtonText: {
    color: '#475569',
    fontSize: 14,
  },

  payNowButton: {
    backgroundColor: '#0070ba',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(0, 112, 186, 0.5)',
  },
  payNowButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  payNowButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  giftCardButton: {
    backgroundColor: '#f0f9ff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  giftCardButtonText: {
    color: ACCENT_CYAN,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  giftCardInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  giftCardInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  giftCardApplyButton: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  giftCardApplyButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },

  cancelButton: {
    backgroundColor: 'rgba(220, 53, 69, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(220, 53, 69, 0.5)',
  },
  cancelButtonDisabled: {
    backgroundColor: '#999',
    shadowOpacity: 0,
  },
  cancelButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    paddingHorizontal: 40,
    marginBottom: 24,
  },
  browseButton: {
    borderRadius: 0,
    overflow: 'hidden',
  },
  browseGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 0,
  },
  browseButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  // Payment Pending Indicator Styles
  paymentPendingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,212,255,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 0,
    marginTop: 4,
    borderWidth: 1,
    borderColor: ACCENT_CYAN,
    alignSelf: 'flex-start',
  },
  paymentPendingText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  // Cancel Button Disabled Info Styles
  cancelDisabledInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,212,255,0.06)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 0,
    marginTop: 8,
  },
  cancelDisabledText: {
    fontSize: 12,
    color: '#475569',
    marginLeft: 6,
    fontStyle: 'italic',
  },
  // Lesson Type Tabs (Private Lessons / Group Lessons)
  lessonTypeContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 4,
    gap: 10,
  },
  lessonTypeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 0,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  lessonTypeTabActive: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  lessonTypeTabText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
    marginLeft: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  lessonTypeTabTextActive: {
    color: '#ffffff',
  },
  // Pagination
  paginationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  pageNavButton: {
    width: 36,
    height: 36,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pageNavButtonDisabled: {
    backgroundColor: '#f8f9fa',
    borderColor: '#f1f5f9',
  },
  pageNumbersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  pageNumberButton: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 10,
    marginHorizontal: 3,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pageNumberButtonActive: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  pageNumberText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  pageNumberTextActive: {
    color: '#ffffff',
  },
});

export default MyEnrollmentsScreen;
