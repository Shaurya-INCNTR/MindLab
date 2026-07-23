import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableHighlight, SafeAreaView, ScrollView, TouchableOpacity, Image, ActivityIndicator, Dimensions, StatusBar, Animated, Platform } from 'react-native';
import { Ionicons, MaterialIcons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import SystemSettings from '../utils/SystemSettings';
import DebugLogger from '../utils/DebugLogger';
import { buildApiUrl } from '../config/apiConfig';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import ActivityTracker from '../utils/ActivityTracker';
import AdminHelpChatbot from '../components/AdminHelpChatbot';
import { logout, authFetch } from '../utils/authFetch';

// Match HomeScreen light theme - elderly-friendly
const BRAND_ORANGE = '#FF8C42';
const BRAND_GREEN = '#7AC143';
const ACCENT_CYAN = '#0284c7';
const BACKGROUND_GRADIENT_START = '#f8fafc';
const BACKGROUND_GRADIENT_END = '#f1f5f9';
const DARK_TEXT = '#0f172a';
const MEDIUM_TEXT = '#475569';
const LIGHT_TEXT = '#64748b';
const CARD_SHADOW = '#000';
const ACCENT_BLUE = '#0284c7';
const PREMIUM_GOLD = '#F59E0B';
const DEEP_PURPLE = '#7C3AED';

const { width, height } = Dimensions.get('window');

// Wraps a "Lessons Management" quick-action card with a 3D lift/shadow + amber
// glow on mouse hover (web only), via styles.quickActionCardHover.
const HoverCard = ({ style, onPress, activeOpacity = 0.9, children }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <TouchableOpacity
      style={[style, hovered && styles.quickActionCardHover]}
      onPress={onPress}
      activeOpacity={activeOpacity}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {children}
    </TouchableOpacity>
  );
};

const WelcomeScreen = ({ route, navigation }) => {
  const [firstname, setFirstName] = useState('');
  const [activeTournaments, setActiveTournaments] = useState(0);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshingTournaments, setRefreshingTournaments] = useState(false);
  const [refreshingPlayers, setRefreshingPlayers] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showGroupLessons, setShowGroupLessons] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [userPermissions, setUserPermissions] = useState({
    can_view_chess: true,
    can_view_lessons: true,
    can_view_forms: true,
    is_admin: false
  });
  const [analytics, setAnalytics] = useState({
    booking_stats: {
      upcoming: 0,
      in_progress: 0,
      completed: 0,
      pending_payment: 0
    },
    revenue_stats: {
      total_revenue: 0,
      this_month_revenue: 0,
      pending_revenue: 0,
      average_booking_value: 0,
      total_bookings: 0
    }
  });
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('lessons');
  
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
  
  // Tab animations
  const tabGlowAnim = useRef(new Animated.Value(0)).current;
  const tabShimmerAnim = useRef(new Animated.Value(-100)).current;
  const tabScaleAnim = useRef(new Animated.Value(1)).current;
  
  // Scroll indicator animation
  const scrollIndicatorAnim = useRef(new Animated.Value(0)).current;
  const scrollIndicatorOpacity = useRef(new Animated.Value(1)).current;
  const [showScrollIndicator, setShowScrollIndicator] = useState(true);
  const scrollViewRef = useRef(null);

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
          const groupLessonsEnabled = await isFeatureEnabled('group_lessons');
          setShowGroupLessons(groupLessonsEnabled);

          // Load user permissions - use route param or fallback to stored value
          const userId = route.params.users_id || await AsyncStorage.getItem('users_id');
          if (userId) {
            await loadUserPermissions(userId);
          } else {
            //console.log('No users_id available, using default admin permissions');
            // If no user ID, assume admin has full permissions
            setUserPermissions({
              can_view_chess: true,
              can_view_lessons: true,
              can_view_forms: true,
              is_admin: true
            });
          }
          
        } catch (error) {
          console.error('Error storing user data or checking admin status:', error);
        }
      };
      
      storeUserDataAndCheckAdmin();
      fetchDashboardData();
      fetchWeather();
      fetchAnalytics();
      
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
      
      // Start tab animations
      Animated.loop(
        Animated.timing(tabShimmerAnim, {
          toValue: 100,
          duration: 2500,
          useNativeDriver: true,
        })
      ).start();
      
      // Start scroll indicator levitation animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scrollIndicatorAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
            easing: require('react-native').Easing.inOut(require('react-native').Easing.ease),
          }),
          Animated.timing(scrollIndicatorAnim, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
            easing: require('react-native').Easing.inOut(require('react-native').Easing.ease),
          }),
        ])
      ).start();
      
      // Cleanup function
      return () => {
        clearInterval(weatherInterval);
      };
    } else {
      // Fallback: Load user data from AsyncStorage if route params are missing

    }
  }, []);

  // Fetch analytics when admin status changes
  useEffect(() => {
    if (isAdmin) {
      fetchAnalytics();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!route.params?.firstname) {
      // Fallback: Load user data from AsyncStorage if route params are missing
      const loadFromAsyncStorage = async () => {
        try {
          const storedFirstname = await AsyncStorage.getItem('firstname');
          const storedLastname = await AsyncStorage.getItem('lastname');
          const storedEmail = await AsyncStorage.getItem('email');
          const storedUserId = await AsyncStorage.getItem('users_id');
          
          if (storedFirstname) {
            setFirstName(storedFirstname);

            // Check admin status
            const adminStatus = await SystemSettings.isAdmin();
            setIsAdmin(adminStatus);

            // Check feature flags (must re-check on refresh too, otherwise
            // showGroupLessons stays stuck at its default `true`)
            const groupLessonsEnabled = await isFeatureEnabled('group_lessons');
            setShowGroupLessons(groupLessonsEnabled);

            // Load user permissions
            if (storedUserId) {
              await loadUserPermissions(storedUserId);
            }

            fetchDashboardData();
            fetchWeather();
            
            // Start animations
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
            ]).start();
          } else {
            // If no stored data, set loading to false to show empty state
            setLoading(false);
          }
        } catch (error) {
          console.error('Error loading data from AsyncStorage:', error);
          setLoading(false);
        }
      };
      
      loadFromAsyncStorage();
    }
  }, [route.params]);

  const loadUserPermissions = async (userId) => {
    try {
    //  console.log('Loading permissions for user:', userId);
      const response = await authFetch(`/users/${userId}/permissions`);
      
      if (response.ok) {
        const data = await response.json();
      //  console.log('User permissions loaded:', data.permissions);
        setUserPermissions(data.permissions);
        
        // Set active tab based on permissions (lessons first as default) --
        // 'chess' is no longer a tab (Tournament Management / Player
        // Database moved into the Lessons grid), so it's not a fallback here.
        if (data.permissions.can_view_lessons) {
          setActiveTab('lessons');
        } else if (data.permissions.can_view_forms) {
          setActiveTab('forms');
        }
      } else {
        console.error('Failed to load user permissions:', response.status);
        // Fallback to admin-friendly permissions for admin users
        setUserPermissions({
          can_view_chess: true,
          can_view_lessons: true,
          can_view_forms: true,
          is_admin: true
        });
      }
    } catch (error) {
      console.error('Error loading user permissions:', error);
      // Fallback to admin-friendly permissions for admin users
      setUserPermissions({
        can_view_chess: true,
        can_view_lessons: true,
        can_view_forms: true,
        is_admin: true
      });
    }
  };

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

  const fetchAnalytics = async () => {
    if (!isAdmin) return;
    
    try {
      setAnalyticsLoading(true);
      const response = await authFetch('/admin/analytics/dashboard', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (response.ok) {
        const data = await response.json();
        setAnalytics(data);
      } else {
        console.error('Failed to fetch analytics');
      }
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const refreshTournaments = async () => {
    try {
      setRefreshingTournaments(true);
      await DebugLogger.info('Refreshing tournaments data', { user: firstname });
      
      // Start both the API call and a 2-second timer
      const [tournamentsResponse] = await Promise.all([
        fetch(buildApiUrl('tournaments'), {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        }),
        new Promise(resolve => setTimeout(resolve, 2000)) // 2 second minimum delay
      ]);
      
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
      
      // Start both the API call and a 2-second timer
      const [playersResponse] = await Promise.all([
        fetch(buildApiUrl('players')),
        new Promise(resolve => setTimeout(resolve, 2000)) // 2 second minimum delay
      ]);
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
    WebCompatibleAlert.alert(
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
            WebCompatibleAlert.alert(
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
    WebCompatibleAlert.alert(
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
        WebCompatibleAlert.alert(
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
      
      WebCompatibleAlert.alert(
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
        WebCompatibleAlert.alert(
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
      
      WebCompatibleAlert.alert(
        'Sync Failed',
        `Failed to sync player data: ${errorMessage}`,
        [{ text: 'OK' }]
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async () => {
    await logout(navigation);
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

  // Tab animation interpolations
  const tabShimmerTranslate = tabShimmerAnim.interpolate({
    inputRange: [-100, 100],
    outputRange: [-100, 100],
  });

  const tabGlowOpacity = tabGlowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.3],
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

  // Tab press animation handler
  const handleTabPress = (tabId) => {
    //console.log('Tab pressed:', tabId); // DEBUG
    // Set tab immediately, then animate
    setActiveTab(tabId);
    Animated.sequence([
      Animated.timing(tabScaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(tabScaleAnim, {
        toValue: 1,
        tension: 300,
        friction: 10,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // "Lessons Management" cards, shared between the web 3-column layout
  // (Analytics | Lessons | Revenue side by side) and the stacked mobile layout.
  const lessonsManagementCards = (
    <>
      <HoverCard
        style={styles.quickActionCard}
        onPress={() => navigation.navigate('StaffAdminDashboard')}
      >
        <MaterialIcons name="person" size={40} color="#10B981" />
        <Text style={styles.quickActionTitle}>Private Lessons</Text>
        <Text style={styles.quickActionDesc}>Manage private lessons & tutoring</Text>
        <Text style={[styles.quickActionLink, { color: '#10B981' }]}>Open →</Text>
      </HoverCard>

      {showGroupLessons && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#0284c7' }]}
          onPress={() => navigation.navigate('GroupSeasonManagement')}
        >
          <Ionicons name="people-circle" size={40} color="#0284c7" />
          <Text style={styles.quickActionTitle}>Group Lessons</Text>
          <Text style={styles.quickActionDesc}>Manage seasons, class catalog & rosters</Text>
          <Text style={[styles.quickActionLink, { color: '#0284c7' }]}>Open →</Text>
        </HoverCard>
      )}

      {isAdmin && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#d97706' }]}
          onPress={() => navigation.navigate('CampCatalog')}
        >
          <Ionicons name="sunny" size={40} color="#d97706" />
          <Text style={styles.quickActionTitle}>Summer Camps</Text>
          <Text style={styles.quickActionDesc}>Manage seasons, camp weeks & Extended Care add-ons</Text>
          <Text style={[styles.quickActionLink, { color: '#d97706' }]}>Open →</Text>
        </HoverCard>
      )}

      {isAdmin && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#8B5CF6' }]}
          onPress={() => navigation.navigate('InstructorManagement')}
        >
          <Ionicons name="people-circle" size={40} color="#8B5CF6" />
          <Text style={styles.quickActionTitle}>Instructor Management</Text>
          <Text style={styles.quickActionDesc}>Specialties, availability & class assignments</Text>
          <Text style={[styles.quickActionLink, { color: '#8B5CF6' }]}>Open →</Text>
        </HoverCard>
      )}

      <HoverCard
        style={styles.quickActionCard}
        onPress={() => navigation.navigate('StudentDatabase')}
      >
        <MaterialIcons name="school" size={40} color="#10B981" />
        <Text style={styles.quickActionTitle}>Client Database</Text>
        <Text style={styles.quickActionDesc}>View and manage client records</Text>
        <Text style={[styles.quickActionLink, { color: '#10B981' }]}>Open →</Text>
      </HoverCard>

      {isAdmin && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#F59E0B' }]}
          onPress={() => navigation.navigate('BookingManagement')}
        >
          <MaterialIcons name="event-note" size={40} color="#F59E0B" />
          <Text style={styles.quickActionTitle}>All Bookings</Text>
          <Text style={styles.quickActionDesc}>Manage upcoming, current & past lessons</Text>
          <Text style={[styles.quickActionLink, { color: '#F59E0B' }]}>Open →</Text>
        </HoverCard>
      )}

      {isAdmin && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#7AC143' }]}
          onPress={() => navigation.navigate('AdminPayment')}
        >
          <Ionicons name="card" size={40} color="#7AC143" />
          <Text style={styles.quickActionTitle}>Payment Management</Text>
          <Text style={styles.quickActionDesc}>Process payments & refunds — private and group lessons</Text>
          <Text style={[styles.quickActionLink, { color: '#7AC143' }]}>Open →</Text>
        </HoverCard>
      )}

      {userPermissions.can_view_chess && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#0284c7' }]}
          onPress={() => navigation.navigate('TournamentList')}
        >
          <MaterialCommunityIcons name="chess-king" size={40} color="#0284c7" />
          <Text style={styles.quickActionTitle}>Tournament Management</Text>
          <Text style={styles.quickActionDesc}>Create & manage chess tournaments</Text>
          <Text style={[styles.quickActionLink, { color: '#0284c7' }]}>Open →</Text>
        </HoverCard>
      )}

      {userPermissions.can_view_chess && (
        <HoverCard
          style={[styles.quickActionCard, { borderLeftColor: '#0284c7' }]}
          onPress={() => navigation.navigate('PlayerDatabase')}
        >
          <Ionicons name="analytics" size={40} color="#0284c7" />
          <Text style={styles.quickActionTitle}>Player Database</Text>
          <Text style={styles.quickActionDesc}>View & analyze player data</Text>
          <Text style={[styles.quickActionLink, { color: '#0284c7' }]}>Open →</Text>
        </HoverCard>
      )}
    </>
  );

  // Analytics/Revenue stat cards - rendered as a narrow side panel on web
  // (statCardSide/statNumberSide) and inline within statsSection on mobile.
  const statCardStyle = Platform.OS === 'web' ? styles.statCardSide : styles.statCard;
  const statNumberStyle = Platform.OS === 'web' ? styles.statNumberSide : styles.statNumber;

  const analyticsOverviewCards = (
    <>
      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { activeTab: 'upcoming' })}
        activeOpacity={0.8}
      >
        <Text style={statNumberStyle}>
          {analyticsLoading ? '...' : analytics.booking_stats.upcoming}
        </Text>
        <Text style={styles.statLabel}>Upcoming</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { activeTab: 'current' })}
        activeOpacity={0.8}
      >
        <Text style={statNumberStyle}>
          {analyticsLoading ? '...' : analytics.booking_stats.in_progress}
        </Text>
        <Text style={styles.statLabel}>In Progress</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { activeTab: 'past' })}
        activeOpacity={0.8}
      >
        <Text style={statNumberStyle}>
          {analyticsLoading ? '...' : analytics.booking_stats.completed}
        </Text>
        <Text style={styles.statLabel}>Completed</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { filter: 'pending_payment' })}
        activeOpacity={0.8}
      >
        <Text style={statNumberStyle}>
          {analyticsLoading ? '...' : analytics.booking_stats.pending_payment}
        </Text>
        <Text style={styles.statLabel}>Pending Pay</Text>
      </TouchableOpacity>
    </>
  );

  const revenueOverviewCards = (
    <>
      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { filter: 'paid' })}
        activeOpacity={0.8}
      >
        <Text style={[statNumberStyle, { color: '#10B981' }]}>
          ${analyticsLoading ? '...' : Math.round(analytics.revenue_stats.total_revenue)}
        </Text>
        <Text style={styles.statLabel}>Total Revenue</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { filter: 'this_month' })}
        activeOpacity={0.8}
      >
        <Text style={[statNumberStyle, { color: '#3B82F6' }]}>
          ${analyticsLoading ? '...' : Math.round(analytics.revenue_stats.this_month_revenue)}
        </Text>
        <Text style={styles.statLabel}>This Month</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { filter: 'pending_payment' })}
        activeOpacity={0.8}
      >
        <Text style={[statNumberStyle, { color: '#EF4444' }]}>
          ${analyticsLoading ? '...' : Math.round(analytics.revenue_stats.pending_revenue)}
        </Text>
        <Text style={styles.statLabel}>Pending</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={statCardStyle}
        onPress={() => navigation.navigate('BookingManagement', { filter: 'all' })}
        activeOpacity={0.8}
      >
        <Text style={[statNumberStyle, { color: '#8B5CF6' }]}>
          ${analyticsLoading ? '...' : Math.round(analytics.revenue_stats.average_booking_value)}
        </Text>
        <Text style={styles.statLabel}>Avg Booking</Text>
      </TouchableOpacity>
    </>
  );

  return (
    <ActivityTracker>
      <View style={styles.rootWrap}>
        <Image source={require('./assets/background-image.jpg')} style={styles.bgImage} resizeMode="cover" />
        <View style={styles.bgOverlay} />
      <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <View style={styles.gradientContainer}>
        <ScrollView 
          ref={scrollViewRef}
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScroll={(event) => {
            const scrollY = event.nativeEvent.contentOffset.y;
            if (scrollY > 50 && showScrollIndicator) {
              setShowScrollIndicator(false);
              Animated.timing(scrollIndicatorOpacity, {
                toValue: 0,
                duration: 300,
                useNativeDriver: true,
              }).start();
            } else if (scrollY <= 50 && !showScrollIndicator) {
              setShowScrollIndicator(true);
              Animated.timing(scrollIndicatorOpacity, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true,
              }).start();
            }
          }}
          scrollEventThrottle={16}
        >
          <Animated.View 
            style={[
              styles.contentContainer,
              {
                opacity: 1, // Remove animation dependency for now
                transform: [
                  { scale: 1 }, // Remove animation dependency
                  { translateY: 0 } // Remove animation dependency
                ]
              }
            ]}
          >
          {/* Executive Header with Glassmorphism */}
          <View style={styles.executiveHeader}>
            <View style={styles.headerContent}>
              <View style={styles.headerLeft}>
                <Image 
                  source={require('./assets/logo.jpg')} 
                  style={styles.headerLogo}
                  resizeMode="contain"
                />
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
                    <Ionicons name="partly-sunny-outline" size={16} color="#475569" />
                    <Text style={styles.weatherText}>{weather.temp}°F</Text>
                    <Ionicons name="refresh-outline" size={12} color="#64748b" style={styles.weatherRefresh} />
                  </TouchableOpacity>
                )}
                {weather.loading && (
                  <View style={styles.weatherContainer}>
                    <ActivityIndicator size="small" color="#475569" />
                    <Text style={styles.weatherText}>--°F</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.headerIconButton} onPress={() => navigation.navigate('Profile')}>
                  <Ionicons name="person-circle-outline" size={22} color="#475569" />
                </TouchableOpacity>
                {isAdmin && (
                  <TouchableOpacity 
                    style={styles.headerIconButton} 
                    onPress={() => navigation.navigate('SystemSettings')}
                  >
                    <Ionicons name="settings-outline" size={20} color="#475569" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>

          {/* Compact Welcome Section */}
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeGreeting}>Good {getTimeOfDay()}, <Text style={styles.welcomeName}>{firstname}</Text></Text>
          </View>

          {/* Tab Navigation */}
          <View style={styles.tabContainer}>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={styles.tabScrollContent}
              style={styles.tabScrollView}
            >
              {userPermissions.can_view_lessons && (
                <AnimatedTouchableOpacity
                  style={[
                    styles.tab,
                    styles.lessonsTab,
                    activeTab === 'lessons' && [styles.activeTab, styles.lessonsTabActive],
                    { transform: [{ scale: activeTab === 'lessons' ? tabScaleAnim : 1 }] }
                  ]}
                  onPress={() => handleTabPress('lessons')}
                  activeOpacity={0.9}
                >
                  {activeTab === 'lessons' && (
                    <Animated.View style={[
                      styles.tabGlow,
                      styles.lessonsTabGlow,
                      { opacity: tabGlowOpacity }
                    ]} />
                  )}
                  <Animated.View style={[
                    styles.tabShimmer,
                    { transform: [{ translateX: tabShimmerTranslate }] }
                  ]} />
                  <MaterialIcons 
                    name="school" 
                    size={16} 
                    color={activeTab === 'lessons' ? '#fff' : 'rgba(255,255,255,0.8)'} 
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.tabText, activeTab === 'lessons' && styles.activeTabText]}>
                    Lessons
                  </Text>
                  {activeTab === 'lessons' && <View style={[styles.tabIndicator, styles.lessonsTabIndicator]} />}
                </AnimatedTouchableOpacity>
              )}

              {/* Debug: Check user permissions */}
              {
              //console.log('Rendering tabs - userPermissions:', userPermissions)
              }
              
              {userPermissions.can_view_forms && (
                <AnimatedTouchableOpacity
                  style={[
                    styles.tab,
                    styles.formsTab,
                    activeTab === 'forms' && [styles.activeTab, styles.formsTabActive],
                    { transform: [{ scale: activeTab === 'forms' ? tabScaleAnim : 1 }] }
                  ]}
                  onPress={() => handleTabPress('forms')}
                  activeOpacity={0.9}
                >
                  {activeTab === 'forms' && (
                    <Animated.View style={[
                      styles.tabGlow,
                      styles.formsTabGlow,
                      { opacity: tabGlowOpacity }
                    ]} />
                  )}
                  <Animated.View style={[
                    styles.tabShimmer,
                    { transform: [{ translateX: tabShimmerTranslate }] }
                  ]} />
                  <MaterialIcons 
                    name="description" 
                    size={16} 
                    color={activeTab === 'forms' ? '#fff' : 'rgba(255,255,255,0.8)'} 
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.tabText, activeTab === 'forms' && styles.activeTabText]}>
                    Interest Forms
                  </Text>
                  {activeTab === 'forms' && <View style={[styles.tabIndicator, styles.formsTabIndicator]} />}
                </AnimatedTouchableOpacity>
              )}
            </ScrollView>
          </View>

          {/* Tab Content */}
          <View key={`tab-content-${activeTab}`} style={styles.tabContent}>
            {/* Private Lessons Tab - HomeScreen Style */}
            {activeTab === 'lessons' && userPermissions.can_view_lessons && (
              <View
                key="lessons-tab-content"
                style={Platform.OS === 'web' ? styles.lessonsLayoutRow : styles.dashboardContainer}
              >
                {Platform.OS === 'web' ? (
                  <>
                    {isAdmin && (
                      <View style={styles.statsSidePanel}>
                        <Text style={styles.statsSectionTitle}>Analytics Overview</Text>
                        <View style={styles.statsGridSide}>
                          {analyticsOverviewCards}
                        </View>
                      </View>
                    )}

                    <View style={styles.dashboardContainer}>
                      {/* Quick Actions Section */}
                      <View style={styles.quickActionsSection}>
                        <Text style={styles.quickActionsSectionTitle}>Lessons Management</Text>
                        <View style={styles.quickActionsGrid}>
                          {lessonsManagementCards}
                        </View>
                      </View>

                      {/* Sign Out */}
                      <View style={styles.signOutContainer}>
                        <TouchableOpacity style={styles.signOutBtn} onPress={handleLogout}>
                          <Ionicons name="log-out-outline" size={18} color="#64748b" />
                          <Text style={styles.signOutBtnText}>Sign Out</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {isAdmin && (
                      <View style={styles.statsSidePanel}>
                        <Text style={styles.statsSectionTitle}>Revenue Overview</Text>
                        <View style={styles.statsGridSide}>
                          {revenueOverviewCards}
                        </View>
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    {/* Quick Actions Section */}
                    <View style={styles.quickActionsSection}>
                      <Text style={styles.quickActionsSectionTitle}>Lessons Management</Text>
                      <View style={styles.quickActionsGrid}>
                        {lessonsManagementCards}
                      </View>
                    </View>

                    {/* Analytics Section - Admin Only */}
                    {isAdmin && (
                      <View style={styles.statsSection}>
                        <Text style={styles.statsSectionTitle}>Analytics Overview</Text>
                        <View style={styles.statsGrid}>
                          {analyticsOverviewCards}
                        </View>
                      </View>
                    )}

                    {/* Revenue Section - Admin Only */}
                    {isAdmin && (
                      <View style={styles.statsSection}>
                        <Text style={styles.statsSectionTitle}>Revenue Overview</Text>
                        <View style={styles.statsGrid}>
                          {revenueOverviewCards}
                        </View>
                      </View>
                    )}

                    {/* Sign Out */}
                    <View style={styles.signOutContainer}>
                      <TouchableOpacity style={styles.signOutBtn} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={18} color="#64748b" />
                        <Text style={styles.signOutBtnText}>Sign Out</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            )}

            {/* Interest Forms Tab - HomeScreen Style */}
            {activeTab === 'forms' && userPermissions.can_view_forms && (
              <View key="forms-tab-content" style={styles.dashboardContainer}>
                {/* Quick Actions Section */}
                <View style={styles.quickActionsSection}>
                  <Text style={styles.quickActionsSectionTitle}>Forms Management</Text>
                  <View style={styles.quickActionsGrid}>
                    <TouchableOpacity 
                      style={[styles.quickActionCard, { borderLeftColor: '#EF4444' }]}
                      onPress={() => navigation.navigate('ComingSoon', {
                        featureName: 'Interest Forms Management',
                        featureDescription: 'Advanced form management and analytics dashboard',
                        returnScreen: 'Welcome'
                      })}
                      activeOpacity={0.9}
                    >
                      <MaterialIcons name="description" size={40} color="#EF4444" />
                      <Text style={styles.quickActionTitle}>View Interest Forms</Text>
                      <Text style={styles.quickActionDesc}>Manage form submissions</Text>
                      <Text style={[styles.quickActionLink, { color: '#EF4444' }]}>Open →</Text>
                    </TouchableOpacity>

                    <TouchableOpacity 
                      style={[styles.quickActionCard, { borderLeftColor: '#F59E0B' }]}
                      onPress={() => handleJotFormSync()}
                      activeOpacity={0.9}
                    >
                      <MaterialIcons name="sync" size={40} color="#F59E0B" />
                      <Text style={styles.quickActionTitle}>JotForm Sync</Text>
                      <Text style={styles.quickActionDesc}>Import data from JotForm</Text>
                      <Text style={[styles.quickActionLink, { color: '#F59E0B' }]}>Sync →</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Sign Out */}
                <View style={styles.signOutContainer}>
                  <TouchableOpacity style={styles.signOutBtn} onPress={handleLogout}>
                    <Ionicons name="log-out-outline" size={18} color="#64748b" />
                    <Text style={styles.signOutBtnText}>Sign Out</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
          </Animated.View>
        </ScrollView>

        {/* Scroll Down Indicator - Only show for admins */}
        {isAdmin && showScrollIndicator && (
          <Animated.View 
            style={[
              styles.scrollIndicatorContainer,
              {
                opacity: scrollIndicatorOpacity,
                transform: [{
                  translateY: scrollIndicatorAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -12],
                  })
                }]
              }
            ]}
          >
            <TouchableOpacity
              style={styles.scrollIndicatorPill}
              onPress={() => {
                scrollViewRef.current?.scrollToEnd({ animated: true });
                setShowScrollIndicator(false);
                Animated.timing(scrollIndicatorOpacity, {
                  toValue: 0,
                  duration: 300,
                  useNativeDriver: true,
                }).start();
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.scrollIndicatorText}>
                {activeTab === 'lessons' ? 'Scroll' : 'Admin Tools'}
              </Text>
              <Ionicons name="chevron-down" size={14} color="#0284c7" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Admin Help Assistant (rule-based FAQ chatbot) */}
        {isAdmin && <AdminHelpChatbot />}

        {/* Sync Processing Overlay */}
        {syncing && (
          <View style={styles.syncOverlay}>
            <View style={styles.syncModalContainer}>
              <View style={styles.syncLoadingContainer}>
                <ActivityIndicator 
                  size="large" 
                  color={ACCENT_CYAN}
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
      </View>
    </SafeAreaView>
      </View>
    </ActivityTracker>
  );
};

const styles = StyleSheet.create({
  // -- root / background --------------------------------------------------
  rootWrap:  { flex: 1 },
  bgImage:   { position: 'absolute', width: '100%', height: '100%' },
  bgOverlay: { position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(8,8,8,0.72)' },

  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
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

  // Logo styles
  headerLogo: {
    width: 40,
    height: 40,
    borderRadius: 10,
    marginRight: 12,
  },

  // Dashboard Header
  executiveHeader: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    paddingVertical: 16,
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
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
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    fontWeight: '400',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weatherContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  weatherText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: '500',
    marginLeft: 6,
  },
  weatherRefresh: {
    marginLeft: 4,
    opacity: 0.5,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },

  // Welcome Section - Left Aligned
  welcomeSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 24,
    paddingTop: Platform.OS === 'web' ? 48 : 36,
    paddingBottom: Platform.OS === 'web' ? 48 : 36,
    width: '100%',
  },
  welcomeGreeting: {
    fontSize: 36,
    color: 'rgba(255, 255, 255, 0.55)',
    fontWeight: '300',
    letterSpacing: -1,
  },
  welcomeName: {
    fontSize: 36,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: -1,
  },

  // Section Separator
  sectionSeparator: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginVertical: 16,
  },

  // Section Title Styles
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.4)',
    marginBottom: 20,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'left',
  },

  // Dashboard Metrics Section - Full Width Responsive (legacy, kept for compatibility)
  metricsSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 40,
    width: '100%',
  },
  metricsContainer: {
    flexDirection: 'row',
    gap: 24,
  },
  metricCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    minHeight: 160,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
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
    padding: 24,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.1)',
    width: 60,
  },
  metricLoader: {
    marginVertical: 8,
  },
  metricNumber: {
    fontSize: 56,
    fontWeight: '600',
    color: '#fff',
    lineHeight: 64,
    marginTop: 8,
  },
  metricLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 1,
    lineHeight: 18,
  },

  // Dashboard Actions Section (legacy, kept for compatibility)
  actionsSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 40,
    width: '100%',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
  },
  actionCard: {
    flex: 1,
    minWidth: Platform.OS === 'web' ? 300 : '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    minHeight: 100,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  tournamentActionCard: {
    borderColor: 'rgba(139, 92, 246, 0.4)',
  },
  playerActionCard: {
    borderColor: 'rgba(139, 92, 246, 0.4)',
  },
  programActionCard: {
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  studentActionCard: {
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  actionCardGradient: {
    flex: 1,
  },
  actionCardContent: {
    flex: 1,
    padding: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  actionIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#fff',
    letterSpacing: -0.3,
  },
  actionCardSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    fontWeight: '400',
    marginTop: 4,
  },
  actionCardArrow: {
    opacity: 0.4,
    marginLeft: 'auto',
  },

  // Dashboard Admin Section (legacy, kept for compatibility)
  adminSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 40,
    width: '100%',
  },
  adminGrid: {
    flexDirection: 'row',
    gap: 24,
    flexWrap: 'wrap',
  },
  adminCard: {
    flex: 1,
    minWidth: Platform.OS === 'web' ? 200 : 140,
    minHeight: 160,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
  },
  playerSyncCard: {
    shadowColor: PREMIUM_GOLD,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  tournamentSyncCard: {
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    borderColor: 'rgba(123, 179, 57, 0.5)',
  },
  manageUsersCard: {
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    borderColor: 'rgba(99, 102, 241, 0.5)',
  },
  adminCardGradient: {
    flex: 1,
  },
  adminCardContent: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  adminTopSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  adminTextSection: {
    marginTop: 'auto',
  },
  adminIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    lineHeight: 20,
  },
  adminCardSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '400',
    marginTop: 4,
  },
  adminCardArrow: {
    opacity: 0.5,
  },

  // Sign Out Section (legacy, kept for compatibility)
  signOutSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginTop: 24,
    marginBottom: 40,
    width: '100%',
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  signOutText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 8,
  },

  // Sync Processing Overlay Styles
  syncOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  syncModalContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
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
    color: '#ffffff',
    marginBottom: 6,
    textAlign: 'center',
  },
  syncLoadingSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.55)',
    textAlign: 'center',
    lineHeight: 18,
  },

  // Tab Styles - Full Width
  tabContainer: {
    marginHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginBottom: 32,
    marginTop: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    padding: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  tabScrollView: {
    flexGrow: 0,
  },
  tabScrollContent: {
    paddingHorizontal: 0,
    flexDirection: 'row',
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: 'transparent',
    position: 'relative',
  },
  activeTab: {
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
  },
  // Individual tab colors
  chessTab: {},
  chessTabActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
  },
  lessonsTab: {},
  lessonsTabActive: {
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
  },
  formsTab: {},
  formsTabActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  tabGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    pointerEvents: 'none',
  },
  chessTabGlow: {
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
  },
  lessonsTabGlow: {
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
  },
  formsTabGlow: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  tabShimmer: {
    position: 'absolute',
    top: 0,
    left: -100,
    width: 100,
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.12)',
    transform: [{ skewX: '-20deg' }],
    pointerEvents: 'none',
  },
  tabIconContainer: {
    marginRight: 8,
  },
  activeTabIconContainer: {
    marginRight: 8,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.55)',
  },
  activeTabText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  tabIndicator: {
    display: 'none',
  },
  chessTabIndicator: {
    backgroundColor: '#8B5CF6',
    shadowColor: '#8B5CF6',
  },
  lessonsTabIndicator: {
    backgroundColor: '#d97706',
    shadowColor: '#d97706',
  },
  formsTabIndicator: {
    backgroundColor: '#EF4444',
    shadowColor: '#EF4444',
  },
  tabContent: {
    flex: 1,
    width: '100%',
  },
  tabContentSection: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
  },
  analyticsContainer: {
    flexDirection: 'row',
    marginBottom: 32,
    gap: 20,
    flexWrap: 'wrap',
  },
  analyticsCard: {
    flex: 1,
    minWidth: 150,
    minHeight: 120,
    borderRadius: 16,
    overflow: 'hidden',
  },
  analyticsCardGradient: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
  },
  analyticsIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  analyticsNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
    marginTop: 12,
  },
  analyticsLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  sectionSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.4)',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  // ========== HOMESCREEN-STYLE DASHBOARD LAYOUT ==========
  dashboardContainer: {
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    paddingBottom: 60,
    maxWidth: 1200,
    alignSelf: 'center',
    width: '100%',
  },

  // Stats Section (like HomeScreen impactSection)
  statsSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 0,
    paddingVertical: Platform.OS === 'web' ? 60 : 40,
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginHorizontal: Platform.OS === 'web' ? -40 : -20,
    marginBottom: 40,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  // Web-only: lays Analytics Overview / Lessons Management / Revenue Overview side by side,
  // pushing the side panels toward the screen edges without resizing the cards container.
  // On mobile this stays empty so children fall back to the normal stacked layout.
  lessonsLayoutRow: Platform.OS === 'web' ? {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%',
  } : {},
  // Web-only side panel for Analytics/Revenue Overview, sitting near the screen edges.
  statsSidePanel: Platform.OS === 'web' ? {
    width: 220,
    flexShrink: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 30,
    paddingHorizontal: 20,
    marginTop: 46,
  } : {},
  statsGridSide: Platform.OS === 'web' ? {
    flexDirection: 'column',
    gap: 24,
  } : {},
  statCardSide: Platform.OS === 'web' ? {
    alignItems: 'flex-start',
  } : {},
  statNumberSide: Platform.OS === 'web' ? {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#d97706',
    marginBottom: 8,
  } : {},
  statsSectionTitle: {
    fontSize: Platform.OS === 'web' ? 14 : 12,
    fontWeight: '600',
    color: '#d97706',
    textTransform: 'uppercase',
    letterSpacing: 3,
    textAlign: 'center',
    marginBottom: 40,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: Platform.OS === 'web' ? 60 : 30,
  },
  statCard: {
    alignItems: 'center',
    minWidth: Platform.OS === 'web' ? 200 : 140,
  },
  statNumber: {
    fontSize: Platform.OS === 'web' ? 64 : 48,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: Platform.OS === 'web' ? 16 : 14,
    color: 'rgba(255, 255, 255, 0.5)',
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontWeight: '500',
  },

  // Quick Actions Section (like HomeScreen servicesSection)
  quickActionsSection: {
    marginBottom: 50,
  },
  quickActionsSectionTitle: {
    fontSize: Platform.OS === 'web' ? 14 : 12,
    fontWeight: '600',
    color: '#d97706',
    textTransform: 'uppercase',
    letterSpacing: 3,
    textAlign: 'center',
    marginBottom: 40,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Platform.OS === 'web' ? 24 : 16,
    justifyContent: 'flex-start',
  },
  quickActionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderLeftWidth: 4,
    borderLeftColor: '#d97706',
    borderRadius: 14,
    padding: Platform.OS === 'web' ? 32 : 24,
    width: Platform.OS === 'web' ? 'calc(33.333% - 20px)' : '100%',
    minWidth: Platform.OS === 'web' ? 260 : undefined,
    maxWidth: Platform.OS === 'web' ? 420 : undefined,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 2,
    ...(Platform.OS === 'web' ? {
      cursor: 'pointer',
      transitionProperty: 'transform, box-shadow, background-color, border-color',
      transitionDuration: '220ms',
      transitionTimingFunction: 'ease-out',
    } : {}),
  },
  quickActionCardHover: Platform.OS === 'web' ? {
    transform: [{ translateY: -10 }, { scale: 1.03 }],
    backgroundColor: 'rgba(217, 119, 6, 0.16)',
    borderColor: 'rgba(217, 119, 6, 0.5)',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.3,
    shadowRadius: 32,
    elevation: 14,
  } : {},
  quickActionTitle: {
    fontSize: Platform.OS === 'web' ? 18 : 18,
    fontWeight: 'bold',
    color: '#ffffff',
    marginTop: 16,
    marginBottom: 10,
  },
  quickActionDesc: {
    fontSize: Platform.OS === 'web' ? 15 : 14,
    color: 'rgba(255, 255, 255, 0.5)',
    lineHeight: 22,
    marginBottom: 16,
  },
  quickActionLink: {
    fontSize: 14,
    color: '#d97706',
    fontWeight: '600',
  },

  // Admin Tools Section
  adminToolsSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 0,
    paddingVertical: Platform.OS === 'web' ? 50 : 30,
    paddingHorizontal: Platform.OS === 'web' ? 40 : 20,
    marginHorizontal: Platform.OS === 'web' ? -40 : -20,
    marginBottom: 40,
  },
  adminToolsSectionTitle: {
    fontSize: Platform.OS === 'web' ? 14 : 12,
    fontWeight: '600',
    color: '#d97706',
    textTransform: 'uppercase',
    letterSpacing: 3,
    textAlign: 'center',
    marginBottom: 30,
  },
  adminToolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Platform.OS === 'web' ? 20 : 12,
    justifyContent: 'center',
  },
  adminToolCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    padding: Platform.OS === 'web' ? 20 : 16,
    width: Platform.OS === 'web' ? 'calc(50% - 10px)' : '100%',
    maxWidth: Platform.OS === 'web' ? 320 : undefined,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    gap: 16,
  },
  adminToolIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminToolText: {
    flex: 1,
  },
  adminToolTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 4,
  },
  adminToolDesc: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.45)',
  },

  // Sign Out Container
  signOutContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  signOutBtnText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.4)',
    fontWeight: '500',
  },

  // Scroll Indicator Styles
  scrollIndicatorContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'web' ? 30 : 20,
    right: Platform.OS === 'web' ? 250 : 20,
    zIndex: 100,
  },
  scrollIndicatorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.5)',
    shadowColor: '#d97706',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  scrollIndicatorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#d97706',
    letterSpacing: 0.5,
  },
});

export default WelcomeScreen;
