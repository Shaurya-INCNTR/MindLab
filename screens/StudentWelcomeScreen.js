import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ScrollView,
  useWindowDimensions, Image, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ActivityTracker from '../utils/ActivityTracker';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

const IS_WEB = Platform.OS === 'web';

const P = {
  white:   '#ffffff',
  amber:   '#d97706',
  stone:   'rgba(255,255,255,0.5)',
  card:    'rgba(255,255,255,0.08)',
  cardBdr: 'rgba(255,255,255,0.12)',
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
};

const StudentWelcomeScreen = ({ route }) => {
  const navigation = useNavigation();
  const { firstname, lastname, email, users_id } = route.params || {};
  const { width } = useWindowDimensions();
  const isMobile = width < 700;
  const navParams = { firstname, lastname, email, users_id };
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);

  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftCardsEnabled).catch(() => setGiftCardsEnabled(false));
  }, []);

  useEffect(() => {
    const cleanupBookingData = async () => {
      try {
        const navigationState = navigation.getState();
        const isFromBookingReset =
          navigationState.routes.length === 1 && navigationState.routes[0].name === 'StudentWelcome';
        if (isFromBookingReset) {
          await Promise.all([
            AsyncStorage.removeItem('currentBookingParams'),
            AsyncStorage.removeItem('currentReservation'),
            AsyncStorage.removeItem('lastSelectedInstructorId'),
            AsyncStorage.removeItem('lastStudentFormData'),
          ]);
        }
      } catch (error) {
        console.error('Error cleaning up booking data on welcome screen:', error);
      }
    };
    cleanupBookingData();
  }, [navigation]);

  const handleProfile = () => navigation.navigate('Profile', navParams);

  const initials = `${(firstname || '').charAt(0)}${(lastname || '').charAt(0)}`.toUpperCase() || 'S';

  const quickActions = [
    // My Programs — mirrors the Book a Lesson row above (same colors)
    { id: 'enrollments',      icon: 'book',     color: '#0284c7', title: 'My Private Lessons',   description: '1-on-1 lessons & payment status',            onPress: () => navigation.navigate('MyEnrollments', navParams) },
    { id: 'group-lessons',    icon: 'calendar', color: '#059669', title: 'My Group Lessons',     description: 'Your enrolled seasonal classes',             onPress: () => navigation.navigate('MyGroupLessons', navParams) },
    { id: 'camp-enrollments', icon: 'sunny',    color: '#d97706', title: 'My Camp Enrollments',  description: 'Your enrolled summer camp weeks',            onPress: () => navigation.navigate('MyCampEnrollments', navParams) },
    // Account
    { id: 'profile',          icon: 'person',   color: '#6366f1', title: 'My Profile',           description: 'View and update your info',                  onPress: handleProfile },
    { id: 'dependents',       icon: 'people',   color: '#ec4899', title: 'My Dependents',        description: 'Manage children & book for them',            onPress: () => navigation.navigate('ManageDependents', navParams) },
    { id: 'badges',           icon: 'ribbon',   color: '#f59e0b', title: 'My Badges',            description: 'Skills you and your dependents earned',      onPress: () => navigation.navigate('MyProgress', navParams) },
    // Extras
    { id: 'tournaments',      icon: 'trophy',   color: '#f97316', title: 'Tournaments',          description: 'Competitions & events',                      onPress: () => navigation.navigate('ParentTournamentList') },
    ...(giftCardsEnabled ? [{
      id: 'gift-cards', icon: 'gift', color: '#0891b2',
      title: 'Gift Cards', description: 'Buy an E-Gift Card for any SJIC program',
      onPress: () => navigation.navigate('GiftCardHistory', navParams),
    }] : []),
  ];

  return (
    <ActivityTracker>
      <View style={s.root}>
        <Image source={require('./assets/background-image.jpg')} style={s.bg} resizeMode="cover" />
        <View style={s.overlay} />

        <SafeAreaView style={s.safe}>
          {/* Nav bar */}
          <View style={[s.nav, IS_WEB && s.navWeb]}>
            <View style={s.navLeft}>
              <Image source={require('./assets/logo.jpg')} style={s.navLogo} resizeMode="contain" />
              <View>
                <Text style={s.navBrand}>SJIC</Text>
                <Text style={s.navBrandSub}>South Jersey Innovation Center</Text>
              </View>
            </View>
            <View style={s.navRight}>
              <TouchableOpacity style={s.avatar} onPress={handleProfile}>
                <Text style={s.avatarText}>{initials}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>

            {/* Greeting */}
            <View style={[s.greetSection, IS_WEB && s.greetSectionWeb]}>
              <Text style={s.greeting}>{getGreeting()},</Text>
              <Text style={s.greetName}>{firstname || 'Student'}!</Text>
              <Text style={s.greetSub}>Welcome back to your SJIC student portal</Text>
            </View>

            {/* Content */}
            <View style={[s.contentWrap, IS_WEB && s.contentWrapWeb]}>

              {/* Book a Lesson */}
              <Text style={s.sectionLabel}>Book a Lesson</Text>
              <View style={[s.heroRow, isMobile && s.heroRowMobile]}>
                <TouchableOpacity
                  style={[s.bookCard, { borderTopColor: '#0284c7' }]}
                  onPress={() => navigation.navigate('BrowsePrivateLessons', navParams)}
                  activeOpacity={0.85}
                >
                  <View style={[s.bookIconBadge, { backgroundColor: 'rgba(2,132,199,0.2)' }]}>
                    <Ionicons name="person-add" size={24} color="#0284c7" />
                  </View>
                  <Text style={s.bookTitle}>Private Lessons</Text>
                  <Text style={s.bookDesc}>
                    1-on-1 instruction in Chess, Math, Coding & more. Bronze, Silver & Gold packages.
                  </Text>
                  <View style={s.bookCta}>
                    <Text style={[s.bookCtaTxt, { color: '#0284c7' }]}>Book Now</Text>
                    <Ionicons name="arrow-forward" size={14} color="#0284c7" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[s.bookCard, { borderTopColor: '#059669' }]}
                  onPress={() => navigation.navigate('BrowseGroupLessons', navParams)}
                  activeOpacity={0.85}
                >
                  <View style={[s.bookIconBadge, { backgroundColor: 'rgba(5,150,105,0.2)' }]}>
                    <Ionicons name="people-circle" size={24} color="#059669" />
                  </View>
                  <Text style={s.bookTitle}>Group Classes</Text>
                  <Text style={s.bookDesc}>
                    Seasonal STEAM classes by subject & level. Multi-student enrollment & makeup sessions.
                  </Text>
                  <View style={s.bookCta}>
                    <Text style={[s.bookCtaTxt, { color: '#059669' }]}>Browse Classes</Text>
                    <Ionicons name="arrow-forward" size={14} color="#059669" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[s.bookCard, { borderTopColor: '#d97706' }]}
                  onPress={() => navigation.navigate('BrowseCamps', navParams)}
                  activeOpacity={0.85}
                >
                  <View style={[s.bookIconBadge, { backgroundColor: 'rgba(217,119,6,0.2)' }]}>
                    <Ionicons name="sunny" size={24} color="#d97706" />
                  </View>
                  <Text style={s.bookTitle}>Summer Camps</Text>
                  <Text style={s.bookDesc}>
                    Weekly camps by subject, plus Extended Care drop-in add-ons.
                  </Text>
                  <View style={s.bookCta}>
                    <Text style={[s.bookCtaTxt, { color: '#d97706' }]}>Browse Camps</Text>
                    <Ionicons name="arrow-forward" size={14} color="#d97706" />
                  </View>
                </TouchableOpacity>
              </View>

              {/* Quick Access */}
              <Text style={s.sectionLabel}>Quick Access</Text>
              <View style={s.tileGrid}>
                {quickActions.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={[s.tile, { width: isMobile ? '48%' : IS_WEB ? '31%' : '100%' }]}
                    onPress={a.onPress}
                    activeOpacity={0.8}
                  >
                    <View style={[s.tileIcon, { backgroundColor: a.color }]}>
                      <Ionicons name={a.icon} size={22} color={P.white} />
                    </View>
                    <Text style={s.tileTitle}>{a.title}</Text>
                    <Text style={s.tileSub}>{a.description}</Text>
                  </TouchableOpacity>
                ))}
              </View>

            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </ActivityTracker>
  );
};

const s = StyleSheet.create({
  root:    { flex: 1 },
  bg:      { position: 'absolute', width: '100%', height: '100%' },
  overlay: { position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(8,8,8,0.72)' },
  safe:    { flex: 1 },

  nav: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: IS_WEB ? 10 : 10,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  navWeb:      { paddingHorizontal: 60 },
  navLeft:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  navLogo:     { width: IS_WEB ? 52 : 42, height: IS_WEB ? 52 : 42, borderRadius: 8 },
  navBrand:    { color: P.white, fontSize: IS_WEB ? 22 : 18, fontWeight: '700', letterSpacing: 1 },
  navBrandSub: { color: 'rgba(255,255,255,0.42)', fontSize: 11 },
  navRight:    { flexDirection: 'row', alignItems: 'center', gap: 10 },

  avatar:     { width: 36, height: 36, borderRadius: 18, backgroundColor: P.amber, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: P.white, fontWeight: '700', fontSize: 14 },

  scroll:        { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 60 },

  greetSection:    { paddingHorizontal: 24, paddingTop: IS_WEB ? 24 : 18, paddingBottom: IS_WEB ? 22 : 16 },
  greetSectionWeb: { paddingHorizontal: 60 },
  greeting:  { color: 'rgba(255,255,255,0.58)', fontSize: IS_WEB ? 22 : 18, fontWeight: '300' },
  greetName: { color: P.white, fontSize: IS_WEB ? 38 : 30, fontWeight: '800', letterSpacing: -1.5, marginBottom: 4 },
  greetSub:  { color: 'rgba(255,255,255,0.4)', fontSize: IS_WEB ? 14 : 13 },

  contentWrap:    { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
  contentWrapWeb: { paddingHorizontal: 60, maxWidth: 1200, alignSelf: 'center', width: '100%' },

  sectionLabel: {
    color: P.amber, fontSize: 11, fontWeight: '700',
    letterSpacing: 2.5, textTransform: 'uppercase', marginBottom: 12, marginTop: 0,
  },

  heroRow:       { flexDirection: 'row', gap: 16, marginBottom: 24 },
  heroRowMobile: { flexDirection: 'column' },

  bookCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderTopWidth: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12, padding: IS_WEB ? 18 : 16,
  },
  bookIconBadge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  bookTitle:     { color: P.white, fontSize: IS_WEB ? 18 : 16, fontWeight: '700', marginBottom: 6 },
  bookDesc:      { color: 'rgba(255,255,255,0.48)', fontSize: IS_WEB ? 13 : 13, lineHeight: 18, marginBottom: 12 },
  bookCta:       { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bookCtaTxt:    { fontSize: 14, fontWeight: '600' },

  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 16 },
  tile: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12, paddingVertical: IS_WEB ? 14 : 12, paddingHorizontal: 14,
    alignItems: 'center', marginBottom: 4,
    ...(IS_WEB ? { cursor: 'pointer' } : {}),
  },
  tileIcon:  { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileTitle: { color: P.white, fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 4 },
  tileSub:   { color: 'rgba(255,255,255,0.42)', fontSize: 12, textAlign: 'center', lineHeight: 16 },
});

export default StudentWelcomeScreen;
