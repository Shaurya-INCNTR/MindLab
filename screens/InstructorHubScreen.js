import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const isWeb = Platform.OS === 'web';

const CARDS = [
  {
    id: 'instructors',
    icon: 'person-add',
    color: '#7AC143',
    title: 'Manage Instructors',
    desc: 'Add, edit, activate or deactivate instructor accounts',
    screen: 'InstructorList',
  },
  {
    id: 'specialties',
    icon: 'star',
    color: '#FF9800',
    title: 'Instructor Specialties',
    desc: 'Assign subject specialties to instructors',
    screen: 'SpecialtyManagement',
  },
  {
    id: 'availability',
    icon: 'calendar',
    color: '#8B5CF6',
    title: 'Instructor Availability',
    desc: 'Manage instructor schedules and weekly availability',
    screen: 'AvailabilityManagement',
  },
  {
    id: 'classes',
    icon: 'layers',
    color: '#0284c7',
    title: 'Instructor Classes',
    desc: 'View instructor schedules and class assignments',
    screen: 'InstructorClassesOverview',
  },
];

const InstructorHubScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={['#ffffff', '#f8fafc', '#f1f5f9']}
        style={styles.container}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>INSTRUCTOR MANAGEMENT</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.subtitle}>
            Manage all instructor settings from one place
          </Text>

          <View style={styles.grid}>
            {CARDS.map((card) => (
              <TouchableOpacity
                key={card.id}
                style={[styles.card, { borderLeftColor: card.color }]}
                onPress={() => navigation.navigate(card.screen)}
                activeOpacity={0.85}
              >
                <View style={[styles.iconWrap, { backgroundColor: card.color + '1A' }]}>
                  <Ionicons name={card.icon} size={36} color={card.color} />
                </View>
                <Text style={styles.cardTitle}>{card.title}</Text>
                <Text style={styles.cardDesc}>{card.desc}</Text>
                <Text style={[styles.openLabel, { color: card.color }]}>Open →</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: isWeb ? 40 : 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  scroll: {
    padding: isWeb ? 40 : 20,
    paddingTop: 28,
  },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 28,
    letterSpacing: 0.2,
  },
  grid: {
    flexDirection: isWeb ? 'row' : 'column',
    flexWrap: isWeb ? 'wrap' : undefined,
    gap: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: isWeb ? 28 : 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    ...(isWeb
      ? { width: 'calc(50% - 10px)', maxWidth: 520 }
      : {}),
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: isWeb ? 18 : 17,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  cardDesc: {
    fontSize: 14,
    color: '#64748b',
    lineHeight: 20,
    marginBottom: 20,
  },
  openLabel: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});

export default InstructorHubScreen;
