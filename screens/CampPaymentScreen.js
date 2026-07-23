import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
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
import InfoNoticeModal from '../components/InfoNoticeModal';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

// CampPaymentScreen — Summer Camps, Phase F (parent-facing).
// Modeled visually on GroupPaymentScreen.js's Booking Summary / Gift Card /
// Payment Method / Confirm layout, but a wholly separate file. Talks ONLY to
// the camp-scoped /summer-camps/enroll + /summer-camps/purchases/confirm-paypal-payment
// routes plus the generic /paypal/create-order, /paypal/capture-order, and
// /gift-cards/validate-code routes — never the group-lesson equivalents.
// No discount-code section: that's an admin-only Group Lessons feature, out
// of scope for the Summer Camps plan.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const CampPaymentScreen = ({ navigation, route }) => {
  const { camp, learners, learnerBreakdown, totalPrice, userInfo, extendedCareOnly = false } = route.params || {};
  const cls = camp || {};
  const { users_id } = userInfo || {};
  const learnerList = learners || [];
  const breakdownList = learnerBreakdown || [];
  const rawTotal = Number(totalPrice || 0);

  const [paypalEnabled, setPaypalEnabled] = useState(true);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [notice, setNotice] = useState(null);
  const [paypalCheckout, setPaypalCheckout] = useState(null); // { orderId, purchaseIds, amount } | null

  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null);
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);
  const [giftCardError, setGiftCardError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const enabled = await isFeatureEnabled('card_payment');
        setPaypalEnabled(enabled);
      } catch (error) {
        setPaypalEnabled(false);
      }
    })();
  }, []);

  const getGiftCardApplied = () => {
    if (!giftCardInfo?.valid) return 0;
    return Math.min(giftCardInfo.balance, rawTotal);
  };

  const getEffectiveTotal = () => Math.max(0, rawTotal - getGiftCardApplied());

  const handleApplyGiftCard = async () => {
    if (!giftCardCode.trim()) { setGiftCardError('Please enter a gift card code'); return; }
    setValidatingGiftCard(true);
    setGiftCardError('');
    try {
      const resp = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCardCode.trim().toUpperCase() }),
      });
      const data = await resp.json();
      if (data.valid) {
        setGiftCardInfo(data);
        setGiftCardError('');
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

  // Web-only: PayPal opens in a new tab pointed at /payment/success, which
  // posts { type: 'paypal_payment_success', order_id } back to window.opener.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handlePayPalMessage = (event) => {
      if (event.data && event.data.type === 'paypal_payment_success' && paypalCheckout?.orderId) {
        setNotice(null);
        verifyCampPayPalPayment(paypalCheckout);
      }
    };
    window.addEventListener('message', handlePayPalMessage);
    return () => window.removeEventListener('message', handlePayPalMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paypalCheckout]);

  const getPaymentMethods = () => {
    const methods = [];
    if (paypalEnabled) {
      methods.push({
        id: 'paypal',
        name: 'Pay with PayPal',
        description: 'Pay securely with PayPal — your enrollment is marked paid as soon as checkout completes.',
        icon: 'logo-paypal',
        color: '#0070BA',
      });
    }
    methods.push({
      id: 'cash',
      name: 'Pay Later',
      description: 'Your spot is reserved as pending payment — staff will confirm payment with you directly before camp starts.',
      icon: 'time',
      color: '#FF9500',
    });
    return methods;
  };

  const startCampPayPalCheckout = async (purchaseIds, amount) => {
    if (!purchaseIds.length || amount <= 0) return;
    try {
      const response = await fetch(buildApiUrl('/paypal/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          currency: 'USD',
          description: `${cls.name || 'Summer Camp'} - Camp Enrollment`,
          booking_type: 'package_purchase',
          reference_id: `camp_purchases_${purchaseIds.join('_')}`,
        }),
      });
      const data = await response.json();

      if (response.ok && data.success && data.approval_url) {
        setPaypalCheckout({ orderId: data.order_id, purchaseIds, amount });

        let opened = false;
        if (Platform.OS === 'web') {
          window.open(data.approval_url, '_blank');
          opened = true;
        } else {
          const canOpen = await Linking.canOpenURL(data.approval_url);
          if (canOpen) {
            await Linking.openURL(data.approval_url);
            opened = true;
          }
        }

        if (opened) {
          setNotice({
            tone: 'info',
            title: 'Complete Payment in PayPal',
            message: Platform.OS === 'web'
              ? 'A PayPal window has opened so you can finish your payment securely. This screen will update automatically once you\'re done — or tap "I\'ve Paid" if it doesn\'t.'
              : 'Please complete your payment in the PayPal window that just opened, then return here and tap "I\'ve Paid" to confirm.',
            primaryLabel: "I've Paid",
            onPrimary: () => { setNotice(null); verifyCampPayPalPayment({ orderId: data.order_id, purchaseIds, amount }); },
            secondaryLabel: 'Cancel',
            onSecondary: () => { setNotice(null); setPaypalCheckout(null); },
          });
        } else {
          WebCompatibleAlert.alert('Error', 'Unable to open PayPal. Please try again.');
        }
      } else {
        WebCompatibleAlert.alert(
          'PayPal Error',
          data.error || 'Failed to start PayPal checkout. Your enrollment was recorded as pending — staff can help you complete payment.'
        );
      }
    } catch (error) {
      console.error('Error starting camp PayPal checkout:', error);
      WebCompatibleAlert.alert(
        'Network Error',
        'Could not start PayPal checkout. Your enrollment was recorded as pending — staff can help you complete payment.'
      );
    }
  };

  const verifyCampPayPalPayment = async (checkoutOverride) => {
    const checkout = checkoutOverride || paypalCheckout;
    if (!checkout?.orderId) return;
    setVerifyingPayment(true);
    try {
      const captureResponse = await fetch(buildApiUrl('/paypal/capture-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: checkout.orderId }),
      });
      const captureData = await captureResponse.json();

      if (captureResponse.ok && captureData.success && captureData.status === 'COMPLETED') {
        const confirmResponse = await fetch(buildApiUrl('/summer-camps/purchases/confirm-paypal-payment'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            student_id: users_id,
            purchase_ids: checkout.purchaseIds,
            order_id: checkout.orderId,
            transaction_id: captureData.transaction_id,
            payment_method: 'paypal',
            gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
            gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
          }),
        });
        const confirmData = await confirmResponse.json();

        if (confirmResponse.ok && confirmData.success) {
          setPaypalCheckout(null);
          setNotice({
            tone: 'success',
            title: 'Payment Received',
            message: 'Your payment was completed and your camp enrollment is now marked as paid.',
            primaryLabel: 'Done',
            onPrimary: () => { setNotice(null); navigation.navigate('BrowseCamps', userInfo); },
          });
          return;
        }
      }

      WebCompatibleAlert.alert(
        'Payment Not Completed Yet',
        'We couldn\'t confirm your PayPal payment yet. If you finished checkout in the PayPal window, please tap "I\'ve Paid" again in a moment.'
      );
    } catch (error) {
      console.error('Error verifying camp PayPal payment:', error);
      WebCompatibleAlert.alert('Error', 'Could not verify your payment. Please try again.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const confirmGiftCardOnlyCampPayment = async (purchaseIds) => {
    setVerifyingPayment(true);
    try {
      const confirmResponse = await fetch(buildApiUrl('/summer-camps/purchases/confirm-paypal-payment'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: users_id,
          purchase_ids: purchaseIds,
          payment_method: 'gift_card',
          gift_card_code: giftCardInfo.code,
          gift_card_amount: getGiftCardApplied(),
        }),
      });
      const confirmData = await confirmResponse.json();
      if (confirmResponse.ok && confirmData.success) {
        setNotice({
          tone: 'success',
          title: 'Enrollment Paid',
          message: `Your camp enrollment was paid using your gift card. Balance remaining: $${Math.max(0, giftCardInfo.balance - getGiftCardApplied()).toFixed(2)}`,
          primaryLabel: 'Done',
          onPrimary: () => { setNotice(null); navigation.navigate('BrowseCamps', userInfo); },
        });
      } else {
        WebCompatibleAlert.alert('Error', confirmData.error || 'Could not confirm gift card payment. Please try again.');
      }
    } catch (error) {
      console.error('Error confirming camp gift card payment:', error);
      WebCompatibleAlert.alert('Error', 'Could not confirm your payment. Please try again.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedPaymentMethod) {
      WebCompatibleAlert.alert('Payment Method Required', 'Please select a payment method to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(buildApiUrl('/summer-camps/enroll'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: users_id,
          camp_id: cls.camp_id,
          learners: learnerList,
          extended_care_only: extendedCareOnly,
        }),
      });
      const data = await response.json();

      if (response.ok && data.success) {
        const purchaseIds = data.purchase_ids || [];
        const effectiveTotal = getEffectiveTotal();
        const message = extendedCareOnly
          ? `Extended Care for ${learnerList.length} learner(s) during ${cls.name} has been registered. No camp seat was reserved.`
          : `Your enrollment for ${learnerList.length} learner(s) in ${cls.name} has been submitted. If the week was full, any learners over capacity were automatically placed on the waitlist — we'll email you either way.`;

        if (purchaseIds.length > 0 && effectiveTotal <= 0 && giftCardInfo?.valid) {
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message: `${message}\n\nYour gift card covers the full amount. Completing payment now...`,
            primaryLabel: 'Confirm',
            onPrimary: () => { setNotice(null); confirmGiftCardOnlyCampPayment(purchaseIds); },
          });
        } else if (selectedPaymentMethod === 'paypal' && purchaseIds.length > 0 && rawTotal > 0) {
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message: `${message}\n\nNow let's complete your payment.${giftCardInfo?.valid ? ` Gift card will cover $${getGiftCardApplied().toFixed(2)} — PayPal for the remaining $${effectiveTotal.toFixed(2)}.` : ''}`,
            primaryLabel: 'Pay with PayPal',
            onPrimary: () => { setNotice(null); startCampPayPalCheckout(purchaseIds, effectiveTotal); },
            secondaryLabel: 'Pay Later',
            onSecondary: () => { setNotice(null); navigation.navigate('BrowseCamps', userInfo); },
          });
        } else {
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message,
            primaryLabel: 'Done',
            onPrimary: () => { setNotice(null); navigation.navigate('BrowseCamps', userInfo); },
          });
        }
      } else if (response.status === 409) {
        setSubmitting(false);
        setNotice({
          tone: 'warning',
          title: 'Already Enrolled',
          message: data.error || 'One or more selected children are already enrolled in this camp.',
          primaryLabel: 'Go Back',
          onPrimary: () => { setNotice(null); navigation.goBack(); },
        });
      } else {
        setSubmitting(false);
        setNotice({
          tone: 'warning',
          title: "Couldn't Submit Enrollment",
          message: data.message || data.error || 'Failed to submit enrollment',
          primaryLabel: 'Got it',
        });
      }
    } catch (error) {
      console.error('Error submitting camp enrollment:', error);
      setSubmitting(false);
      setNotice({ tone: 'warning', title: 'Network Error', message: 'Please check your connection and try again.', primaryLabel: 'Got it' });
    }
  };

  if (!cls.camp_id || learnerList.length === 0) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Payment</Text>
            <View style={styles.headerRight} />
          </View>
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No enrollment details found. Please go back and select your learners again.</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Payment</Text>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <Text style={styles.sectionTitle}>Booking Summary</Text>
            <Text style={styles.summaryClassName}>{cls.name}</Text>
            <Text style={styles.summarySubtitle}>
              {formatShortDate(cls.week_start_date)} – {formatShortDate(cls.week_end_date)}
            </Text>

            <View style={styles.divider} />

            <Text style={styles.summaryLabel}>Learners ({learnerList.length})</Text>
            {breakdownList.map((l, idx) => (
              <View key={idx} style={styles.learnerLine}>
                <Ionicons name="person" size={14} color={ACCENT_CYAN} />
                <Text style={styles.learnerLineText}>
                  {l.dependent ? `${l.dependent.first_name} ${l.dependent.last_name}` : `Learner ${idx + 1}`}
                  {l.addonLines && l.addonLines.length > 0
                    ? ` (+ ${l.addonLines.map((al) => `${al.quantity}x ${al.addon.name}`).join(', ')})`
                    : ''}
                </Text>
                <Text style={styles.learnerLinePrice}>${Number(l.price || 0).toFixed(2)}</Text>
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Total</Text>
              <Text style={styles.priceValue}>${rawTotal.toFixed(2)}</Text>
            </View>
            {getGiftCardApplied() > 0 && (
              <View style={[styles.priceRow, { marginTop: 4 }]}>
                <Text style={[styles.priceLabel, { color: ACCENT_CYAN, fontSize: 13 }]}>Gift Card</Text>
                <Text style={[styles.priceValue, { color: ACCENT_CYAN, fontSize: 16 }]}>-${getGiftCardApplied().toFixed(2)}</Text>
              </View>
            )}
            {getGiftCardApplied() > 0 && (
              <View style={[styles.priceRow, { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                <Text style={[styles.priceLabel, { fontWeight: '800' }]}>Due Now</Text>
                <Text style={[styles.priceValue, { color: getEffectiveTotal() <= 0 ? BRAND_GREEN : '#0f172a' }]}>
                  {getEffectiveTotal() <= 0 ? 'FREE' : `$${getEffectiveTotal().toFixed(2)}`}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Gift Card</Text>
            <View style={styles.codeRow}>
              <TextInput
                style={[styles.codeInput, giftCardInfo?.valid && styles.codeInputApplied]}
                placeholder="Enter code (e.g. SJIC-ABCD1234)"
                placeholderTextColor="#94a3b8"
                value={giftCardCode}
                onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); if (giftCardInfo) setGiftCardInfo(null); }}
                editable={!giftCardInfo?.valid}
                autoCapitalize="characters"
              />
              {giftCardInfo?.valid ? (
                <TouchableOpacity style={styles.codeRemoveBtn} onPress={() => { setGiftCardInfo(null); setGiftCardCode(''); }}>
                  <Ionicons name="close" size={18} color="#ef4444" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.codeApplyBtn, (!giftCardCode.trim() || validatingGiftCard) && { opacity: 0.5 }]}
                  onPress={handleApplyGiftCard}
                  disabled={!giftCardCode.trim() || validatingGiftCard}
                >
                  {validatingGiftCard ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyText}>Apply</Text>}
                </TouchableOpacity>
              )}
            </View>
            {giftCardError ? <Text style={styles.codeError}>{giftCardError}</Text> : null}
            {giftCardInfo?.valid && (
              <Text style={styles.codeSuccess}>
                Gift card applied — ${getGiftCardApplied().toFixed(2)} off (balance: ${giftCardInfo.balance.toFixed(2)})
              </Text>
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Payment Method</Text>
            {getPaymentMethods().map((method) => {
              const selected = selectedPaymentMethod === method.id;
              return (
                <TouchableOpacity
                  key={method.id}
                  style={[styles.paymentOption, selected && styles.paymentOptionSelected]}
                  onPress={() => setSelectedPaymentMethod(method.id)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.paymentIconWrap, { backgroundColor: `${method.color}1A` }]}>
                    <Ionicons name={method.icon} size={20} color={method.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paymentName}>{method.name}</Text>
                    <Text style={styles.paymentDescription}>{method.description}</Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={selected ? BRAND_GREEN : '#cbd5e1'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ height: 16 }} />
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.confirmButton, (submitting || !selectedPaymentMethod) && styles.confirmButtonDisabled]}
            onPress={handleConfirm}
            disabled={submitting || !selectedPaymentMethod}
            activeOpacity={0.9}
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.confirmButtonText}>
              {submitting
                ? 'Submitting...'
                : (giftCardInfo?.valid && getEffectiveTotal() <= 0)
                  ? 'Confirm & Pay with Gift Card'
                  : selectedPaymentMethod === 'paypal'
                    ? `Confirm & Pay $${getEffectiveTotal().toFixed(2)} with PayPal`
                    : 'Confirm Enrollment'}
            </Text>
          </TouchableOpacity>
        </View>

        {verifyingPayment && (
          <View style={styles.verifyingOverlay}>
            <View style={styles.verifyingCard}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
              <Text style={styles.verifyingText}>Verifying your PayPal payment...</Text>
            </View>
          </View>
        )}

        <InfoNoticeModal
          visible={!!notice}
          tone={notice?.tone}
          title={notice?.title}
          message={notice?.message}
          primaryLabel={notice?.primaryLabel}
          onPrimary={notice?.onPrimary}
          secondaryLabel={notice?.secondaryLabel}
          onSecondary={notice?.onSecondary}
          onClose={() => setNotice(null)}
        />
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
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  headerRight: { width: 40 },
  content: { flex: 1, paddingHorizontal: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  summaryClassName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  summarySubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 12 },
  summaryLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8 },
  learnerLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  learnerLineText: { flex: 1, fontSize: 13, color: '#0f172a', fontWeight: '600' },
  learnerLinePrice: { fontSize: 13, color: '#0f172a', fontWeight: '700' },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceLabel: { fontSize: 14, color: '#475569', fontWeight: '600' },
  priceValue: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  codeRow: { flexDirection: 'row', gap: 10 },
  codeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  codeInputApplied: { backgroundColor: '#f0fdf4', borderColor: BRAND_GREEN },
  codeApplyBtn: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  codeRemoveBtn: {
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeError: { fontSize: 12, color: '#ef4444', marginTop: 6, fontWeight: '600' },
  codeSuccess: { fontSize: 12, color: BRAND_GREEN, marginTop: 8, fontWeight: '700' },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  paymentOptionSelected: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  paymentIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  paymentName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  paymentDescription: { fontSize: 11, color: '#64748b', marginTop: 2 },
  footer: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  confirmButton: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmButtonDisabled: { backgroundColor: '#cbd5e1' },
  confirmButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  verifyingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyingCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 28, alignItems: 'center' },
  verifyingText: { fontSize: 14, color: '#0f172a', fontWeight: '600', marginTop: 12 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyText: { fontSize: 14, color: '#475569', textAlign: 'center' },
});

export default CampPaymentScreen;
