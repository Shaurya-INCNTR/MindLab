import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ActivityTracker from '../utils/ActivityTracker';
import { authFetch } from '../utils/authFetch';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const fmt = (val) => `$${Number(val || 0).toFixed(2)}`;
const fmtDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return isNaN(d) ? val : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const fmtDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return isNaN(d) ? val : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const maskCode = (code) => {
  if (!code) return '—';
  const parts = code.split('-');
  return parts.length === 2 ? `${parts[0]}-••••••••` : '••••••••••••';
};

const StatusBadge = ({ status }) => {
  const map = {
    active:    { bg: '#dcfce7', text: '#166534', label: 'Active' },
    redeemed:  { bg: '#f3f4f6', text: '#6b7280', label: 'Fully Redeemed' },
    cancelled: { bg: '#fee2e2', text: '#991b1b', label: 'Cancelled' },
  };
  const s = map[status] || map.active;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.text }]}>{s.label}</Text>
    </View>
  );
};

const TxnTypeIcon = ({ type }) =>
  type === 'purchase' ? (
    <View style={[styles.txnIcon, { backgroundColor: '#e0f2fe' }]}>
      <Ionicons name="cart" size={14} color={ACCENT_CYAN} />
    </View>
  ) : (
    <View style={[styles.txnIcon, { backgroundColor: '#fef3c7' }]}>
      <Ionicons name="checkmark-done" size={14} color="#d97706" />
    </View>
  );

const GiftCardHistoryScreen = ({ navigation, route }) => {
  const { firstname, lastname, email, communication_email, users_id } = route.params || {};
  const navParams = { firstname, lastname, email, communication_email, users_id };

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purchased, setPurchased] = useState([]);
  const [redeemedByMe, setRedeemedByMe] = useState([]);
  const [error, setError] = useState(null);

  // Per-card state: revealed codes and expanded transaction views
  const [revealed, setRevealed] = useState({});
  const [expanded, setExpanded] = useState({});

  const loadHistory = useCallback(async () => {
    try {
      const res = await authFetch('/gift-cards/history');
      if (!res.ok) throw new Error('Failed to load');
      const data = await res.json();
      setPurchased(data.purchased || []);
      setRedeemedByMe(data.redeemed_by_me || []);
      setError(null);
    } catch (e) {
      setError('Could not load gift card history. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const onRefresh = () => { setRefreshing(true); loadHistory(); };

  const toggleReveal = (id) => setRevealed((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleExpand = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleBuyNew = () => navigation.navigate('BuyGiftCard', navParams);

  return (
    <ActivityTracker>
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Gift Cards</Text>
            <TouchableOpacity style={styles.buyNewBtn} onPress={handleBuyNew} activeOpacity={0.85}>
              <Ionicons name="add" size={16} color="#fff" />
              <Text style={styles.buyNewText}>Buy New</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={ACCENT_CYAN} />
            </View>
          ) : error ? (
            <View style={styles.center}>
              <Ionicons name="alert-circle" size={40} color="#94a3b8" />
              <Text style={styles.emptyText}>{error}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={loadHistory}>
                <Text style={styles.retryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView
              style={styles.content}
              showsVerticalScrollIndicator={false}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT_CYAN} />}
            >
              <View style={styles.maxWidth}>

                {/* ── Cards I've Purchased ── */}
                <Text style={styles.sectionHeader}>
                  <Ionicons name="gift" size={15} color={ACCENT_CYAN} /> Gift Cards I've Sent
                </Text>

                {purchased.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Ionicons name="gift-outline" size={36} color="#cbd5e1" />
                    <Text style={styles.emptyCardTitle}>No gift cards yet</Text>
                    <Text style={styles.emptyCardSubtitle}>
                      Purchase an E-Gift Card for a friend or family member.
                    </Text>
                    <TouchableOpacity style={styles.emptyBuyBtn} onPress={handleBuyNew} activeOpacity={0.85}>
                      <Ionicons name="gift" size={16} color="#fff" />
                      <Text style={styles.emptyBuyBtnText}>Buy a Gift Card</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  purchased.map((card) => {
                    const isRevealed = !!revealed[card.gift_card_id];
                    const isExpanded = !!expanded[card.gift_card_id];
                    const balancePct = card.amount > 0 ? Math.max(0, Math.min(1, card.balance / card.amount)) : 0;

                    return (
                      <View key={card.gift_card_id} style={styles.card}>
                        {/* Top row: status + date */}
                        <View style={styles.cardTopRow}>
                          <StatusBadge status={card.status} />
                          <Text style={styles.cardDate}>{fmtDate(card.created_at)}</Text>
                        </View>

                        {/* Code row */}
                        <View style={styles.codeRow}>
                          <Text style={styles.codeText}>
                            {isRevealed ? card.code : maskCode(card.code)}
                          </Text>
                          <TouchableOpacity
                            style={styles.revealBtn}
                            onPress={() => toggleReveal(card.gift_card_id)}
                            activeOpacity={0.8}
                          >
                            <Ionicons
                              name={isRevealed ? 'eye-off' : 'eye'}
                              size={16}
                              color={ACCENT_CYAN}
                            />
                            <Text style={styles.revealBtnText}>{isRevealed ? 'Hide' : 'Reveal'}</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Recipient */}
                        <View style={styles.detailRow}>
                          <Ionicons name="mail" size={13} color="#94a3b8" />
                          <Text style={styles.detailLabel}>Sent to</Text>
                          <Text style={styles.detailValue}>{card.recipient_email}</Text>
                        </View>

                        {/* Value / balance */}
                        <View style={styles.detailRow}>
                          <Ionicons name="cash" size={13} color="#94a3b8" />
                          <Text style={styles.detailLabel}>Value</Text>
                          <Text style={styles.detailValue}>
                            {fmt(card.amount)}
                            {card.status === 'active' && card.balance < card.amount && (
                              <Text style={styles.balanceRemainder}>  {fmt(card.balance)} remaining</Text>
                            )}
                            {card.status === 'active' && card.balance >= card.amount && (
                              <Text style={{ color: BRAND_GREEN }}> (unused)</Text>
                            )}
                          </Text>
                        </View>

                        {/* Balance bar */}
                        {card.status === 'active' && (
                          <View style={styles.balanceBarBg}>
                            <View style={[styles.balanceBarFill, { width: `${balancePct * 100}%` }]} />
                          </View>
                        )}

                        {/* Expand / collapse transactions */}
                        <TouchableOpacity
                          style={styles.expandBtn}
                          onPress={() => toggleExpand(card.gift_card_id)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.expandBtnText}>
                            {isExpanded ? 'Hide history' : `View history (${card.transactions.length} events)`}
                          </Text>
                          <Ionicons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={14}
                            color={ACCENT_CYAN}
                          />
                        </TouchableOpacity>

                        {isExpanded && (
                          <View style={styles.txnList}>
                            {card.transactions.length === 0 ? (
                              <Text style={styles.txnEmpty}>No transaction history recorded.</Text>
                            ) : (
                              card.transactions.map((txn) => (
                                <View key={txn.txn_id} style={styles.txnRow}>
                                  <TxnTypeIcon type={txn.transaction_type} />
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.txnDesc}>
                                      {txn.used_for || (txn.transaction_type === 'purchase' ? 'Gift card purchased' : 'Redemption')}
                                    </Text>
                                    {!!txn.used_by_name && (
                                      <Text style={styles.txnMeta}>By: {txn.used_by_name}</Text>
                                    )}
                                    {!!txn.used_by_email && txn.used_by_email !== txn.used_by_name && (
                                      <Text style={styles.txnMeta}>{txn.used_by_email}</Text>
                                    )}
                                    {!!txn.used_by_phone && (
                                      <Text style={styles.txnMeta}>{txn.used_by_phone}</Text>
                                    )}
                                    {!!txn.ip_address && (
                                      <Text style={styles.txnMeta}>IP: {txn.ip_address}</Text>
                                    )}
                                    <Text style={styles.txnDate}>{fmtDateTime(txn.created_at)}</Text>
                                  </View>
                                  <View style={styles.txnAmountCol}>
                                    <Text style={[
                                      styles.txnAmount,
                                      txn.transaction_type === 'purchase' ? styles.txnAmountIn : styles.txnAmountOut,
                                    ]}>
                                      {txn.transaction_type === 'purchase' ? '+' : '-'}{fmt(txn.amount)}
                                    </Text>
                                    <Text style={styles.txnBalance}>Bal: {fmt(txn.balance_after)}</Text>
                                  </View>
                                </View>
                              ))
                            )}
                          </View>
                        )}
                      </View>
                    );
                  })
                )}

                {/* ── Gift Cards I've Used (as beneficiary) ── */}
                {redeemedByMe.length > 0 && (
                  <>
                    <Text style={[styles.sectionHeader, { marginTop: 28 }]}>
                      <Ionicons name="checkmark-done" size={15} color="#d97706" /> Gift Cards Used on My Account
                    </Text>
                    {redeemedByMe.map((row) => (
                      <View key={row.txn_id} style={styles.card}>
                        <View style={styles.cardTopRow}>
                          <View style={[styles.badge, { backgroundColor: '#fef3c7' }]}>
                            <Text style={[styles.badgeText, { color: '#92400e' }]}>Redemption</Text>
                          </View>
                          <Text style={styles.cardDate}>{fmtDateTime(row.created_at)}</Text>
                        </View>
                        <View style={styles.codeRow}>
                          <Text style={styles.codeText}>{maskCode(row.gift_card_code)}</Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Ionicons name="cash" size={13} color="#94a3b8" />
                          <Text style={styles.detailLabel}>Amount used</Text>
                          <Text style={[styles.detailValue, { color: BRAND_GREEN, fontWeight: '700' }]}>
                            {fmt(row.amount)}
                          </Text>
                        </View>
                        {!!row.used_for && (
                          <View style={styles.detailRow}>
                            <Ionicons name="information-circle" size={13} color="#94a3b8" />
                            <Text style={styles.detailLabel}>Used for</Text>
                            <Text style={[styles.detailValue, { flex: 1 }]}>{row.used_for}</Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </>
                )}

                <View style={{ height: 32 }} />
              </View>
            </ScrollView>
          )}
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
    gap: 12,
  },
  backButton: {
    width: 40, height: 40,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: '#0f172a' },
  buyNewBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: ACCENT_CYAN,
    borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  buyNewText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  content: { flex: 1, paddingHorizontal: 16 },
  maxWidth: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  emptyText: { fontSize: 14, color: '#64748b', textAlign: 'center' },
  retryBtn: { backgroundColor: ACCENT_CYAN, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  retryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 18,
    marginBottom: 10,
    marginLeft: 2,
  },
  // Empty state card
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1, borderColor: '#e2e8f0',
    gap: 8,
  },
  emptyCardTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  emptyCardSubtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 19 },
  emptyBuyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: ACCENT_CYAN,
    borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12,
    marginTop: 8,
  },
  emptyBuyBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  // Gift card item card
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  cardDate: { fontSize: 12, color: '#94a3b8', fontWeight: '500' },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  // Code row
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  codeText: { fontSize: 18, fontWeight: '800', color: '#0f172a', letterSpacing: 1.5 },
  revealBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: '#e0f2fe', borderRadius: 8 },
  revealBtnText: { fontSize: 12, fontWeight: '700', color: ACCENT_CYAN },
  // Detail rows
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  detailLabel: { fontSize: 12, color: '#94a3b8', fontWeight: '600', width: 56 },
  detailValue: { fontSize: 13, color: '#0f172a', fontWeight: '600' },
  balanceRemainder: { color: BRAND_GREEN },
  // Balance bar
  balanceBarBg: { height: 4, backgroundColor: '#e2e8f0', borderRadius: 2, marginTop: 8, marginBottom: 4 },
  balanceBarFill: { height: 4, backgroundColor: BRAND_GREEN, borderRadius: 2 },
  // Expand button
  expandBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  expandBtnText: { fontSize: 12, fontWeight: '700', color: ACCENT_CYAN, flex: 1 },
  // Transaction list
  txnList: { marginTop: 10, gap: 10 },
  txnEmpty: { fontSize: 12, color: '#94a3b8', textAlign: 'center', paddingVertical: 8 },
  txnRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  txnIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 },
  txnDesc: { fontSize: 12, fontWeight: '600', color: '#0f172a', lineHeight: 17 },
  txnMeta: { fontSize: 11, color: '#94a3b8', lineHeight: 16 },
  txnDate: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  txnAmountCol: { alignItems: 'flex-end', flexShrink: 0 },
  txnAmount: { fontSize: 13, fontWeight: '800' },
  txnAmountIn: { color: BRAND_GREEN },
  txnAmountOut: { color: '#dc2626' },
  txnBalance: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
});

export default GiftCardHistoryScreen;
