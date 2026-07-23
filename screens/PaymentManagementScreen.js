import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  RefreshControl,
  ActivityIndicator,
  SectionList,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';

const PaymentManagementScreen = ({ route, navigation }) => {
  const { tournament, tournamentId } = route.params;
  
  const [pendingPayments, setPendingPayments] = useState([]);
  const [paidPayments, setPaidPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingPayment, setUpdatingPayment] = useState(null);
  const [sendingReminder, setSendingReminder] = useState(null); // Track which reminder is being sent
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' or 'paid'
  const [reminderCounts, setReminderCounts] = useState({}); // Store reminder counts by player

  useEffect(() => {
    loadPaymentData();
  }, []);

  const loadPaymentData = async () => {
    try {
      setLoading(true);
      
      // Load both pending and paid payments in parallel
      const [pendingResponse, paidResponse] = await Promise.all([
        fetch(buildApiUrl(`/tournaments/${tournamentId}/pending-payments`)),
        fetch(buildApiUrl(`/tournaments/${tournamentId}/paid-payments`))
      ]);
      
      if (pendingResponse.ok) {
        const pendingData = await pendingResponse.json();
        const pendingPaymentsList = pendingData.pending_payments || [];
        setPendingPayments(pendingPaymentsList);
        
        // Fetch reminder counts for pending payments
        if (pendingPaymentsList.length > 0) {
          await loadReminderCounts(pendingPaymentsList);
        }
      } else {
        console.error('Failed to fetch pending payments:', pendingResponse.status);
      }
      
      if (paidResponse.ok) {
        const paidData = await paidResponse.json();
        setPaidPayments(paidData.paid_payments || []);
      } else {
        console.error('Failed to fetch paid payments:', paidResponse.status);
      }
      
    } catch (error) {
      console.error('Error fetching payment data:', error);
      Alert.alert('Network Error', 'Could not connect to server. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadReminderCounts = async (payments) => {
    try {
      const counts = {};
      
      // Fetch reminder count for each pending payment
      const reminderPromises = payments.map(async (payment) => {
        const playerKey = `${payment.uscf_id}_${payment.email || payment.EMAIL}`;
        try {
          const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}/payment-reminders/${payment.uscf_id}/${encodeURIComponent(payment.email || payment.EMAIL)}`));
          if (response.ok) {
            const data = await response.json();
            counts[playerKey] = data.reminder_count || 0;
          } else {
            counts[playerKey] = 0;
          }
        } catch (error) {
          console.error('Error fetching reminder count for player:', playerKey, error);
          counts[playerKey] = 0;
        }
      });
      
      await Promise.all(reminderPromises);
      setReminderCounts(counts);
    } catch (error) {
      console.error('Error loading reminder counts:', error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadPaymentData();
  };

  const handleSendReminder = async (payment) => {
    const playerName = payment.player_name || payment.PLAYER_NAME || payment.playerName || 'Player';
    const playerEmail = payment.email || payment.EMAIL;
    const paymentAmount = payment.PAYMENT_AMOUNT ? `$${Number(payment.PAYMENT_AMOUNT).toFixed(2)}` : '$0.00';
    const tournamentName = tournament?.TOURNAMENT_NAME || tournament?.name_of_tournament || 'Tournament';
    const reminderKey = `${payment.uscf_id}_${playerEmail}`;
    
    // console.log('🔍 Tournament object:', tournament);
    // console.log('🔍 Tournament name:', tournamentName);
    
    if (!playerEmail) {
      Alert.alert('Error', 'No email address found for this player.');
      return;
    }

    // Prevent multiple reminders for the same player
    if (sendingReminder === reminderKey) {
      // console.log('🔍 Reminder already in progress for this player');
      return;
    }

    Alert.alert(
      'Send Payment Reminder',
      `Send payment reminder to ${playerName} at ${playerEmail}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Send Email', 
          onPress: async () => {
            try {
              // Set loading state to prevent duplicate calls
              setSendingReminder(reminderKey);
              
              // Create email content
              const subject = `Payment Reminder: ${tournamentName}`;
              const body = `Dear ${playerName},

This is a friendly reminder that your payment for ${tournamentName} is still pending.

Payment Details:
• Amount Due: ${paymentAmount}
• Payment Method: Cash/Card/E-Payment
• Tournament: ${tournamentName}

Please complete your payment at your earliest convenience by calling us at (856) 724-2496 or visiting us. If you have already made the payment, please disregard this message or contact us for assistance.

If you have any questions or need assistance with your payment, please don't hesitate to reach out.

Thank you for your participation!

Best regards,
South Jersey Innovation Center Team
498 Kings Hwy N Suite 102, Cherry Hill, NJ 08034`;

              // Create mailto URL with encoded parameters
              const mailtoUrl = `mailto:${encodeURIComponent(playerEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
              
              // Check if email client can be opened
              const canOpen = await Linking.canOpenURL(mailtoUrl);
              
              if (canOpen) {
                await Linking.openURL(mailtoUrl);
                
                // Log the reminder for backend tracking (only once)
                try {
                  // console.log('🔍 Sending reminder API call for:', playerName);
                  const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}/send-payment-reminder`), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      uscf_id: payment.uscf_id,
                      email: playerEmail,
                      player_name: playerName,
                      reminder_method: 'email_client'
                    })
                  });
                  
                  if (response.ok) {
                    const data = await response.json();
                    // console.log('🔍 Reminder logged successfully:', data.reminder_id);
                    
                    // Update reminder count for this player
                    const playerKey = `${payment.uscf_id}_${playerEmail}`;
                    setReminderCounts(prev => ({
                      ...prev,
                      [playerKey]: (prev[playerKey] || 0) + 1
                    }));
                  } else {
                    // console.log('🔍 Failed to log reminder:', response.status);
                  }
                } catch (logError) {
                  // console.log('Failed to log reminder:', logError);
                  // Don't show error to user since email client opened successfully
                }
                
              } else {
                Alert.alert(
                  'Email Client Not Available', 
                  'No email client is configured on this device. Please send the reminder manually.',
                  [
                    { text: 'Copy Email', onPress: () => {
                      // You could implement clipboard copy here if needed
                      Alert.alert('Email Info', `Email: ${playerEmail}\nAmount: ${paymentAmount}`);
                    }},
                    { text: 'OK' }
                  ]
                );
              }
            } catch (error) {
              console.error('Error opening email client:', error);
              Alert.alert('Error', 'Failed to open email client. Please try again.');
            } finally {
              // Clear loading state
              setSendingReminder(null);
            }
          }
        }
      ]
    );
  };

  const handleMarkAsPaid = (payment) => {
    // console.log('🔍 handleMarkAsPaid called with payment:', payment);
    const playerName = payment.player_name || payment.PLAYER_NAME || payment.playerName || 'this player';
    
    Alert.alert(
      'Mark as Paid',
      `Mark payment from ${playerName} as completed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Mark Paid', 
          onPress: () => {
            // console.log('🔍 Mark Paid button pressed, calling showPaymentMethodSelection');
            setTimeout(() => showPaymentMethodSelection(payment), 100); // Add small delay
          }
        }
      ]
    );
  };

  const showPaymentMethodSelection = (payment) => {
    // console.log('🔍 showPaymentMethodSelection called');
    // console.log('🔍 Payment object:', payment);
    
    // Add immediate test to see if this function is being called
    // console.log('🔍 About to show payment method alert');
    
    Alert.alert(
      'Select Payment Method',
      'How was this payment received?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Cash', 
          onPress: () => {
            // console.log('🔍 Cash selected');
            updatePaymentStatus(payment, 'Cash');
          }
        },
        { 
          text: 'Card', 
          onPress: () => {
            // console.log('🔍 Card selected');
            updatePaymentStatus(payment, 'Card');
          }
        },
        { 
          text: 'E-Payment', 
          onPress: () => {
            // console.log('🔍 E-Payment selected');
            updatePaymentStatus(payment, 'E-Payment');
          }
        }
      ],
      { cancelable: false } // Prevent accidental dismissal
    );
  };

  const updatePaymentStatus = async (payment, paymentMethod) => {
    // console.log('🔍 updatePaymentStatus called with method:', paymentMethod);
    try {
      const paymentKey = payment.uscf_id + '_' + payment.email;
      setUpdatingPayment(paymentKey);
      
      const requestBody = {
        uscf_id: payment.uscf_id,
        email: payment.email || payment.EMAIL,
        payment_status: 'Paid',
        payment_method: paymentMethod
      };
      
      // console.log('🔍 Request body:', requestBody);
      
      const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}/update-payment-status`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      // console.log('🔍 Response status:', response.status);

      if (response.ok) {
        // Move from pending to paid (fix: use exact email match)
        setPendingPayments(prev => prev.filter(p => 
          !(p.uscf_id === payment.uscf_id && p.email === payment.email)
        ));
        
        // Add to paid payments with updated method
        const updatedPayment = { 
          ...payment, 
          PAYMENT_STATUS: 'Paid',
          PAYMENT_METHOD: paymentMethod
        };
        setPaidPayments(prev => [...prev, updatedPayment]);
        
        Alert.alert('Success', `Payment marked as completed via ${paymentMethod}!`);
      } else {
        Alert.alert('Error', 'Failed to update payment status. Please try again.');
      }
    } catch (error) {
      console.error('Error updating payment:', error);
      Alert.alert('Error', 'Could not connect to server.');
    } finally {
      setUpdatingPayment(null);
    }
  };

  const getStatusColor = (status) => {
    if (!status) return '#666';
    
    switch (status.toLowerCase()) {
      case 'pending':
        return '#FFA500';
      case 'paid':
        return '#4CAF50';
      case 'overdue':
        return '#FF4444';
      default:
        return '#666';
    }
  };

  const renderPendingPayment = ({ item }) => {
    const playerKey = `${item.uscf_id}_${item.email || item.EMAIL}`;
    const reminderCount = reminderCounts[playerKey] || 0;
    
    return (
    <View style={styles.paymentCard}>
      <View style={styles.paymentHeader}>
        <View style={styles.playerInfo}>
          <Text style={styles.playerName}>{item.player_name || item.PLAYER_NAME || item.playerName || 'Unknown Player'}</Text>
          <Text style={styles.playerEmail}>{item.email || item.EMAIL || 'No email'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.PAYMENT_STATUS || 'Pending') }]}>
          <Text style={styles.statusText}>{item.PAYMENT_STATUS || 'Pending'}</Text>
        </View>
      </View>
      
      <View style={styles.paymentDetails}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Amount:</Text>
          <Text style={styles.detailValue}>${item.PAYMENT_AMOUNT ? Number(item.PAYMENT_AMOUNT).toFixed(2) : '0.00'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Method:</Text>
          <Text style={styles.detailValue}>{item.PAYMENT_METHOD || 'Not specified'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>USCF ID:</Text>
          <Text style={styles.detailValue}>{item.uscf_id || 'Not specified'}</Text>
        </View>
        {item.phone && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Phone:</Text>
            <Text style={styles.detailValue}>{item.phone}</Text>
          </View>
        )}
      </View>

      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.actionButton, styles.reminderButton]}
          onPress={() => handleSendReminder(item)}
          disabled={sendingReminder === (item.uscf_id + '_' + (item.email || item.EMAIL))}
        >
          {sendingReminder === (item.uscf_id + '_' + (item.email || item.EMAIL)) ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="mail" size={16} color="#fff" />
              <Text style={styles.actionButtonText}>Remind</Text>
            </>
          )}
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.actionButton, styles.paidButton]}
          onPress={() => handleMarkAsPaid(item)}
          disabled={updatingPayment === (item.uscf_id + '_' + item.email)}
        >
          {updatingPayment === (item.uscf_id + '_' + item.email) ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark" size={16} color="#fff" />
              <Text style={styles.actionButtonText}>Mark Paid</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      
      {reminderCount > 0 && (
        <View style={styles.reminderCountContainer}>
          <Text style={styles.reminderCountText}>
            {reminderCount} reminder{reminderCount !== 1 ? 's' : ''} already sent
          </Text>
        </View>
      )}
    </View>
    );
  };

  const renderPaidPayment = ({ item }) => (
    <View style={styles.paymentCard}>
      <View style={styles.paymentHeader}>
        <View style={styles.playerInfo}>
          <Text style={styles.playerName}>{item.player_name || item.PLAYER_NAME || item.playerName || 'Unknown Player'}</Text>
          <Text style={styles.playerEmail}>{item.email || item.EMAIL || 'No email'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor('Paid') }]}>
          <Text style={styles.statusText}>Paid</Text>
        </View>
      </View>
      
      <View style={styles.paymentDetails}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Amount:</Text>
          <Text style={styles.detailValue}>${item.PAYMENT_AMOUNT ? Number(item.PAYMENT_AMOUNT).toFixed(2) : '0.00'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Method:</Text>
          <Text style={styles.detailValue}>{item.PAYMENT_METHOD || 'Not specified'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>USCF ID:</Text>
          <Text style={styles.detailValue}>{item.uscf_id || 'Not specified'}</Text>
        </View>
        {item.phone && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Phone:</Text>
            <Text style={styles.detailValue}>{item.phone}</Text>
          </View>
        )}
      </View>

      <View style={styles.paidIndicator}>
        <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
        <Text style={styles.paidText}>Payment Received</Text>
      </View>
    </View>
  );

  const totalPending = pendingPayments.reduce((sum, payment) => {
    const amount = payment.PAYMENT_AMOUNT ? Number(payment.PAYMENT_AMOUNT) : 0;
    return sum + amount;
  }, 0);

  const totalPaid = paidPayments.reduce((sum, payment) => {
    const amount = payment.PAYMENT_AMOUNT ? Number(payment.PAYMENT_AMOUNT) : 0;
    return sum + amount;
  }, 0);

  const totalRevenue = totalPending + totalPaid;

  return (
    <View style={styles.container}>
      {/* Gradient Background */}
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        {/* Header */}
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Payment Management</Text>
            <View style={styles.placeholder} />
          </View>

          {/* Summary Cards */}
          <View style={styles.summaryContainer}>
            <View style={styles.summaryCard}>
              <Text style={[styles.summaryNumber, { color: '#FFA500' }]}>{pendingPayments.length}</Text>
              <Text style={styles.summaryLabel}>Pending</Text>
              <Text style={styles.summaryAmount}>${totalPending.toFixed(2)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={[styles.summaryNumber, { color: '#4CAF50' }]}>{paidPayments.length}</Text>
              <Text style={styles.summaryLabel}>Paid</Text>
              <Text style={styles.summaryAmount}>${totalPaid.toFixed(2)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={[styles.summaryNumber, { color: '#fff' }]}>{pendingPayments.length + paidPayments.length}</Text>
              <Text style={styles.summaryLabel}>Total</Text>
              <Text style={styles.summaryAmount}>${totalRevenue.toFixed(2)}</Text>
            </View>
          </View>

          {/* Tab Navigation */}
          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'pending' && styles.activeTab]}
              onPress={() => setActiveTab('pending')}
            >
              <Text style={[styles.tabText, activeTab === 'pending' && styles.activeTabText]}>
                Pending ({pendingPayments.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'paid' && styles.activeTab]}
              onPress={() => setActiveTab('paid')}
            >
              <Text style={[styles.tabText, activeTab === 'paid' && styles.activeTabText]}>
                Paid ({paidPayments.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Content */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading payment data...</Text>
            </View>
          ) : (
            <FlatList
              data={activeTab === 'pending' ? pendingPayments : paidPayments}
              keyExtractor={(item, index) => `${item.uscf_id}_${item.email}_${index}`}
              renderItem={activeTab === 'pending' ? renderPendingPayment : renderPaidPayment}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  colors={['#fff']}
                  tintColor="#fff"
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons 
                    name={activeTab === 'pending' ? "card-outline" : "checkmark-circle-outline"} 
                    size={64} 
                    color="rgba(255, 255, 255, 0.5)" 
                  />
                  <Text style={styles.emptyText}>
                    {activeTab === 'pending' ? 'No pending payments' : 'No payments received yet'}
                  </Text>
                  <Text style={styles.emptySubtext}>
                    {activeTab === 'pending' 
                      ? 'All payments are up to date!' 
                      : 'Completed payments will appear here'
                    }
                  </Text>
                </View>
              }
            />
          )}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradientBackground: {
    flex: 1,
    position: 'relative',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  placeholder: {
    width: 40,
  },
  summaryContainer: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 16,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  summaryLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  summaryAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    marginHorizontal: 16,
    padding: 4,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.8)',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  activeTabText: {
    color: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#fff',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  paymentCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 16,
    marginBottom: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  paymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  playerEmail: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: '600',
  },
  paymentDetails: {
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  detailLabel: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  detailValue: {
    fontSize: 14,
    color: '#fff',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },
  reminderButton: {
    backgroundColor: 'rgba(33, 150, 243, 0.8)',
  },
  paidButton: {
    backgroundColor: 'rgba(76, 175, 80, 0.8)',
  },
  reminderCountContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  reminderCountText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  paidIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  paidText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginTop: 16,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptySubtext: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    marginTop: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});

export default PaymentManagementScreen;
