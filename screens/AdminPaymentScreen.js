import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Platform,
  Linking,
  Image,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AllBookingsCard from '../components/AllBookingsCard';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import * as Clipboard from 'expo-clipboard';
import SystemSettings from '../utils/SystemSettings';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const AdminPaymentScreen = ({ navigation }) => {
  const { width: screenWidth } = useWindowDimensions();
  const isMobile = screenWidth < 600;
  
  const [activeTab, setActiveTab] = useState('payment'); // 'payment' or 'refund'
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState('lesson_date'); // default sort by date
  const [sortDirection, setSortDirection] = useState('desc'); // 'asc' or 'desc'
  
  // Payment tab states
  const [pendingBookings, setPendingBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [showGiftCardInput, setShowGiftCardInput] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [applyingGiftCard, setApplyingGiftCard] = useState(false);
  const [appliedGiftCard, setAppliedGiftCard] = useState(null); // { code, amount } once applied to selectedBooking
  
  // Refund tab states
  const [paidBookings, setPaidBookings] = useState([]);
  const [loadingPaid, setLoadingPaid] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [selectedRefundBooking, setSelectedRefundBooking] = useState(null);
  const [processingRefund, setProcessingRefund] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  
  // Refunded (history) tab states
  const [refundedBookings, setRefundedBookings] = useState([]);
  const [loadingRefunded, setLoadingRefunded] = useState(false);
  
  // PayPal Link states
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLinkData, setPaypalLinkData] = useState(null);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  
  // Package refund warning modal states
  const [showPackageWarningModal, setShowPackageWarningModal] = useState(false);
  const [packageWarningData, setPackageWarningData] = useState(null);
  const [checkingPackage, setCheckingPackage] = useState(false);

  // Payment Invoice entry point — admin-only, and only when the
  // 'payment_invoices' feature flag is enabled
  const [isAdmin, setIsAdmin] = useState(false);
  const [paymentInvoicesEnabled, setPaymentInvoicesEnabled] = useState(true);

  useEffect(() => {
    loadPendingBookings();
    loadPaidBookings();
    loadRefundedBookings();
    SystemSettings.isAdmin().then(setIsAdmin);
    isFeatureEnabled('payment_invoices').then(setPaymentInvoicesEnabled);
  }, []);

  // Each loader fetches the existing private-lesson list AND the new,
  // fully-isolated group-lesson payment list (GET /admin/group-lessons/payments/...,
  // which reads only group_lesson_package_purchases — never private_lesson_bookings),
  // then merges them so this one screen can show both formats side by side.
  // Private rows are tagged 'private' here; group rows already arrive tagged
  // 'group' from _select_group_lesson_payments so every row can be told apart
  // without guessing from its shape (drives the Type column + branched actions).
  const loadPendingBookings = async () => {
    try {
      setLoading(true);
      const [privateRes, groupRes, campRes, tournamentRes] = await Promise.all([
        fetch(buildApiUrl('/admin/bookings/pending-payment')),
        authFetch('/admin/group-lessons/payments/pending'),
        authFetch('/admin/summer-camps/payments/pending'),
        authFetch('/admin/tournaments/payments/pending'),
      ]);
      const privateBookings = privateRes.ok ? ((await privateRes.json()).bookings || []) : [];
      const groupPurchases = groupRes.ok ? ((await groupRes.json()).purchases || []) : [];
      let campPurchases = [];
      if (campRes.ok) {
        campPurchases = (await campRes.json()).purchases || [];
      } else {
        const errBody = await campRes.text().catch(() => String(campRes.status));
        console.error('[PaymentMgmt] camp pending HTTP', campRes.status, errBody);
      }
      let tournamentPurchases = [];
      if (tournamentRes.ok) {
        tournamentPurchases = (await tournamentRes.json()).purchases || [];
      } else {
        const errBody = await tournamentRes.text().catch(() => String(tournamentRes.status));
        console.error('[PaymentMgmt] tournament pending HTTP', tournamentRes.status, errBody);
      }
      if (!privateRes.ok) WebCompatibleAlert.alert('Error', 'Failed to load pending bookings');
      setPendingBookings([
        ...privateBookings.map((b) => ({ ...b, lesson_format: 'private' })),
        ...groupPurchases,
        ...campPurchases,
        ...tournamentPurchases,
      ]);
    } catch (error) {
      console.error('Error loading pending bookings:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const loadPaidBookings = async () => {
    try {
      setLoadingPaid(true);
      const [privateRes, groupRes, campRes, tournamentRes] = await Promise.all([
        fetch(buildApiUrl('/admin/bookings/paid')),
        authFetch('/admin/group-lessons/payments/paid'),
        authFetch('/admin/summer-camps/payments/paid'),
        authFetch('/admin/tournaments/payments/paid'),
      ]);
      const privateBookings = privateRes.ok ? ((await privateRes.json()).bookings || []) : [];
      const groupPurchases = groupRes.ok ? ((await groupRes.json()).purchases || []) : [];
      let campPurchases = [];
      if (campRes.ok) {
        campPurchases = (await campRes.json()).purchases || [];
      } else {
        const errBody = await campRes.text().catch(() => String(campRes.status));
        console.error('[PaymentMgmt] camp paid HTTP', campRes.status, errBody);
      }
      let tournamentPurchases = [];
      if (tournamentRes.ok) {
        tournamentPurchases = (await tournamentRes.json()).purchases || [];
      } else {
        const errBody = await tournamentRes.text().catch(() => String(tournamentRes.status));
        console.error('[PaymentMgmt] tournament paid HTTP', tournamentRes.status, errBody);
      }
      if (!privateRes.ok) console.error('Failed to load paid bookings');
      setPaidBookings([
        ...privateBookings.map((b) => ({ ...b, lesson_format: 'private' })),
        ...groupPurchases,
        ...campPurchases,
        ...tournamentPurchases,
      ]);
    } catch (error) {
      console.error('Error loading paid bookings:', error);
    } finally {
      setLoadingPaid(false);
    }
  };

  const loadRefundedBookings = async () => {
    try {
      setLoadingRefunded(true);
      const [privateRes, groupRes, campRes, tournamentRes] = await Promise.all([
        fetch(buildApiUrl('/admin/bookings/refunded')),
        authFetch('/admin/group-lessons/payments/refunded'),
        authFetch('/admin/summer-camps/payments/refunded'),
        authFetch('/admin/tournaments/payments/refunded'),
      ]);
      const privateBookings = privateRes.ok ? ((await privateRes.json()).bookings || []) : [];
      const groupPurchases = groupRes.ok ? ((await groupRes.json()).purchases || []) : [];
      let campPurchases = [];
      if (campRes.ok) {
        campPurchases = (await campRes.json()).purchases || [];
      } else {
        const errBody = await campRes.text().catch(() => String(campRes.status));
        console.error('[PaymentMgmt] camp refunded HTTP', campRes.status, errBody);
      }
      let tournamentPurchases = [];
      if (tournamentRes.ok) {
        tournamentPurchases = (await tournamentRes.json()).purchases || [];
      } else {
        const errBody = await tournamentRes.text().catch(() => String(tournamentRes.status));
        console.error('[PaymentMgmt] tournament refunded HTTP', tournamentRes.status, errBody);
      }
      if (!privateRes.ok) console.error('Failed to load refunded bookings');
      setRefundedBookings([
        ...privateBookings.map((b) => ({ ...b, lesson_format: 'private' })),
        ...groupPurchases,
        ...campPurchases,
        ...tournamentPurchases,
      ]);
    } catch (error) {
      console.error('Error loading refunded bookings:', error);
    } finally {
      setLoadingRefunded(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadPendingBookings(), loadPaidBookings(), loadRefundedBookings()]);
    setRefreshing(false);
  };

  const handleRefundPress = async (booking) => {
    // Package check only applies to private weekly bookings
    if (booking.lesson_format === 'camp' || booking.lesson_format === 'group' || booking.lesson_format === 'tournament') {
      proceedToRefundModal(booking);
      return;
    }
    // First, check if this is a weekly booking with a package (multiple bookings with same transaction ID)
    if (booking.booking_type === 'weekly' && booking.paypal_transaction_id) {
      setCheckingPackage(true);
      try {
        // Check for related bookings with same transaction ID
        const response = await fetch(buildApiUrl(`/admin/booking/${booking.booking_id}/related-package`));
        const data = await response.json();
        
        if (response.ok && data.related_bookings && data.related_bookings.length > 1) {
          // This is part of a package (more than 1 booking with same transaction ID) - show warning modal
          setPackageWarningData({
            booking: booking,
            relatedBookings: data.related_bookings,
            totalPackageAmount: data.total_amount,
            refundAmount: booking.price
          });
          setShowPackageWarningModal(true);
          setCheckingPackage(false);
          return;
        }
      } catch (error) {
        console.error('Error checking related bookings:', error);
        // Continue with normal refund flow if check fails
      }
      setCheckingPackage(false);
    }
    
    // Normal refund flow - check if the lesson date is in the past
    proceedToRefundModal(booking);
  };
  
  // Proceed to show the refund modal (after package warning if needed)
  const proceedToRefundModal = (booking) => {
    const lessonDate = new Date(booking.lesson_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    lessonDate.setHours(0, 0, 0, 0);
    
    if (lessonDate < today) {
      WebCompatibleAlert.alert(
        '⚠️ Past Lesson',
        `This lesson was scheduled for ${formatDate(booking.lesson_date)} and may have already taken place.\n\nAre you sure you want to proceed with the refund?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Yes, Continue', 
            onPress: () => {
              setSelectedRefundBooking(booking);
              setRefundReason('');
              setShowRefundModal(true);
            }
          }
        ]
      );
    } else {
      setSelectedRefundBooking(booking);
      setRefundReason('');
      setShowRefundModal(true);
    }
  };

  const processRefund = async () => {
    if (!selectedRefundBooking) return;
    const isGroup = selectedRefundBooking.lesson_format === 'group';
    const isCamp = selectedRefundBooking.lesson_format === 'camp';
    const isTournament = selectedRefundBooking.lesson_format === 'tournament';

    setProcessingRefund(true);
    try {
      const options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: refundReason || 'Refund processed by admin'
        }),
      };
      const response = isCamp
        ? await authFetch(`/admin/summer-camps/purchases/${selectedRefundBooking.purchase_id}/refund`, options)
        : isGroup
          ? await authFetch(`/admin/group-lessons/purchases/${selectedRefundBooking.purchase_id}/refund`, options)
          : isTournament
            ? await authFetch(`/admin/tournaments/registrations/${selectedRefundBooking.participant_id}/refund`, options)
            : await fetch(buildApiUrl(`/admin/booking/${selectedRefundBooking.booking_id}/refund`), options);

      const result = await response.json();

      if (response.ok && result.success) {
        // Both refund endpoints return paypal_refund_id/refund_method, so this
        // branch reads identically for private and group purchases.
        const refundMethod = result.refund_method || selectedRefundBooking.payment_method;
        let method;
        if (result.paypal_refund_id) {
          method = 'PayPal refund issued automatically';
        } else if (refundMethod === 'cash') {
          method = 'Marked as refunded — please return cash to student';
        } else if (refundMethod === 'card') {
          method = 'Marked as refunded — please process card refund on terminal';
        } else {
          method = 'Marked as refunded';
        }
        let message = `${method} for $${parseFloat(selectedRefundBooking.price || 0).toFixed(2)}`;
        if (result.gift_card_credit) {
          message += `\n\nA replacement gift card (${result.gift_card_credit.code}) for $${parseFloat(result.gift_card_credit.amount || 0).toFixed(2)} was issued and emailed to the family.`;
        } else if (result.gift_card_credit_error) {
          message += `\n\n⚠️ ${result.gift_card_credit_error}`;
        }
        WebCompatibleAlert.alert('Refund Processed ✅', message);
        setShowRefundModal(false);
        setSelectedRefundBooking(null);
        loadPaidBookings();
        loadPendingBookings();
        loadRefundedBookings();
      } else {
        WebCompatibleAlert.alert('Refund Failed', result.error || result.detail || 'Could not process refund');
      }
    } catch (error) {
      console.error('Error processing refund:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const handlePaymentPress = (booking) => {
    setSelectedBooking(booking);
    setShowGiftCardInput(false);
    setGiftCardCode('');
    setAppliedGiftCard(null);
    setShowPaymentModal(true);
  };

  // Amount actually owed after any gift card applied this session is
  // deducted — Cash/PayPal/Card below all collect this reduced amount,
  // not the original price.
  const amountDue = selectedBooking
    ? Math.max(0, parseFloat(selectedBooking.price || 0) - (appliedGiftCard?.amount || 0))
    : 0;

  // Applies a gift card as a balance reduction (partial or full) — does NOT
  // require full coverage. If it fully covers the price the backend marks
  // the booking/purchase paid immediately and we close the modal; otherwise
  // it just shrinks amountDue so the admin can collect the remainder via
  // whichever Cash/PayPal/Card option they pick next.
  const processGiftCardPayment = async () => {
    if (!selectedBooking || !giftCardCode.trim()) return;
    const isGroup = selectedBooking.lesson_format === 'group';
    const isCamp = selectedBooking.lesson_format === 'camp';
    const isTournament = selectedBooking.lesson_format === 'tournament';
    const code = giftCardCode.trim().toUpperCase();

    if (isCamp) {
      WebCompatibleAlert.alert('Not Supported', 'Gift cards for camp purchases must be applied at the time of enrollment.');
      return;
    }
    if (isTournament) {
      WebCompatibleAlert.alert('Not Supported', 'Gift cards are not currently supported for tournament registrations.');
      return;
    }

    setApplyingGiftCard(true);
    try {
      const options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gift_card_code: code }),
      };
      const response = isGroup
        ? await authFetch(`/admin/group-lessons/purchases/${selectedBooking.purchase_id}/redeem-gift-card`, options)
        : await fetch(buildApiUrl(`/private-lesson-bookings/${selectedBooking.booking_id}/redeem-gift-card`), options);

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to apply gift card');
      }

      const deducted = parseFloat(data.deducted_amount || 0);
      setAppliedGiftCard({ code, amount: deducted });
      setShowGiftCardInput(false);
      setGiftCardCode('');

      if (data.payment_status === 'paid') {
        WebCompatibleAlert.alert('Success', `Fully paid with gift card ${code}`);
        setShowPaymentModal(false);
        setSelectedBooking(null);
        setAppliedGiftCard(null);
        loadPendingBookings();
      } else {
        WebCompatibleAlert.alert(
          'Gift Card Applied',
          `$${deducted.toFixed(2)} applied from gift card ${code}. $${parseFloat(data.remaining_due || 0).toFixed(2)} still due — choose a payment method below to collect the remainder.`
        );
      }
    } catch (error) {
      console.error('Error applying gift card:', error);
      WebCompatibleAlert.alert('Error', error.message || 'Failed to apply gift card');
    } finally {
      setApplyingGiftCard(false);
    }
  };

  const processPayment = async (paymentMethod) => {
    if (!selectedBooking) return;
    const isGroup = selectedBooking.lesson_format === 'group';
    const isCamp = selectedBooking.lesson_format === 'camp';
    const isTournament = selectedBooking.lesson_format === 'tournament';

    setProcessingPayment(true);
    try {
      const options = {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_status: 'paid',
          payment_method: paymentMethod
        }),
      };
      const response = isCamp
        ? await authFetch(`/admin/summer-camps/purchases/${selectedBooking.purchase_id}/payment`, options)
        : isGroup
          ? await authFetch(`/admin/group-lessons/purchases/${selectedBooking.purchase_id}/payment`, options)
          : isTournament
            ? await authFetch(`/admin/tournaments/registrations/${selectedBooking.participant_id}/payment`, options)
            : await fetch(buildApiUrl(`/admin/booking/${selectedBooking.booking_id}/payment`), options);

      if (response.ok) {
        WebCompatibleAlert.alert('Success', `Payment recorded as ${paymentMethod}`);
        setShowPaymentModal(false);
        setSelectedBooking(null);
        setAppliedGiftCard(null);
        loadPendingBookings();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update payment');
      }
    } catch (error) {
      console.error('Error processing payment:', error);
      WebCompatibleAlert.alert('Error', 'Failed to process payment');
    } finally {
      setProcessingPayment(false);
    }
  };

  const generatePaypalLink = async () => {
    if (!selectedBooking) return;
    const isGroup = selectedBooking.lesson_format === 'group';
    const isCamp = selectedBooking.lesson_format === 'camp';
    const isTournament = selectedBooking.lesson_format === 'tournament';

    setGeneratingPaypalLink(true);
    setLinkCopied(false);

    try {
      const options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isGroup || isCamp || isTournament ? {} : { booking_id: selectedBooking.booking_id })
      };
      const response = isCamp
        ? await authFetch(`/admin/summer-camps/purchases/${selectedBooking.purchase_id}/generate-paypal-link`, options)
        : isGroup
          ? await authFetch(`/admin/group-lessons/purchases/${selectedBooking.purchase_id}/generate-paypal-link`, options)
          : isTournament
            ? await authFetch(`/admin/tournaments/registrations/${selectedBooking.participant_id}/generate-paypal-link`, options)
            : await fetch(buildApiUrl('/admin/paypal/generate-payment-link'), options);

      const data = await response.json();

      if (response.ok && data.success) {
        setPaypalLinkData({ ...data, lesson_format: selectedBooking.lesson_format });
        setShowPaymentModal(false);
        setShowPaypalLinkModal(true);
        setAppliedGiftCard(null);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate PayPal link');
      }
    } catch (error) {
      console.error('Error generating PayPal link:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  const copyPaymentLink = async () => {
    if (!paypalLinkData?.payment_link) return;
    
    try {
      await Clipboard.setStringAsync(paypalLinkData.payment_link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch (error) {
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

  const shareViaWhatsApp = () => {
    if (!paypalLinkData) return;
    const message = encodeURIComponent(
      `*SJIC Lab Payment Request*\n\n` +
      `📚 ${paypalLinkData.lesson_type}\n` +
      `📅 ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `💵 Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click to pay via PayPal:\n${paypalLinkData.payment_link}`
    );
    Linking.openURL(`https://wa.me/?text=${message}`);
  };

  const shareViaSMS = () => {
    if (!paypalLinkData) return;
    const message = encodeURIComponent(
      `SJIC Lab Payment: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)} for ${paypalLinkData.lesson_type}. ` +
      `Pay here: ${paypalLinkData.payment_link}`
    );
    const smsUrl = Platform.OS === 'ios' ? `sms:&body=${message}` : `sms:?body=${message}`;
    Linking.openURL(smsUrl);
  };

  const shareViaEmail = () => {
    if (!paypalLinkData) return;
    const subject = encodeURIComponent(`Payment Link for Your SJIC Lab Lesson`);
    const body = encodeURIComponent(
      `Hello ${paypalLinkData.student_name},\n\n` +
      `Please complete your payment for:\n` +
      `${paypalLinkData.lesson_type}\n` +
      `Date: ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click here to pay securely via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `Thank you!\nSJIC Lab Team`
    );
    Linking.openURL(`mailto:?subject=${subject}&body=${body}`);
  };

  const checkPaymentStatus = async () => {
    const isGroup = paypalLinkData?.lesson_format === 'group';
    const isCamp = paypalLinkData?.lesson_format === 'camp';
    const isTournament = paypalLinkData?.lesson_format === 'tournament';
    const id = isTournament ? paypalLinkData?.participant_id : (isGroup || isCamp) ? paypalLinkData?.purchase_id : paypalLinkData?.booking_id;
    if (!id) return;

    try {
      const response = isCamp
        ? await authFetch(`/admin/summer-camps/purchases/${id}/check-payment`)
        : isGroup
          ? await authFetch(`/admin/group-lessons/purchases/${id}/check-payment`)
          : isTournament
            ? await authFetch(`/admin/tournaments/registrations/${id}/check-payment`)
            : await fetch(buildApiUrl(`/admin/paypal/check-payment/${id}`));
      const data = await response.json();

      if (response.ok && data.success) {
        if ((data.payment_status || '').toLowerCase() === 'paid') {
          WebCompatibleAlert.alert('Payment Received! ✅', 'The student has completed their PayPal payment.');
          setShowPaypalLinkModal(false);
          setPaypalLinkData(null);
          loadPendingBookings();
          loadPaidBookings();
        } else {
          WebCompatibleAlert.alert('Payment Pending', 'The student has not completed payment yet.');
        }
      }
    } catch (error) {
      console.error('Error checking payment status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    }
  };

  const formatDate = (dateStr) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr || 'N/A';
    }
  };

  const formatTime = (timeStr) => {
    try {
      const [hours, minutes] = timeStr.split(':');
      const date = new Date();
      date.setHours(parseInt(hours), parseInt(minutes));
      return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    } catch {
      return timeStr || 'N/A';
    }
  };

  // Modal detail line: private bookings show their single lesson date/time;
  // group purchases show the recurring class schedule plus the learner's
  // enrollment date (no single lesson_date exists for a multi-week class).
  const formatScheduleLine = (item) => {
    if (item.lesson_format === 'camp') {
      const time = item.start_time ? ` at ${formatTime(item.start_time)}` : '';
      return `Week of ${formatDate(item.start_date)}${time}`;
    }
    if (item.lesson_format === 'group') {
      const schedule = item.day_of_week ? `${item.day_of_week}s at ${formatTime(item.start_time)}` : 'Schedule TBD';
      return `${schedule} · Enrolled ${formatDate(item.enrolled_at)}`;
    }
    if (item.lesson_format === 'tournament') {
      const time = item.start_time ? ` at ${formatTime(item.start_time)}` : '';
      return `${formatDate(item.start_date)}${time}`;
    }
    return `${formatDate(item.lesson_date)} at ${formatTime(item.lesson_time)}`;
  };

  const filterBookings = (bookings) => {
    if (!searchQuery.trim()) return bookings;
    const q = searchQuery.toLowerCase();
    return bookings.filter(b =>
      (b.student_name || '').toLowerCase().includes(q) ||
      (b.parent_name || '').toLowerCase().includes(q) ||
      (b.dependent_name || '').toLowerCase().includes(q) ||
      (b.instructor_name || '').toLowerCase().includes(q) ||
      (b.lesson_type_name || b.subject || b.class_name || '').toLowerCase().includes(q) ||
      (b.lesson_date || b.start_date || '').includes(q) ||
      (b.lesson_format === 'group' && 'group'.includes(q)) ||
      (b.lesson_format === 'camp' && ('camp'.includes(q) || 'summer'.includes(q))) ||
      (b.lesson_format === 'tournament' && ('tournament'.includes(q) || 'tnt'.includes(q))) ||
      (b.lesson_format === 'private' && 'private'.includes(q))
    );
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Normalizes "when did this row actually happen" across all four booking
  // shapes for sorting — private bookings, group purchases, camp purchases,
  // and tournament registrations each expose the transaction timestamp
  // under a different field name (or several, in fallback order).
  const getActivityTimestamp = (item) => {
    if (item.lesson_format === 'tournament') return item.registered_at || '';
    if (item.lesson_format === 'group') return item.purchased_at || item.enrolled_at || item.created_at || '';
    if (item.lesson_format === 'camp') return item.created_at || '';
    return item.created_at || item.lesson_date || '';
  };

  const sortBookings = (bookings) => {
    return [...bookings].sort((a, b) => {
      let valA, valB;
      switch (sortField) {
        case 'student_name':
          valA = (a.student_name || '').toLowerCase();
          valB = (b.student_name || '').toLowerCase();
          break;
        case 'lesson_type_name':
          valA = (a.lesson_type_name || a.subject || a.class_name || '').toLowerCase();
          valB = (b.lesson_type_name || b.subject || b.class_name || '').toLowerCase();
          break;
        case 'lesson_format':
          valA = (a.lesson_format || 'private').toLowerCase();
          valB = (b.lesson_format || 'private').toLowerCase();
          break;
        case 'lesson_date':
          // "Date" sorts by when the row itself happened (registration/
          // purchase/booking timestamp), not the event's own date — event
          // dates are shared by many rows (every registrant of the same
          // tournament/class/camp week has the identical start_date), so
          // sorting by event date doesn't actually order rows by recency,
          // which is what "most recent on top" needs.
          valA = getActivityTimestamp(a);
          valB = getActivityTimestamp(b);
          break;
        case 'lesson_time':
          valA = a.lesson_time || a.start_time || '';
          valB = b.lesson_time || b.start_time || '';
          break;
        case 'payment_method':
          valA = (a.payment_method || '').toLowerCase();
          valB = (b.payment_method || '').toLowerCase();
          break;
        case 'price':
          valA = parseFloat(a.price || 0);
          valB = parseFloat(b.price || 0);
          return sortDirection === 'asc' ? valA - valB : valB - valA;
        default:
          valA = '';
          valB = '';
      }
      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  };

  const getRowKey = (item) => {
    if (item.lesson_format === 'group') return `group_${item.purchase_id}`;
    if (item.lesson_format === 'camp') return `camp_${item.purchase_id}`;
    if (item.lesson_format === 'tournament') return `tournament_${item.participant_id}`;
    return `private_${item.booking_id}`;
  };

  const filteredPending = sortBookings(filterBookings(pendingBookings));
  const filteredPaid = sortBookings(filterBookings(paidBookings));
  const filteredRefunded = sortBookings(filterBookings(refundedBookings));

  const SortArrow = ({ field }) => {
    if (sortField !== field) {
      return <Ionicons name="swap-vertical" size={12} color="rgba(2, 132, 199, 0.35)" style={{ marginLeft: 3 }} />;
    }
    return (
      <Ionicons
        name={sortDirection === 'asc' ? 'caret-up' : 'caret-down'}
        size={12}
        color={ACCENT_CYAN}
        style={{ marginLeft: 3 }}
      />
    );
  };

  const SortableHeader = ({ field, label, flex, textAlign }) => (
    <TouchableOpacity
      style={[styles.sortableHeader, { flex }]}
      onPress={() => handleSort(field)}
      activeOpacity={0.7}
    >
      <Text style={[
        styles.tableHeaderText,
        textAlign && { textAlign },
        sortField === field && { color: '#0f172a' }
      ]}>{label}</Text>
      <SortArrow field={field} />
    </TouchableOpacity>
  );

  const renderTableHeader = (isRefund) => (
    <View style={styles.tableHeader}>
      <SortableHeader field="student_name" label="Student" flex={isMobile ? 2 : 1.8} />
      <SortableHeader field="lesson_type_name" label="Subject" flex={isMobile ? 1 : 1.3} />
      <SortableHeader field="lesson_format" label="Type" flex={isMobile ? 0.8 : 0.9} textAlign="center" />
      <SortableHeader field="lesson_date" label="Date" flex={1.5} />
      {!isMobile && <SortableHeader field="lesson_time" label="Time" flex={1} />}
      {!isMobile && isRefund && <SortableHeader field="payment_method" label="Method" flex={1} />}
      <SortableHeader field="price" label="Price" flex={isMobile ? 0.6 : 0.8} textAlign="right" />
      <Text style={[styles.tableHeaderText, { flex: isMobile ? 0.8 : 1.2, textAlign: 'center' }]}>Action</Text>
    </View>
  );

  const TypeBadge = ({ item }) => {
    const isCamp = item.lesson_format === 'camp';
    const isGroup = item.lesson_format === 'group';
    const isTournament = item.lesson_format === 'tournament';
    const badgeStyle = isCamp ? styles.typeBadgeCamp : isGroup ? styles.typeBadgeGroup : isTournament ? styles.typeBadgeTournament : styles.typeBadgePrivate;
    const textStyle = isCamp ? styles.typeBadgeTextCamp : isGroup ? styles.typeBadgeTextGroup : isTournament ? styles.typeBadgeTextTournament : styles.typeBadgeTextPrivate;
    const label = isCamp ? 'CMP' : isGroup ? 'GRP' : isTournament ? 'TNT' : 'PVT';
    return (
      <View style={{ flex: isMobile ? 0.8 : 0.9, alignItems: 'center' }}>
        <View style={[styles.typeBadge, badgeStyle]}>
          <Text style={[styles.typeBadgeText, textStyle]} numberOfLines={1}>{label}</Text>
        </View>
      </View>
    );
  };

  // Group purchases don't have a single lesson_date/lesson_time — they're tied
  // to a recurring weekly class. Per the agreed design, show the class's
  // recurring schedule as the primary line and the learner's enrollment date
  // (enrolled_at) as a sub-line, mirroring the Student cell's sub-line pattern.
  const DAY_ABBR = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };

  const ScheduleCell = ({ item }) => {
    if (item.lesson_format === 'camp') {
      return (
        <View style={{ flex: 1.5 }}>
          <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>
            {formatDate(item.start_date)}
          </Text>
          <Text style={styles.tableCellSub} numberOfLines={1}>
            {item.season_name || 'Summer Camp'}
          </Text>
        </View>
      );
    }
    if (item.lesson_format === 'group') {
      const dayAbbr = item.day_of_week ? (DAY_ABBR[item.day_of_week] || item.day_of_week.slice(0, 3)) : '-';
      return (
        <View style={{ flex: 1.5 }}>
          <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>
            {item.day_of_week ? dayAbbr : '-'}
          </Text>
          <Text style={styles.tableCellSub} numberOfLines={1}>
            {formatDate(item.enrolled_at)}
          </Text>
        </View>
      );
    }
    if (item.lesson_format === 'tournament') {
      return (
        <View style={{ flex: 1.5 }}>
          <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>
            {formatDate(item.start_date)}
          </Text>
          <Text style={styles.tableCellSub} numberOfLines={1}>
            {item.section || 'Tournament'}
          </Text>
        </View>
      );
    }
    return (
      <Text style={[styles.tableCell, { flex: 1.5 }, isMobile && { fontSize: 12 }]} numberOfLines={1}>
        {formatDate(item.lesson_date)}
      </Text>
    );
  };

  const renderBookingRow = ({ item, index }) => (
    <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
      <View style={{ flex: isMobile ? 2 : 1.8 }}>
        <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>{item.student_name || '-'}</Text>
        <Text style={styles.tableCellSub} numberOfLines={1}>
          {item.lesson_format === 'tournament'
            ? `USCF: ${item.uscf_id || 'N/A'}`
            : item.dependent_id && item.parent_name ? `Parent: ${item.parent_name}` : (item.instructor_name || 'No instructor')}
        </Text>
      </View>
      <Text style={[styles.tableCell, { flex: isMobile ? 1 : 1.3 }, isMobile && { fontSize: 12 }]} numberOfLines={1}>
        {item.lesson_type_name || item.subject || item.class_name || '-'}
      </Text>
      <TypeBadge item={item} />
      <ScheduleCell item={item} />
      {!isMobile && (
        <Text style={[styles.tableCell, { flex: 1 }]} numberOfLines={1}>
          {formatTime((item.lesson_format === 'group' || item.lesson_format === 'camp' || item.lesson_format === 'tournament') ? item.start_time : item.lesson_time)}
        </Text>
      )}
      <Text style={[styles.tableCell, { flex: isMobile ? 0.6 : 0.8, textAlign: 'right', color: ACCENT_CYAN }, isMobile && { fontSize: 12 }]}>
        ${parseFloat(item.price || 0).toFixed(0)}
      </Text>
      <View style={{ flex: isMobile ? 0.8 : 1.2, alignItems: 'center' }}>
        <TouchableOpacity
          style={[styles.payButton, isMobile && { paddingHorizontal: 6, paddingVertical: 6 }]}
          onPress={() => handlePaymentPress(item)}
        >
          <Ionicons name="card" size={isMobile ? 14 : 16} color="#fff" />
          {!isMobile && <Text style={styles.payButtonText}>Process Payment</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderRefundRow = ({ item, index }) => (
    <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
      <View style={{ flex: isMobile ? 2 : 1.8 }}>
        <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>{item.student_name || '-'}</Text>
        <Text style={styles.tableCellSub} numberOfLines={1}>
          {item.lesson_format === 'tournament'
            ? `USCF: ${item.uscf_id || 'N/A'}`
            : item.dependent_id && item.parent_name ? `Parent: ${item.parent_name}` : (item.instructor_name || 'No instructor')}
        </Text>
      </View>
      <Text style={[styles.tableCell, { flex: isMobile ? 1 : 1.3 }, isMobile && { fontSize: 12 }]} numberOfLines={1}>
        {item.lesson_type_name || item.subject || item.class_name || '-'}
      </Text>
      <TypeBadge item={item} />
      <ScheduleCell item={item} />
      {!isMobile && (
        <Text style={[styles.tableCell, { flex: 1 }]} numberOfLines={1}>
          {formatTime((item.lesson_format === 'group' || item.lesson_format === 'camp' || item.lesson_format === 'tournament') ? item.start_time : item.lesson_time)}
        </Text>
      )}
      {!isMobile && (
        <Text style={[styles.tableCell, { flex: 1, textTransform: 'capitalize' }]} numberOfLines={1}>
          {item.payment_method || 'Other'}
        </Text>
      )}
      <Text style={[styles.tableCell, { flex: isMobile ? 0.6 : 0.8, textAlign: 'right', color: BRAND_GREEN }, isMobile && { fontSize: 12 }]}>
        ${parseFloat(item.price || 0).toFixed(2)}
      </Text>
      <View style={{ flex: isMobile ? 0.8 : 1.2, alignItems: 'center' }}>
        <TouchableOpacity
          style={[styles.refundButton, isMobile && { paddingHorizontal: 6, paddingVertical: 6 }]}
          onPress={() => handleRefundPress(item)}
          disabled={checkingPackage}
        >
          {checkingPackage ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="return-down-back" size={isMobile ? 14 : 16} color="#fff" />
              {!isMobile && <Text style={styles.refundButtonText}>Refund</Text>}
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderRefundedRow = ({ item, index }) => (
    <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
      <View style={{ flex: isMobile ? 2 : 1.8 }}>
        <Text style={[styles.tableCell, isMobile && { fontSize: 12 }]} numberOfLines={1}>{item.student_name || '-'}</Text>
        <Text style={styles.tableCellSub} numberOfLines={1}>
          {item.lesson_format === 'tournament'
            ? `USCF: ${item.uscf_id || 'N/A'}`
            : item.dependent_id && item.parent_name ? `Parent: ${item.parent_name}` : (item.instructor_name || 'No instructor')}
        </Text>
      </View>
      <Text style={[styles.tableCell, { flex: isMobile ? 1 : 1.3 }, isMobile && { fontSize: 12 }]} numberOfLines={1}>
        {item.lesson_type_name || item.subject || item.class_name || '-'}
      </Text>
      <TypeBadge item={item} />
      <ScheduleCell item={item} />
      {!isMobile && (
        <Text style={[styles.tableCell, { flex: 1 }]} numberOfLines={1}>
          {formatTime((item.lesson_format === 'group' || item.lesson_format === 'camp' || item.lesson_format === 'tournament') ? item.start_time : item.lesson_time)}
        </Text>
      )}
      {!isMobile && (
        <Text style={[styles.tableCell, { flex: 1, textTransform: 'capitalize' }]} numberOfLines={1}>
          {item.payment_method || 'Other'}
        </Text>
      )}
      <Text style={[styles.tableCell, { flex: isMobile ? 0.6 : 0.8, textAlign: 'right', color: '#FF6B6B', textDecorationLine: 'line-through' }, isMobile && { fontSize: 12 }]}>
        ${parseFloat(item.price || 0).toFixed(2)}
      </Text>
      <View style={{ flex: isMobile ? 0.8 : 1.2, alignItems: 'center' }}>
        <View style={[styles.refundedBadge, isMobile && { paddingHorizontal: 4, paddingVertical: 2 }]}>
          <Ionicons name="checkmark-circle" size={isMobile ? 12 : 14} color="#FF6B6B" />
          {!isMobile && <Text style={styles.refundedBadgeText}>Refunded</Text>}
        </View>
      </View>
    </View>
  );

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="card" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Payment Management</Text>
          </View>
          <View style={styles.headerRight}>
            <AllBookingsCard navigation={navigation} />
            {isAdmin && paymentInvoicesEnabled && (
              <TouchableOpacity
                style={styles.paymentInvoiceButton}
                onPress={() => navigation.navigate('PaymentInvoice')}
                activeOpacity={0.7}
              >
                <Ionicons name="receipt" size={18} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.paymentInvoiceButtonText}>Payment Invoice</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.refreshButton} onPress={onRefresh}>
              <Ionicons name="refresh" size={20} color="#0f172a" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'payment' && styles.activeTab]}
            onPress={() => { setActiveTab('payment'); setSearchQuery(''); }}
          >
            <Ionicons name="card-outline" size={18} color={activeTab === 'payment' ? '#0f172a' : '#475569'} />
            <Text style={[styles.tabText, activeTab === 'payment' && styles.activeTabText]}>
              {isMobile ? `Pay (${pendingBookings.length})` : `Process Payment (${pendingBookings.length})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'refund' && styles.activeRefundTab]}
            onPress={() => { setActiveTab('refund'); setSearchQuery(''); }}
          >
            <Ionicons name="return-down-back-outline" size={18} color={activeTab === 'refund' ? '#fff' : '#475569'} />
            <Text style={[styles.tabText, activeTab === 'refund' && styles.activeRefundTabText]}>
              {isMobile ? `Refund (${paidBookings.length})` : `Process Refund (${paidBookings.length})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'refunded' && styles.activeRefundedTab]}
            onPress={() => { setActiveTab('refunded'); setSearchQuery(''); }}
          >
            <Ionicons name="receipt-outline" size={18} color={activeTab === 'refunded' ? '#fff' : '#475569'} />
            <Text style={[styles.tabText, activeTab === 'refunded' && styles.activeRefundedTabText]}>
              {isMobile ? `History (${refundedBookings.length})` : `Refunded (${refundedBookings.length})`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color="#475569" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by student, instructor, subject, date..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#475569" />
            </TouchableOpacity>
          )}
        </View>

        {/* Stats */}
        {activeTab === 'payment' && (
          <View style={styles.statsBar}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredPending.length}</Text>
              <Text style={styles.statLabel}>Pending Payments</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                ${filteredPending.reduce((sum, b) => sum + parseFloat(b.price || 0), 0).toFixed(0)}
              </Text>
              <Text style={styles.statLabel}>Total Outstanding</Text>
            </View>
          </View>
        )}
        {activeTab === 'refund' && (
          <View style={[styles.statsBar, { backgroundColor: 'rgba(255, 99, 71, 0.1)' }]}>
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: '#FF6B6B' }]}>{filteredPaid.length}</Text>
              <Text style={styles.statLabel}>Paid Bookings</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: BRAND_GREEN }]}>
                ${filteredPaid.reduce((sum, b) => sum + parseFloat(b.price || 0), 0).toFixed(0)}
              </Text>
              <Text style={styles.statLabel}>Total Paid</Text>
            </View>
          </View>
        )}
        {activeTab === 'refunded' && (
          <View style={[styles.statsBar, { backgroundColor: 'rgba(156, 39, 176, 0.1)' }]}>
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: '#CE93D8' }]}>{filteredRefunded.length}</Text>
              <Text style={styles.statLabel}>Refunded Lessons</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: '#FF6B6B' }]}>
                ${filteredRefunded.reduce((sum, b) => sum + parseFloat(b.price || 0), 0).toFixed(0)}
              </Text>
              <Text style={styles.statLabel}>Total Refunded</Text>
            </View>
          </View>
        )}

        {/* Payment Tab Content */}
        {activeTab === 'payment' && (
          <>
            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.loadingText}>Loading pending payments...</Text>
              </View>
            ) : filteredPending.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="checkmark-circle" size={64} color={BRAND_GREEN} />
                <Text style={styles.emptyTitle}>{searchQuery ? 'No Results' : 'All Caught Up!'}</Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery ? `No pending payments matching "${searchQuery}"` : 'No pending payments at this time.'}
                </Text>
              </View>
            ) : (
              <View style={styles.tableContainer}>
                {renderTableHeader(false)}
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />
                  }
                >
                  {filteredPending.map((item, index) => (
                    <View key={getRowKey(item)}>{renderBookingRow({ item, index })}</View>
                  ))}
                </ScrollView>
              </View>
            )}
          </>
        )}

        {/* Refund Tab Content */}
        {activeTab === 'refund' && (
          <>
            {loadingPaid ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.loadingText}>Loading paid bookings...</Text>
              </View>
            ) : filteredPaid.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="receipt-outline" size={64} color="rgba(255,255,255,0.3)" />
                <Text style={styles.emptyTitle}>{searchQuery ? 'No Results' : 'No Paid Bookings'}</Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery ? `No paid bookings matching "${searchQuery}"` : 'No paid bookings available for refund.'}
                </Text>
              </View>
            ) : (
              <View style={styles.tableContainer}>
                {renderTableHeader(true)}
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />
                  }
                >
                  {filteredPaid.map((item, index) => (
                    <View key={getRowKey(item)}>{renderRefundRow({ item, index })}</View>
                  ))}
                </ScrollView>
              </View>
            )}
          </>
        )}

        {/* Refunded History Tab Content */}
        {activeTab === 'refunded' && (
          <>
            {loadingRefunded ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#fff" />
                <Text style={styles.loadingText}>Loading refunded bookings...</Text>
              </View>
            ) : filteredRefunded.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="receipt-outline" size={64} color="rgba(255,255,255,0.3)" />
                <Text style={styles.emptyTitle}>{searchQuery ? 'No Results' : 'No Refunds Yet'}</Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery ? `No refunded bookings matching "${searchQuery}"` : 'No refunded bookings to display.'}
                </Text>
              </View>
            ) : (
              <View style={styles.tableContainer}>
                {renderTableHeader(true)}
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />
                  }
                >
                  {filteredRefunded.map((item, index) => (
                    <View key={getRowKey(item)}>{renderRefundedRow({ item, index })}</View>
                  ))}
                </ScrollView>
              </View>
            )}
          </>
        )}

        {/* Refund Confirmation Modal */}
        <Modal
          visible={showRefundModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowRefundModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Process Refund</Text>
                <TouchableOpacity onPress={() => setShowRefundModal(false)}>
                  <Ionicons name="close" size={24} color="#FF6B6B" />
                </TouchableOpacity>
              </View>

              {selectedRefundBooking && (
                <View style={styles.modalContent}>
                  <View style={[styles.bookingInfo, { backgroundColor: 'rgba(255, 107, 107, 0.15)' }]}>
                    <Text style={styles.bookingInfoTitle}>{selectedRefundBooking.student_name}</Text>
                    <Text style={styles.bookingInfoDetail}>
                      {selectedRefundBooking.lesson_type_name || selectedRefundBooking.class_name || 'Private Lesson'}
                      {selectedRefundBooking.lesson_format === 'group' ? ' (Group)' : ''}
                    </Text>
                    <Text style={styles.bookingInfoDetail}>
                      {formatScheduleLine(selectedRefundBooking)}
                    </Text>
                    <Text style={styles.bookingInfoDetail}>
                      Paid via: {(selectedRefundBooking.payment_method || 'unknown').toUpperCase()}
                    </Text>
                    <Text style={[styles.bookingInfoPrice, { color: '#FF6B6B' }]}>
                      ${parseFloat(selectedRefundBooking.price || 0).toFixed(2)}
                    </Text>
                  </View>

                  {/* Payment-method-specific refund info */}
                  {selectedRefundBooking.payment_method === 'paypal' && selectedRefundBooking.paypal_transaction_id ? (
                    <View style={{ backgroundColor: 'rgba(0, 112, 186, 0.15)', borderRadius: 10, padding: 12, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="logo-paypal" size={20} color="#0070BA" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '600' }}>Automatic PayPal Refund</Text>
                        <Text style={{ color: '#475569', fontSize: 11 }}>Money will be returned to the student's PayPal account automatically</Text>
                      </View>
                    </View>
                  ) : selectedRefundBooking.payment_method === 'cash' ? (
                    <View style={{ backgroundColor: 'rgba(76, 175, 80, 0.15)', borderRadius: 10, padding: 12, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="cash" size={20} color="#4CAF50" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '600' }}>Manual Cash Refund</Text>
                        <Text style={{ color: '#475569', fontSize: 11 }}>Please return the cash to the student in person. This will mark the booking as refunded.</Text>
                      </View>
                    </View>
                  ) : selectedRefundBooking.payment_method === 'card' ? (
                    <View style={{ backgroundColor: 'rgba(33, 150, 243, 0.15)', borderRadius: 10, padding: 12, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="card" size={20} color="#2196F3" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '600' }}>Manual Card Refund</Text>
                        <Text style={{ color: '#475569', fontSize: 11 }}>Please process the card refund through your card terminal. This will mark the booking as refunded.</Text>
                      </View>
                    </View>
                  ) : (
                    <View style={{ backgroundColor: '#f1f5f9', borderRadius: 10, padding: 12, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="information-circle" size={20} color="#94a3b8" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '600' }}>Mark as Refunded</Text>
                        <Text style={{ color: '#475569', fontSize: 11 }}>This will mark the booking as refunded. Handle the actual money return manually.</Text>
                      </View>
                    </View>
                  )}

                  <Text style={{ color: '#475569', fontSize: 13, marginBottom: 8 }}>Reason (optional):</Text>
                  <TextInput
                    style={styles.refundReasonInput}
                    placeholder="Enter refund reason..."
                    placeholderTextColor="#94a3b8"
                    value={refundReason}
                    onChangeText={setRefundReason}
                    multiline
                  />

                  <TouchableOpacity
                    style={styles.confirmRefundButton}
                    onPress={() => {
                      WebCompatibleAlert.alert(
                        'Confirm Refund',
                        `Are you sure you want to refund $${parseFloat(selectedRefundBooking.price || 0).toFixed(2)} to ${selectedRefundBooking.student_name}?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Yes, Refund', onPress: processRefund }
                        ]
                      );
                    }}
                    disabled={processingRefund}
                  >
                    {processingRefund ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="return-down-back" size={20} color="#fff" />
                        <Text style={styles.confirmRefundText}>Process Refund — ${parseFloat(selectedRefundBooking.price || 0).toFixed(2)}</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {/* Package Refund Warning Modal */}
        <Modal
          visible={showPackageWarningModal}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setShowPackageWarningModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxWidth: 450 }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>⚠️ Package Booking</Text>
                <TouchableOpacity onPress={() => setShowPackageWarningModal(false)}>
                  <Ionicons name="close" size={24} color="#FFA500" />
                </TouchableOpacity>
              </View>

              {packageWarningData && (
                <View style={styles.modalContent}>
                  <View style={{ backgroundColor: 'rgba(255, 165, 0, 0.15)', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255, 165, 0, 0.3)' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                      <Ionicons name="albums" size={24} color="#FFA500" />
                      <Text style={{ color: '#FFA500', fontSize: 18, fontWeight: '700', marginLeft: 10 }}>
                        Package Booking
                      </Text>
                    </View>
                    
                    <Text style={{ color: '#0f172a', fontSize: 14, lineHeight: 20, marginBottom: 12 }}>
                      This booking is part of a <Text style={{ fontWeight: '700', color: '#FFA500' }}>package</Text> that was purchased together with other lessons using the same PayPal transaction.
                    </Text>
                    
                    <View style={{ backgroundColor: '#f1f5f9', borderRadius: 8, padding: 12 }}>
                      <Text style={{ color: '#475569', fontSize: 12, marginBottom: 4 }}>Student</Text>
                      <Text style={{ color: '#0f172a', fontSize: 15, fontWeight: '600', marginBottom: 10 }}>{packageWarningData.booking.student_name}</Text>
                      
                      <Text style={{ color: '#475569', fontSize: 12, marginBottom: 4 }}>This Lesson</Text>
                      <Text style={{ color: '#0f172a', fontSize: 14, marginBottom: 10 }}>
                        {formatDate(packageWarningData.booking.lesson_date)} at {formatTime(packageWarningData.booking.lesson_time)}
                      </Text>
                      
                      <View style={{ marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                        <Text style={{ color: '#475569', fontSize: 12, marginBottom: 2 }}>This Refund</Text>
                        <Text style={{ color: '#FF6B6B', fontSize: 16, fontWeight: '700' }}>${parseFloat(packageWarningData.refundAmount || 0).toFixed(2)}</Text>
                      </View>
                    </View>
                  </View>
                  
                  <Text style={{ color: '#475569', fontSize: 13, textAlign: 'center', marginBottom: 16 }}>
                    Refunding this lesson will only refund <Text style={{ fontWeight: '700', color: '#FF6B6B' }}>${parseFloat(packageWarningData.refundAmount || 0).toFixed(2)}</Text> for this single class, not the entire package.
                  </Text>

                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: '#e2e8f0', borderRadius: 10, padding: 14, alignItems: 'center' }}
                      onPress={() => setShowPackageWarningModal(false)}
                    >
                      <Text style={{ color: '#0f172a', fontSize: 15, fontWeight: '600' }}>Cancel</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: '#FF6B6B', borderRadius: 10, padding: 14, alignItems: 'center' }}
                      onPress={() => {
                        setShowPackageWarningModal(false);
                        proceedToRefundModal(packageWarningData.booking);
                      }}
                    >
                      <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Proceed to Refund</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {/* Payment Method Modal */}
        <Modal
          visible={showPaymentModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowPaymentModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Process Payment</Text>
                <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                  <Ionicons name="close" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
              </View>

              {selectedBooking && (
                <View style={styles.modalContent}>
                  <View style={styles.bookingInfo}>
                    <Text style={styles.bookingInfoTitle}>{selectedBooking.student_name}</Text>
                    <Text style={styles.bookingInfoDetail}>
                      {selectedBooking.lesson_type_name || selectedBooking.subject || selectedBooking.class_name || 'Private Lesson'}
                      {selectedBooking.lesson_format === 'group' ? ' (Group)' : ''}
                    </Text>
                    <Text style={styles.bookingInfoDetail}>
                      {formatScheduleLine(selectedBooking)}
                    </Text>
                    <Text style={[styles.bookingInfoPrice, appliedGiftCard && styles.bookingInfoPriceStruck]}>
                      ${parseFloat(selectedBooking.price || 0).toFixed(2)}
                    </Text>
                    {appliedGiftCard && (
                      <>
                        <Text style={styles.giftCardAppliedText}>
                          Gift card {appliedGiftCard.code}: -${appliedGiftCard.amount.toFixed(2)}
                        </Text>
                        <Text style={styles.amountDueText}>
                          Remaining due: ${amountDue.toFixed(2)}
                        </Text>
                      </>
                    )}
                  </View>

                  {!appliedGiftCard && (
                    <>
                      <TouchableOpacity
                        style={[styles.paymentOptionButton, { backgroundColor: '#7c3aed' }]}
                        onPress={() => setShowGiftCardInput((v) => !v)}
                        disabled={processingPayment}
                      >
                        <Ionicons name="gift" size={28} color="#fff" />
                        <View style={styles.paymentOptionText}>
                          <Text style={styles.paymentOptionTitle}>Apply Gift Card</Text>
                          <Text style={styles.paymentOptionDesc}>Reduce the amount due before collecting the rest</Text>
                        </View>
                        <Ionicons name={showGiftCardInput ? 'chevron-up' : 'chevron-down'} size={18} color="#fff" />
                      </TouchableOpacity>

                      {showGiftCardInput && (
                        <View style={styles.giftCardInputRow}>
                          <TextInput
                            style={styles.giftCardInput}
                            placeholder="Gift card code"
                            autoCapitalize="characters"
                            value={giftCardCode}
                            onChangeText={setGiftCardCode}
                            editable={!applyingGiftCard}
                          />
                          <TouchableOpacity
                            style={[styles.giftCardApplyButton, (applyingGiftCard || !giftCardCode.trim()) && styles.giftCardApplyButtonDisabled]}
                            onPress={processGiftCardPayment}
                            disabled={applyingGiftCard || !giftCardCode.trim()}
                          >
                            {applyingGiftCard
                              ? <ActivityIndicator size="small" color="#fff" />
                              : <Text style={styles.giftCardApplyButtonText}>Apply</Text>}
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  )}

                  <Text style={styles.sectionLabel}>
                    {appliedGiftCard ? `Collect Remaining $${amountDue.toFixed(2)} Via` : 'Accept Payment'}
                  </Text>

                  <TouchableOpacity
                    style={[styles.paymentOptionButton, { backgroundColor: '#4CAF50' }]}
                    onPress={() => processPayment('cash')}
                    disabled={processingPayment}
                  >
                    <Ionicons name="cash" size={28} color="#fff" />
                    <View style={styles.paymentOptionText}>
                      <Text style={styles.paymentOptionTitle}>Accept Cash</Text>
                      <Text style={styles.paymentOptionDesc}>Mark ${amountDue.toFixed(2)} as paid with cash</Text>
                    </View>
                    {processingPayment && <ActivityIndicator size="small" color="#fff" />}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.paymentOptionButton, { backgroundColor: '#0070BA' }]}
                    onPress={generatePaypalLink}
                    disabled={generatingPaypalLink}
                  >
                    <Ionicons name="logo-paypal" size={28} color="#fff" />
                    <View style={styles.paymentOptionText}>
                      <Text style={styles.paymentOptionTitle}>PayPal Payment</Text>
                      <Text style={styles.paymentOptionDesc}>Generate a ${amountDue.toFixed(2)} payment link or QR code</Text>
                    </View>
                    {generatingPaypalLink && <ActivityIndicator size="small" color="#fff" />}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.paymentOptionButton, { backgroundColor: '#2196F3' }]}
                    onPress={() => processPayment('card')}
                    disabled={processingPayment}
                  >
                    <Ionicons name="card" size={28} color="#fff" />
                    <View style={styles.paymentOptionText}>
                      <Text style={styles.paymentOptionTitle}>Card Payment</Text>
                      <Text style={styles.paymentOptionDesc}>Mark ${amountDue.toFixed(2)} as paid with card</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {/* PayPal Link Modal */}
        <Modal
          visible={showPaypalLinkModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => {
            setShowPaypalLinkModal(false);
            setPaypalLinkData(null);
          }}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>📲 PayPal Payment Link</Text>
                <TouchableOpacity onPress={() => {
                  setShowPaypalLinkModal(false);
                  setPaypalLinkData(null);
                }}>
                  <Ionicons name="close" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalContent}>
                {paypalLinkData && (
                  <>
                    <View style={styles.paypalBookingInfo}>
                      <Text style={styles.paypalBookingTitle}>{paypalLinkData.lesson_type}</Text>
                      <Text style={styles.paypalBookingDetail}>📅 {paypalLinkData.lesson_date} at {paypalLinkData.lesson_time}</Text>
                      <Text style={styles.paypalBookingDetail}>👤 {paypalLinkData.student_name}</Text>
                      <Text style={styles.paypalBookingAmount}>💵 ${parseFloat(paypalLinkData.amount || 0).toFixed(2)}</Text>
                    </View>

                    <View style={styles.qrCodeSection}>
                      <Text style={styles.qrCodeTitle}>📱 Scan to Pay</Text>
                      <View style={styles.qrCodeContainer}>
                        {paypalLinkData.payment_link && (
                          <Image
                            source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLinkData.payment_link)}` }}
                            style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 10 }}
                            resizeMode="contain"
                          />
                        )}
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[styles.copyButton, linkCopied && styles.copyButtonCopied]}
                      onPress={copyPaymentLink}
                    >
                      <Ionicons name={linkCopied ? "checkmark-circle" : "copy-outline"} size={20} color="#fff" />
                      <Text style={styles.copyButtonText}>{linkCopied ? 'Copied!' : 'Copy Link'}</Text>
                    </TouchableOpacity>

                    <View style={styles.shareSection}>
                      <Text style={styles.shareSectionTitle}>📤 Send to Student</Text>
                      <View style={styles.shareButtonsContainer}>
                        <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#25D366' }]} onPress={shareViaWhatsApp}>
                          <Ionicons name="logo-whatsapp" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>WhatsApp</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#34B7F1' }]} onPress={shareViaSMS}>
                          <Ionicons name="chatbubble-outline" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>SMS</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#EA4335' }]} onPress={shareViaEmail}>
                          <Ionicons name="mail-outline" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>Email</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <TouchableOpacity style={styles.checkStatusButton} onPress={checkPaymentStatus}>
                      <Ionicons name="refresh-outline" size={20} color={ACCENT_CYAN} />
                      <Text style={styles.checkStatusText}>Check Payment Status</Text>
                    </TouchableOpacity>
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paymentInvoiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  paymentInvoiceButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
  },
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statItem: {
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: ACCENT_CYAN,
  },
  statLabel: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: '#e2e8f0',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#475569',
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#475569',
    marginTop: 8,
    textAlign: 'center',
  },
  tableContainer: {
    flex: 1,
    marginHorizontal: 16,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: ACCENT_CYAN,
    textTransform: 'uppercase',
  },
  sortableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  tableCell: {
    fontSize: 14,
    color: '#1e293b',
  },
  tableCellSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgePrivate: {
    backgroundColor: 'rgba(2, 132, 199, 0.12)',
  },
  typeBadgeGroup: {
    backgroundColor: 'rgba(122, 193, 67, 0.18)',
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  typeBadgeTextPrivate: {
    color: ACCENT_CYAN,
  },
  typeBadgeTextGroup: {
    color: '#5a9c2f',
  },
  typeBadgeCamp: {
    backgroundColor: 'rgba(234, 88, 12, 0.12)',
  },
  typeBadgeTextCamp: {
    color: '#c2410c',
  },
  typeBadgeTournament: {
    backgroundColor: 'rgba(147, 51, 234, 0.12)',
  },
  typeBadgeTextTournament: {
    color: '#7e22ce',
  },
  payButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    gap: 4,
  },
  payButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalContent: {
    padding: 16,
  },
  bookingInfo: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bookingInfoTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  bookingInfoDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  bookingInfoPrice: {
    fontSize: 28,
    fontWeight: '700',
    color: ACCENT_CYAN,
    marginTop: 8,
  },
  bookingInfoPriceStruck: {
    textDecorationLine: 'line-through',
    color: '#94a3b8',
    fontSize: 20,
  },
  giftCardAppliedText: {
    fontSize: 13,
    color: '#7c3aed',
    fontWeight: '600',
    marginTop: 6,
  },
  amountDueText: {
    fontSize: 20,
    fontWeight: '700',
    color: ACCENT_CYAN,
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 12,
  },
  paymentOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    gap: 16,
  },
  paymentOptionText: {
    flex: 1,
  },
  paymentOptionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  paymentOptionDesc: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
  },
  giftCardInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: -4,
    marginBottom: 12,
  },
  giftCardInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    textTransform: 'uppercase',
  },
  giftCardApplyButton: {
    backgroundColor: '#7c3aed',
    borderRadius: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftCardApplyButtonDisabled: {
    opacity: 0.5,
  },
  giftCardApplyButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  paypalBookingInfo: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paypalBookingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  paypalBookingDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  paypalBookingAmount: {
    fontSize: 24,
    fontWeight: '700',
    color: ACCENT_CYAN,
    marginTop: 8,
  },
  qrCodeSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  qrCodeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
  },
  qrCodeContainer: {
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 8,
    paddingVertical: 12,
    gap: 8,
    marginBottom: 20,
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
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.3)',
  },
  checkStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT_CYAN,
  },
  // Tab styles
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  activeTab: {
    backgroundColor: ACCENT_CYAN,
  },
  activeRefundTab: {
    backgroundColor: '#FF6B6B',
  },
  activeRefundedTab: {
    backgroundColor: '#9C27B0',
  },
  activeRefundedTabText: {
    color: '#fff',
    fontWeight: '700',
  },
  refundedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  refundedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FF6B6B',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  activeTabText: {
    color: '#0f172a',
    fontWeight: '700',
  },
  activeRefundTabText: {
    color: '#fff',
    fontWeight: '700',
  },
  // Search styles
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    color: '#1e293b',
    fontSize: 14,
    marginLeft: 8,
    paddingVertical: 4,
    outlineStyle: 'none',
  },
  // Refund button
  refundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    gap: 4,
  },
  refundButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  // Refund modal
  refundReasonInput: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#1e293b',
    fontSize: 14,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  confirmRefundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6B6B',
    paddingVertical: 14,
    borderRadius: 10,
    gap: 8,
  },
  confirmRefundText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default AdminPaymentScreen;
