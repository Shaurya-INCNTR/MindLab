import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  Platform,
  Modal,
  Image,
  Linking,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';
import GroupLessonNotesModal from '../components/GroupLessonNotesModal';
import * as Clipboard from 'expo-clipboard';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

// GroupClassRosterScreen — Phase 1, Stage 6 (GL-02, GL-07, GL-08) +
// Phase 2, Stage 7 (GL-11/GL-12 skill awards).
// Entirely new, group-lesson-specific admin screen: views/manages the
// multi-student roster for one group_classes row, drops/promotes/completes
// enrollments, assigns/reassigns the lead instructor, and awards subject
// badges. Talks ONLY to the /admin/group-lessons/... routes; the instructor
// roster (assignment picker) and skill awards (badge picker + display) are
// read from the same shared, read-only /admin/instructors and
// lesson_type_skills/student_skill_awards data Private Lessons already
// uses — group lesson code only ever writes new rows there via the
// isolated award-skill API, never touching private-lesson tables.

const STATUS_COLORS = {
  enrolled: '#4CAF50',
  waitlisted: '#FF9800',
  dropped: '#f44336',
  completed: '#6366f1',
};
const PAYMENT_COLORS = {
  paid: '#4CAF50',
  pending: '#FF9800',
  partial: '#0284c7',
  refunded: '#94a3b8',
};

const statusLabel = (value) => (value || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// A drop wipes out the unpaid balance — without this, a dropped enrollment
// that was never charged still shows a "Pending" badge as if money is owed.
const paymentBadgeInfo = (enrollment) => {
  if (enrollment.status === 'dropped' && (enrollment.payment_status === 'pending' || enrollment.payment_status === 'partial')) {
    return { label: 'No Charge', color: '#94a3b8' };
  }
  return { label: statusLabel(enrollment.payment_status), color: PAYMENT_COLORS[enrollment.payment_status] || '#64748b' };
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const isWeb = Platform.OS === 'web';

const GroupClassRosterScreen = ({ navigation, route }) => {
  const classId = route?.params?.classId;
  const classNameParam = route?.params?.className;

  const [classInfo, setClassInfo] = useState(null);
  const [roster, setRoster] = useState([]);
  const [counts, setCounts] = useState({ enrolled: 0, waitlisted: 0, dropped: 0, completed: 0 });
  const [seatsRemaining, setSeatsRemaining] = useState(0);
  const [minStudents, setMinStudents] = useState(0);
  const [maxStudents, setMaxStudents] = useState(0);
  const [instructors, setInstructors] = useState([]);
  const [awardableSkills, setAwardableSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyEnrollmentId, setBusyEnrollmentId] = useState(null);
  const [assigningInstructor, setAssigningInstructor] = useState(false);
  const [instructorPickerVisible, setInstructorPickerVisible] = useState(false);
  const [confirmInstructorModal, setConfirmInstructorModal] = useState(null);
  const [instructorConflictModal, setInstructorConflictModal] = useState(null);
  const [confirmActionModal, setConfirmActionModal] = useState(null);
  const [skillPickerEnrollment, setSkillPickerEnrollment] = useState(null);
  const [awardingSkill, setAwardingSkill] = useState(false);

  const [notesModalEnrollment, setNotesModalEnrollment] = useState(null);

  const [paymentModalEnrollment, setPaymentModalEnrollment] = useState(null);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [refundModalEnrollment, setRefundModalEnrollment] = useState(null);
  const [processingRefund, setProcessingRefund] = useState(false);

  // Gift card / discount at payment-collection time — for a purchase that
  // was created without payment (e.g. enrolled, dropped, re-enrolled before
  // ever paying) and is only now having payment processed. Gift card field
  // is gated by the same 'gift_cards' flag used everywhere else in the app;
  // discount has no such flag.
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [paymentGiftCardCode, setPaymentGiftCardCode] = useState('');
  const [paymentGiftCardInfo, setPaymentGiftCardInfo] = useState(null);
  const [paymentGiftCardError, setPaymentGiftCardError] = useState('');
  const [validatingPaymentGiftCard, setValidatingPaymentGiftCard] = useState(false);
  const [paymentDiscountCode, setPaymentDiscountCode] = useState('');
  const [paymentDiscountInfo, setPaymentDiscountInfo] = useState(null);
  const [paymentDiscountError, setPaymentDiscountError] = useState('');
  const [validatingPaymentDiscount, setValidatingPaymentDiscount] = useState(false);
  const [showPaymentDiscountsModal, setShowPaymentDiscountsModal] = useState(false);
  const [availablePaymentDiscounts, setAvailablePaymentDiscounts] = useState([]);
  const [loadingPaymentDiscounts, setLoadingPaymentDiscounts] = useState(false);
  const [paymentDiscountsError, setPaymentDiscountsError] = useState('');

  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftCardsEnabled).catch(() => setGiftCardsEnabled(false));
  }, []);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLinkData, setPaypalLinkData] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [checkingPaymentStatus, setCheckingPaymentStatus] = useState(false);

  // ----- Role gating -----
  // Admins manage the full roster (enroll/drop/waitlist/reassign/payments/
  // refunds). Non-admin "staff" (instructors) can still award skill badges
  // and mark students completed, but cannot change roster composition,
  // process payments/refunds, or reassign the lead instructor.
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleLoaded, setRoleLoaded] = useState(false);
  const canManageRoster = isAdmin;

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [classId])
  );

  useEffect(() => {
    loadRole();
  }, []);

  const loadRole = async () => {
    try {
      const userId = await AsyncStorage.getItem('users_id');
      let adminStatus = false;
      if (userId) {
        const permissionsResponse = await authFetch(`/users/${userId}/permissions`);
        if (permissionsResponse.ok) {
          const permissionsData = await permissionsResponse.json();
          adminStatus = !!permissionsData?.permissions?.is_admin;
        }
      }
      setIsAdmin(adminStatus);
    } catch (error) {
      console.error('Error loading role for roster:', error);
    } finally {
      setRoleLoaded(true);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([loadRoster(), loadClassInfo(), loadInstructors(), loadAwardableSkills()]);
    setLoading(false);
  };

  const loadRoster = async () => {
    if (!classId) return;
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}/roster`);
      if (response.ok) {
        const data = await response.json();
        setRoster(data.roster || []);
        setCounts(data.counts || { enrolled: 0, waitlisted: 0, dropped: 0, completed: 0 });
        setSeatsRemaining(data.seats_remaining ?? 0);
        setMinStudents(data.min_students ?? 0);
        setMaxStudents(data.max_students ?? 0);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load class roster');
      }
    } catch (error) {
      console.error('Error loading group class roster:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const loadClassInfo = async () => {
    if (!classId) return;
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}`);
      if (response.ok) {
        const data = await response.json();
        setClassInfo(data.class || null);
      }
    } catch (error) {
      console.error('Error loading group class info:', error);
    }
  };

  // Read-only reuse of the existing instructor roster — never written to here.
  const loadInstructors = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/instructors'));
      if (response.ok) {
        const data = await response.json();
        setInstructors((data.instructors || []).filter((i) => i.is_active === 1 || i.is_active === true));
      }
    } catch (error) {
      console.error('Error loading instructors for roster:', error);
    }
  };

  const loadAwardableSkills = async () => {
    if (!classId) return;
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}/awardable-skills`);
      if (response.ok) {
        const data = await response.json();
        setAwardableSkills(data.skills || []);
      }
    } catch (error) {
      console.error('Error loading awardable skills for class:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const updateEnrollmentStatus = async (enrollment, newStatus) => {
    setBusyEnrollmentId(enrollment.enrollment_id);
    try {
      const response = await authFetch(`/admin/group-lessons/enrollments/${enrollment.enrollment_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (response.ok) {
        await loadRoster();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to update enrollment');
      }
    } catch (error) {
      console.error('Error updating group enrollment status:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setBusyEnrollmentId(null);
    }
  };

  const handleDrop = (enrollment) => setConfirmActionModal({
    enrollment,
    newStatus: 'dropped',
    title: 'Drop Student?',
    note: 'They will be removed from the active roster for this class.',
    icon: 'close-circle',
    iconColor: '#dc2626',
    iconBg: '#fef2f2',
    confirmLabel: 'Drop',
    confirmColor: '#dc2626',
  });
  const handlePromote = (enrollment) => setConfirmActionModal({
    enrollment,
    newStatus: 'enrolled',
    title: 'Promote from Waitlist?',
    note: 'They will move from the waitlist to an enrolled seat.',
    icon: 'arrow-up-circle',
    iconColor: '#16a34a',
    iconBg: '#f0fdf4',
    confirmLabel: 'Promote',
    confirmColor: '#16a34a',
  });
  const handleComplete = (enrollment) => setConfirmActionModal({
    enrollment,
    newStatus: 'completed',
    title: 'Mark as Completed?',
    note: "Their enrollment will be marked as completed.",
    icon: 'checkmark-done-circle',
    iconColor: '#0284c7',
    iconBg: '#eff6ff',
    confirmLabel: 'Mark Completed',
    confirmColor: '#0284c7',
  });
  const handleReinstate = (enrollment, toStatus) => setConfirmActionModal({
    enrollment,
    newStatus: toStatus,
    title: `Move to "${statusLabel(toStatus)}"?`,
    note: `They will be moved back to "${statusLabel(toStatus)}".`,
    icon: 'refresh-circle',
    iconColor: '#0284c7',
    iconBg: '#eff6ff',
    confirmLabel: 'Confirm',
    confirmColor: '#0284c7',
  });

  const renderConfirmActionModal = () => {
    if (!confirmActionModal) return null;
    const { enrollment, newStatus, title, note, icon, iconColor, iconBg, confirmLabel, confirmColor } = confirmActionModal;
    return (
      <Modal
        visible={!!confirmActionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmActionModal(null)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalCard}>
            <View style={[styles.confirmModalIconWrap, { backgroundColor: iconBg }]}>
              <Ionicons name={icon} size={32} color={iconColor} />
            </View>
            <Text style={styles.confirmModalTitle}>{title}</Text>
            <View style={styles.confirmModalInfoBox}>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="person-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{enrollment.learner_name}</Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="library-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{classInfo?.name || classNameParam}</Text>
              </View>
            </View>
            <Text style={styles.confirmModalNote}>{note}</Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => setConfirmActionModal(null)}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: confirmColor }]}
                onPress={() => { setConfirmActionModal(null); updateEnrollmentStatus(enrollment, newStatus); }}
              >
                <Ionicons name="checkmark" size={16} color="#fff" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>{confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const resetPaymentCodes = () => {
    setPaymentGiftCardCode(''); setPaymentGiftCardInfo(null); setPaymentGiftCardError('');
    setPaymentDiscountCode(''); setPaymentDiscountInfo(null); setPaymentDiscountError('');
    setShowPaymentDiscountsModal(false);
  };
  const openPaymentModal = (enrollment) => { resetPaymentCodes(); setPaymentModalEnrollment(enrollment); };
  const closePaymentModal = () => { setPaymentModalEnrollment(null); resetPaymentCodes(); };

  const getPaymentGiftCardApplied = () => {
    if (!paymentGiftCardInfo?.valid) return 0;
    const price = paymentModalEnrollment?.price_paid || 0;
    return Math.min(paymentGiftCardInfo.balance, price);
  };
  const getPaymentDiscountApplied = () => (paymentDiscountInfo?.valid ? paymentDiscountInfo.discount_amount : 0);
  const getPaymentFinalAmount = () => Math.max(0, (paymentModalEnrollment?.price_paid || 0) - getPaymentGiftCardApplied() - getPaymentDiscountApplied());

  const handleApplyPaymentGiftCard = async () => {
    if (!paymentGiftCardCode.trim()) { setPaymentGiftCardError('Please enter a gift card code'); return; }
    setValidatingPaymentGiftCard(true);
    setPaymentGiftCardError('');
    try {
      const resp = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: paymentGiftCardCode.trim().toUpperCase() }),
      });
      const data = await resp.json();
      if (data.valid) {
        setPaymentGiftCardInfo(data);
        setPaymentGiftCardError('');
        setPaymentDiscountInfo(null);
        setPaymentDiscountCode('');
      } else {
        setPaymentGiftCardError(data.error || 'Invalid gift card code');
        setPaymentGiftCardInfo(null);
      }
    } catch {
      setPaymentGiftCardError('Could not validate gift card. Please try again.');
    } finally {
      setValidatingPaymentGiftCard(false);
    }
  };

  const handleRemovePaymentGiftCard = () => {
    setPaymentGiftCardCode(''); setPaymentGiftCardInfo(null); setPaymentGiftCardError('');
    setPaymentDiscountInfo(null);
  };

  const handleApplyPaymentDiscount = async () => {
    if (!paymentDiscountCode.trim()) { setPaymentDiscountError('Please enter a discount code'); return; }
    setValidatingPaymentDiscount(true);
    setPaymentDiscountError('');
    try {
      const afterGiftCard = (paymentModalEnrollment?.price_paid || 0) - getPaymentGiftCardApplied();
      const resp = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: paymentDiscountCode.trim(), purchase_amount: afterGiftCard, purchase_type: 'packages' }),
      });
      const data = await resp.json();
      if (data.valid) {
        setPaymentDiscountInfo(data);
        setPaymentDiscountError('');
      } else {
        setPaymentDiscountError(data.error || 'Invalid discount code');
        setPaymentDiscountInfo(null);
      }
    } catch {
      setPaymentDiscountError('Could not validate discount code. Please try again.');
    } finally {
      setValidatingPaymentDiscount(false);
    }
  };

  const handleRemovePaymentDiscount = () => {
    setPaymentDiscountCode(''); setPaymentDiscountInfo(null); setPaymentDiscountError('');
  };

  const openPaymentDiscountsBrowser = async () => {
    setShowPaymentDiscountsModal(true);
    setPaymentDiscountsError('');
    setLoadingPaymentDiscounts(true);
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
        setAvailablePaymentDiscounts(list);
      } else {
        setPaymentDiscountsError(data.error || 'Failed to load discount codes');
      }
    } catch (err) {
      console.error('Error loading discount codes:', err);
      setPaymentDiscountsError('Failed to load discount codes');
    } finally {
      setLoadingPaymentDiscounts(false);
    }
  };

  const pickPaymentDiscount = async (d) => {
    setShowPaymentDiscountsModal(false);
    setPaymentDiscountCode(d.code);
    setPaymentDiscountError('');
    setPaymentDiscountInfo(null);
    setValidatingPaymentDiscount(true);
    try {
      const afterGiftCard = (paymentModalEnrollment?.price_paid || 0) - getPaymentGiftCardApplied();
      const response = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: d.code, purchase_amount: afterGiftCard, purchase_type: 'packages' }),
      });
      const result = await response.json();
      if (result.valid) {
        setPaymentDiscountInfo(result);
      } else {
        setPaymentDiscountError(result.error || 'Invalid discount code');
      }
    } catch (e) {
      setPaymentDiscountError('Failed to apply discount');
    } finally {
      setValidatingPaymentDiscount(false);
    }
  };

  // Process Payment — mirrors AdminPaymentScreen's "Process Payment" modal
  // (Accept Cash / PayPal Payment / Card Payment) for a single pending,
  // enrolled purchase, writing only to group_lesson_package_purchases via
  // the existing isolated /admin/group-lessons/purchases/<id>/... routes.
  const processPayment = async (paymentMethod) => {
    if (!paymentModalEnrollment) return;
    setProcessingPayment(true);
    try {
      const response = await authFetch(`/admin/group-lessons/purchases/${paymentModalEnrollment.purchase_id}/payment`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_status: 'paid',
          payment_method: paymentMethod,
          discount_code: paymentDiscountInfo?.valid ? paymentDiscountInfo.code : null,
          discount_amount: paymentDiscountInfo?.valid ? getPaymentDiscountApplied() : 0,
          gift_card_code: paymentGiftCardInfo?.valid ? paymentGiftCardInfo.code : null,
          gift_card_amount: paymentGiftCardInfo?.valid ? getPaymentGiftCardApplied() : 0,
        }),
      });
      if (response.ok) {
        closePaymentModal();
        await loadRoster();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to update payment');
      }
    } catch (error) {
      console.error('Error processing group lesson payment:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setProcessingPayment(false);
    }
  };

  // Refund a dropped student's purchase — mirrors AdminPaymentScreen's
  // "Process Refund" (PayPal API refund when paid via PayPal, else manual
  // mark as refunded), writing only to group_lesson_package_purchases via
  // the existing isolated /admin/group-lessons/purchases/<id>/refund route.
  const processGroupRefund = async () => {
    if (!refundModalEnrollment) return;
    setProcessingRefund(true);
    try {
      const response = await authFetch(`/admin/group-lessons/purchases/${refundModalEnrollment.purchase_id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Refund processed by admin' }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        const method = result.paypal_refund_id
          ? 'PayPal refund issued automatically'
          : result.refund_method === 'cash'
          ? 'Marked as refunded — please return cash to student'
          : result.refund_method === 'card'
          ? 'Marked as refunded — please process card refund on terminal'
          : 'Marked as refunded';
        WebCompatibleAlert.alert('Refund Processed ✅', method);
        setRefundModalEnrollment(null);
        await loadRoster();
      } else {
        WebCompatibleAlert.alert('Refund Failed', result.error || result.detail || 'Could not process refund');
      }
    } catch (error) {
      console.error('Error processing group lesson refund:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setProcessingRefund(false);
    }
  };

  const generatePaypalLink = async () => {
    if (!paymentModalEnrollment) return;
    setGeneratingPaypalLink(true);
    setLinkCopied(false);
    try {
      const response = await authFetch(`/admin/group-lessons/purchases/${paymentModalEnrollment.purchase_id}/generate-paypal-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discount_code: paymentDiscountInfo?.valid ? paymentDiscountInfo.code : null,
          discount_amount: paymentDiscountInfo?.valid ? getPaymentDiscountApplied() : 0,
          gift_card_code: paymentGiftCardInfo?.valid ? paymentGiftCardInfo.code : null,
          gift_card_amount: paymentGiftCardInfo?.valid ? getPaymentGiftCardApplied() : 0,
        }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setPaypalLinkData(data);
        closePaymentModal();
        setShowPaypalLinkModal(true);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate PayPal link');
      }
    } catch (error) {
      console.error('Error generating PayPal link for group purchase:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  const copyPaymentLink = async () => {
    if (!paypalLinkData?.payment_link) return;
    const markCopied = () => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    };
    try {
      await Clipboard.setStringAsync(paypalLinkData.payment_link);
      markCopied();
    } catch (error) {
      if (Platform.OS === 'web') {
        try {
          await navigator.clipboard.writeText(paypalLinkData.payment_link);
          markCopied();
        } catch (e) {
          WebCompatibleAlert.alert('Copy Link', paypalLinkData.payment_link);
        }
      } else {
        WebCompatibleAlert.alert('Copy Link', paypalLinkData.payment_link);
      }
    }
  };

  const shareViaWhatsApp = () => {
    if (!paypalLinkData) return;
    const message = encodeURIComponent(
      `*SJIC Lab Payment Request*\n\n` +
      `📚 ${paypalLinkData.lesson_type} - ${paypalLinkData.class_name}\n` +
      `👤 ${paypalLinkData.student_name}\n` +
      `💵 Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click to pay via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `⏰ Link expires in ${paypalLinkData.expires_in || '24 hours'}`
    );
    Linking.openURL(`https://wa.me/?text=${message}`);
  };

  const shareViaSMS = () => {
    if (!paypalLinkData) return;
    const message = encodeURIComponent(
      `SJIC Lab Payment: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)} for ${paypalLinkData.lesson_type} - ${paypalLinkData.class_name}. ` +
      `Pay here: ${paypalLinkData.payment_link}`
    );
    const smsUrl = Platform.OS === 'ios' ? `sms:&body=${message}` : `sms:?body=${message}`;
    Linking.openURL(smsUrl);
  };

  const shareViaEmail = () => {
    if (!paypalLinkData) return;
    const subject = encodeURIComponent('Payment Link for Your Group Lesson');
    const body = encodeURIComponent(
      `Hello,\n\n` +
      `Please complete payment for:\n${paypalLinkData.lesson_type} - ${paypalLinkData.class_name}\n` +
      `Student: ${paypalLinkData.student_name}\n` +
      `Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click here to pay securely via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `This link expires in ${paypalLinkData.expires_in || '24 hours'}.\n\n` +
      `Thank you!\nSJIC Lab Team`
    );
    Linking.openURL(`mailto:?subject=${subject}&body=${body}`);
  };

  const closePaypalLinkModal = () => {
    setShowPaypalLinkModal(false);
    setPaypalLinkData(null);
  };

  const checkPaymentStatus = async () => {
    if (!paypalLinkData?.purchase_id) return;
    setCheckingPaymentStatus(true);
    try {
      const response = await authFetch(`/admin/group-lessons/purchases/${paypalLinkData.purchase_id}/check-payment`);
      const data = await response.json();
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          WebCompatibleAlert.alert('Payment Received! ✅', 'The payment has been completed.');
          closePaypalLinkModal();
          await loadRoster();
        } else {
          WebCompatibleAlert.alert('Payment Pending', 'Payment has not been completed yet.');
        }
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not check payment status');
      }
    } catch (error) {
      console.error('Error checking group lesson payment status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    } finally {
      setCheckingPaymentStatus(false);
    }
  };

  const renderPaymentModal = () => {
    if (!paymentModalEnrollment) return null;
    const enrollment = paymentModalEnrollment;
    const busy = processingPayment || generatingPaypalLink;
    return (
      <Modal
        // Hidden (rather than left visible underneath) while the discount
        // browser is open — react-native-web portals each <Modal> into
        // document.body independently, and stacks them by DOM mount order
        // rather than which one opened more recently, so two simultaneous
        // <Modal>s here render with this one on top regardless of zIndex.
        // Only ever showing one at a time sidesteps that entirely.
        visible={!!paymentModalEnrollment && !showPaymentDiscountsModal}
        transparent
        animationType="fade"
        onRequestClose={() => (busy ? null : closePaymentModal())}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalCard}>
            <View style={[styles.confirmModalIconWrap, { backgroundColor: '#eff6ff' }]}>
              <Ionicons name="card" size={32} color="#0284c7" />
            </View>
            <Text style={styles.confirmModalTitle}>Process Payment</Text>
            <View style={styles.confirmModalInfoBox}>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="person-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{enrollment.learner_name}</Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="library-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{classInfo?.name || classNameParam}</Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="cash-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>
                  ${enrollment.price_paid != null ? enrollment.price_paid.toFixed(2) : '0.00'}
                </Text>
              </View>
            </View>

            <View style={{ width: '100%' }}>
              {giftCardsEnabled && (
                <View style={styles.codeBlock}>
                  <Text style={styles.codeBlockLabel}>Gift Card</Text>
                  <View style={styles.codeRow}>
                    <TextInput
                      style={[styles.codeInput, paymentGiftCardInfo?.valid && styles.codeInputApplied]}
                      placeholder="SJIC-XXXXXXXX"
                      autoCapitalize="characters"
                      value={paymentGiftCardCode}
                      onChangeText={(t) => { setPaymentGiftCardCode(t.toUpperCase()); setPaymentGiftCardError(''); if (paymentGiftCardInfo) { setPaymentGiftCardInfo(null); setPaymentDiscountInfo(null); } }}
                      editable={!paymentGiftCardInfo?.valid}
                    />
                    {paymentGiftCardInfo?.valid ? (
                      <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemovePaymentGiftCard}>
                        <Ionicons name="close" size={16} color="#dc2626" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.codeApplyBtn, (!paymentGiftCardCode.trim() || validatingPaymentGiftCard) && { opacity: 0.5 }]}
                        onPress={handleApplyPaymentGiftCard}
                        disabled={!paymentGiftCardCode.trim() || validatingPaymentGiftCard}
                      >
                        {validatingPaymentGiftCard ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                      </TouchableOpacity>
                    )}
                  </View>
                  {!!paymentGiftCardError && <Text style={styles.codeErrorText}>{paymentGiftCardError}</Text>}
                  {paymentGiftCardInfo?.valid && (
                    <Text style={styles.codeSuccessText}>
                      <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> Gift card applied — ${getPaymentGiftCardApplied().toFixed(2)} off (balance: ${Number(paymentGiftCardInfo.balance).toFixed(2)})
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.codeBlock}>
                <View style={styles.codeBlockHeaderRow}>
                  <Text style={styles.codeBlockLabel}>Discount Code</Text>
                  <TouchableOpacity onPress={openPaymentDiscountsBrowser}>
                    <Text style={styles.browseDiscountsLinkText}>Browse available</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.codeRow}>
                  <TextInput
                    style={[styles.codeInput, paymentDiscountInfo?.valid && styles.codeInputApplied]}
                    placeholder="e.g. SUMMER10"
                    autoCapitalize="characters"
                    value={paymentDiscountCode}
                    onChangeText={(t) => { setPaymentDiscountCode(t.toUpperCase()); setPaymentDiscountError(''); if (paymentDiscountInfo) setPaymentDiscountInfo(null); }}
                    editable={!paymentDiscountInfo?.valid}
                  />
                  {paymentDiscountInfo?.valid ? (
                    <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemovePaymentDiscount}>
                      <Ionicons name="close" size={16} color="#dc2626" />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.codeApplyBtn, (!paymentDiscountCode.trim() || validatingPaymentDiscount) && { opacity: 0.5 }]}
                      onPress={handleApplyPaymentDiscount}
                      disabled={!paymentDiscountCode.trim() || validatingPaymentDiscount}
                    >
                      {validatingPaymentDiscount ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                    </TouchableOpacity>
                  )}
                </View>
                {!!paymentDiscountError && <Text style={styles.codeErrorText}>{paymentDiscountError}</Text>}
                {paymentDiscountInfo?.valid && (
                  <Text style={styles.codeSuccessText}>
                    <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> {paymentDiscountInfo.description || 'Discount applied!'} (-${paymentDiscountInfo.discount_amount.toFixed(2)})
                  </Text>
                )}
              </View>

              {(getPaymentGiftCardApplied() > 0 || getPaymentDiscountApplied() > 0) && (
                <View style={styles.codeFinalAmountRow}>
                  <Text style={styles.codeFinalAmountLabel}>Total due now</Text>
                  <Text style={styles.codeFinalAmountValue}>${getPaymentFinalAmount().toFixed(2)}</Text>
                </View>
              )}
            </View>

            <Text style={styles.sectionLabel}>Accept Payment</Text>

            <TouchableOpacity
              style={[styles.paymentOptionButton, { backgroundColor: '#16a34a' }]}
              onPress={() => processPayment('cash')}
              disabled={busy}
            >
              <Ionicons name="cash" size={22} color="#fff" />
              <View style={styles.paymentOptionText}>
                <Text style={styles.paymentOptionTitle}>Accept Cash</Text>
                <Text style={styles.paymentOptionDesc}>Mark as paid with cash</Text>
              </View>
              {processingPayment && <ActivityIndicator size="small" color="#fff" />}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.paymentOptionButton, { backgroundColor: '#0070BA' }]}
              onPress={generatePaypalLink}
              disabled={busy}
            >
              <Ionicons name="logo-paypal" size={22} color="#fff" />
              <View style={styles.paymentOptionText}>
                <Text style={styles.paymentOptionTitle}>PayPal Payment</Text>
                <Text style={styles.paymentOptionDesc}>Generate payment link or QR code</Text>
              </View>
              {generatingPaypalLink && <ActivityIndicator size="small" color="#fff" />}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.paymentOptionButton, { backgroundColor: '#2563eb' }]}
              onPress={() => processPayment('card')}
              disabled={busy}
            >
              <Ionicons name="card" size={22} color="#fff" />
              <View style={styles.paymentOptionText}>
                <Text style={styles.paymentOptionTitle}>Card Payment</Text>
                <Text style={styles.paymentOptionDesc}>Mark as paid with card</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.confirmModalCancelBtn}
              onPress={closePaymentModal}
              disabled={busy}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  const renderPaymentDiscountsModal = () => (
    <Modal
      visible={showPaymentDiscountsModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowPaymentDiscountsModal(false)}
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
            <TouchableOpacity onPress={() => setShowPaymentDiscountsModal(false)} style={styles.discountsModalClose}>
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </LinearGradient>

          <ScrollView style={styles.discountsModalBody} contentContainerStyle={{ padding: 16 }}>
            {loadingPaymentDiscounts && (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#0284c7" />
                <Text style={{ marginTop: 12, color: '#64748b', fontSize: 13 }}>Loading discounts...</Text>
              </View>
            )}
            {!loadingPaymentDiscounts && paymentDiscountsError ? (
              <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                <Ionicons name="alert-circle" size={36} color="#dc2626" />
                <Text style={{ marginTop: 8, color: '#dc2626', fontSize: 13 }}>{paymentDiscountsError}</Text>
              </View>
            ) : null}
            {!loadingPaymentDiscounts && !paymentDiscountsError && availablePaymentDiscounts.length === 0 && (
              <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                <Ionicons name="pricetag-outline" size={36} color="#94a3b8" />
                <Text style={{ marginTop: 8, color: '#64748b', fontSize: 13 }}>No active discounts available</Text>
              </View>
            )}
            {!loadingPaymentDiscounts && availablePaymentDiscounts.map((d) => {
              const isPercent = d.discount_type === 'percentage';
              const valueLabel = isPercent ? `${parseFloat(d.discount_value).toFixed(0)}%` : `$${parseFloat(d.discount_value).toFixed(2)}`;
              const validUntil = d.valid_until ? new Date(d.valid_until).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
              return (
                <TouchableOpacity
                  key={d.discount_id}
                  style={styles.discountCard}
                  onPress={() => pickPaymentDiscount(d)}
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
  );

  const renderRefundModal = () => {
    if (!refundModalEnrollment) return null;
    const enrollment = refundModalEnrollment;
    return (
      <Modal
        visible={!!refundModalEnrollment}
        transparent
        animationType="fade"
        onRequestClose={() => (processingRefund ? null : setRefundModalEnrollment(null))}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalCard}>
            <View style={[styles.confirmModalIconWrap, { backgroundColor: '#fef2f2' }]}>
              <Ionicons name="cash" size={32} color="#dc2626" />
            </View>
            <Text style={styles.confirmModalTitle}>Process Refund</Text>
            <View style={styles.confirmModalInfoBox}>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="person-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{enrollment.learner_name}</Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="library-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{classInfo?.name || classNameParam}</Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="cash-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>
                  ${enrollment.price_paid != null ? enrollment.price_paid.toFixed(2) : '0.00'}
                </Text>
              </View>
            </View>
            <Text style={styles.confirmModalNote}>
              This will refund the payment for this enrollment. If it was paid via PayPal, the refund
              will be issued automatically; otherwise it will be marked as refunded for manual processing.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => setRefundModalEnrollment(null)}
                disabled={processingRefund}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: '#dc2626' }]}
                onPress={processGroupRefund}
                disabled={processingRefund}
              >
                {processingRefund ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="cash" size={16} color="#fff" />
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>Refund</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderPaypalLinkModal = () => (
    <Modal visible={showPaypalLinkModal} animationType="slide" transparent onRequestClose={closePaypalLinkModal}>
      <View style={styles.paypalModalOverlay}>
        <View style={styles.paypalModalContent}>
          <View style={styles.paypalModalHeader}>
            <Text style={styles.paypalModalTitle}>📲 PayPal Payment Link</Text>
            <TouchableOpacity onPress={closePaypalLinkModal}>
              <Ionicons name="close" size={24} color="#0284c7" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.paypalModalBody}>
            {paypalLinkData && (
              <>
                <View style={styles.paypalLinkInfoBox}>
                  <Text style={styles.paypalLinkInfoTitle}>{paypalLinkData.lesson_type} - {paypalLinkData.class_name}</Text>
                  <Text style={styles.paypalLinkInfoDetail}>👤 {paypalLinkData.student_name}</Text>
                  <Text style={styles.paypalLinkInfoAmount}>💵 ${parseFloat(paypalLinkData.amount || 0).toFixed(2)}</Text>
                </View>

                <View style={styles.qrCodeContainer}>
                  <Image
                    source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLinkData.payment_link)}` }}
                    style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 10 }}
                    resizeMode="contain"
                  />
                </View>
                <Text style={styles.qrCodeHint}>Scan to pay on the spot, or use the options below.</Text>

                <View style={styles.linkContainer}>
                  <Text style={styles.linkText} numberOfLines={2}>{paypalLinkData.payment_link}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.copyButton, linkCopied && styles.copyButtonCopied]}
                  onPress={copyPaymentLink}
                >
                  <Ionicons name={linkCopied ? 'checkmark-circle' : 'copy-outline'} size={18} color="#fff" />
                  <Text style={styles.copyButtonText}>{linkCopied ? 'Copied!' : 'Copy Link'}</Text>
                </TouchableOpacity>

                <View style={styles.shareButtonsRow}>
                  <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#25D366' }]} onPress={shareViaWhatsApp}>
                    <Ionicons name="logo-whatsapp" size={20} color="#fff" />
                    <Text style={styles.shareButtonText}>WhatsApp</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#34B7F1' }]} onPress={shareViaSMS}>
                    <Ionicons name="chatbubble-outline" size={20} color="#fff" />
                    <Text style={styles.shareButtonText}>SMS</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.shareButton, { backgroundColor: '#EA4335' }]} onPress={shareViaEmail}>
                    <Ionicons name="mail-outline" size={20} color="#fff" />
                    <Text style={styles.shareButtonText}>Email</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity style={styles.checkStatusButton} onPress={checkPaymentStatus} disabled={checkingPaymentStatus}>
                  {checkingPaymentStatus
                    ? <ActivityIndicator size="small" color="#0284c7" />
                    : <Ionicons name="refresh-outline" size={18} color="#0284c7" />}
                  <Text style={styles.checkStatusText}>Check Payment Status</Text>
                </TouchableOpacity>

                <Text style={styles.expiryNotice}>⏰ This link expires in {paypalLinkData.expires_in || '24 hours'}</Text>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  const currentInstructorLabel = classInfo?.instructor_name || 'Unassigned (placeholder)';

  const assignInstructor = async (instructorId, force = false) => {
    setAssigningInstructor(true);
    try {
      const response = await authFetch(`/admin/group-lessons/classes/${classId}/assign-instructor`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructor_id: instructorId, force }),
      });
      if (response.ok) {
        WebCompatibleAlert.alert('Success', instructorId ? 'Instructor assigned — the roster has been notified by email.' : 'Instructor assignment cleared.');
        await loadClassInfo();
      } else {
        const errorData = await response.json();
        if (errorData.error === 'instructor_schedule_conflict') {
          const instructor = instructors.find((i) => i.instructor_id === instructorId);
          setInstructorConflictModal({
            instructorId,
            instructorName: instructor ? `${instructor.first_name} ${instructor.last_name}` : 'This instructor',
            unavailableDates: errorData.unavailable_dates || [],
            totalRequested: errorData.total_requested || 0,
            alternatives: errorData.alternative_instructors || [],
          });
        } else {
          WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to assign instructor');
        }
      }
    } catch (error) {
      console.error('Error assigning instructor:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setAssigningInstructor(false);
    }
  };

  const confirmInstructor = (value) => {
    const instructorId = value === '' ? null : Number(value);
    const instructor = instructorId ? instructors.find((i) => i.instructor_id === instructorId) : null;
    const instructorName = instructor ? `${instructor.first_name} ${instructor.last_name}` : null;
    setInstructorPickerVisible(false);
    setConfirmInstructorModal({ instructorId, instructorName });
  };

  const renderConfirmInstructorModal = () => {
    if (!confirmInstructorModal) return null;
    const { instructorId, instructorName } = confirmInstructorModal;
    const isAssigning = !!instructorId;
    return (
      <Modal
        visible={!!confirmInstructorModal}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmInstructorModal(null)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalCard}>
            <View style={[styles.confirmModalIconWrap, { backgroundColor: isAssigning ? '#eff6ff' : '#fff7ed' }]}>
              <Ionicons name={isAssigning ? 'person-add' : 'person-remove-outline'} size={32} color={isAssigning ? '#2563eb' : '#f59e0b'} />
            </View>
            <Text style={styles.confirmModalTitle}>
              {isAssigning ? 'Assign Instructor?' : 'Clear Instructor?'}
            </Text>
            <View style={styles.confirmModalInfoBox}>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="person-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>
                  {isAssigning ? instructorName : 'Revert to placeholder (unassigned)'}
                </Text>
              </View>
              <View style={styles.confirmModalInfoRow}>
                <Ionicons name="library-outline" size={14} color="#64748b" />
                <Text style={styles.confirmModalInfoText}>{classInfo?.name || classNameParam}</Text>
              </View>
            </View>
            <Text style={styles.confirmModalNote}>
              The enrolled roster will be notified by email with the updated instructor.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => setConfirmInstructorModal(null)}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: isAssigning ? '#2563eb' : '#f59e0b' }]}
                onPress={() => { setConfirmInstructorModal(null); assignInstructor(instructorId); }}
              >
                <Ionicons name={isAssigning ? 'checkmark' : 'close'} size={16} color="#fff" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>
                  {isAssigning ? 'Assign' : 'Clear'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const renderInstructorConflictModal = () => {
    if (!instructorConflictModal) return null;
    const { instructorId, instructorName, unavailableDates, totalRequested, alternatives } = instructorConflictModal;
    const shownDates = unavailableDates.slice(0, 6);
    const moreCount = unavailableDates.length - shownDates.length;
    // "Any Instructor" is a generic placeholder row used by the private-lesson
    // booking flow — not a real person admins can pick here.
    const realAlternatives = alternatives.filter(
      (a) => (a.name || '').trim().toLowerCase() !== 'any instructor'
    );

    const pickDifferentInstructor = () => {
      setInstructorConflictModal(null);
      openInstructorPicker();
    };

    return (
      <Modal
        visible={!!instructorConflictModal}
        transparent
        animationType="fade"
        onRequestClose={() => setInstructorConflictModal(null)}
      >
        <View style={styles.confirmModalOverlay}>
          <View style={styles.conflictCard}>
            <View style={styles.conflictIconWrap}>
              <Ionicons name="alert-circle" size={34} color="#d97706" />
            </View>
            <Text style={styles.confirmModalTitle}>Availability Conflict</Text>
            <Text style={styles.conflictSubtitle}>
              <Text style={{ fontWeight: '700' }}>{instructorName}</Text> isn't marked available for the remaining sessions in this class.
            </Text>

            <View style={styles.conflictCountBadge}>
              <Text style={styles.conflictCountText}>
                {unavailableDates.length} of {totalRequested} sessions conflict
              </Text>
            </View>

            <ScrollView style={styles.conflictDatesScroll}>
              <View style={styles.conflictDatesWrap}>
                {shownDates.map((d) => (
                  <View key={d} style={styles.conflictDateChip}>
                    <Ionicons name="calendar-outline" size={13} color="#92400e" />
                    <Text style={styles.conflictDateChipText}>{formatShortDate(d)}</Text>
                  </View>
                ))}
                {moreCount > 0 && (
                  <View style={[styles.conflictDateChip, styles.conflictDateChipMore]}>
                    <Text style={styles.conflictDateChipText}>+{moreCount} more</Text>
                  </View>
                )}
              </View>
            </ScrollView>

            {realAlternatives.length > 0 && (
              <View style={styles.conflictAltBox}>
                <Text style={styles.conflictAltHeader}>Instructors with availability</Text>
                {realAlternatives.slice(0, 3).map((a, idx) => {
                  const pct = a.coverage_percent != null
                    ? Math.round(a.coverage_percent)
                    : Math.round((a.available_count / Math.max(a.total_requested, 1)) * 100);
                  return (
                    <View key={a.name} style={[styles.conflictAltRow, idx === 0 && { borderTopWidth: 0 }]}>
                      <View style={styles.conflictAltNameWrap}>
                        <Ionicons name="person-circle-outline" size={18} color="#0284c7" />
                        <Text style={styles.conflictAltName} numberOfLines={1}>{a.name}</Text>
                      </View>
                      <View style={[styles.conflictAltCoverageBadge, pct === 100 && styles.conflictAltCoverageBadgeFull]}>
                        <Text style={[styles.conflictAltCoverageText, pct === 100 && styles.conflictAltCoverageTextFull]}>
                          {a.available_count}/{a.total_requested} · {pct}%
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.confirmModalButtons}>
              <TouchableOpacity
                style={styles.confirmModalCancelBtn}
                onPress={() => { setInstructorConflictModal(null); assignInstructor(instructorId, true); }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#64748b' }}>Assign Anyway</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmModalConfirmBtn, { backgroundColor: '#0284c7' }]}
                onPress={pickDifferentInstructor}
              >
                <Ionicons name="people-outline" size={18} color="#fff" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#fff', marginLeft: 6 }}>Pick Different Instructor</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  const openInstructorPicker = () => setInstructorPickerVisible(true);

  // Lead instructor (and reassignments) must hold a specialty in this class's
  // subject — same rule the backend enforces for substitutes.
  const eligibleInstructors = useMemo(() => {
    const subjectName = classInfo?.subject_name;
    if (!subjectName) return instructors;
    return instructors.filter((i) =>
      (i.specialty_names || '')
        .split(',')
        .map((n) => n.trim().toLowerCase())
        .includes(subjectName.toLowerCase())
    );
  }, [instructors, classInfo]);

  const instructorPickerOptions = [{ label: 'Unassigned (placeholder)', value: '' }]
    .concat(eligibleInstructors.map((i) => ({ label: `${i.first_name} ${i.last_name}`, value: String(i.instructor_id) })));
  const selectedInstructor = instructors.find(
    (i) => `${i.first_name} ${i.last_name}` === classInfo?.instructor_name
  );

  const openSkillPicker = (enrollment) => {
    const alreadyAwarded = new Set((enrollment.awarded_skills || []).map((s) => s.skill_id));
    const remaining = awardableSkills.filter((s) => !alreadyAwarded.has(s.skill_id));
    if (remaining.length === 0) {
      WebCompatibleAlert.alert(
        'No Badges Remaining',
        `${enrollment.learner_name} already holds every badge available for this class's subject${classInfo?.level_name ? ` and ${classInfo.level_name} level` : ''}.`
      );
      return;
    }
    setSkillPickerEnrollment(enrollment);
  };

  const skillPickerOptions = (() => {
    if (!skillPickerEnrollment) return [];
    const alreadyAwarded = new Set((skillPickerEnrollment.awarded_skills || []).map((s) => s.skill_id));
    return awardableSkills
      .filter((s) => !alreadyAwarded.has(s.skill_id))
      .map((s) => ({
        label: s.level_name ? `${s.name} — ${s.level_name}` : s.name,
        value: String(s.skill_id),
      }));
  })();

  const awardSkill = async (skillId) => {
    const enrollment = skillPickerEnrollment;
    if (!enrollment || !skillId) return;
    setAwardingSkill(true);
    try {
      const response = await authFetch(`/admin/group-lessons/enrollments/${enrollment.enrollment_id}/award-skill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skill_id: Number(skillId) }),
      });
      if (response.ok) {
        const skill = awardableSkills.find((s) => String(s.skill_id) === String(skillId));
        WebCompatibleAlert.alert('Badge Awarded', `${skill ? skill.name : 'Badge'} awarded to ${enrollment.learner_name}.`);
        setSkillPickerEnrollment(null);
        await loadRoster();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.message || errorData.error || 'Failed to award skill');
      }
    } catch (error) {
      console.error('Error awarding group lesson skill:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setAwardingSkill(false);
    }
  };

  const renderSkillBadges = (enrollment) => {
    const skills = enrollment.awarded_skills || [];
    if (skills.length === 0) return null;
    return (
      <View style={styles.skillBadgesRow}>
        {skills.map((s) => (
          <View
            key={s.skill_id}
            style={[styles.skillBadge, { borderColor: s.badge_color || '#7AC143', backgroundColor: (s.badge_color || '#7AC143') + '1A' }]}
          >
            <Ionicons name="ribbon" size={11} color={s.badge_color || '#7AC143'} style={{ marginRight: 3 }} />
            <Text style={[styles.skillBadgeText, { color: s.badge_color || '#7AC143' }]} numberOfLines={1}>{s.name}</Text>
          </View>
        ))}
      </View>
    );
  };

  const renderActionsForRow = (enrollment, compact) => {
    const busy = busyEnrollmentId === enrollment.enrollment_id;
    const buttons = [];
    buttons.push({
      key: 'notes',
      label: 'Notes',
      icon: 'document-text-outline',
      color: '#0284c7',
      onPress: () => setNotesModalEnrollment(enrollment),
    });
    if (enrollment.status === 'enrolled' || enrollment.status === 'completed') {
      buttons.push({ key: 'award', label: 'Award Skill', icon: 'ribbon', color: '#7AC143', onPress: () => openSkillPicker(enrollment) });
    }
    if (enrollment.status === 'enrolled') {
      buttons.push({ key: 'complete', label: 'Mark Completed', icon: 'checkmark-done', color: '#6366f1', onPress: () => handleComplete(enrollment) });
      if (canManageRoster) {
        buttons.push({ key: 'drop', label: 'Drop', icon: 'close-circle', color: '#f44336', onPress: () => handleDrop(enrollment) });
      }
    } else if (enrollment.status === 'waitlisted') {
      if (canManageRoster) {
        buttons.push({ key: 'promote', label: 'Promote', icon: 'arrow-up-circle', color: '#4CAF50', onPress: () => handlePromote(enrollment) });
        buttons.push({ key: 'drop', label: 'Drop', icon: 'close-circle', color: '#f44336', onPress: () => handleDrop(enrollment) });
      }
    } else if (enrollment.status === 'dropped') {
      if (canManageRoster) {
        buttons.push({ key: 'reenroll', label: 'Re-enroll', icon: 'refresh-circle', color: '#4CAF50', onPress: () => handleReinstate(enrollment, 'enrolled') });
        buttons.push({ key: 'waitlist', label: 'Waitlist', icon: 'time', color: '#FF9800', onPress: () => handleReinstate(enrollment, 'waitlisted') });
      }
    }
    return (
      <View style={[styles.rowActions, compact && styles.rowActionsCompact]}>
        {buttons.map((b) => (
          <TouchableOpacity
            key={b.key}
            style={[styles.rowActionButton, busy && styles.rowActionButtonDisabled]}
            onPress={b.onPress}
            disabled={busy}
          >
            <Ionicons name={b.icon} size={15} color={b.color} />
            <Text style={[styles.rowActionText, { color: b.color }]}>{b.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderRosterRow = (enrollment) => (
    <View key={enrollment.enrollment_id} style={styles.rosterCard}>
      <View style={styles.rosterCardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.learnerName}>{enrollment.learner_name}</Text>
          <Text style={styles.learnerType}>
            {enrollment.learner_type === 'dependent' ? 'Dependent' : 'Account holder'} · Enrolled {enrollment.enrolled_at ? enrollment.enrolled_at.slice(0, 10) : '—'}
          </Text>
          {renderSkillBadges(enrollment)}
        </View>
        <View style={[styles.badge, { backgroundColor: (STATUS_COLORS[enrollment.status] || '#94a3b8') + '22' }]}>
          <Text style={[styles.badgeText, { color: STATUS_COLORS[enrollment.status] || '#64748b' }]}>
            {statusLabel(enrollment.status)}
          </Text>
        </View>
      </View>

      <View style={styles.rosterDetailsRow}>
        <Ionicons name="card-outline" size={14} color="#64748b" />
        <Text style={styles.rosterDetailText}>
          {enrollment.total_sessions ? `${enrollment.total_sessions}-lesson package` : 'No package on file'}
          {enrollment.price_paid != null ? ` · $${enrollment.price_paid.toFixed(2)}` : ''}
        </Text>
        {!!enrollment.payment_status && (
          <View style={[styles.badge, styles.paymentBadge, { backgroundColor: paymentBadgeInfo(enrollment).color + '22' }]}>
            <Text style={[styles.badgeText, { color: paymentBadgeInfo(enrollment).color }]}>
              {paymentBadgeInfo(enrollment).label}
            </Text>
          </View>
        )}
        {canManageRoster && enrollment.status === 'enrolled' && enrollment.payment_status === 'pending' && (
          <TouchableOpacity
            style={styles.payNowButton}
            onPress={() => openPaymentModal(enrollment)}
            accessibilityLabel="Process Payment"
            accessibilityHint="Collect payment for this student"
          >
            <Ionicons name="cash-outline" size={15} color="#fff" />
          </TouchableOpacity>
        )}
        {canManageRoster && enrollment.status === 'dropped' && enrollment.payment_status === 'paid' && (
          <TouchableOpacity
            style={styles.refundButton}
            onPress={() => setRefundModalEnrollment(enrollment)}
            accessibilityLabel="Process Refund"
            accessibilityHint="Refund payment for this student"
          >
            <Ionicons name="cash-outline" size={15} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {enrollment.status === 'dropped' && enrollment.dropped_at && (
        <View style={styles.rosterDetailsRow}>
          <Ionicons name="exit-outline" size={14} color="#64748b" />
          <Text style={styles.rosterDetailText}>Dropped {enrollment.dropped_at.slice(0, 10)}</Text>
        </View>
      )}
      {!!enrollment.notes && (
        <View style={styles.rosterDetailsRow}>
          <Ionicons name="document-text-outline" size={14} color="#64748b" />
          <Text style={styles.rosterDetailText} numberOfLines={2}>{enrollment.notes}</Text>
        </View>
      )}

      {renderActionsForRow(enrollment)}
    </View>
  );

  const renderRosterTableHeader = () => (
    <View style={styles.tableHeader}>
      <Text style={[styles.tableHeaderText, { flex: 2 }]}>Learner</Text>
      <Text style={[styles.tableHeaderText, { flex: 1.6 }]}>Package</Text>
      <Text style={[styles.tableHeaderText, { flex: 1.1 }]}>Payment</Text>
      <Text style={[styles.tableHeaderText, { flex: 1.8 }]}>Notes</Text>
      <Text style={[styles.tableHeaderText, { flex: 1.8, textAlign: 'right' }]}>Actions</Text>
    </View>
  );

  const renderRosterTableRow = (enrollment, index) => {
    const extraNote = (enrollment.status === 'dropped' && enrollment.dropped_at)
      ? `Dropped ${enrollment.dropped_at.slice(0, 10)}`
      : (enrollment.notes || '—');
    return (
      <View key={enrollment.enrollment_id} style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
        <View style={{ flex: 2 }}>
          <Text style={styles.tableCell} numberOfLines={1}>{enrollment.learner_name}</Text>
          <Text style={styles.tableCellSub} numberOfLines={1}>
            {enrollment.learner_type === 'dependent' ? 'Dependent' : 'Account holder'} · Enrolled {enrollment.enrolled_at ? enrollment.enrolled_at.slice(0, 10) : '—'}
          </Text>
          {renderSkillBadges(enrollment)}
        </View>
        <Text style={[styles.tableCell, { flex: 1.6 }]} numberOfLines={1}>
          {enrollment.total_sessions ? `${enrollment.total_sessions}-lesson · ` : 'No package'}
          {enrollment.price_paid != null ? `$${enrollment.price_paid.toFixed(2)}` : ''}
        </Text>
        <View style={{ flex: 1.1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          {!!enrollment.payment_status && (
            <View style={[styles.badge, { alignSelf: 'flex-start', backgroundColor: paymentBadgeInfo(enrollment).color + '22' }]}>
              <Text style={[styles.badgeText, { color: paymentBadgeInfo(enrollment).color }]}>
                {paymentBadgeInfo(enrollment).label}
              </Text>
            </View>
          )}
          {canManageRoster && enrollment.status === 'enrolled' && enrollment.payment_status === 'pending' && (
            <TouchableOpacity
              style={styles.payNowButton}
              onPress={() => openPaymentModal(enrollment)}
              accessibilityLabel="Process Payment"
              accessibilityHint="Collect payment for this student"
            >
              <Ionicons name="cash-outline" size={15} color="#fff" />
            </TouchableOpacity>
          )}
          {canManageRoster && enrollment.status === 'dropped' && enrollment.payment_status === 'paid' && (
            <TouchableOpacity
              style={styles.refundButton}
              onPress={() => setRefundModalEnrollment(enrollment)}
              accessibilityLabel="Process Refund"
              accessibilityHint="Refund payment for this student"
            >
              <Ionicons name="cash-outline" size={15} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
        <Text style={[styles.tableCell, styles.tableCellSub, { flex: 1.8 }]} numberOfLines={2}>{extraNote}</Text>
        <View style={{ flex: 1.8, alignItems: 'flex-end' }}>
          {renderActionsForRow(enrollment, true)}
        </View>
      </View>
    );
  };

  const enrolledCount = counts.enrolled || 0;
  const belowMinimum = minStudents > 0 && enrolledCount > 0 && enrolledCount < minStudents;
  const className = classInfo?.name || classNameParam || 'Class Roster';
  const groups = [
    { key: 'enrolled', title: 'Enrolled', items: roster.filter((r) => r.status === 'enrolled') },
    { key: 'waitlisted', title: 'Waitlisted', items: roster.filter((r) => r.status === 'waitlisted') },
    { key: 'completed', title: 'Completed', items: roster.filter((r) => r.status === 'completed') },
    { key: 'dropped', title: 'Dropped', items: roster.filter((r) => r.status === 'dropped') },
  ];

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="people" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle} numberOfLines={1}>{className}</Text>
          </View>
          {canManageRoster && (
            <TouchableOpacity
              style={styles.enrollHeaderButton}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('AdminGroupEnrollment', { classId, className })}
            >
              <Ionicons name="person-add" size={18} color="#fff" />
              <Text style={styles.enrollHeaderButtonText}>Add Student</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {loading || !roleLoaded ? (
            <View style={styles.loadingContainer}>
              <View style={styles.loadingCard}>
                <Ionicons name="hourglass-outline" size={48} color="#0284c7" />
                <Text style={styles.loadingText}>Loading roster...</Text>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{enrolledCount}/{maxStudents}</Text>
                    <Text style={styles.summaryStatLabel}>Enrolled / Capacity</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{seatsRemaining}</Text>
                    <Text style={styles.summaryStatLabel}>Seats Remaining</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{counts.waitlisted || 0}</Text>
                    <Text style={styles.summaryStatLabel}>Waitlisted</Text>
                  </View>
                  <View style={styles.summaryStat}>
                    <Text style={styles.summaryStatValue}>{minStudents}</Text>
                    <Text style={styles.summaryStatLabel}>Min Required</Text>
                  </View>
                </View>
                {belowMinimum && (
                  <View style={styles.warningBanner}>
                    <Ionicons name="warning" size={16} color="#b45309" />
                    <Text style={styles.warningText}>
                      Below the minimum of {minStudents} — this class is effectively functioning as a private lesson (GL-08).
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.instructorCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.instructorLabel}>Lead Instructor</Text>
                  <Text style={styles.instructorName}>{currentInstructorLabel}</Text>
                  {canManageRoster && (
                    <Text style={styles.instructorHelp}>
                      Reassigning notifies the active roster by email with the updated schedule (GL-07).
                    </Text>
                  )}
                </View>
                {canManageRoster && (
                  <TouchableOpacity
                    style={[styles.assignButton, assigningInstructor && styles.rowActionButtonDisabled]}
                    onPress={openInstructorPicker}
                    disabled={assigningInstructor}
                  >
                    <Ionicons name="person-add" size={16} color="#fff" />
                    <Text style={styles.assignButtonText}>
                      {classInfo?.instructor_name ? 'Reassign' : 'Assign'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {roster.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyCard}>
                    <Ionicons name="people-outline" size={64} color="#94a3b8" />
                    <Text style={styles.emptyText}>No enrollments yet</Text>
                    <Text style={styles.emptySubtext}>
                      Once parents enroll students, their roster entries will appear here grouped by status.
                    </Text>
                  </View>
                </View>
              ) : (
                groups.map((group) => group.items.length > 0 && (
                  <View key={group.key} style={styles.groupSection}>
                    <Text style={styles.groupTitle}>{group.title} ({group.items.length})</Text>
                    {isWeb ? (
                      <View style={styles.tableContainer}>
                        {renderRosterTableHeader()}
                        {group.items.map(renderRosterTableRow)}
                      </View>
                    ) : (
                      group.items.map(renderRosterRow)
                    )}
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>

        <ListPickerModal
          visible={instructorPickerVisible}
          title="Assign Instructor"
          options={instructorPickerOptions}
          selectedValue={selectedInstructor ? String(selectedInstructor.instructor_id) : ''}
          onSelect={(value) => confirmInstructor(value)}
          onClose={() => setInstructorPickerVisible(false)}
        />
        {renderConfirmInstructorModal()}
        {renderInstructorConflictModal()}
        {renderConfirmActionModal()}
        {renderPaymentModal()}
        {renderPaymentDiscountsModal()}
        {renderRefundModal()}
        {renderPaypalLinkModal()}

        <ListPickerModal
          visible={!!skillPickerEnrollment}
          title={skillPickerEnrollment ? `Award Skill — ${skillPickerEnrollment.learner_name}` : 'Award Skill'}
          options={skillPickerOptions}
          selectedValue=""
          onSelect={(value) => awardSkill(value)}
          onClose={() => (awardingSkill ? null : setSkillPickerEnrollment(null))}
        />

        <GroupLessonNotesModal
          visible={!!notesModalEnrollment}
          enrollment={notesModalEnrollment}
          classInfo={classInfo}
          className={className}
          onClose={() => setNotesModalEnrollment(null)}
          onSaved={loadRoster}
        />
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  confirmModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },
  confirmModalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  confirmModalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 16,
    textAlign: 'center',
  },
  confirmModalInfoBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  confirmModalInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmModalInfoText: { fontSize: 13, color: '#334155', fontWeight: '500', flex: 1 },
  confirmModalNote: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 20,
    fontStyle: 'italic',
  },
  confirmModalButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  confirmModalCancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  confirmModalConfirmBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  conflictCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 28,
    width: '90%',
    maxWidth: 440,
    maxHeight: '85%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 28,
    elevation: 14,
  },
  conflictIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fef3c7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
    borderWidth: 2,
    borderColor: '#fde68a',
  },
  conflictSubtitle: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  conflictCountBadge: {
    backgroundColor: '#fef3c7',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  conflictCountText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400e',
  },
  conflictDatesScroll: {
    maxHeight: 110,
    width: '100%',
    marginBottom: 14,
  },
  conflictDatesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  conflictDateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 5,
  },
  conflictDateChipMore: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  conflictDateChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400e',
  },
  conflictAltBox: {
    backgroundColor: '#f0f9ff',
    borderRadius: 16,
    padding: 14,
    width: '100%',
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 18,
  },
  conflictAltHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369a1',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  conflictAltRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: '#e0f2fe',
  },
  conflictAltNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    gap: 6,
  },
  conflictAltName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
  conflictAltCoverageBadge: {
    backgroundColor: '#e0f2fe',
    borderRadius: 10,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  conflictAltCoverageBadgeFull: {
    backgroundColor: '#dcfce7',
  },
  conflictAltCoverageText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284c7',
  },
  conflictAltCoverageTextFull: {
    color: '#15803d',
  },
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
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  headerRight: { width: 40 },
  enrollHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7AC143',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#7AC143',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  enrollHeaderButtonText: { color: '#fff', fontWeight: '700', fontSize: 13, marginLeft: 6 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  content: { flex: 1, paddingHorizontal: 20 },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryStat: { alignItems: 'center', flex: 1 },
  summaryStatValue: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  summaryStatLabel: { fontSize: 11, color: '#64748b', marginTop: 2, textAlign: 'center' },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    padding: 10,
    marginTop: 14,
  },
  warningText: { fontSize: 12, color: '#92400e', marginLeft: 8, flex: 1, lineHeight: 16 },
  instructorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
  },
  instructorLabel: { fontSize: 12, color: '#64748b', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  instructorName: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginTop: 2 },
  instructorHelp: { fontSize: 12, color: '#94a3b8', marginTop: 4, lineHeight: 16 },
  assignButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginLeft: 12,
  },
  assignButtonText: { color: '#fff', fontWeight: '700', fontSize: 13, marginLeft: 6 },
  groupSection: { marginBottom: 8 },
  groupTitle: { fontSize: 14, fontWeight: '700', color: '#475569', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  tableContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  tableRowAlt: { backgroundColor: '#f8fafc' },
  tableCell: { fontSize: 13, color: '#1e293b' },
  tableCellSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  rosterCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rosterCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 },
  learnerName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  learnerType: { fontSize: 12, color: '#64748b', marginTop: 2 },
  skillBadgesRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  skillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
    maxWidth: 160,
  },
  skillBadgeText: { fontSize: 11, fontWeight: '700' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  paymentBadge: { marginLeft: 8 },
  rosterDetailsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  rosterDetailText: { fontSize: 12, color: '#475569', marginLeft: 6, flex: 1 },
  rowActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 10,
    marginTop: 8,
  },
  rowActionsCompact: {
    borderTopWidth: 0,
    paddingTop: 0,
    marginTop: 0,
    flexWrap: 'wrap',
  },
  rowActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  rowActionButtonDisabled: { opacity: 0.5 },
  rowActionText: { fontSize: 12, marginLeft: 4, fontWeight: '600' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: { color: '#0f172a', fontSize: 16, fontWeight: '600', marginTop: 16, textAlign: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 40, marginBottom: 40 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 320,
  },
  emptyText: { fontSize: 18, color: '#0f172a', fontWeight: '700', marginTop: 16, textAlign: 'center' },
  emptySubtext: { color: '#475569', fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },

  // Process Payment / PayPal Link
  payNowButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    marginLeft: 8,
  },
  refundButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dc2626',
    marginLeft: 8,
  },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#475569', marginBottom: 10, alignSelf: 'flex-start' },
  codeBlock: { width: '100%', marginBottom: 12 },
  codeBlockHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  codeBlockLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 },
  browseDiscountsLinkText: { fontSize: 12, fontWeight: '700', color: '#0284c7' },
  discountsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    // This modal opens on top of the already-visible Process Payment modal
    // (a "browse" picker nested over a parent modal) — react-native-web
    // stacks sibling <Modal> portals by DOM mount order, not by which one
    // opened more recently, so without an explicit zIndex it can render
    // behind the parent. Elevation is the native (Android) equivalent.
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
    backgroundColor: '#0284c7',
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
  codeFinalAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 4,
  },
  codeFinalAmountLabel: { fontSize: 12, color: '#cbd5e1', fontWeight: '600' },
  codeFinalAmountValue: { fontSize: 16, color: '#ffffff', fontWeight: '800' },
  paymentOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    width: '100%',
  },
  paymentOptionText: { flex: 1, marginLeft: 12 },
  paymentOptionTitle: { fontSize: 14, fontWeight: '700', color: '#fff' },
  paymentOptionDesc: { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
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
  paypalLinkInfoBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  paypalLinkInfoTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginBottom: 6 },
  paypalLinkInfoDetail: { fontSize: 13, color: '#475569', marginBottom: 4 },
  paypalLinkInfoAmount: { fontSize: 18, fontWeight: '800', color: '#16a34a', marginTop: 6 },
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
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  linkText: { fontSize: 11, color: '#0284c7', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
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
  checkStatusText: { fontSize: 13, fontWeight: '700', color: '#0284c7' },
  expiryNotice: { fontSize: 11, color: '#f59e0b', textAlign: 'center', marginBottom: 4 },
});

export default GroupClassRosterScreen;
