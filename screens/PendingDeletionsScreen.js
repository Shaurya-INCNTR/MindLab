import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { LinearGradient } from 'expo-linear-gradient';

// Match HomeScreen light theme (elderly-friendly)
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const BACKGROUND_GRADIENT_END = '#f4f6fb';

const PendingDeletionsScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingDeletions, setPendingDeletions] = useState([]);
  const [adminEmail, setAdminEmail] = useState('');

  useEffect(() => {
    loadAdminEmail();
    loadPendingDeletions();
  }, []);

  const loadAdminEmail = async () => {
    try {
      const email = await AsyncStorage.getItem('email');
      setAdminEmail(email);
    } catch (error) {
      console.error('Error loading admin email:', error);
    }
  };

  const loadPendingDeletions = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('admin/pending-deletions'));
      const data = await response.json();
      
      if (data.success) {
        setPendingDeletions(data.pending_deletions || []);
      } else {
        Alert.alert('Error', 'Failed to load pending deletions');
      }
    } catch (error) {
      console.error('Error loading pending deletions:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPendingDeletions();
    setRefreshing(false);
  };

  const handleApproveDeletion = (user) => {
    Alert.alert(
      'Approve Account Deletion',
      `Are you sure you want to permanently delete the account for ${user.firstname} ${user.lastname} (${user.email})? This action cannot be undone.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(buildApiUrl('admin/approve-deletion'), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  users_id: user.users_id,
                  admin_email: adminEmail,
                }),
              });

              const data = await response.json();
              
              if (data.success) {
                Alert.alert('Success', 'Account has been deleted successfully.');
                loadPendingDeletions(); // Refresh the list
              } else {
                Alert.alert('Error', data.error || 'Failed to delete account');
              }
            } catch (error) {
              console.error('Error approving deletion:', error);
              Alert.alert('Error', 'Network error. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleCancelDeletion = (user) => {
    Alert.alert(
      'Cancel Deletion Request',
      `Are you sure you want to cancel the deletion request for ${user.firstname} ${user.lastname} (${user.email})? Their account will remain active.`,
      [
        {
          text: 'No, Keep Request',
          style: 'cancel',
        },
        {
          text: 'Cancel Request',
          onPress: async () => {
            try {
              const response = await fetch(buildApiUrl('admin/cancel-deletion'), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  users_id: user.users_id,
                  admin_email: adminEmail,
                }),
              });

              const data = await response.json();
              
              if (data.success) {
                Alert.alert('Success', 'Deletion request has been cancelled.');
                loadPendingDeletions(); // Refresh the list
              } else {
                Alert.alert('Error', data.error || 'Failed to cancel deletion request');
              }
            } catch (error) {
              console.error('Error cancelling deletion:', error);
              Alert.alert('Error', 'Network error. Please try again.');
            }
          },
        },
      ]
    );
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BRAND_GREEN} />
          <Text style={styles.loadingText}>Loading pending deletions...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Pending Deletions</Text>
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={onRefresh}
        >
          <Ionicons name="refresh" size={24} color="#0f172a" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {pendingDeletions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="check-circle" size={64} color={BRAND_GREEN} />
            <Text style={styles.emptyTitle}>No Pending Deletions</Text>
            <Text style={styles.emptySubtitle}>
              All account deletion requests have been processed.
            </Text>
          </View>
        ) : (
          <View style={styles.listContainer}>
            <Text style={styles.listHeader}>
              {pendingDeletions.length} account{pendingDeletions.length !== 1 ? 's' : ''} pending deletion
            </Text>
            
            {pendingDeletions.map((user, index) => (
              <View key={user.users_id} style={styles.userCard}>
                <View style={styles.userInfo}>
                  <View style={styles.userHeader}>
                    <Text style={styles.userName}>
                      {user.firstname} {user.lastname}
                    </Text>
                    <Text style={styles.userEmail}>{user.email}</Text>
                  </View>
                  
                  <View style={styles.userDetails}>
                    <Text style={styles.detailText}>
                      Account created: {formatDate(user.created_date)}
                    </Text>
                    <Text style={styles.detailText}>
                      Deletion requested: {formatDate(user.updated_date)}
                    </Text>
                  </View>
                </View>

                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    style={styles.approveButton}
                    onPress={() => handleApproveDeletion(user)}
                  >
                    <MaterialIcons name="delete-forever" size={20} color="#fff" />
                    <Text style={styles.approveButtonText}>Delete</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => handleCancelDeletion(user)}
                  >
                    <MaterialIcons name="cancel" size={20} color="#fff" />
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    borderRadius: 10,
    marginHorizontal: 16,
    marginTop: 8,
  },
  backButton: {
    padding: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  refreshButton: {
    padding: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  scrollView: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 40,
  },
  listContainer: {
    padding: 20,
  },
  listHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  userCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
  },
  userInfo: {
    marginBottom: 16,
  },
  userHeader: {
    marginBottom: 8,
  },
  userName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  userEmail: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  userDetails: {
    marginTop: 8,
  },
  detailText: {
    fontSize: 12,
    color: '#888',
    marginBottom: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  approveButton: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flex: 0.45,
  },
  approveButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 8,
  },
  cancelButton: {
    backgroundColor: '#6B7280',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flex: 0.45,
  },
  cancelButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default PendingDeletionsScreen;
