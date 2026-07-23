import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { TouchableOpacity } from 'react-native';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';
const { width } = Dimensions.get('window');

const TournamentStatsScreen = ({ route, navigation }) => {
  const { tournament } = route.params;
  
  const [stats, setStats] = useState({
    totalParticipants: 0,
    averageRating: 0,
    totalRevenue: 0,
    registrationRate: 0,
    topRatedPlayer: null,
    recentRegistrations: []
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadStats();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const loadStats = async () => {
    setLoading(true);
    try {
      // First try to fetch comprehensive stats from dedicated endpoint
      try {
        const statsResponse = await fetch(buildApiUrl(`/tournaments/${tournament.TOURNAMENT_ID}/statistics`));
        if (statsResponse.ok) {
          const statsData = await statsResponse.json();
          setStats(statsData);
          return;
        }
      } catch (error) {
        // console.log('Direct stats endpoint not available, calculating from individual APIs');
      }

      // If direct stats endpoint fails, calculate from individual APIs
      const [participantsResponse, paymentsResponse] = await Promise.all([
        fetch(buildApiUrl(`/tournaments/${tournament.TOURNAMENT_ID}/participants`)),
        fetch(buildApiUrl(`/tournaments/${tournament.TOURNAMENT_ID}/pending-payments`))
      ]);

      const participants = participantsResponse.ok ? await participantsResponse.json() : [];
      const payments = paymentsResponse.ok ? await paymentsResponse.json() : [];

      // Calculate comprehensive statistics
      const calculatedStats = calculateStatsFromData(participants, payments);
      setStats(calculatedStats);

    } catch (error) {
      console.error('Failed to load stats:', error);
      // Fallback to mock data for demonstration
      const mockStats = {
        totalParticipants: 24,
        averageRating: 1285,
        totalRevenue: 1200,
        registrationRate: 85,
        topRatedPlayer: { name: 'John Doe', rating: 1650 },
        recentRegistrations: [
          { name: 'Alice Johnson', rating: 1400, date: '2024-01-20' },
          { name: 'Bob Wilson', rating: 1320, date: '2024-01-19' },
          { name: 'Carol Davis', rating: 1280, date: '2024-01-18' }
        ]
      };
      setStats(mockStats);
    } finally {
      setLoading(false);
    }
  };

  const calculateStatsFromData = (participants, payments) => {
    const totalParticipants = participants.length;
    
    // Calculate average rating (only for rated players)
    const ratedParticipants = participants.filter(p => p.USCF_RATING && p.USCF_RATING > 0);
    const averageRating = ratedParticipants.length > 0 
      ? Math.round(ratedParticipants.reduce((sum, p) => sum + p.USCF_RATING, 0) / ratedParticipants.length)
      : 0;

    // Find top rated player
    const topRatedPlayer = ratedParticipants.length > 0
      ? ratedParticipants.reduce((max, p) => p.USCF_RATING > (max.USCF_RATING || 0) ? p : max, {})
      : null;

    // Calculate total revenue from paid participants
    const paidParticipants = participants.filter(p => p.PAYMENT_STATUS === 'paid');
    const totalRevenue = paidParticipants.reduce((sum, p) => sum + (p.PAYMENT_AMOUNT || 0), 0);

    // Calculate registration rate
    const maxParticipants = tournament.MAX_PARTICIPANTS || 100; // Default if not set
    const registrationRate = Math.round((totalParticipants / maxParticipants) * 100);

    // Get recent registrations (last 5)
    const recentRegistrations = participants
      .filter(p => p.REGISTRATION_DATE)
      .sort((a, b) => new Date(b.REGISTRATION_DATE) - new Date(a.REGISTRATION_DATE))
      .slice(0, 5)
      .map(p => ({
        name: p.PLAYER_NAME || `${p.FIRST_NAME} ${p.LAST_NAME}`,
        rating: p.USCF_RATING || 'Unrated',
        date: p.REGISTRATION_DATE
      }));

    return {
      totalParticipants,
      averageRating,
      totalRevenue,
      registrationRate: Math.min(registrationRate, 100), // Cap at 100%
      topRatedPlayer: topRatedPlayer ? {
        name: topRatedPlayer.PLAYER_NAME || `${topRatedPlayer.FIRST_NAME} ${topRatedPlayer.LAST_NAME}`,
        rating: topRatedPlayer.USCF_RATING
      } : null,
      recentRegistrations
    };
  };

  const StatCard = ({ title, value, subtitle, icon, color = ACCENT_CYAN }) => (
    <View style={styles.statCard}>
      <View style={styles.statHeader}>
        <Ionicons name={icon} size={24} color={color} />
        <Text style={styles.statTitle}>{title}</Text>
      </View>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      {subtitle && <Text style={styles.statSubtitle}>{subtitle}</Text>}
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient
          colors={[ACCENT_CYAN, '#00a0cc']}
          style={styles.header}
        >
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tournament Stats</Text>
          <View style={styles.placeholder} />
        </LinearGradient>
        
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading tournament statistics...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={[ACCENT_CYAN, '#00a0cc']}
        style={styles.header}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tournament Stats</Text>
        <View style={styles.placeholder} />
      </LinearGradient>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Overview Cards */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.cardRow}>
            <StatCard
              title="Participants"
              value={stats.totalParticipants}
              subtitle={`of ${tournament?.MAX_PARTICIPANTS || 'unlimited'} max`}
              icon="people"
            />
            <StatCard
              title="Avg Rating"
              value={stats.averageRating}
              subtitle="Current average"
              icon="trophy"
              color="#4CAF50"
            />
          </View>
          <View style={styles.cardRow}>
            <StatCard
              title="Revenue"
              value={`$${stats.totalRevenue}`}
              subtitle="Total collected"
              icon="cash"
              color="#2196F3"
            />
            <StatCard
              title="Fill Rate"
              value={`${stats.registrationRate}%`}
              subtitle="Registration rate"
              icon="analytics"
              color="#9C27B0"
            />
          </View>
        </View>

        {/* Top Player */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Top Rated Player</Text>
          <View style={styles.topPlayerCard}>
            <View style={styles.topPlayerInfo}>
              <Ionicons name="medal" size={32} color="#FFD700" />
              <View style={styles.topPlayerDetails}>
                <Text style={styles.topPlayerName}>
                  {stats.topRatedPlayer?.name || 'N/A'}
                </Text>
                <Text style={styles.topPlayerRating}>
                  Rating: {stats.topRatedPlayer?.rating || 'N/A'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Recent Registrations */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Registrations</Text>
          <View style={styles.registrationsList}>
            {stats.recentRegistrations.map((registration, index) => (
              <View key={index} style={styles.registrationCard}>
                <View style={styles.registrationInfo}>
                  <Text style={styles.registrationName}>{registration.name}</Text>
                  <Text style={styles.registrationDate}>
                    {new Date(registration.date).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.registrationRating}>
                  <Text style={styles.ratingValue}>{registration.rating}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Tournament Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tournament Details</Text>
          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Tournament Name:</Text>
              <Text style={styles.detailValue}>{tournament?.TOURNAMENT_NAME}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Start Date:</Text>
              <Text style={styles.detailValue}>
                {tournament?.START_DATE ? new Date(tournament.START_DATE).toLocaleDateString() : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>End Date:</Text>
              <Text style={styles.detailValue}>
                {tournament?.END_DATE ? new Date(tournament.END_DATE).toLocaleDateString() : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Entry Fee:</Text>
              <Text style={styles.detailValue}>
                ${tournament?.ENTRY_FEE || '0.00'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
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
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#475569',
  },
  section: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
  },
  cardRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statTitle: {
    fontSize: 14,
    color: '#475569',
    marginLeft: 8,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statSubtitle: {
    fontSize: 12,
    color: '#475569',
  },
  topPlayerCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  topPlayerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topPlayerDetails: {
    marginLeft: 16,
  },
  topPlayerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  topPlayerRating: {
    fontSize: 14,
    color: '#475569',
    marginTop: 4,
  },
  registrationsList: {
    gap: 8,
  },
  registrationCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
  },
  registrationInfo: {
    flex: 1,
  },
  registrationName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  registrationDate: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  registrationRating: {
    alignItems: 'center',
  },
  ratingValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
  },
  detailsCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  detailLabel: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
});

export default TournamentStatsScreen;
