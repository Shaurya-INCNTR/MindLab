import { useNavigation } from '@react-navigation/core';
import React, { useEffect, useState, useRef } from 'react';
import {
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
  TouchableWithoutFeedback,
  Keyboard,
  Animated,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { storage } from '../utils/WebUtils'; // Web-compatible storage
import { buildApiUrl } from '../config/apiConfig';
import { webFetch } from '../config/apiConfig.web';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';

import SystemSettings from '../utils/SystemSettings';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import ActivityTracker from '../utils/ActivityTracker';

// Import web-compatible components
import WebCompatibleTextInput from '../components/WebCompatibleTextInput';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import { testServerConnection, testLoginEndpoint } from '../utils/ServerConnectionTest';
import { authFetch } from '../utils/authFetch';

const IS_WEB = Platform.OS === 'web';

// Match HomeScreen / WelcomeScreen dark theme
const P = {
  white:   '#ffffff',
  amber:   '#d97706',
  charcoal:'#1c1917',
  danger:  '#ef4444',
};

const validateEmail = (email) => {
  const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/;
  return emailRegex.test(email);
};

const LoginScreen = ({ route }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState(null); // No default selection
  const [loading, setLoading] = useState(false);
  const [showStudentAccess, setShowStudentAccess] = useState(true);
  const [showPlayerAccess, setShowPlayerAccess] = useState(true);
  const [emailError, setEmailError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [userTypeError, setUserTypeError] = useState(false);
  const navigation = useNavigation();

  // Optional post-login destination (e.g. 'BuyGiftCard' when arriving from
  // the Home screen's Gift Card CTA). Only honored for parent/student logins.
  const redirectTo = route?.params?.redirectTo;
  const getPostLoginDestination = (loggedInUserType, data) => {
    const params = {
      firstname: data.firstname,
      lastname: data.lastname,
      email: data.email,
      communication_email: data.communication_email || null,
      users_id: data.users_id,
      userType: loggedInUserType,
    };
    if (loggedInUserType === 'parent' || loggedInUserType === 'student') {
      if (redirectTo === 'BuyGiftCard' || redirectTo === 'GiftCardHistory' || redirectTo === 'BrowseGroupLessons') {
        return [redirectTo, params];
      }
      return ['StudentWelcome', params];
    }
    return ['Welcome', params];
  };

  // Add refs for input focus
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  // Entrance animation
  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideY = useRef(new Animated.Value(20)).current;

  // Field error shake animations
  const emailShakeAnim = useRef(new Animated.Value(0)).current;
  const passwordShakeAnim = useRef(new Animated.Value(0)).current;
  const userTypeShakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(slideY, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]).start();

    // Check feature flags for user type visibility
    const checkFeatureFlags = async () => {
      try {
        const studentAccessEnabled = await isFeatureEnabled('student_access');
        const playerAccessEnabled = await isFeatureEnabled('player_access');

        setShowStudentAccess(studentAccessEnabled);
        setShowPlayerAccess(playerAccessEnabled);

        // If current userType is disabled, reset to null
        if (!studentAccessEnabled && (userType === 'student' || userType === 'parent')) {
          setUserType(null);
        }
        if (!playerAccessEnabled && userType === 'player') {
          setUserType(null);
        }
      } catch (error) {
        console.error('Error checking feature flags:', error);
        // Default to showing all options on error
        setShowStudentAccess(true);
        setShowPlayerAccess(true);
      }
    };

    // If a valid session already exists (e.g. user pressed back after
    // logging in), skip the form and go straight to their landing screen.
    const checkExistingSession = async () => {
      try {
        const token = await storage.getItem('authToken');
        if (!token) return;

        const response = await authFetch('/session/me', {}, { onUnauthorized: () => {} });
        if (!response.ok) return;

        const data = await response.json();
        const [routeName, routeParams] = getPostLoginDestination(data.user_type, data);
        navigation.replace(routeName, routeParams);
      } catch (error) {
        console.error('Error checking existing session:', error);
      }
    };

    checkFeatureFlags();
    checkExistingSession();
  }, []);

  const shakeField = (animValue) => {
    Animated.sequence([
      Animated.timing(animValue, { toValue: 10, duration: 100, useNativeDriver: true }),
      Animated.timing(animValue, { toValue: -10, duration: 100, useNativeDriver: true }),
      Animated.timing(animValue, { toValue: 10, duration: 100, useNativeDriver: true }),
      Animated.timing(animValue, { toValue: 0, duration: 100, useNativeDriver: true }),
    ]).start();
  };

  const handleSignUp = async () => {
    // Direct navigation to staff registration
    navigation.navigate('RegisterStaff');
  };

  const handleLogin = async () => {
    // Test server connection first if on web
    if (Platform.OS === 'web') {
      const connectionTest = await testServerConnection();
      const loginTest = await testLoginEndpoint();

      if (!connectionTest.success && !loginTest.reachable) {
        WebCompatibleAlert.alert(
          'Server Connection Failed',
          `Cannot reach server at ${buildApiUrl('')}\n\nError: ${connectionTest.error || 'Network error'}\n\nThis is likely a CORS issue. The server needs to allow requests from ${window.location.origin}`
        );
        return;
      }
    }

    // Reset error states
    setEmailError(false);
    setPasswordError(false);
    setUserTypeError(false);

    // Check for missing fields and set error states
    let hasErrors = false;

    if (!email || !validateEmail(email)) {
      setEmailError(true);
      shakeField(emailShakeAnim);
      hasErrors = true;
    }

    if (!password) {
      setPasswordError(true);
      shakeField(passwordShakeAnim);
      hasErrors = true;
    }

    if (!userType) {
      setUserTypeError(true);
      shakeField(userTypeShakeAnim);
      hasErrors = true;
    }

    if (hasErrors) {
      // Clear error states after 3 seconds
      setTimeout(() => {
        setEmailError(false);
        setPasswordError(false);
        setUserTypeError(false);
      }, 3000);
      return;
    }

    // Check if system is in maintenance mode (unless user is admin)
    const isMaintenanceMode = await SystemSettings.checkMaintenanceMode();

    // For maintenance mode, we need to check if the email being used is an admin
    // We'll do this by making a direct API call without storing in AsyncStorage
    let isAdminUser = false;
    if (isMaintenanceMode && email) {
      try {
        const response = await fetch(buildApiUrl('/check-admin-status'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email })
        });
        const data = await response.json();
        isAdminUser = data.is_admin || false;
      } catch (error) {
        console.error('Error checking admin status:', error);
        isAdminUser = false;
      }
    }

    if (isMaintenanceMode && !isAdminUser) {
      WebCompatibleAlert.alert(
        'System Maintenance',
        'The system is currently under maintenance. Please try again later.',
        [{ text: 'OK' }]
      );
      return;
    }

    setLoading(true);

    try {
      const loginPayload = {
        email,
        password,
        userType, // Use selected userType instead of hardcoded 'staff'
      };

      const response = await webFetch(buildApiUrl('login'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Add headers for CORS if needed
          ...(Platform.OS === 'web' && {
            'Accept': 'application/json',
          })
        },
        body: JSON.stringify(loginPayload),
      });

      if (response.status === 200) {
        const data = await response.json();

        // Store user identity and session info (no plaintext password)
        await storage.setItem('email', email);
        await storage.setItem('users_id', data.users_id.toString());
        if (data.token) {
          await storage.setItem('authToken', data.token);
        }
        await storage.setItem('isAdmin', data.is_admin ? '1' : '0');

        // Route parents/students to StudentWelcomeScreen (or BuyGiftCard if
        // arriving via the Home screen's Gift Card CTA), others to Welcome.
        {
          const [routeName, routeParams] = getPostLoginDestination(userType, data);
          navigation.replace(routeName, routeParams);
        }
      } else if (response.status === 201) {
        const data = await response.json();
        navigation.replace('AccountActivation', {
          email: data.email,
          users_id: data.users_id
        });
      } else if (response.status === 202) {
        // Account pending deletion
        const data = await response.json();
        WebCompatibleAlert.alert(
          'Account Pending Deletion',
          'Your account deletion request is pending admin approval. You can still use your account, but it will be deactivated once the admin processes your request.',
          [{ text: 'OK', onPress: () => {
            // Route parents/students to StudentWelcomeScreen (or BuyGiftCard if
            // arriving via the Home screen's Gift Card CTA), others to Welcome.
            const [routeName, routeParams] = getPostLoginDestination(userType, data);
            navigation.replace(routeName, routeParams);
          }}]
        );
      } else if (response.status === 410) {
        // Account has been deleted
        WebCompatibleAlert.alert('Account Not Found', 'No account found with these credentials. Please check your email and password or contact support.');
      } else {
        WebCompatibleAlert.alert('Login Failed', 'Invalid credentials or user type.');
      }
    } catch (e) {
      console.error('Login request failed:', e);
      console.error('Error details:', {
        message: e.message,
        stack: e.stack,
        name: e.name
      });

      if (e.name === 'TypeError' && e.message.includes('fetch')) {
        WebCompatibleAlert.alert('Connection Error', `Could not connect to server. Please check:\n\n1. Your internet connection\n2. Server is running at ${buildApiUrl('')}\n3. CORS settings if using web browser\n\nError: ${e.message}`);
      } else {
        WebCompatibleAlert.alert('Error', `Could not connect to server: ${e.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    // Reset error state
    setEmailError(false);

    if (!email || !validateEmail(email)) {
      setEmailError(true);
      shakeField(emailShakeAnim);
      // Clear error state after 3 seconds
      setTimeout(() => {
        setEmailError(false);
      }, 3000);
      return;
    }

    try {
      const response = await fetch(buildApiUrl(`verifysecurityanswer?email=${encodeURIComponent(email)}`));
      if (response.status === 200) {
        const data = await response.json();
        navigation.navigate('ForgotPassword', {
          email,
          question: data.question,
        });
      } else {
        WebCompatibleAlert.alert('Error', 'No user found for this email.');
      }
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Could not connect to server.');
    }
  };

  const handleUserRegistration = async () => {
    // Check if player registrations are allowed
    const canRegister = await SystemSettings.canRegisterPlayers();
    if (!canRegister) {
      WebCompatibleAlert.alert(
        'Registration Disabled',
        'New player registrations are currently disabled by the system administrator.',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      // Fetch the registration URL from the API
      const response = await fetch(buildApiUrl('user-registration-url'));
      const data = await response.json();

      if (data.success && data.registration_url) {
        // Open the registration URL from database
        Linking.openURL(data.registration_url);
      } else {
        // Fallback to default URL if API fails
        console.warn('Failed to fetch registration URL from API, using fallback');
        Linking.openURL('https://form.jotform.com/240065439622151');
      }
    } catch (error) {
      // Fallback to default URL if request fails
      console.error('Error fetching registration URL:', error);
      Linking.openURL('https://form.jotform.com/240065439622151');
    }
  };

  const updateShippingStatuses = async (donorEmail) => {
    // Similar logic as before
  };

  const updateReceiverNeedsStatuses = async (receiverEmail) => {
    // Similar logic as before
  };

  const userTypeOptions = [
    ...(showStudentAccess ? [{ value: 'parent', label: 'Parent', icon: 'person-outline' }] : []),
    { value: 'staff', label: 'Staff', icon: 'briefcase-outline' },
    ...(showPlayerAccess ? [{ value: 'player', label: 'Player', icon: 'trophy-outline' }] : []),
  ];

  return (
    <ActivityTracker excludeFromTracking={true}>
      <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
        <View style={s.root}>
          <Image source={require('./assets/background-image.jpg')} style={s.bg} resizeMode="cover" />
          <View style={s.overlay} />

          <KeyboardAvoidingView style={s.kav} behavior="padding">
            <Animated.View style={[s.card, { opacity: fadeIn, transform: [{ translateY: slideY }] }]}>

              <TouchableOpacity style={s.brandRow} onPress={() => navigation.navigate('Home')} activeOpacity={0.8}>
                <Image source={require('./assets/logo.jpg')} style={s.brandLogo} resizeMode="contain" />
                <Text style={s.brandName}>SJIC<Text style={s.brandNameAccent}>lab</Text></Text>
              </TouchableOpacity>

              <Text style={s.cardTitle}>Welcome Back</Text>
              <Text style={s.cardSub}>Log in to manage lessons, classes & more</Text>

              {/* Email */}
              <Animated.View style={{ transform: [{ translateX: emailShakeAnim }] }}>
                <TouchableOpacity
                  style={[s.inputWrap, emailError && s.inputWrapError]}
                  activeOpacity={1}
                  onPress={() => emailInputRef.current?.focus()}
                >
                  <Ionicons name="mail-outline" size={20} color={emailError ? P.danger : P.amber} style={s.inputIcon} />
                  <WebCompatibleTextInput
                    ref={emailInputRef}
                    nativeID="login-email-input"
                    placeholder="Email"
                    value={email}
                    onChangeText={(text) => { setEmail(text); if (emailError) setEmailError(false); }}
                    style={s.input}
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    autoComplete={Platform.OS === 'web' ? 'email' : 'off'}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </TouchableOpacity>
              </Animated.View>

              {/* Password */}
              <Animated.View style={{ transform: [{ translateX: passwordShakeAnim }] }}>
                <TouchableOpacity
                  style={[s.inputWrap, passwordError && s.inputWrapError]}
                  activeOpacity={1}
                  onPress={() => passwordInputRef.current?.focus()}
                >
                  <Ionicons name="lock-closed-outline" size={20} color={passwordError ? P.danger : P.amber} style={s.inputIcon} />
                  <WebCompatibleTextInput
                    ref={passwordInputRef}
                    nativeID="login-password-input"
                    placeholder="Password"
                    value={password}
                    onChangeText={(text) => { setPassword(text); if (passwordError) setPasswordError(false); }}
                    style={s.input}
                    secureTextEntry
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    autoComplete={Platform.OS === 'web' ? 'current-password' : 'off'}
                    autoCapitalize="none"
                  />
                </TouchableOpacity>
              </Animated.View>

              {/* User type */}
              <Animated.View style={{ transform: [{ translateX: userTypeShakeAnim }] }}>
                <Text style={[s.userTypeLabel, userTypeError && s.userTypeLabelError]}>Login as</Text>
                <View style={[s.typeRow, userTypeError && s.typeRowError]}>
                  {userTypeOptions.map((opt) => {
                    const active = userType === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[s.typePill, active && s.typePillActive]}
                        onPress={() => { setUserType(opt.value); if (userTypeError) setUserTypeError(false); }}
                        activeOpacity={0.8}
                      >
                        <Ionicons name={opt.icon} size={15} color={active ? P.charcoal : 'rgba(255,255,255,0.6)'} />
                        <Text style={[s.typePillTxt, active && s.typePillTxtActive]}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </Animated.View>

              {/* Buttons */}
              <TouchableOpacity
                onPress={handleLogin}
                style={[s.btnPrimary, IS_WEB && { cursor: 'pointer' }]}
                activeOpacity={0.85}
                disabled={loading}
              >
                <MaterialIcons name="login" size={18} color={P.charcoal} style={s.btnIcon} />
                <Text style={s.btnPrimaryTxt}>{loading ? 'Logging in…' : 'Login'}</Text>
              </TouchableOpacity>

              <View style={s.secondaryRow}>
                <TouchableOpacity onPress={handleSignUp} style={s.btnOutline} activeOpacity={0.85}>
                  <MaterialIcons name="person-add" size={16} color={P.white} style={s.btnIcon} />
                  <Text style={s.btnOutlineTxt}>Register</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => navigation.navigate('Home')} style={s.btnOutline} activeOpacity={0.85}>
                  <Ionicons name="home-outline" size={16} color={P.white} style={s.btnIcon} />
                  <Text style={s.btnOutlineTxt}>Home</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={handlePasswordReset} style={s.forgotBtn} activeOpacity={0.7}>
                <MaterialIcons name="lock-reset" size={14} color={P.amber} />
                <Text style={s.forgotTxt}>Forgot Password?</Text>
              </TouchableOpacity>

            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </ActivityTracker>
  );
};

export default LoginScreen;

const s = StyleSheet.create({
  root:    { flex: 1 },
  bg:      { position: 'absolute', width: '100%', height: '100%' },
  overlay: { position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(8,8,8,0.72)' },

  kav: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },

  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    paddingHorizontal: IS_WEB ? 40 : 24,
    paddingVertical: IS_WEB ? 44 : 32,
    ...(IS_WEB ? { boxShadow: '0 20px 60px rgba(0,0,0,0.45)' } : {}),
  },

  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 22 },
  brandLogo: { width: 40, height: 40, borderRadius: 8 },
  brandName: { color: P.white, fontSize: 24, fontWeight: '800', letterSpacing: 0.5 },
  brandNameAccent: { color: P.amber },

  cardTitle: { color: P.white, fontSize: IS_WEB ? 28 : 24, fontWeight: '800', textAlign: 'center', marginBottom: 6, letterSpacing: -0.5 },
  cardSub: { color: 'rgba(255,255,255,0.5)', fontSize: 14, textAlign: 'center', marginBottom: 28 },

  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: IS_WEB ? 13 : 10,
    marginBottom: 14,
  },
  inputWrapError: {
    borderColor: P.danger,
    backgroundColor: 'rgba(239,68,68,0.1)',
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1,
    fontSize: 15,
    color: P.white,
    fontWeight: '500',
    ...(IS_WEB ? {
      outline: 'none',
      border: 'none',
      backgroundColor: 'transparent',
    } : {}),
  },

  userTypeLabel: {
    fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.45)', marginBottom: 10, marginTop: 4,
  },
  userTypeLabelError: { color: P.danger },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 22, flexWrap: 'wrap' },
  typeRowError: { borderWidth: 1, borderColor: P.danger, borderRadius: 10, padding: 6, marginLeft: -6, marginRight: -6 },
  typePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
    ...(IS_WEB ? { cursor: 'pointer' } : {}),
  },
  typePillActive: { backgroundColor: P.amber, borderColor: P.amber },
  typePillTxt: { color: 'rgba(255,255,255,0.65)', fontSize: 13, fontWeight: '600' },
  typePillTxtActive: { color: P.charcoal },

  btnPrimary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: P.amber,
    paddingVertical: 14, borderRadius: 8, marginBottom: 12,
  },
  btnPrimaryTxt: { color: P.charcoal, fontWeight: '800', fontSize: 15, letterSpacing: 0.5, textTransform: 'uppercase' },

  secondaryRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  btnOutline: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)',
    paddingVertical: 12, borderRadius: 8,
  },
  btnOutlineTxt: { color: P.white, fontWeight: '700', fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase' },

  btnIcon: { marginRight: 0 },

  forgotBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center', paddingVertical: 6 },
  forgotTxt: { color: P.amber, fontSize: 13, fontWeight: '600' },
});
