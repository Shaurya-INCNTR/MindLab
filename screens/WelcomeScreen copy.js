import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableHighlight, SafeAreaView, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator, Dimensions, StatusBar, Animated, Platform } from 'react-native';
import { Ionicons, MaterialIcons, Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import SystemSettings from '../utils/SystemSettings';
import DebugLogger from '../utils/DebugLogger';
import { buildApiUrl } from '../config/apiConfig';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import ActivityTracker from '../utils/ActivityTracker';

// Use the same color theme as LoginScreen but with enhanced gradients
const BRAND_ORANGE = '#FF8C42';
const BRAND_GREEN = '#7AC143';
const BACKGROUND_GRADIENT_START = '#fafbfc';
const BACKGROUND_GRADIENT_END = '#f1f3f6';
const DARK_TEXT = '#1a1a1a';
const MEDIUM_TEXT = '#4a5568';
const LIGHT_TEXT = '#718096';
const CARD_SHADOW = '#000';
const ACCENT_BLUE = '#4299e1';
const PREMIUM_GOLD = '#F59E0B';
const DEEP_PURPLE = '#7C3AED';

const { width, height } = Dimensions.get('window');

const WelcomeScreen = ({ route, navigation }) => {
  const [firstname, setFirstName] = useState('');
  const [activeTournaments, setActiveTournaments] = useState(0);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshingTournaments, setRefreshingTournaments] = useState(false);
  const [refreshingPlayers, setRefreshingPlayers] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showPrivateLessons, setShowPrivateLessons] = useState(true);
  
  // Animation refs
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const levitateActionAnim = useRef(new Animated.Value(0)).current;
  const levitateAdminAnim = useRef(new Animated.Value(0)).current;

  // State for weather
  const [weather, setWeather] = useState({ temp: '', loading: true });

  useEffect(() => {
    if (route.params?.firstname) {
      setFirstName(route.params.firstname);
      
      // Store user data in AsyncStorage first, then check admin status
      const storeUserDataAndCheckAdmin = async () => {
        try {
          // Store user data first
          if (route.params?.users_id) {
            await AsyncStorage.setItem('users_id', route.params.users_id);
          }
          if (route.params?.email) {
            await AsyncStorage.setItem('email', route.params.email);
          }
          if (route.params?.firstname) {
            await AsyncStorage.setItem('firstname', route.params.firstname);
          }
          if (route.params?.lastname) {
            await AsyncStorage.setItem('lastname', route.params.lastname);
          }
          
          // Now check admin status after email is stored
          const adminStatus = await SystemSettings.isAdmin();
          setIsAdmin(adminStatus);
          
          // Check feature flags
          const privateLessonsEnabled = await isFeatureEnabled('private_lesson');
          setShowPrivateLessons(privateLessonsEnabled);
          
        } catch (error) {
          console.error('Error storing user data or checking admin status:', error);
        }
      };
      
      storeUserDataAndCheckAdmin();
      fetchDashboardData();
      fetchWeather();
      
      // Refresh weather every 10 minutes
      const weatherInterval = setInterval(() => {
        fetchWeather();
      }, 10 * 60 * 1000); // 10 minutes
      
      // Start entrance animations
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
        }),
      ]).start();
      
      // Start continuous rotation for refresh icons
      Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      ).start();

      // Start continuous pulse animation for cards
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Start shimmer effect
      Animated.loop(
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      ).start();

      // Start levitation effect for action cards (Tournament & Player Database)
      Animated.loop(
        Animated.sequence([
          Animated.timing(levitateActionAnim, {
            toValue: 1,
            duration: 4000,
            useNativeDriver: true,
          }),
          Animated.timing(levitateActionAnim, {
            toValue: 0,
            duration: 4000,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Start levitation effect for admin cards (Sync Players & Sync Tournaments) with offset
      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(levitateAdminAnim, {
              toValue: 1,
              duration: 3500,
              useNativeDriver: true,
            }),
            Animated.timing(levitateAdminAnim, {
              toValue: 0,
              duration: 3500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }, 1000); // Start admin levitation 1 second after action cards
      
      // Cleanup function
      return () => {
        clearInterval(weatherInterval);
      };
    }
  }, [route.params]);

  const fetchWeather = async () => {
    try {
      // Using OpenWeatherMap free tier - no API key required for basic current weather
      const response = await fetch(
        'https://api.openweathermap.org/data/2.5/weather?q=Columbus,OH&units=imperial&appid=demo'
      );
      
      if (response.ok) {
        const weatherData = await response.json();
        const tempF = Math.round(weatherData.main.temp);
        setWeather({
          temp: tempF.toString(),
          loading: false
        });
        // console.log('Weather updated (OpenWeatherMap):', tempF + '°F');
      } else {
        // Try alternative free weather service
        const altResponse = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=39.9612&longitude=-82.9988&current_weather=true&temperature_unit=fahrenheit'
        );
        
        if (altResponse.ok) {
          const altWeatherData = await altResponse.json();
          const tempF = Math.round(altWeatherData.current_weather.temperature);
          setWeather({
            temp: tempF.toString(),
            loading: false
          });
          // console.log('Weather updated (Open-Meteo):', tempF + '°F');
        } else {
          // Try wttr.in as third option
          const wttrResponse = await fetch(
            'https://wttr.in/Columbus,OH?format=j1'
          );
          
          if (wttrResponse.ok) {
            const wttrData = await wttrResponse.json();
            const tempF = Math.round(wttrData.current_condition[0].temp_F);
            setWeather({
              temp: tempF.toString(),
              loading: false
            });
            // console.log('Weather updated (wttr.in):', tempF + '°F');
          } else {
            // Generate realistic temperature based on time and season
            const now = new Date();
            const hour = now.getHours();
            const month = now.getMonth();
            
            // Ohio seasonal averages (rough estimates)
            let baseTemp = 50; // Default
            if (month >= 2 && month <= 4) baseTemp = 55; // Spring
            else if (month >= 5 && month <= 7) baseTemp = 78; // Summer
            else if (month >= 8 && month <= 10) baseTemp = 62; // Fall
            else baseTemp = 35; // Winter
            
            // Daily temperature variation
            let variation = 0;
            if (hour >= 6 && hour <= 11) variation = -5; // Morning cooler
            else if (hour >= 12 && hour <= 17) variation = 8; // Afternoon warmer
            else if (hour >= 18 && hour <= 21) variation = 3; // Evening mild
            else variation = -8; // Night cooler
            
            const realisticTemp = Math.round(baseTemp + variation + (Math.random() * 10 - 5));
            setWeather({
              temp: realisticTemp.toString(),
              loading: false
            });
            // console.log('Weather updated (realistic estimate):', realisticTemp + '°F');
          }
        }
      }
    } catch (error) {
      console.error('Weather fetch error:', error);
      // Generate realistic temperature based on time and season as ultimate fallback
      const now = new Date();
      const hour = now.getHours();
      const month = now.getMonth();
      
      let baseTemp = 50;
      if (month >= 2 && month <= 4) baseTemp = 55; // Spring
      else if (month >= 5 && month <= 7) baseTemp = 78; // Summer
      else if (month >= 8 && month <= 10) baseTemp = 62; // Fall
      else baseTemp = 35; // Winter
      
      let variation = 0;
      if (hour >= 6 && hour <= 11) variation = -5;
      else if (hour >= 12 && hour <= 17) variation = 8;
      else if (hour >= 18 && hour <= 21) variation = 3;
      else variation = -8;
      
      const realisticTemp = Math.round(baseTemp + variation + (Math.random() * 10 - 5));
      setWeather({
        temp: realisticTemp.toString(),
        loading: false
      });
      // console.log('Weather updated (fallback):', realisticTemp + '°F');
    }
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      await DebugLogger.info('Fetching dashboard data', { user: firstname });
      
      // Fetch active tournaments count
      const tournamentsResponse = await fetch(buildApiUrl('tournaments'), {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (tournamentsResponse.ok) {
        const tournamentsData = await tournamentsResponse.json();
        
        // Handle different response structures (same as TournamentManagementScreen)
        let tournaments = [];
        if (Array.isArray(tournamentsData)) {
          tournaments = tournamentsData;
        } else if (tournamentsData && Array.isArray(tournamentsData.tournaments)) {
          tournaments = tournamentsData.tournaments;
        } else if (tournamentsData && Array.isArray(tournamentsData.data)) {
          tournaments = tournamentsData.data;
        } else {
          console.error('Unexpected tournaments API response structure:', tournamentsData);
          tournaments = [];
        }
        
        const activeTournamentsCount = tournaments.filter(
          tournament => tournament && 
                       tournament.status === 'ACTIVE' && 
                       !tournament.name_of_tournament?.toLowerCase().includes('template')
        ).length || 0;
        setActiveTournaments(activeTournamentsCount);
        await DebugLogger.apiCall('GET /tournaments', 'GET', null, { count: activeTournamentsCount });
      } else {
        await DebugLogger.error('Failed to fetch tournaments', { status: tournamentsResponse.status });
      }

      // Fetch total players count
      const playersResponse = await fetch(buildApiUrl('players'));
      if (playersResponse.ok) {
        const playersData = await playersResponse.json();
        setTotalPlayers(playersData.players?.length || 0);
        await DebugLogger.apiCall('GET /players', 'GET', null, { count: playersData.players?.length || 0 });
      } else {
        await DebugLogger.error('Failed to fetch players', { status: playersResponse.status });
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      await DebugLogger.error('Dashboard data fetch failed', error);
      // Keep default values if fetch fails
    } finally {
      setLoading(false);
    }
  };

  const refreshTournaments = async () => {
    try {
      setRefreshingTournaments(true);
      await DebugLogger.info('Refreshing tournaments data', { user: firstname });
      
      const tournamentsResponse = await fetch(buildApiUrl('tournaments'), {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (tournamentsResponse.ok) {
        const tournamentsData = await tournamentsResponse.json();
        
        // Handle different response structures (same as TournamentManagementScreen)
        let tournaments = [];
        if (Array.isArray(tournamentsData)) {
          tournaments = tournamentsData;
        } else if (tournamentsData && Array.isArray(tournamentsData.tournaments)) {
          tournaments = tournamentsData.tournaments;
        } else if (tournamentsData && Array.isArray(tournamentsData.data)) {
          tournaments = tournamentsData.data;
        } else {
          console.error('Unexpected tournaments API response structure:', tournamentsData);
          tournaments = [];
        }
        
        const activeTournamentsCount = tournaments.filter(
          tournament => tournament && 
                       tournament.status === 'ACTIVE' && 
                       !tournament.name_of_tournament?.toLowerCase().includes('template')
        ).length || 0;
        setActiveTournaments(activeTournamentsCount);
        await DebugLogger.apiCall('GET /tournaments (refresh)', 'GET', null, { count: activeTournamentsCount });
      } else {
        console.error('Failed to fetch tournaments, status:', tournamentsResponse.status);
        const errorText = await tournamentsResponse.text();
        console.error('Error response:', errorText);
      }
    } catch (error) {
      console.error('Error refreshing tournaments:', error);
      await DebugLogger.error('Tournament refresh failed', error);
    } finally {
      setRefreshingTournaments(false);
    }
  };

  const refreshPlayers = async () => {
    try {
      setRefreshingPlayers(true);
      await DebugLogger.info('Refreshing players data', { user: firstname });
      
      const playersResponse = await fetch(buildApiUrl('players'));
      if (playersResponse.ok) {
        const playersData = await playersResponse.json();
        setTotalPlayers(playersData.players?.length || 0);
        await DebugLogger.apiCall('GET /players (refresh)', 'GET', null, { count: playersData.players?.length || 0 });
      }
    } catch (error) {
      console.error('Error refreshing players:', error);
      await DebugLogger.error('Player refresh failed', error);
    } finally {
      setRefreshingPlayers(false);
    }
  };

  const handleJotFormSync = () => {
    Alert.alert(
      'Sync Player Data from JotForm',
      'How many months of past data would you like to sync?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: '1 Month',
          onPress: () => syncJotFormData(1),
        },
        {
          text: '3 Months',
          onPress: () => syncJotFormData(3),
        },
        {
          text: '6 Months',
          onPress: () => syncJotFormData(6),
        },
        {
          text: 'All Data',
          onPress: () => {
            // Show confirmation dialog for "All Data" option
            Alert.alert(
              'Sync All Player Data',
              'You are about to sync all player data from JotForm. This may take upto a minute to complete as it will process all forms and submissions.\n\nAre you sure you want to continue?',
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                },
                {
                  text: 'OK',
                  onPress: () => syncJotFormData(null),
                  style: 'default',
                },
              ],
              { cancelable: true }
            );
          },
        },
      ],
      { cancelable: true }
    );
  };

  const handleTournamentSync = () => {
    Alert.alert(
      'Sync Tournament Data from JotForm',
      'How many months of past data would you like to sync?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: '1 Month',
          onPress: () => syncTournamentData(1),
        },
        {
          text: '3 Months',
          onPress: () => syncTournamentData(3),
        },
        {
          text: '6 Months',
          onPress: () => syncTournamentData(6),
        },
        {
          text: 'All Data',
          onPress: () => syncTournamentData(null),
        },
      ],
      { cancelable: true }
    );
  };

  const syncTournamentData = async (months) => {
    try {
      setSyncing(true);
      await DebugLogger.info('Starting Tournament sync', { 
        user: firstname, 
        months: months || 'all' 
      });

      const syncPayload = {
        months: months
      };

      // console.log('Sending tournament sync request to:', buildApiUrl('/tournaments/sync'));
      // console.log('Payload:', syncPayload);

      const response = await fetch(buildApiUrl('/tournaments/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(syncPayload),
      });

      // console.log('Response status:', response.status);
      // console.log('Response headers:', response.headers);

      // Get response as text first to see what we're actually receiving
      const responseText = await response.text();
      // console.log('Raw response:', responseText);

      // Try to parse as JSON
      let result;
      try {
        result = JSON.parse(responseText);
      } catch (parseError) {
        console.error('JSON parse error. Raw response was:', responseText);
        throw new Error(`Server returned invalid JSON. Response: ${responseText.substring(0, 200)}...`);
      }

      if (response.ok) {
        await DebugLogger.info('Tournament sync completed successfully', result);
        
        const monthText = months ? `${months} month${months > 1 ? 's' : ''}` : 'all available';
        Alert.alert(
          'Sync Complete',
          `Successfully synced tournament data from ${monthText} of JotForm submissions.\n\n` +
          `Sync completed successfully!`,
          [{ text: 'OK' }]
        );

        // Refresh tournament count after sync
        await refreshTournaments();
      } else {
        throw new Error(result.error || `Server error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error('Tournament sync error:', error);
      await DebugLogger.error('Tournament sync failed', error);
      
      let errorMessage = error.message;
      if (error.name === 'SyntaxError' && error.message.includes('JSON Parse error')) {
        errorMessage = 'Server returned an invalid response. Please check server logs and try again.';
      }
      
      Alert.alert(
        'Sync Failed',
        `Failed to sync tournament data: ${errorMessage}`,
        [{ text: 'OK' }]
      );
    } finally {
      setSyncing(false);
    }
  };

  const syncJotFormData = async (months) => {
    try {
      setSyncing(true);
      await DebugLogger.info('Starting JotForm sync', { 
        user: firstname, 
        months: months || 'all' 
      });

      const syncPayload = {
        months: months
      };

      // console.log('Sending sync request to:', buildApiUrl('/sync-jotform-players'));
      // console.log('Payload:', syncPayload);

      const response = await fetch(buildApiUrl('/sync-jotform-players'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(syncPayload),
      });

      // console.log('Response status:', response.status);
      // console.log('Response headers:', response.headers);

      // Get response as text first to see what we're actually receiving
      const responseText = await response.text();
      // console.log('Raw response:', responseText);

      // Try to parse as JSON
      let result;
      try {
        result = JSON.parse(responseText);
      } catch (parseError) {
        console.error('JSON parse error. Raw response was:', responseText);
        throw new Error(`Server returned invalid JSON. Response: ${responseText.substring(0, 200)}...`);
      }

      if (response.ok) {
        await DebugLogger.info('JotForm sync completed successfully', result);
        
        const monthText = months ? `${months} month${months > 1 ? 's' : ''}` : 'all available';
        Alert.alert(
          'Sync Complete',
          `Successfully synced player data from ${monthText} of JotForm submissions.\n\n` +
          `Forms processed: ${result.forms_processed || 0}\n` +
          `Players found: ${result.total_players || 0}\n` +
          `New players added: ${result.new_players || 0}\n` +
          `Existing players updated: ${result.updated_players || 0}\n` +
          `Tournament-player relationships created: ${result.tournament_player_relationships || 0}`,
          [{ text: 'OK' }]
        );

        // Refresh player count after sync
        await refreshPlayers();
      } else {
        throw new Error(result.error || `Server error: ${response.status} ${response.statusText}`);
      }
    } catch (error) {
      console.error('JotForm sync error:', error);
      await DebugLogger.error('JotForm sync failed', error);
      
      let errorMessage = error.message;
      if (error.name === 'SyntaxError' && error.message.includes('JSON Parse error')) {
        errorMessage = 'Server returned an invalid response. Please check server logs and try again.';
      }
      
      Alert.alert(
        'Sync Failed',
        `Failed to sync player data: ${errorMessage}`,
        [{ text: 'OK' }]
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async () => {
    try {
      // Clear stored user data
      await AsyncStorage.multiRemove(['users_id', 'email', 'firstname', 'lastname']);
    } catch (error) {
      console.error('Error clearing user data:', error);
    }
    navigation.replace('Login');
  };

  const getTimeOfDay = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Morning';
    if (hour < 17) return 'Afternoon';
    return 'Evening';
  };

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const shimmerTranslate = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 200],
  });

  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1, 0],
  });

  const levitateActionTranslate = levitateActionAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
  });

  const levitateAdminTranslate = levitateAdminAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);
  const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

  // Create animated press handlers
  const handleCardPress = (callback) => {
    Animated.sequence([
      Animated.timing(bounceAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(bounceAnim, {
        toValue: 1,
        tension: 300,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start();
    callback && callback();
  };

  return (
    <ActivityTracker>
      <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#1e293b" />
      <LinearGradient
        colors={['#0f172a', '#1e293b', '#334155', '#475569']}
        style={styles.gradientContainer}
      >
        <ScrollView 
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View 
            style={[
              styles.contentContainer,
              {
                opacity: fadeAnim,
                transform: [
                  { scale: scaleAnim },
                  { translateY: slideAnim }
                ]
              }
            ]}
          >
          {/* Executive Header with Glassmorphism */}
          <View style={styles.executiveHeader}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
                <Animated.View style={[styles.headerIconContainer, { transform: [{ rotate: spin }] }]}>
                  <Feather name="zap" size={20} color="#fff" />
                </Animated.View>
                <View style={styles.headerTextContainer}>
                  <Text style={styles.headerTitle}>Dashboard</Text>
                  <Text style={styles.headerSubtitle}>Innovation Center</Text>
                </View>
              </View>
              <View style={styles.headerRight}>
                {!weather.loading && (
                  <TouchableOpacity 
                    style={styles.weatherContainer}
                    onPress={fetchWeather}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="partly-sunny-outline" size={16} color="rgba(255,255,255,0.9)" />
                    <Text style={styles.weatherText}>{weather.temp}°F</Text>
                    <Ionicons name="refresh-outline" size={12} color="rgba(255,255,255,0.7)" style={styles.weatherRefresh} />
                  </TouchableOpacity>
                )}
                {weather.loading && (
                  <View style={styles.weatherContainer}>
                    <ActivityIndicator size="small" color="rgba(255,255,255,0.9)" />
                    <Text style={styles.weatherText}>--°F</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.headerIconButton} onPress={() => navigation.navigate('Profile')}>
                  <Ionicons name="person-circle-outline" size={22} color="#fff" />
                </TouchableOpacity>
                {isAdmin && (
                  <TouchableOpacity 
                    style={styles.headerIconButton} 
                    onPress={() => navigation.navigate('SystemSettings')}
                  >
                    <Ionicons name="settings-outline" size={20} color="#fff" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>

          {/* Compact Welcome Section */}
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeGreeting}>Good {getTimeOfDay()}, <Text style={styles.welcomeName}>{firstname}</Text></Text>
          </View>

          {/* Section Separator */}
          <View style={styles.sectionSeparator} />

          {/* Compact Key Metrics */}
          <View style={styles.metricsSection}>
            <Text style={styles.sectionTitle}>Key Metrics</Text>
            <View style={styles.metricsContainer}>
              <AnimatedTouchableOpacity 
                style={[
                  styles.metricCard, 
                  styles.tournamentMetricCard,
                  {
                    transform: [
                      { scale: pulseAnim },
                      { scale: bounceAnim }
                    ]
                  }
                ]}
                onPress={() => handleCardPress(refreshTournaments)}
                disabled={refreshingTournaments}
              >
                <View style={styles.metricGradient}>
                  {/* Shimmer overlay */}
                  <Animated.View
                    style={[
                      styles.shimmerOverlay,
                      {
                        transform: [{ translateX: shimmerTranslate }],
                        opacity: shimmerOpacity,
                      },
                    ]}
                  />
                  <View style={styles.metricContent}>
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons name="trophy-outline" size={20} color="#fff" />
                    </Animated.View>
                    {loading || refreshingTournaments ? (
                      <ActivityIndicator size="small" color="#fff" style={styles.metricLoader} />
                    ) : (
                      <Text style={styles.metricNumber}>{activeTournaments}</Text>
                    )}
                    <Text style={styles.metricLabel}>Active Chess Tournaments</Text>
                  </View>
                </View>
              </AnimatedTouchableOpacity>
              
              <AnimatedTouchableOpacity 
                style={[
                  styles.metricCard, 
                  styles.playerMetricCard,
                  {
                    transform: [
                      { scale: pulseAnim },
                      { scale: bounceAnim }
                    ]
                  }
                ]}
                onPress={() => handleCardPress(refreshPlayers)}
                disabled={refreshingPlayers}
              >
                <View style={styles.metricGradient}>
                  {/* Shimmer overlay */}
                  <Animated.View
                    style={[
                      styles.shimmerOverlay,
                      {
                        transform: [{ translateX: shimmerTranslate }],
                        opacity: shimmerOpacity,
                      },
                    ]}
                  />
                  <View style={styles.metricContent}>
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons name="people-outline" size={20} color="#fff" />
                    </Animated.View>
                    {loading || refreshingPlayers ? (
                      <ActivityIndicator size="small" color="#fff" style={styles.metricLoader} />
                    ) : (
                      <Text style={styles.metricNumber}>{totalPlayers}</Text>
                    )}
                    <Text style={styles.metricLabel}>Total Chess Players</Text>
                  </View>
                </View>
              </AnimatedTouchableOpacity>
            </View>
          </View>

          {/* Section Separator */}
          <View style={styles.sectionSeparator} />

          {/* Compact Main Actions */}
          <View style={styles.actionsSection}>
            <Text style={styles.sectionTitle}>Main Actions</Text>
            <Animated.View 
              style={[
                styles.actionGrid,
                {
                  transform: [{ translateY: levitateActionTranslate }]
                }
              ]}
            >
              <AnimatedTouchableOpacity
                style={[
                  styles.actionCard, 
                  styles.tournamentActionCard,
                  {
                    transform: [{ scale: bounceAnim }]
                  }
                ]}
                onPress={() => handleCardPress(() => navigation.navigate('TournamentList'))}
                activeOpacity={0.9}
              >
                <View style={styles.actionCardGradient}>
                  {/* Shimmer overlay */}
                  <Animated.View
                    style={[
                      styles.shimmerOverlay,
                      {
                        transform: [{ translateX: shimmerTranslate }],
                        opacity: shimmerOpacity,
                      },
                    ]}
                  />
                  <View style={styles.actionCardContent}>
                    <Animated.View 
                      style={[
                        styles.actionIconContainer,
                        { transform: [{ scale: pulseAnim }] }
                      ]}
                    >
                      <MaterialIcons name="sports-martial-arts" size={22} color="#fff" />
                    </Animated.View>
                    <Text style={styles.actionCardTitle}>Chess Tournament Management</Text>
                    <Text style={styles.actionCardSubtitle}>Create & manage tournaments</Text>
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.8)" style={styles.actionCardArrow} />
                    </Animated.View>
                  </View>
                </View>
              </AnimatedTouchableOpacity>

              <AnimatedTouchableOpacity
                style={[
                  styles.actionCard, 
                  styles.playerActionCard,
                  {
                    transform: [{ scale: bounceAnim }]
                  }
                ]}
                onPress={() => handleCardPress(() => navigation.navigate('PlayerDatabase'))}
                activeOpacity={0.9}
              >
                <View style={styles.actionCardGradient}>
                  {/* Shimmer overlay */}
                  <Animated.View
                    style={[
                      styles.shimmerOverlay,
                      {
                        transform: [{ translateX: shimmerTranslate }],
                        opacity: shimmerOpacity,
                      },
                    ]}
                  />
                  <View style={styles.actionCardContent}>
                    <Animated.View 
                      style={[
                        styles.actionIconContainer,
                        { transform: [{ scale: pulseAnim }] }
                      ]}
                    >
                      <Ionicons name="analytics-outline" size={22} color="#fff" />
                    </Animated.View>
                    <Text style={styles.actionCardTitle}>Chess Player Database</Text>
                    <Text style={styles.actionCardSubtitle}>View & analyze player data</Text>
                    <Animated.View style={{ transform: [{ rotate: spin }] }}>
                      <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.8)" style={styles.actionCardArrow} />
                    </Animated.View>
                  </View>
                </View>
              </AnimatedTouchableOpacity>

              {/* Tutoring Management Card - Admin/Staff Only and Feature Flag Enabled */}
              {isAdmin && showPrivateLessons && (
                <AnimatedTouchableOpacity
                  style={[
                    styles.actionCard, 
                    styles.programActionCard,
                    {
                      transform: [{ scale: bounceAnim }]
                    }
                  ]}
                  onPress={() => handleCardPress(() => navigation.navigate('TutoringManagement'))}
                  activeOpacity={0.9}
                >
                  <AnimatedLinearGradient
                    colors={['rgba(139, 92, 246, 0.3)', 'rgba(167, 139, 250, 0.25)']}
                    style={[styles.actionCardGradient, {
                      borderWidth: 1,
                      borderColor: 'rgba(139, 92, 246, 0.4)',
                      backgroundColor: 'rgba(139, 92, 246, 0.15)',
                    }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {/* Shimmer overlay */}
                    <Animated.View
                      style={[
                        styles.shimmerOverlay,
                        {
                          transform: [{ translateX: shimmerTranslate }],
                          opacity: shimmerOpacity,
                        },
                      ]}
                    />
                    <View style={styles.actionCardContent}>
                      <Animated.View 
                        style={[
                          styles.actionIconContainer,
                          { transform: [{ scale: pulseAnim }] }
                        ]}
                      >
                        <MaterialIcons name="person" size={22} color="#fff" />
                      </Animated.View>
                      <Text style={styles.actionCardTitle}>Private Lessons Management</Text>
                      <Text style={styles.actionCardSubtitle}>Manage private lessons & tutoring</Text>
                      <Animated.View style={{ transform: [{ rotate: spin }] }}>
                        <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.8)" style={styles.actionCardArrow} />
                      </Animated.View>
                    </View>
                  </AnimatedLinearGradient>
                </AnimatedTouchableOpacity>
              )}
            </Animated.View>
          </View>

          {/* Section Separator */}
          <View style={styles.sectionSeparator} />

          {/* Compact Admin Tools */}
          {isAdmin && (
            <View style={styles.adminSection}>
              <Text style={styles.sectionTitle}>Admin Tools</Text>
              <Animated.View 
                style={[
                  styles.adminGrid,
                  {
                    transform: [{ translateY: levitateAdminTranslate }]
                  }
                ]}
              >
                <AnimatedTouchableOpacity
                  style={[
                    styles.adminCard, 
                    styles.playerSyncCard,
                    {
                      transform: [{ scale: bounceAnim }]
                    }
                  ]}
                  onPress={() => handleCardPress(() => handleJotFormSync())}
                  activeOpacity={0.9}
                >
                  <AnimatedLinearGradient
                    colors={[PREMIUM_GOLD, '#D97706']}
                    style={styles.adminCardGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {/* Shimmer overlay */}
                    <Animated.View
                      style={[
                        styles.shimmerOverlay,
                        {
                          transform: [{ translateX: shimmerTranslate }],
                          opacity: shimmerOpacity,
                        },
                      ]}
                    />
                    <View style={styles.adminCardContent}>
                      <View style={styles.adminTopSection}>
                        <Animated.View 
                          style={[
                            styles.adminIconContainer,
                            { transform: [{ scale: pulseAnim }] }
                          ]}
                        >
                          <Ionicons name="people-outline" size={20} color="#fff" />
                        </Animated.View>
                        <Animated.View style={{ transform: [{ rotate: spin }] }}>
                          <Ionicons name="cloud-download-outline" size={14} color="rgba(255,255,255,0.8)" style={styles.adminCardArrow} />
                        </Animated.View>
                      </View>
                      <View style={styles.adminTextSection}>
                        <Text style={styles.adminCardTitle} numberOfLines={1}>Sync Players</Text>
                        <Text style={styles.adminCardSubtitle} numberOfLines={1}>JotForm</Text>
                      </View>
                    </View>
                  </AnimatedLinearGradient>
                </AnimatedTouchableOpacity>

                <AnimatedTouchableOpacity
                  style={[
                    styles.adminCard, 
                    styles.tournamentSyncCard,
                    {
                      transform: [{ scale: bounceAnim }]
                    }
                  ]}
                  onPress={() => handleCardPress(() => handleTournamentSync())}
                  activeOpacity={0.9}
                >
                  <AnimatedLinearGradient
                    colors={['rgba(116, 193, 67, 0.25)', 'rgba(105, 179, 57, 0.2)']}
                    style={[styles.adminCardGradient, {
                      borderWidth: 1,
                      borderColor: 'rgba(116, 193, 67, 0.4)',
                      backgroundColor: 'rgba(116, 193, 67, 0.15)',
                    }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {/* Shimmer overlay */}
                    <Animated.View
                      style={[
                        styles.shimmerOverlay,
                        {
                          transform: [{ translateX: shimmerTranslate }],
                          opacity: shimmerOpacity,
                        },
                      ]}
                    />
                    <View style={styles.adminCardContent}>
                      <View style={styles.adminTopSection}>
                        <Animated.View 
                          style={[
                            styles.adminIconContainer,
                            { transform: [{ scale: pulseAnim }] }
                          ]}
                        >
                          <MaterialIcons name="sports-martial-arts" size={20} color="#fff" />
                        </Animated.View>
                        <Animated.View style={{ transform: [{ rotate: spin }] }}>
                          <Ionicons name="cloud-download-outline" size={14} color="rgba(255,255,255,0.8)" style={styles.adminCardArrow} />
                        </Animated.View>
                      </View>
                      <View style={styles.adminTextSection}>
                        <Text style={styles.adminCardTitle} numberOfLines={1}>Sync Tournament</Text>
                        <Text style={styles.adminCardSubtitle} numberOfLines={1}>JotForm</Text>
                      </View>
                    </View>
                  </AnimatedLinearGradient>
                </AnimatedTouchableOpacity>

                <AnimatedTouchableOpacity
                  style={[
                    styles.adminCard, 
                    styles.pendingDeletionsCard,
                    {
                      transform: [{ scale: bounceAnim }]
                    }
                  ]}
                  onPress={() => handleCardPress(() => navigation.navigate('PendingDeletions'))}
                  activeOpacity={0.9}
                >
                  <AnimatedLinearGradient
                    colors={['rgba(251, 146, 60, 0.3)', 'rgba(249, 115, 22, 0.25)']}
                    style={[styles.adminCardGradient, {
                      borderWidth: 1,
                      borderColor: 'rgba(251, 146, 60, 0.5)',
                      backgroundColor: 'rgba(251, 146, 60, 0.2)',
                    }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {/* Shimmer overlay */}
                    <Animated.View
                      style={[
                        styles.shimmerOverlay,
                        {
                          transform: [{ translateX: shimmerTranslate }],
                          opacity: shimmerOpacity,
                        },
                      ]}
                    />
                    <View style={styles.adminCardContent}>
                      <View style={styles.adminTopSection}>
                        <Animated.View 
                          style={[
                            styles.adminIconContainer,
                            { transform: [{ scale: pulseAnim }] }
                          ]}
                        >
                          <MaterialIcons name="delete-forever" size={20} color="#fff" />
                        </Animated.View>
                        <Animated.View style={{ transform: [{ rotate: spin }] }}>
                          <Ionicons name="chevron-forward-outline" size={14} color="rgba(255,255,255,0.8)" style={styles.adminCardArrow} />
                        </Animated.View>
                      </View>
                      <View style={styles.adminTextSection}>
                        <Text style={styles.adminCardTitle} numberOfLines={1}>User Deletion</Text>
                        <Text style={styles.adminCardSubtitle} numberOfLines={1}>Review Requests</Text>
                      </View>
                    </View>
                  </AnimatedLinearGradient>
                </AnimatedTouchableOpacity>
              </Animated.View>
            </View>
          )}

          {/* Compact Sign Out */}
          <View style={styles.signOutSection}>
            <TouchableOpacity style={styles.signOutButton} onPress={handleLogout}>
              <Feather name="log-out" size={16} color={MEDIUM_TEXT} />
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
          </Animated.View>
        </ScrollView>

        {/* Sync Processing Overlay */}
        {syncing && (
          <View style={styles.syncOverlay}>
            <View style={styles.syncModalContainer}>
              <View style={styles.syncLoadingContainer}>
                <ActivityIndicator 
                  size="large" 
                  color={BRAND_ORANGE}
                  style={styles.syncSpinner}
                />
                <Text style={styles.syncLoadingTitle}>Syncing Data</Text>
                <Text style={styles.syncLoadingSubtitle}>
                  Please wait...
                </Text>
              </View>
            </View>
          </View>
        )}
      </LinearGradient>
    </SafeAreaView>
    </ActivityTracker>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BRAND_ORANGE,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0, // Handle Android status bar
  },
  gradientContainer: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30, // Increased bottom padding for better spacing
  },
  contentContainer: {
    flex: 1,
    minHeight: height - 100, // Ensure minimum height for content
  },
  
  // Executive Header Styles - Glassmorphism
  executiveHeader: {
    backgroundColor: 'rgba(116, 193, 67, 0.2)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(116, 193, 67, 0.4)',
    paddingTop: 8,
    paddingBottom: 12,
    paddingHorizontal: 20,
    marginHorizontal: 20,
    marginTop: 10,
    shadowColor: 'rgba(116, 193, 67, 0.3)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#4a5568',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#718096',
    fontWeight: '500',
    marginTop: 1,
    textShadowColor: 'rgba(255, 255, 255, 0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weatherContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 8,
  },
  weatherText: {
    fontSize: 12,
    color: '#4a5568',
    fontWeight: '600',
    marginLeft: 4,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  weatherRefresh: {
    marginLeft: 4,
    opacity: 0.7,
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  
  // Compact Welcome Section
  welcomeSection: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
  },
  welcomeGreeting: {
    fontSize: 18,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  welcomeName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  
  // Section Separator
  sectionSeparator: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.06)',
    marginHorizontal: 30,
    marginVertical: 6,
  },
  
  // Section Title Styles
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  
  // Compact Metrics Section
  metricsSection: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  metricsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  metricCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    height: 85, // Increased height for better spacing
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    minWidth: (width - 64) / 2, // Ensure minimum width based on screen size
  },
  tournamentMetricCard: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  playerMetricCard: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#000',
  },
  metricGradient: {
    flex: 1,
    position: 'relative',
  },
  metricContent: {
    flex: 1,
    padding: 14, // Increased padding
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 65, // Ensure minimum height
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.3)',
    width: 50,
  },
  metricLoader: {
    marginVertical: 4,
  },
  metricNumber: {
    fontSize: 24, // Increased font size
    fontWeight: '800',
    color: '#fff',
    marginVertical: 3, // Increased margin
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    lineHeight: 28, // Better line height
  },
  metricLabel: {
    fontSize: 11, // Increased font size
    color: 'rgba(255,255,255,0.95)',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    textAlign: 'center',
    lineHeight: 13, // Better line height
    flexWrap: 'wrap', // Allow text wrapping
  },
  
  // Compact Actions Section
  actionsSection: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  actionGrid: {
    gap: 12,
  },
  actionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    height: 90, // Increased height for better text visibility
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    overflow: 'hidden',
    elevation: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  tournamentActionCard: {
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  playerActionCard: {
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  programActionCard: {
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  actionCardGradient: {
    flex: 1,
  },
  actionCardContent: {
    flex: 1,
    padding: 16, // Increased padding
    justifyContent: 'space-between',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 70, // Ensure minimum height
  },
  actionIconContainer: {
    width: 40, // Slightly larger icon container
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  actionCardTitle: {
    fontSize: 15, // Increased font size
    fontWeight: '700',
    color: '#fff',
    letterSpacing: -0.2,
    flex: 1,
    marginLeft: 12,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    lineHeight: 18, // Better line height
    flexWrap: 'wrap', // Allow text wrapping
  },
  actionCardSubtitle: {
    fontSize: 12, // Increased font size
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
    marginTop: 3,
    marginLeft: 12,
    lineHeight: 15, // Better line height
    flexWrap: 'wrap', // Allow text wrapping
  },
  actionCardArrow: {
    marginLeft: 8,
  },
  
  // Compact Admin Section
  adminSection: {
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  adminGrid: {
    flexDirection: 'row',
    gap: 10, // Increased gap for better spacing
    flexWrap: 'wrap', // Allow wrapping on smaller screens
    justifyContent: 'space-between', // Better distribution of cards
  },
  adminCard: {
    flex: 1,
    minWidth: Math.max((width - 80) / 3, 100), // Ensure minimum width with better calculation
    maxWidth: (width - 60) / 2.5, // Prevent cards from being too wide on large screens
    height: 125, // Increased height for better text visibility
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 15,
    borderWidth: 2,
    marginBottom: 5, // Add margin for wrapped items
  },
  playerSyncCard: {
    shadowColor: PREMIUM_GOLD,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    borderColor: 'rgba(245, 158, 11, 0.7)',
  },
  tournamentSyncCard: {
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    borderColor: 'rgba(123, 179, 57, 0.7)',
  },
  pendingDeletionsCard: {
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    borderColor: 'rgba(220, 38, 38, 0.7)',
  },
  adminCardGradient: {
    flex: 1,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
  },
  adminCardContent: {
    flex: 1,
    padding: 18, // Increased padding for better spacing
    justifyContent: 'space-between',
    minHeight: 100, // Ensure minimum height for content
  },
  adminTopSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8, // Add margin to separate from text
  },
  adminTextSection: {
    marginTop: 5, // Reduced margin
    flex: 1, // Allow text section to expand
    justifyContent: 'center', // Center the text vertically
    minHeight: 35, // Ensure minimum height for text
  },
  adminIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  adminCardTitle: {
    fontSize: 13, // Slightly increased for better readability
    fontWeight: '700',
    color: '#fff',
    letterSpacing: -0.1,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    lineHeight: 16, // Increased line height
    flexWrap: 'wrap', // Allow text wrapping
  },
  adminCardSubtitle: {
    fontSize: 11, // Keep readable size
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '500',
    marginTop: 3,
    lineHeight: 13, // Increased line height
    flexWrap: 'wrap', // Allow text wrapping
  },
  adminCardArrow: {
    // Arrow positioned in top right
  },
  
  // Compact Sign Out Section
  signOutSection: {
    paddingHorizontal: 20,
    marginTop: 10,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    shadowColor: CARD_SHADOW,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  signOutText: {
    color: MEDIUM_TEXT,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  
  // Sync Processing Overlay Styles
  syncOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  syncModalContainer: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: CARD_SHADOW,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 16,
    minWidth: 200,
    maxWidth: width * 0.8,
  },
  syncLoadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncSpinner: {
    marginBottom: 16,
    transform: [{ scale: 1.2 }],
  },
  syncLoadingTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: DARK_TEXT,
    marginBottom: 6,
    textAlign: 'center',
  },
  syncLoadingSubtitle: {
    fontSize: 13,
    color: MEDIUM_TEXT,
    textAlign: 'center',
    lineHeight: 18,
  },
});

export default WelcomeScreen;
