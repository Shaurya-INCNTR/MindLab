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
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';

const PendingPaymentsScreen = ({ route, navigation }) => {
  const { tournament, tournamentId } = route.params;
  
  const [pendingPayments, setPendingPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingPayment, setUpdatingPayment] = useState(null);

  useEffect(() => {
    loadPendingPayments();
  }, []);

  const loadPendingPayments = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}/pending-payments`));
      
      if (response.ok) {
        const data = await response.json();
        // console.log('🔍 DEBUG: Received pending payments:', data.pending_payments?.length || 0);
        // console.log('🔍 DEBUG: Pending payments data:', JSON.stringify(data.pending_payments, null, 2));
        
        setPendingPayments(data.pending_payments || []);
      } else {
        console.error('Failed to fetch pending payments:', response.status);
        Alert.alert('Error', 'Failed to fetch pending payments. Please try again.');
      }
    } catch (error) {
      console.error('Error fetching pending payments:', error);
      Alert.alert('Network Error', 'Could not connect to server. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadPendingPayments();
  };

  const handleSendReminder = async (payment) => {
    const playerName = payment.player_name || payment.PLAYER_NAME || payment.playerName || 'Player';
    const playerEmail = payment.email || payment.EMAIL;
    const paymentAmount = payment.PAYMENT_AMOUNT ? `$${Number(payment.PAYMENT_AMOUNT).toFixed(2)}` : '$0.00';
    const tournamentName = tournament?.TOURNAMENT_NAME || tournament?.name_of_tournament || 'Tournament';
    
    // console.log('🔍 Tournament object:', tournament);
    // console.log('🔍 Tournament name:', tournamentName);
    
    if (!playerEmail) {
      Alert.alert('Error', 'No email address found for this player.');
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
                
                // Log the reminder for backend tracking
                try {
                  await fetch(buildApiUrl(`/tournaments/${tournamentId}/send-payment-reminder`), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      uscf_id: payment.uscf_id,
                      email: playerEmail,
                      player_name: playerName,
                      reminder_method: 'email_client'
                    })
                  });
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
                      Alert.alert('Email Info', `Email: ${playerEmail}\nAmount: ${paymentAmount}`);
                    }},
                    { text: 'OK' }
                  ]
                );
              }
            } catch (error) {
              console.error('Error opening email client:', error);
              Alert.alert('Error', 'Failed to open email client. Please try again.');
            }
          }
        }
      ]
    );
  };

  const handleMarkAsPaid = async (payment) => {
    const playerName = payment.player_name || payment.PLAYER_NAME || payment.playerName || 'this player';
    
    Alert.alert(
      'Mark as Paid',
      `Mark payment from ${playerName} as completed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Mark Paid', 
          onPress: () => showPaymentMethodSelection(payment)
        }
      ]
    );
  };

  const showPaymentMethodSelection = (payment) => {
    Alert.alert(
      'Select Payment Method',
      'How was this payment received?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Cash', 
          onPress: () => updatePaymentStatus(payment, 'Cash')
        },
        { 
          text: 'Card', 
          onPress: () => updatePaymentStatus(payment, 'Card')
        },
        { 
          text: 'E-Payment', 
          onPress: () => updatePaymentStatus(payment, 'E-Payment')
        }
      ]
    );
  };

  const updatePaymentStatus = async (payment, paymentMethod) => {
    try {
      const paymentKey = payment.uscf_id + '_' + payment.email;
      setUpdatingPayment(paymentKey);
      
      const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}/update-payment-status`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uscf_id: payment.uscf_id,
          email: payment.email || payment.EMAIL,
          payment_status: 'Paid',
          payment_method: paymentMethod
        })
      });

      if (response.ok) {
        // Remove from pending list (fix: use exact email match)
        setPendingPayments(prev => prev.filter(p => 
          !(p.uscf_id === payment.uscf_id && p.email === payment.email)
        ));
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

  const renderPayment = ({ item }) => (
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
        >
          <Ionicons name="mail" size={16} color="#fff" />
          <Text style={styles.actionButtonText}>Remind</Text>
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
    </View>
  );

  const totalPending = pendingPayments.reduce((sum, payment) => {
    const amount = payment.PAYMENT_AMOUNT ? Number(payment.PAYMENT_AMOUNT) : 0;
    return sum + amount;
  }, 0);
  
  const overdueCount = 0; // Since all payments from this API are PENDING, no overdue logic needed

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={[ACCENT_CYAN, '#00a0cc']}
        style={styles.header}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pending Payments</Text>
        <View style={styles.placeholder} />
      </LinearGradient>

      <View style={styles.summaryContainer}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNumber}>{pendingPayments.length}</Text>
          <Text style={styles.summaryLabel}>Pending</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryNumber, { color: '#FF4444' }]}>{overdueCount}</Text>
          <Text style={styles.summaryLabel}>Overdue</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryNumber, { color: '#4CAF50' }]}>${totalPending.toFixed(2)}</Text>
          <Text style={styles.summaryLabel}>Total Amount</Text>
        </View>
      </View>

      <FlatList
        data={pendingPayments}
        keyExtractor={(item, index) => `${item.uscf_id}_${item.email}_${index}`}
        renderItem={renderPayment}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ACCENT_CYAN]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="card-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No pending payments</Text>
            <Text style={styles.emptySubtext}>
              All payments are up to date!
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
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
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  paymentCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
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
    color: '#333',
  },
  playerEmail: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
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
    color: '#666',
  },
  detailValue: {
    fontSize: 14,
    color: '#333',
    fontWeight: '600',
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
  },
  reminderButton: {
    backgroundColor: '#2196F3',
  },
  paidButton: {
    backgroundColor: '#4CAF50',
  },
  actionButtonText: {
    color: '#fff',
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
    color: '#666',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginTop: 8,
  },
});

export default PendingPaymentsScreen;
