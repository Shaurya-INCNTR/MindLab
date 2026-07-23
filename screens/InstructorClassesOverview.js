import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#673AB7';

const InstructorClassesOverview = ({ navigation }) => {
  const [instructors, setInstructors] = useState([]);
  const [filteredInstructors, setFilteredInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadInstructorsWithClasses();
  }, []);

  useEffect(() => {
    filterInstructors();
  }, [searchQuery, instructors]);

  const loadInstructorsWithClasses = async () => {
    try {
      setLoading(true);
      
      // Fetch all active instructors
      const instructorsResponse = await fetch(buildApiUrl('/admin/instructors'));
      if (!instructorsResponse.ok) {
        throw new Error('Failed to fetch instructors');
      }
      
      const instructorsData = await instructorsResponse.json();
      const activeInstructors = instructorsData.instructors.filter(instructor => instructor.is_active === 1);
      
      // For each instructor, check if they have any classes
      const instructorsWithClasses = await Promise.all(
        activeInstructors.map(async (instructor) => {
          try {
            const classesResponse = await fetch(buildApiUrl(`/instructor/${instructor.instructor_id}/classes`));
            
            if (classesResponse.ok) {
              const classesData = await classesResponse.json();
              const classes = classesData.classes || [];
              
              if (classes.length > 0) {
                // Count past, current, and future classes
                const now = new Date();
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                
                const pastClasses = classes.filter(cls => {
                  const classDate = new Date(cls.lesson_date);
                  return classDate < today;
                });
                
                const todayClasses = classes.filter(cls => {
                  const classDate = new Date(cls.lesson_date);
                  return classDate.toDateString() === today.toDateString();
                });
                
                const futureClasses = classes.filter(cls => {
                  const classDate = new Date(cls.lesson_date);
                  return classDate > today;
                });
                
                return {
                  ...instructor,
                  totalClasses: classes.length,
                  pastClasses: pastClasses.length,
                  todayClasses: todayClasses.length,
                  futureClasses: futureClasses.length,
                  hasClasses: true,
                };
              }
            }
            
            return null; // Instructor has no classes
          } catch (error) {
            console.error(`Error fetching classes for instructor ${instructor.instructor_id}:`, error);
            return null;
          }
        })
      );
      
      // Filter out instructors with no classes
      const instructorsWithData = instructorsWithClasses.filter(instructor => instructor !== null);
      
      setInstructors(instructorsWithData);
    } catch (error) {
      console.error('Error loading instructors with classes:', error);
      WebCompatibleAlert.alert('Error', 'Failed to load instructor data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const filterInstructors = () => {
    if (!searchQuery.trim()) {
      setFilteredInstructors(instructors);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = instructors.filter(instructor =>
      `${instructor.first_name} ${instructor.last_name}`.toLowerCase().includes(query) ||
      instructor.email?.toLowerCase().includes(query) ||
      instructor.specialties?.some(specialty => specialty.toLowerCase().includes(query))
    );
    
    setFilteredInstructors(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInstructorsWithClasses();
    setRefreshing(false);
  };

  const renderTableHeader = () => (
    <View style={styles.tableHeader}>
      <Text style={[styles.tableHeaderText, { flex: 2.5 }]}>Instructor</Text>
      <Text style={[styles.tableHeaderText, { flex: 0.8, textAlign: 'center' }]}>Past</Text>
      <Text style={[styles.tableHeaderText, { flex: 0.8, textAlign: 'center' }]}>Today</Text>
      <Text style={[styles.tableHeaderText, { flex: 0.8, textAlign: 'center' }]}>Future</Text>
      <Text style={[styles.tableHeaderText, { flex: 0.8, textAlign: 'center' }]}>Total</Text>
      <View style={{ width: 24 }} />
    </View>
  );

  const renderInstructorRow = ({ item, index }) => (
    <TouchableOpacity
      style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}
      onPress={() => navigation.navigate('InstructorClassesDetail', { 
        instructor: item,
        instructorId: item.instructor_id,
        instructorName: `${item.first_name} ${item.last_name}`
      })}
      activeOpacity={0.7}
    >
      <View style={[styles.instructorCell, { flex: 2.5 }]}>
        <Text style={styles.instructorName} numberOfLines={1}>{item.first_name} {item.last_name}</Text>
        <Text style={styles.instructorEmail} numberOfLines={1}>{item.email}</Text>
      </View>
      <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'center', color: 'rgba(255,255,255,0.5)' }]}>{item.pastClasses}</Text>
      <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'center', color: ACCENT_CYAN }]}>{item.todayClasses}</Text>
      <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'center', color: BRAND_GREEN }]}>{item.futureClasses}</Text>
      <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'center', color: '#fff', fontWeight: '600' }]}>{item.totalClasses}</Text>
      <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" />
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="calendar-outline" size={64} color="rgba(255, 255, 255, 0.5)" />
      <Text style={styles.emptyTitle}>No Scheduled Classes</Text>
      <Text style={styles.emptyMessage}>
        No active instructors have any classes scheduled at this time.
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="list" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Instructor Classes</Text>
            </View>
            <AllBookingsCard navigation={navigation} />
          </View>

          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchInputWrapper}>
              <Ionicons name="search" size={20} color="rgba(103, 58, 183, 0.6)" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search instructors..."
                placeholderTextColor="rgba(103, 58, 183, 0.6)"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearButton}>
                  <Ionicons name="close-circle" size={20} color="rgba(103, 58, 183, 0.6)" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Content */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading instructor schedules...</Text>
            </View>
          ) : filteredInstructors.length === 0 ? (
            renderEmptyState()
          ) : (
            <View style={styles.tableContainer}>
              {renderTableHeader()}
              <FlatList
                data={filteredInstructors}
                renderItem={renderInstructorRow}
                keyExtractor={(item) => item.instructor_id.toString()}
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[DEEP_PURPLE]}
                    tintColor="#fff"
                  />
                }
              />
            </View>
          )}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradientBackground: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headerRight: {
    width: 40,
  },
  searchContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 25,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: DEEP_PURPLE,
  },
  clearButton: {
    marginLeft: 10,
  },
  tableContainer: {
    flex: 1,
    marginHorizontal: 16,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  instructorCell: {
    justifyContent: 'center',
  },
  instructorName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 2,
  },
  instructorEmail: {
    fontSize: 12,
    color: '#475569',
  },
  tableCell: {
    fontSize: 14,
    color: '#0f172a',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  loadingText: {
    marginTop: 20,
    fontSize: 16,
    color: '#0f172a',
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 20,
    marginBottom: 10,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 24,
  },
});

export default InstructorClassesOverview;
