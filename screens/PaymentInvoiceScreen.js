import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Platform,
  Image,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';
import * as Clipboard from 'expo-clipboard';

const ACCENT_CYAN = '#0284c7';

let DateTimePicker = null;
if (Platform.OS !== 'web') {
  try { DateTimePicker = require('@react-native-community/datetimepicker').default; } catch (e) { DateTimePicker = null; }
}

// Mirrors PAYMENT_INVOICE_REASONS in authentication.py — keep in sync.
const REASON_OPTIONS = [
  { value: 'package_purchase', label: 'Lesson Package Purchase' },
  { value: 'drop_in_class', label: 'Drop-In / Walk-In Class' },
  { value: 'drop_in_tournament', label: 'Drop-In Tournament Entry' },
  { value: 'one_time_lesson', label: 'One-Time Subject Class' },
  { value: 'makeup_session_fee', label: 'Makeup Session Fee' },
  { value: 'materials_fee', label: 'Materials / Supplies Fee' },
  { value: 'registration_fee', label: 'Registration Fee' },
  { value: 'late_pickup_fee', label: 'Late Pickup Fee' },
  { value: 'other', label: 'Other' },
];

const formatPrettyDate = (yyyyMmDd) => {
  if (!yyyyMmDd) return '';
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  if (isNaN(d)) return yyyyMmDd;
  return d.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
};

// PaymentInvoiceScreen — admin-only, ad-hoc PayPal invoicing.
// Cross-cutting/shared feature (like paypal_orders): looks up a student or
// parent via the existing /admin/search-students endpoint, then creates an
// invoice via the new /admin/payment-invoices routes. Does not touch any
// private-lesson or group-lesson tables.
const PaymentInvoiceScreen = ({ navigation }) => {
  // Search form
  const [searchForm, setSearchForm] = useState({ first_name: '', last_name: '', date_of_birth: '', phone: '' });
  const [openDatePicker, setOpenDatePicker] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null); // null = not searched yet
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Invoice form
  const [reasonCode, setReasonCode] = useState(null);
  const [reasonNote, setReasonNote] = useState('');
  const [reasonPickerVisible, setReasonPickerVisible] = useState(false);
  const [amount, setAmount] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errors, setErrors] = useState({});

  // Invoice-created result modal
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Recent invoices
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  useEffect(() => {
    loadRecentInvoices();
  }, []);

  const loadRecentInvoices = async () => {
    try {
      setLoadingRecent(true);
      const response = await authFetch('/admin/payment-invoices');
      if (response.ok) {
        const data = await response.json();
        setRecentInvoices(data.invoices || []);
      }
    } catch (error) {
      console.error('Error loading recent invoices:', error);
    } finally {
      setLoadingRecent(false);
    }
  };

  const handleSearch = async () => {
    const { first_name, last_name, date_of_birth, phone } = searchForm;
    if (!first_name.trim() && !last_name.trim() && !date_of_birth && !phone.trim()) {
      WebCompatibleAlert.alert('Search', 'Enter at least one search field (name, date of birth, or phone).');
      return;
    }
    setSearching(true);
    setSearchResults(null);
    try {
      const params = new URLSearchParams();
      if (first_name.trim()) params.append('first_name', first_name.trim());
      if (last_name.trim()) params.append('last_name', last_name.trim());
      if (date_of_birth) params.append('date_of_birth', date_of_birth);
      if (phone.trim()) params.append('phone', phone.trim());

      const response = await authFetch(`/admin/search-students?${params.toString()}`);
      const data = await response.json();
      if (response.ok) {
        setSearchResults(data.students || []);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Search failed');
        setSearchResults([]);
      }
    } catch (error) {
      console.error('Error searching students:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectStudent = (student) => {
    setSelectedStudent(student);
    setSearchResults(null);
    setErrors((e) => ({ ...e, student: undefined }));
  };

  const changeStudent = () => {
    setSelectedStudent(null);
  };

  const validateInvoiceForm = () => {
    const newErrors = {};
    if (!selectedStudent) newErrors.student = 'Search for and select a student or parent first';
    if (!reasonCode) newErrors.reason = 'Select a reason for this invoice';
    if (reasonCode === 'other' && !reasonNote.trim()) newErrors.reasonNote = 'Please describe the reason';
    const amountNum = parseFloat(amount);
    if (!amount || isNaN(amountNum) || amountNum <= 0) newErrors.amount = 'Enter a valid amount greater than $0';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const generateInvoice = async () => {
    if (!validateInvoiceForm()) return;
    setGenerating(true);
    try {
      const response = await authFetch('/admin/payment-invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient_users_id: selectedStudent.id,
          dependent_id: selectedStudent.dependent_id || null,
          student_name: `${selectedStudent.first_name} ${selectedStudent.last_name}`.trim(),
          reason_code: reasonCode,
          reason_note: reasonCode === 'other' ? reasonNote.trim() : '',
          amount: parseFloat(amount),
        }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setInvoiceData(data);
        setShowInvoiceModal(true);
        setLinkCopied(false);
        setSelectedStudent(null);
        setReasonCode(null);
        setReasonNote('');
        setAmount('');
        setErrors({});
        setSearchForm({ first_name: '', last_name: '', date_of_birth: '', phone: '' });
        loadRecentInvoices();
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate invoice');
      }
    } catch (error) {
      console.error('Error generating invoice:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const copyPaymentLink = async () => {
    if (!invoiceData?.payment_link) return;
    try {
      if (Platform.OS === 'web') {
        // expo-clipboard's web setStringAsync silently swallows execCommand
        // failures (always resolves true), so call the Clipboard API directly
        // here to get a real success/failure signal.
        if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
        await navigator.clipboard.writeText(invoiceData.payment_link);
      } else {
        await Clipboard.setStringAsync(invoiceData.payment_link);
      }
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch (error) {
      WebCompatibleAlert.alert('Copy Link', invoiceData.payment_link);
    }
  };

  const checkInvoiceStatus = async (invoiceId) => {
    try {
      const response = await authFetch(`/admin/payment-invoices/${invoiceId}/check-payment`);
      const data = await response.json();
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          WebCompatibleAlert.alert('Payment Received!', 'This invoice has been paid.');
          if (invoiceData?.invoice_id === invoiceId) {
            setShowInvoiceModal(false);
            setInvoiceData(null);
          }
        } else {
          WebCompatibleAlert.alert('Payment Pending', 'This invoice has not been paid yet.');
        }
        loadRecentInvoices();
      }
    } catch (error) {
      console.error('Error checking invoice status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    }
  };

  const reasonLabel = REASON_OPTIONS.find((r) => r.value === reasonCode)?.label;

  const renderDateField = () => (
    Platform.OS === 'web' ? (
      React.createElement('input', {
        type: 'date',
        value: searchForm.date_of_birth || '',
        max: new Date().toISOString().slice(0, 10),
        onChange: (e) => setSearchForm((f) => ({ ...f, date_of_birth: e.target.value })),
        style: {
          width: '100%',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: 12,
          padding: '12px 15px',
          color: '#0f172a',
          fontSize: 15,
          fontFamily: 'inherit',
          outline: 'none',
        },
      })
    ) : (
      <>
        <TouchableOpacity style={[styles.input, styles.pickerButton]} onPress={() => setOpenDatePicker(true)} activeOpacity={0.7}>
          <Text style={[styles.pickerButtonText, !searchForm.date_of_birth && { color: '#94a3b8' }]}>
            {searchForm.date_of_birth ? formatPrettyDate(searchForm.date_of_birth) : 'Select date of birth'}
          </Text>
          <Ionicons name="calendar-outline" size={18} color={ACCENT_CYAN} />
        </TouchableOpacity>
        {openDatePicker && DateTimePicker && (
          <DateTimePicker
            value={searchForm.date_of_birth ? new Date(`${searchForm.date_of_birth}T00:00:00`) : new Date(2010, 0, 1)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            maximumDate={new Date()}
            onChange={(event, selected) => {
              setOpenDatePicker(Platform.OS === 'ios');
              if (selected) {
                const iso = selected.toISOString().slice(0, 10);
                setSearchForm((f) => ({ ...f, date_of_birth: iso }));
              }
            }}
          />
        )}
      </>
    )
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
            <Ionicons name="receipt" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Payment Invoice</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>

          {/* Step 1: Find student / parent */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>1. Find Student or Parent</Text>

            {!selectedStudent ? (
              <>
                <Text style={styles.label}>First Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Alex"
                  placeholderTextColor="#94a3b8"
                  value={searchForm.first_name}
                  onChangeText={(t) => setSearchForm((f) => ({ ...f, first_name: t }))}
                />

                <Text style={styles.label}>Last Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Smith"
                  placeholderTextColor="#94a3b8"
                  value={searchForm.last_name}
                  onChangeText={(t) => setSearchForm((f) => ({ ...f, last_name: t }))}
                />

                <Text style={styles.label}>Date of Birth</Text>
                {renderDateField()}

                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. (555) 123-4567"
                  placeholderTextColor="#94a3b8"
                  value={searchForm.phone}
                  onChangeText={(t) => setSearchForm((f) => ({ ...f, phone: t }))}
                  keyboardType="phone-pad"
                />

                <TouchableOpacity style={styles.primaryButton} onPress={handleSearch} disabled={searching}>
                  {searching ? <ActivityIndicator size="small" color="#fff" /> : (
                    <>
                      <Ionicons name="search" size={18} color="#fff" style={{ marginRight: 8 }} />
                      <Text style={styles.primaryButtonText}>Search</Text>
                    </>
                  )}
                </TouchableOpacity>

                {searchResults !== null && (
                  <View style={styles.resultsContainer}>
                    {searchResults.length === 0 ? (
                      <Text style={styles.emptyText}>No matching students found.</Text>
                    ) : (
                      searchResults.map((student) => (
                        <View
                          key={`${student.is_dependent ? 'dep' : 'usr'}-${student.dependent_id || student.id}`}
                          style={styles.resultRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.resultName}>{student.first_name} {student.last_name}</Text>
                            <Text style={styles.resultDetail}>
                              DOB: {student.date_of_birth || 'N/A'}
                              {student.is_dependent ? `  •  Parent: ${student.parent_name}` : ''}
                            </Text>
                            {student.email ? <Text style={styles.resultDetail}>{student.email}</Text> : null}
                          </View>
                          <TouchableOpacity style={styles.selectButton} onPress={() => selectStudent(student)}>
                            <Text style={styles.selectButtonText}>Select</Text>
                          </TouchableOpacity>
                        </View>
                      ))
                    )}
                  </View>
                )}
              </>
            ) : (
              <View style={styles.selectedCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultName}>{selectedStudent.first_name} {selectedStudent.last_name}</Text>
                  <Text style={styles.resultDetail}>
                    DOB: {selectedStudent.date_of_birth || 'N/A'}
                    {selectedStudent.is_dependent ? `  •  Parent: ${selectedStudent.parent_name}` : ''}
                  </Text>
                  {selectedStudent.email ? <Text style={styles.resultDetail}>{selectedStudent.email}</Text> : null}
                </View>
                <TouchableOpacity style={styles.changeButton} onPress={changeStudent}>
                  <Text style={styles.changeButtonText}>Change</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Step 2: Invoice details */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>2. Invoice Details</Text>

            <Text style={styles.label}>Reason</Text>
            <TouchableOpacity
              style={[styles.input, styles.pickerButton, errors.reason && styles.inputError]}
              onPress={() => setReasonPickerVisible(true)}
              activeOpacity={0.7}
            >
              <Text style={[styles.pickerButtonText, !reasonLabel && { color: '#94a3b8' }]}>
                {reasonLabel || 'Select a reason'}
              </Text>
              <Ionicons name="chevron-down" size={18} color={ACCENT_CYAN} />
            </TouchableOpacity>
            {errors.reason ? <Text style={styles.errorText}>{errors.reason}</Text> : null}

            {reasonCode === 'other' && (
              <>
                <Text style={styles.label}>Please specify</Text>
                <TextInput
                  style={[styles.input, styles.textArea, errors.reasonNote && styles.inputError]}
                  placeholder="Describe the reason for this invoice"
                  placeholderTextColor="#94a3b8"
                  value={reasonNote}
                  onChangeText={setReasonNote}
                  multiline
                />
                {errors.reasonNote ? <Text style={styles.errorText}>{errors.reasonNote}</Text> : null}
              </>
            )}

            <Text style={styles.label}>Amount ($)</Text>
            <TextInput
              style={[styles.input, errors.amount && styles.inputError]}
              placeholder="0.00"
              placeholderTextColor="#94a3b8"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
            {errors.amount ? <Text style={styles.errorText}>{errors.amount}</Text> : null}

            {errors.student ? <Text style={styles.errorText}>{errors.student}</Text> : null}

            <TouchableOpacity
              style={[styles.primaryButton, generating && { opacity: 0.7 }]}
              onPress={generateInvoice}
              disabled={generating}
            >
              {generating ? <ActivityIndicator size="small" color="#fff" /> : (
                <>
                  <Ionicons name="paper-plane" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.primaryButtonText}>Generate Invoice & Send Email</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Recent Invoices */}
          <View style={styles.card}>
            <View style={styles.recentHeader}>
              <Text style={styles.sectionTitle}>Recent Invoices</Text>
              <View style={styles.recentHeaderActions}>
                <TouchableOpacity onPress={() => navigation.navigate('AllPaymentInvoices')}>
                  <Text style={styles.seeAllLink}>See All Invoices</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={loadRecentInvoices}>
                  <Ionicons name="refresh" size={20} color="#0f172a" />
                </TouchableOpacity>
              </View>
            </View>
            {loadingRecent ? (
              <ActivityIndicator size="small" color={ACCENT_CYAN} />
            ) : recentInvoices.length === 0 ? (
              <Text style={styles.emptyText}>No invoices issued yet.</Text>
            ) : (
              recentInvoices.map((inv) => (
                <View key={inv.invoice_id} style={styles.invoiceRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName}>{inv.student_name}</Text>
                    <Text style={styles.resultDetail}>{inv.reason_label} • ${parseFloat(inv.amount).toFixed(2)}</Text>
                    <Text style={styles.resultDetail}>{inv.created_at}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <View style={[styles.statusBadge, inv.status === 'paid' ? styles.statusPaid : styles.statusPending]}>
                      <Text style={[styles.statusBadgeText, inv.status === 'paid' ? styles.statusPaidText : styles.statusPendingText]}>
                        {inv.status === 'paid' ? 'Paid' : 'Pending'}
                      </Text>
                    </View>
                    {inv.status !== 'paid' && (
                      <TouchableOpacity style={styles.checkStatusLink} onPress={() => checkInvoiceStatus(inv.invoice_id)}>
                        <Text style={styles.checkStatusLinkText}>Check Status</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>

        <ListPickerModal
          visible={reasonPickerVisible}
          title="Select Reason"
          options={REASON_OPTIONS}
          selectedValue={reasonCode}
          onSelect={(value) => { setReasonCode(value); setErrors((e) => ({ ...e, reason: undefined })); }}
          onClose={() => setReasonPickerVisible(false)}
        />

        {/* Invoice Created Modal */}
        <Modal
          visible={showInvoiceModal}
          animationType="slide"
          transparent
          onRequestClose={() => { setShowInvoiceModal(false); setInvoiceData(null); }}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>🧾 Invoice Created</Text>
                <TouchableOpacity onPress={() => { setShowInvoiceModal(false); setInvoiceData(null); }}>
                  <Ionicons name="close" size={24} color={ACCENT_CYAN} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalContent}>
                {invoiceData && (
                  <>
                    <View style={styles.paypalBookingInfo}>
                      <Text style={styles.paypalBookingTitle}>{invoiceData.student_name}</Text>
                      <Text style={styles.paypalBookingDetail}>{invoiceData.reason_label}</Text>
                      <Text style={styles.paypalBookingAmount}>${parseFloat(invoiceData.amount || 0).toFixed(2)}</Text>
                    </View>

                    <Text style={styles.infoNote}>
                      An email with this payment link and QR code has been sent to the parent. They can
                      pay now on their phone, or complete it later at home.
                    </Text>

                    <View style={styles.qrCodeSection}>
                      <Text style={styles.qrCodeTitle}>📱 Scan to Pay</Text>
                      <View style={styles.qrCodeContainer}>
                        {invoiceData.payment_link && (
                          <Image
                            source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(invoiceData.payment_link)}` }}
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
                      <Ionicons name={linkCopied ? 'checkmark-circle' : 'copy-outline'} size={20} color="#fff" />
                      <Text style={styles.copyButtonText}>{linkCopied ? 'Copied!' : 'Copy Link'}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.checkStatusButton}
                      onPress={() => checkInvoiceStatus(invoiceData.invoice_id)}
                    >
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
  container: { flex: 1 },
  safeArea: { flex: 1 },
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
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
  },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 12,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  recentHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  seeAllLink: { fontSize: 13, fontWeight: '700', color: ACCENT_CYAN },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: '#fff',
    color: '#0f172a',
  },
  inputError: { borderColor: '#f44336' },
  textArea: { height: 80, textAlignVertical: 'top' },
  errorText: { color: '#f44336', fontSize: 13, marginTop: 5 },
  pickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerButtonText: { fontSize: 15, color: '#0f172a' },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 16,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  resultsContainer: { marginTop: 16 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  resultName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  resultDetail: { fontSize: 13, color: '#64748b', marginTop: 2 },
  selectButton: {
    backgroundColor: '#7AC143',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginLeft: 12,
  },
  selectButtonText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  changeButton: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginLeft: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  changeButtonText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  emptyText: { fontSize: 14, color: '#94a3b8', textAlign: 'center', paddingVertical: 12 },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPaid: { backgroundColor: '#dcfce7' },
  statusPending: { backgroundColor: '#fef3c7' },
  statusBadgeText: { fontSize: 12, fontWeight: '700' },
  statusPaidText: { color: '#15803d' },
  statusPendingText: { color: '#b45309' },
  checkStatusLink: { marginTop: 6 },
  checkStatusLinkText: { fontSize: 12, fontWeight: '600', color: ACCENT_CYAN },
  // Modal styles (mirrors AdminPaymentScreen's PayPal Link modal)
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
  infoNote: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 16,
    textAlign: 'center',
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
  checkStatusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  checkStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: ACCENT_CYAN,
  },
});

export default PaymentInvoiceScreen;
