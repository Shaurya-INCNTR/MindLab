import { useNavigation } from '@react-navigation/core';
import React, { useEffect, useState, useRef } from 'react';
import {
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ImageBackground,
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
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { BRAND_ORANGE, BRAND_GREEN } from './HomeScreen';
import * as Linking from 'expo-linking';
import SystemSettings from '../utils/SystemSettings';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import ActivityTracker from '../utils/ActivityTracker';

// Import web-compatible components
import WebCompatibleTextInput from '../components/WebCompatibleTextInput';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import { testServerConnection, testLoginEndpoint } from '../utils/ServerConnectionTest';

const validateEmail = (email) => {
  const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/;
  return emailRegex.test(email);
};

const LoginScreen = () => {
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

  // Add refs for input focus
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  // Animation refs
  const floatingAnim1 = useRef(new Animated.Value(0)).current;
  const floatingAnim2 = useRef(new Animated.Value(0)).current;
  const floatingAnim3 = useRef(new Animated.Value(0)).current;
  const floatingAnim4 = useRef(new Animated.Value(0)).current;
  const floatingAnim5 = useRef(new Animated.Value(0)).current;
  const floatingAnim6 = useRef(new Animated.Value(0)).current; // chess icon
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim2 = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0.6)).current;
  const emailShakeAnim = useRef(new Animated.Value(0)).current;
  const passwordShakeAnim = useRef(new Animated.Value(0)).current;
  const userTypeShakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start background animations
    startFloatingAnimations();
    
    // Check feature flags for user type visibility
    const checkFeatureFlags = async () => {
      try {
        const studentAccessEnabled = await isFeatureEnabled('student_access');
        const playerAccessEnabled = await isFeatureEnabled('player_access');
        
        setShowStudentAccess(studentAccessEnabled);
        setShowPlayerAccess(playerAccessEnabled);
        
        // If current userType is disabled, reset to null
        if (!studentAccessEnabled && userType === 'student') {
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
    
    checkFeatureFlags();
    startRotationAnimation();
    startRotationAnimation2();
    startPulseAnimation();
    startFadeAnimation();

  }, []);

  const startFloatingAnimations = () => {
    // Floating animation for first element - faster speed
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatingAnim1, {
          toValue: -30,
          duration: 1500, // faster from 3000
          useNativeDriver: true,
        }),
        Animated.timing(floatingAnim1, {
          toValue: 0,
          duration: 1500, // faster from 3000
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Floating animation for second element - faster speed
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(floatingAnim2, {
            toValue: -25,
            duration: 2000, // faster from 4000
            useNativeDriver: true,
          }),
          Animated.timing(floatingAnim2, {
            toValue: 0,
            duration: 2000, // faster from 4000
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, 500); // reduced offset

    // Floating animation for third element - faster speed
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(floatingAnim3, {
            toValue: -35,
            duration: 2500, // faster from 5000
            useNativeDriver: true,
          }),
          Animated.timing(floatingAnim3, {
            toValue: 0,
            duration: 2500, // faster from 5000
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, 1000); // reduced offset

    // Fourth floating element
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(floatingAnim4, {
            toValue: -20,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(floatingAnim4, {
            toValue: 0,
            duration: 1800,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, 300);

    // Fifth floating element
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(floatingAnim5, {
            toValue: -28,
            duration: 2200,
            useNativeDriver: true,
          }),
          Animated.timing(floatingAnim5, {
            toValue: 0,
            duration: 2200,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, 1500);

    // Sixth floating element - Chess icon
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(floatingAnim6, {
            toValue: -22,
            duration: 1900,
            useNativeDriver: true,
          }),
          Animated.timing(floatingAnim6, {
            toValue: 0,
            duration: 1900,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }, 800);
  };

  const startRotationAnimation = () => {
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 8000, // faster from 20000
        useNativeDriver: true,
      })
    ).start();
  };

  const startPulseAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2, // bigger scale
          duration: 1000, // faster from 2000
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000, // faster from 2000
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const startRotationAnimation2 = () => {
    Animated.loop(
      Animated.timing(rotateAnim2, {
        toValue: 1,
        duration: 6000, // different speed
        useNativeDriver: true,
      })
    ).start();
  };

  const startFadeAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 1.0,
          duration: 1500, // faster from 3000
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0.6,
          duration: 1500, // faster from 3000
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const shakeField = (animValue) => {
    Animated.sequence([
      Animated.timing(animValue, {
        toValue: 10,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(animValue, {
        toValue: -10,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(animValue, {
        toValue: 10,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(animValue, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const spin2 = rotateAnim2.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'], // reverse direction
  });

  const handleSignUp = async () => {
    // Direct navigation to staff registration
    navigation.navigate('RegisterStaff');
  };

  const handleLogin = async () => {
    // console.log(('Login button clicked - Platform:', Platform.OS);
    // console.log(('Email:', email, 'Password length:', password.length, 'UserType:', userType);
    
    // Test server connection first if on web
    if (Platform.OS === 'web') {
      // console.log(('Running connection tests...');
      const connectionTest = await testServerConnection();
      // console.log(('Connection test result:', connectionTest);
      
      const loginTest = await testLoginEndpoint();
      // console.log(('Login endpoint test result:', loginTest);
      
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
    // console.log(('Making login request to:', buildApiUrl('login'));
    
    try {
      const loginPayload = {
        email,
        password,
        userType, // Use selected userType instead of hardcoded 'staff'
      };
      // console.log(('Login payload:', loginPayload);
      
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
      
      // console.log(('Response status:', response.status);
      // console.log(('Response headers:', response.headers);
      
      if (response.status === 200) {
        const data = await response.json();
        
        // Store user credentials and session info
        await storage.setItem('email', email);
        await storage.setItem('password', password);
        await storage.setItem('users_id', data.users_id.toString());
        
        // Route students to StudentWelcomeScreen, others to regular Welcome screen
        if (userType === 'student') {
          navigation.replace('StudentWelcome', {
            firstname: data.firstname,
            lastname: data.lastname,
            email: data.email,
            users_id: data.users_id,
            userType: 'student',
          });
        } else {
          navigation.replace('Welcome', {
            firstname: data.firstname,
            lastname: data.lastname,
            email: data.email,
            users_id: data.users_id,
            userType: userType,
          });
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
            // Route students to StudentWelcomeScreen, others to regular Welcome screen
            if (userType === 'student') {
              navigation.replace('StudentWelcome', {
                firstname: data.firstname,
                lastname: data.lastname,
                email: data.email,
                users_id: data.users_id,
                userType: 'student',
              });
            } else {
              navigation.replace('Welcome', {
                firstname: data.firstname,
                lastname: data.lastname,
                email: data.email,
                users_id: data.users_id,
                userType: userType,
              });
            }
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
          correctAnswer: data.answer,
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

  return (
    <ActivityTracker excludeFromTracking={true}>
      <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
      <View style={styles.wrapper}>
        <ImageBackground source={require('./assets/background-image.jpg')} style={styles.background} imageStyle={{ opacity: 0 }}>
          
          {/* Animated Background Elements */}
          <Animated.View style={[styles.floatingElement1, { transform: [{ translateY: floatingAnim1 }] }]}>
            <MaterialIcons name="school" size={40} color="rgba(122, 193, 67, 0.4)" />
          </Animated.View>
          
          <Animated.View style={[styles.floatingElement2, { transform: [{ translateY: floatingAnim2 }] }]}>
            <MaterialIcons name="science" size={35} color="rgba(245, 130, 32, 0.4)" />
          </Animated.View>
          
          <Animated.View style={[styles.floatingElement3, { transform: [{ translateY: floatingAnim3 }] }]}>
            <MaterialIcons name="psychology" size={45} color="rgba(8, 145, 178, 0.4)" />
          </Animated.View>

          <Animated.View style={[styles.floatingElement4, { transform: [{ translateY: floatingAnim4 }] }]}>
            <MaterialIcons name="calculate" size={38} color="rgba(122, 193, 67, 0.3)" />
          </Animated.View>

          <Animated.View style={[styles.floatingElement5, { transform: [{ translateY: floatingAnim5 }] }]}>
            <MaterialIcons name="biotech" size={32} color="rgba(8, 145, 178, 0.3)" />
          </Animated.View>

          <Animated.View style={[styles.floatingElement6, { transform: [{ translateY: floatingAnim6 }] }]}>
            <MaterialIcons name="sports-esports" size={36} color="rgba(122, 193, 67, 0.35)" />
          </Animated.View>
          
          <Animated.View style={[styles.rotatingElement, { transform: [{ rotate: spin }] }]}>
            <MaterialIcons name="settings" size={30} color="rgba(122, 193, 67, 0.3)" />
          </Animated.View>

          <Animated.View style={[styles.rotatingElement2, { transform: [{ rotate: spin2 }] }]}>
            <MaterialIcons name="engineering" size={28} color="rgba(245, 130, 32, 0.3)" />
          </Animated.View>
          
          <Animated.View style={[styles.pulsingElement, { transform: [{ scale: pulseAnim }], opacity: fadeAnim }]}>
            <MaterialIcons name="lightbulb" size={25} color="rgba(245, 130, 32, 0.5)" />
          </Animated.View>

          <KeyboardAvoidingView style={styles.container} behavior="padding">
            <LinearGradient colors={['#0f172a', '#1e293b', '#334155', '#475569']} style={styles.gradientBackground}>
              <Image source={require('./assets/insta-profile.jpg')} style={styles.profilePic} resizeMode="cover" />
              <Text style={styles.mindText}>
                        SJIC<Text style={styles.labText}>lab</Text>
                      </Text>
              <Text style={styles.tagline}>Empowering Young Innovators in STEM</Text>
              <MaterialIcons name="psychology" size={58} color={BRAND_ORANGE} style={{ marginBottom: 10 }} />
              
              
              
              <Text style={styles.description}>
                Unlock your potential with SJIC Lab! Join a vibrant community dedicated to nurturing creativity,
                critical thinking, and problem-solving skills for the next generation of STEM leaders.
              </Text>
              <View style={styles.inputContainer}>
                <TouchableOpacity
                  style={[
                    styles.inputWrapper,
                    emailError && styles.inputWrapperError,
                    { transform: [{ translateX: emailShakeAnim }] }
                  ]}
                  activeOpacity={1}
                  onPress={() => {
                    if (emailInputRef.current) {
                      emailInputRef.current.focus();
                    }
                  }}
                >
                  <Ionicons name="mail-outline" size={24} color={emailError ? '#FF4444' : BRAND_ORANGE} style={styles.icon} />
                  <WebCompatibleTextInput
                    ref={emailInputRef}
                    placeholder="Email"
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (emailError) setEmailError(false); // Clear error when user types
                    }}
                    style={styles.input}
                    placeholderTextColor={emailError ? '#FF4444' : BRAND_ORANGE}
                    autoComplete={Platform.OS === 'web' ? 'email' : 'off'}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.inputWrapper,
                    passwordError && styles.inputWrapperError,
                    { transform: [{ translateX: passwordShakeAnim }] }
                  ]}
                  activeOpacity={1}
                  onPress={() => {
                    if (passwordInputRef.current) {
                      passwordInputRef.current.focus();
                    }
                  }}
                >
                  <Ionicons name="lock-closed-outline" size={24} color={passwordError ? '#FF4444' : BRAND_ORANGE} style={styles.icon} />
                  <WebCompatibleTextInput
                    ref={passwordInputRef}
                    placeholder="Password"
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      if (passwordError) setPasswordError(false); // Clear error when user types
                    }}
                    style={styles.input}
                    secureTextEntry
                    placeholderTextColor={passwordError ? '#FF4444' : BRAND_ORANGE}
                    autoComplete={Platform.OS === 'web' ? 'current-password' : 'off'}
                    autoCapitalize="none"
                  />
                </TouchableOpacity>
                
                {/* User Type Radio Buttons */}
                <Animated.View style={[
                  styles.userTypeContainer,
                  userTypeError && styles.userTypeContainerError,
                  { transform: [{ translateX: userTypeShakeAnim }] }
                ]}>
                  <Text style={[styles.userTypeLabel, userTypeError && styles.userTypeLabelError]}>Login as:</Text>
                  <View style={styles.radioButtonContainer}>
                    {showStudentAccess && (
                      <TouchableOpacity 
                        style={styles.radioButtonRow} 
                        onPress={() => {
                          setUserType('student');
                          if (userTypeError) setUserTypeError(false); // Clear error when user selects
                        }}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.radioCircle, userTypeError && styles.radioCircleError]}>
                          {userType === 'student' && <View style={styles.selectedRb} />}
                        </View>
                        <Text style={[styles.radioText, userTypeError && styles.radioTextError]}>Student</Text>
                      </TouchableOpacity>
                    )}
                    
                    <TouchableOpacity 
                      style={styles.radioButtonRow} 
                      onPress={() => {
                        setUserType('staff');
                        if (userTypeError) setUserTypeError(false); // Clear error when user selects
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.radioCircle, userTypeError && styles.radioCircleError]}>
                        {userType === 'staff' && <View style={styles.selectedRb} />}
                      </View>
                      <Text style={[styles.radioText, userTypeError && styles.radioTextError]}>Staff</Text>
                    </TouchableOpacity>
                    
                    {showPlayerAccess && (
                      <TouchableOpacity 
                        style={styles.radioButtonRow} 
                        onPress={() => {
                          setUserType('player');
                          if (userTypeError) setUserTypeError(false); // Clear error when user selects
                        }}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.radioCircle, userTypeError && styles.radioCircleError]}>
                          {userType === 'player' && <View style={styles.selectedRb} />}
                        </View>
                        <Text style={[styles.radioText, userTypeError && styles.radioTextError]}>Player</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </Animated.View>
              </View>
              <View style={styles.buttonContainer}>
                <TouchableOpacity 
                  onPress={() => {
                    // console.log(('Login button pressed');
                    handleLogin();
                  }} 
                  style={[
                    styles.orangeButton,
                    Platform.OS === 'web' && { cursor: 'pointer' }
                  ]} 
                  activeOpacity={0.7}
                  disabled={loading}
                >
                  <View style={styles.buttonContent}>
                    <MaterialIcons name="login" size={20} color="#fff" style={styles.buttonIcon} />
                    <Text style={styles.buttonText}>Login</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSignUp} style={styles.greenButton} activeOpacity={0.7}>
                  <View style={styles.buttonContent}>
                    <MaterialIcons name="person-add" size={20} color="#fff" style={styles.buttonIcon} />
                    <Text style={styles.buttonText}>Register</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => navigation.navigate('Home')} style={styles.tealButton} activeOpacity={0.7}>
                  <View style={styles.buttonContent}>
                    <Ionicons name="home" size={20} color="#fff" style={styles.buttonIcon} />
                    <Text style={styles.buttonText}>Home</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={handlePasswordReset} style={styles.resetButton} activeOpacity={0.7}>
                  <View style={styles.buttonContent}>
                    <MaterialIcons name="lock-reset" size={16} color={BRAND_GREEN} style={styles.resetButtonIcon} />
                    <Text style={styles.resetButtonText}>Forgot Password?</Text>
                  </View>
                </TouchableOpacity>
                
                {/* <TouchableOpacity onPress={handleUserRegistration} style={styles.userRegistrationLink}>
                  <Text style={styles.userRegistrationText}>
                    Students and Players can visit our website for registration
                  </Text>
                </TouchableOpacity> */}
              </View>
            </LinearGradient>
          </KeyboardAvoidingView>
        </ImageBackground>
      </View>
    </TouchableWithoutFeedback>
    </ActivityTracker>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  background: {
    flex: 1,
    resizeMode: 'cover',
    justifyContent: 'center',
    backgroundColor: '#f4f6fb', // match HomeScreen
  },
  container: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center',
    // Web-specific styling for better layout
    ...(Platform.OS === 'web' && {
      minHeight: '100vh',
      width: '100%',
      maxWidth: '100vw',
      overflow: 'hidden',
    }),
  },
  gradientBackground: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: Platform.OS === 'web' ? 60 : 20,
    paddingVertical: 40,
    backgroundColor: 'transparent', // ensure no overlay
    // Web-specific styling for better UX
    ...(Platform.OS === 'web' && {
      minHeight: '100vh',
      paddingVertical: 60,
    }),
  },
  appName: {
    fontSize: Platform.OS === 'web' ? 48 : 40,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 1.5,
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 6,
    textAlign: 'center',
    ...(Platform.OS === 'web' && {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
  },
  tagline: {
    fontSize: 18,
    color: '#FFFFFF',
    marginBottom: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  mindText: {
    fontSize: Platform.OS === 'web' ? 48 : 40,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 1.5,
    marginTop: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 6,
    textAlign: 'center',
    ...(Platform.OS === 'web' && {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
  },
  labText: {
    color: '#f58220',
    fontWeight: '700',
    fontSize: 40,
    textShadowColor: 'rgba(245, 130, 32, 0.3)',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 6,
  },
  profilePic: {
    width: 72,
    height: 72,
    borderRadius: 36,
    marginBottom: 10,
    borderWidth: 3,
    borderColor: '#7ac143',
    backgroundColor: '#fff',
    elevation: 8,
    shadowColor: '#7ac143',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  description: {
    fontSize: Platform.OS === 'web' ? 16 : 15,
    color: '#FFFFFF',
    textAlign: 'center',
    paddingHorizontal: Platform.OS === 'web' ? 20 : 10,
    fontWeight: '600',
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
    maxWidth: Platform.OS === 'web' ? 600 : undefined,
    lineHeight: Platform.OS === 'web' ? 22 : undefined,
    ...(Platform.OS === 'web' && {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
  },
  inputContainer: { 
    width: Platform.OS === 'web' ? '100%' : '100%',
    maxWidth: Platform.OS === 'web' ? 400 : undefined,
    marginBottom: 10,
    alignSelf: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: Platform.OS === 'web' ? 15 : 10,
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    // Enhanced web styling
    ...(Platform.OS === 'web' && {
      cursor: 'text',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      WebkitTapHighlightColor: 'transparent',
      pointerEvents: 'box-none',
      transition: 'all 0.2s ease',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
      ':hover': {
        backgroundColor: 'rgba(255, 255, 255, 0.35)',
        borderColor: 'rgba(255, 255, 255, 0.5)',
      },
    }),
  },
  inputWrapperError: {
    borderColor: '#FF4444',
    borderWidth: 2,
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
  },
  icon: { 
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: Platform.OS === 'web' ? 18 : 16,
    color: '#FFFFFF',
    fontWeight: '600',
    // Enhanced web styling for professional look
    ...(Platform.OS === 'web' && {
      outline: 'none',
      border: 'none',
      backgroundColor: 'transparent',
      WebkitAppearance: 'none',
      WebkitTapHighlightColor: 'transparent',
      cursor: 'text',
      pointerEvents: 'auto',
      touchAction: 'manipulation',
      userSelect: 'text',
      WebkitUserSelect: 'text',
      zIndex: 10,
      position: 'relative',
      lineHeight: '24px',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
  },
  userTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    paddingVertical: 10,
    paddingHorizontal: 5,
    maxWidth: Platform.OS === 'web' ? 600 : undefined,
    minWidth: Platform.OS === 'web' ? 400 : undefined,
    alignSelf: Platform.OS === 'web' ? 'center' : 'stretch',
    width: Platform.OS === 'web' ? '60%' : '100%',
  },
  userTypeContainerError: {
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FF4444',
  },
  userTypeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginRight: 15,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  userTypeLabelError: {
    color: '#FF4444',
  },
  radioButtonContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  customRadioRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
    marginBottom: 10,
    gap: 30,
  },
  radioButtonRow: { flexDirection: 'row', alignItems: 'center' },
  radioCircle: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  radioCircleError: {
    borderColor: '#FF4444',
    backgroundColor: 'rgba(255, 68, 68, 0.2)',
  },
  selectedRb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#FF6633',
  },
  radioText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  radioTextError: {
    color: '#FF4444',
  },
  buttonContainer: {
    width: Platform.OS === 'web' ? '60%' : '100%',
    maxWidth: Platform.OS === 'web' ? 600 : undefined,
    minWidth: Platform.OS === 'web' ? 400 : undefined,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
    alignSelf: 'center',
  },
  greenButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    width: Platform.OS === 'web' ? '100%' : '85%',
    maxWidth: Platform.OS === 'web' ? 400 : undefined,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  orangeButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    width: Platform.OS === 'web' ? '100%' : '85%',
    maxWidth: Platform.OS === 'web' ? 400 : undefined,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 17,
    letterSpacing: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  buttonOutline: {
    backgroundColor: '#fff',
    borderColor: '#7ac143',          // changed from BRAND_ORANGE
    borderWidth: 2,
    paddingVertical: 15,
    borderRadius: 16,
    width: Platform.OS === 'web' ? '100%' : '85%',
    maxWidth: Platform.OS === 'web' ? 400 : undefined,
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#7ac143',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
    borderBottomWidth: 4,
    borderBottomColor: '#5a9032',
  },
  tealButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    width: Platform.OS === 'web' ? '100%' : '85%',
    maxWidth: Platform.OS === 'web' ? 400 : undefined,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  buttonOutlineText: {
    color: '#7ac143',
    fontWeight: '700',
    fontSize: 20,
    letterSpacing: 1,
    textShadowColor: 'rgba(122, 193, 67, 0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  resetButton: { 
    marginTop: 10, 
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  resetButtonText: {
    color: BRAND_GREEN,
    fontSize: 16,
    textDecorationLine: 'underline',
    fontWeight: '600',
    textShadowColor: 'rgba(122, 193, 67, 0.1)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  staffLoginIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(122, 193, 67, 0.1)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.3)',
  },
  staffLoginText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#8B4513',
    marginLeft: 8,
    textShadowColor: 'rgba(139, 69, 19, 0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  userRegistrationLink: {
    alignItems: 'center',
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  userRegistrationText: {
    fontSize: 12,
    color: '#0891b2',
    textAlign: 'center',
    fontStyle: 'italic',
    textDecorationLine: 'underline',
    color: '#8B4513',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonIcon: {
    marginRight: 8,
  },
  resetButtonIcon: {
    marginRight: 4,
  },
  // Animated background elements
  floatingElement1: {
    position: 'absolute',
    top: 80,
    left: 15,
    zIndex: 1,
  },
  floatingElement2: {
    position: 'absolute',
    top: 160,
    right: 25,
    zIndex: 1,
  },
  floatingElement3: {
    position: 'absolute',
    bottom: 180,
    left: 10,
    zIndex: 1,
  },
  floatingElement4: {
    position: 'absolute',
    top: 250,
    left: '45%',
    zIndex: 1,
  },
  floatingElement5: {
    position: 'absolute',
    bottom: 300,
    right: 15,
    zIndex: 1,
  },
  floatingElement6: {
    position: 'absolute',
    top: 140,
    left: '70%',
    zIndex: 1,
  },
  rotatingElement: {
    position: 'absolute',
    bottom: 120,
    right: 25,
    zIndex: 1,
  },
  rotatingElement2: {
    position: 'absolute',
    top: 350,
    left: 25,
    zIndex: 1,
  },
  pulsingElement: {
    position: 'absolute',
    top: 420,
    right: 35,
    zIndex: 1,
  },
});
