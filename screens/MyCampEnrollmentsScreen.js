import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  ActivityIndicator,
  Platform,
  Linking,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import PaymentService from '../services/paymentService';

// MyCampEnrollmentsScreen — Summer Camps, Phase F (parent-facing).
// Modeled visually on MyGroupEnrollmentsScreen.js's status/payment patterns,
// but a wholly separate file. Talks ONLY to /summer-camps/my-enrollments,
// /summer-camps/enrollments/<id>/cancel, /summer-camps/purchases/confirm-paypal-payment,
// plus the generic /gift-cards/validate-code + PaymentService PayPal wrapper.
// Camp payment_status is only 'pending'|'paid'|'refunded' (no 'partial'
// like Group Lessons), so canManagePayment only checks 'pending'.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const STATUS_STYLES = {
  enrolled: { color: '#16a34a', bg: '#dcfce7', label: 'Enrolled' },
  waitlisted: { color: '#d97706', bg: '#fef3c7', label: 'Waitlisted' },
  dropped: { color: '#64748b', bg: '#f1f5f9', label: 'Dropped' },
};

const PAYMENT_LABELS = {
  pending: 'Payment Pending',
  paid: 'Paid',
  refunded: 'Refunded',
};

const isPastDate = (dateStr) => {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${String(dateStr).slice(0, 10)}T00:00:00`) < today;
};

// Returns true only if the camp week starts strictly after today (not yet started).
const isCampFuture = (startDateStr) => {
  if (!startDateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${String(startDateStr).slice(0, 10)}T00:00:00`) > today;
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const formatTime12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).slice(0, 5).split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

const canManagePayment = (enr) => enr.payment_status === 'pending' && (enr.status === 'enrolled' || enr.status === 'waitlisted');

const getAmountDue = (enr) => {
  if (enr.payment_status === 'paid' || enr.payment_status === 'refunded') return 0;
  return Math.max(0, Number(enr.price_paid || 0) - Math.min(Number(enr.gift_card_redeemed_amount || 0), Number(enr.price_paid || 0)));
};

const MyCampEnrollmentsScreen = ({ navigation, route }) => {
  const userInfo = route.params || {};
  const { users_id } = userInfo;

  const [enrollments, setEnrollments] = useState([]);
  const [ecPurchases, setEcPurchases] = useState([]);
  const [activeTab, setActiveTab] = useState('camps');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingPayment, setPendingPayment] = useState(null); // enrollment being paid
  const [pendingPayPalOrderId, setPendingPayPalOrderId] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [giftCardModalFor, setGiftCardModalFor] = useState(null);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardError, setGiftCardError] = useState('');
  const [applyingGiftCard, setApplyingGiftCard] = useState(false);
  const [confirmCancelEc, setConfirmCancelEc] = useState(null);
  const [cancellingEc, setCancellingEc] = useState(false);
  const [confirmCancelCamp, setConfirmCancelCamp] = useState(null);
  const [cancellingCamp, setCancellingCamp] = useState(false);

  useEffect(() => {
    loadEnrollments();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handlePayPalMessage = (event) => {
      if (event.data && event.data.type === 'paypal_payment_success' && pendingPayPalOrderId) {
        capturePendingPayPalPayment(pendingPayPalOrderId);
      }
    };
    window.addEventListener('message', handlePayPalMessage);
    return () => window.removeEventListener('message', handlePayPalMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPayPalOrderId]);

  const loadEnrollments = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl(`/summer-camps/my-enrollments?student_id=${users_id}`));
      if (response.ok) {
        const data = await response.json();
        setEnrollments(data.enrollments || []);
        setEcPurchases((data.extended_care_purchases || []).filter((p) => p.payment_status !== 'refunded'));
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load your camp enrollments');
      }
    } catch (error) {
      console.error('Error loading camp enrollments:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadEnrollments();
    setRefreshing(false);
  };

  const finalizeCampPayment = async ({ purchase_id, order_id, transaction_id, payment_method, gift_card_code, gift_card_amount }) => {
    try {
      const response = await fetch(buildApiUrl('/summer-camps/purchases/confirm-paypal-payment'), {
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
      if (response.ok && data.success) {
        WebCompatibleAlert.alert('Payment Confirmed', 'Your camp payment has been recorded.');
        await loadEnrollments();
      } else {
        WebCompatibleAlert.alert('Error', data.message || data.error || 'Could not confirm payment');
      }
    } catch (error) {
      console.error('Error finalizing camp payment:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred while confirming payment');
    }
  };

  const capturePendingPayPalPayment = async (orderId) => {
    if (!pendingPayment) return;
    setVerifying(true);
    try {
      const captureResult = await PaymentService.capturePayPalOrder(orderId);
      if (captureResult.success && captureResult.status === 'COMPLETED') {
        await finalizeCampPayment({
          purchase_id: pendingPayment.purchase_id,
          order_id: orderId,
          transaction_id: captureResult.transaction_id,
          payment_method: 'paypal',
        });
      } else {
        WebCompatibleAlert.alert('Payment Not Completed', "We couldn't confirm your PayPal payment yet. Please try again.");
      }
    } catch (error) {
      console.error('Error capturing camp PayPal payment:', error);
      WebCompatibleAlert.alert('Error', 'Could not verify your payment. Please try again.');
    } finally {
      setVerifying(false);
      setPendingPayment(null);
      setPendingPayPalOrderId(null);
    }
  };

  const handlePayNow = async (enr) => {
    const amountDue = getAmountDue(enr);
    if (amountDue <= 0) {
      await finalizeCampPayment({ purchase_id: enr.purchase_id, payment_method: 'gift_card' });
      return;
    }
    setPendingPayment(enr);
    try {
      const description = `Payment for ${enr.camp_name} - ${enr.dependent_first_name} ${enr.dependent_last_name}`;
      const result = await PaymentService.createPayPalOrder(amountDue, description, 'summer_camp_payment', `camp_purchase_${enr.purchase_id}`);
      if (result.success && result.approval_url) {
        setPendingPayPalOrderId(result.order_id);
        let opened = false;
        if (Platform.OS === 'web') {
          window.open(result.approval_url, '_blank');
          opened = true;
        } else {
          const canOpen = await Linking.canOpenURL(result.approval_url);
          if (canOpen) {
            await Linking.openURL(result.approval_url);
            opened = true;
          }
        }
        if (opened) {
          WebCompatibleAlert.alert(
            'Complete Payment in PayPal',
            'Finish your payment in the PayPal window, then return here.',
            [{ text: "I've Paid", onPress: () => capturePendingPayPalPayment(result.order_id) }, { text: 'Cancel', style: 'cancel' }]
          );
        }
      } else {
        WebCompatibleAlert.alert('Error', result.error || 'Failed to start PayPal checkout');
        setPendingPayment(null);
      }
    } catch (error) {
      console.error('Error starting camp payment:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
      setPendingPayment(null);
    }
  };

  const openGiftCardModal = (enr) => {
    setGiftCardModalFor(enr);
    setGiftCardCode('');
    setGiftCardError('');
  };

  const handleApplyGiftCard = async () => {
    const enr = giftCardModalFor;
    if (!enr || !giftCardCode.trim()) { setGiftCardError('Please enter a gift card code'); return; }
    setApplyingGiftCard(true);
    setGiftCardError('');
    try {
      const resp = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCardCode.trim().toUpperCase() }),
      });
      const data = await resp.json();
      if (!data.valid) {
        setGiftCardError(data.error || 'Invalid gift card code');
        setApplyingGiftCard(false);
        return;
      }
      const amountDue = getAmountDue(enr);
      const applied = Math.min(data.balance, amountDue);
      setGiftCardModalFor(null);
      if (applied >= amountDue) {
        await finalizeCampPayment({ purchase_id: enr.purchase_id, payment_method: 'gift_card', gift_card_code: data.code, gift_card_amount: applied });
      } else {
        setPendingPayment(enr);
        const remaining = amountDue - applied;
        const description = `Payment for ${enr.camp_name} - ${enr.dependent_first_name} ${enr.dependent_last_name}`;
        const result = await PaymentService.createPayPalOrder(remaining, description, 'summer_camp_payment', `camp_purchase_${enr.purchase_id}`);
        if (result.success && result.approval_url) {
          setPendingPayPalOrderId(result.order_id);
          let opened = false;
          if (Platform.OS === 'web') {
            window.open(result.approval_url, '_blank');
            opened = true;
          } else {
            const canOpen = await Linking.canOpenURL(result.approval_url);
            if (canOpen) { await Linking.openURL(result.approval_url); opened = true; }
          }
          if (opened) {
            WebCompatibleAlert.alert(
              'Complete Payment in PayPal',
              `Gift card applied $${applied.toFixed(2)} — finish the remaining $${remaining.toFixed(2)} in PayPal, then return here.`,
              [{
                text: "I've Paid",
                onPress: async () => {
                  setVerifying(true);
                  try {
                    const captureResult = await PaymentService.capturePayPalOrder(result.order_id);
                    if (captureResult.success && captureResult.status === 'COMPLETED') {
                      await finalizeCampPayment({
                        purchase_id: enr.purchase_id,
                        order_id: result.order_id,
                        transaction_id: captureResult.transaction_id,
                        payment_method: 'paypal',
                        gift_card_code: data.code,
                        gift_card_amount: applied,
                      });
                    } else {
                      WebCompatibleAlert.alert('Payment Not Completed', "We couldn't confirm your PayPal payment yet.");
                    }
                  } finally {
                    setVerifying(false);
                    setPendingPayment(null);
                    setPendingPayPalOrderId(null);
                  }
                },
              }, { text: 'Cancel', style: 'cancel' }]
            );
          }
        } else {
          setPendingPayment(null);
          WebCompatibleAlert.alert('Error', result.error || 'Failed to start PayPal checkout');
        }
      }
    } catch (error) {
      console.error('Error applying gift card to camp payment:', error);
      setGiftCardError('Could not validate gift card. Please try again.');
    } finally {
      setApplyingGiftCard(false);
    }
  };

  const handleCancelEnrollment = (enr) => setConfirmCancelCamp(enr);

  const doConfirmCancelCamp = async () => {
    const enr = confirmCancelCamp;
    setConfirmCancelCamp(null);
    setCancellingCamp(true);
    try {
      const response = await fetch(buildApiUrl(`/summer-camps/enrollments/${enr.enrollment_id}/cancel`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: users_id }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        let msg = 'Your enrollment has been cancelled.';
        if (data.refunded && data.payment_method === 'paypal') {
          msg += ' A refund has been issued to your PayPal account — please allow 3–5 business days.';
        } else if (data.refunded && data.payment_method === 'cash') {
          msg += ' A cash refund will be arranged by our staff — please contact us to coordinate.';
        } else if (data.refunded) {
          msg += ' A refund has been issued.';
        }
        WebCompatibleAlert.alert('Cancelled', msg);
        await loadEnrollments();
      } else {
        WebCompatibleAlert.alert('Error', data.message || data.error || 'Could not cancel enrollment');
      }
    } catch (error) {
      console.error('Error cancelling camp enrollment:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setCancellingCamp(false);
    }
  };

  const handleCancelEcPurchase = (ec) => setConfirmCancelEc(ec);

  const doConfirmCancelEc = async () => {
    const ec = confirmCancelEc;
    setConfirmCancelEc(null);
    setCancellingEc(true);
    const wasPaid = ec.payment_status === 'paid';
    try {
      const response = await fetch(buildApiUrl(`/summer-camps/purchases/${ec.purchase_id}/cancel`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: users_id }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        const successMsg = wasPaid
          ? 'Extended Care cancelled. A refund has been issued — please allow 3–5 business days for PayPal refunds.'
          : 'Extended Care has been cancelled.';
        WebCompatibleAlert.alert('Cancelled', successMsg);
        await loadEnrollments();
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not cancel');
      }
    } catch {
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setCancellingEc(false);
    }
  };

  const renderEcPurchaseCard = (ec) => {
    const isPending = ec.payment_status === 'pending';
    const amountDue = isPending ? Math.max(0, Number(ec.price_paid || 0) - Math.min(Number(ec.gift_card_redeemed_amount || 0), Number(ec.price_paid || 0))) : 0;
    return (
      <View key={ec.purchase_id} style={[styles.card, { borderLeftWidth: 3, borderLeftColor: ACCENT_CYAN }]}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.campName}>{ec.camp_name}</Text>
            <Text style={styles.dependentName}>{ec.dependent_first_name} {ec.dependent_last_name}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: '#e0f2fe' }]}>
            <Text style={[styles.badgeText, { color: ACCENT_CYAN }]}>Extended Care</Text>
          </View>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {formatShortDate(ec.week_start_date)} – {formatShortDate(ec.week_end_date)}
          </Text>
        </View>
        {ec.addon_summary ? (
          <View style={styles.detailRow}>
            <Ionicons name="time-outline" size={14} color="#64748b" />
            <Text style={styles.detailText}>{ec.addon_summary}</Text>
          </View>
        ) : null}
        <View style={styles.paymentRow}>
          <Text style={styles.paymentLabel}>{PAYMENT_LABELS[ec.payment_status] || ec.payment_status}</Text>
          <Text style={styles.priceText}>${Number(ec.price_paid || 0).toFixed(2)}</Text>
        </View>
        {isPending && amountDue > 0 && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.payButton}
              onPress={() => handlePayNow({ ...ec, enrollment_id: null, status: 'enrolled' })}
            >
              <Ionicons name="card-outline" size={15} color="#ffffff" />
              <Text style={styles.payButtonText}>Pay ${amountDue.toFixed(2)}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.giftCardButton} onPress={() => openGiftCardModal(ec)}>
              <Ionicons name="gift-outline" size={15} color={ACCENT_CYAN} />
              <Text style={styles.giftCardButtonText}>Gift Card</Text>
            </TouchableOpacity>
          </View>
        )}
        {ec.payment_status !== 'refunded' && !isPastDate(ec.week_end_date) && (
          <TouchableOpacity style={styles.cancelButton} onPress={() => handleCancelEcPurchase(ec)}>
            <Text style={styles.cancelButtonText}>Cancel Extended Care</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderEnrollmentCard = (enr) => {
    const statusStyle = STATUS_STYLES[enr.status] || STATUS_STYLES.enrolled;
    const amountDue = getAmountDue(enr);
    return (
      <View key={enr.enrollment_id} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.campName}>{enr.camp_name}</Text>
            <Text style={styles.dependentName}>
              {enr.dependent_first_name} {enr.dependent_last_name}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: statusStyle.bg }]}>
            <Text style={[styles.badgeText, { color: statusStyle.color }]}>{statusStyle.label}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {formatShortDate(enr.week_start_date)} – {formatShortDate(enr.week_end_date)}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {formatTime12(enr.daily_start_time)} - {formatTime12(enr.daily_end_time)}
          </Text>
        </View>
        {enr.instructor_first_name && (
          <View style={styles.detailRow}>
            <Ionicons name="person-outline" size={14} color="#64748b" />
            <Text style={styles.detailText}>{enr.instructor_first_name} {enr.instructor_last_name}</Text>
          </View>
        )}

        <View style={styles.paymentRow}>
          <Text style={styles.paymentLabel}>{PAYMENT_LABELS[enr.payment_status] || enr.payment_status}</Text>
          <Text style={styles.priceText}>
            ${Number(enr.price_paid || 0).toFixed(2)}
            {amountDue > 0 && amountDue < Number(enr.price_paid || 0) ? ` (due: $${amountDue.toFixed(2)})` : ''}
          </Text>
        </View>

        {canManagePayment(enr) && (
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.payButton} onPress={() => handlePayNow(enr)}>
              <Ionicons name="card-outline" size={15} color="#ffffff" />
              <Text style={styles.payButtonText}>Pay ${amountDue.toFixed(2)}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.giftCardButton} onPress={() => openGiftCardModal(enr)}>
              <Ionicons name="gift-outline" size={15} color={ACCENT_CYAN} />
              <Text style={styles.giftCardButtonText}>Gift Card</Text>
            </TouchableOpacity>
          </View>
        )}

        {enr.status !== 'dropped' && enr.payment_status !== 'refunded' && isCampFuture(enr.week_start_date) && (
          <TouchableOpacity style={styles.cancelButton} onPress={() => handleCancelEnrollment(enr)}>
            <Text style={styles.cancelButtonText}>Cancel Enrollment</Text>
          </TouchableOpacity>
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
          <Text style={styles.headerTitle}>My Camps</Text>
          <View style={styles.headerRight} />
        </View>

        {/* Tab bar */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'camps' && styles.tabItemActive]}
            onPress={() => setActiveTab('camps')}
            activeOpacity={0.8}
          >
            <Ionicons name="sunny-outline" size={14} color={activeTab === 'camps' ? '#ffffff' : '#64748b'} />
            <Text style={[styles.tabItemText, activeTab === 'camps' && styles.tabItemTextActive]}>
              Summer Camps{enrollments.length > 0 ? ` (${enrollments.length})` : ''}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'ec' && styles.tabItemActive]}
            onPress={() => setActiveTab('ec')}
            activeOpacity={0.8}
          >
            <Ionicons name="time-outline" size={14} color={activeTab === 'ec' ? '#ffffff' : '#64748b'} />
            <Text style={[styles.tabItemText, activeTab === 'ec' && styles.tabItemTextActive]}>
              Extended Care{ecPurchases.length > 0 ? ` (${ecPurchases.length})` : ''}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {loading ? (
            <ActivityIndicator color={ACCENT_CYAN} style={{ marginTop: 60 }} />
          ) : activeTab === 'camps' ? (
            enrollments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="sunny-outline" size={56} color="#94a3b8" />
                <Text style={styles.emptyText}>No camp enrollments yet</Text>
                <TouchableOpacity style={styles.browseButton} onPress={() => navigation.navigate('BrowseCamps', userInfo)}>
                  <Text style={styles.browseButtonText}>Browse Summer Camps</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ paddingBottom: 24 }}>{enrollments.map(renderEnrollmentCard)}</View>
            )
          ) : (
            ecPurchases.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="time-outline" size={56} color="#94a3b8" />
                <Text style={styles.emptyText}>No Extended Care registrations yet</Text>
                <TouchableOpacity style={styles.browseButton} onPress={() => navigation.navigate('BrowseCamps', userInfo)}>
                  <Text style={styles.browseButtonText}>Browse Summer Camps</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ paddingBottom: 24 }}>{ecPurchases.map(renderEcPurchaseCard)}</View>
            )
          )}
        </ScrollView>

        {giftCardModalFor && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Apply Gift Card</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Enter gift card code"
                placeholderTextColor="#94a3b8"
                value={giftCardCode}
                onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); }}
                autoCapitalize="characters"
              />
              {giftCardError ? <Text style={styles.modalError}>{giftCardError}</Text> : null}
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelButton} onPress={() => setGiftCardModalFor(null)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalApplyButton, (!giftCardCode.trim() || applyingGiftCard) && { opacity: 0.5 }]}
                  onPress={handleApplyGiftCard}
                  disabled={!giftCardCode.trim() || applyingGiftCard}
                >
                  {applyingGiftCard ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalApplyText}>Apply</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {verifying && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
              <Text style={[styles.modalTitle, { marginTop: 12 }]}>Verifying payment...</Text>
            </View>
          </View>
        )}

        {confirmCancelCamp && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={{ alignItems: 'center', marginBottom: 12 }}>
                <View style={{ backgroundColor: '#fee2e2', borderRadius: 30, padding: 14, marginBottom: 10 }}>
                  <Ionicons name="sunny-outline" size={30} color="#ef4444" />
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 6 }}>Cancel Enrollment</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#0f172a' }}>{confirmCancelCamp.camp_name}</Text>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  {confirmCancelCamp.dependent_first_name} {confirmCancelCamp.dependent_last_name}
                </Text>
                {confirmCancelCamp.week_start_date ? (
                  <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {formatShortDate(confirmCancelCamp.week_start_date)} {'–'} {formatShortDate(confirmCancelCamp.week_end_date)}
                  </Text>
                ) : null}
              </View>

              {confirmCancelCamp.payment_status === 'paid' ? (
                <View style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 12, marginBottom: 14, width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Ionicons name="information-circle-outline" size={16} color="#f59e0b" style={{ marginTop: 1 }} />
                  <Text style={{ fontSize: 12, color: '#92400e', fontWeight: '600', flex: 1, lineHeight: 17 }}>
                    {confirmCancelCamp.payment_method === 'paypal'
                      ? 'A refund will be issued to your PayPal account. Please allow 3–5 business days to process.'
                      : confirmCancelCamp.payment_method === 'cash'
                      ? 'You paid by cash. Our staff will arrange the refund — please contact us to coordinate.'
                      : 'A refund will be issued for this payment.'}
                  </Text>
                </View>
              ) : null}

              <Text style={{ fontSize: 13, color: '#475569', textAlign: 'center', marginBottom: 18, lineHeight: 19 }}>
                Are you sure you want to cancel this camp enrollment? This cannot be undone.
              </Text>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelButton} onPress={() => setConfirmCancelCamp(null)}>
                  <Text style={styles.modalCancelText}>Keep It</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalApplyButton, { backgroundColor: '#ef4444' }, cancellingCamp && { opacity: 0.6 }]}
                  onPress={doConfirmCancelCamp}
                  disabled={cancellingCamp}
                >
                  {cancellingCamp
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <Text style={styles.modalApplyText}>Yes, Cancel</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {confirmCancelEc && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={{ alignItems: 'center', marginBottom: 12 }}>
                <View style={{ backgroundColor: '#fee2e2', borderRadius: 30, padding: 14, marginBottom: 10 }}>
                  <Ionicons name="time-outline" size={30} color="#ef4444" />
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 6 }}>Cancel Extended Care</Text>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#0f172a' }}>{confirmCancelEc.camp_name}</Text>
                <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  {confirmCancelEc.dependent_first_name} {confirmCancelEc.dependent_last_name}
                </Text>
                {confirmCancelEc.week_start_date ? (
                  <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {formatShortDate(confirmCancelEc.week_start_date)} {'–'} {formatShortDate(confirmCancelEc.week_end_date)}
                  </Text>
                ) : null}
              </View>

              {confirmCancelEc.payment_status === 'paid' ? (
                <View style={{ backgroundColor: '#fff7ed', borderRadius: 10, padding: 12, marginBottom: 14, width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Ionicons name="information-circle-outline" size={16} color="#f59e0b" style={{ marginTop: 1 }} />
                  <Text style={{ fontSize: 12, color: '#92400e', fontWeight: '600', flex: 1, lineHeight: 17 }}>
                    A refund will be issued to your PayPal account. Please allow 3–5 business days to process.
                  </Text>
                </View>
              ) : null}

              <Text style={{ fontSize: 13, color: '#475569', textAlign: 'center', marginBottom: 18, lineHeight: 19 }}>
                Are you sure you want to cancel this Extended Care booking? This cannot be undone.
              </Text>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelButton} onPress={() => setConfirmCancelEc(null)}>
                  <Text style={styles.modalCancelText}>Keep It</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalApplyButton, { backgroundColor: '#ef4444' }, cancellingEc && { opacity: 0.6 }]}
                  onPress={doConfirmCancelEc}
                  disabled={cancellingEc}
                >
                  {cancellingEc
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <Text style={styles.modalApplyText}>Yes, Cancel</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
  },
  backButton: { backgroundColor: '#ffffff', borderRadius: 12, padding: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  headerRight: { width: 40 },
  content: { flex: 1, paddingHorizontal: 20 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 },
  campName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  dependentName: { fontSize: 12, color: '#64748b', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8 },
  detailText: { fontSize: 12, color: '#475569' },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 8,
  },
  paymentLabel: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  priceText: { fontSize: 14, fontWeight: '800', color: BRAND_GREEN },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  payButton: {
    flex: 1,
    backgroundColor: BRAND_GREEN,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  payButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  giftCardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: ACCENT_CYAN,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  giftCardButtonText: { color: ACCENT_CYAN, fontSize: 13, fontWeight: '700' },
  cancelButton: { marginTop: 10, alignItems: 'center' },
  cancelButtonText: { color: '#ef4444', fontSize: 12, fontWeight: '700' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 36,
    alignItems: 'center',
    marginTop: 60,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyText: { fontSize: 15, color: '#475569', fontWeight: '600', marginTop: 14, marginBottom: 16 },
  browseButton: { backgroundColor: ACCENT_CYAN, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  browseButtonText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tabItemActive: {
    backgroundColor: ACCENT_CYAN,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  tabItemText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  tabItemTextActive: { color: '#ffffff' },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 22, width: '100%', maxWidth: 380, alignItems: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 14, alignSelf: 'flex-start' },
  modalInput: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  modalError: { fontSize: 12, color: '#ef4444', marginTop: 8, alignSelf: 'flex-start', fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' },
  modalCancelButton: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  modalCancelText: { color: '#475569', fontWeight: '700', fontSize: 13 },
  modalApplyButton: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 10, backgroundColor: ACCENT_CYAN },
  modalApplyText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
});

export default MyCampEnrollmentsScreen;
