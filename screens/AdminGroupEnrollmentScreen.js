import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  TextInput,
  Switch,
  ActivityIndicator,
  Modal,
  Image,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import InfoNoticeModal from '../components/InfoNoticeModal';
import * as Clipboard from 'expo-clipboard';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

// AdminGroupEnrollmentScreen — admin-side "enroll a student into a group
// class" flow. Entirely new, group-lesson-specific: it READS the existing,
// shared /admin/search-students and /dependents/<id> lookups (the same
// learner-identity data private-lesson admin booking already reads) and
// writes ONLY to the new /group-lessons/classes/<id>/enroll route — never
// touches private_lesson_bookings, lesson_packages, or booking_cart.

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', icon: 'cash-outline', color: '#16a34a' },
  { value: 'paypal', label: 'PayPal Link', icon: 'logo-paypal', color: '#0070BA' },
  { value: 'pending', label: 'Pending', icon: 'time-outline', color: '#f59e0b' },
];

const AdminGroupEnrollmentScreen = ({ navigation, route }) => {
  const classId = route?.params?.classId;
  const classNameParam = route?.params?.className;

  const [classInfo, setClassInfo] = useState(null);
  const [loadingClass, setLoadingClass] = useState(true);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searched, setSearched] = useState(false);

  const [selectedAccount, setSelectedAccount] = useState(null); // { users_id, firstname, lastname, email }
  const [dependents, setDependents] = useState([]);
  const [loadingDependents, setLoadingDependents] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState([]); // 0 = account holder, dependent_id otherwise

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [waitlistIfFull, setWaitlistIfFull] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  // Gift cards are only offered here when the same 'gift_cards' feature flag
  // that gates the rest of the app's gift-card UI (StudentWelcomeScreen, etc.)
  // is on — discount codes have no such flag and are always available.
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null); // { valid, code, balance }
  const [giftCardError, setGiftCardError] = useState('');
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);

  const [discountCode, setDiscountCode] = useState('');
  const [discountInfo, setDiscountInfo] = useState(null); // { valid, code, discount_amount, description }
  const [discountError, setDiscountError] = useState('');
  const [validatingDiscount, setValidatingDiscount] = useState(false);

  const [showDiscountsModal, setShowDiscountsModal] = useState(false);
  const [availableDiscounts, setAvailableDiscounts] = useState([]);
  const [loadingDiscounts, setLoadingDiscounts] = useState(false);
  const [discountsError, setDiscountsError] = useState('');

  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftCardsEnabled).catch(() => setGiftCardsEnabled(false));
  }, []);

  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLinks, setPaypalLinks] = useState([]);
  const [generatingPaypalLinks, setGeneratingPaypalLinks] = useState(false);
  const [copiedPurchaseId, setCopiedPurchaseId] = useState(null);
  const [checkingPurchaseId, setCheckingPurchaseId] = useState(null);
  const [checkingAllPayments, setCheckingAllPayments] = useState(false);

  const className = classInfo?.name || classNameParam || 'Group Class';

  useEffect(() => {
    loadClassInfo();
  }, [classId]);

  const loadClassInfo = async () => {
    if (!classId) return;
    setLoadingClass(true);
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}`);
      if (response.ok) {
        const data = await response.json();
        setClassInfo(data.class || null);
      }
    } catch (error) {
      console.error('Error loading class info for admin enrollment:', error);
    } finally {
      setLoadingClass(false);
    }
  };

  const handleSearch = async () => {
    if (!firstName.trim() && !lastName.trim()) {
      WebCompatibleAlert.alert('Search Required', 'Enter a first and/or last name to search for a student.');
      return;
    }
    setSearching(true);
    setSearched(true);
    setSelectedAccount(null);
    setDependents([]);
    setSelectedKeys([]);
    try {
      const params = new URLSearchParams();
      if (firstName.trim()) params.append('first_name', firstName.trim());
      if (lastName.trim()) params.append('last_name', lastName.trim());
      const response = await fetch(buildApiUrl(`/admin/search-students?${params.toString()}`));
      if (response.ok) {
        const data = await response.json();
        setSearchResults(data.students || []);
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error('Error searching students for group enrollment:', error);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectAccount = async (result) => {
    // Both account-holder and dependent search hits resolve to the parent
    // account — we then enroll from "self + dependents" exactly like the
    // parent-facing flow, so we never need a bare dependent_id from search.
    const accountId = result.is_dependent ? result.parent_users_id : result.id;
    const accountLabel = result.is_dependent
      ? { users_id: accountId, firstname: (result.parent_name || '').split(' ')[0] || '', lastname: (result.parent_name || '').split(' ').slice(1).join(' ') || '' }
      : { users_id: accountId, firstname: result.first_name, lastname: result.last_name, email: result.email };

    setSelectedAccount(accountLabel);
    setSelectedKeys([]);
    setLoadingDependents(true);
    try {
      const response = await fetch(buildApiUrl(`/dependents/${accountId}`));
      if (response.ok) {
        const data = await response.json();
        setDependents(data.dependents || []);
      }
    } catch (error) {
      console.error('Error loading dependents for admin group enrollment:', error);
    } finally {
      setLoadingDependents(false);
    }
  };

  const toggleLearner = (key) => {
    invalidateAppliedCodes();
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const totalPrice = Number(classInfo?.price || 0) * selectedKeys.length;

  // Gift card applies first, discount applies to the remainder after the
  // gift card — same order PaymentScreen.js/GroupPaymentScreen.js use.
  const getGiftCardApplied = () => (giftCardInfo?.valid ? Math.min(giftCardInfo.balance, totalPrice) : 0);
  const getDiscountApplied = () => (discountInfo?.valid ? discountInfo.discount_amount : 0);
  const getFinalTotal = () => Math.max(0, totalPrice - getGiftCardApplied() - getDiscountApplied());

  const resetSelection = () => {
    setSelectedAccount(null);
    setDependents([]);
    setSelectedKeys([]);
    setSearchResults([]);
    setSearched(false);
    setFirstName('');
    setLastName('');
    setGiftCardCode(''); setGiftCardInfo(null); setGiftCardError('');
    setDiscountCode(''); setDiscountInfo(null); setDiscountError('');
  };

  // Either learner-selection changes (which change totalPrice) invalidate an
  // already-applied code, since its amount was computed against the old
  // total — admin must re-apply rather than silently charge a stale amount.
  const invalidateAppliedCodes = () => {
    if (giftCardInfo) setGiftCardInfo(null);
    if (discountInfo) setDiscountInfo(null);
  };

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
      const afterGiftCard = totalPrice - getGiftCardApplied();
      const resp = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: discountCode.trim(), purchase_amount: afterGiftCard, purchase_type: 'packages' }),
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

  const openDiscountsBrowser = async () => {
    setShowDiscountsModal(true);
    setDiscountsError('');
    setLoadingDiscounts(true);
    try {
      const res = await fetch(buildApiUrl('/admin/discount-codes'));
      const data = await res.json();
      if (res.ok) {
        const now = new Date();
        const list = (data.discount_codes || []).filter((d) => {
          if (!d.is_active) return false;
          if (d.valid_until && new Date(d.valid_until) < now) return false;
          if (d.valid_from && new Date(d.valid_from) > now) return false;
          if (d.applies_to && d.applies_to !== 'all' && d.applies_to !== 'packages') return false;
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
    setValidatingDiscount(true);
    try {
      const afterGiftCard = totalPrice - getGiftCardApplied();
      const response = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: d.code, purchase_amount: afterGiftCard, purchase_type: 'packages' }),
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

  const handleSubmit = async () => {
    if (!selectedAccount) return;
    if (selectedKeys.length === 0) {
      WebCompatibleAlert.alert('Select Learners', 'Choose at least one learner to enroll in this class.');
      return;
    }

    const learners = selectedKeys.map((key) => (key === 0 ? {} : { dependent_id: key }));

    setSubmitting(true);
    try {
      const response = await fetch(buildApiUrl(`/group-lessons/classes/${classId}/enroll`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: selectedAccount.users_id,
          payment_method: paymentMethod,
          waitlist_if_full: waitlistIfFull,
          is_admin_enrollment: true,
          learners,
          discount_code: discountInfo?.valid ? discountInfo.code : null,
          discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
          gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
          gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
        }),
      });
      const data = await response.json();

      if (response.ok) {
        const enrolledCount = (data.enrollments || []).filter((e) => e.status === 'enrolled').length;
        const waitlistedCount = (data.enrollments || []).filter((e) => e.status === 'waitlisted').length;

        if (paymentMethod === 'paypal' && (data.enrollments || []).length > 0) {
          await generatePaypalLinks(data.enrollments, enrolledCount, waitlistedCount);
          return;
        }

        const lines = [];
        if (enrolledCount > 0) lines.push(`${enrolledCount} learner(s) enrolled.`);
        if (waitlistedCount > 0) lines.push(`${waitlistedCount} learner(s) added to the waitlist.`);
        setNotice({
          tone: 'success',
          title: 'Enrollment Complete',
          message: `${lines.join(' ')} A confirmation email has been sent to the account holder.`,
          primaryLabel: 'Done',
          onPrimary: () => { setNotice(null); navigation.goBack(); },
        });
      } else if (response.status === 409 && data.error === 'class_full') {
        setNotice({
          tone: 'warning',
          title: 'Class Full',
          message: data.message || 'This class is full.',
          primaryLabel: 'Add to Waitlist Instead',
          onPrimary: () => { setNotice(null); setWaitlistIfFull(true); },
          secondaryLabel: 'Cancel',
          onSecondary: () => setNotice(null),
        });
      } else if (response.status === 409 && data.error === 'already_enrolled') {
        setNotice({
          tone: 'info',
          title: 'Already on the Roster',
          message: data.message || 'One or more of the selected learners are already enrolled or on the waitlist for this class.',
          primaryLabel: 'Got it',
        });
      } else {
        setNotice({
          tone: 'warning',
          title: 'Couldn\'t Complete Enrollment',
          message: data.message || data.error || 'Failed to submit enrollment',
          primaryLabel: 'Got it',
        });
      }
    } catch (error) {
      console.error('Error submitting admin group enrollment:', error);
      setNotice({ tone: 'warning', title: 'Network Error', message: 'Please check your connection and try again.', primaryLabel: 'Got it' });
    } finally {
      setSubmitting(false);
    }
  };

  const getLearnerName = (dependentId) => {
    if (!dependentId) return `${selectedAccount?.firstname || ''} ${selectedAccount?.lastname || ''}`.trim();
    const dep = dependents.find((d) => d.dependent_id === dependentId);
    return dep ? `${dep.first_name} ${dep.last_name}` : 'Student';
  };

  // After admin enrollment with PayPal selected, generate a payment link for
  // each purchase created (one per enrolled learner) and show them in the
  // PayPal Link modal — mirrors the Private Lesson "Send PayPal Link" flow.
  const generatePaypalLinks = async (enrollments, enrolledCount, waitlistedCount) => {
    setGeneratingPaypalLinks(true);
    const links = [];

    for (const enrollment of enrollments) {
      try {
        const response = await authFetch(`/admin/group-lessons/purchases/${enrollment.purchase_id}/generate-paypal-link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const linkData = await response.json();
        if (response.ok && linkData.success) {
          links.push({
            ...linkData,
            purchase_id: enrollment.purchase_id,
            dependent_id: enrollment.dependent_id,
            enrollment_status: enrollment.status,
            learner_name: getLearnerName(enrollment.dependent_id),
            paid: false,
          });
        }
      } catch (error) {
        console.error('Error generating PayPal link for group purchase', enrollment.purchase_id, error);
      }
    }

    setGeneratingPaypalLinks(false);

    if (links.length > 0) {
      setPaypalLinks(links);
      setShowPaypalLinkModal(true);
    } else {
      const lines = [];
      if (enrolledCount > 0) lines.push(`${enrolledCount} learner(s) enrolled.`);
      if (waitlistedCount > 0) lines.push(`${waitlistedCount} learner(s) added to the waitlist.`);
      setNotice({
        tone: 'warning',
        title: 'Enrolled — Link Generation Failed',
        message: `${lines.join(' ')} However, a PayPal payment link couldn't be generated automatically. Staff can generate one from Payment Management.`,
        primaryLabel: 'Done',
        onPrimary: () => { setNotice(null); navigation.goBack(); },
      });
    }
  };

  const copyPaymentLink = async (link) => {
    const markCopied = () => {
      setCopiedPurchaseId(link.purchase_id);
      setTimeout(() => setCopiedPurchaseId((prev) => (prev === link.purchase_id ? null : prev)), 3000);
    };
    try {
      await Clipboard.setStringAsync(link.payment_link);
      markCopied();
    } catch (error) {
      if (Platform.OS === 'web') {
        try {
          await navigator.clipboard.writeText(link.payment_link);
          markCopied();
        } catch (e) {
          WebCompatibleAlert.alert('Copy Link', link.payment_link);
        }
      } else {
        WebCompatibleAlert.alert('Copy Link', link.payment_link);
      }
    }
  };

  const shareViaEmail = (link) => {
    const subject = encodeURIComponent('Payment Link for Your Group Lesson');
    const body = encodeURIComponent(
      `Hello,\n\n` +
      `Please complete payment for:\n${link.lesson_type} - ${link.class_name}\n` +
      `Student: ${link.learner_name}\n` +
      `Amount: $${parseFloat(link.amount || 0).toFixed(2)}\n\n` +
      `Click here to pay securely via PayPal:\n${link.payment_link}\n\n` +
      `This link expires in ${link.expires_in || '24 hours'}.\n\n` +
      `Thank you!\nSJIC Lab Team`
    );
    Linking.openURL(`mailto:?subject=${subject}&body=${body}`);
  };

  const shareViaSMS = (link) => {
    const message = encodeURIComponent(
      `SJIC Lab Payment: $${parseFloat(link.amount || 0).toFixed(2)} for ${link.lesson_type} - ${link.class_name} (${link.learner_name}). ` +
      `Pay here: ${link.payment_link}`
    );
    const smsUrl = Platform.OS === 'ios' ? `sms:&body=${message}` : `sms:?body=${message}`;
    Linking.openURL(smsUrl);
  };

  const shareViaWhatsApp = (link) => {
    const message = encodeURIComponent(
      `*SJIC Lab Payment Request*\n\n` +
      `📚 ${link.lesson_type} - ${link.class_name}\n` +
      `👤 ${link.learner_name}\n` +
      `💵 Amount: $${parseFloat(link.amount || 0).toFixed(2)}\n\n` +
      `Click to pay via PayPal:\n${link.payment_link}\n\n` +
      `⏰ Link expires in ${link.expires_in || '24 hours'}`
    );
    Linking.openURL(`https://wa.me/?text=${message}`);
  };

  const checkPaymentStatus = async (link) => {
    setCheckingPurchaseId(link.purchase_id);
    try {
      const response = await authFetch(`/admin/group-lessons/purchases/${link.purchase_id}/check-payment`);
      const data = await response.json();
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          setPaypalLinks((prev) => prev.map((l) => (l.purchase_id === link.purchase_id ? { ...l, paid: true } : l)));
          WebCompatibleAlert.alert('Payment Received! ✅', `${link.learner_name} has completed their PayPal payment.`);
        } else {
          WebCompatibleAlert.alert('Payment Pending', `${link.learner_name} has not completed payment yet.`);
        }
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not check payment status');
      }
    } catch (error) {
      console.error('Error checking group lesson payment status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    } finally {
      setCheckingPurchaseId(null);
    }
  };

  const closePaypalLinkModal = () => {
    setShowPaypalLinkModal(false);
    setPaypalLinks([]);
    navigation.goBack();
  };

  const checkAllPaymentsAndProceed = async () => {
    setCheckingAllPayments(true);
    try {
      const results = await Promise.all(
        paypalLinks.map(async (link) => {
          try {
            const response = await authFetch(`/admin/group-lessons/purchases/${link.purchase_id}/check-payment`);
            const data = await response.json();
            return { purchase_id: link.purchase_id, paid: response.ok && data.success && data.payment_status === 'paid' };
          } catch (error) {
            console.error('Error checking group lesson payment status:', error);
            return { purchase_id: link.purchase_id, paid: false };
          }
        })
      );

      const paidMap = new Map(results.map((r) => [r.purchase_id, r.paid]));
      setPaypalLinks((prev) => prev.map((l) => (paidMap.has(l.purchase_id) ? { ...l, paid: paidMap.get(l.purchase_id) } : l)));

      const allPaid = results.length > 0 && results.every((r) => r.paid);
      if (allPaid) {
        WebCompatibleAlert.alert('Payment Processed ✅', 'Payment has been processed for all students.', [
          {
            text: 'OK',
            onPress: () => {
              setShowPaypalLinkModal(false);
              setPaypalLinks([]);
              navigation.navigate('GroupClassRoster', { classId, className: classNameParam });
            },
          },
        ]);
      } else {
        WebCompatibleAlert.alert('Payment Pending', 'Not all students have completed payment yet. Stay on this page until payment is confirmed.');
      }
    } finally {
      setCheckingAllPayments(false);
    }
  };

  const renderLearnerRow = (key, label, sublabel) => {
    const checked = selectedKeys.includes(key);
    return (
      <TouchableOpacity
        key={key}
        style={[styles.learnerRow, checked && styles.learnerRowChecked]}
        onPress={() => toggleLearner(key)}
        activeOpacity={0.85}
      >
        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
          {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.learnerName}>{label}</Text>
          {!!sublabel && <Text style={styles.learnerSublabel}>{sublabel}</Text>}
        </View>
      </TouchableOpacity>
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
            <Text style={styles.headerTitle} numberOfLines={1}>Enroll Student</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>{className}</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {!!classInfo && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryClassName}>{classInfo.name}</Text>
              <Text style={styles.summarySubtitle}>
                {classInfo.subject_name}{classInfo.level_name ? ` · ${classInfo.level_name}` : ''} · {classInfo.season_name}
              </Text>
              <Text style={styles.summaryPrice}>
                ${Number(classInfo.price || 0).toFixed(2)} <Text style={styles.summaryPriceUnit}>per learner / {classInfo.total_sessions}-lesson package</Text>
              </Text>
            </View>
          )}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>1. Find the Account Holder</Text>
            <Text style={styles.sectionHelp}>Search by the parent/account-holder's name (this also matches dependents on file).</Text>
            <View style={styles.searchRow}>
              <TextInput
                style={[styles.input, { flex: 1, marginRight: 8 }]}
                placeholder="First name"
                value={firstName}
                onChangeText={setFirstName}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Last name"
                value={lastName}
                onChangeText={setLastName}
              />
            </View>
            <TouchableOpacity style={styles.searchButton} onPress={handleSearch} disabled={searching} activeOpacity={0.85}>
              {searching ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="search" size={16} color="#fff" />}
              <Text style={styles.searchButtonText}>{searching ? 'Searching...' : 'Search'}</Text>
            </TouchableOpacity>

            {searched && !searching && searchResults.length === 0 && (
              <Text style={styles.noResultsText}>No matching accounts found. Try a different name.</Text>
            )}

            {!selectedAccount && searchResults.map((result) => (
              <TouchableOpacity
                key={`${result.id}-${result.first_name}-${result.last_name}-${result.is_dependent ? 'dep' : 'acct'}`}
                style={styles.resultRow}
                onPress={() => selectAccount(result)}
                activeOpacity={0.8}
              >
                <View style={styles.resultIconWrap}>
                  <Ionicons name={result.is_dependent ? 'person' : 'person-circle'} size={20} color={ACCENT_CYAN} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultName}>{result.first_name} {result.last_name}</Text>
                  <Text style={styles.resultSublabel}>
                    {result.is_dependent ? `Dependent of ${result.parent_name}` : (result.email || 'Account holder')}
                  </Text>
                  {(() => {
                    const metaParts = [];
                    if (result.is_dependent && result.email) metaParts.push(result.email);
                    const location = [result.city, result.state].filter(Boolean).join(', ');
                    if (location) metaParts.push(location);
                    return metaParts.length > 0 ? (
                      <Text style={styles.resultMeta}>{metaParts.join(' · ')}</Text>
                    ) : null;
                  })()}
                </View>
                <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
              </TouchableOpacity>
            ))}
          </View>

          {!!selectedAccount && (
            <>
              <View style={styles.sectionCard}>
                <View style={styles.selectedAccountRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>2. Account: {selectedAccount.firstname} {selectedAccount.lastname}</Text>
                    <Text style={styles.sectionHelp}>Choose who's enrolling from this account.</Text>
                  </View>
                  <TouchableOpacity onPress={resetSelection} style={styles.changeAccountButton}>
                    <Text style={styles.changeAccountButtonText}>Change</Text>
                  </TouchableOpacity>
                </View>

                {loadingDependents ? (
                  <Text style={styles.loadingInline}>Loading dependents...</Text>
                ) : (
                  <>
                    {renderLearnerRow(0, `${selectedAccount.firstname} ${selectedAccount.lastname}`.trim(), 'Account holder')}
                    {dependents.map((dep) => renderLearnerRow(
                      dep.dependent_id,
                      `${dep.first_name} ${dep.last_name}`,
                      dep.age != null ? `Dependent · age ${dep.age}` : 'Dependent'
                    ))}
                  </>
                )}
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>3. Payment</Text>
                <View style={styles.paymentMethodsGrid}>
                  {PAYMENT_METHODS.map((method) => {
                    const selected = paymentMethod === method.value;
                    return (
                      <TouchableOpacity
                        key={method.value}
                        style={[styles.paymentMethodCard, selected && styles.paymentMethodCardSelected]}
                        onPress={() => setPaymentMethod(method.value)}
                        activeOpacity={0.85}
                      >
                        {selected && (
                          <View style={styles.paymentMethodCheck}>
                            <Ionicons name="checkmark-circle" size={18} color={BRAND_GREEN} />
                          </View>
                        )}
                        <View style={[styles.paymentMethodIconWrap, { backgroundColor: `${method.color}1A` }]}>
                          <Ionicons name={method.icon} size={22} color={method.color} />
                        </View>
                        <Text style={styles.paymentMethodLabel}>{method.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.sectionHelp}>
                  {paymentMethod === 'cash'
                    ? 'Cash collected now — the enrollment will be marked as Paid right away.'
                    : paymentMethod === 'paypal'
                      ? 'A PayPal payment link will be generated from Payment Management for the account holder to complete — marked Paid once they pay.'
                      : 'Recorded as pending — staff can collect payment and update the status later from Payment Management.'}
                </Text>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>4. Discount & Gift Card (Optional)</Text>

                {giftCardsEnabled && (
                  <View style={styles.codeBlock}>
                    <Text style={styles.codeBlockLabel}>Gift Card</Text>
                    <View style={styles.codeRow}>
                      <TextInput
                        style={[styles.codeInput, giftCardInfo?.valid && styles.codeInputApplied]}
                        placeholder="SJIC-XXXXXXXX"
                        autoCapitalize="characters"
                        value={giftCardCode}
                        onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); if (giftCardInfo) { setGiftCardInfo(null); setDiscountInfo(null); } }}
                        editable={!giftCardInfo?.valid}
                      />
                      {giftCardInfo?.valid ? (
                        <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveGiftCard}>
                          <Ionicons name="close" size={16} color="#dc2626" />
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
                        <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> Gift card applied — ${getGiftCardApplied().toFixed(2)} off (balance: ${Number(giftCardInfo.balance).toFixed(2)})
                      </Text>
                    )}
                  </View>
                )}

                <View style={styles.codeBlock}>
                  <View style={styles.codeBlockHeaderRow}>
                    <Text style={styles.codeBlockLabel}>Discount Code</Text>
                    <TouchableOpacity onPress={openDiscountsBrowser}>
                      <Text style={styles.browseDiscountsLinkText}>Browse available</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.codeRow}>
                    <TextInput
                      style={[styles.codeInput, discountInfo?.valid && styles.codeInputApplied]}
                      placeholder="e.g. SUMMER10"
                      autoCapitalize="characters"
                      value={discountCode}
                      onChangeText={(t) => { setDiscountCode(t.toUpperCase()); setDiscountError(''); if (discountInfo) setDiscountInfo(null); }}
                      editable={!discountInfo?.valid}
                    />
                    {discountInfo?.valid ? (
                      <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveDiscount}>
                        <Ionicons name="close" size={16} color="#dc2626" />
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
                      <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> {discountInfo.description || 'Discount applied!'} (-${discountInfo.discount_amount.toFixed(2)})
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.sectionCard}>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Waitlist if full</Text>
                    <Text style={styles.sectionHelp}>If there aren't enough open seats, the remaining learner(s) go on the waitlist instead of being rejected.</Text>
                  </View>
                  <Switch
                    value={waitlistIfFull}
                    onValueChange={setWaitlistIfFull}
                    trackColor={{ false: '#cbd5e1', true: BRAND_GREEN }}
                    thumbColor="#ffffff"
                  />
                </View>
              </View>

              <View style={styles.totalCard}>
                {(getGiftCardApplied() > 0 || getDiscountApplied() > 0) && (
                  <View style={{ marginBottom: 10 }}>
                    <View style={styles.totalBreakdownRow}>
                      <Text style={styles.totalBreakdownLabel}>Subtotal ({selectedKeys.length} learner{selectedKeys.length === 1 ? '' : 's'})</Text>
                      <Text style={styles.totalBreakdownValue}>${totalPrice.toFixed(2)}</Text>
                    </View>
                    {getGiftCardApplied() > 0 && (
                      <View style={styles.totalBreakdownRow}>
                        <Text style={[styles.totalBreakdownLabel, { color: '#86efac' }]}>Gift Card</Text>
                        <Text style={[styles.totalBreakdownValue, { color: '#86efac' }]}>-${getGiftCardApplied().toFixed(2)}</Text>
                      </View>
                    )}
                    {getDiscountApplied() > 0 && (
                      <View style={styles.totalBreakdownRow}>
                        <Text style={[styles.totalBreakdownLabel, { color: '#86efac' }]}>Discount</Text>
                        <Text style={[styles.totalBreakdownValue, { color: '#86efac' }]}>-${getDiscountApplied().toFixed(2)}</Text>
                      </View>
                    )}
                  </View>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={styles.totalLabel}>
                    {(getGiftCardApplied() > 0 || getDiscountApplied() > 0) ? 'Total due now' : `Estimated total (${selectedKeys.length} learner${selectedKeys.length === 1 ? '' : 's'})`}
                  </Text>
                  <Text style={styles.totalValue}>${getFinalTotal().toFixed(2)}</Text>
                </View>
              </View>
            </>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>

        {!!selectedAccount && (
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.submitButton, (submitting || selectedKeys.length === 0) && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={submitting || selectedKeys.length === 0}
              activeOpacity={0.9}
            >
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.submitButtonText}>{submitting ? 'Submitting...' : 'Confirm Enrollment'}</Text>
            </TouchableOpacity>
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

        <Modal visible={generatingPaypalLinks} transparent animationType="fade">
          <View style={styles.loadingOverlay}>
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
              <Text style={styles.loadingText}>Generating PayPal payment link...</Text>
            </View>
          </View>
        </Modal>

        <Modal visible={showPaypalLinkModal} animationType="slide" transparent onRequestClose={closePaypalLinkModal}>
          <View style={styles.paypalModalOverlay}>
            <View style={styles.paypalModalContent}>
              <View style={styles.paypalModalHeader}>
                <Text style={styles.paypalModalTitle}>
                  📲 PayPal Payment Link{paypalLinks.length > 1 ? 's' : ''}
                </Text>
                <TouchableOpacity onPress={closePaypalLinkModal}>
                  <Ionicons name="close" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.paypalModalBody}>
                {paypalLinks.map((link) => (
                  <View key={link.purchase_id} style={styles.paypalLinkCard}>
                    <View style={styles.paypalLinkCardHeader}>
                      <Text style={styles.paypalLinkLearnerName}>{link.learner_name}</Text>
                      {link.enrollment_status === 'waitlisted' && (
                        <View style={styles.waitlistBadge}>
                          <Text style={styles.waitlistBadgeText}>Waitlisted</Text>
                        </View>
                      )}
                      {link.paid && (
                        <View style={styles.paidBadge}>
                          <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
                          <Text style={styles.paidBadgeText}>Paid</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.paypalLinkClassName}>{link.lesson_type} - {link.class_name}</Text>
                    <Text style={styles.paypalLinkAmount}>💵 ${parseFloat(link.amount || 0).toFixed(2)}</Text>

                    <View style={styles.qrCodeContainer}>
                      <Image
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(link.payment_link)}` }}
                        style={{ width: 160, height: 160, backgroundColor: '#fff', borderRadius: 10 }}
                        resizeMode="contain"
                      />
                    </View>
                    <Text style={styles.qrCodeHint}>Scan with the account holder's phone to pay on the spot.</Text>

                    <View style={styles.linkContainer}>
                      <Text style={styles.linkText} numberOfLines={2}>{link.payment_link}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.copyButton, copiedPurchaseId === link.purchase_id && styles.copyButtonCopied]}
                      onPress={() => copyPaymentLink(link)}
                    >
                      <Ionicons
                        name={copiedPurchaseId === link.purchase_id ? 'checkmark-circle' : 'copy-outline'}
                        size={18}
                        color="#fff"
                      />
                      <Text style={styles.copyButtonText}>
                        {copiedPurchaseId === link.purchase_id ? 'Copied!' : 'Copy Link'}
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.shareButtonsRow}>
                      <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#25D366' }]} onPress={() => shareViaWhatsApp(link)}>
                        <Ionicons name="logo-whatsapp" size={20} color="#fff" />
                        <Text style={styles.shareButtonText}>WhatsApp</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#34B7F1' }]} onPress={() => shareViaSMS(link)}>
                        <Ionicons name="chatbubble-outline" size={20} color="#fff" />
                        <Text style={styles.shareButtonText}>SMS</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#EA4335' }]} onPress={() => shareViaEmail(link)}>
                        <Ionicons name="mail-outline" size={20} color="#fff" />
                        <Text style={styles.shareButtonText}>Email</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      style={styles.checkStatusButton}
                      onPress={() => checkPaymentStatus(link)}
                      disabled={checkingPurchaseId === link.purchase_id}
                    >
                      {checkingPurchaseId === link.purchase_id
                        ? <ActivityIndicator size="small" color={ACCENT_CYAN} />
                        : <Ionicons name="refresh-outline" size={18} color={ACCENT_CYAN} />}
                      <Text style={styles.checkStatusText}>Check Payment Status</Text>
                    </TouchableOpacity>

                    <Text style={styles.expiryNotice}>⏰ This link expires in {link.expires_in || '24 hours'}</Text>
                  </View>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={styles.paypalModalDoneButton}
                onPress={checkAllPaymentsAndProceed}
                disabled={checkingAllPayments}
              >
                {checkingAllPayments
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text style={styles.paypalModalDoneButtonText}>Check Payment Status</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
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
  headerSubtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  content: { flex: 1, paddingHorizontal: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginTop: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryClassName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  summarySubtitle: { fontSize: 12, color: '#64748b', marginTop: 4 },
  summaryPrice: { fontSize: 16, fontWeight: '700', color: BRAND_GREEN, marginTop: 10 },
  summaryPriceUnit: { fontSize: 12, fontWeight: '500', color: '#64748b' },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  sectionHelp: { fontSize: 12, color: '#64748b', marginTop: 4, lineHeight: 17 },
  searchRow: { flexDirection: 'row', marginTop: 12 },
  input: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  searchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 10,
  },
  searchButtonText: { color: '#fff', fontSize: 14, fontWeight: '700', marginLeft: 8 },
  noResultsText: { fontSize: 13, color: '#94a3b8', marginTop: 14, textAlign: 'center' },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resultIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  resultName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  resultSublabel: { fontSize: 12, color: '#64748b', marginTop: 2 },
  resultMeta: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  selectedAccountRow: { flexDirection: 'row', alignItems: 'flex-start' },
  changeAccountButton: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  changeAccountButtonText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  loadingInline: { fontSize: 13, color: '#64748b', marginTop: 10 },
  learnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  learnerRowChecked: { borderColor: BRAND_GREEN, backgroundColor: '#f0fdf4' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxChecked: { borderColor: BRAND_GREEN, backgroundColor: BRAND_GREEN },
  learnerName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  learnerSublabel: { fontSize: 12, color: '#64748b', marginTop: 2 },
  paymentMethodsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  paymentMethodCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paymentMethodCardSelected: {
    backgroundColor: '#f0fdf4',
    borderColor: BRAND_GREEN,
    borderWidth: 1.5,
  },
  paymentMethodCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  paymentMethodIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  paymentMethodLabel: { fontSize: 12, fontWeight: '700', color: '#0f172a', textAlign: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  codeBlock: { marginTop: 14 },
  codeBlockHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  codeBlockLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 },
  browseDiscountsLinkText: { fontSize: 12, fontWeight: '700', color: ACCENT_CYAN },
  discountsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 1000,
    elevation: 1000,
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
  discountsModalHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  discountsModalHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountsModalTitle: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  discountsModalSubtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 2 },
  discountsModalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountsModalBody: { flexGrow: 0 },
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
  discountCardValue: { color: '#ffffff', fontSize: 22, fontWeight: '800', letterSpacing: 0.5 },
  discountCardValueLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '700', letterSpacing: 2, marginTop: 2 },
  discountCardDivider: { width: 0, borderLeftWidth: 1, borderLeftColor: '#e2e8f0', borderStyle: 'dashed' },
  discountCardBody: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'center' },
  discountCardCode: { fontSize: 14, fontWeight: '800', color: '#0f172a', letterSpacing: 1 },
  discountCardDesc: { marginTop: 3, fontSize: 12, color: '#475569', lineHeight: 16 },
  discountCardMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  discountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  discountChipText: { fontSize: 10, color: '#475569', fontWeight: '600', textTransform: 'capitalize' },
  discountCardApply: { paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  codeInputApplied: { borderColor: '#16a34a', backgroundColor: '#f0fdf4', color: '#15803d' },
  codeApplyBtn: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  codeRemoveBtn: {
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  codeErrorText: { fontSize: 12, color: '#dc2626', marginTop: 6 },
  codeSuccessText: { fontSize: 12, color: '#15803d', marginTop: 6, fontWeight: '600' },
  totalBreakdownRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalBreakdownLabel: { fontSize: 12, color: '#cbd5e1' },
  totalBreakdownValue: { fontSize: 12, color: '#cbd5e1', fontWeight: '700' },
  totalCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: { fontSize: 13, color: '#cbd5e1', flex: 1, marginRight: 12 },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#ffffff' },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND_GREEN,
    borderRadius: 14,
    paddingVertical: 16,
  },
  submitButtonDisabled: { backgroundColor: '#94a3b8' },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 8 },

  // PayPal Link modal
  loadingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  paypalModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  paypalModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  paypalModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  paypalModalTitle: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  paypalModalBody: { padding: 20 },
  paypalLinkCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paypalLinkCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  paypalLinkLearnerName: { fontSize: 16, fontWeight: '800', color: '#0f172a', flex: 1 },
  waitlistBadge: {
    backgroundColor: '#fef3c7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  waitlistBadgeText: { fontSize: 11, fontWeight: '700', color: '#b45309' },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
  },
  paidBadgeText: { fontSize: 11, fontWeight: '700', color: '#16a34a' },
  paypalLinkClassName: { fontSize: 12, color: '#64748b', marginTop: 2 },
  paypalLinkAmount: { fontSize: 18, fontWeight: '800', color: BRAND_GREEN, marginTop: 8, marginBottom: 12 },
  qrCodeContainer: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  qrCodeHint: { fontSize: 11, color: '#94a3b8', textAlign: 'center', marginTop: 8, marginBottom: 12 },
  linkContainer: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  linkText: { fontSize: 11, color: ACCENT_CYAN, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 10,
    paddingVertical: 11,
    gap: 8,
    marginBottom: 12,
  },
  copyButtonCopied: { backgroundColor: '#16a34a' },
  copyButtonText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  shareButtonsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  shareButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  shareButtonText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  checkStatusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e0f2fe',
    borderRadius: 10,
    paddingVertical: 11,
    gap: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 8,
  },
  checkStatusText: { fontSize: 13, fontWeight: '700', color: ACCENT_CYAN },
  expiryNotice: { fontSize: 11, color: '#f59e0b', textAlign: 'center' },
  paypalModalDoneButton: {
    backgroundColor: BRAND_GREEN,
    paddingVertical: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  paypalModalDoneButtonText: { fontSize: 15, fontWeight: '800', color: '#fff' },
});

export default AdminGroupEnrollmentScreen;
