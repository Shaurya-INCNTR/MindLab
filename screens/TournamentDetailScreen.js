import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Animated,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';
const { width } = Dimensions.get('window');

const TournamentDetailScreen = ({ route, navigation }) => {
  const { tournamentId } = route.params;
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);
  const [estimatedRevenue, setEstimatedRevenue] = useState(0);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(-50));

  useEffect(() => {
    fetchTournamentDetails();
    fetchEstimatedRevenue();
    
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
  }, [tournamentId]);

  // Add focus listener to refresh data when returning from edit screen
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      fetchTournamentDetails();
      fetchEstimatedRevenue();
    });

    return unsubscribe;
  }, [navigation]);

  const fetchTournamentDetails = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl(`tournaments/${tournamentId}`));
      if (response.status === 200) {
        const data = await response.json();
        const tournamentData = data.tournament;
        
        // console.log('Tournament data received:', tournamentData);
        
        setTournament({
          TOURNAMENT_NAME: tournamentData.name_of_tournament || '',
          TOURNAMENT_DESCRIPTION: tournamentData.tournament_description || '',
          TOURNAMENT_LEVEL: tournamentData.level || '',
          STATUS: tournamentData.status || '',
          TARGET_AUDIENCE: tournamentData.target_audience || '',
          START_DATE: tournamentData.start_date || '',
          END_DATE: tournamentData.end_date || '',
          REGISTRATION_DEADLINE: tournamentData.registration_deadline || '',
          MAX_PARTICIPANTS: tournamentData.number_of_participants || '',
          ENTRY_FEE: tournamentData.entry_fee || '0.00',
          NUMBER_OF_MATCHES: tournamentData.number_of_matches || '',
          TOURNAMENT_TYPE: tournamentData.tournament_type || '',
          START_TIME: tournamentData.start_time || '',
          TOURNAMENT_URL: tournamentData.tournament_url || '',
          TIME_CONTROL_TYPE: tournamentData.time_control_type || '',
          TIME_CONTROL_DURATION: tournamentData.time_control_duration || '',
          FORMAT_TYPE: tournamentData.format_type || '',
          SECTIONS: tournamentData.sections || '',
          ROUNDS: tournamentData.rounds || '',
          PRIZES: tournamentData.prizes || '',
          pricing_tiers: tournamentData.pricing_tiers
            ? (typeof tournamentData.pricing_tiers === 'string'
                ? JSON.parse(tournamentData.pricing_tiers)
                : tournamentData.pricing_tiers)
            : null,
        });
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load tournament details');
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error fetching tournament:', error);
      WebCompatibleAlert.alert('Error', 'Could not connect to server');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const fetchEstimatedRevenue = async () => {
    try {
      const response = await fetch(buildApiUrl(`tournaments/${tournamentId}/revenue`));
      if (response.status === 200) {
        const data = await response.json();
        if (data.success) {
          setEstimatedRevenue(data.total_revenue.toFixed(2));
        } else {
          // console.log('Failed to fetch revenue data');
        }
      } else {
        // console.log('Failed to fetch revenue data');
      }
    } catch (error) {
      console.error('Error fetching revenue:', error);
    }
  };

  const handleRegisterParticipant = () => {
    if (!tournament) {
      WebCompatibleAlert.alert('Error', 'Tournament details not available');
      return;
    }

    // Check if start date is available (using uppercase field name)
    if (!tournament.START_DATE || tournament.START_DATE.trim() === '') {
      WebCompatibleAlert.alert(
        'Registration Unavailable',
        'Registration is unavailable for this tournament. The tournament start date has not been set.',
        [{ text: 'OK', style: 'default' }]
      );
      return;
    }

    // If start date is available, proceed to registration
    navigation.navigate('RegisterParticipant', { tournament, tournamentId });
  };

  const handleLogout = useCallback(() => {
    WebCompatibleAlert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Logout', 
          style: 'destructive',
          onPress: () => {
            // Use setImmediate equivalent for React Native
            setImmediate(() => {
              navigation.navigate('Login');
            });
          }
        }
      ]
    );
  }, [navigation]);

  const ActionCard = ({ title, subtitle, icon, onPress, color = ACCENT_CYAN, delay = 0 }) => {
    const [cardAnim] = useState(new Animated.Value(0));

    useEffect(() => {
      Animated.timing(cardAnim, {
        toValue: 1,
        duration: 600,
        delay,
        useNativeDriver: true,
      }).start();
    }, []);

    return (
      <Animated.View
        style={[
          styles.actionCard,
          {
            opacity: cardAnim,
            transform: [
              {
                translateY: cardAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [30, 0],
                }),
              },
            ],
          },
        ]}
      >
        <TouchableOpacity onPress={onPress} style={styles.cardTouchable}>
          <View style={[styles.cardGlass, { backgroundColor: `${color}40` }]}>
            <View style={styles.cardContent}>
              <Ionicons name={icon} size={32} color="#0f172a" />
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{title}</Text>
                <Text style={styles.cardSubtitle}>{subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#475569" style={styles.cardArrow} />
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.container}>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading tournament details...</Text>
        </View>
      ) : (
        <>
          {/* Header */}
          <Animated.View
            style={[
              styles.header,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <View style={styles.headerGradient}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color="#0f172a" />
              </TouchableOpacity>
              <View style={styles.headerInfo}>
                <Text style={styles.headerTitle} numberOfLines={2}>
                  {tournament?.TOURNAMENT_NAME || 'Tournament Details'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  {tournament?.START_DATE 
                    ? new Date(tournament.START_DATE).toLocaleDateString() 
                    : 'No date set'}
                </Text>
              </View>
            </View>
          </Animated.View>

          {/* Tournament Info Card */}
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>Tournament Overview</Text>
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Status</Text>
                <Text style={styles.infoValue}>{tournament?.STATUS || 'Active'}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Entry Fee</Text>
                <Text style={styles.infoValue}>${tournament?.ENTRY_FEE || '0.00'}</Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Type</Text>
                <Text style={styles.infoValue}>{tournament?.TOURNAMENT_TYPE || 'Standard'}</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoLabel}>Estimated Revenue</Text>
                <Text style={styles.infoValue}>${estimatedRevenue}</Text>
              </View>
            </View>
          </View>

          {/* Action Cards */}
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionTitle}>Tournament Management</Text>
            
            <ActionCard
              title="View Participants"
              subtitle="Manage registered players and ratings"
              icon="people"
              color={ACCENT_CYAN}
              onPress={() => navigation.navigate('TournamentParticipants', { tournament, tournamentId })}
              delay={100}
            />

            <ActionCard
              title="Register Participant"
              subtitle="Add new players to the tournament"
              icon="person-add"
              color="#2196F3"
              onPress={handleRegisterParticipant}
              delay={200}
            />

            <ActionCard
              title="Edit Tournament"
              subtitle="Modify tournament details and settings"
              icon="create"
              color="#9C27B0"
              onPress={() => navigation.navigate('EditTournament', { tournament, tournamentId })}
              delay={300}
            />

            <ActionCard
              title="Payment Management"
              subtitle="Track pending and completed payments"
              icon="card"
              color="#FF5722"
              onPress={() => navigation.navigate('PaymentManagement', { tournament, tournamentId })}
              delay={400}
            />
          </ScrollView>

          {/* Logout Button */}
          <View style={styles.logoutContainer}>
            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color="#ffffff" />
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#1e293b',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  header: {
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  headerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingTop: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#475569',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  infoItem: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 4,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoValue: {
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
    marginTop: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  actionCard: {
    marginBottom: 16,
  },
  cardTouchable: {
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  cardGlass: {
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardText: {
    flex: 1,
    marginLeft: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  cardSubtitle: {
    fontSize: 14,
    color: '#475569',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  cardArrow: {
    opacity: 0.7,
  },
  logoutContainer: {
    padding: 16,
    paddingBottom: 20,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(220, 53, 69, 0.9)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  logoutText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});

export default TournamentDetailScreen;
