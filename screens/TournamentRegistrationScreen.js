import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  StyleSheet, SafeAreaView, KeyboardAvoidingView, Platform,
  ActivityIndicator, Linking, Modal,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

const IS_WEB = Platform.OS === 'web';

const C = {
  white:    '#ffffff',
  bg:       '#f5f6fa',
  charcoal: '#1c1917',
  stone:    '#78716c',
  stone2:   '#a8a29e',
  border:   '#e5e7eb',
  cyan:     '#0284c7',
  cyanLt:   '#e0f2fe',
  amber:    '#d97706',
  green:    '#059669',
  red:      '#dc2626',
  redLt:    '#fef2f2',
};

function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function formatTime(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return m ? `${hour}:${String(m).padStart(2,'0')} ${period}` : `${hour} ${period}`;
}

function computeApplicableFee(tournament) {
  const tiers = tournament?.pricing_tiers;
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return { fee: tournament?.entry_fee || 0, tierLabel: null, daysUntil: null };
  }
  const startDate = tournament.start_date;
  if (!startDate) {
    const sorted = [...tiers].sort((a, b) => a.days_before - b.days_before);
    return { fee: sorted[0].fee, tierLabel: sorted[0].label, daysUntil: null };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(`${startDate}T00:00:00`);
  const daysUntil = Math.floor((start - today) / 86400000);
  const sorted = [...tiers].sort((a, b) => b.days_before - a.days_before);
  const match = sorted.find(t => daysUntil >= Number(t.days_before));
  if (match) return { fee: Number(match.fee), tierLabel: match.label, daysUntil };
  const fallback = sorted[sorted.length - 1];
  return { fee: Number(fallback.fee), tierLabel: fallback.label, daysUntil };
}

export default function TournamentRegistrationScreen({ route, navigation }) {
  const { tournamentId } = route.params || {};

  const [tournament, setTournament] = useState(null);
  const [loadingTournament, setLoadingTournament] = useState(true);

  // Logged-in parent's identity -- RequireAuth only verifies the session,
  // it doesn't inject userInfo as a prop, so this mirrors the fallback
  // pattern in StudentSelectionScreen.js.
  const [userId, setUserId] = useState(route.params?.userInfo?.users_id || null);

  // Dependent picker -- registration is scoped to "my children" only,
  // matching group lessons / private lessons / camps.
  const [dependents, setDependents] = useState([]);
  const [loadingDependents, setLoadingDependents] = useState(true);
  const [selectedDependentId, setSelectedDependentId] = useState(null);

  // "Link as player" sub-flow for a dependent with no USCF ID on file yet
  const [linkModalDependent, setLinkModalDependent] = useState(null);
  const [linkUscfId, setLinkUscfId] = useState('');
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState('');

  const [section, setSection] = useState('');
  const [paymentChoice, setPaymentChoice] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paypalCheckout, setPaypalCheckout] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [registeredName, setRegisteredName] = useState('');
  const [registrationStatus, setRegistrationStatus] = useState('registered');

  // Gift cards are only offered when the 'gift_cards' feature flag is on --
  // discount codes have no such flag and are always available. Mirrors
  // AdminGroupEnrollmentScreen.js / RegisterParticipantScreen.js.
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null);
  const [giftCardError, setGiftCardError] = useState('');
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);

  const [discountCode, setDiscountCode] = useState('');
  const [discountInfo, setDiscountInfo] = useState(null);
  const [discountError, setDiscountError] = useState('');
  const [validatingDiscount, setValidatingDiscount] = useState(false);

  useEffect(() => { fetchTournament(); }, []);
  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftCardsEnabled).catch(() => setGiftCardsEnabled(false));
  }, []);

  useEffect(() => {
    const resolveUserId = async () => {
      let id = route.params?.userInfo?.users_id;
      if (!id) {
        const stored = await AsyncStorage.getItem('userInfo');
        if (stored) id = JSON.parse(stored).users_id;
      }
      setUserId(id || null);
    };
    resolveUserId();
  }, []);

  useEffect(() => {
    if (userId) fetchDependents();
  }, [userId]);

  // Web PayPal message listener
  useEffect(() => {
    if (!IS_WEB) return;
    const handler = (ev) => {
      if (ev.data?.type === 'paypal_payment_success') {
        handlePaypalCallback(ev.data.order_id, ev.data.transaction_id);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [paypalCheckout]);

  const fetchTournament = async () => {
    try {
      setLoadingTournament(true);
      const res = await fetch(buildApiUrl(`public/tournaments/${tournamentId}`));
      const data = await res.json();
      if (res.ok) {
        setTournament(data.tournament);
        const secs = (data.tournament?.sections || '').split(',').map(s => s.trim()).filter(Boolean);
        if (secs.length === 1) setSection(secs[0]);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not load tournament.');
      }
    } catch {
      WebCompatibleAlert.alert('Network Error', 'Could not load tournament details.');
    } finally {
      setLoadingTournament(false);
    }
  };

  const fetchDependents = async () => {
    try {
      setLoadingDependents(true);
      const res = await authFetch(`/dependents/${userId}`);
      const data = await res.json();
      if (res.ok) {
        const list = data.dependents || [];
        setDependents(list);
        if (list.length === 1) setSelectedDependentId(list[0].dependent_id);
      }
    } catch {
      // non-fatal -- form just shows no dependents
    } finally {
      setLoadingDependents(false);
    }
  };

  const sections = tournament
    ? (tournament.sections || '').split(',').map(s => s.trim()).filter(Boolean)
    : [];

  const { fee: computedFee, tierLabel, daysUntil } = tournament
    ? computeApplicableFee(tournament)
    : { fee: 0, tierLabel: null, daysUntil: null };

  const selectedDependent = dependents.find(d => d.dependent_id === selectedDependentId) || null;

  const getGiftCardApplied = () => (giftCardInfo?.valid ? Math.min(giftCardInfo.balance, computedFee) : 0);
  const getDiscountApplied = () => (discountInfo?.valid ? discountInfo.discount_amount : 0);
  const getFinalTotal = () => Math.max(0, computedFee - getGiftCardApplied() - getDiscountApplied());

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

  const handleRemoveGiftCard = () => {
    setGiftCardCode(''); setGiftCardInfo(null); setGiftCardError('');
    setDiscountInfo(null);
  };

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) { setDiscountError('Please enter a discount code'); return; }
    setValidatingDiscount(true);
    setDiscountError('');
    try {
      const afterGiftCard = computedFee - getGiftCardApplied();
      const resp = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: discountCode.trim(), purchase_amount: afterGiftCard, purchase_type: 'tournament' }),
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

  const handleRemoveDiscount = () => {
    setDiscountCode(''); setDiscountInfo(null); setDiscountError('');
  };

  const openLinkModal = (dependent) => {
    setLinkModalDependent(dependent);
    setLinkUscfId('');
    setLinkError('');
  };

  const handleLinkPlayer = async () => {
    if (!linkUscfId.trim()) { setLinkError('Please enter a USCF ID'); return; }
    setLinkSubmitting(true);
    setLinkError('');
    try {
      const res = await authFetch(`/dependents/${linkModalDependent.dependent_id}/link-player`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uscf_id: linkUscfId.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkError(data.error || 'Could not link player. Please try again.');
        return;
      }
      const linkedId = linkModalDependent.dependent_id;
      setLinkModalDependent(null);
      await fetchDependents();
      setSelectedDependentId(linkedId);
    } catch {
      setLinkError('Network error. Please try again.');
    } finally {
      setLinkSubmitting(false);
    }
  };

  const validate = () => {
    if (!selectedDependentId) { WebCompatibleAlert.alert('Required', 'Please select which child you are registering.'); return false; }
    if (!selectedDependent?.is_registered_player) {
      WebCompatibleAlert.alert('USCF ID Required', 'This child needs to be registered as a player (have a USCF ID on file) before registering for a tournament.');
      return false;
    }
    if (sections.length > 1 && !section) { WebCompatibleAlert.alert('Required', 'Please select a section.'); return false; }
    if (!paymentChoice && getFinalTotal() > 0) { WebCompatibleAlert.alert('Required', 'Please choose a payment method.'); return false; }
    return true;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const body = {
        dependent_id: selectedDependentId,
        section: section || sections[0] || '',
        payment_method: paymentChoice || (getFinalTotal() <= 0 ? 'gift_card' : 'pending'),
        discount_code: discountInfo?.valid ? discountInfo.code : null,
        discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
        gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
        gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
      };
      const res = await authFetch(`/tournaments/${tournamentId}/register-dependent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        WebCompatibleAlert.alert('Registration Failed', data.message || data.error || 'Could not register. Please try again.');
        return;
      }

      setRegisteredName(data.player_name || `${selectedDependent?.first_name || ''} ${selectedDependent?.last_name || ''}`.trim());
      setRegistrationStatus(data.status || 'registered');

      if (paymentChoice === 'paypal' && data.amount_due > 0) {
        await startPaypalCheckout(data);
      } else {
        setSubmitted(true);
      }
    } catch {
      WebCompatibleAlert.alert('Network Error', 'Could not submit registration. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const startPaypalCheckout = async (regData) => {
    try {
      const res = await fetch(buildApiUrl('paypal/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: regData.amount_due,
          booking_type: 'tournament_registration',
          reference_id: `tournament_reg_${tournamentId}_${regData.uscf_id}_${regData.email}`,
          currency: 'USD',
          description: `Tournament Entry — ${tournament?.name_of_tournament || ''}`,
        }),
      });
      const order = await res.json();
      if (!res.ok || !order.approval_url) {
        WebCompatibleAlert.alert('PayPal Error', 'Could not create PayPal order. Please try again.');
        return;
      }
      setPaypalCheckout({
        orderId: order.order_id,
        uscfId: regData.uscf_id,
        email: regData.email,
        amount: regData.amount_due,
      });
      if (IS_WEB) {
        window.open(order.approval_url, '_blank', 'width=500,height=700');
      } else {
        await Linking.openURL(order.approval_url);
      }
    } catch {
      WebCompatibleAlert.alert('PayPal Error', 'Could not open PayPal checkout.');
    }
  };

  const handlePaypalCallback = async (orderId, transactionId) => {
    if (!paypalCheckout) return;
    setVerifyingPayment(true);
    try {
      const res = await fetch(buildApiUrl('public/tournaments/registrations/confirm-paypal-payment'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournament_id: tournamentId,
          uscf_id: paypalCheckout.uscfId,
          email: paypalCheckout.email,
          order_id: orderId || paypalCheckout.orderId,
          transaction_id: transactionId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPaypalCheckout(null);
        setSubmitted(true);
      } else {
        WebCompatibleAlert.alert('Payment Pending', 'Your registration is saved but payment could not be confirmed automatically. Staff will verify your payment.');
        setPaypalCheckout(null);
        setSubmitted(true);
      }
    } catch {
      WebCompatibleAlert.alert('Error', 'Could not confirm payment. Please contact staff.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleManualPaypalConfirm = () => {
    handlePaypalCallback(paypalCheckout?.orderId, null);
  };

  // ─── Success screen ───────────────────────────────────────────────────────
  if (submitted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successWrap}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark-circle" size={72} color={C.green} />
          </View>
          <Text style={styles.successTitle}>
            {registrationStatus === 'waitlisted' ? "You're on the Waitlist" : 'Registration Complete!'}
          </Text>
          <Text style={styles.successSub}>
            {registrationStatus === 'waitlisted'
              ? <>{registeredName} has been added to the waitlist for{'\n'}
                  <Text style={{ fontWeight: '700' }}>{tournament?.name_of_tournament}</Text>, which is currently full.</>
              : <>{registeredName} has been registered for{'\n'}
                  <Text style={{ fontWeight: '700' }}>{tournament?.name_of_tournament}</Text>.</>}
          </Text>
          {registrationStatus === 'waitlisted' && (
            <View style={styles.successNote}>
              <Ionicons name="information-circle-outline" size={18} color={C.cyan} />
              <Text style={styles.successNoteText}>You'll be registered automatically if a spot opens up.</Text>
            </View>
          )}
          {paymentChoice === 'door' && (
            <View style={styles.successNote}>
              <Ionicons name="information-circle-outline" size={18} color={C.cyan} />
              <Text style={styles.successNoteText}>Payment will be collected at the door.</Text>
            </View>
          )}
          <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.doneBtnText}>Back to Tournaments</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── PayPal pending screen ────────────────────────────────────────────────
  if (paypalCheckout) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successWrap}>
          {verifyingPayment ? (
            <>
              <ActivityIndicator size="large" color={C.cyan} />
              <Text style={[styles.successSub, { marginTop: 20 }]}>Confirming payment...</Text>
            </>
          ) : (
            <>
              <Ionicons name="logo-paypal" size={56} color="#003087" />
              <Text style={styles.successTitle}>Complete Payment</Text>
              <Text style={styles.successSub}>
                Complete your PayPal payment in the browser window that opened.{'\n'}
                Amount: <Text style={{ fontWeight: '700' }}>${paypalCheckout.amount?.toFixed(2)}</Text>
              </Text>
              <TouchableOpacity style={styles.doneBtn} onPress={handleManualPaypalConfirm}>
                <Text style={styles.doneBtnText}>I've Completed Payment</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setPaypalCheckout(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ─── Loading ──────────────────────────────────────────────────────────────
  if (loadingTournament) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={C.charcoal} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Register</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={C.cyan} />
        </View>
      </SafeAreaView>
    );
  }

  // ─── Main form ────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={C.charcoal} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Register</Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={IS_WEB ? undefined : Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          {/* Tournament banner */}
          <View style={styles.tournamentCard}>
            <Text style={styles.tournamentLabel}>TOURNAMENT</Text>
            <Text style={styles.tournamentName}>{tournament?.name_of_tournament}</Text>
            {(tournament?.start_date || tournament?.start_time) && (
              <Text style={styles.tournamentDate}>
                {[formatDisplayDate(tournament.start_date), formatTime(tournament.start_time)]
                  .filter(Boolean).join(' at ')}
              </Text>
            )}
            {tournament?.venue_name && (
              <Text style={styles.tournamentVenue}>{tournament.venue_name}</Text>
            )}
            {computedFee > 0 && (
              <View style={{ gap: 4 }}>
                <View style={styles.feePill}>
                  <Text style={styles.feePillText}>Entry Fee: ${computedFee.toFixed(2)}</Text>
                </View>
                {tierLabel && (
                  <Text style={styles.tierNote}>
                    {tierLabel} rate
                    {daysUntil !== null ? ` — ${daysUntil} day${daysUntil !== 1 ? 's' : ''} until tournament` : ''}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Who's registering */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>WHO'S REGISTERING? <Text style={styles.req}>*</Text></Text>

            {loadingDependents ? (
              <ActivityIndicator size="small" color={C.cyan} style={{ marginVertical: 8 }} />
            ) : dependents.length === 0 ? (
              <Text style={styles.sectionHint}>
                You don't have any children on file yet. Add one from your profile before registering for a tournament.
              </Text>
            ) : (
              <View style={{ gap: 10 }}>
                {dependents.map(dep => {
                  const isSelected = selectedDependentId === dep.dependent_id;
                  return (
                    <View key={dep.dependent_id}>
                      <TouchableOpacity
                        style={[styles.depOption, isSelected && styles.depOptionSelected]}
                        onPress={() => setSelectedDependentId(dep.dependent_id)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.radioOuter}>
                          {isSelected && <View style={styles.radioInner} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.depName}>{dep.first_name} {dep.last_name}</Text>
                          {dep.is_registered_player ? (
                            <Text style={styles.depSub}>USCF ID: {dep.player_uscf_id}{dep.player_rating ? ` · Rating: ${dep.player_rating}` : ''}</Text>
                          ) : (
                            <Text style={styles.depSubWarning}>No USCF ID on file</Text>
                          )}
                        </View>
                        {dep.is_registered_player && <Ionicons name="checkmark-circle" size={20} color={C.green} />}
                      </TouchableOpacity>
                      {!dep.is_registered_player && (
                        <TouchableOpacity style={styles.linkPlayerBtn} onPress={() => openLinkModal(dep)}>
                          <Ionicons name="add-circle-outline" size={16} color={C.cyan} />
                          <Text style={styles.linkPlayerBtnText}>Register {dep.first_name} as a player</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {selectedDependent && !selectedDependent.is_registered_player && (
              <View style={styles.uscfWarning}>
                <Ionicons name="information-circle-outline" size={16} color={C.cyan} />
                <Text style={styles.uscfWarningText}>
                  A USCF ID is required to participate in rated tournaments. Tap "Register as a player" above,
                  or visit uschess.org to get one.
                </Text>
              </View>
            )}
          </View>

          {/* Section selector */}
          {sections.length > 1 && (
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>SECTION <Text style={styles.req}>*</Text></Text>
              <View style={styles.chipsRow}>
                {sections.map(s => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.chip, section === s && styles.chipSelected]}
                    onPress={() => setSection(s)}
                  >
                    <Text style={[styles.chipText, section === s && styles.chipTextSelected]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Discount & Gift Card */}
          {computedFee > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>DISCOUNT & GIFT CARD (OPTIONAL)</Text>

              {giftCardsEnabled && (
                <View style={styles.codeBlock}>
                  <Text style={styles.codeBlockLabel}>Gift Card</Text>
                  <View style={styles.codeRow}>
                    <TextInput
                      style={[styles.codeInput, giftCardInfo?.valid && styles.codeInputApplied]}
                      placeholder="SJIC-XXXXXXXX"
                      placeholderTextColor={C.stone2}
                      autoCapitalize="characters"
                      value={giftCardCode}
                      onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); if (giftCardInfo) { setGiftCardInfo(null); setDiscountInfo(null); } }}
                      editable={!giftCardInfo?.valid}
                    />
                    {giftCardInfo?.valid ? (
                      <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveGiftCard}>
                        <Ionicons name="close" size={16} color={C.red} />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.codeApplyBtn, (!giftCardCode.trim() || validatingGiftCard) && { opacity: 0.5 }]}
                        onPress={handleApplyGiftCard}
                        disabled={!giftCardCode.trim() || validatingGiftCard}
                      >
                        {validatingGiftCard ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                      </TouchableOpacity>
                    )}
                  </View>
                  {!!giftCardError && <Text style={styles.codeErrorText}>{giftCardError}</Text>}
                  {giftCardInfo?.valid && (
                    <Text style={styles.codeSuccessText}>
                      <Ionicons name="checkmark-circle" size={12} color={C.green} /> Gift card applied — ${getGiftCardApplied().toFixed(2)} off (balance: ${Number(giftCardInfo.balance).toFixed(2)})
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.codeBlock}>
                <Text style={styles.codeBlockLabel}>Discount Code</Text>
                <View style={styles.codeRow}>
                  <TextInput
                    style={[styles.codeInput, discountInfo?.valid && styles.codeInputApplied]}
                    placeholder="e.g. SUMMER10"
                    placeholderTextColor={C.stone2}
                    autoCapitalize="characters"
                    value={discountCode}
                    onChangeText={(t) => { setDiscountCode(t.toUpperCase()); setDiscountError(''); if (discountInfo) setDiscountInfo(null); }}
                    editable={!discountInfo?.valid}
                  />
                  {discountInfo?.valid ? (
                    <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveDiscount}>
                      <Ionicons name="close" size={16} color={C.red} />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.codeApplyBtn, (!discountCode.trim() || validatingDiscount) && { opacity: 0.5 }]}
                      onPress={handleApplyDiscount}
                      disabled={!discountCode.trim() || validatingDiscount}
                    >
                      {validatingDiscount ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                    </TouchableOpacity>
                  )}
                </View>
                {!!discountError && <Text style={styles.codeErrorText}>{discountError}</Text>}
                {discountInfo?.valid && (
                  <Text style={styles.codeSuccessText}>
                    <Ionicons name="checkmark-circle" size={12} color={C.green} /> {discountInfo.description || 'Discount applied!'} (-${discountInfo.discount_amount.toFixed(2)})
                  </Text>
                )}
              </View>

              {(getGiftCardApplied() > 0 || getDiscountApplied() > 0) && (
                <View style={styles.totalBreakdownBox}>
                  <View style={styles.totalBreakdownRow}>
                    <Text style={styles.totalBreakdownLabel}>Entry fee</Text>
                    <Text style={styles.totalBreakdownValue}>${computedFee.toFixed(2)}</Text>
                  </View>
                  {getGiftCardApplied() > 0 && (
                    <View style={styles.totalBreakdownRow}>
                      <Text style={[styles.totalBreakdownLabel, { color: C.green }]}>Gift Card</Text>
                      <Text style={[styles.totalBreakdownValue, { color: C.green }]}>-${getGiftCardApplied().toFixed(2)}</Text>
                    </View>
                  )}
                  {getDiscountApplied() > 0 && (
                    <View style={styles.totalBreakdownRow}>
                      <Text style={[styles.totalBreakdownLabel, { color: C.green }]}>Discount</Text>
                      <Text style={[styles.totalBreakdownValue, { color: C.green }]}>-${getDiscountApplied().toFixed(2)}</Text>
                    </View>
                  )}
                  <View style={[styles.totalBreakdownRow, { marginTop: 4 }]}>
                    <Text style={[styles.totalBreakdownLabel, { fontWeight: '700', color: C.charcoal }]}>Total due</Text>
                    <Text style={[styles.totalBreakdownValue, { fontWeight: '700', color: C.charcoal }]}>${getFinalTotal().toFixed(2)}</Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Payment */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>PAYMENT</Text>
            {computedFee > 0 && getFinalTotal() <= 0 ? (
              <Text style={styles.freeText}>Fully covered by your gift card — no payment needed.</Text>
            ) : computedFee > 0 ? (
              <View style={styles.paymentOptions}>
                <TouchableOpacity
                  style={[styles.payOption, paymentChoice === 'paypal' && styles.payOptionSelected]}
                  onPress={() => setPaymentChoice('paypal')}
                >
                  <View style={styles.radioOuter}>
                    {paymentChoice === 'paypal' && <View style={styles.radioInner} />}
                  </View>
                  <View>
                    <Text style={styles.payOptionTitle}>Pay with PayPal</Text>
                    <Text style={styles.payOptionSub}>Secure online payment</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.payOption, paymentChoice === 'door' && styles.payOptionSelected]}
                  onPress={() => setPaymentChoice('door')}
                >
                  <View style={styles.radioOuter}>
                    {paymentChoice === 'door' && <View style={styles.radioInner} />}
                  </View>
                  <View>
                    <Text style={styles.payOptionTitle}>Pay at the Door</Text>
                    <Text style={styles.payOptionSub}>Cash accepted on tournament day</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.freeText}>This tournament has no entry fee.</Text>
            )}
          </View>

          {/* Submit */}
          <TouchableOpacity
            style={[styles.submitBtn, (submitting || !selectedDependent?.is_registered_player) && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !selectedDependent?.is_registered_player}
          >
            {submitting
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.submitBtnText}>Submit Registration</Text>
            }
          </TouchableOpacity>

          <View style={{ height: 32 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Link-as-player modal */}
      <Modal visible={!!linkModalDependent} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              Register {linkModalDependent?.first_name} as a Player
            </Text>
            <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
              <Text style={styles.sectionHint}>
                Enter the US Chess Federation (USCF) ID on file for {linkModalDependent?.first_name}.
                Don't have one? Visit uschess.org to get one first.
              </Text>
              <View style={styles.fieldWrap}>
                <Text style={styles.fieldLabel}>USCF ID</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={linkUscfId}
                  onChangeText={(t) => { setLinkUscfId(t); setLinkError(''); }}
                  placeholder="e.g. 12345678"
                  placeholderTextColor={C.stone2}
                  keyboardType="numeric"
                  autoFocus
                />
              </View>
              {!!linkError && <Text style={styles.codeErrorText}>{linkError}</Text>}
              <TouchableOpacity
                style={[styles.submitBtn, (linkSubmitting || !linkUscfId.trim()) && styles.submitBtnDisabled, { marginTop: 8 }]}
                onPress={handleLinkPlayer}
                disabled={linkSubmitting || !linkUscfId.trim()}
              >
                {linkSubmitting
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.submitBtnText}>Save</Text>
                }
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setLinkModalDependent(null)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backBtn: { padding: 4 },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: C.charcoal,
  },
  scroll: { paddingHorizontal: 16, paddingTop: 16 },

  // Tournament banner
  tournamentCard: {
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  tournamentLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: C.cyan,
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  tournamentName: {
    fontSize: 20,
    fontWeight: '800',
    color: C.charcoal,
    marginBottom: 4,
  },
  tournamentDate: { fontSize: 13, color: C.stone, marginBottom: 2 },
  tournamentVenue: { fontSize: 13, color: C.stone, marginBottom: 8 },
  feePill: {
    alignSelf: 'flex-start',
    backgroundColor: C.cyanLt,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 4,
  },
  feePillText: { fontSize: 13, fontWeight: '600', color: C.cyan },
  tierNote: { fontSize: 11, color: C.stone, marginTop: 2, fontStyle: 'italic' },

  // Section blocks
  section: {
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: C.stone,
    letterSpacing: 1.5,
    marginBottom: 14,
  },
  sectionHint: { fontSize: 12, color: C.stone2, marginBottom: 12, marginTop: -8 },
  codeBlock: { marginBottom: 14 },
  codeBlockLabel: { fontSize: 13, fontWeight: '600', color: C.charcoal, marginBottom: 6 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: C.charcoal,
    backgroundColor: C.bg,
  },
  codeInputApplied: { borderColor: C.green, backgroundColor: '#f0fdf4', color: C.green },
  codeApplyBtn: {
    backgroundColor: C.cyan,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  codeRemoveBtn: {
    backgroundColor: C.redLt,
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeErrorText: { color: C.red, fontSize: 12, marginTop: 6 },
  codeSuccessText: { color: C.green, fontSize: 12, marginTop: 6, fontWeight: '600' },
  totalBreakdownBox: { backgroundColor: C.bg, borderRadius: 10, padding: 12, marginTop: 4 },
  totalBreakdownRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalBreakdownLabel: { fontSize: 13, color: C.stone },
  totalBreakdownValue: { fontSize: 13, color: C.stone },
  req: { color: C.red },

  // Dependent picker
  depOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
  },
  depOptionSelected: { borderColor: C.cyan, backgroundColor: C.cyanLt },
  depName: { fontSize: 14, fontWeight: '600', color: C.charcoal },
  depSub: { fontSize: 12, color: C.stone, marginTop: 2 },
  depSubWarning: { fontSize: 12, color: C.amber, marginTop: 2, fontWeight: '600' },
  linkPlayerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    marginLeft: 4,
  },
  linkPlayerBtnText: { fontSize: 13, color: C.cyan, fontWeight: '600' },

  // Form fields (used by link-as-player modal)
  fieldWrap: { marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: C.stone, marginBottom: 6 },
  fieldInput: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    fontSize: 15,
    color: C.charcoal,
    paddingVertical: 8,
  },

  // USCF warning
  uscfWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.cyanLt,
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  uscfWarningText: { flex: 1, fontSize: 12, color: C.cyan, lineHeight: 18 },

  // Section chips
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipSelected: { backgroundColor: C.cyan, borderColor: C.cyan },
  chipText: { fontSize: 14, color: C.stone },
  chipTextSelected: { color: C.white, fontWeight: '600' },

  // Payment
  paymentOptions: { gap: 10 },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
  },
  payOptionSelected: { borderColor: C.cyan, backgroundColor: C.cyanLt },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.cyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.cyan },
  payOptionTitle: { fontSize: 14, fontWeight: '600', color: C.charcoal },
  payOptionSub: { fontSize: 12, color: C.stone, marginTop: 2 },
  freeText: { fontSize: 14, color: C.green, fontWeight: '600' },

  // Submit
  submitBtn: {
    backgroundColor: C.cyan,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 8,
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },

  // Success
  successWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  successIcon: { marginBottom: 16 },
  successTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: C.charcoal,
    textAlign: 'center',
    marginBottom: 12,
  },
  successSub: {
    fontSize: 15,
    color: C.stone,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  successNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.cyanLt,
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
    maxWidth: 320,
  },
  successNoteText: { flex: 1, fontSize: 13, color: C.cyan },
  doneBtn: {
    backgroundColor: C.cyan,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    marginTop: 8,
  },
  doneBtnText: { color: C.white, fontSize: 16, fontWeight: '700' },
  cancelBtn: { marginTop: 12, padding: 12 },
  cancelBtnText: { fontSize: 14, color: C.stone },

  // Modal (shared by link-as-player)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: C.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
    paddingTop: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: C.charcoal,
    textAlign: 'center',
    marginBottom: 12,
    paddingHorizontal: 20,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  modalItemText: { fontSize: 15, color: C.charcoal },
  modalCancel: {
    padding: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  modalCancelText: { fontSize: 15, color: C.red, fontWeight: '600' },
});
