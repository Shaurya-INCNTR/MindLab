import 'react-native-get-random-values';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Animated, Linking, Platform } from 'react-native';
import { NavigationContainer, getPathFromState as defaultGetPathFromState, getStateFromPath as defaultGetStateFromPath } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import inactivityManager from './utils/InactivityManager';
import { useMaintenanceCheck } from './hooks/useMaintenanceCheck';
import { useGlobalArrowKeyScroll } from './hooks/useGlobalArrowKeyScroll';
import WebCompatibleAlert from './components/WebCompatibleAlert';
import GlobalTopBar from './components/GlobalTopBar';

import LoginScreen from './screens/LoginScreen';
import HomeScreen from './screens/HomeScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import StudentWelcomeScreen from './screens/StudentWelcomeScreen';
import BuyGiftCardScreen from './screens/BuyGiftCardScreen';
import GiftCardHistoryScreen from './screens/GiftCardHistoryScreen';
import ProfileScreen from './screens/ProfileScreen';
import WhatWeDoScreen from './screens/WhatWeDoScreen';
import WebViewScreen from './screens/WebViewScreen';
import RegisterStaffScreen from './screens/RegisterStaffScreen';
import ErrorScreen from './screens/ErrorScreen';
import AccountActivationScreen from './screens/AccountActivationScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import TournamentManagementScreen from './screens/TournamentManagementScreen';
import TournamentListScreen from './screens/TournamentListScreen';
import TournamentDetailScreen from './screens/TournamentDetailScreen';
import PublicTournamentListScreen from './screens/PublicTournamentListScreen';
import ParentTournamentListScreen from './screens/ParentTournamentListScreen';
import PublicTournamentDetailScreen from './screens/PublicTournamentDetailScreen';
import TournamentRegistrationScreen from './screens/TournamentRegistrationScreen';
import PlayerDatabaseScreen from './screens/PlayerDatabaseScreen';
import PlayerDetailScreen from './screens/PlayerDetailScreen';
import StudentDatabaseScreen from './screens/StudentDatabaseScreen';
import StudentDetailScreen from './screens/StudentDetailScreen';
import JotFormViewScreen from './screens/JotFormViewScreen';
import ComingSoonScreen from './screens/ComingSoonScreen';
import SystemSettingsScreen from './screens/SystemSettingsScreen';
import RegisterParticipantScreen from './screens/RegisterParticipantScreen';
import TournamentStatsScreen from './screens/TournamentStatsScreen';
import TournamentParticipantsScreen from './screens/TournamentParticipantsScreen';
import EditTournamentScreen from './screens/EditTournamentScreen';
import PendingPaymentsScreen from './screens/PendingPaymentsScreen';
import PaymentManagementScreen from './screens/PaymentManagementScreen';
import PendingDeletionsScreen from './screens/PendingDeletionsScreen';
import TutoringManagementScreen from './screens/TutoringManagementScreen';
import BrowsePrivateLessonsScreen from './screens/BrowsePrivateLessonsScreen';
import PrivateLessonDetailScreen from './screens/PrivateLessonDetailScreen';
import AdminLessonDetailScreen from './screens/AdminLessonDetailScreen';
import StaffAdminDashboard from './screens/StaffAdminDashboard';
import InstructorManagement from './screens/InstructorManagement';
import InstructorHubScreen from './screens/InstructorHubScreen';
import InstructorDetailScreen from './screens/InstructorDetailScreen';
import CreateInstructorScreen from './screens/CreateInstructorScreen_Simple';
import LessonTypeManagement from './screens/LessonTypeManagement';
import PackageManagement from './screens/PackageManagement';
import LessonChangesScreen from './screens/LessonChangesScreen';
import BookingManagementScreen from './screens/BookingManagementScreen';
import SpecialtyManagement from './screens/SpecialtyManagement';
import AvailabilityManagement from './screens/AvailabilityManagementScreen';
// Group Lessons (Phase 1) — entirely new, isolated screens; never reused by Private Lessons
import GroupSeasonManagementScreen from './screens/GroupSeasonManagementScreen';
import GroupClassCatalogScreen from './screens/GroupClassCatalogScreen';
import GroupClassRosterScreen from './screens/GroupClassRosterScreen';
import GroupClassSessionsScreen from './screens/GroupClassSessionsScreen';
import BrowseGroupLessonsScreen from './screens/BrowseGroupLessonsScreen';
import GroupClassDetailScreen from './screens/GroupClassDetailScreen';
import GroupEnrollmentScreen from './screens/GroupEnrollmentScreen';
import GroupPaymentScreen from './screens/GroupPaymentScreen';
import MyGroupEnrollmentsScreen from './screens/MyGroupEnrollmentsScreen';
import AdminGroupEnrollmentScreen from './screens/AdminGroupEnrollmentScreen';
// Summer Camps — entirely new, isolated screens; never reused by Private Lessons or Group Lessons
import CampCatalogScreen from './screens/CampCatalogScreen';
import CampAdminDetailScreen from './screens/CampAdminDetailScreen';
import BrowseCampsScreen from './screens/BrowseCampsScreen';
import CampDetailScreen from './screens/CampDetailScreen';
import CampEnrollmentScreen from './screens/CampEnrollmentScreen';
import CampPaymentScreen from './screens/CampPaymentScreen';
import MyCampEnrollmentsScreen from './screens/MyCampEnrollmentsScreen';
import InstructorBookingsScreen from './screens/InstructorBookingsScreen';
import ManageUsersScreen from './screens/ManageUsersScreen';
import PaymentScreen from './screens/PaymentScreen';
import MyEnrollmentsScreen from './screens/MyEnrollmentsScreen';
import InstructorSelectionScreen from './screens/InstructorSelectionScreen';
import DateTimeSelectionScreen from './screens/DateTimeSelectionScreen';
import StudentSelectionScreen from './screens/StudentSelectionScreen';
import LessonPackageSelectionScreen from './screens/LessonPackageSelectionScreen';
import AdminStudentRegistration from './screens/AdminStudentRegistration';
import CartScreen from './screens/CartScreen';
import InstructorClassesOverview from './screens/InstructorClassesOverview';
import InstructorClassesDetail from './screens/InstructorClassesDetail';
import PrivateLessonsScreen from './screens/PrivateLessonsScreen';
import AdminPaymentScreen from './screens/AdminPaymentScreen';
import PaymentInvoiceScreen from './screens/PaymentInvoiceScreen';
import AllPaymentInvoicesScreen from './screens/AllPaymentInvoicesScreen';
import PackageFirstBookingScreen from './screens/PackageFirstBookingScreen';
import InstructorAssignmentScreen from './screens/InstructorAssignmentScreen';
import ManageDependentsScreen from './screens/ManageDependentsScreen';
import CurriculumManagementScreen from './screens/CurriculumManagementScreen';
import MyStudentsScreen from './screens/MyStudentsScreen';
import MyProgressScreen from './screens/MyProgressScreen';
import RequireAuth from './components/RequireAuth';

const Stack = createNativeStackNavigator();

// Parent/student self-serve screens previously trusted whatever identity
// arrived in route.params (or the URL query string), so pasting their URL
// rendered full account content with no login at all. Gate them behind a
// real backend-verified session, same as Profile already needed (it's
// shared with staff, so any authenticated user is allowed there).
const GuardedStudentWelcomeScreen = RequireAuth(StudentWelcomeScreen, ['parent', 'student']);
const GuardedProfileScreen = RequireAuth(ProfileScreen);
const GuardedMyEnrollmentsScreen = RequireAuth(MyEnrollmentsScreen, ['parent', 'student']);
const GuardedMyProgressScreen = RequireAuth(MyProgressScreen, ['parent', 'student']);
const GuardedManageDependentsScreen = RequireAuth(ManageDependentsScreen, ['parent', 'student']);
const GuardedMyGroupEnrollmentsScreen = RequireAuth(MyGroupEnrollmentsScreen, ['parent', 'student']);
const GuardedGiftCardHistoryScreen = RequireAuth(GiftCardHistoryScreen, ['parent', 'student']);
const GuardedBuyGiftCardScreen = RequireAuth(BuyGiftCardScreen, ['parent', 'student']);
const GuardedBrowsePrivateLessonsScreen = RequireAuth(BrowsePrivateLessonsScreen, ['parent', 'student']);
const GuardedBrowseGroupLessonsScreen = RequireAuth(BrowseGroupLessonsScreen, ['parent', 'student']);
const GuardedGroupEnrollmentScreen = RequireAuth(GroupEnrollmentScreen, ['parent', 'student']);
const GuardedGroupPaymentScreen = RequireAuth(GroupPaymentScreen, ['parent', 'student']);
const GuardedBrowseCampsScreen = RequireAuth(BrowseCampsScreen, ['parent', 'student']);
const GuardedCampEnrollmentScreen = RequireAuth(CampEnrollmentScreen, ['parent', 'student']);
const GuardedCampPaymentScreen = RequireAuth(CampPaymentScreen, ['parent', 'student']);
const GuardedMyCampEnrollmentsScreen = RequireAuth(MyCampEnrollmentsScreen, ['parent', 'student']);
const GuardedTournamentRegistrationScreen = RequireAuth(TournamentRegistrationScreen, ['parent', 'student']);

// Staff/admin screens previously had a linking config entry but no session check at
// all — pasting the URL rendered the full admin UI for anyone, logged in or not.
// 'staff' is the only Users.user_type value staff/admin/instructor accounts carry
// (see /session/me); finer-grained admin-vs-instructor checks already happen
// server-side per endpoint (Users.admin_user), so this frontend gate just closes
// the "zero login required" hole, matching STAFF_FACING_SCREENS below.
const GuardedSystemSettingsScreen = RequireAuth(SystemSettingsScreen, ['staff']);
const GuardedStaffAdminDashboard = RequireAuth(StaffAdminDashboard, ['staff']);
const GuardedAdminStudentRegistration = RequireAuth(AdminStudentRegistration, ['staff']);
const GuardedInstructorHubScreen = RequireAuth(InstructorHubScreen, ['staff']);
const GuardedInstructorManagement = RequireAuth(InstructorManagement, ['staff']);
const GuardedLessonTypeManagement = RequireAuth(LessonTypeManagement, ['staff']);
const GuardedPackageManagement = RequireAuth(PackageManagement, ['staff']);
const GuardedBookingManagementScreen = RequireAuth(BookingManagementScreen, ['staff']);
const GuardedCurriculumManagementScreen = RequireAuth(CurriculumManagementScreen, ['staff']);
const GuardedMyStudentsScreen = RequireAuth(MyStudentsScreen, ['staff']);
const GuardedSpecialtyManagement = RequireAuth(SpecialtyManagement, ['staff']);
const GuardedAvailabilityManagement = RequireAuth(AvailabilityManagement, ['staff']);
const GuardedGroupSeasonManagementScreen = RequireAuth(GroupSeasonManagementScreen, ['staff']);
const GuardedGroupClassCatalogScreen = RequireAuth(GroupClassCatalogScreen, ['staff']);
const GuardedGroupClassRosterScreen = RequireAuth(GroupClassRosterScreen, ['staff']);
const GuardedGroupClassSessionsScreen = RequireAuth(GroupClassSessionsScreen, ['staff']);
const GuardedAdminGroupEnrollmentScreen = RequireAuth(AdminGroupEnrollmentScreen, ['staff']);
const GuardedCampCatalogScreen = RequireAuth(CampCatalogScreen, ['staff']);
const GuardedCampAdminDetailScreen = RequireAuth(CampAdminDetailScreen, ['staff']);
const GuardedManageUsersScreen = RequireAuth(ManageUsersScreen, ['staff']);
const GuardedPendingDeletionsScreen = RequireAuth(PendingDeletionsScreen, ['staff']);
const GuardedTutoringManagementScreen = RequireAuth(TutoringManagementScreen, ['staff']);
const GuardedLessonChangesScreen = RequireAuth(LessonChangesScreen, ['staff']);
const GuardedInstructorClassesOverview = RequireAuth(InstructorClassesOverview, ['staff']);
const GuardedInstructorClassesDetail = RequireAuth(InstructorClassesDetail, ['staff']);
const GuardedTournamentManagementScreen = RequireAuth(TournamentManagementScreen, ['staff']);
const GuardedTournamentListScreen = RequireAuth(TournamentListScreen, ['staff']);
const GuardedPlayerDatabaseScreen = RequireAuth(PlayerDatabaseScreen, ['staff']);
const GuardedStudentDatabaseScreen = RequireAuth(StudentDatabaseScreen, ['staff']);

// Staff/admin screens with a linking config entry. On a full page refresh or direct
// URL load of one of these, React Navigation's default getStateFromPath prepends the
// public Home screen as the "back" target (since Home is initialRouteName and these
// screens aren't it) — see the getStateFromPath override below.
const STAFF_FACING_SCREENS = new Set([
  'StaffAdminDashboard', 'AdminStudentRegistration', 'TournamentManagement',
  'PlayerDatabase', 'StudentDatabase', 'InstructorManagement', 'InstructorList',
  'LessonTypeManagement', 'PackageManagement', 'BookingManagement',
  'CurriculumManagement', 'SpecialtyManagement', 'AvailabilityManagement',
  'GroupSeasonManagement', 'GroupClassCatalog', 'GroupClassRoster',
  'GroupClassSessions', 'AdminGroupEnrollment', 'ManageUsers', 'SystemSettings',
  'AdminClosureDays', 'PendingDeletions', 'TutoringManagement', 'LessonChanges',
  'InstructorClassesOverview', 'InstructorClassesDetail', 'CampCatalog',
  'CampAdminDetail',
]);

const linking = {
  prefixes: ['/'],
  config: {
    initialRouteName: 'Home',
    screens: {
      // Public / landing
      Home: '',
      Login: 'login',
      Welcome: 'welcome',
      StudentWelcome: 'student-welcome',
      WhatWeDo: 'what-we-do',
      PrivateLessons: 'private-lessons',
      AccountActivation: 'account-activation',
      RegisterStaff: 'register-staff',
      ComingSoon: 'coming-soon',
      Error: 'error',

      // User self-serve
      Profile: 'profile',
      MyEnrollments: 'my-enrollments',
      MyStudents: 'my-students',
      MyProgress: 'my-progress',
      ManageDependents: 'manage-dependents',
      BrowsePrivateLessons: 'browse-private-lessons',
      BuyGiftCard: 'gift-cards/buy',
      GiftCardHistory: 'gift-cards/history',

      // Public lists
      TournamentList: 'tournaments',
      PublicTournamentList: 'public-tournaments',
      ParentTournamentList: 'my-tournaments',

      // Admin dashboards / list views
      StaffAdminDashboard: 'staff-admin',
      AdminStudentRegistration: 'admin-student-registration',
      TournamentManagement: 'tournament-management',
      PlayerDatabase: 'players',
      StudentDatabase: 'students',
      InstructorManagement: 'instructor-management',
      InstructorList: 'instructor-management/list',
      LessonTypeManagement: 'lesson-type-management',
      PackageManagement: 'package-management',
      BookingManagement: 'booking-management',
      CurriculumManagement: 'curriculum-management',
      SpecialtyManagement: 'specialty-management',
      AvailabilityManagement: 'availability-management',
      GroupSeasonManagement: 'group-lessons/seasons',
      GroupClassCatalog: 'group-lessons/classes',
      GroupClassRoster: 'group-lessons/classes/:classId/roster',
      GroupClassSessions: 'group-lessons/classes/:classId/sessions',
      BrowseGroupLessons: 'group-lessons/browse',
      GroupClassDetail: 'group-lessons/browse/:classId',
      GroupEnrollment: 'group-lessons/browse/:classId/enroll',
      GroupPayment: 'group-lessons/browse/:classId/payment',
      MyGroupLessons: 'group-lessons/my-enrollments',
      AdminGroupEnrollment: 'group-lessons/classes/:classId/enroll-student',
      CampCatalog: 'summer-camps/catalog',
      BrowseCamps: 'summer-camps/browse',
      CampDetail: 'summer-camps/browse/:campId',
      CampEnrollment: 'summer-camps/browse/:campId/enroll',
      CampPayment: 'summer-camps/browse/:campId/payment',
      MyCampEnrollments: 'summer-camps/my-enrollments',
      ManageUsers: 'manage-users',
      SystemSettings: 'system-settings',
      AdminClosureDays: 'admin-closure-days',
      PendingDeletions: 'pending-deletions',
      TutoringManagement: 'tutoring-management',
      LessonChanges: 'lesson-changes',
      InstructorClassesOverview: 'instructor-classes',
      InstructorClassesDetail: {
        path: 'instructor-classes/:instructorId',
        parse: { instructorId: (v) => parseInt(v, 10) },
        stringify: { instructorId: (v) => String(v) },
      },

      // NOTE: Flow & detail screens (Payment, Cart, *Detail, DateTimeSelection,
      // InstructorSelection, LessonPackageSelection, StudentSelection,
      // PackageFirstBooking, InstructorAssignment, AdminPayment,
      // RegisterParticipant, EditTournament, PaymentManagement, PendingPayments,
      // TournamentStats, TournamentParticipants, JotFormView, WebView, etc.)
      // are intentionally NOT in the linking config — they rely on in-memory
      // route.params (cart, selected booking, etc.) and would crash on refresh.
      // Without a URL entry, navigating to them keeps the previous list URL,
      // and a refresh lands safely on that list instead.
    },
  },
  // The Welcome and ForgotPassword screens receive identity / security-question
  // data as route.params straight out of Login, and the default path builder
  // serializes all of route.params onto the URL as a query string when the
  // screen has no declared linking path — leaking that data into the URL bar
  // and browser history. Strip those keys here; WelcomeScreen already falls
  // back to AsyncStorage (populated on first mount) when route.params has no
  // firstname, and ForgotPasswordScreen is only ever reached via in-app
  // navigation (never a direct URL load), so stripping its query string is safe.
  getPathFromState(state, options) {
    const path = defaultGetPathFromState(state, options);
    const STRIP_KEYS_BY_PREFIX = {
      '/welcome': ['firstname', 'lastname', 'email', 'users_id', 'userType'],
      '/ForgotPassword': ['email', 'question'],
    };
    const prefix = Object.keys(STRIP_KEYS_BY_PREFIX).find((p) => path.startsWith(p));
    if (!prefix) {
      return path;
    }
    const [base, query] = path.split('?');
    if (!query) {
      return path;
    }
    const params = new URLSearchParams(query);
    STRIP_KEYS_BY_PREFIX[prefix].forEach((key) => params.delete(key));
    const remaining = params.toString();
    return remaining ? `${base}?${remaining}` : base;
  },
  // On a full page refresh / direct URL load of a staff/admin screen, the default
  // reconstruction is [Home, <screen>] (Home is initialRouteName). For a logged-in
  // user that "back" target should be their dashboard (Welcome), not the public
  // landing page — landing on Home there reads as "I got logged out". WelcomeScreen
  // already falls back to AsyncStorage for identity when route.params is empty, so
  // navigating there with no params is safe.
  getStateFromPath(path, options) {
    const state = defaultGetStateFromPath(path, options);
    if (!state || Platform.OS !== 'web') {
      return state;
    }
    if (state.routes.length === 2 && state.routes[0].name === 'Home' && STAFF_FACING_SCREENS.has(state.routes[1].name)) {
      if (localStorage.getItem('authToken')) {
        return { ...state, routes: [{ name: 'Welcome' }, state.routes[1]] };
      }
    }
    return state;
  },
};

export default function App() {
  const navigationRef = useRef();
  useGlobalArrowKeyScroll();
  const {
    isMaintenanceMode, 
    message, 
    redirectUrl, 
    loading, 
    retryCheck,
    forceUpdateRequired,
    forceUpdateMessage,
    storeUrl,
    currentVersion,
    minimumVersion
  } = useMaintenanceCheck();
  
  // Animation for the gear icon
  const spinValue = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    if (isMaintenanceMode || forceUpdateRequired) {
      // Start rotation animation when in maintenance mode or force update required
      const spinAnimation = Animated.loop(
        Animated.timing(spinValue, {
          toValue: 1,
          duration: 3000, // 3 seconds for full rotation
          useNativeDriver: true,
        })
      );
      spinAnimation.start();
      
      return () => spinAnimation.stop();
    }
  }, [isMaintenanceMode, forceUpdateRequired, spinValue]);
  
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });
  
  //console.log('App render - Maintenance state:', { isMaintenanceMode, message, redirectUrl, loading });

 // console.log('App: Showing normal app');

  useEffect(() => {
    // Initialize inactivity manager when app starts
    const handleInactivityTimeout = async () => {
      try {
        //console.log('App: Inactivity timeout triggered');
        
        // Show timeout alert and redirect to login
        WebCompatibleAlert.alert(
          'Session Expired',
          'You have been logged out due to inactivity. Please log in again.',
          [
            {
              text: 'OK',
              onPress: () => {
                // Use setTimeout to defer navigation and avoid React update scheduling conflicts
                setTimeout(() => {
                  if (navigationRef.current) {
                    navigationRef.current.reset({
                      index: 0,
                      routes: [{ name: 'Login' }],
                    });
                  }
                }, 100); // Small delay to ensure Alert is fully processed
              }
            }
          ],
          { cancelable: false }
        );
      } catch (error) {
        console.error('Error handling inactivity timeout:', error);
        // Navigate to login anyway as fallback with delay
        setTimeout(() => {
          if (navigationRef.current) {
            navigationRef.current.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          }
        }, 100);
      }
    };

    // Initialize the inactivity manager
    inactivityManager.init(handleInactivityTimeout);

    // Cleanup on unmount
    return () => {
      inactivityManager.destroy();
    };
  }, []);
  
  // If force update is required, show update screen
  if (forceUpdateRequired) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000000', justifyContent: 'center', alignItems: 'center', padding: 30 }}>
        <View style={{ alignItems: 'center', maxWidth: 350, width: '100%' }}>
          {/* Icon Section */}
          <View style={{ 
            width: 100, 
            height: 100, 
            borderRadius: 50, 
            backgroundColor: '#FFFFFF', 
            justifyContent: 'center', 
            alignItems: 'center', 
            marginBottom: 30,
            elevation: 8,
            shadowColor: '#FFFFFF',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8
          }}>
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Text style={{ fontSize: 48, color: '#000000' }}>📱</Text>
            </Animated.View>
          </View>
          
          {/* Title */}
          <Text style={{ 
            fontSize: 32, 
            fontWeight: 'bold', 
            color: '#FFFFFF', 
            marginBottom: 15, 
            textAlign: 'center',
            letterSpacing: 1
          }}>
            UPDATE REQUIRED
          </Text>
          
          {/* Subtitle */}
          <Text style={{ 
            fontSize: 16, 
            color: '#CCCCCC', 
            textAlign: 'center', 
            marginBottom: 15,
            lineHeight: 24
          }}>
            {forceUpdateMessage || 'Please update your app to continue'}
          </Text>
          
          {/* Version info */}
          <Text style={{ 
            fontSize: 14, 
            color: '#888888', 
            textAlign: 'center', 
            marginBottom: 40,
            fontStyle: 'italic',
            lineHeight: 20
          }}>
            Current: v{currentVersion} → Required: v{minimumVersion}
          </Text>
          
          {/* Update Button */}
          <View style={{ width: '100%' }}>
            <TouchableOpacity 
              style={{ 
                backgroundColor: '#FFFFFF', 
                paddingVertical: 18, 
                paddingHorizontal: 24,
                borderRadius: 12, 
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                elevation: 4,
                shadowColor: '#FFFFFF',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 4
              }}
              onPress={async () => {
                try {
                  if (storeUrl && await Linking.canOpenURL(storeUrl)) {
                    await Linking.openURL(storeUrl);
                  } else {
                    WebCompatibleAlert.alert(
                      'Update Required',
                      'Please update your app from your device\'s app store',
                      [{ text: 'OK', style: 'default' }]
                    );
                  }
                } catch (error) {
                  WebCompatibleAlert.alert(
                    'Update Required',
                    'Please update your app from your device\'s app store',
                    [{ text: 'OK', style: 'default' }]
                  );
                }
              }}
            >
              <Text style={{ fontSize: 18, marginRight: 8 }}>🔄</Text>
              <Text style={{ color: '#000000', fontSize: 16, fontWeight: '600' }}>Update Now</Text>
            </TouchableOpacity>
          </View>
          
          {/* Footer */}
          <Text style={{ 
            fontSize: 12, 
            color: '#666666', 
            textAlign: 'center', 
            marginTop: 40,
            fontStyle: 'italic'
          }}>
            This update includes important improvements
          </Text>
        </View>
      </View>
    );
  }
  
  // If in maintenance mode, show maintenance screen instead of navigation
  if (isMaintenanceMode) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000000', justifyContent: 'center', alignItems: 'center', padding: 30 }}>
        <View style={{ alignItems: 'center', maxWidth: 350, width: '100%' }}>
          {/* Icon Section */}
          <View style={{ 
            width: 100, 
            height: 100, 
            borderRadius: 50, 
            backgroundColor: '#FFFFFF', 
            justifyContent: 'center', 
            alignItems: 'center', 
            marginBottom: 30,
            elevation: 8,
            shadowColor: '#FFFFFF',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8
          }}>
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Text style={{ fontSize: 48, color: '#000000' }}>⚙️</Text>
            </Animated.View>
          </View>
          
          {/* Title */}
          <Text style={{ 
            fontSize: 32, 
            fontWeight: 'bold', 
            color: '#FFFFFF', 
            marginBottom: 15, 
            textAlign: 'center',
            letterSpacing: 1
          }}>
            MAINTENANCE
          </Text>
          
          {/* Subtitle */}
          <Text style={{ 
            fontSize: 16, 
            color: '#CCCCCC', 
            textAlign: 'center', 
            marginBottom: 15,
            lineHeight: 24
          }}>
            {message || 'We\'re working to improve your experience'}
          </Text>
          
          {/* Apology Message */}
          <Text style={{ 
            fontSize: 14, 
            color: '#888888', 
            textAlign: 'center', 
            marginBottom: 40,
            fontStyle: 'italic',
            lineHeight: 20
          }}>
            We sincerely regret any inconvenience this may cause
          </Text>
          
          {/* Buttons Container */}
          <View style={{ width: '100%', gap: 15 }}>
            {/* Visit Website Button */}
            <TouchableOpacity 
              style={{ 
                backgroundColor: '#FFFFFF', 
                paddingVertical: 18, 
                paddingHorizontal: 24,
                borderRadius: 12, 
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                elevation: 4,
                shadowColor: '#FFFFFF',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.1,
                shadowRadius: 4
              }}
              onPress={async () => {
                try {
                  const url = redirectUrl || 'https://incntr.com';
                  const supported = await Linking.canOpenURL(url);
                  if (supported) {
                    await Linking.openURL(url);
                  } else {
                    WebCompatibleAlert.alert(
                      'Cannot Open Website',
                      `Please manually visit: ${url}`,
                      [{ text: 'OK', style: 'default' }]
                    );
                  }
                } catch (error) {
                  WebCompatibleAlert.alert(
                    'Error',
                    `Please manually visit: ${redirectUrl || 'https://incntr.com'}`,
                    [{ text: 'OK', style: 'default' }]
                  );
                }
              }}
            >
              <Text style={{ fontSize: 18, marginRight: 8 }}>🌐</Text>
              <Text style={{ color: '#000000', fontSize: 16, fontWeight: '600' }}>Visit Website</Text>
            </TouchableOpacity>
            
            {/* Try Again Button */}
            <TouchableOpacity 
              style={{ 
                backgroundColor: 'transparent', 
                paddingVertical: 18, 
                paddingHorizontal: 24,
                borderRadius: 12, 
                borderWidth: 2,
                borderColor: loading ? '#888888' : '#FFFFFF',
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'center',
                opacity: loading ? 0.6 : 1
              }}
              onPress={() => {
                //console.log('Try Again button pressed');
                retryCheck();
              }}
              disabled={loading}
            >
              <Text style={{ fontSize: 18, marginRight: 8 }}>
                {loading ? '⏳' : '🔄'}
              </Text>
              <Text style={{ color: loading ? '#CCCCCC' : '#FFFFFF', fontSize: 16, fontWeight: '600' }}>
                {loading ? 'Checking...' : 'Try Again'}
              </Text>
            </TouchableOpacity>
          </View>
          
          {/* Footer */}
          <Text style={{ 
            fontSize: 12, 
            color: '#666666', 
            textAlign: 'center', 
            marginTop: 40,
            fontStyle: 'italic'
          }}>
            Thank you for your patience
          </Text>
        </View>
      </View>
    );
  }
  
  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <View style={{ flex: 1 }}>
        <GlobalTopBar navigationRef={navigationRef} />
        <View style={{ flex: 1 }}>
        <Stack.Navigator initialRouteName="Home">
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="Login" 
            component={LoginScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="Home" 
            component={HomeScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="Welcome" 
            component={WelcomeScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="StudentWelcome"
            component={GuardedStudentWelcomeScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="BuyGiftCard"
            component={GuardedBuyGiftCardScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GiftCardHistory"
            component={GuardedGiftCardHistoryScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="TournamentManagement"
            component={GuardedTournamentManagementScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="TournamentList"
            component={GuardedTournamentListScreen}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="TournamentDetail" 
            component={TournamentDetailScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PublicTournamentList"
            component={PublicTournamentListScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="ParentTournamentList"
            component={ParentTournamentListScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PublicTournamentDetail"
            component={PublicTournamentDetailScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="TournamentRegistration"
            component={GuardedTournamentRegistrationScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PlayerDatabase"
            component={GuardedPlayerDatabaseScreen}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="PlayerDetail" 
            component={PlayerDetailScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="StudentDatabase"
            component={GuardedStudentDatabaseScreen}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="StudentDetail" 
            component={StudentDetailScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="JotFormView" 
            component={JotFormViewScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="SystemSettings"
            component={GuardedSystemSettingsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AdminClosureDays"
            getComponent={() => RequireAuth(require('./screens/AdminClosureDaysScreen').default, ['staff'])}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="RegisterParticipant" 
            component={RegisterParticipantScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="TournamentStats" 
            component={TournamentStatsScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="TournamentParticipants" 
            component={TournamentParticipantsScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="EditTournament" 
            component={EditTournamentScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="PendingPayments" 
            component={PendingPaymentsScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="PaymentManagement" 
            component={PaymentManagementScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PendingDeletions"
            component={GuardedPendingDeletionsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="TutoringManagement"
            component={GuardedTutoringManagementScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="BrowsePrivateLessons"
            component={GuardedBrowsePrivateLessonsScreen}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="PackageFirstBooking" 
            component={PackageFirstBookingScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="InstructorAssignment" 
            component={InstructorAssignmentScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="PrivateLessonDetail" 
            component={PrivateLessonDetailScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="AdminLessonDetail" 
            component={AdminLessonDetailScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="Payment" 
            component={PaymentScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="MyEnrollments"
            component={GuardedMyEnrollmentsScreen}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="InstructorSelection" 
            component={InstructorSelectionScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="DateTimeSelection" 
            component={DateTimeSelectionScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="StudentSelection" 
            component={StudentSelectionScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="LessonPackageSelection" 
            component={LessonPackageSelectionScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="Cart" 
            component={CartScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="StaffAdminDashboard"
            component={GuardedStaffAdminDashboard}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AdminStudentRegistration"
            component={GuardedAdminStudentRegistration}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="InstructorManagement"
            component={GuardedInstructorHubScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="InstructorList"
            component={GuardedInstructorManagement}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="InstructorDetail" 
            component={InstructorDetailScreen} 
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="CreateInstructorScreen" 
            component={CreateInstructorScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="LessonTypeManagement"
            component={GuardedLessonTypeManagement}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PackageManagement"
            component={GuardedPackageManagement}
          />
          <Stack.Screen 
            options={{ headerShown: false }} 
            name="LessonChanges"
            component={GuardedLessonChangesScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="BookingManagement"
            component={GuardedBookingManagementScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CurriculumManagement"
            component={GuardedCurriculumManagementScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="MyStudents"
            component={GuardedMyStudentsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="MyProgress"
            component={GuardedMyProgressScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="SpecialtyManagement"
            component={GuardedSpecialtyManagement}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AvailabilityManagement"
            component={GuardedAvailabilityManagement}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupSeasonManagement"
            component={GuardedGroupSeasonManagementScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupClassCatalog"
            component={GuardedGroupClassCatalogScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupClassRoster"
            component={GuardedGroupClassRosterScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupClassSessions"
            component={GuardedGroupClassSessionsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="BrowseGroupLessons"
            component={GuardedBrowseGroupLessonsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupClassDetail"
            component={GroupClassDetailScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupEnrollment"
            component={GuardedGroupEnrollmentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="GroupPayment"
            component={GuardedGroupPaymentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="MyGroupLessons"
            component={GuardedMyGroupEnrollmentsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AdminGroupEnrollment"
            component={GuardedAdminGroupEnrollmentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CampCatalog"
            component={GuardedCampCatalogScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CampAdminDetail"
            component={GuardedCampAdminDetailScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="BrowseCamps"
            component={GuardedBrowseCampsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CampDetail"
            component={CampDetailScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CampEnrollment"
            component={GuardedCampEnrollmentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="CampPayment"
            component={GuardedCampPaymentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="MyCampEnrollments"
            component={GuardedMyCampEnrollmentsScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="InstructorBookings"
            component={InstructorBookingsScreen} 
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="ManageUsers"
            component={GuardedManageUsersScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="InstructorClassesOverview"
            component={GuardedInstructorClassesOverview}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="InstructorClassesDetail"
            component={GuardedInstructorClassesDetail}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AdminPayment"
            component={AdminPaymentScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="PaymentInvoice"
            component={PaymentInvoiceScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="AllPaymentInvoices"
            component={AllPaymentInvoicesScreen}
          />

          <Stack.Screen
            options={{ headerShown: false }}
            name="Profile"
            component={GuardedProfileScreen}
          />
          <Stack.Screen
            options={{ headerShown: false }}
            name="ManageDependents"
            component={GuardedManageDependentsScreen}
          />
          <Stack.Screen name="WhatWeDo" component={WhatWeDoScreen} />
          <Stack.Screen 
            name="PrivateLessons" 
            component={PrivateLessonsScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen name="WebView" component={WebViewScreen} />
          <Stack.Screen name="RegisterStaff" component={RegisterStaffScreen} />
          <Stack.Screen name="AccountActivation" component={AccountActivationScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <Stack.Screen 
            name="ComingSoon" 
            component={ComingSoonScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen name="Error" component={ErrorScreen} />
        </Stack.Navigator>
        </View>
      </View>
      </NavigationContainer>
  );
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
