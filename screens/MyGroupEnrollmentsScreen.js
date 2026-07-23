import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import PaymentService from '../services/paymentService';

// MyGroupEnrollmentsScreen — "My Group Lessons" (separate from MyEnrollments,
// which is private-lesson-only). Reads ONLY the new
// /group-lessons/students/<id>/enrollments route — never touches
// /private-lesson-enrollments or any private-lesson table/screen.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const PAGE_SIZE = 10;
const STATUS_STYLES = {
  enrolled: { color: '#15803d', bg: '#f0fdf4', label: 'Enrolled' },
  waitlisted: { color: '#b45309', bg: '#fffbeb', label: 'Waitlisted' },
  dropped: { color: '#94a3b8', bg: '#f1f5f9', label: 'Dropped' },
  completed: { color: '#4f46e5', bg: '#eef2ff', label: 'Completed' },
};
const PAYMENT_LABELS = {
  pending: 'Payment pending',
  paid: 'Paid',
  refunded: 'Refunded',
  partial: 'Partially paid',
};

const dayLabel = (value) => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[value] ?? value ?? '';
};
const formatTime = (time24) => {
  if (!time24) return '';
  const [hourStr, minute] = time24.split(':');
  let hour = parseInt(hourStr, 10);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
};

const MyGroupEnrollmentsScreen = ({ navigation, route }) => {
  const userInfo = route?.params || {};
  const { firstname, lastname, email, users_id } = userInfo;

  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [payingEnrollmentId, setPayingEnrollmentId] = useState(null);
  const [cancellingEnrollmentId, setCancellingEnrollmentId] = useState(null);
  const [giftCardInputEnrollmentId, setGiftCardInputEnrollmentId] = useState(null);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [applyingGiftCard, setApplyingGiftCard] = useState(false);
  const [pendingPayPalOrderId, setPendingPayPalOrderId] = useState(null);
  const [pendingPayment, setPendingPayment] = useState(null); // { enrollment, giftCardCode?, giftCardAmount? }

  const loadEnrollments = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl(`/group-lessons/students/${users_id}/enrollments`));
      if (response.ok) {
        const data = await response.json();
        setEnrollments(data.enrollments || []);
      }
    } catch (error) {
      console.error('Error loading group lesson enrollments:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [users_id]);

  useEffect(() => {
    loadEnrollments();
  }, [loadEnrollments]);

  const onRefresh = () => {
    setRefreshing(true);
    setCurrentPage(1);
    loadEnrollments();
  };

  const isPastDate = (dateStr) => {
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(`${String(dateStr).slice(0, 10)}T00:00:00`) < today;
  };

  // A gift card redeemed against this purchase is a payment instrument, not
  // a price reduction (price_paid stays the full class price) — PayPal
  // should only ever collect what's still actually owed.
  const canManagePayment = (enr) => {
    const paymentStatus = (enr.payment_status || '').toLowerCase();
    const enrollmentStatus = (enr.status || '').toLowerCase();
    const isUnpaid = paymentStatus === 'pending' || paymentStatus === 'partial';
    const isActive = enrollmentStatus === 'enrolled' || enrollmentStatus === 'waitlisted';
    return isUnpaid && isActive;
  };

  const getAmountDue = (enr) => {
    const price = parseFloat(enr.price_paid || 0);
    const giftCardApplied = Math.min(parseFloat(enr.gift_card_redeemed_amount || 0), price);
    return Math.max(0, Math.round((price - giftCardApplied) * 100) / 100);
  };

  const finalizeGroupPayment = async ({ purchase_id, order_id, transaction_id, payment_method, gift_card_code, gift_card_amount }) => {
    const response = await fetch(buildApiUrl('/group-lessons/purchases/confirm-paypal-payment'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: users_id,
        purchase_ids: [purchase_id],
        order_id,
        transaction_id,
        payment_method,
        gift_card_code,
        gift_card_amount,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to confirm payment');
    }
    return data;
  };

  const handlePayNow = async (enr) => {
    const amountDue = getAmountDue(enr);
    if (amountDue <= 0) {
      // Gift card already covers the full price - mark paid directly
      setPayingEnrollmentId(enr.enrollment_id);
      try {
        await finalizeGroupPayment({
          purchase_id: enr.purchase_id,
          payment_method: 'gift_card',
          gift_card_code: null,
          gift_card_amount: 0,
        });
        WebCompatibleAlert.alert('Payment Complete', 'Your gift card already covers the full price of this class.');
        await loadEnrollments();
      } catch (error) {
        WebCompatibleAlert.alert('Error', error.message || 'Failed to complete payment.');
      } finally {
        setPayingEnrollmentId(null);
      }
      return;
    }

    setPayingEnrollmentId(enr.enrollment_id);
    setPendingPayment({ enrollment: enr });

    try {
      const orderResult = await PaymentService.createPayPalOrder(
        amountDue,
        `Payment for ${enr.class_name}`,
        'group_lesson_payment',
        `purchase_${enr.purchase_id}_${Date.now()}`
      );
      if (!orderResult.success) {
        setPayingEnrollmentId(null);
        setPendingPayment(null);
        WebCompatibleAlert.alert('PayPal Error', orderResult.error || 'Failed to create PayPal order');
        return;
      }
      setPendingPayPalOrderId(orderResult.order_id);
      if (orderResult.approval_url) {
        if (Platform.OS === 'web') {
          window.open(orderResult.approval_url, '_blank');
        } else {
          const { Linking } = require('react-native');
          await Linking.openURL(orderResult.approval_url);
        }
      }
    } catch (error) {
      setPayingEnrollmentId(null);
      setPendingPayment(null);
      WebCompatibleAlert.alert('Error', 'Failed to initiate PayPal payment. Please try again.');
    }
  };

  const capturePendingPayPalPayment = async (orderId) => {
    if (!pendingPayment?.enrollment) return;
    const enr = pendingPayment.enrollment;
    try {
      const captureResult = await PaymentService.capturePayPalOrder(orderId);
      if (!captureResult.success || captureResult.status !== 'COMPLETED') {
        WebCompatibleAlert.alert('Payment Not Completed', captureResult.error || 'Please complete the payment in PayPal first.');
        return;
      }
      await finalizeGroupPayment({
        purchase_id: enr.purchase_id,
        order_id: orderId,
        transaction_id: captureResult.transaction_id,
        payment_method: 'paypal',
        gift_card_code: pendingPayment.giftCardCode,
        gift_card_amount: pendingPayment.giftCardAmount,
      });
      WebCompatibleAlert.alert('Payment Complete', 'Your payment has been processed. The class is now paid in full.');
      await loadEnrollments();
    } catch (error) {
      WebCompatibleAlert.alert('Error', error.message || 'Failed to complete payment. Please contact support.');
    } finally {
      setPayingEnrollmentId(null);
      setPendingPayPalOrderId(null);
      setPendingPayment(null);
      setGiftCardInputEnrollmentId(null);
      setGiftCardCode('');
    }
  };

  // PayPal success postMessage (web only) — same pattern as MyEnrollmentsScreen.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handlePayPalMessage = (event) => {
      if (event.data && event.data.type === 'paypal_payment_success') {
        const orderId = event.data.order_id || pendingPayPalOrderId;
        if (orderId && pendingPayment) {
          capturePendingPayPalPayment(orderId);
        }
      }
    };
    window.addEventListener('message', handlePayPalMessage);
    return () => window.removeEventListener('message', handlePayPalMessage);
  }, [pendingPayPalOrderId, pendingPayment]);

  const handleToggleGiftCardInput = (enr) => {
    if (giftCardInputEnrollmentId === enr.enrollment_id) {
      setGiftCardInputEnrollmentId(null);
      setGiftCardCode('');
    } else {
      setGiftCardInputEnrollmentId(enr.enrollment_id);
      setGiftCardCode('');
    }
  };

  const handleApplyGiftCard = async (enr) => {
    const code = giftCardCode.trim().toUpperCase();
    if (!code) {
      WebCompatibleAlert.alert('Error', 'Please enter a gift card code.');
      return;
    }
    const amountDue = getAmountDue(enr);
    setApplyingGiftCard(true);
    try {
      const validateResponse = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const validateData = await validateResponse.json();
      if (!validateResponse.ok || !validateData.valid) {
        WebCompatibleAlert.alert('Invalid Gift Card', validateData.error || 'This gift card code could not be validated.');
        return;
      }

      const balance = parseFloat(validateData.balance || 0);
      if (balance >= amountDue) {
        // Fully covers the remaining balance
        await finalizeGroupPayment({
          purchase_id: enr.purchase_id,
          payment_method: 'gift_card',
          gift_card_code: code,
          gift_card_amount: amountDue,
        });
        setGiftCardInputEnrollmentId(null);
        setGiftCardCode('');
        WebCompatibleAlert.alert('Payment Complete', 'Your gift card covered the full remaining balance.');
        await loadEnrollments();
      } else {
        // Partial coverage — apply the card now, collect the remainder via PayPal
        setGiftCardInputEnrollmentId(null);
        setPendingPayment({ enrollment: enr, giftCardCode: code, giftCardAmount: balance });
        setPayingEnrollmentId(enr.enrollment_id);
        const remaining = Math.round((amountDue - balance) * 100) / 100;
        WebCompatibleAlert.alert(
          'Gift Card Applied',
          `Your gift card covers $${balance.toFixed(2)} of the $${amountDue.toFixed(2)} due. You'll be taken to PayPal to pay the remaining $${remaining.toFixed(2)}.`
        );
        const orderResult = await PaymentService.createPayPalOrder(
          remaining,
          `Payment for ${enr.class_name}`,
          'group_lesson_payment',
          `purchase_${enr.purchase_id}_${Date.now()}`
        );
        if (!orderResult.success) {
          setPayingEnrollmentId(null);
          setPendingPayment(null);
          WebCompatibleAlert.alert('PayPal Error', orderResult.error || 'Failed to create PayPal order');
          return;
        }
        setPendingPayPalOrderId(orderResult.order_id);
        if (orderResult.approval_url) {
          if (Platform.OS === 'web') {
            window.open(orderResult.approval_url, '_blank');
          } else {
            const { Linking } = require('react-native');
            await Linking.openURL(orderResult.approval_url);
          }
        }
      }
    } catch (error) {
      WebCompatibleAlert.alert('Error', error.message || 'Failed to apply gift card. Please try again.');
    } finally {
      setApplyingGiftCard(false);
    }
  };

  const handleCancelEnrollment = (enr) => {
    WebCompatibleAlert.alert(
      'Cancel Enrollment',
      `Are you sure you want to cancel your enrollment in "${enr.class_name}"?\n\nThis action cannot be undone.`,
      [
        {
          text: 'Cancel Enrollment',
          style: 'destructive',
          onPress: async () => {
            setCancellingEnrollmentId(enr.enrollment_id);
            try {
              const response = await fetch(buildApiUrl(`/group-lessons/enrollments/${enr.enrollment_id}/cancel`), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ student_id: users_id }),
              });
              const data = await response.json();
              if (!response.ok) {
                throw new Error(data.error || 'Failed to cancel enrollment');
              }
              WebCompatibleAlert.alert('Success', 'Your enrollment has been cancelled successfully.');
              await loadEnrollments();
            } catch (error) {
              WebCompatibleAlert.alert('Error', error.message || 'Failed to cancel enrollment. Please try again.');
            } finally {
              setCancellingEnrollmentId(null);
            }
          },
        },
        { text: 'Keep Enrollment', style: 'cancel' },
      ]
    );
  };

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

  // Lesson Type tabs — switches between this screen (Group Lessons) and the
  // separate private "My Enrollments" screen. Purely a navigation-level
  // switcher; no private-lesson data is fetched or rendered here.
  const renderLessonTypeTabs = () => (
    <View style={styles.lessonTypeContainer}>
      <TouchableOpacity
        style={styles.lessonTypeTab}
        onPress={() => navigation.navigate('MyEnrollments', userInfo || {})}
      >
        <Ionicons name="person" size={16} color={ACCENT_CYAN} />
        <Text style={styles.lessonTypeTabText}>Private Lessons</Text>
      </TouchableOpacity>
      <View style={[styles.lessonTypeTab, styles.lessonTypeTabActive]}>
        <Ionicons name="people" size={16} color="#fff" />
        <Text style={[styles.lessonTypeTabText, styles.lessonTypeTabTextActive]}>Group Lessons</Text>
      </View>
    </View>
  );

  const renderEnrollmentCard = (enr) => {
    const statusStyle = STATUS_STYLES[enr.status] || STATUS_STYLES.enrolled;
    return (
      <View key={enr.enrollment_id} style={styles.card}>
        <View style={styles.cardTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.className}>{enr.class_name}</Text>
            <Text style={styles.classSubtitle}>
              {enr.subject_name}{enr.level_name ? ` · ${enr.level_name}` : ''} · {enr.season_name}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusStyle.color }]}>{statusStyle.label}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Ionicons name="person-circle-outline" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText}>Learner: {enr.learner_name}</Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="today-outline" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText}>
            {dayLabel(enr.day_of_week)}s, {formatTime(enr.start_time)} · {enr.session_duration_minutes ? `${enr.session_duration_minutes} min` : ''}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="calendar-number-outline" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText}>
            {enr.start_date && enr.end_date ? `${enr.start_date} – ${enr.end_date}` : 'Schedule to be announced'}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="school-outline" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText}>{enr.instructor_name || 'Instructor to be assigned'}</Text>
        </View>

        {(() => {
          const droppedBeforePayment = enr.status === 'dropped'
            && (enr.payment_status === 'pending' || enr.payment_status === 'partial');
          const paymentLabel = droppedBeforePayment
            ? 'No charge — cancelled before payment'
            : (PAYMENT_LABELS[enr.payment_status] || enr.payment_status);
          return (
            <View style={styles.footerRow}>
              <Text style={[styles.priceText, droppedBeforePayment && styles.priceTextMuted]}>
                ${Number(enr.price_paid || 0).toFixed(2)}
              </Text>
              <Text style={styles.paymentText}>{paymentLabel}</Text>
            </View>
          );
        })()}

        {canManagePayment(enr) && (
          <View style={styles.paymentActionsBlock}>
            <View style={styles.paymentActionsRow}>
              <TouchableOpacity
                style={styles.payNowButton}
                onPress={() => handlePayNow(enr)}
                disabled={payingEnrollmentId === enr.enrollment_id}
              >
                <Ionicons name="logo-paypal" size={16} color="#fff" />
                <Text style={styles.payNowButtonText}>
                  {payingEnrollmentId === enr.enrollment_id ? 'Processing...' : 'Pay Now with PayPal'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.giftCardButton}
                onPress={() => handleToggleGiftCardInput(enr)}
              >
                <Ionicons name="gift-outline" size={16} color={ACCENT_CYAN} />
                <Text style={styles.giftCardButtonText}>Pay with Gift Card</Text>
              </TouchableOpacity>
              {!isPastDate(enr.end_date) && (
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => handleCancelEnrollment(enr)}
                  disabled={cancellingEnrollmentId === enr.enrollment_id}
                >
                  <Text style={styles.cancelButtonText}>
                    {cancellingEnrollmentId === enr.enrollment_id ? 'Cancelling...' : 'Cancel Enrollment'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {giftCardInputEnrollmentId === enr.enrollment_id && (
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
                  onPress={() => handleApplyGiftCard(enr)}
                  disabled={applyingGiftCard}
                >
                  <Text style={styles.giftCardApplyButtonText}>{applyingGiftCard ? 'Applying...' : 'Apply'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>My Group Lessons</Text>
            <Text style={styles.headerSubtitle}>Seasonal multi-student classes</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        {renderLessonTypeTabs()}

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[BRAND_GREEN]} />}
        >
          {loading ? (
            <Text style={styles.loadingText}>Loading your group lessons...</Text>
          ) : enrollments.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="people-circle-outline" size={48} color="#cbd5e1" />
              <Text style={styles.emptyTitle}>No group lessons yet</Text>
              <Text style={styles.emptyText}>
                Browse the seasonal class catalog to enroll yourself or a dependent in a multi-student class.
              </Text>
              <TouchableOpacity style={styles.browseButton} onPress={() => navigation.navigate('BrowseGroupLessons', userInfo)}>
                <Ionicons name="search" size={18} color="#fff" />
                <Text style={styles.browseButtonText}>Browse Group Lessons</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ paddingBottom: 24 }}>
              {paginate(enrollments).map(renderEnrollmentCard)}
              {renderPagination(enrollments.length)}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
  },
  backButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  headerRight: { width: 40 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  headerSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  content: { flex: 1, paddingHorizontal: 20 },
  loadingText: { fontSize: 14, color: '#64748b', textAlign: 'center', marginTop: 40 },
  emptyState: { alignItems: 'center', marginTop: 60, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginTop: 14 },
  emptyText: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND_GREEN,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 20,
  },
  browseButtonText: { color: '#fff', fontSize: 14, fontWeight: '700', marginLeft: 8 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start' },
  className: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  classSubtitle: { fontSize: 12, color: '#64748b', marginTop: 3 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, marginLeft: 10 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  infoText: { fontSize: 13, color: '#334155', marginLeft: 8 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  priceText: { fontSize: 16, fontWeight: '800', color: BRAND_GREEN },
  priceTextMuted: { color: '#94a3b8' },
  paymentText: { fontSize: 12, fontWeight: '600', color: '#94a3b8' },
  // Pay Now / Gift Card / Cancel actions for pending-payment enrollments
  paymentActionsBlock: { marginTop: 12 },
  paymentActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  payNowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  payNowButtonText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  giftCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f9ff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  giftCardButtonText: { color: ACCENT_CYAN, fontSize: 12, fontWeight: '700' },
  cancelButton: {
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  cancelButtonText: { color: '#ef4444', fontSize: 12, fontWeight: '700' },
  giftCardInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  giftCardInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  giftCardApplyButton: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  giftCardApplyButtonText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  // Lesson Type Tabs (Private Lessons / Group Lessons)
  lessonTypeContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 12,
    gap: 10,
  },
  lessonTypeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#ffffff',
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
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pageNavButtonDisabled: {
    backgroundColor: '#f8fafc',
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
    borderRadius: 10,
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

export default MyGroupEnrollmentsScreen;
