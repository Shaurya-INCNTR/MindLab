import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  ScrollView, 
  TouchableOpacity, 
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Linking,
  ActivityIndicator,
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import PaymentService from '../services/paymentService';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import { buildApiUrl } from '../config/apiConfig';
import * as Clipboard from 'expo-clipboard';

// QRCode is only used on native - web uses img tag with QR API
// We don't import it at all for web to avoid bundling issues

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const PaymentScreen = ({ route, navigation }) => {
  // Debug route parameters first
 // //console.log('PaymentScreen route.params:', route.params);
  
  const { 
    lesson, 
    lessonType,
    instructor, 
    selectedDate, 
    selectedTime, 
    studentInfo, 
    selectedPackage, 
    selectedSubject,
    cartSession,
    cartItem,
    reservedSlot, // New availability system reservation info
    isRecurring = false,
    selectedSlots = [],
    classCount,
    isAdminBooking = false,
    userInfo,
    isPackagePurchase = false, // New: Package-first workflow (no instructor assigned yet)
    preferredSchedule = [],
    selectedCategory,
    isWeeklyRecurring = false, // New: Admin weekly recurring booking
    weeklySchedule = null, // New: { dayOfWeek, time, startDate, endDate }
    skipAvailabilityCheck = false, // New: Skip availability check (user clicked "Proceed Anyway")
    // Pay Later flow - paying for existing booking
    isPayingForExistingBooking = false,
    existingBookingId = null,
    price = null,
    duration = null,
    // Curriculum level (chosen earlier in booking flow; may be null when subject has no levels)
    selectedLevel = null,
    level_id = null
  } = route.params;
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paypalEnabled, setPaypalEnabled] = useState(false);
  // Success modal state (for web UI modal instead of browser alert)
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successModalData, setSuccessModalData] = useState({ title: '', message: '', navigateTo: null, navigateParams: {} });
  // PayPal Link Modal state (for admin flow)
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLinkData, setPaypalLinkData] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  
  // Discount code state
  const [discountCode, setDiscountCode] = useState('');
  const [discountInfo, setDiscountInfo] = useState(null); // { valid, discount_amount, final_amount, etc }
  const [validatingDiscount, setValidatingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState('');
  // Available discounts browser (admin only)
  const [showDiscountsModal, setShowDiscountsModal] = useState(false);
  const [availableDiscounts, setAvailableDiscounts] = useState([]);
  const [loadingDiscounts, setLoadingDiscounts] = useState(false);
  const [discountsError, setDiscountsError] = useState('');

  // Gift card state (applied BEFORE discount)
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null); // { valid, gift_card_id, balance, code }
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);
  const [giftCardError, setGiftCardError] = useState('');
  
  const [cardData, setCardData] = useState({
    cardNumber: '',
    expiryDate: '',
    cvv: '',
    holderName: '',
    zipCode: ''
  });

  useEffect(() => {
    checkFeatureFlags();
  }, []);

  const checkFeatureFlags = async () => {
    try {
      // Note: Using 'card_payment' flag to control PayPal - can be renamed in DB later
      const paypalFlagEnabled = await isFeatureEnabled('card_payment');
      setPaypalEnabled(paypalFlagEnabled);
    } catch (error) {
      console.error('Error checking feature flags:', error);
      // Default to disabled if there's an error
      setPaypalEnabled(false);
    }
  };

  // Get the original price (before any gift card or discount)
  const getOriginalPrice = () => {
    if (selectedPackage?.price) return parseFloat(selectedPackage.price);
    if (price) return parseFloat(price);
    if (lessonType?.base_price) return parseFloat(lessonType.base_price);
    return 0;
  };

  // Gift card applied = min(gift card balance, original price)
  const getGiftCardApplied = () => {
    if (!giftCardInfo?.valid) return 0;
    return Math.min(giftCardInfo.balance, getOriginalPrice());
  };

  // Discount applied to price AFTER gift card
  const getDiscountApplied = () => {
    if (!discountInfo?.valid || !discountInfo.discount_amount) return 0;
    const afterGiftCard = getOriginalPrice() - getGiftCardApplied();
    return Math.min(discountInfo.discount_amount, afterGiftCard);
  };

  // Final price the user pays (after gift card + discount)
  const getFinalPrice = () => {
    return Math.max(0, getOriginalPrice() - getGiftCardApplied() - getDiscountApplied());
  };

  // The lesson/package's actual price for record-keeping (original price minus
  // discount only). A gift card is a payment instrument, not a discount — using
  // getFinalPrice() here would understate the per-lesson price stored on the
  // booking (and shown later in My Enrollments / admin views) by the gift card
  // amount, even though the lesson's real cost didn't change.
  const getPricePaidForRecord = () => {
    return Math.max(0, getOriginalPrice() - getDiscountApplied());
  };

  // Validate and apply gift card
  const handleApplyGiftCard = async () => {
    if (!giftCardCode.trim()) {
      setGiftCardError('Please enter a gift card code');
      return;
    }
    setValidatingGiftCard(true);
    setGiftCardError('');
    try {
      const response = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCardCode.trim().toUpperCase() }),
      });
      const data = await response.json();
      if (data.valid) {
        setGiftCardInfo(data);
        setGiftCardError('');
        // Reset discount if it was already applied — it will need to be re-applied on the reduced amount
        setDiscountInfo(null);
        setDiscountCode('');
      } else {
        setGiftCardError(data.error || 'Invalid gift card code');
        setGiftCardInfo(null);
      }
    } catch {
      setGiftCardError('Could not validate gift card. Please try again.');
    } finally {
      setValidatingGiftCard(false);
    }
  };

  // Validate and apply discount code
  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) {
      setDiscountError('Please enter a discount code');
      return;
    }

    setValidatingDiscount(true);
    setDiscountError('');
    setDiscountInfo(null);

    try {
      // Discount applies to price AFTER gift card
      const postGiftCardAmount = getOriginalPrice() - getGiftCardApplied();
      const purchaseType = isPackagePurchase ? 'packages' : (isWeeklyRecurring ? 'weekly_bookings' : 'single_lessons');

      const response = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: discountCode.trim(),
          purchase_amount: postGiftCardAmount,
          purchase_type: purchaseType
        })
      });

      const result = await response.json();

      if (result.valid) {
        setDiscountInfo(result);
        setDiscountError('');
      } else {
        setDiscountInfo(null);
        setDiscountError(result.error || 'Invalid discount code');
      }
    } catch (error) {
      console.error('Error validating discount code:', error);
      setDiscountError('Failed to validate discount code');
    } finally {
      setValidatingDiscount(false);
    }
  };

  // Remove applied discount
  const handleRemoveDiscount = () => {
    setDiscountCode('');
    setDiscountInfo(null);
    setDiscountError('');
  };

  // Load all available discount codes (admin only)
  const openDiscountsBrowser = async () => {
    setShowDiscountsModal(true);
    setDiscountsError('');
    setLoadingDiscounts(true);
    try {
      const res = await fetch(buildApiUrl('/admin/discount-codes'));
      const data = await res.json();
      if (res.ok) {
        const now = new Date();
        const purchaseType = isPackagePurchase ? 'packages' : (isWeeklyRecurring ? 'weekly_bookings' : 'single_lessons');
        const list = (data.discount_codes || []).filter(d => {
          if (!d.is_active) return false;
          if (d.valid_until && new Date(d.valid_until) < now) return false;
          if (d.valid_from && new Date(d.valid_from) > now) return false;
          if (d.applies_to && d.applies_to !== 'all' && d.applies_to !== purchaseType) return false;
          if (d.max_uses != null && Number(d.max_uses) > 0 && d.current_uses != null && Number(d.current_uses) >= Number(d.max_uses)) return false;
          return true;
        });
        setAvailableDiscounts(list);
      } else {
        setDiscountsError(data.error || 'Failed to load discount codes');
      }
    } catch (err) {
      console.error('Error loading discount codes:', err);
      setDiscountsError('Failed to load discount codes');
    } finally {
      setLoadingDiscounts(false);
    }
  };

  const pickDiscount = async (d) => {
    setShowDiscountsModal(false);
    setDiscountCode(d.code);
    setDiscountError('');
    setDiscountInfo(null);
    // Auto-apply
    setValidatingDiscount(true);
    try {
      // Discount applies to price AFTER gift card
      const postGiftCardAmount = getOriginalPrice() - getGiftCardApplied();
      const purchaseType = isPackagePurchase ? 'packages' : (isWeeklyRecurring ? 'weekly_bookings' : 'single_lessons');
      const response = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: d.code, purchase_amount: postGiftCardAmount, purchase_type: purchaseType })
      });
      const result = await response.json();
      if (result.valid) {
        setDiscountInfo(result);
      } else {
        setDiscountError(result.error || 'Invalid discount code');
      }
    } catch (e) {
      setDiscountError('Failed to apply discount');
    } finally {
      setValidatingDiscount(false);
    }
  };

  const getPaymentMethods = () => {
    const methods = [];

    // PayPal option - different behavior for student vs admin
    if (paypalEnabled) {
      if (isAdminBooking) {
        // Admin gets "Send PayPal Link" option to generate payment link for student
        methods.push({
          id: 'paypal_link',
          name: 'Send PayPal Link',
          description: 'Generate payment link to send to student',
          icon: 'link-outline',
          color: '#0070BA',
          details: 'Create a PayPal payment link to send via SMS, Email, WhatsApp, or show as QR code for student to pay.'
        });
      } else {
        // Student pays directly with PayPal
        methods.push({
          id: 'paypal',
          name: 'Pay with PayPal',
          description: 'Pay securely with PayPal',
          icon: 'logo-paypal',
          color: '#0070BA',
          details: 'Secure PayPal payment - complete your booking immediately'
        });
      }
    }

    // Admin gets Cash option, Student gets Pay Later option
    methods.push({
      id: isAdminBooking ? 'cash' : 'pay_later',
      name: isAdminBooking ? 'Accept Cash Payment' : 'Pay Later',
      description: isAdminBooking ? 'Cash payment received from student' : 'Complete payment before your lesson',
      icon: isAdminBooking ? 'cash-outline' : 'time',
      color: '#FF9500',
      details: isAdminBooking 
        ? 'Mark this booking as paid with cash. The student has provided payment.'
        : 'Your booking will be confirmed. You can pay with cash prior to the start of your lesson.'
    });

    // Admin also gets "Mark as Pending" option for students who will pay later
    if (isAdminBooking) {
      methods.push({
        id: 'pending',
        name: 'Payment Pending',
        description: 'Student will pay later',
        icon: 'time-outline',
        color: '#8E8E93',
        details: 'Book now, student will pay online or with cash at the lesson.'
      });
    }

    return methods;
  };

  const handlePaymentMethodSelect = (method) => {
    setSelectedPaymentMethod(method);
    if (method.id === 'paypal' || method.id === 'paypal_link') {
      // PayPal doesn't need a form - payment will be processed on confirm
      setShowCardForm(false);
    }
  };

  const formatCardNumber = (text) => {
    const cleaned = text.replace(/\s/g, '');
    const formatted = cleaned.replace(/(.{4})/g, '$1 ').trim();
    return formatted.substring(0, 19); // Max 16 digits + 3 spaces
  };

  const formatExpiryDate = (text) => {
    const cleaned = text.replace(/\D/g, '');
    if (cleaned.length >= 2) {
      return cleaned.substring(0, 2) + '/' + cleaned.substring(2, 4);
    }
    return cleaned;
  };

  const validateCardData = () => {
    if (!cardData.cardNumber || cardData.cardNumber.replace(/\s/g, '').length < 13) {
      return 'Please enter a valid card number';
    }
    if (!cardData.expiryDate || cardData.expiryDate.length !== 5) {
      return 'Please enter a valid expiry date (MM/YY)';
    }
    if (!cardData.cvv || cardData.cvv.length < 3) {
      return 'Please enter a valid CVV';
    }
    if (!cardData.holderName.trim()) {
      return 'Please enter the cardholder name';
    }
    if (!cardData.zipCode || cardData.zipCode.length < 5) {
      return 'Please enter a valid ZIP code';
    }
    return null;
  };

  const handleConfirmBooking = () => {
    if (!selectedPaymentMethod) {
      WebCompatibleAlert.alert('Payment Method Required', 'Please select a payment method to continue');
      return;
    }
    
    // Validate card data if card payment is selected
    // PayPal validation is handled during PayPal checkout
    if (selectedPaymentMethod.id === 'paypal') {
      // No local validation needed - PayPal handles it
    }
    
    setShowConfirmationModal(true);
  };

  // PayPal order state
  const [paypalOrderId, setPaypalOrderId] = useState(null);
  const [paypalProcessing, setPaypalProcessing] = useState(false);
  const [showPaypalVerifyButton, setShowPaypalVerifyButton] = useState(false);  // For web: show verify button after PayPal opens

  // Handle PayPal redirect callback (for deep linking)
  useEffect(() => {
    const handleDeepLink = async (event) => {
      const url = event.url;
      if (url && url.includes('payment/success') && paypalOrderId) {
        // User returned from PayPal - capture the payment
        await capturePayPalPayment(paypalOrderId);
      }
    };

    // Listen for deep link events
    const subscription = Linking.addEventListener('url', handleDeepLink);

    return () => {
      subscription?.remove();
    };
  }, [paypalOrderId]);

  // Web: Listen for postMessage from PayPal success page to auto-capture
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    //console.log('Setting up postMessage listener, isPackagePurchase:', isPackagePurchase, 'isPayingForExistingBooking:', isPayingForExistingBooking, 'selectedPackage:', selectedPackage?.package_id);

    const handlePayPalMessage = async (event) => {
      //console.log('Received postMessage event:', event.data);
      
      // Check if this is a PayPal success message
      if (event.data && event.data.type === 'paypal_payment_success') {
        //console.log('Received PayPal success message:', event.data);
        //console.log('Current isPackagePurchase value:', isPackagePurchase);
        //console.log('Current isPayingForExistingBooking value:', isPayingForExistingBooking);
        //console.log('Current existingBookingId:', existingBookingId);
        //console.log('Current selectedPackage:', selectedPackage);
        const orderId = event.data.order_id || paypalOrderId;
        
        if (orderId) {
          //console.log('Auto-capturing PayPal payment for order:', orderId);
          // Hide the verify modal
          setShowPaypalVerifyButton(false);
          
          // Set processing states
          setIsProcessing(true);
          setShowConfirmationModal(true);

          try {
            // Capture the payment
            const captureResult = await PaymentService.capturePayPalOrder(orderId);
            //console.log('PayPal capture result:', captureResult);

            if (!captureResult.success || captureResult.status !== 'COMPLETED') {
              //console.log('Payment not completed:', captureResult);
              setIsProcessing(false);
              setShowConfirmationModal(false);
              setShowPaypalVerifyButton(true); // Show verify button again
              WebCompatibleAlert.alert('Payment Not Completed', captureResult.error || 'Please complete the payment in PayPal first.');
              return;
            }

            // Payment successful - now update/create the booking
            //console.log('Payment captured successfully...');
            await AsyncStorage.removeItem('pending_paypal_order');
            setPaypalOrderId(null);

            // Handle Paying for Existing Booking (Pay Later flow)
            if (isPayingForExistingBooking && existingBookingId) {
              //console.log('Updating existing booking payment status:', existingBookingId);
              
              const updateResponse = await fetch(buildApiUrl(`/private-lesson-bookings/${existingBookingId}/payment`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  payment_status: 'paid',
                  payment_method: 'paypal',
                  transaction_id: captureResult.transaction_id
                })
              });
              
              //console.log('Update payment response status:', updateResponse.status);
              const updateData = await updateResponse.json();
              //console.log('Update payment response:', updateData);
              
              if (updateResponse.ok) {
                setIsProcessing(false);
                setShowConfirmationModal(false);
                
                const successMessage = `Payment completed successfully via PayPal!\n\n` +
                  `Booking ID: ${existingBookingId}\n` +
                  `Amount Paid: $${price || 0}\n` +
                  `Transaction: ${captureResult.transaction_id}\n\n` +
                  `Your lesson is now confirmed! ✅`;
                
                if (Platform.OS === 'web') {
                  setSuccessModalData({
                    title: '🎉 Payment Complete!',
                    message: successMessage,
                    navigateTo: 'MyEnrollments',
                    navigateParams: { 
                      firstname: userInfo?.firstname || studentInfo?.firstname,
                      lastname: userInfo?.lastname || studentInfo?.lastname,
                      email: userInfo?.email || studentInfo?.email,
                      users_id: userInfo?.users_id || studentInfo?.users_id
                    }
                  });
                  setShowSuccessModal(true);
                } else {
                  WebCompatibleAlert.alert('Payment Complete! 🎉', successMessage, [
                    { text: 'View Enrollments', onPress: () => navigation.navigate('MyEnrollments', userData) }
                  ]);
                }
                return;
              } else {
                throw new Error(updateData.error || 'Failed to update booking payment status');
              }
            }
            // Handle Package Purchase
            else if (isPackagePurchase) {
              //console.log('Processing package purchase...');
              //console.log('selectedPackage details:', JSON.stringify(selectedPackage));
              
              if (!selectedPackage || !selectedPackage.package_id) {
                console.error('No package selected or missing package_id');
                setIsProcessing(false);
                setShowConfirmationModal(false);
                WebCompatibleAlert.alert('Error', 'Package information is missing. Please try booking again.');
                return;
              }
              
              const purchasePayload = {
                student_id: studentInfo?.users_id || userInfo?.users_id || `guest_${Date.now()}`,
                student_name: studentInfo?.name || `${userInfo?.firstname} ${userInfo?.lastname}`,
                student_email: studentInfo?.email || userInfo?.email,
                student_age: studentInfo?.age || null,
                package_id: selectedPackage.package_id,
                level_id: level_id || selectedLevel?.level_id || null,
                price_paid: (giftCardInfo?.valid || discountInfo?.valid) ? getPricePaidForRecord() : selectedPackage.price,
                payment_method: 'paypal',
                payment_status: 'paid',
                special_requests: studentInfo?.special_requests || paymentNotes,
                preferred_schedule: preferredSchedule,
                // Gift card (applied first)
                gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
                gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
                // Discount (applied after gift card)
                discount_code: discountInfo?.valid ? discountInfo.code : null,
                discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
                original_price: (giftCardInfo?.valid || discountInfo?.valid) ? getOriginalPrice() : null
              };
              //console.log('Package purchase payload:', JSON.stringify(purchasePayload));
              
              const purchaseResponse = await fetch(buildApiUrl('/package-purchases'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(purchasePayload)
              });

              //console.log('Package purchase response status:', purchaseResponse.status);
              const purchaseData = await purchaseResponse.json();
              //console.log('Package purchase response:', purchaseData);

              if (purchaseResponse.ok) {
                //console.log('Package purchase SUCCESS - showing alert');
                setIsProcessing(false);
                setShowConfirmationModal(false);
                
                const totalClasses = selectedPackage?.classes || selectedPackage?.class_count || purchaseData.total_classes || 1;
                const bookingIdsText = purchaseData.booking_ids ? `\nBooking IDs: ${purchaseData.booking_ids.join(', ')}` : '';
                const successMessage = `Your ${totalClasses} class package has been purchased successfully via PayPal!\n\n` +
                  `Purchase ID: ${purchaseData.purchase_id}${bookingIdsText}\n` +
                  `Package: ${selectedCategory || lessonType?.name || purchaseData.lesson_type} - ${totalClasses} Classes\n` +
                  `Amount Paid: $${purchaseData.price_paid || selectedPackage?.price}\n` +
                  `Payment: Completed via PayPal ✅\n\n` +
                  `📋 An instructor will be assigned to your lessons based on your preferred schedule.`;

                //console.log('Showing success alert with message:', successMessage);
                
                // Use custom modal for web instead of window.alert
                if (Platform.OS === 'web') {
                  const user = studentInfo || userInfo;
                  setSuccessModalData({
                    title: '🎉 PayPal Purchase Complete!',
                    message: successMessage,
                    navigateTo: 'MyEnrollments',
                    navigateParams: { 
                      firstname: user?.firstname || user?.first_name,
                      lastname: user?.lastname || user?.last_name,
                      email: user?.email,
                      users_id: user?.users_id || user?.user_id || user?.id
                    }
                  });
                  setShowSuccessModal(true);
                } else {
                  WebCompatibleAlert.alert(
                    'PayPal Purchase Complete! 🎉',
                    successMessage,
                    [
                      {
                        text: 'View My Enrollments',
                        onPress: () => {
                          const user = studentInfo || userInfo;
                          navigation.navigate('MyEnrollments', { 
                            firstname: user?.firstname || user?.first_name,
                            lastname: user?.lastname || user?.last_name,
                            email: user?.email,
                            users_id: user?.users_id || user?.user_id || user?.id
                          });
                        }
                      },
                      {
                        text: 'OK',
                        onPress: () => {
                          const user = userInfo || studentInfo;
                          navigation.navigate('StudentWelcome', {
                            firstname: user?.firstname || user?.first_name || user?.name?.split(' ')[0],
                            lastname: user?.lastname || user?.last_name || user?.name?.split(' ').slice(1).join(' '),
                            email: user?.email,
                            users_id: user?.users_id || user?.user_id || user?.id
                          });
                        }
                      }
                    ]
                  );
                }
                return;
              } else {
                console.error('Package purchase FAILED:', purchaseData);
                throw new Error(purchaseData.error || 'Failed to create package purchase');
              }
            } else {
              // For non-package bookings, call processBookingAfterPayment
              await processBookingAfterPayment('paid', captureResult.transaction_id);
            }

          } catch (error) {
            console.error('PayPal auto-capture error:', error);
            setIsProcessing(false);
            setShowConfirmationModal(false);
            setShowPaypalVerifyButton(true); // Show verify button again for retry
            WebCompatibleAlert.alert('Error', `Failed to complete booking: ${error.message || 'Unknown error'}. Please click "Verify Now" to try again.`);
          }
        }
      }
    };

    window.addEventListener('message', handlePayPalMessage);

    return () => {
      window.removeEventListener('message', handlePayPalMessage);
    };
  }, [paypalOrderId, selectedPaymentMethod, selectedPackage, instructor, studentInfo, userInfo, lessonType, selectedDate, selectedTime, cartSession, isPackagePurchase, isWeeklyRecurring, weeklySchedule, selectedCategory, paymentNotes, isAdminBooking, preferredSchedule, navigation, isPayingForExistingBooking, existingBookingId, price]);

  // When gift card covers 100% of the price — skip PayPal, submit booking directly
  const processGiftCardOnlyPayment = async () => {
    setIsProcessing(true);
    setShowConfirmationModal(true);
    try {
      if (isPackagePurchase && selectedPackage?.package_id) {
        const purchasePayload = {
          student_id: studentInfo?.users_id || userInfo?.users_id,
          student_name: studentInfo?.name || `${userInfo?.firstname} ${userInfo?.lastname}`,
          student_email: studentInfo?.email || userInfo?.email,
          student_age: studentInfo?.age || null,
          package_id: selectedPackage.package_id,
          level_id: level_id || selectedLevel?.level_id || null,
          price_paid: getPricePaidForRecord(),
          payment_method: 'gift_card',
          payment_status: 'paid',
          special_requests: studentInfo?.special_requests || paymentNotes,
          preferred_schedule: preferredSchedule,
          gift_card_code: giftCardInfo.code,
          gift_card_amount: getGiftCardApplied(),
          original_price: getOriginalPrice(),
        };
        const resp = await fetch(buildApiUrl('/package-purchases'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(purchasePayload),
        });
        const respData = await resp.json();
        if (resp.ok) {
          setIsProcessing(false);
          setShowConfirmationModal(false);
          const user = studentInfo || userInfo;
          setSuccessModalData({
            title: 'Purchase Complete!',
            message: `Your ${selectedPackage.classes || selectedPackage.class_count || respData.total_classes} class package was purchased using your gift card!\n\nPurchase ID: ${respData.purchase_id}\nAmount: $${getOriginalPrice().toFixed(2)} (covered by gift card)`,
            navigateTo: 'MyEnrollments',
            navigateParams: { firstname: user?.firstname, lastname: user?.lastname, email: user?.email, users_id: user?.users_id },
          });
          setShowSuccessModal(true);
        } else {
          throw new Error(respData.error || 'Failed to complete purchase');
        }
      } else {
        // Single lesson / weekly — use existing processBookingAfterPayment
        await processBookingAfterPayment('paid', null, 'gift_card');
      }
    } catch (err) {
      setIsProcessing(false);
      setShowConfirmationModal(false);
      WebCompatibleAlert.alert('Error', err.message || 'Failed to complete gift card payment');
    }
  };

  const processPayPalPayment = async () => {
    //console.log('=== processPayPalPayment STARTED ===');
    //console.log('isPayingForExistingBooking:', isPayingForExistingBooking);
    //console.log('existingBookingId:', existingBookingId);
    setPaypalProcessing(true);
    
    try {
      // Determine PayPal payment amount (after gift card + discount)
      let paymentAmount;
      if (isPayingForExistingBooking && price) {
        paymentAmount = price;
      } else if (selectedPackage?.price) {
        paymentAmount = getFinalPrice(); // already accounts for gift card + discount
      } else {
        paymentAmount = isWeeklyRecurring ? 45 : 0;
      }

      // If gift card covers the full amount, skip PayPal entirely
      if (paymentAmount <= 0 && giftCardInfo?.valid) {
        setPaypalProcessing(false);
        await processGiftCardOnlyPayment();
        return;
      }
      //console.log('Payment amount:', paymentAmount);
      
      // Determine description
      let description;
      if (isPayingForExistingBooking) {
        description = `Payment for Booking #${existingBookingId} - ${lessonType?.name || 'Private Lesson'}`;
      } else if (isPackagePurchase) {
        description = `${selectedCategory || lessonType?.name} - ${selectedPackage?.classes || selectedPackage?.class_count || 1} Classes`;
      } else if (isWeeklyRecurring) {
        description = `Weekly ${lessonType?.name || 'Lessons'} - Every ${weeklySchedule?.dayOfWeek}`;
      } else {
        description = `${lessonType?.name || 'Private Lesson'} with ${instructor?.full_name || 'Instructor'}`;
      }
      
      //console.log('Description:', description);
      const bookingType = isPayingForExistingBooking ? 'existing_booking_payment' : isPackagePurchase ? 'package_purchase' : isWeeklyRecurring ? 'weekly_booking' : 'single_lesson';
      //console.log('Booking type:', bookingType);
      
      //console.log('Calling PaymentService.createPayPalOrder...');
      // Create PayPal order via backend API
      const orderResult = await PaymentService.createPayPalOrder(
        paymentAmount,
        description,
        bookingType,
        isPayingForExistingBooking ? `booking_${existingBookingId}_${Date.now()}` : `${bookingType}_${Date.now()}`
      );
      
      //console.log('PayPal orderResult:', JSON.stringify(orderResult));

      if (!orderResult.success) {
        //console.log('PayPal order creation failed:', orderResult.error);
        WebCompatibleAlert.alert('PayPal Error', orderResult.error || 'Failed to create PayPal order');
        setPaypalProcessing(false);
        return;
      }

      //console.log('PayPal order created successfully:', orderResult.order_id);
      // Store order ID for capture after redirect
      setPaypalOrderId(orderResult.order_id);
      await AsyncStorage.setItem('pending_paypal_order', JSON.stringify({
        order_id: orderResult.order_id,
        amount: paymentAmount,
        booking_type: bookingType,
        timestamp: Date.now()
      }));

      setPaypalProcessing(false);

      // Open PayPal approval URL in browser
      if (orderResult.approval_url) {
        // Handle URL opening differently for web vs mobile
        let opened = false;
        
        if (Platform.OS === 'web') {
          // On web, use window.open directly
          window.open(orderResult.approval_url, '_blank');
          opened = true;
        } else {
          // On mobile, use Linking
          const canOpen = await Linking.canOpenURL(orderResult.approval_url);
          if (canOpen) {
            await Linking.openURL(orderResult.approval_url);
            opened = true;
          }
        }
        
        if (opened) {
          if (Platform.OS === 'web') {
            // On web, show a verify button in the UI instead of blocking confirm dialog
            setShowPaypalVerifyButton(true);
          } else {
            // On mobile, show alert with verify button
            WebCompatibleAlert.alert(
              'Complete Payment in Browser',
              'Please complete your payment in the PayPal window that just opened. Once done, return to this app.\n\nAfter approving payment, tap "Verify Payment" below.',
              [
                {
                  text: 'Verify Payment',
                  onPress: () => capturePayPalPayment(orderResult.order_id)
                },
                {
                  text: 'Cancel',
                  style: 'cancel',
                  onPress: () => {
                    setPaypalOrderId(null);
                    AsyncStorage.removeItem('pending_paypal_order');
                  }
                }
              ]
            );
          }
        } else {
          WebCompatibleAlert.alert('Error', 'Unable to open PayPal. Please try again.');
        }
      }
    } catch (error) {
      console.error('PayPal payment error:', error);
      const errorMessage = error?.message || error?.toString() || 'Unknown error';
      WebCompatibleAlert.alert('Payment Error', `Failed to process PayPal payment: ${errorMessage}`);
      setPaypalProcessing(false);
    }
  };

  const capturePayPalPayment = async (orderId) => {
    setIsProcessing(true);
    setShowConfirmationModal(true);

    try {
      // Capture the payment
      const captureResult = await PaymentService.capturePayPalOrder(orderId);

      if (!captureResult.success || captureResult.status !== 'COMPLETED') {
        WebCompatibleAlert.alert('Payment Not Completed', captureResult.error || 'Please complete the payment in PayPal first.');
        setIsProcessing(false);
        setShowConfirmationModal(false);
        // Don't hide the verify button - let user try again
        return;
      }

      // Payment successful - now create the booking
      await AsyncStorage.removeItem('pending_paypal_order');
      setPaypalOrderId(null);
      setShowPaypalVerifyButton(false);  // Hide verify button

      // Continue with booking creation using 'paid' status
      await processBookingAfterPayment('paid', captureResult.transaction_id);

    } catch (error) {
      console.error('PayPal capture error:', error);
      WebCompatibleAlert.alert('Error', 'Failed to verify payment. Please try again.');
      setIsProcessing(false);
      setShowConfirmationModal(false);
    }
  };

  // ============================================
  // PayPal Link Generation for Admin (Send to Student)
  // ============================================

  // Generate PayPal payment link for a booking ID
  const generatePaypalLinkForBooking = async (bookingId, options = {}) => {
    setGeneratingPaypalLink(true);
    setLinkCopied(false);
    
    try {
      const requestBody = {
        booking_id: bookingId
      };
      
      // If total amount is provided (for packages), pass it to override single booking price
      if (options.totalAmount) {
        requestBody.total_amount = options.totalAmount;
        requestBody.is_package = true;
        requestBody.class_count = options.classCount;
      }
      
      const response = await fetch(buildApiUrl('/admin/paypal/generate-payment-link'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        // If we passed a total amount, override the returned amount
        if (options.totalAmount) {
          data.amount = options.totalAmount;
        }
        setPaypalLinkData(data);
        setShowPaypalLinkModal(true);
        setIsProcessing(false);
        setShowConfirmationModal(false);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate PayPal link');
        setIsProcessing(false);
        setShowConfirmationModal(false);
      }
    } catch (error) {
      console.error('Error generating PayPal link:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
      setIsProcessing(false);
      setShowConfirmationModal(false);
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  // Copy payment link to clipboard
  const copyPaymentLink = async () => {
    if (!paypalLinkData?.payment_link) return;
    
    try {
      await Clipboard.setStringAsync(paypalLinkData.payment_link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch (error) {
      console.error('Error copying link:', error);
      // Fallback for web
      if (Platform.OS === 'web') {
        try {
          await navigator.clipboard.writeText(paypalLinkData.payment_link);
          setLinkCopied(true);
          setTimeout(() => setLinkCopied(false), 3000);
        } catch (e) {
          WebCompatibleAlert.alert('Copy Link', paypalLinkData.payment_link);
        }
      }
    }
  };

  // Share payment link via different methods
  const shareViaEmail = () => {
    if (!paypalLinkData) return;
    
    const studentName = studentInfo?.name || `${userInfo?.firstname || ''} ${userInfo?.lastname || ''}`.trim() || 'Student';
    const subject = encodeURIComponent(`Payment Link for Your SJIC Lab Lesson`);
    const body = encodeURIComponent(
      `Hello ${studentName},\n\n` +
      `Please complete your payment for:\n` +
      `${paypalLinkData.lesson_type || 'Private Lesson'}\n` +
      `Date: ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click here to pay securely via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `This link expires in ${paypalLinkData.expires_in}.\n\n` +
      `Thank you!\nSJIC Lab Team`
    );
    
    Linking.openURL(`mailto:?subject=${subject}&body=${body}`);
  };

  const shareViaSMS = () => {
    if (!paypalLinkData) return;
    
    const message = encodeURIComponent(
      `SJIC Lab Payment: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)} for ${paypalLinkData.lesson_type || 'Lesson'} on ${paypalLinkData.lesson_date}. ` +
      `Pay here: ${paypalLinkData.payment_link}`
    );
    
    const smsUrl = Platform.OS === 'ios' 
      ? `sms:&body=${message}`
      : `sms:?body=${message}`;
    
    Linking.openURL(smsUrl);
  };

  const shareViaWhatsApp = () => {
    if (!paypalLinkData) return;
    
    const message = encodeURIComponent(
      `*SJIC Lab Payment Request*\n\n` +
      `📚 ${paypalLinkData.lesson_type || 'Private Lesson'}\n` +
      `📅 ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `💵 Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click to pay via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `⏰ Link expires in ${paypalLinkData.expires_in}`
    );
    
    Linking.openURL(`https://wa.me/?text=${message}`);
  };

  // Check payment status for a booking
  const checkPaymentStatus = async () => {
    if (!paypalLinkData?.booking_id) return;
    
    try {
      const response = await fetch(buildApiUrl(`/admin/paypal/check-payment/${paypalLinkData.booking_id}`));
      const data = await response.json();
      
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          WebCompatibleAlert.alert(
            'Payment Received! ✅',
            `The student has completed their PayPal payment.\n\nTransaction: ${data.paypal_order?.transaction_id || 'N/A'}`,
            [
              {
                text: 'Done',
                onPress: async () => {
                  setShowPaypalLinkModal(false);
                  setPaypalLinkData(null);
                  // Navigate admin back to Welcome screen with proper params
                  try {
                    const adminInfo = {
                      firstname: await AsyncStorage.getItem('firstname'),
                      lastname: await AsyncStorage.getItem('lastname'),
                      email: await AsyncStorage.getItem('email'),
                      users_id: await AsyncStorage.getItem('users_id')
                    };
                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'Welcome', params: adminInfo }]
                    });
                  } catch (error) {
                    console.error('Error navigating:', error);
                    navigation.reset({
                      index: 0,
                      routes: [{ name: 'Welcome' }]
                    });
                  }
                }
              }
            ]
          );
        } else {
          WebCompatibleAlert.alert(
            'Payment Pending',
            'The student has not completed payment yet. They may still be in the payment process.'
          );
        }
      }
    } catch (error) {
      console.error('Error checking payment status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    }
  };

  // Close PayPal link modal and navigate to dashboard
  const closePaypalLinkModal = async () => {
    setShowPaypalLinkModal(false);
    setPaypalLinkData(null);
    // Navigate admin back to Welcome screen with proper params
    try {
      const adminInfo = {
        firstname: await AsyncStorage.getItem('firstname'),
        lastname: await AsyncStorage.getItem('lastname'),
        email: await AsyncStorage.getItem('email'),
        users_id: await AsyncStorage.getItem('users_id')
      };
      navigation.reset({
        index: 0,
        routes: [{ name: 'Welcome', params: adminInfo }]
      });
    } catch (error) {
      console.error('Error navigating:', error);
      navigation.reset({
        index: 0,
        routes: [{ name: 'Welcome' }]
      });
    }
  };

  // Main processBooking - routes to PayPal or direct booking
  const processBooking = async () => {
    // Gift card covers 100% — skip PayPal entirely regardless of selected method
    if (giftCardInfo?.valid && getFinalPrice() <= 0) {
      setShowConfirmationModal(false);
      await processGiftCardOnlyPayment();
      return;
    }

    // If PayPal is selected (student flow), start PayPal flow
    if (selectedPaymentMethod.id === 'paypal') {
      setShowConfirmationModal(false);
      await processPayPalPayment();
      return;
    }

    // If PayPal Link is selected (admin flow), create booking then generate link
    if (selectedPaymentMethod.id === 'paypal_link') {
      setIsProcessing(true);
      // Create booking with pending status first
      await processBookingAfterPayment('pending', null, true); // true = show PayPal link after
      return;
    }

    // For non-PayPal payments (cash, pay_later, pending), create booking directly
    setIsProcessing(true);
    // 'cash' = paid in person, 'pay_later'/'pending' = payment due later
    const paymentStatus = (selectedPaymentMethod.id === 'pay_later' || selectedPaymentMethod.id === 'pending') 
      ? 'pending' 
      : 'paid';
    await processBookingAfterPayment(paymentStatus, null);
  };

  const processBookingAfterPayment = async (paymentStatus, transactionId = null, showPaypalLinkAfter = false) => {
    //console.log('=== processBookingAfterPayment called ===');
    //console.log('paymentStatus:', paymentStatus);
    //console.log('transactionId:', transactionId);
    //console.log('showPaypalLinkAfter:', showPaypalLinkAfter);
    //console.log('isWeeklyRecurring:', isWeeklyRecurring);
    //console.log('isPackagePurchase:', isPackagePurchase);
    //console.log('instructor:', instructor);
    //console.log('cartSession:', cartSession);
    //console.log('selectedPackage:', selectedPackage);
    //console.log('studentInfo:', studentInfo);
    //console.log('userInfo:', userInfo);
    
    try {
      // Handle Weekly Recurring Admin Booking
      if (isWeeklyRecurring && weeklySchedule && instructor) {
        // Package price for the record (discount applied, gift card excluded —
        // see getPricePaidForRecord)
        const finalPackagePrice = getPricePaidForRecord();

        const weeklyResponse = await fetch(buildApiUrl('/admin/create-weekly-booking'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: studentInfo?.users_id || userInfo?.users_id,
            student_name: studentInfo?.name || userInfo?.name || `${userInfo?.firstname} ${userInfo?.lastname}`,
            student_email: studentInfo?.email || userInfo?.email,
            dependent_id: (studentInfo || userInfo)?.dependent_id || null,
            instructor_id: instructor.instructor_id,
            lesson_type_id: lessonType?.type_id || lessonType?.lesson_id,
            level_id: level_id || selectedLevel?.level_id || null,
            day_of_week: weeklySchedule.fullDayName || weeklySchedule.dayOfWeek,
            lesson_time: weeklySchedule.time,
            start_date: weeklySchedule.startDate,
            end_date: weeklySchedule.endDate,
            lesson_dates: weeklySchedule.lessonDates || null,
            package_price: finalPackagePrice,
            package_id: selectedPackage?.package_id || selectedPackage?.id || null,
            gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
            gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
            discount_code: discountInfo?.valid ? discountInfo.code : null,
            discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
            original_package_price: selectedPackage?.price || null,
            payment_method: showPaypalLinkAfter === 'gift_card' ? 'gift_card' : selectedPaymentMethod?.id,
            payment_status: paymentStatus,
            notes: skipAvailabilityCheck 
              ? `${paymentNotes}\n[NOTE: Admin proceeded despite availability conflict. Instructor assignment may need adjustment.]`
              : paymentNotes,
            skip_availability_check: skipAvailabilityCheck
          })
        });

        const weeklyData = await weeklyResponse.json();

        // Handle instructor not available (409 Conflict) - only show if NOT skipping
        if (weeklyResponse.status === 409 && weeklyData.error === 'instructor_not_available' && !skipAvailabilityCheck) {
          setIsProcessing(false);
          setShowConfirmationModal(false);
          
          // Build message with alternatives
          let message = `${weeklyData.instructor_name} is not available on ${weeklyData.requested_day}s at ${weeklyData.requested_time}.\n\n`;
          
          // Show instructor's actual available days
          if (weeklyData.instructor_available_slots && weeklyData.instructor_available_slots.length > 0) {
            message += `${weeklyData.instructor_name}'s available slots:\n`;
            const uniqueDays = [...new Set(weeklyData.instructor_available_slots.map(s => s.day_name))];
            message += `• Days: ${uniqueDays.join(', ')}\n`;
            const sampleSlots = weeklyData.instructor_available_slots.slice(0, 3);
            sampleSlots.forEach(slot => {
              message += `  - ${slot.day_name} ${slot.availability_date}: ${slot.start_time} - ${slot.end_time}\n`;
            });
            message += '\n';
          }
          
          // Show alternative instructors
          if (weeklyData.alternative_instructors && weeklyData.alternative_instructors.length > 0) {
            message += `Alternative instructors available on ${weeklyData.requested_day}s:\n`;
            weeklyData.alternative_instructors.slice(0, 3).forEach(alt => {
              message += `• ${alt.name} (${alt.coverage_percent}% of dates available)\n`;
            });
          } else {
            message += `No other instructors are available on ${weeklyData.requested_day}s at ${weeklyData.requested_time}.`;
          }
          
          WebCompatibleAlert.alert(
            'Instructor Not Available',
            message,
            [
              {
                text: 'Go Back to Select Another',
                onPress: () => {
                  // Go back to instructor/schedule selection
                  navigation.goBack();
                }
              },
              {
                text: 'Cancel',
                style: 'cancel'
              }
            ]
          );
          return;
        }

        if (weeklyResponse.ok) {
          // If paypal_link was selected and we have bookings created, generate PayPal link for total amount
          // NOTE: showPaypalLinkAfter === true only for paypal_link; 'gift_card' string must NOT trigger this
          if (showPaypalLinkAfter === true && weeklyData.booking_ids && weeklyData.booking_ids.length > 0) {
            // For weekly bookings with PayPal link, we need to generate a payment link
            // Use the first booking ID for the payment link (backend can handle batch payment)
            const firstBookingId = weeklyData.booking_ids[0];
            // Use discounted final price if discount is applied, otherwise use original price
            const totalAmount = getFinalPrice();
            
            try {
              // Keep processing indicator visible during link generation
              const linkResponse = await fetch(buildApiUrl('/admin/paypal/generate-payment-link'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  booking_id: firstBookingId,
                  // For weekly, pass additional info
                  is_weekly: true,
                  weekly_booking_ids: weeklyData.booking_ids,
                  total_amount: totalAmount
                })
              });
              
              const linkData = await linkResponse.json();
              //console.log('=== PayPal link generation response ===');
              //console.log('linkResponse.ok:', linkResponse.ok);
              //console.log('linkData:', JSON.stringify(linkData));
              
              // Now hide processing and modal
              //console.log('DEBUG: About to setIsProcessing(false)');
              setIsProcessing(false);
              //console.log('DEBUG: About to setShowConfirmationModal(false)');
              setShowConfirmationModal(false);
              
              if (linkResponse.ok && linkData.payment_link) {
                //console.log('=== Setting PayPal link modal data ===');
                const modalData = {
                  payment_link: linkData.payment_link,
                  booking_id: firstBookingId,
                  weekly_booking_ids: weeklyData.booking_ids,
                  amount: totalAmount,
                  student_name: studentInfo?.name || userInfo?.name,
                  lesson_info: `${weeklyData.lessons_created} Weekly ${weeklySchedule.dayOfWeek} Lessons`,
                  lessons_created: weeklyData.lessons_created,
                  needsInstructorAssignment: skipAvailabilityCheck  // Flag to show warning
                };
                //console.log('DEBUG modalData:', JSON.stringify(modalData));
                //console.log('DEBUG: About to setPaypalLinkData');
                setPaypalLinkData(modalData);
                //console.log('DEBUG: About to setShowPaypalLinkModal(true)');
                setShowPaypalLinkModal(true);
                //console.log('DEBUG: setShowPaypalLinkModal called successfully');
                return;
              } else {
                //console.log('=== PayPal link generation failed ===');
                // If link generation fails, show success with pending payment notice
                WebCompatibleAlert.alert(
                  'Lessons Scheduled - Payment Link Failed',
                  `${weeklyData.lessons_created} lessons created but PayPal link generation failed. Payment status: Pending.\n\nError: ${linkData.error || 'Unknown error'}`,
                  [{ text: 'OK' }]
                );
              }
            } catch (linkError) {
              console.error('ERROR generating PayPal link for weekly:', linkError);
              console.error('ERROR stack:', linkError.stack);
              setIsProcessing(false);
              setShowConfirmationModal(false);
              WebCompatibleAlert.alert(
                'Lessons Scheduled - Payment Link Failed',
                `${weeklyData.lessons_created} lessons created but PayPal link generation failed. Payment status: Pending.\n\nError: ${linkError.message || 'Network error'}`,
                [{ text: 'OK' }]
              );
            }
            return;
          }
          
          // For non-PayPal link weekly bookings, close modal now
          setIsProcessing(false);
          setShowConfirmationModal(false);
          
          const weeklySuccessMessage = `${weeklyData.lessons_created} lessons have been scheduled for ${studentInfo?.name || userInfo?.name}!\n\n` +
            `Day: Every ${weeklySchedule.dayOfWeek}\n` +
            `Time: ${weeklySchedule.time}\n` +
            `Instructor: ${instructor.full_name}\n` +
            `Period: ${weeklySchedule.startDate} to ${weeklySchedule.endDate}\n` +
            `Payment: ${paymentStatus === 'paid' ? 'Completed ✅' : 'Pending 💰'}`;
          
          if (Platform.OS === 'web') {
            setSuccessModalData({
              title: '🎉 Weekly Lessons Scheduled!',
              message: weeklySuccessMessage,
              navigateTo: 'Welcome',
              navigateParams: {}
            });
            setShowSuccessModal(true);
          } else {
            WebCompatibleAlert.alert(
              'Weekly Lessons Scheduled! 🎉',
              weeklySuccessMessage,
              [
                {
                  text: 'OK',
                  onPress: async () => {
                    // Navigate admin back to Welcome screen with proper params
                    try {
                      const adminInfo = {
                        firstname: await AsyncStorage.getItem('firstname'),
                        lastname: await AsyncStorage.getItem('lastname'),
                        email: await AsyncStorage.getItem('email'),
                        users_id: await AsyncStorage.getItem('users_id')
                      };
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Welcome', params: adminInfo }]
                      });
                    } catch (error) {
                      console.error('Error navigating:', error);
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Welcome' }]
                      });
                    }
                  }
                }
              ]
            );
          }
          return;
        } else {
          throw new Error(weeklyData.error || 'Failed to create weekly booking');
        }
      }

      // Handle Package Purchase workflow (no instructor assigned yet)
      if (isPackagePurchase) {
        const finalPrice = (giftCardInfo?.valid || discountInfo?.valid) ? getPricePaidForRecord() : selectedPackage.price;
        const purchaseResponse = await fetch(buildApiUrl('/package-purchases'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: studentInfo?.users_id || userInfo?.users_id || `guest_${Date.now()}`,
            student_name: studentInfo?.name || `${userInfo?.firstname} ${userInfo?.lastname}`,
            student_email: studentInfo?.email || userInfo?.email,
            dependent_id: (studentInfo || userInfo)?.dependent_id || null,
            student_age: studentInfo?.age || null,
            package_id: selectedPackage.package_id,
            level_id: level_id || selectedLevel?.level_id || null,
            price_paid: finalPrice,
            payment_method: selectedPaymentMethod.id,
            payment_status: paymentStatus,
            special_requests: studentInfo?.special_requests || paymentNotes,
            preferred_schedule: preferredSchedule,
            // Gift card (applied first)
            gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
            gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
            // Discount (applied after gift card)
            discount_code: discountInfo?.valid ? discountInfo.code : null,
            discount_amount: discountInfo?.valid ? discountInfo.discount_amount : 0,
            original_price: (giftCardInfo?.valid || discountInfo?.valid) ? getOriginalPrice() : null
          })
        });

        const purchaseData = await purchaseResponse.json();

        if (purchaseResponse.ok) {
          setIsProcessing(false);
          setShowConfirmationModal(false);
          
          const totalClasses = selectedPackage?.classes || selectedPackage?.class_count || 1;
          const discountLine = discountInfo?.valid 
            ? `Discount Applied: ${discountInfo.code} (-$${discountInfo.discount_amount.toFixed(2)})\n` 
            : '';
          const successMessage = selectedPaymentMethod.id === 'paypal' 
            ? `Your ${totalClasses} class package has been purchased successfully via PayPal!\n\n` +
              `Purchase ID: ${purchaseData.purchase_id}\n` +
              `Package: ${selectedCategory || lessonType?.name} - ${totalClasses} Classes\n` +
              discountLine +
              `Amount Paid: $${finalPrice.toFixed(2)}\n` +
              `Payment: Completed via PayPal ✅\n\n` +
              `📋 An instructor will be assigned to your lessons based on your preferred schedule. You'll be notified once the assignment is complete.`
            : `Your ${totalClasses} class package has been reserved!\n\n` +
              `Purchase ID: ${purchaseData.purchase_id}\n` +
              `Package: ${selectedCategory || lessonType?.name} - ${totalClasses} Classes\n` +
              discountLine +
              `Amount Due: $${finalPrice.toFixed(2)}\n` +
              `Payment: Required before lessons 💰\n\n` +
              `📋 An instructor will be assigned to your lessons. You'll be notified once the assignment is complete.`;

          const successTitle = selectedPaymentMethod.id === 'paypal' ? '🎉 PayPal Purchase Complete!' : '⏰ Package Reserved!';
          
          if (Platform.OS === 'web') {
            const user = studentInfo || userInfo;
            setSuccessModalData({
              title: successTitle,
              message: successMessage,
              navigateTo: 'MyEnrollments',
              navigateParams: { 
                firstname: user?.firstname || user?.first_name,
                lastname: user?.lastname || user?.last_name,
                email: user?.email,
                users_id: user?.users_id || user?.user_id || user?.id
              }
            });
            setShowSuccessModal(true);
          } else {
            WebCompatibleAlert.alert(
              selectedPaymentMethod.id === 'paypal' ? 'PayPal Purchase Complete! 🎉' : 'Package Reserved! ⏰',
              successMessage,
              [
                {
                  text: 'View My Enrollments',
                  onPress: () => {
                    const user = studentInfo || userInfo;
                    navigation.navigate('MyEnrollments', { 
                      firstname: user?.firstname || user?.first_name,
                      lastname: user?.lastname || user?.last_name,
                      email: user?.email,
                      users_id: user?.users_id || user?.user_id || user?.id
                    });
                  }
                },
                {
                  text: 'OK',
                  onPress: () => {
                    const user = userInfo || studentInfo;
                    navigation.navigate('StudentWelcome', {
                      firstname: user?.firstname || user?.first_name || user?.name?.split(' ')[0],
                      lastname: user?.lastname || user?.last_name || user?.name?.split(' ').slice(1).join(' '),
                      email: user?.email,
                      users_id: user?.users_id || user?.user_id || user?.id
                    });
                  }
                }
              ]
            );
          }
          return;
        } else {
          throw new Error(purchaseData.error || 'Failed to create package purchase');
        }
      }

      // Handle Admin Specific Date Multi-Slot Booking (isAdminBooking + selectedSlots)
      // Triggered for both single and multi-class admin "specific" bookings — they all use the
      // multi-slot endpoint and bypass the user cart session.
      if (isAdminBooking && selectedSlots && selectedSlots.length > 0 && instructor) {
        const finalPackagePrice = (giftCardInfo?.valid || discountInfo?.valid) ? getPricePaidForRecord() : (selectedPackage?.price || null);
        
        const multiSlotResponse = await fetch(buildApiUrl('/admin/create-multi-slot-booking'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: (studentInfo || userInfo)?.users_id || (studentInfo || userInfo)?.user_id,
            student_name: (studentInfo || userInfo)?.name || `${(studentInfo || userInfo)?.firstname} ${(studentInfo || userInfo)?.lastname}`,
            student_email: (studentInfo || userInfo)?.email,
            dependent_id: (studentInfo || userInfo)?.dependent_id || null,
            instructor_id: instructor.instructor_id,
            lesson_type_id: lessonType?.type_id || lessonType?.lesson_id,
            level_id: level_id || selectedLevel?.level_id || null,
            selected_slots: selectedSlots.map(slot => ({
              date: slot.date,
              time: slot.time?.start_time || slot.time,
              availability_id: slot.time?.availability_id
            })),
            package_price: finalPackagePrice,
            package_id: selectedPackage?.package_id || selectedPackage?.id || null,
            gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
            gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
            discount_code: discountInfo?.valid ? discountInfo.code : null,
            discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
            original_package_price: selectedPackage?.price || null,
            payment_method: showPaypalLinkAfter === 'gift_card' ? 'gift_card' : selectedPaymentMethod?.id,
            payment_status: paymentStatus,
            notes: paymentNotes
          })
        });

        const multiSlotData = await multiSlotResponse.json();

        if (multiSlotResponse.ok) {
          // Success! Handle PayPal Link if needed
          if (showPaypalLinkAfter === true && multiSlotData.booking_ids && multiSlotData.booking_ids.length > 0) {
            const firstBookingId = multiSlotData.booking_ids[0];
            const totalAmount = getFinalPrice(); // accounts for gift card + discount
            // Use existing generatePaypalLinkForBooking function
            await generatePaypalLinkForBooking(firstBookingId, {
              totalAmount: totalAmount,
              classCount: multiSlotData.lessons_created
            });
            return;
          }
          
          // For non-PayPal link multi-slot bookings
          setIsProcessing(false);
          setShowConfirmationModal(false);
          
          const multiSlotSuccessMsg = `${multiSlotData.lessons_created} lessons have been scheduled for ${(studentInfo || userInfo)?.name}!\n\n` +
            `Instructor: ${instructor.full_name || `${instructor.first_name} ${instructor.last_name}`}\n` +
            `Sessions: ${multiSlotData.lessons_created} specific date/time slots\n` +
            `Payment: ${paymentStatus === 'paid' ? 'Completed ✅' : 'Pending 💰'}`;
          
          if (Platform.OS === 'web') {
            setSuccessModalData({
              title: '🎉 Lessons Scheduled!',
              message: multiSlotSuccessMsg,
              navigateTo: 'Welcome',
              navigateParams: {}
            });
            setShowSuccessModal(true);
          } else {
            WebCompatibleAlert.alert(
              'Lessons Scheduled! 🎉',
              multiSlotSuccessMsg,
              [
                {
                  text: 'OK',
                  onPress: async () => {
                    try {
                      const adminInfo = {
                        firstname: await AsyncStorage.getItem('firstname'),
                        lastname: await AsyncStorage.getItem('lastname'),
                        email: await AsyncStorage.getItem('email'),
                        users_id: await AsyncStorage.getItem('users_id')
                      };
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Welcome', params: adminInfo }]
                      });
                    } catch (error) {
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Welcome' }]
                      });
                    }
                  }
                }
              ]
            );
          }
          return;
        } else {
          throw new Error(multiSlotData.error || 'Failed to create multi-slot booking');
        }
      }

      // Standard booking flow (with instructor) - update the cart first
      const cartUpdateData = {
        lesson_id: lesson?.lesson_id || lessonType?.lesson_id,
        instructor_id: instructor?.instructor_id,
        type_id: lessonType?.lesson_id || lessonType?.type_id,
        users_id: (studentInfo || userInfo)?.users_id || (studentInfo || userInfo)?.user_id || (studentInfo || userInfo)?.id,
        student_name: (studentInfo || userInfo)?.name || (studentInfo || userInfo)?.full_name || (studentInfo || userInfo)?.firstname + ' ' + (studentInfo || userInfo)?.lastname,
        dependent_id: (studentInfo || userInfo)?.dependent_id || null,
        student_age: (studentInfo || userInfo)?.age,
        student_email: (studentInfo || userInfo)?.email,
        selected_date: selectedDate,
        selected_time: selectedTime,
        duration_hours: selectedPackage?.duration ? (selectedPackage.duration / 60) : 1.0,
        total_price: selectedPackage?.price,
        level_id: level_id || selectedLevel?.level_id || null
      };
      
     // //console.log('Updating cart with booking details:', cartUpdateData);
      
      const updateResponse = await fetch(buildApiUrl(`/booking-cart/${cartSession.session_id}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cartUpdateData)
      });
      
     // //console.log('Cart update response status:', updateResponse.status);
      
      if (!updateResponse.ok) {
        const errorText = await updateResponse.text();
        console.error('Failed to update cart with booking details:', errorText);
        throw new Error('Failed to update booking cart');
      }
      
      const updateResult = await updateResponse.json();
     // //console.log('Cart update result:', updateResult);

      // Prepare booking completion data
      const completionData = {
        // Include payment information
        payment_method: selectedPaymentMethod.id,
        payment_status: paymentStatus,
        special_requests: paymentNotes,
        // Gift card (PayPal/card charge already reflects this deduction via
        // getFinalPrice() — this is what actually redeems the card's balance)
        gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
        gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
        // Include reservation info if using new availability system
        ...(reservedSlot && {
          booking_slot_id: reservedSlot.booking_slot_id
        }),
        // Include multi-class booking info
        ...(isRecurring && selectedSlots && {
          is_recurring: true,
          selected_slots: selectedSlots.map(slot => ({
            date: slot.date,
            time: slot.time?.start_time || slot.time?.time,
            availability_id: slot.time?.availability_id
          }))
        })
      };

      // Then complete the booking (this also clears the cart automatically)
      const bookingResponse = await fetch(buildApiUrl(`/booking-cart/${cartSession.session_id}/complete`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(completionData)
      });

      if (bookingResponse.ok) {
        const booking = await bookingResponse.json();

        // If admin selected PayPal Link, generate the link now
        if (showPaypalLinkAfter === true && booking.booking_id) {
          // Use final price after gift card + discount for the PayPal link amount
          const options = {};
          if (selectedPackage?.price) {
            options.totalAmount = getFinalPrice();
            options.classCount = selectedPackage?.classes || selectedPackage?.class_count || selectedSlots?.length || classCount;
          }
          await generatePaypalLinkForBooking(booking.booking_id, options);
          return;
        }

        setIsProcessing(false);
        setShowConfirmationModal(false);
        
        // Create different messages based on payment method + status
        const isPaid = paymentStatus === 'paid';
        const paidVia = selectedPaymentMethod.id === 'paypal' ? 'PayPal' : 'cash';
        let successMessage;
        if (isPaid) {
          successMessage = isRecurring
            ? `Your ${selectedSlots?.length || classCount} class package has been successfully booked and paid via ${paidVia}!\n\nBooking ID: ${booking.booking_id}\nInstructor: ${instructor.full_name}\nClasses: ${selectedSlots?.length || classCount} sessions scheduled\nPayment: Completed ✅`
            : `Your lesson has been successfully booked and paid via ${paidVia}!\n\nBooking ID: ${booking.booking_id}\nInstructor: ${instructor.full_name}\nDate: ${formatDate(selectedDate)}\nTime: ${formatTime(selectedTime)}\nPayment: Completed ✅`;
        } else {
          successMessage = isRecurring
            ? `Your ${selectedSlots?.length || classCount} class package has been successfully reserved!\n\nBooking ID: ${booking.booking_id}\nInstructor: ${instructor.full_name}\nClasses: ${selectedSlots?.length || classCount} sessions scheduled\nPayment: Required before lesson 💰\n\n💡 You can pay online later or with cash at your lesson.`
            : `Your lesson has been successfully reserved!\n\nBooking ID: ${booking.booking_id}\nInstructor: ${instructor.full_name}\nDate: ${formatDate(selectedDate)}\nTime: ${formatTime(selectedTime)}\nPayment: Required before lesson 💰\n\n💡 You can pay online later or with cash at your lesson.`;
        }

        const alertTitle = isPaid
          ? (selectedPaymentMethod.id === 'paypal' ? '🎉 PayPal Payment Complete!' : '✅ Booking Confirmed!')
          : '⏰ Booking Reserved!';

        if (Platform.OS === 'web') {
          setSuccessModalData({
            title: alertTitle,
            message: successMessage,
            navigateTo: isAdminBooking ? 'Welcome' : 'StudentWelcome',
            navigateParams: isAdminBooking ? {} : {
              firstname: (userInfo || studentInfo)?.firstname || (userInfo || studentInfo)?.first_name || (userInfo || studentInfo)?.name?.split(' ')[0],
              lastname: (userInfo || studentInfo)?.lastname || (userInfo || studentInfo)?.last_name || (userInfo || studentInfo)?.name?.split(' ').slice(1).join(' '),
              email: (userInfo || studentInfo)?.email,
              users_id: (userInfo || studentInfo)?.users_id || (userInfo || studentInfo)?.user_id || (userInfo || studentInfo)?.id
            }
          });
          setShowSuccessModal(true);
        } else {
          WebCompatibleAlert.alert(
            alertTitle,
            successMessage,
            [
              {
                text: 'OK',
                onPress: async () => {
                  // Clear all stored booking data on successful booking
                  try {
                    await Promise.all([
                      AsyncStorage.removeItem('currentBookingParams'),
                      AsyncStorage.removeItem('currentReservation'),
                      AsyncStorage.removeItem('lastSelectedInstructorId'),
                      AsyncStorage.removeItem('lastStudentFormData')
                    ]);
                  } catch (error) {
                    console.error('Error clearing booking data:', error);
                  }
                  
                  if (isAdminBooking) {
                    // For admin bookings, navigate to Welcome with admin info from AsyncStorage
                    try {
                      const adminInfo = {
                        firstname: await AsyncStorage.getItem('firstname'),
                        lastname: await AsyncStorage.getItem('lastname'),
                        email: await AsyncStorage.getItem('email'),
                        users_id: await AsyncStorage.getItem('users_id')
                      };
                      
                      navigation.reset({
                        index: 0,
                        routes: [{ 
                          name: 'Welcome', 
                          params: adminInfo
                        }]
                      });
                    } catch (error) {
                      console.error('Error retrieving admin info:', error);
                      navigation.reset({
                        index: 0,
                        routes: [{ name: 'Welcome' }]
                      });
                    }
                  } else {
                    const user = userInfo || studentInfo;
                    navigation.reset({
                      index: 0,
                      routes: [{ 
                        name: 'StudentWelcome',
                        params: { 
                          firstname: user?.firstname || user?.first_name || user?.name?.split(' ')[0],
                          lastname: user?.lastname || user?.last_name || user?.name?.split(' ').slice(1).join(' '),
                          email: user?.email,
                          users_id: user?.users_id || user?.user_id || user?.id
                        }
                      }]
                    });
                  }
                }
              }
            ]
          );
        }
      } else {
        throw new Error('Failed to create booking');
      }
    } catch (error) {
      console.error('Error processing booking:', error);
      console.error('Error details:', error?.message, error?.stack);
      setIsProcessing(false);
      setShowConfirmationModal(false);
      WebCompatibleAlert.alert('Booking Error', `Failed to process your booking: ${error?.message || 'Unknown error'}. Please try again.`);
    }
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
        console.error('🗓️ Invalid date format:', dateString);
        return 'Invalid date';
      }
    } catch (error) {
      console.error('🗓️ Error formatting date:', error);
      return 'Invalid date';
    }
  };

  const formatTime = (time) => {
    if (!time) return 'TBD';
    try {
      // Handle different time formats
      if (typeof time === 'string') {
        // If it's already a formatted time like "10:00 AM", return as is
        if (time.includes('AM') || time.includes('PM')) {
          return time;
        }
        // If it's in HH:MM format, convert it
        if (time.includes(':')) {
          return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
          });
        }
      }
      return time.toString();
    } catch (error) {
      console.error('Error formatting time:', error);
      return time || 'TBD';
    }
  };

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
              <Ionicons name="card" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Payment</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {Platform.OS === 'web' ? (
            /* ========== WEB LAYOUT - Two Column ========== */
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
              <View style={styles.webContainer}>
                {/* LEFT COLUMN - Summary & Pricing */}
                <View style={styles.webLeftColumn}>
                  {/* Compact Summary Card */}
                  <View style={styles.webSummaryCard}>
                    <Text style={styles.webSectionTitle}>
                      {isPackagePurchase ? 'Package' : isWeeklyRecurring ? 'Weekly Booking' : 'Lesson Booking'}
                    </Text>
                    <Text style={{
                      fontSize: 24,
                      fontWeight: '700',
                      color: '#0f172a',
                      letterSpacing: -0.3,
                      fontFamily: Platform.OS === 'web' ? 'Georgia, "Times New Roman", serif' : undefined,
                      marginBottom: 2,
                    }}>
                      {isPackagePurchase ? 'Package Summary' : isWeeklyRecurring ? 'Booking Details' : 'Booking Summary'}
                    </Text>
                    
                    <View style={styles.webSummaryGrid}>
                      {lessonType && (
                        <View style={styles.webSummaryItem}>
                          <Text style={styles.webSummaryLabel}>Lesson</Text>
                          <Text style={styles.webSummaryValue}>{lessonType.name || 'N/A'}</Text>
                        </View>
                      )}

                      {selectedLevel && (
                        <View style={styles.webSummaryItem}>
                          <Text style={styles.webSummaryLabel}>Level</Text>
                          <View style={{
                            alignSelf: 'flex-start',
                            paddingVertical: 4,
                            paddingHorizontal: 12,
                            borderRadius: 4,
                            backgroundColor: '#e0f2fe',
                            borderWidth: 1,
                            borderColor: '#0284c7',
                          }}>
                            <Text style={[styles.webSummaryValue, { color: '#0284c7', fontWeight: '700', letterSpacing: 1, fontSize: 13, textTransform: 'uppercase' }]}>
                              {selectedLevel.name}
                            </Text>
                          </View>
                        </View>
                      )}
                      
                      {isWeeklyRecurring && weeklySchedule && (
                        <>
                          <View style={styles.webSummaryItem}>
                            <Text style={styles.webSummaryLabel}>Schedule</Text>
                            <Text style={[styles.webSummaryValue, { color: '#0284c7' }]}>Weekly</Text>
                          </View>
                          <View style={styles.webSummaryItem}>
                            <Text style={styles.webSummaryLabel}>Day & Time</Text>
                            <Text style={styles.webSummaryValue}>{weeklySchedule.dayOfWeek} @ {weeklySchedule.time}</Text>
                          </View>
                          <View style={styles.webSummaryItem}>
                            <Text style={styles.webSummaryLabel}>Period</Text>
                            <Text style={styles.webSummaryValue}>{weeklySchedule.startDate} → {weeklySchedule.endDate}</Text>
                          </View>
                        </>
                      )}
                      
                      {selectedPackage && (
                        <>
                          <View style={styles.webSummaryItem}>
                            <Text style={styles.webSummaryLabel}>Package</Text>
                            <Text style={styles.webSummaryValue}>
                              {selectedPackage.tier || 'Standard'} • {selectedPackage.classCount || selectedPackage.classes || 1} Classes
                            </Text>
                          </View>
                          <View style={styles.webSummaryItem}>
                            <Text style={styles.webSummaryLabel}>Duration</Text>
                            <Text style={styles.webSummaryValue}>{selectedPackage.duration || 60} min/class</Text>
                          </View>
                        </>
                      )}
                      
                      {(selectedSubject || lessonType) && (
                        <View style={styles.webSummaryItem}>
                          <Text style={styles.webSummaryLabel}>Subject</Text>
                          <Text style={styles.webSummaryValue}>
                            {typeof selectedSubject === 'string' ? selectedSubject : (selectedSubject?.name || lessonType?.name || 'N/A')}
                          </Text>
                        </View>
                      )}
                      
                      {instructor && (
                        <View style={styles.webSummaryItem}>
                          <Text style={styles.webSummaryLabel}>Instructor</Text>
                          <Text style={styles.webSummaryValue}>{instructor.name || instructor.full_name || 'TBD'}</Text>
                        </View>
                      )}
                      
                      {studentInfo && (
                        <View style={styles.webSummaryItem}>
                          <Text style={styles.webSummaryLabel}>Student</Text>
                          <Text style={styles.webSummaryValue}>{studentInfo.name || studentInfo.full_name || 'N/A'}</Text>
                        </View>
                      )}
                    </View>
                    
                    {/* Gift Card */}
                    <View style={styles.webDiscountSection}>
                      <View style={styles.webDiscountHeaderRow}>
                        <Text style={styles.webDiscountLabel}>Gift Card</Text>
                      </View>
                      <View style={styles.webDiscountRow}>
                        <TextInput
                          style={[styles.webDiscountInput, giftCardInfo?.valid && styles.webDiscountInputApplied]}
                          placeholder="Enter gift card code (SJIC-XXXX)"
                          placeholderTextColor="#666"
                          value={giftCardCode}
                          onChangeText={(text) => {
                            setGiftCardCode(text.toUpperCase());
                            setGiftCardError('');
                            if (giftCardInfo) { setGiftCardInfo(null); setDiscountInfo(null); }
                          }}
                          editable={!giftCardInfo?.valid}
                          autoCapitalize="characters"
                        />
                        {giftCardInfo?.valid ? (
                          <TouchableOpacity style={styles.webDiscountRemoveBtn} onPress={() => { setGiftCardInfo(null); setGiftCardCode(''); setDiscountInfo(null); }}>
                            <Ionicons name="close" size={16} color="#FF3B30" />
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={[styles.webDiscountApplyBtn, !giftCardCode.trim() && { opacity: 0.5 }]}
                            onPress={handleApplyGiftCard}
                            disabled={validatingGiftCard || !giftCardCode.trim()}
                          >
                            {validatingGiftCard ? (
                              <ActivityIndicator size="small" color="#000" />
                            ) : (
                              <Text style={styles.webDiscountApplyText}>Apply</Text>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                      {giftCardError ? <Text style={styles.webDiscountError}>{giftCardError}</Text> : null}
                      {giftCardInfo?.valid && (
                        <Text style={styles.webDiscountSuccess}>
                          <Ionicons name="gift" size={12} color="#34C759" /> Gift card applied — ${getGiftCardApplied().toFixed(2)} off (balance: ${giftCardInfo.balance.toFixed(2)})
                        </Text>
                      )}
                    </View>

                    {/* Discount Code - Inline */}
                    {isAdminBooking && (
                      <View style={styles.webDiscountSection}>
                        <View style={styles.webDiscountHeaderRow}>
                          <Text style={styles.webDiscountLabel}>Discount Code</Text>
                          <TouchableOpacity onPress={openDiscountsBrowser} style={styles.webDiscountBrowseLink}>
                            <Ionicons name="pricetags-outline" size={13} color="#0284c7" />
                            <Text style={styles.webDiscountBrowseLinkText}>Browse available</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={styles.webDiscountRow}>
                          <TextInput
                            style={[styles.webDiscountInput, discountInfo?.valid && styles.webDiscountInputApplied]}
                            placeholder="Enter code"
                            placeholderTextColor="#666"
                            value={discountCode}
                            onChangeText={(text) => {
                              setDiscountCode(text.toUpperCase());
                              setDiscountError('');
                              if (discountInfo) setDiscountInfo(null);
                            }}
                            editable={!discountInfo?.valid}
                          />
                          {discountInfo?.valid ? (
                            <TouchableOpacity style={styles.webDiscountRemoveBtn} onPress={handleRemoveDiscount}>
                              <Ionicons name="close" size={16} color="#FF3B30" />
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity 
                              style={[styles.webDiscountApplyBtn, !discountCode.trim() && { opacity: 0.5 }]}
                              onPress={handleApplyDiscount}
                              disabled={validatingDiscount || !discountCode.trim()}
                            >
                              {validatingDiscount ? (
                                <ActivityIndicator size="small" color="#000" />
                              ) : (
                                <Text style={styles.webDiscountApplyText}>Apply</Text>
                              )}
                            </TouchableOpacity>
                          )}
                        </View>
                        {discountError ? <Text style={styles.webDiscountError}>{discountError}</Text> : null}
                        {discountInfo?.valid && (
                          <Text style={styles.webDiscountSuccess}>
                            <Ionicons name="checkmark-circle" size={12} color="#34C759" /> {discountInfo.description || 'Discount applied!'}
                          </Text>
                        )}
                      </View>
                    )}
                    
                    {/* Pricing */}
                    <View style={styles.webPricingSection}>
                      {selectedPackage && isWeeklyRecurring && weeklySchedule && (() => {
                        // Use package class count directly - don't recalculate from date range
                        const numLessons = selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1;
                        const packagePrice = parseFloat(selectedPackage.price) || 0;
                        const perLesson = packagePrice / numLessons;
                        const origPrice = getOriginalPrice();
                        const gcAmt = getGiftCardApplied();
                        const discAmt = getDiscountApplied();
                        const finalAmt = getFinalPrice();
                        const hasReduction = gcAmt > 0 || discAmt > 0;
                        return (
                          <>
                            <View style={styles.webPriceRow}>
                              <Text style={styles.webPriceLabel}>{numLessons} lessons × ${perLesson.toFixed(2)}</Text>
                              <Text style={styles.webPriceValue}>${origPrice.toFixed(2)}</Text>
                            </View>
                            {gcAmt > 0 && (
                              <View style={styles.webPriceRow}>
                                <Text style={[styles.webPriceLabel, { color: '#0284c7' }]}>Gift Card</Text>
                                <Text style={[styles.webPriceValue, { color: '#0284c7' }]}>-${gcAmt.toFixed(2)}</Text>
                              </View>
                            )}
                            {discAmt > 0 && (
                              <View style={styles.webPriceRow}>
                                <Text style={[styles.webPriceLabel, { color: '#34C759' }]}>Discount</Text>
                                <Text style={[styles.webPriceValue, { color: '#34C759' }]}>-${discAmt.toFixed(2)}</Text>
                              </View>
                            )}
                            <View style={styles.webTotalRow}>
                              <Text style={styles.webTotalLabel}>Total</Text>
                              <Text style={styles.webTotalValue}>${(hasReduction ? finalAmt : origPrice).toFixed(2)}</Text>
                            </View>
                          </>
                        );
                      })()}
                      
                      {selectedPackage && !isWeeklyRecurring && (() => {
                        const origPrice = getOriginalPrice();
                        const gcAmt = getGiftCardApplied();
                        const discAmt = getDiscountApplied();
                        const finalAmt = getFinalPrice();
                        const hasReduction = gcAmt > 0 || discAmt > 0;
                        return (
                          <>
                            {hasReduction && (
                              <View style={styles.webPriceRow}>
                                <Text style={styles.webPriceLabel}>Original</Text>
                                <Text style={[styles.webPriceValue, { textDecorationLine: 'line-through', opacity: 0.5 }]}>${origPrice.toFixed(2)}</Text>
                              </View>
                            )}
                            {gcAmt > 0 && (
                              <View style={styles.webPriceRow}>
                                <Text style={[styles.webPriceLabel, { color: '#0284c7' }]}>Gift Card</Text>
                                <Text style={[styles.webPriceValue, { color: '#0284c7' }]}>-${gcAmt.toFixed(2)}</Text>
                              </View>
                            )}
                            {discAmt > 0 && (
                              <View style={styles.webPriceRow}>
                                <Text style={[styles.webPriceLabel, { color: '#34C759' }]}>Discount</Text>
                                <Text style={[styles.webPriceValue, { color: '#34C759' }]}>-${discAmt.toFixed(2)}</Text>
                              </View>
                            )}
                            <View style={styles.webTotalRow}>
                              <Text style={styles.webTotalLabel}>Total</Text>
                              <Text style={styles.webTotalValue}>${finalAmt.toFixed(2)}</Text>
                            </View>
                          </>
                        );
                      })()}
                    </View>
                  </View>
                </View>
                
                {/* RIGHT COLUMN - Payment & Actions */}
                <View style={styles.webRightColumn}>
                  {/* Payment Methods */}
                  <View style={styles.webPaymentCard}>
                    <Text style={styles.webSectionTitle}>Payment Method</Text>
                    <View style={styles.webPaymentGrid}>
                      {getPaymentMethods().map((method) => (
                        <TouchableOpacity
                          key={method.id}
                          style={[
                            styles.webPaymentOption,
                            selectedPaymentMethod?.id === method.id && styles.webPaymentOptionSelected
                          ]}
                          onPress={() => handlePaymentMethodSelect(method)}
                        >
                          <Ionicons name={method.icon} size={20} color={selectedPaymentMethod?.id === method.id ? '#fff' : method.color} />
                          <Text style={[styles.webPaymentName, selectedPaymentMethod?.id === method.id && { color: '#fff' }]}>
                            {method.name}
                          </Text>
                          {selectedPaymentMethod?.id === method.id && (
                            <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} style={{ marginLeft: 'auto' }} />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  
                  {/* Notes */}
                  <View style={styles.webNotesCard}>
                    <Text style={styles.webSectionTitle}>Notes (Optional)</Text>
                    <TextInput
                      style={styles.webNotesInput}
                      placeholder="Special instructions..."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={paymentNotes}
                      onChangeText={setPaymentNotes}
                      multiline
                      numberOfLines={2}
                    />
                  </View>
                  
                  {/* Terms - Compact */}
                  <View style={styles.webTermsCard}>
                    <View style={styles.webTermsRow}>
                      <Ionicons name="shield-checkmark" size={14} color={BRAND_GREEN} />
                      <Text style={styles.webTermsText}>Secure payment • 6 month validity • Free rescheduling 24h+</Text>
                    </View>
                  </View>
                  
                  {/* Confirm Button */}
                  <TouchableOpacity
                    style={[styles.webConfirmButton, !selectedPaymentMethod && styles.webConfirmButtonDisabled]}
                    onPress={handleConfirmBooking}
                    disabled={!selectedPaymentMethod}
                  >
                    <Text style={styles.webConfirmButtonText}>
                      {selectedPaymentMethod?.id === 'paypal_link'
                        ? 'Generate PayPal Link'
                        : selectedPaymentMethod?.id === 'cash'
                          ? 'Confirm Cash Payment'
                          : selectedPaymentMethod?.id === 'pay_later'
                            ? 'Book Now, Pay Later'
                            : 'Confirm Booking'}
                    </Text>
                    <Ionicons name="checkmark" size={18} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          ) : (
            /* ========== MOBILE LAYOUT - Original ========== */
            <>
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Booking Summary */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>
                {isPackagePurchase ? 'Package Summary' : isWeeklyRecurring ? 'Weekly Schedule Summary' : 'Booking Summary'}
              </Text>
              <View style={styles.summaryContent}>
                {lessonType && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Lesson Type:</Text>
                    <Text style={styles.summaryValue}>{lessonType.name || 'Not specified'}</Text>
                  </View>
                )}
                
                {/* Weekly Recurring Schedule Info */}
                {isWeeklyRecurring && weeklySchedule && (
                  <>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Schedule:</Text>
                      <Text style={[styles.summaryValue, { color: '#0284c7' }]}>Weekly Recurring</Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Day:</Text>
                      <Text style={styles.summaryValue}>Every {weeklySchedule.dayOfWeek}</Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Time:</Text>
                      <Text style={styles.summaryValue}>{weeklySchedule.time}</Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Period:</Text>
                      <Text style={styles.summaryValue}>{weeklySchedule.startDate} to {weeklySchedule.endDate}</Text>
                    </View>
                  </>
                )}
                
                {selectedPackage && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Package:</Text>
                    <Text style={styles.summaryValue}>
                      {selectedPackage.tier || selectedCategory || 'Standard'} - {selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1} Class{(selectedPackage.classCount || selectedPackage.classes || selectedPackage.class_count || 1) > 1 ? 'es' : ''}
                    </Text>
                  </View>
                )}
                {selectedPackage && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Duration:</Text>
                    <Text style={styles.summaryValue}>{selectedPackage.duration || selectedPackage.duration_minutes || 60} min/class</Text>
                  </View>
                )}
                {(selectedSubject || lessonType) && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Subject:</Text>
                    <Text style={styles.summaryValue}>
                      {typeof selectedSubject === 'string' 
                        ? selectedSubject 
                        : (selectedSubject?.name || lessonType?.name || 'Not specified')}
                    </Text>
                  </View>
                )}
                {isPackagePurchase ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Instructor:</Text>
                    <Text style={[styles.summaryValue, { color: '#FF9500' }]}>Will be assigned</Text>
                  </View>
                ) : instructor && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Instructor:</Text>
                    <Text style={styles.summaryValue}>{instructor.name || instructor.full_name || 'Not specified'}</Text>
                  </View>
                )}
                {isPackagePurchase && preferredSchedule?.length > 0 && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Preferred Slots:</Text>
                    <Text style={styles.summaryValue}>{preferredSchedule.length} selected</Text>
                  </View>
                )}
                {selectedDate && !isPackagePurchase && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Date:</Text>
                    <Text style={styles.summaryValue}>{formatDate(selectedDate)}</Text>
                  </View>
                )}
                {selectedTime && !isPackagePurchase && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Time:</Text>
                    <Text style={styles.summaryValue}>{formatTime(selectedTime)}</Text>
                  </View>
                )}
                {studentInfo && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Student:</Text>
                    <Text style={styles.summaryValue}>{studentInfo.name || studentInfo.full_name || 'Not specified'}</Text>
                  </View>
                )}
                {!studentInfo && userInfo && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Student:</Text>
                    <Text style={styles.summaryValue}>{userInfo.name || `${userInfo.firstname} ${userInfo.lastname}` || 'Not specified'}</Text>
                  </View>
                )}
                
                {/* Discount Code Section - Admin Only */}
                {isAdminBooking && (
                  <View style={[styles.discountSection, Platform.OS === 'web' && { maxWidth: 400 }]}>
                    <View style={styles.discountHeaderRow}>
                      <Text style={styles.discountTitle}>Discount Code (Optional)</Text>
                      <TouchableOpacity onPress={openDiscountsBrowser} style={styles.browseDiscountsLink}>
                        <Ionicons name="pricetags-outline" size={14} color="#0284c7" />
                        <Text style={styles.browseDiscountsLinkText}>Browse</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.discountInputRow}>
                      <TextInput
                        style={[
                          styles.discountInput, 
                          discountInfo?.valid && styles.discountInputApplied,
                          Platform.OS === 'web' && { maxWidth: 200 }
                        ]}
                        placeholder="Enter code"
                        placeholderTextColor="#666"
                        value={discountCode}
                        onChangeText={(text) => {
                          setDiscountCode(text.toUpperCase());
                          setDiscountError('');
                          if (discountInfo) setDiscountInfo(null);
                        }}
                        editable={!discountInfo?.valid}
                        autoCapitalize="characters"
                      />
                      {discountInfo?.valid ? (
                        <TouchableOpacity 
                          style={styles.removeDiscountButton}
                          onPress={handleRemoveDiscount}
                        >
                          <Ionicons name="close-circle" size={20} color="#FF3B30" />
                          <Text style={styles.removeDiscountText}>Remove</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity 
                          style={styles.applyDiscountButton}
                          onPress={handleApplyDiscount}
                          disabled={validatingDiscount || !discountCode.trim()}
                        >
                          {validatingDiscount ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <Text style={styles.applyDiscountText}>Apply</Text>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                    {discountError ? (
                      <Text style={styles.discountError}>{discountError}</Text>
                    ) : null}
                    {discountInfo?.valid && (
                      <View style={styles.discountApplied}>
                        <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                        <Text style={styles.discountAppliedText}>
                          {discountInfo.description || `${discountInfo.discount_type === 'percentage' ? `${discountInfo.discount_value}%` : `$${discountInfo.discount_value}`} off applied!`}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
                
                {/* Pricing Summary */}
                {selectedPackage && (
                  <>
                    {discountInfo?.valid && (
                      <>
                        <View style={styles.summaryRow}>
                          <Text style={styles.summaryLabel}>Original Price:</Text>
                          <Text style={[styles.summaryValue, styles.strikethrough]}>${getOriginalPrice().toFixed(2)}</Text>
                        </View>
                        <View style={styles.summaryRow}>
                          <Text style={[styles.summaryLabel, { color: '#34C759' }]}>Discount ({discountInfo.code}):</Text>
                          <Text style={[styles.summaryValue, { color: '#34C759' }]}>-${discountInfo.discount_amount.toFixed(2)}</Text>
                        </View>
                      </>
                    )}
                    <View style={[styles.summaryRow, styles.totalRow]}>
                      <Text style={styles.totalLabel}>Total Amount:</Text>
                      <Text style={styles.totalValue}>${getFinalPrice().toFixed(2)}</Text>
                    </View>
                  </>
                )}
                {isWeeklyRecurring && !selectedPackage && (
                  <>
                    {(() => {
                      const perLesson = parseFloat(lessonType?.base_price || price || 45);
                      let numLessons = 0;
                      if (weeklySchedule?.startDate && weeklySchedule?.endDate && weeklySchedule?.dayOfWeek) {
                        const dayMap = { 'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6 };
                        const targetDay = dayMap[weeklySchedule.dayOfWeek];
                        const start = new Date(weeklySchedule.startDate + 'T00:00:00');
                        const end = new Date(weeklySchedule.endDate + 'T00:00:00');
                        const d = new Date(start);
                        while (d <= end) {
                          if (d.getDay() === targetDay) numLessons++;
                          d.setDate(d.getDate() + 1);
                        }
                      }
                      const total = perLesson * numLessons;
                      const hasDiscount = discountInfo?.valid;
                      let discountAmt = 0;
                      if (hasDiscount) {
                        if (discountInfo.discount_type === 'percentage') {
                          discountAmt = total * (parseFloat(discountInfo.discount_value) / 100);
                        } else {
                          discountAmt = parseFloat(discountInfo.discount_amount || 0);
                        }
                      }
                      const finalTotal = total - discountAmt;
                      return (
                        <>
                          <View style={[styles.summaryRow, { marginTop: 8 }]}>
                            <Text style={styles.summaryLabel}>Price per Lesson:</Text>
                            <Text style={styles.summaryValue}>${perLesson.toFixed(2)}</Text>
                          </View>
                          <View style={styles.summaryRow}>
                            <Text style={styles.summaryLabel}>Number of Lessons:</Text>
                            <Text style={styles.summaryValue}>{numLessons}</Text>
                          </View>
                          {hasDiscount && (
                            <>
                              <View style={styles.summaryRow}>
                                <Text style={styles.summaryLabel}>Subtotal:</Text>
                                <Text style={[styles.summaryValue, { textDecorationLine: 'line-through', color: 'rgba(255,255,255,0.5)' }]}>${total.toFixed(2)}</Text>
                              </View>
                              <View style={styles.summaryRow}>
                                <Text style={[styles.summaryLabel, { color: '#34C759' }]}>Discount ({discountInfo.code}):</Text>
                                <Text style={[styles.summaryValue, { color: '#34C759' }]}>-${discountAmt.toFixed(2)}</Text>
                              </View>
                            </>
                          )}
                          <View style={[styles.summaryRow, styles.totalRow]}>
                            <Text style={styles.totalLabel}>Total:</Text>
                            <Text style={styles.totalValue}>${(hasDiscount ? finalTotal : total).toFixed(2)}</Text>
                          </View>
                        </>
                      );
                    })()}
                  </>
                )}
              </View>
            </View>

            {/* Payment Methods */}
            <View style={styles.paymentMethodsCard}>
              <Text style={styles.cardTitle}>Select Payment Method</Text>
              <View style={styles.paymentMethodsGrid}>
                {getPaymentMethods().map((method) => (
                  <TouchableOpacity
                    key={method.id}
                    style={[
                      styles.paymentMethodOptionCompact,
                      selectedPaymentMethod?.id === method.id && styles.selectedPaymentMethodCompact
                    ]}
                    onPress={() => handlePaymentMethodSelect(method)}
                    activeOpacity={0.95}
                  >
                    <View style={styles.methodIconCompact}>
                      <Ionicons name={method.icon} size={22} color={method.color} />
                    </View>
                    <Text style={styles.methodNameCompact}>{method.name}</Text>
                    <Text style={styles.methodDescriptionCompact}>{method.description}</Text>
                    {selectedPaymentMethod?.id === method.id && (
                      <View style={styles.methodCheckmark}>
                        <Ionicons name="checkmark-circle" size={20} color={BRAND_GREEN} />
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* PayPal Payment Info */}
            {selectedPaymentMethod?.id === 'paypal' && (
              <View style={styles.cardFormCard}>
                <View style={styles.paypalHeader}>
                  <Ionicons name="logo-paypal" size={40} color="#0070BA" />
                  <Text style={styles.paypalTitle}>Pay with PayPal</Text>
                </View>
                
                {showPaypalVerifyButton ? (
                  // Show verify button after PayPal window opened
                  <View>
                    <View style={styles.paypalPendingBox}>
                      <Ionicons name="time-outline" size={32} color={BRAND_ORANGE} />
                      <Text style={styles.paypalPendingTitle}>Complete Payment in PayPal</Text>
                      <Text style={styles.paypalPendingText}>
                        A PayPal window has opened. Please complete your payment there, then click the button below to verify.
                      </Text>
                    </View>
                    
                    <TouchableOpacity
                      style={styles.verifyPaypalButton}
                      onPress={() => capturePayPalPayment(paypalOrderId)}
                    >
                      <Ionicons name="checkmark-circle" size={24} color="#fff" />
                      <Text style={styles.verifyPaypalButtonText}>I've Completed Payment - Verify Now</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      style={styles.cancelPaypalButton}
                      onPress={() => {
                        setShowPaypalVerifyButton(false);
                        setPaypalOrderId(null);
                        AsyncStorage.removeItem('pending_paypal_order');
                      }}
                    >
                      <Text style={styles.cancelPaypalButtonText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  // Show normal PayPal info
                  <>
                    <Text style={styles.paypalDescription}>
                      You will be redirected to PayPal to complete your payment securely. 
                      After payment, you'll return to this app automatically.
                    </Text>

                    <View style={styles.paypalBenefits}>
                      <View style={styles.paypalBenefitItem}>
                        <Ionicons name="shield-checkmark" size={20} color={BRAND_GREEN} />
                        <Text style={styles.paypalBenefitText}>Buyer Protection</Text>
                      </View>
                      <View style={styles.paypalBenefitItem}>
                        <Ionicons name="lock-closed" size={20} color={BRAND_GREEN} />
                        <Text style={styles.paypalBenefitText}>Secure Payment</Text>
                      </View>
                      <View style={styles.paypalBenefitItem}>
                        <Ionicons name="flash" size={20} color={BRAND_GREEN} />
                        <Text style={styles.paypalBenefitText}>Fast Checkout</Text>
                      </View>
                    </View>

                    <View style={styles.cardSecurityInfo}>
                      <Ionicons name="information-circle" size={16} color="#0070BA" />
                      <Text style={styles.securityText}>Click "Confirm Payment" to proceed to PayPal</Text>
                    </View>
                  </>
                )}
              </View>
            )}

            {/* Payment Notes */}
            <View style={styles.notesCard}>
              <Text style={styles.cardTitle}>Additional Notes (Optional)</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="Add any special instructions or notes..."
                placeholderTextColor="rgba(255, 255, 255, 0.6)"
                value={paymentNotes}
                onChangeText={setPaymentNotes}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            {/* Payment Terms */}
            <View style={styles.termsCard}>
              <Text style={styles.termsTitle}>Payment Terms & Conditions</Text>
              <View style={styles.termItem}>
                <Ionicons name="shield-checkmark" size={16} color={BRAND_GREEN} />
                <Text style={styles.termText}>
                  Secure payment processing with industry-standard encryption
                </Text>
              </View>
              <View style={styles.termItem}>
                <Ionicons name="calendar" size={16} color={BRAND_GREEN} />
                <Text style={styles.termText}>
                  Classes must be used within 6 months of purchase
                </Text>
              </View>
              <View style={styles.termItem}>
                <Ionicons name="refresh" size={16} color={BRAND_GREEN} />
                <Text style={styles.termText}>
                  Free rescheduling up to 24 hours before class time
                </Text>
              </View>
              <View style={styles.termItem}>
                <Ionicons name="arrow-back" size={16} color={BRAND_GREEN} />
                <Text style={styles.termText}>
                  Full refund available within 24 hours of first booking
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Confirm Button */}
          <View style={styles.confirmContainer}>
            <TouchableOpacity
              style={[
                styles.confirmButton,
                !selectedPaymentMethod && styles.disabledButton
              ]}
              onPress={handleConfirmBooking}
              disabled={!selectedPaymentMethod}
            >
              <Text style={styles.confirmButtonText}>
                {selectedPaymentMethod?.id === 'paypal' 
                  ? `Pay $${selectedPackage?.price?.toFixed(2) || parseFloat(lessonType?.base_price || price || 0).toFixed(2)} with PayPal`
                  : selectedPaymentMethod?.id === 'paypal_link'
                    ? (isWeeklyRecurring ? `Generate PayPal Link for Weekly Lessons` : `Generate PayPal Link`)
                    : isAdminBooking 
                      ? (isWeeklyRecurring ? `Confirm Weekly Lessons` : `Confirm Booking • Cash Payment Accepted`)
                      : `Reserve Booking • Pay Later`}
              </Text>
              <Ionicons name="checkmark" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
            </>
          )}

          {/* Confirmation Modal */}
          <Modal
            visible={showConfirmationModal}
            transparent={true}
            animationType="fade"
            onRequestClose={() => !isProcessing && setShowConfirmationModal(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                {isProcessing ? (
                  <>
                    <View style={styles.loadingContainer}>
                      <Text style={styles.loadingText}>
                        {selectedPaymentMethod?.id === 'paypal_link' 
                          ? 'Creating bookings and generating PayPal link...' 
                          : 'Processing your booking...'}
                      </Text>
                    </View>
                  </>
                ) : (
                  <>
                    <Ionicons 
                      name={selectedPaymentMethod?.id === 'paypal' || selectedPaymentMethod?.id === 'paypal_link' ? 'logo-paypal' : 'cash-outline'} 
                      size={48} 
                      color={selectedPaymentMethod?.id === 'paypal' || selectedPaymentMethod?.id === 'paypal_link' ? '#0070BA' : ACCENT_CYAN} 
                    />
                    <Text style={styles.modalTitle}>
                      {selectedPaymentMethod?.id === 'paypal' 
                        ? 'Complete PayPal Payment' 
                        : selectedPaymentMethod?.id === 'paypal_link'
                          ? 'Generate PayPal Link'
                          : 'Reserve Your Booking'}
                    </Text>
                    <Text style={styles.modalText}>
                      {isWeeklyRecurring 
                        ? selectedPaymentMethod?.id === 'paypal_link'
                          ? `You're about to schedule weekly ${lessonType?.name || 'lessons'} lessons every ${weeklySchedule?.dayOfWeek} at ${weeklySchedule?.time}. A PayPal payment link will be generated to send to the student.`
                          : `You're about to schedule weekly ${lessonType?.name || 'lessons'} lessons every ${weeklySchedule?.dayOfWeek} at ${weeklySchedule?.time}.`
                        : selectedPaymentMethod?.id === 'paypal' 
                          ? `You're about to pay $${selectedPackage?.price?.toFixed(2) || '0.00'} for a ${selectedPackage?.tier?.toLowerCase() || 'standard'} package using PayPal.`
                          : selectedPaymentMethod?.id === 'paypal_link'
                            ? `A PayPal payment link will be generated for $${selectedPackage?.price?.toFixed(2) || parseFloat(lessonType?.base_price || price || 0).toFixed(2)} to send to the student.`
                            : `You're about to reserve a ${selectedPackage?.tier?.toLowerCase() || 'standard'} package. Payment of $${selectedPackage?.price?.toFixed(2) || '0.00'} can be completed later online or with cash at your lesson.`
                      }
                    </Text>
                    <Text style={styles.modalSubtext}>
                      {selectedPaymentMethod?.id === 'paypal' 
                        ? 'Your lesson will be immediately confirmed upon PayPal payment.'
                        : selectedPaymentMethod?.id === 'paypal_link'
                          ? 'You can share the link via SMS, Email, WhatsApp, or show QR code.'
                          : 'Your booking will be confirmed with payment due before the lesson starts.'
                      }
                    </Text>
                    <View style={styles.modalButtons}>
                      <TouchableOpacity
                        style={styles.modalCancelButton}
                        onPress={() => setShowConfirmationModal(false)}
                      >
                        <Text style={styles.modalCancelText}>Review Again</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.modalConfirmButton}
                        onPress={processBooking}
                      >
                        <Text style={styles.modalConfirmText}>
                          {selectedPaymentMethod?.id === 'paypal' 
                            ? 'Pay with PayPal' 
                            : selectedPaymentMethod?.id === 'paypal_link'
                              ? 'Generate Link'
                              : 'Reserve Booking'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            </View>
          </Modal>

          {/* PayPal Verification Modal - Shows on web when user needs to verify payment */}
          {Platform.OS === 'web' && (
            <Modal
              visible={showPaypalVerifyButton}
              transparent={true}
              animationType="fade"
              onRequestClose={() => {}}
            >
              <View style={styles.paypalVerifyModalOverlay}>
                <View style={styles.paypalVerifyModalContent}>
                  <View style={styles.paypalVerifyIconContainer}>
                    <Ionicons name="logo-paypal" size={50} color="#0070BA" />
                  </View>
                  
                  <Text style={styles.paypalVerifyModalTitle}>Complete Your Payment</Text>
                  
                  <View style={styles.paypalVerifySteps}>
                    <View style={styles.paypalVerifyStep}>
                      <View style={styles.paypalVerifyStepNumber}>
                        <Text style={styles.paypalVerifyStepNumberText}>1</Text>
                      </View>
                      <Text style={styles.paypalVerifyStepText}>Complete payment in the PayPal window</Text>
                    </View>
                    <View style={styles.paypalVerifyStep}>
                      <View style={styles.paypalVerifyStepNumber}>
                        <Text style={styles.paypalVerifyStepNumberText}>2</Text>
                      </View>
                      <Text style={styles.paypalVerifyStepText}>See "Payment Approved" confirmation</Text>
                    </View>
                    <View style={styles.paypalVerifyStep}>
                      <View style={[styles.paypalVerifyStepNumber, { backgroundColor: BRAND_GREEN }]}>
                        <Text style={styles.paypalVerifyStepNumberText}>3</Text>
                      </View>
                      <Text style={styles.paypalVerifyStepText}>Click the button below to verify</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.paypalVerifyModalButton}
                    onPress={() => capturePayPalPayment(paypalOrderId)}
                  >
                    <Ionicons name="checkmark-circle" size={24} color="#fff" />
                    <Text style={styles.paypalVerifyModalButtonText}>I've Completed Payment - Verify Now</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={styles.paypalVerifyModalCancelButton}
                    onPress={() => {
                      setShowPaypalVerifyButton(false);
                      setPaypalOrderId(null);
                      AsyncStorage.removeItem('pending_paypal_order');
                    }}
                  >
                    <Text style={styles.paypalVerifyModalCancelText}>Cancel Payment</Text>
                  </TouchableOpacity>

                  <Text style={styles.paypalVerifyModalHint}>
                    Don't see the PayPal window? Check if it was blocked by your popup blocker.
                  </Text>
                </View>
              </View>
            </Modal>
          )}

          {/* PayPal Link Modal - Shows QR code and sharing options for admin */}
          <Modal
            visible={showPaypalLinkModal}
            animationType="slide"
            transparent={true}
            onRequestClose={closePaypalLinkModal}
          >
            <View style={styles.paypalLinkModalOverlay}>
              <View style={styles.paypalLinkModalContent}>
                <View style={styles.paypalLinkModalHeader}>
                  <Text style={styles.paypalLinkModalTitle}>📲 PayPal Payment Link</Text>
                  <TouchableOpacity onPress={closePaypalLinkModal}>
                    <Ionicons name="close" size={24} color="#0284c7" />
                  </TouchableOpacity>
                </View>

                <ScrollView style={styles.paypalLinkModalBody}>
                  {paypalLinkData && (
                    <>
                      {/* Booking Details */}
                      <View style={styles.paypalLinkBookingInfo}>
                        <Text style={styles.paypalLinkBookingTitle}>
                          {paypalLinkData.lesson_info || paypalLinkData.lesson_type || 'Private Lesson'}
                        </Text>
                        {paypalLinkData.lessons_created ? (
                          <Text style={styles.paypalLinkBookingDetail}>
                            📅 {paypalLinkData.lessons_created} lessons scheduled
                          </Text>
                        ) : (
                          <Text style={styles.paypalLinkBookingDetail}>
                            📅 {paypalLinkData.lesson_date} at {paypalLinkData.lesson_time}
                          </Text>
                        )}
                        <Text style={styles.paypalLinkBookingDetail}>
                          👤 {paypalLinkData.student_name || studentInfo?.name || `${userInfo?.firstname || ''} ${userInfo?.lastname || ''}`}
                        </Text>
                        <Text style={styles.paypalLinkBookingAmount}>
                          💵 ${parseFloat(paypalLinkData.amount || 0).toFixed(2)}
                        </Text>
                      </View>

                      {/* Warning: Instructor needs to be assigned later */}
                      {paypalLinkData.needsInstructorAssignment && (
                        <View style={{
                          backgroundColor: '#FFF3CD',
                          borderColor: '#FFD93D',
                          borderWidth: 1,
                          borderRadius: 8,
                          padding: 12,
                          marginTop: 10,
                          marginBottom: 5,
                        }}>
                          <Text style={{ color: '#856404', fontSize: 14, fontWeight: 'bold', marginBottom: 4 }}>
                            ⚠️ Instructor Assignment Required
                          </Text>
                          <Text style={{ color: '#856404', fontSize: 12, lineHeight: 18 }}>
                            No instructor was assigned to these lessons due to availability conflicts. 
                            After payment is complete, go to "Assign Instructors" in the Admin Dashboard 
                            to assign an available instructor for each lesson.
                          </Text>
                        </View>
                      )}

                      {/* QR Code Section */}
                      <View style={styles.qrCodeSection}>
                        <Text style={styles.qrCodeTitle}>
                          📱 Scan to Pay (Student On-Site)
                        </Text>
                        <View style={styles.qrCodeContainer}>
                          {/* Use QR Code API - Image component works on web and native */}
                          {paypalLinkData.payment_link && (
                            <Image
                              source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLinkData.payment_link)}` }}
                              style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 10 }}
                              resizeMode="contain"
                            />
                          )}
                        </View>
                        <Text style={styles.qrCodeHint}>
                          Student can scan this QR code with their phone camera
                        </Text>
                      </View>

                      {/* Copy Link Section */}
                      <View style={styles.copyLinkSection}>
                        <Text style={styles.copyLinkTitle}>
                          🔗 Or Copy Payment Link
                        </Text>
                        <View style={styles.linkContainer}>
                          <Text style={styles.linkText} numberOfLines={2}>
                            {paypalLinkData.payment_link}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.copyButton, linkCopied && styles.copyButtonCopied]}
                          onPress={copyPaymentLink}
                        >
                          <Ionicons 
                            name={linkCopied ? "checkmark-circle" : "copy-outline"} 
                            size={20} 
                            color="#fff" 
                          />
                          <Text style={styles.copyButtonText}>
                            {linkCopied ? 'Copied!' : 'Copy Link'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Share Options */}
                      <View style={styles.shareSection}>
                        <Text style={styles.shareSectionTitle}>
                          📤 Send Link to Student
                        </Text>
                        <View style={styles.shareButtonsContainer}>
                          <TouchableOpacity 
                            style={[styles.shareButton, { backgroundColor: '#25D366' }]}
                            onPress={shareViaWhatsApp}
                          >
                            <Ionicons name="logo-whatsapp" size={24} color="#fff" />
                            <Text style={styles.shareButtonText}>WhatsApp</Text>
                          </TouchableOpacity>

                          <TouchableOpacity 
                            style={[styles.shareButton, { backgroundColor: '#34B7F1' }]}
                            onPress={shareViaSMS}
                          >
                            <Ionicons name="chatbubble-outline" size={24} color="#fff" />
                            <Text style={styles.shareButtonText}>SMS</Text>
                          </TouchableOpacity>

                          <TouchableOpacity 
                            style={[styles.shareButton, { backgroundColor: '#EA4335' }]}
                            onPress={shareViaEmail}
                          >
                            <Ionicons name="mail-outline" size={24} color="#fff" />
                            <Text style={styles.shareButtonText}>Email</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Check Payment Status */}
                      <TouchableOpacity
                        style={styles.checkStatusButton}
                        onPress={checkPaymentStatus}
                      >
                        <Ionicons name="refresh-outline" size={20} color="#0284c7" />
                        <Text style={styles.checkStatusText}>Check Payment Status</Text>
                      </TouchableOpacity>

                      {/* Expiry Notice */}
                      <Text style={styles.expiryNotice}>
                        ⏰ This link expires in {paypalLinkData.expires_in || '24 hours'}
                      </Text>
                    </>
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>
          
          {/* Success Modal for Web - Custom UI instead of browser alert */}
          <Modal
            visible={showSuccessModal}
            animationType="fade"
            transparent={true}
            onRequestClose={() => {
              setShowSuccessModal(false);
              if (successModalData.navigateTo) {
                navigation.navigate(successModalData.navigateTo, successModalData.navigateParams);
              }
            }}
          >
            <View style={{
              flex: 1,
              backgroundColor: 'rgba(0, 0, 0, 0.6)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 20,
            }}>
              <View style={{
                backgroundColor: '#ffffff',
                borderRadius: 20,
                padding: 0,
                width: '100%',
                maxWidth: 450,
                overflow: 'hidden',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.25,
                shadowRadius: 20,
                elevation: 10,
              }}>
                {/* Success Header */}
                <LinearGradient
                  colors={['#22c55e', '#16a34a']}
                  style={{
                    paddingVertical: 30,
                    paddingHorizontal: 24,
                    alignItems: 'center',
                  }}
                >
                  <View style={{
                    width: 70,
                    height: 70,
                    borderRadius: 35,
                    backgroundColor: 'rgba(255, 255, 255, 0.25)',
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}>
                    <Ionicons name="checkmark-circle" size={50} color="#ffffff" />
                  </View>
                  <Text style={{
                    fontSize: 22,
                    fontWeight: '700',
                    color: '#ffffff',
                    textAlign: 'center',
                  }}>
                    {successModalData.title || 'Booking Confirmed!'}
                  </Text>
                </LinearGradient>
                
                {/* Message Body */}
                <View style={{ padding: 24 }}>
                  <Text style={{
                    fontSize: 15,
                    color: '#334155',
                    lineHeight: 24,
                    textAlign: 'center',
                    whiteSpace: 'pre-line',
                  }}>
                    {successModalData.message}
                  </Text>
                </View>
                
                {/* Action Button */}
                <View style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
                  <TouchableOpacity
                    style={{
                      backgroundColor: '#0284c7',
                      paddingVertical: 16,
                      borderRadius: 12,
                      alignItems: 'center',
                      flexDirection: 'row',
                      justifyContent: 'center',
                    }}
                    onPress={() => {
                      setShowSuccessModal(false);
                      if (successModalData.navigateTo) {
                        navigation.navigate(successModalData.navigateTo, successModalData.navigateParams);
                      }
                    }}
                  >
                    <Text style={{
                      color: '#ffffff',
                      fontSize: 16,
                      fontWeight: '700',
                      marginRight: 8,
                    }}>
                      Continue
                    </Text>
                    <Ionicons name="arrow-forward" size={20} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* Available Discounts Modal (Admin) */}
          <Modal
            visible={showDiscountsModal}
            transparent
            animationType="fade"
            onRequestClose={() => setShowDiscountsModal(false)}
          >
            <View style={styles.discountsModalOverlay}>
              <View style={styles.discountsModalCard}>
                <LinearGradient
                  colors={['#0284c7', '#0369a1']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.discountsModalHeader}
                >
                  <View style={styles.discountsModalHeaderLeft}>
                    <View style={styles.discountsModalHeaderIcon}>
                      <Ionicons name="pricetags" size={20} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.discountsModalTitle}>Available Discounts</Text>
                      <Text style={styles.discountsModalSubtitle}>Tap a code to apply</Text>
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => setShowDiscountsModal(false)} style={styles.discountsModalClose}>
                    <Ionicons name="close" size={20} color="#fff" />
                  </TouchableOpacity>
                </LinearGradient>

                <ScrollView style={styles.discountsModalBody} contentContainerStyle={{ padding: 16 }}>
                  {loadingDiscounts && (
                    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                      <ActivityIndicator size="large" color="#0284c7" />
                      <Text style={{ marginTop: 12, color: '#64748b', fontSize: 13 }}>Loading discounts...</Text>
                    </View>
                  )}
                  {!loadingDiscounts && discountsError ? (
                    <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                      <Ionicons name="alert-circle" size={36} color="#dc2626" />
                      <Text style={{ marginTop: 8, color: '#dc2626', fontSize: 13 }}>{discountsError}</Text>
                    </View>
                  ) : null}
                  {!loadingDiscounts && !discountsError && availableDiscounts.length === 0 && (
                    <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                      <Ionicons name="pricetag-outline" size={36} color="#94a3b8" />
                      <Text style={{ marginTop: 8, color: '#64748b', fontSize: 13 }}>No active discounts available</Text>
                    </View>
                  )}
                  {!loadingDiscounts && availableDiscounts.map((d) => {
                    const isPercent = d.discount_type === 'percentage';
                    const valueLabel = isPercent ? `${parseFloat(d.discount_value).toFixed(0)}%` : `$${parseFloat(d.discount_value).toFixed(2)}`;
                    const validUntil = d.valid_until ? new Date(d.valid_until).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
                    return (
                      <TouchableOpacity
                        key={d.discount_id}
                        style={styles.discountCard}
                        onPress={() => pickDiscount(d)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.discountCardLeft}>
                          <Text style={styles.discountCardValue}>{valueLabel}</Text>
                          <Text style={styles.discountCardValueLabel}>OFF</Text>
                        </View>
                        <View style={styles.discountCardDivider} />
                        <View style={styles.discountCardBody}>
                          <Text style={styles.discountCardCode}>{d.code}</Text>
                          {d.description ? (
                            <Text style={styles.discountCardDesc} numberOfLines={2}>{d.description}</Text>
                          ) : null}
                          <View style={styles.discountCardMetaRow}>
                            {validUntil && (
                              <View style={styles.discountChip}>
                                <Ionicons name="calendar-outline" size={10} color="#475569" />
                                <Text style={styles.discountChipText}>Until {validUntil}</Text>
                              </View>
                            )}
                            {d.applies_to && d.applies_to !== 'all' && (
                              <View style={styles.discountChip}>
                                <Ionicons name="cube-outline" size={10} color="#475569" />
                                <Text style={styles.discountChipText}>{String(d.applies_to).replace('_', ' ')}</Text>
                              </View>
                            )}
                            {d.min_purchase_amount && parseFloat(d.min_purchase_amount) > 0 && (
                              <View style={styles.discountChip}>
                                <Ionicons name="cash-outline" size={10} color="#475569" />
                                <Text style={styles.discountChipText}>Min ${parseFloat(d.min_purchase_amount).toFixed(0)}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                        <View style={styles.discountCardApply}>
                          <Ionicons name="arrow-forward-circle" size={26} color="#0284c7" />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  // ========== WEB-SPECIFIC STYLES ==========
  webContainer: {
    flexDirection: 'row',
    gap: 32,
    maxWidth: 1120,
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  webLeftColumn: {
    flex: 1,
    minWidth: 320,
  },
  webRightColumn: {
    width: 380,
    flexShrink: 0,
  },
  webSummaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    paddingVertical: 36,
    paddingHorizontal: 40,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  webSectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 3,
    fontFamily: Platform.OS === 'web' ? 'Georgia, "Times New Roman", serif' : undefined,
  },
  webSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 20,
    marginBottom: 24,
    borderTopWidth: 1,
    borderTopColor: '#0284c7',
    paddingTop: 24,
  },
  webSummaryItem: {
    width: '50%',
    paddingVertical: 14,
    paddingRight: 16,
    backgroundColor: 'transparent',
    borderRadius: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  webSummaryLabel: {
    fontSize: 10,
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontWeight: '600',
    marginBottom: 8,
  },
  webSummaryValue: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  webDiscountSection: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 24,
    marginBottom: 24,
  },
  webDiscountLabel: {
    fontSize: 10,
    color: '#0f172a',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontWeight: '700',
  },
  webDiscountRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  webDiscountInput: {
    flex: 1,
    maxWidth: 220,
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  webDiscountInputApplied: {
    backgroundColor: '#f0fdf4',
    borderColor: '#7AC143',
  },
  webDiscountApplyBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 4,
  },
  webDiscountApplyText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  webDiscountRemoveBtn: {
    padding: 8,
  },
  webDiscountError: {
    color: '#dc2626',
    fontSize: 11,
    marginTop: 8,
    fontStyle: 'italic',
  },
  webDiscountSuccess: {
    color: '#16a34a',
    fontSize: 11,
    marginTop: 8,
    fontWeight: '600',
  },
  webDiscountHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  webDiscountBrowseLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: '#e0f2fe',
  },
  webDiscountBrowseLinkText: {
    color: '#0284c7',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  discountHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  browseDiscountsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#e0f2fe',
  },
  browseDiscountsLinkText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '700',
  },
  // Available Discounts Modal
  discountsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  discountsModalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  discountsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  discountsModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  discountsModalHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountsModalTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  discountsModalSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },
  discountsModalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountsModalBody: {
    flexGrow: 0,
  },
  discountCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  discountCardLeft: {
    width: 84,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  discountCardValue: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  discountCardValueLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 2,
  },
  discountCardDivider: {
    width: 0,
    borderLeftWidth: 1,
    borderLeftColor: '#e2e8f0',
    borderStyle: 'dashed',
  },
  discountCardBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  discountCardCode: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 1,
  },
  discountCardDesc: {
    marginTop: 3,
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  discountCardMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  discountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  discountChipText: {
    fontSize: 10,
    color: '#475569',
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  discountCardApply: {
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPricingSection: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 24,
  },
  webPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  webPriceLabel: {
    fontSize: 13,
    color: '#64748b',
    letterSpacing: 0.3,
  },
  webPriceValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  webTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 20,
    marginTop: 14,
    borderTopWidth: 2,
    borderTopColor: '#0f172a',
  },
  webTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textTransform: 'uppercase',
    letterSpacing: 3,
  },
  webTotalValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#0284c7',
    letterSpacing: -0.5,
    fontFamily: Platform.OS === 'web' ? 'Georgia, "Times New Roman", serif' : undefined,
  },
  webPaymentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 28,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  webPaymentGrid: {
    gap: 10,
    marginTop: 16,
  },
  webPaymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  webPaymentOptionSelected: {
    backgroundColor: '#f0fdf4',
    borderColor: '#7AC143',
    borderWidth: 1.5,
  },
  webPaymentName: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  webNotesCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 28,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  webNotesInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 4,
    padding: 14,
    color: '#0f172a',
    fontSize: 13,
    minHeight: 70,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 16,
  },
  webTermsCard: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    marginBottom: 20,
    borderWidth: 0,
  },
  webTermsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  webTermsText: {
    fontSize: 11,
    color: '#64748b',
    flex: 1,
    fontStyle: 'italic',
  },
  webConfirmButton: {
    backgroundColor: '#7AC143',
    borderRadius: 4,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  webConfirmButtonDisabled: {
    backgroundColor: '#cbd5e1',
  },
  webConfirmButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
  
  // ========== MOBILE/ORIGINAL STYLES ==========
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
    marginBottom: 16,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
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
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  summaryCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 16,
  },
  summaryContent: {
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    marginLeft: 12,
  },
  totalRow: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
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
  // Discount code styles
  discountSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  discountTitle: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '600',
    marginBottom: 10,
  },
  discountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  discountInput: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  discountInputApplied: {
    backgroundColor: 'rgba(52, 199, 89, 0.2)',
    borderColor: '#34C759',
  },
  applyDiscountButton: {
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    minWidth: 70,
    alignItems: 'center',
  },
  applyDiscountText: {
    color: '#000',
    fontWeight: '700',
    fontSize: 14,
  },
  removeDiscountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  removeDiscountText: {
    color: '#FF3B30',
    fontWeight: '600',
    fontSize: 13,
  },
  discountError: {
    color: '#FF3B30',
    fontSize: 12,
    marginTop: 6,
  },
  discountApplied: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 6,
  },
  discountAppliedText: {
    color: '#34C759',
    fontSize: 13,
    fontWeight: '600',
  },
  strikethrough: {
    textDecorationLine: 'line-through',
    color: '#94a3b8',
  },
  paymentMethodsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  paymentMethodsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  paymentMethodOptionCompact: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    position: 'relative',
  },
  selectedPaymentMethodCompact: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.15)',
  },
  methodIconCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  methodNameCompact: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 4,
  },
  methodDescriptionCompact: {
    fontSize: 10,
    color: '#64748b',
    textAlign: 'center',
  },
  methodCheckmark: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 16,
  },
  paymentMethodOption: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  selectedPaymentMethod: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.2)',
  },
  methodHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  methodIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  methodInfo: {
    flex: 1,
  },
  methodName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
  },
  methodDescription: {
    fontSize: 13,
    color: '#64748b',
  },
  methodDetails: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 16,
    fontStyle: 'italic',
  },
  notesCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  notesInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
    padding: 12,
    color: '#0f172a',
    fontSize: 14,
    minHeight: 80,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  termsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  termsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  termItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  termText: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 8,
    flex: 1,
    lineHeight: 18,
  },
  confirmContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  confirmButton: {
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
  disabledButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  confirmButtonText: {
    color: '#fff',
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
    maxWidth: 320,
    width: '100%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  modalText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  modalSubtext: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 24,
    fontStyle: 'italic',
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
    color: '#333',
    fontWeight: '600',
    fontSize: 14,
  },
  modalConfirmButton: {
    flex: 1,
    backgroundColor: BRAND_GREEN,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalConfirmText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '600',
    marginTop: 16,
  },
  // Card Form Styles
  cardFormCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  cardInputContainer: {
    marginBottom: 16,
  },
  cardRowContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  inputLabel: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  cardInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#0f172a',
    fontSize: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  cardSecurityInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  securityText: {
    color: '#64748b',
    fontSize: 12,
    marginLeft: 6,
  },
  // PayPal Styles
  paypalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  paypalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 10,
  },
  paypalDescription: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  paypalBenefits: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  paypalBenefitItem: {
    alignItems: 'center',
  },
  paypalBenefitText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 6,
  },
  // PayPal verify button styles (for web)
  paypalPendingBox: {
    backgroundColor: 'rgba(255, 140, 66, 0.15)',
    borderWidth: 1,
    borderColor: '#FF8C42',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  paypalPendingTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FF8C42',
    marginTop: 12,
    marginBottom: 8,
  },
  paypalPendingText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
  },
  verifyPaypalButton: {
    backgroundColor: '#7AC143',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  verifyPaypalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  cancelPaypalButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelPaypalButtonText: {
    color: '#475569',
    fontSize: 14,
  },
  // PayPal Verification Modal Styles (Web)
  paypalVerifyModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  paypalVerifyModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 32,
    maxWidth: 450,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  paypalVerifyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(0, 112, 186, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  paypalVerifyModalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 24,
    textAlign: 'center',
  },
  paypalVerifySteps: {
    width: '100%',
    marginBottom: 28,
  },
  paypalVerifyStep: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  paypalVerifyStepNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0070BA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  paypalVerifyStepNumberText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  paypalVerifyStepText: {
    flex: 1,
    fontSize: 15,
    color: '#475569',
  },
  paypalVerifyModalButton: {
    backgroundColor: '#7AC143',
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginBottom: 16,
  },
  paypalVerifyModalButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    marginLeft: 10,
  },
  paypalVerifyModalCancelButton: {
    paddingVertical: 12,
  },
  paypalVerifyModalCancelText: {
    color: '#475569',
    fontSize: 14,
  },
  paypalVerifyModalHint: {
    marginTop: 20,
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  // PayPal Link Modal Styles (Admin flow)
  paypalLinkModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  paypalLinkModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
  },
  paypalLinkModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.2)',
  },
  paypalLinkModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
  },
  paypalLinkModalBody: {
    padding: 20,
  },
  paypalLinkBookingInfo: {
    backgroundColor: 'rgba(0, 212, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  paypalLinkBookingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  paypalLinkBookingDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  paypalLinkBookingAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
    marginTop: 8,
  },
  qrCodeSection: {
    alignItems: 'center',
    marginBottom: 20,
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  qrCodeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 16,
  },
  qrCodeContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
  },
  qrCodeHint: {
    fontSize: 12,
    color: '#475569',
    marginTop: 12,
    textAlign: 'center',
  },
  copyLinkSection: {
    marginBottom: 20,
  },
  copyLinkTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 10,
  },
  linkContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  linkText: {
    fontSize: 12,
    color: '#0284c7',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 8,
    paddingVertical: 12,
    gap: 8,
  },
  copyButtonCopied: {
    backgroundColor: '#4CAF50',
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  shareSection: {
    marginBottom: 20,
  },
  shareSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
  },
  shareButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  shareButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 6,
  },
  shareButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  checkStatusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
    marginBottom: 16,
  },
  checkStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0284c7',
  },
  expiryNotice: {
    fontSize: 12,
    color: '#FF9800',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
});

export default PaymentScreen;
