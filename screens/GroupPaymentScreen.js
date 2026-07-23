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

// GroupPaymentScreen — dedicated payment step for group-lesson enrollment,
// modeled on PaymentScreen.js's Booking Summary / Payment Method / Confirm
// layout for Private Lessons. Talks ONLY to the new, group-lesson-scoped
// /group-lessons/classes/<id>/enroll + /group-lessons/purchases/confirm-paypal-payment
// routes plus the generic /paypal/create-order + /paypal/capture-order routes —
// never touches private_lesson_bookings, lesson_packages, or booking_cart.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const dayLabel = (value) => {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[value] ?? '';
};
const formatTime = (time24) => {
  if (!time24) return '';
  const [hourStr, minute] = time24.split(':');
  let hour = parseInt(hourStr, 10);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
};

const GroupPaymentScreen = ({ navigation, route }) => {
  const { groupClass, learners, learnerLabels, userInfo } = route.params || {};
  const cls = groupClass || {};
  const { users_id, is_admin } = userInfo || {};
  const isAdmin = !!is_admin;
  const learnerList = learners || [];
  const labelList = learnerLabels || [];
  const totalPrice = Number(cls.price || 0) * learnerList.length;

  const [waitlistIfFull, setWaitlistIfFull] = useState(!!route.params?.waitlistIfFull);
  const [paypalEnabled, setPaypalEnabled] = useState(true);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [notice, setNotice] = useState(null);
  const [paypalCheckout, setPaypalCheckout] = useState(null); // { orderId, purchaseIds, amount } | null

  // Gift card state (available to all users)
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null);
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);
  const [giftCardError, setGiftCardError] = useState('');

  // Discount code state (admin only)
  const [discountCode, setDiscountCode] = useState('');
  const [discountInfo, setDiscountInfo] = useState(null);
  const [validatingDiscount, setValidatingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState('');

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

  // Gift card applied = min(gift card balance, total price)
  const getGiftCardApplied = () => {
    if (!giftCardInfo?.valid) return 0;
    return Math.min(giftCardInfo.balance, totalPrice);
  };

  // Discount applied to amount AFTER gift card (admin only)
  const getDiscountApplied = () => {
    if (!discountInfo?.valid || !discountInfo.discount_amount) return 0;
    const afterGC = totalPrice - getGiftCardApplied();
    return Math.min(discountInfo.discount_amount, afterGC);
  };

  // Effective amount the user pays via PayPal (or $0 if gift card covers all)
  const getEffectiveTotal = () => Math.max(0, totalPrice - getGiftCardApplied() - getDiscountApplied());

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

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) { setDiscountError('Please enter a discount code'); return; }
    setValidatingDiscount(true);
    setDiscountError('');
    try {
      const afterGC = totalPrice - getGiftCardApplied();
      const resp = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: discountCode.trim(), purchase_amount: afterGC, purchase_type: 'packages' }),
      });
      const data = await resp.json();
      if (data.valid) {
        setDiscountInfo(data);
        setDiscountError('');
      } else {
        setDiscountError(data.error || 'Invalid discount code');
        setDiscountInfo(null);
      }
    } catch {
      setDiscountError('Could not validate discount code. Please try again.');
    } finally {
      setValidatingDiscount(false);
    }
  };

  // Web-only: PayPal opens in a new tab pointed at /payment/success, which
  // posts { type: 'paypal_payment_success', order_id, status: 'approved' }
  // back to window.opener and closes itself. Listening for that message lets
  // us auto-capture the order instead of relying on a manual "I've Paid" tap
  // — this is the missing piece that left group-lesson PayPal orders stuck
  // in 'CREATED' / purchases stuck in 'pending'.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handlePayPalMessage = (event) => {
      if (event.data && event.data.type === 'paypal_payment_success' && paypalCheckout?.orderId) {
        setNotice(null);
        verifyGroupPayPalPayment(paypalCheckout);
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
      description: 'Your spot is reserved as pending payment — staff will confirm payment with you directly before your first session.',
      icon: 'time',
      color: '#FF9500',
    });
    return methods;
  };

  const startGroupPayPalCheckout = async (purchaseIds, amount) => {
    if (!purchaseIds.length || amount <= 0) return;
    try {
      const response = await fetch(buildApiUrl('/paypal/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          currency: 'USD',
          description: `${cls.name || 'Group Lesson'} - Enrollment Package`,
          booking_type: 'package_purchase',
          reference_id: `group_purchases_${purchaseIds.join('_')}`,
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
            onPrimary: () => { setNotice(null); verifyGroupPayPalPayment({ orderId: data.order_id, purchaseIds, amount }); },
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
      console.error('Error starting group lesson PayPal checkout:', error);
      WebCompatibleAlert.alert(
        'Network Error',
        'Could not start PayPal checkout. Your enrollment was recorded as pending — staff can help you complete payment.'
      );
    }
  };

  const verifyGroupPayPalPayment = async (checkoutOverride) => {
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
        const confirmResponse = await fetch(buildApiUrl('/group-lessons/purchases/confirm-paypal-payment'), {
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
            message: 'Your payment was completed and your enrollment is now marked as paid.',
            primaryLabel: 'Done',
            onPrimary: () => { setNotice(null); navigation.navigate('BrowseGroupLessons', userInfo); },
          });
          return;
        }
      }

      WebCompatibleAlert.alert(
        'Payment Not Completed Yet',
        'We couldn\'t confirm your PayPal payment yet. If you finished checkout in the PayPal window, please tap "I\'ve Paid" again in a moment.'
      );
    } catch (error) {
      console.error('Error verifying group lesson PayPal payment:', error);
      WebCompatibleAlert.alert('Error', 'Could not verify your payment. Please try again.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  // When gift card covers 100%, skip PayPal and confirm directly
  const confirmGiftCardOnlyPayment = async (purchaseIds) => {
    setVerifyingPayment(true);
    try {
      const confirmResponse = await fetch(buildApiUrl('/group-lessons/purchases/confirm-paypal-payment'), {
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
          message: `Your enrollment was paid using your gift card. Balance remaining: $${Math.max(0, giftCardInfo.balance - getGiftCardApplied()).toFixed(2)}`,
          primaryLabel: 'Done',
          onPrimary: () => { setNotice(null); navigation.navigate('BrowseGroupLessons', userInfo); },
        });
      } else {
        WebCompatibleAlert.alert('Error', confirmData.error || 'Could not confirm gift card payment. Please try again.');
      }
    } catch (error) {
      console.error('Error confirming gift card payment:', error);
      WebCompatibleAlert.alert('Error', 'Could not confirm your payment. Please try again.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleConfirm = async (forceWaitlist) => {
    if (!selectedPaymentMethod) {
      WebCompatibleAlert.alert('Payment Method Required', 'Please select a payment method to continue.');
      return;
    }
    const effectiveWaitlist = forceWaitlist != null ? forceWaitlist : waitlistIfFull;

    setSubmitting(true);
    try {
      const response = await fetch(buildApiUrl(`/group-lessons/classes/${cls.class_id}/enroll`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: users_id,
          payment_method: selectedPaymentMethod,
          waitlist_if_full: effectiveWaitlist,
          learners: learnerList,
        }),
      });
      const data = await response.json();

      if (response.ok) {
        const enrollments = data.enrollments || [];
        const enrolledCount = enrollments.filter((e) => e.status === 'enrolled').length;
        const waitlistedCount = enrollments.filter((e) => e.status === 'waitlisted').length;
        const lines = [];
        if (enrolledCount > 0) lines.push(`${enrolledCount} learner(s) enrolled — a confirmation email with a calendar invite is on its way.`);
        if (waitlistedCount > 0) lines.push(`${waitlistedCount} learner(s) added to the waitlist — we'll email you the moment a seat opens up.`);

        const purchaseIds = enrollments.map((e) => e.purchase_id).filter(Boolean);
        const rawTotal = enrollments.reduce((sum, e) => sum + Number(e.price || 0), 0);
        const effectiveTotal = getEffectiveTotal();

        if (purchaseIds.length > 0 && effectiveTotal <= 0 && giftCardInfo?.valid) {
          // Gift card covers 100% — no PayPal needed
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message: `${lines.join('\n\n')}\n\nYour gift card covers the full amount. Completing payment now...`,
            primaryLabel: 'Confirm',
            onPrimary: () => { setNotice(null); confirmGiftCardOnlyPayment(purchaseIds); },
          });
        } else if (selectedPaymentMethod === 'paypal' && purchaseIds.length > 0 && rawTotal > 0) {
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message: `${lines.join('\n\n')}\n\nNow let's complete your payment.${giftCardInfo?.valid ? ` Gift card will cover $${getGiftCardApplied().toFixed(2)} — PayPal for the remaining $${effectiveTotal.toFixed(2)}.` : ''}`,
            primaryLabel: 'Pay with PayPal',
            onPrimary: () => { setNotice(null); startGroupPayPalCheckout(purchaseIds, effectiveTotal); },
            secondaryLabel: 'Pay Later',
            onSecondary: () => { setNotice(null); navigation.navigate('BrowseGroupLessons', userInfo); },
          });
        } else {
          setSubmitting(false);
          setNotice({
            tone: 'success',
            title: 'Enrollment Submitted',
            message: lines.join('\n\n') || 'Your enrollment has been submitted.',
            primaryLabel: 'Done',
            onPrimary: () => { setNotice(null); navigation.navigate('BrowseGroupLessons', userInfo); },
          });
        }
      } else if (response.status === 409 && data.error === 'class_full') {
        setSubmitting(false);
        setNotice({
          tone: 'warning',
          title: 'Class Full',
          message: data.message || 'This class is full.',
          primaryLabel: 'Join Waitlist Instead',
          onPrimary: () => { setNotice(null); setWaitlistIfFull(true); handleConfirm(true); },
          secondaryLabel: 'Cancel',
          onSecondary: () => setNotice(null),
        });
      } else if (response.status === 409 && data.error === 'already_enrolled') {
        setSubmitting(false);
        setNotice({
          tone: 'info',
          title: 'Already on the Roster',
          message: data.message || 'One or more of the selected learners are already enrolled or on the waitlist for this class.',
          primaryLabel: 'Got it',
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
      console.error('Error submitting group enrollment:', error);
      setSubmitting(false);
      setNotice({ tone: 'warning', title: 'Network Error', message: 'Please check your connection and try again.', primaryLabel: 'Got it' });
    }
  };

  if (!cls.class_id || learnerList.length === 0) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Payment</Text>
            </View>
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
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>Payment</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryCard}>
            <Text style={styles.sectionTitle}>Booking Summary</Text>
            <Text style={styles.summaryClassName}>{cls.name}</Text>
            <Text style={styles.summarySubtitle}>{cls.subject_name}{cls.level_name ? ` · ${cls.level_name}` : ''} · {cls.season_name}</Text>
            {cls.day_of_week != null && (
              <View style={styles.detailRow}>
                <Ionicons name="calendar-outline" size={14} color="#64748b" />
                <Text style={styles.detailText}>
                  {dayLabel(cls.day_of_week)}s · {formatTime(cls.start_time)} · {cls.total_sessions} sessions
                </Text>
              </View>
            )}

            <View style={styles.divider} />

            <Text style={styles.summaryLabel}>Learners ({learnerList.length})</Text>
            {labelList.map((label, idx) => (
              <View key={idx} style={styles.learnerLine}>
                <Ionicons name="person" size={14} color={ACCENT_CYAN} />
                <Text style={styles.learnerLineText}>{label}</Text>
                <Text style={styles.learnerLinePrice}>${Number(cls.price || 0).toFixed(2)}</Text>
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Total ({learnerList.length}-lesson package{learnerList.length === 1 ? '' : 's'})</Text>
              <Text style={styles.priceValue}>${totalPrice.toFixed(2)}</Text>
            </View>
            {getGiftCardApplied() > 0 && (
              <View style={[styles.priceRow, { marginTop: 4 }]}>
                <Text style={[styles.priceLabel, { color: ACCENT_CYAN, fontSize: 13 }]}>Gift Card</Text>
                <Text style={[styles.priceValue, { color: ACCENT_CYAN, fontSize: 16 }]}>-${getGiftCardApplied().toFixed(2)}</Text>
              </View>
            )}
            {getDiscountApplied() > 0 && (
              <View style={[styles.priceRow, { marginTop: 4 }]}>
                <Text style={[styles.priceLabel, { color: BRAND_GREEN, fontSize: 13 }]}>Discount</Text>
                <Text style={[styles.priceValue, { color: BRAND_GREEN, fontSize: 16 }]}>-${getDiscountApplied().toFixed(2)}</Text>
              </View>
            )}
            {(getGiftCardApplied() > 0 || getDiscountApplied() > 0) && (
              <View style={[styles.priceRow, { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0' }]}>
                <Text style={[styles.priceLabel, { fontWeight: '800' }]}>Due Now</Text>
                <Text style={[styles.priceValue, { color: getEffectiveTotal() <= 0 ? BRAND_GREEN : '#0f172a' }]}>
                  {getEffectiveTotal() <= 0 ? 'FREE' : `$${getEffectiveTotal().toFixed(2)}`}
                </Text>
              </View>
            )}
          </View>

          {/* Gift Card */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Gift Card</Text>
            <View style={styles.codeRow}>
              <TextInput
                style={[styles.codeInput, giftCardInfo?.valid && styles.codeInputApplied]}
                placeholder="Enter code (e.g. SJIC-ABCD1234)"
                placeholderTextColor="#94a3b8"
                value={giftCardCode}
                onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); if (giftCardInfo) { setGiftCardInfo(null); setDiscountInfo(null); } }}
                editable={!giftCardInfo?.valid}
                autoCapitalize="characters"
              />
              {giftCardInfo?.valid ? (
                <TouchableOpacity style={styles.codeRemoveBtn} onPress={() => { setGiftCardInfo(null); setGiftCardCode(''); setDiscountInfo(null); }}>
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

          {/* Discount Code — admin only */}
          {isAdmin && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Discount Code</Text>
              <View style={styles.codeRow}>
                <TextInput
                  style={[styles.codeInput, discountInfo?.valid && styles.codeInputApplied]}
                  placeholder="Enter discount code"
                  placeholderTextColor="#94a3b8"
                  value={discountCode}
                  onChangeText={(t) => { setDiscountCode(t.toUpperCase()); setDiscountError(''); if (discountInfo) setDiscountInfo(null); }}
                  editable={!discountInfo?.valid}
                  autoCapitalize="characters"
                />
                {discountInfo?.valid ? (
                  <TouchableOpacity style={styles.codeRemoveBtn} onPress={() => { setDiscountInfo(null); setDiscountCode(''); }}>
                    <Ionicons name="close" size={18} color="#ef4444" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.codeApplyBtn, (!discountCode.trim() || validatingDiscount) && { opacity: 0.5 }]}
                    onPress={handleApplyDiscount}
                    disabled={!discountCode.trim() || validatingDiscount}
                  >
                    {validatingDiscount ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyText}>Apply</Text>}
                  </TouchableOpacity>
                )}
              </View>
              {discountError ? <Text style={styles.codeError}>{discountError}</Text> : null}
              {discountInfo?.valid && (
                <Text style={styles.codeSuccess}>
                  Discount applied — ${getDiscountApplied().toFixed(2)} off
                </Text>
              )}
            </View>
          )}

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
            onPress={() => handleConfirm()}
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
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  content: { flex: 1, paddingHorizontal: 20 },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 14, color: '#64748b', textAlign: 'center', lineHeight: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryClassName: { fontSize: 17, fontWeight: '800', color: '#0f172a', marginTop: 10 },
  summarySubtitle: { fontSize: 12, color: '#64748b', marginTop: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  detailText: { fontSize: 12, color: '#475569', marginLeft: 8, flex: 1 },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 14 },
  summaryLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  learnerLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  learnerLineText: { fontSize: 14, fontWeight: '600', color: '#0f172a', marginLeft: 8, flex: 1 },
  learnerLinePrice: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  priceValue: { fontSize: 20, fontWeight: '800', color: BRAND_GREEN },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: ACCENT_CYAN,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
  },
  paymentOptionSelected: { borderColor: BRAND_GREEN, borderWidth: 1.5, backgroundColor: '#f0fdf4' },
  paymentIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  paymentDescription: { fontSize: 12, color: '#64748b', marginTop: 2, lineHeight: 17 },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 16,
  },
  confirmButtonDisabled: { backgroundColor: '#94a3b8' },
  confirmButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 8 },
  verifyingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    minWidth: 220,
  },
  verifyingText: { marginTop: 14, fontSize: 14, fontWeight: '600', color: '#0f172a', textAlign: 'center' },
  codeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 },
  codeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  codeInputApplied: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  codeApplyBtn: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  codeRemoveBtn: {
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fef2f2',
  },
  codeError: { fontSize: 12, color: '#ef4444', marginTop: 6 },
  codeSuccess: { fontSize: 12, color: BRAND_GREEN, marginTop: 6, fontWeight: '600' },
});

export default GroupPaymentScreen;
