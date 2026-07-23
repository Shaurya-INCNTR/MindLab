import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  Platform,
  Linking,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl, webFetch } from '../config/apiConfig.web';
import ActivityTracker from '../utils/ActivityTracker';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import InfoNoticeModal from '../components/InfoNoticeModal';
import { authFetch } from '../utils/authFetch';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DANGER_RED = '#dc2626';
const AMOUNT_PRESETS = [25, 50, 100, 150, 200];
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 500;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

// Steps: verify → amount → recipient → pay → done (4 numbered steps)
const STEP_INDEX = { verify: 1, amount: 2, recipient: 3, pay: 4 };

const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((val || '').trim());

const BuyGiftCardScreen = ({ navigation, route }) => {
  const { firstname, lastname, email, communication_email, users_id } = route.params || {};

  // Fetch communication_email fresh from the server so it's always correct
  // regardless of what was passed in route params (which may be stale).
  const [selfEmail, setSelfEmail] = useState(
    (communication_email || email || '').trim().toLowerCase()
  );
  useEffect(() => {
    authFetch('/session/me').then(async (res) => {
      if (!res.ok) return;
      const data = await res.json();
      const commEmail = (data.communication_email || data.email || '').trim().toLowerCase();
      if (commEmail) setSelfEmail(commEmail);
    }).catch(() => {});
  }, []);

  const [step, setStep] = useState('verify');

  // --- verify step ---
  const [otpSent, setOtpSent] = useState(false);
  const [typedEmail, setTypedEmail] = useState('');
  const [maskedEmail, setMaskedEmail] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState(null);

  // --- amount step ---
  const [selectedAmount, setSelectedAmount] = useState(null);
  const [customAmount, setCustomAmount] = useState('');

  // --- recipient step ---
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientEmailConfirm, setRecipientEmailConfirm] = useState('');
  const [recipientEmailError, setRecipientEmailError] = useState('');
  const [showFraudWarning, setShowFraudWarning] = useState(false);

  // --- pay step ---
  const [paypalCheckout, setPaypalCheckout] = useState(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // --- done step ---
  const [giftCardCode, setGiftCardCode] = useState(null);
  const [purchasedAmount, setPurchasedAmount] = useState(null);
  const [finalRecipientEmail, setFinalRecipientEmail] = useState('');

  const [notice, setNotice] = useState(null);

  const finalAmount = selectedAmount != null ? selectedAmount : parseFloat(customAmount);
  const amountValid = !isNaN(finalAmount) && finalAmount >= MIN_AMOUNT && finalAmount <= MAX_AMOUNT;

  // OTP resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Web-only: auto-capture when PayPal tab posts back
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const handlePayPalMessage = (event) => {
      if (event.data && event.data.type === 'paypal_payment_success' && paypalCheckout?.orderId) {
        setNotice(null);
        verifyAndConfirmPayment(paypalCheckout);
      }
    };
    window.addEventListener('message', handlePayPalMessage);
    return () => window.removeEventListener('message', handlePayPalMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paypalCheckout]);

  // ─── Verify step ────────────────────────────────────────────────────────────

  const handleSendOtp = async () => {
    const emailToSend = typedEmail.trim().toLowerCase();
    if (!emailToSend) {
      WebCompatibleAlert.alert('Email Required', 'Please enter your email address.');
      return;
    }
    setSendingOtp(true);
    try {
      const response = await authFetch('/gift-cards/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email: emailToSend }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setOtpSent(true);
        setMaskedEmail(data.masked_email || emailToSend);
        setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
        setNotice({
          tone: 'success',
          title: 'Verification Code Sent',
          message: data.message || `A verification code has been sent to ${data.masked_email}.`,
          primaryLabel: 'Got it',
        });
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to send verification code. Please try again.');
      }
    } catch (error) {
      WebCompatibleAlert.alert('Network Error', 'Could not send verification code. Please check your connection and try again.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.trim().length !== 6) {
      WebCompatibleAlert.alert('Code Required', 'Please enter the 6-digit verification code sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      const response = await authFetch('/gift-cards/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ otp_code: otpCode.trim() }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setVerificationToken(data.verification_token);
        setStep('amount');
      } else {
        WebCompatibleAlert.alert('Verification Failed', data.error || 'Incorrect verification code. Please try again.');
      }
    } catch (error) {
      WebCompatibleAlert.alert('Network Error', 'Could not verify your code. Please check your connection and try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  // ─── Amount step ─────────────────────────────────────────────────────────────

  const handleSelectPreset = (amount) => {
    setSelectedAmount(amount);
    setCustomAmount('');
  };

  const handleCustomAmountChange = (text) => {
    setCustomAmount(text.replace(/[^0-9.]/g, ''));
    setSelectedAmount(null);
  };

  const handleContinueToRecipient = () => {
    if (!amountValid) {
      WebCompatibleAlert.alert('Invalid Amount', `Please choose an amount between $${MIN_AMOUNT} and $${MAX_AMOUNT}.`);
      return;
    }
    setStep('recipient');
  };

  // ─── Recipient step ──────────────────────────────────────────────────────────

  const handleUseSelfEmail = () => {
    setRecipientEmail(selfEmail);
    setRecipientEmailConfirm(selfEmail);
    setRecipientEmailError('');
  };

  const handleRecipientEmailChange = (val) => {
    setRecipientEmail(val);
    setRecipientEmailError('');
  };

  const handleRecipientEmailConfirmChange = (val) => {
    setRecipientEmailConfirm(val);
    setRecipientEmailError('');
  };

  const handleContinueFromRecipient = () => {
    const r1 = recipientEmail.trim().toLowerCase();
    const r2 = recipientEmailConfirm.trim().toLowerCase();

    if (!r1 || !isValidEmail(r1)) {
      setRecipientEmailError('Please enter a valid recipient email address.');
      return;
    }
    if (!r2 || !isValidEmail(r2)) {
      setRecipientEmailError('Please confirm the recipient email address.');
      return;
    }
    if (r1 !== r2) {
      setRecipientEmailError('The email addresses you entered do not match. Please check and try again.');
      return;
    }
    setRecipientEmailError('');
    setShowFraudWarning(true);
  };

  const handleConfirmFraudWarning = () => {
    setShowFraudWarning(false);
    setStep('pay');
  };

  // ─── Pay step ────────────────────────────────────────────────────────────────

  const startPayPalCheckout = async () => {
    try {
      const response = await webFetch(buildApiUrl('/paypal/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: finalAmount,
          currency: 'USD',
          description: 'SJIC E-Gift Card',
          booking_type: 'gift_card',
          reference_id: `giftcard_${users_id}_${Date.now()}`,
        }),
      });
      const data = await response.json();

      if (response.ok && data.success && data.approval_url) {
        setPaypalCheckout({ orderId: data.order_id, amount: finalAmount });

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
            onPrimary: () => { setNotice(null); verifyAndConfirmPayment({ orderId: data.order_id, amount: finalAmount }); },
            secondaryLabel: 'Cancel',
            onSecondary: () => { setNotice(null); setPaypalCheckout(null); },
          });
        } else {
          WebCompatibleAlert.alert('Error', 'Unable to open PayPal. Please try again.');
        }
      } else {
        WebCompatibleAlert.alert('PayPal Error', data.error || 'Failed to start PayPal checkout. Please try again.');
      }
    } catch (error) {
      WebCompatibleAlert.alert('Network Error', 'Could not start PayPal checkout. Please check your connection and try again.');
    }
  };

  const verifyAndConfirmPayment = async (checkoutOverride) => {
    const checkout = checkoutOverride || paypalCheckout;
    if (!checkout?.orderId) return;
    setVerifyingPayment(true);
    try {
      const captureResponse = await webFetch(buildApiUrl('/paypal/capture-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: checkout.orderId }),
      });
      const captureData = await captureResponse.json();

      if (captureResponse.ok && captureData.success && captureData.status === 'COMPLETED') {
        setConfirming(true);
        const recipient = recipientEmail.trim().toLowerCase();
        const confirmResponse = await authFetch('/gift-cards/confirm-purchase', {
          method: 'POST',
          body: JSON.stringify({
            verification_token: verificationToken,
            order_id: checkout.orderId,
            amount: checkout.amount,
            recipient_email: recipient,
          }),
        });
        const confirmData = await confirmResponse.json();
        setConfirming(false);

        if (confirmResponse.ok && confirmData.success) {
          setPaypalCheckout(null);
          setGiftCardCode(confirmData.gift_card_code);
          setPurchasedAmount(confirmData.amount);
          setFinalRecipientEmail(confirmData.recipient_email || recipient);
          setStep('done');
          return;
        }

        WebCompatibleAlert.alert('Error', confirmData.error || 'Payment was received but we could not finalize your E-Gift Card. Please contact support.');
        return;
      }

      WebCompatibleAlert.alert(
        'Payment Not Completed Yet',
        'We couldn\'t confirm your PayPal payment yet. If you finished checkout in the PayPal window, please tap "I\'ve Paid" again in a moment.'
      );
    } catch (error) {
      WebCompatibleAlert.alert('Error', 'Could not verify your payment. Please try again.');
    } finally {
      setVerifyingPayment(false);
      setConfirming(false);
    }
  };

  // ─── Navigation ──────────────────────────────────────────────────────────────

  const handleBack = () => {
    if (step === 'verify') { navigation.goBack(); return; }
    if (step === 'amount') { setStep('verify'); return; }
    if (step === 'recipient') { setStep('amount'); return; }
    if (step === 'pay') { setPaypalCheckout(null); setStep('recipient'); return; }
  };

  const handleFinish = () => {
    navigation.replace('StudentWelcome', { firstname, lastname, email, users_id });
  };

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <ActivityTracker>
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>

          <View style={styles.header}>
            {step !== 'done' ? (
              <TouchableOpacity style={styles.backButton} onPress={handleBack}>
                <Ionicons name="arrow-back" size={24} color="#0f172a" />
              </TouchableOpacity>
            ) : (
              <View style={styles.backButton} />
            )}
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle} numberOfLines={1}>E-Gift Card</Text>
              {step !== 'done' && (
                <Text style={styles.headerStep}>Step {STEP_INDEX[step]} of 4</Text>
              )}
            </View>
            <View style={styles.headerRight} />
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.maxWidthContainer}>

              {/* ── Step 1: Verify ── */}
              {step === 'verify' && (
                <View style={styles.card}>
                  <View style={styles.cardIconBadge}>
                    <Ionicons name="shield-checkmark" size={22} color={ACCENT_CYAN} />
                  </View>
                  <Text style={styles.sectionTitle}>Verify Your Email</Text>
                  <Text style={styles.cardIntroText}>
                    For your security, confirm your email address before purchasing an E-Gift Card.
                    We'll send a one-time code to verify it's really you.
                  </Text>

                  {!otpSent ? (
                    <>
                      <Text style={styles.fieldLabel}>Your email address</Text>
                      <TextInput
                        style={styles.emailInput}
                        value={typedEmail}
                        onChangeText={setTypedEmail}
                        placeholder="Enter your email"
                        placeholderTextColor="#cbd5e1"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <TouchableOpacity
                        style={[styles.primaryButton, (sendingOtp || !typedEmail.trim()) && styles.primaryButtonDisabled]}
                        onPress={handleSendOtp}
                        disabled={sendingOtp || !typedEmail.trim()}
                        activeOpacity={0.9}
                      >
                        {sendingOtp ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <>
                            <Ionicons name="send" size={18} color="#fff" />
                            <Text style={styles.primaryButtonText}>Send Verification Code</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <View style={styles.emailBadge}>
                        <Ionicons name="mail" size={16} color={ACCENT_CYAN} />
                        <Text style={styles.emailBadgeText}>Code sent to {maskedEmail}</Text>
                      </View>
                      <Text style={styles.fieldLabel}>Enter the 6-digit code</Text>
                      <TextInput
                        style={styles.otpInput}
                        value={otpCode}
                        onChangeText={(text) => setOtpCode(text.replace(/[^0-9]/g, '').slice(0, 6))}
                        placeholder="000000"
                        placeholderTextColor="#cbd5e1"
                        keyboardType="number-pad"
                        maxLength={6}
                      />
                      <TouchableOpacity
                        style={[styles.primaryButton, (verifyingOtp || otpCode.length !== 6) && styles.primaryButtonDisabled]}
                        onPress={handleVerifyOtp}
                        disabled={verifyingOtp || otpCode.length !== 6}
                        activeOpacity={0.9}
                      >
                        {verifyingOtp ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <>
                            <Ionicons name="checkmark-circle" size={18} color="#fff" />
                            <Text style={styles.primaryButtonText}>Verify Code</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.linkButton}
                        onPress={handleSendOtp}
                        disabled={resendCooldown > 0 || sendingOtp}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.linkButtonText, (resendCooldown > 0 || sendingOtp) && styles.linkButtonTextDisabled]}>
                          {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}

              {/* ── Step 2: Amount ── */}
              {step === 'amount' && (
                <View style={styles.card}>
                  <View style={styles.cardIconBadge}>
                    <Ionicons name="gift" size={22} color={ACCENT_CYAN} />
                  </View>
                  <Text style={styles.sectionTitle}>Choose an Amount</Text>
                  <Text style={styles.cardIntroText}>
                    Select a preset amount or enter a custom value between ${MIN_AMOUNT} and ${MAX_AMOUNT}.
                  </Text>

                  <View style={styles.presetGrid}>
                    {AMOUNT_PRESETS.map((amount) => {
                      const selected = selectedAmount === amount;
                      return (
                        <TouchableOpacity
                          key={amount}
                          style={[styles.presetChip, selected && styles.presetChipSelected]}
                          onPress={() => handleSelectPreset(amount)}
                          activeOpacity={0.85}
                        >
                          <Text style={[styles.presetChipText, selected && styles.presetChipTextSelected]}>${amount}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>Or enter a custom amount</Text>
                  <View style={styles.customAmountRow}>
                    <Text style={styles.currencyPrefix}>$</Text>
                    <TextInput
                      style={styles.customAmountInput}
                      value={customAmount}
                      onChangeText={handleCustomAmountChange}
                      placeholder={`${MIN_AMOUNT} – ${MAX_AMOUNT}`}
                      placeholderTextColor="#cbd5e1"
                      keyboardType="decimal-pad"
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryButton, !amountValid && styles.primaryButtonDisabled]}
                    onPress={handleContinueToRecipient}
                    disabled={!amountValid}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="arrow-forward-circle" size={18} color="#fff" />
                    <Text style={styles.primaryButtonText}>Continue</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Step 3: Recipient ── */}
              {step === 'recipient' && (
                <View style={styles.card}>
                  <View style={styles.cardIconBadge}>
                    <Ionicons name="mail" size={22} color={ACCENT_CYAN} />
                  </View>
                  <Text style={styles.sectionTitle}>Who is this for?</Text>
                  <Text style={styles.cardIntroText}>
                    Enter the email address where the{' '}
                    <Text style={{ fontWeight: '800', color: '#0f172a' }}>${amountValid ? finalAmount.toFixed(2) : '—'} E-Gift Card</Text>
                    {' '}should be delivered. Double-check carefully — once sent, this cannot be reversed.
                  </Text>

                  {/* Quick-fill: send to self */}
                  {!!selfEmail && (
                    <TouchableOpacity style={styles.selfEmailBtn} onPress={handleUseSelfEmail} activeOpacity={0.8}>
                      <Ionicons name="person-circle" size={16} color={ACCENT_CYAN} />
                      <Text style={styles.selfEmailBtnText}>Send to my own email ({selfEmail})</Text>
                    </TouchableOpacity>
                  )}

                  <Text style={[styles.fieldLabel, { marginTop: 16 }]}>Recipient email address</Text>
                  <TextInput
                    style={[styles.emailInput, recipientEmailError ? styles.emailInputError : null]}
                    value={recipientEmail}
                    onChangeText={handleRecipientEmailChange}
                    placeholder="recipient@example.com"
                    placeholderTextColor="#cbd5e1"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <Text style={styles.fieldLabel}>Confirm recipient email address</Text>
                  <TextInput
                    style={[styles.emailInput, recipientEmailError ? styles.emailInputError : null]}
                    value={recipientEmailConfirm}
                    onChangeText={handleRecipientEmailConfirmChange}
                    placeholder="Type the email again to confirm"
                    placeholderTextColor="#cbd5e1"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  {!!recipientEmailError && (
                    <View style={styles.errorRow}>
                      <Ionicons name="alert-circle" size={15} color={DANGER_RED} />
                      <Text style={styles.errorText}>{recipientEmailError}</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryButton, { marginTop: 8 }, (!recipientEmail.trim() || !recipientEmailConfirm.trim()) && styles.primaryButtonDisabled]}
                    onPress={handleContinueFromRecipient}
                    disabled={!recipientEmail.trim() || !recipientEmailConfirm.trim()}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="arrow-forward-circle" size={18} color="#fff" />
                    <Text style={styles.primaryButtonText}>Review & Continue</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Step 4: Pay ── */}
              {step === 'pay' && (
                <View style={styles.card}>
                  <View style={styles.cardIconBadge}>
                    <Ionicons name="card" size={22} color={ACCENT_CYAN} />
                  </View>
                  <Text style={styles.sectionTitle}>Payment</Text>

                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>E-Gift Card Amount</Text>
                    <Text style={styles.summaryValue}>${finalAmount.toFixed(2)}</Text>
                  </View>

                  <View style={styles.recipientSummaryRow}>
                    <Ionicons name="mail" size={14} color="#64748b" />
                    <Text style={styles.recipientSummaryText}>
                      Will be sent to{' '}
                      <Text style={{ fontWeight: '700', color: '#0f172a' }}>{recipientEmail.trim().toLowerCase()}</Text>
                    </Text>
                  </View>

                  <View style={styles.divider} />

                  <TouchableOpacity
                    style={styles.paymentOption}
                    onPress={startPayPalCheckout}
                    activeOpacity={0.85}
                    disabled={!!paypalCheckout}
                  >
                    <View style={[styles.paymentIconWrap, { backgroundColor: '#0070BA1A' }]}>
                      <Ionicons name="logo-paypal" size={20} color="#0070BA" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paymentName}>Pay with PayPal</Text>
                      <Text style={styles.paymentDescription}>
                        Pay securely — your E-Gift Card is emailed to the recipient instantly after checkout.
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color="#cbd5e1" />
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Done ── */}
              {step === 'done' && (
                <View style={styles.card}>
                  <View style={styles.doneIconWrap}>
                    <Ionicons name="checkmark-circle" size={56} color={BRAND_GREEN} />
                  </View>
                  <Text style={styles.doneTitle}>Gift Card Sent!</Text>
                  <Text style={styles.cardIntroText}>
                    A{' '}
                    <Text style={{ fontWeight: '800', color: '#0f172a' }}>${Number(purchasedAmount ?? finalAmount).toFixed(2)} E-Gift Card</Text>
                    {' '}has been emailed to{' '}
                    <Text style={{ fontWeight: '700', color: '#0f172a' }}>{finalRecipientEmail}</Text>.
                    {'\n\n'}The recipient can use this code at checkout for any SJIC program.
                  </Text>
                  <View style={styles.giftCardCodeBox}>
                    <Text style={styles.giftCardCodeLabel}>Gift Card Code</Text>
                    <Text style={styles.giftCardCodeText}>{giftCardCode}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => navigation.replace('GiftCardHistory', { firstname, lastname, email, communication_email, users_id })}
                    activeOpacity={0.9}
                  >
                    <Ionicons name="list" size={18} color="#fff" />
                    <Text style={styles.primaryButtonText}>View My Gift Cards</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.primaryButton, { backgroundColor: '#64748b', marginTop: 10 }]} onPress={handleFinish} activeOpacity={0.9}>
                    <Ionicons name="home" size={18} color="#fff" />
                    <Text style={styles.primaryButtonText}>Back to Home</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={{ height: 24 }} />
            </View>
          </ScrollView>

          {/* Processing overlay */}
          {verifyingPayment && (
            <View style={styles.verifyingOverlay}>
              <View style={styles.verifyingCard}>
                <ActivityIndicator size="large" color={ACCENT_CYAN} />
                <Text style={styles.verifyingText}>
                  {confirming ? 'Finalizing your E-Gift Card...' : 'Verifying your PayPal payment...'}
                </Text>
              </View>
            </View>
          )}

          {/* Fraud warning modal */}
          <Modal visible={showFraudWarning} animationType="fade" transparent onRequestClose={() => setShowFraudWarning(false)}>
            <View style={styles.modalOverlay}>
              <View style={styles.fraudModal}>
                <View style={styles.fraudIconWrap}>
                  <Ionicons name="warning" size={32} color={DANGER_RED} />
                </View>

                <Text style={styles.fraudTitle}>Before You Continue</Text>
                <Text style={styles.fraudSubtitle}>
                  Please read this carefully. This action is permanent.
                </Text>

                <View style={styles.fraudDivider} />

                {[
                  {
                    icon: 'send',
                    color: ACCENT_CYAN,
                    text: `This gift card will be immediately emailed to:\n${recipientEmail.trim().toLowerCase()}`,
                  },
                  {
                    icon: 'close-circle',
                    color: DANGER_RED,
                    text: 'Gift cards cannot be refunded, cancelled, or redirected once issued.',
                  },
                  {
                    icon: 'lock-closed',
                    color: '#7c3aed',
                    text: 'This action cannot be undone — even SJIC staff cannot recover a misdirected gift card.',
                  },
                  {
                    icon: 'alert-circle',
                    color: '#d97706',
                    text: 'If someone asked you to buy this gift card for them under pressure or urgency, this may be a fraud attempt. Stop and contact SJIC directly.',
                  },
                ].map((item, i) => (
                  <View key={i} style={styles.fraudBulletRow}>
                    <View style={[styles.fraudBulletIcon, { backgroundColor: item.color + '18' }]}>
                      <Ionicons name={item.icon} size={16} color={item.color} />
                    </View>
                    <Text style={styles.fraudBulletText}>{item.text}</Text>
                  </View>
                ))}

                <View style={styles.fraudDivider} />

                <Text style={styles.fraudConfirmLabel}>
                  By tapping "Yes, Send It" you confirm you have read and understood the above.
                </Text>

                <View style={styles.fraudActions}>
                  <TouchableOpacity
                    style={styles.fraudCancelBtn}
                    onPress={() => setShowFraudWarning(false)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.fraudCancelText}>Go Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.fraudConfirmBtn}
                    onPress={handleConfirmFraudWarning}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="checkmark" size={16} color="#fff" />
                    <Text style={styles.fraudConfirmText}>Yes, Send It</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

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
    </ActivityTracker>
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
    width: 40,
    height: 40,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  headerRight: { width: 40 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  headerStep: { fontSize: 11, fontWeight: '600', color: '#64748b', marginTop: 2 },
  content: { flex: 1, paddingHorizontal: 20 },
  maxWidthContainer: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 22,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 8,
  },
  cardIntroText: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 19,
    marginBottom: 18,
  },
  emailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#f0f9ff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 20,
    gap: 8,
  },
  emailBadgeText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  emailInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 15,
    color: '#0f172a',
    marginBottom: 16,
  },
  emailInputError: {
    borderColor: DANGER_RED,
    backgroundColor: '#fff5f5',
  },
  otpInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 8,
    textAlign: 'center',
    marginBottom: 16,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 14,
    paddingVertical: 16,
    gap: 8,
  },
  primaryButtonDisabled: { backgroundColor: '#94a3b8' },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  linkButton: { alignItems: 'center', marginTop: 16 },
  linkButtonText: { fontSize: 13, fontWeight: '700', color: ACCENT_CYAN },
  linkButtonTextDisabled: { color: '#cbd5e1' },
  // Amount step
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  presetChip: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  presetChipSelected: {
    borderColor: BRAND_GREEN,
    backgroundColor: '#f0fdf4',
  },
  presetChipText: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  presetChipTextSelected: { color: BRAND_GREEN },
  customAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  currencyPrefix: { fontSize: 18, fontWeight: '700', color: '#64748b', marginRight: 6 },
  customAmountInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  // Recipient step
  selfEmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#f0f9ff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  selfEmailBtnText: { fontSize: 13, fontWeight: '600', color: ACCENT_CYAN },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 12,
  },
  errorText: { fontSize: 13, color: DANGER_RED, fontWeight: '600', flex: 1, lineHeight: 18 },
  // Pay step
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  summaryLabel: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  summaryValue: { fontSize: 22, fontWeight: '800', color: BRAND_GREEN },
  recipientSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 18,
  },
  recipientSummaryText: { fontSize: 13, color: '#64748b', flex: 1, lineHeight: 18 },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginBottom: 18 },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
  },
  paymentIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  paymentDescription: { fontSize: 12, color: '#64748b', marginTop: 2, lineHeight: 17 },
  // Done step
  doneIconWrap: { alignItems: 'center', marginBottom: 14 },
  doneTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 10,
  },
  giftCardCodeBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: BRAND_GREEN,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 22,
  },
  giftCardCodeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  giftCardCodeText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 2,
  },
  // Processing overlay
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
  // Fraud warning modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  fraudModal: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    borderTopWidth: 4,
    borderTopColor: DANGER_RED,
  },
  fraudIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  fraudTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 4,
  },
  fraudSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 18,
  },
  fraudDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 16,
  },
  fraudBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  fraudBulletIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  fraudBulletText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
    flex: 1,
  },
  fraudConfirmLabel: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 18,
  },
  fraudActions: {
    flexDirection: 'row',
    gap: 10,
  },
  fraudCancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  fraudCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  fraudConfirmBtn: {
    flex: 1,
    backgroundColor: DANGER_RED,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fraudConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});

export default BuyGiftCardScreen;
