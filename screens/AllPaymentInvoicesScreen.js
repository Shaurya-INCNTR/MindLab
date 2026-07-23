import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import ListPickerModal from '../components/ListPickerModal';
import { printInvoiceReceipt } from '../utils/printReceipt';

const ACCENT_CYAN = '#0284c7';
const LIMIT = 25;

let DateTimePicker = null;
if (Platform.OS !== 'web') {
  try { DateTimePicker = require('@react-native-community/datetimepicker').default; } catch (e) { DateTimePicker = null; }
}

// Mirrors PAYMENT_INVOICE_REASONS in authentication.py — keep in sync.
const REASON_OPTIONS = [
  { value: '', label: 'All Reasons' },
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

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
];

const formatPrettyDate = (yyyyMmDd) => {
  if (!yyyyMmDd) return '';
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  if (isNaN(d)) return yyyyMmDd;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const EMPTY_FILTERS = { search: '', status: '', reasonCode: '', dateFrom: '', dateTo: '' };

// AllPaymentInvoicesScreen — admin-only. Search/filter/paginate every ad-hoc
// payment invoice, with per-row actions: check PayPal status, resend the
// payment-link/receipt email, and print a branded receipt. Backed by the
// extended GET /admin/payment-invoices route (search/status/reason_code/
// date_from/date_to/limit/offset) added alongside PaymentInvoiceScreen.
const AllPaymentInvoicesScreen = ({ navigation }) => {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [statusPickerVisible, setStatusPickerVisible] = useState(false);
  const [reasonPickerVisible, setReasonPickerVisible] = useState(false);
  const [openDatePicker, setOpenDatePicker] = useState(null); // null | 'dateFrom' | 'dateTo'

  const [invoices, setInvoices] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionLoading, setActionLoading] = useState({}); // { [invoiceId]: 'check'|'email'|'print' }

  const fetchInvoices = async (newOffset = 0, append = false) => {
    if (append) setLoadingMore(true); else setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.search.trim()) params.append('search', filters.search.trim());
      if (filters.status) params.append('status', filters.status);
      if (filters.reasonCode) params.append('reason_code', filters.reasonCode);
      if (filters.dateFrom) params.append('date_from', filters.dateFrom);
      if (filters.dateTo) params.append('date_to', filters.dateTo);
      params.append('limit', String(LIMIT));
      params.append('offset', String(newOffset));

      const response = await authFetch(`/admin/payment-invoices?${params.toString()}`);
      const data = await response.json();
      if (response.ok) {
        setTotalCount(data.total_count || 0);
        setInvoices((prev) => (append ? [...prev, ...(data.invoices || [])] : (data.invoices || [])));
        setOffset(newOffset);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to load invoices');
      }
    } catch (error) {
      console.error('Error loading invoices:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => fetchInvoices(0), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search, filters.status, filters.reasonCode, filters.dateFrom, filters.dateTo]);

  const clearFilters = () => setFilters(EMPTY_FILTERS);
  const hasFilters = !!(filters.search || filters.status || filters.reasonCode || filters.dateFrom || filters.dateTo);

  const setRowAction = (invoiceId, action) => {
    setActionLoading((prev) => ({ ...prev, [invoiceId]: action }));
  };
  const clearRowAction = (invoiceId) => {
    setActionLoading((prev) => {
      const next = { ...prev };
      delete next[invoiceId];
      return next;
    });
  };

  const handleCheckStatus = async (invoiceId) => {
    setRowAction(invoiceId, 'check');
    try {
      const response = await authFetch(`/admin/payment-invoices/${invoiceId}/check-payment`);
      const data = await response.json();
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          setInvoices((prev) => prev.map((inv) => (
            inv.invoice_id === invoiceId ? { ...inv, status: 'paid' } : inv
          )));
          WebCompatibleAlert.alert('Payment Received!', 'This invoice has been paid.');
        } else {
          WebCompatibleAlert.alert('Payment Pending', 'This invoice has not been paid yet.');
        }
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not check payment status');
      }
    } catch (error) {
      console.error('Error checking invoice status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    } finally {
      clearRowAction(invoiceId);
    }
  };

  const handleResendEmail = async (invoiceId) => {
    setRowAction(invoiceId, 'email');
    try {
      const response = await authFetch(`/admin/payment-invoices/${invoiceId}/resend-email`, { method: 'POST' });
      const data = await response.json();
      if (response.ok && data.success) {
        WebCompatibleAlert.alert(
          'Email Sent',
          data.resent === 'receipt'
            ? 'A payment receipt was resent to the parent.'
            : 'The payment link was resent to the parent.'
        );
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to resend email');
      }
    } catch (error) {
      console.error('Error resending invoice email:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      clearRowAction(invoiceId);
    }
  };

  const handlePrint = async (invoiceId) => {
    setRowAction(invoiceId, 'print');
    try {
      await printInvoiceReceipt(invoiceId);
    } catch (error) {
      console.error('Error printing invoice receipt:', error);
      WebCompatibleAlert.alert('Error', error.message || 'Failed to open receipt');
    } finally {
      clearRowAction(invoiceId);
    }
  };

  const renderDateField = (field, placeholder) => (
    Platform.OS === 'web' ? (
      React.createElement('input', {
        type: 'date',
        value: filters[field] || '',
        max: new Date().toISOString().slice(0, 10),
        onChange: (e) => setFilters((f) => ({ ...f, [field]: e.target.value })),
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
        <TouchableOpacity style={[styles.input, styles.pickerButton]} onPress={() => setOpenDatePicker(field)} activeOpacity={0.7}>
          <Text style={[styles.pickerButtonText, !filters[field] && { color: '#94a3b8' }]}>
            {filters[field] ? formatPrettyDate(filters[field]) : placeholder}
          </Text>
          <Ionicons name="calendar-outline" size={18} color={ACCENT_CYAN} />
        </TouchableOpacity>
        {openDatePicker === field && DateTimePicker && (
          <DateTimePicker
            value={filters[field] ? new Date(`${filters[field]}T00:00:00`) : new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            maximumDate={new Date()}
            onChange={(event, selected) => {
              setOpenDatePicker(Platform.OS === 'ios' ? field : null);
              if (selected) {
                const iso = selected.toISOString().slice(0, 10);
                setFilters((f) => ({ ...f, [field]: iso }));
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
            <Text style={styles.headerTitle}>All Invoices</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>

          {/* Search & Filters */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Search &amp; Filter</Text>

            <TextInput
              style={styles.input}
              placeholder="Search by student or parent name/email"
              placeholderTextColor="#94a3b8"
              value={filters.search}
              onChangeText={(t) => setFilters((f) => ({ ...f, search: t }))}
            />

            <View style={styles.filterRow}>
              <TouchableOpacity
                style={[styles.input, styles.pickerButton, styles.filterHalf]}
                onPress={() => setStatusPickerVisible(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.pickerButtonText}>
                  {STATUS_OPTIONS.find((o) => o.value === filters.status)?.label || 'All Statuses'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={ACCENT_CYAN} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.input, styles.pickerButton, styles.filterHalf]}
                onPress={() => setReasonPickerVisible(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.pickerButtonText}>
                  {REASON_OPTIONS.find((o) => o.value === filters.reasonCode)?.label || 'All Reasons'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={ACCENT_CYAN} />
              </TouchableOpacity>
            </View>

            <View style={styles.filterRow}>
              <View style={styles.filterHalf}>
                <Text style={styles.label}>From</Text>
                {renderDateField('dateFrom', 'Any date')}
              </View>
              <View style={styles.filterHalf}>
                <Text style={styles.label}>To</Text>
                {renderDateField('dateTo', 'Any date')}
              </View>
            </View>

            {hasFilters && (
              <TouchableOpacity style={styles.clearFiltersButton} onPress={clearFilters}>
                <Ionicons name="close-circle-outline" size={16} color="#64748b" style={{ marginRight: 6 }} />
                <Text style={styles.clearFiltersText}>Clear Filters</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Results */}
          <View style={styles.card}>
            <View style={styles.recentHeader}>
              <Text style={styles.sectionTitle}>Invoices</Text>
              <TouchableOpacity onPress={() => fetchInvoices(0)}>
                <Ionicons name="refresh" size={20} color="#0f172a" />
              </TouchableOpacity>
            </View>

            {loading ? (
              <ActivityIndicator size="small" color={ACCENT_CYAN} />
            ) : invoices.length === 0 ? (
              <Text style={styles.emptyText}>No invoices found.</Text>
            ) : (
              <>
                <Text style={styles.summaryText}>Showing {invoices.length} of {totalCount}</Text>
                {invoices.map((inv) => (
                  <View key={inv.invoice_id} style={styles.invoiceCard}>
                    <View style={styles.invoiceCardHeader}>
                      <Text style={styles.invoiceNumber}>Invoice #{inv.invoice_id}</Text>
                      <View style={[styles.statusBadge, inv.status === 'paid' ? styles.statusPaid : styles.statusPending]}>
                        <Text style={[styles.statusBadgeText, inv.status === 'paid' ? styles.statusPaidText : styles.statusPendingText]}>
                          {inv.status === 'paid' ? 'Paid' : 'Pending'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.resultName}>{inv.student_name}</Text>
                    <Text style={styles.resultDetail}>{inv.reason_label} • ${parseFloat(inv.amount).toFixed(2)}</Text>
                    <Text style={styles.resultDetail}>
                      Billed to: {inv.recipient_name || '—'}{inv.recipient_email ? ` (${inv.recipient_email})` : ''}
                    </Text>
                    <Text style={styles.resultDetail}>
                      Created {inv.created_at}{inv.paid_at ? ` • Paid ${inv.paid_at}` : ''}
                    </Text>

                    <View style={styles.actionsRow}>
                      {inv.status !== 'paid' && (
                        <TouchableOpacity
                          style={styles.actionButton}
                          onPress={() => handleCheckStatus(inv.invoice_id)}
                          disabled={!!actionLoading[inv.invoice_id]}
                        >
                          {actionLoading[inv.invoice_id] === 'check' ? (
                            <ActivityIndicator size="small" color={ACCENT_CYAN} />
                          ) : (
                            <>
                              <Ionicons name="refresh-outline" size={15} color={ACCENT_CYAN} />
                              <Text style={styles.actionButtonText}>Check Status</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleResendEmail(inv.invoice_id)}
                        disabled={!!actionLoading[inv.invoice_id]}
                      >
                        {actionLoading[inv.invoice_id] === 'email' ? (
                          <ActivityIndicator size="small" color={ACCENT_CYAN} />
                        ) : (
                          <>
                            <Ionicons name="mail-outline" size={15} color={ACCENT_CYAN} />
                            <Text style={styles.actionButtonText}>
                              {inv.status === 'paid' ? 'Resend Receipt' : 'Resend Link'}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handlePrint(inv.invoice_id)}
                        disabled={!!actionLoading[inv.invoice_id]}
                      >
                        {actionLoading[inv.invoice_id] === 'print' ? (
                          <ActivityIndicator size="small" color={ACCENT_CYAN} />
                        ) : (
                          <>
                            <Ionicons name="print-outline" size={15} color={ACCENT_CYAN} />
                            <Text style={styles.actionButtonText}>Print</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {invoices.length < totalCount && (
                  <TouchableOpacity
                    style={styles.loadMoreButton}
                    onPress={() => fetchInvoices(offset + LIMIT, true)}
                    disabled={loadingMore}
                  >
                    {loadingMore ? (
                      <ActivityIndicator size="small" color={ACCENT_CYAN} />
                    ) : (
                      <Text style={styles.loadMoreText}>Load More</Text>
                    )}
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </ScrollView>

        <ListPickerModal
          visible={statusPickerVisible}
          title="Filter by Status"
          options={STATUS_OPTIONS}
          selectedValue={filters.status}
          onSelect={(value) => setFilters((f) => ({ ...f, status: value }))}
          onClose={() => setStatusPickerVisible(false)}
        />

        <ListPickerModal
          visible={reasonPickerVisible}
          title="Filter by Reason"
          options={REASON_OPTIONS}
          selectedValue={filters.reasonCode}
          onSelect={(value) => setFilters((f) => ({ ...f, reasonCode: value }))}
          onClose={() => setReasonPickerVisible(false)}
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
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: '#fff',
    color: '#0f172a',
    marginBottom: 12,
  },
  pickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerButtonText: { fontSize: 14, color: '#0f172a' },
  filterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterHalf: { flex: 1 },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  clearFiltersText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  emptyText: { fontSize: 14, color: '#94a3b8', textAlign: 'center', paddingVertical: 12 },
  summaryText: { fontSize: 12, color: '#94a3b8', marginBottom: 10 },
  resultName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  resultDetail: { fontSize: 13, color: '#64748b', marginTop: 2 },
  invoiceCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  invoiceCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  invoiceNumber: { fontSize: 12, fontWeight: '700', color: '#94a3b8' },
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
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  actionButtonText: { fontSize: 12, fontWeight: '700', color: ACCENT_CYAN },
  loadMoreButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  loadMoreText: { fontSize: 14, fontWeight: '700', color: ACCENT_CYAN },
});

export default AllPaymentInvoicesScreen;
