import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Dimensions,
  SafeAreaView,
  Platform,
  ActivityIndicator,
  ImageBackground,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import AllBookingsCard from '../components/AllBookingsCard';

const { width } = Dimensions.get('window');

const StaffAdminDashboard = ({ navigation }) => {
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    totalInstructors: 0,
    activeInstructors: 0,
    totalLessonTypes: 0,
    totalSpecialties: 0,
  });
  const [userInfo, setUserInfo] = useState({
    isAdmin: false,
    userId: null,
    email: null,
    isInstructor: false,
    instructorId: null,
    canViewLessons: false,
    instructorName: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUserInfo();
  }, []);

  const loadDashboardStats = async () => {
    try {
      // Load dashboard statistics
      const [instructorsResponse, lessonTypesResponse, specialtiesResponse] = await Promise.all([
        fetch(buildApiUrl('/admin/instructors')),
        fetch(buildApiUrl('/admin/lesson-types')),
        fetch(buildApiUrl('/admin/instructor-specialties')),
      ]);

      if (instructorsResponse.ok) {
        const instructorsData = await instructorsResponse.json();
        const activeInstructors = instructorsData.instructors.filter(i => i.is_active === 1).length;
        setStats(prev => ({
          ...prev,
          totalInstructors: instructorsData.total_count,
          activeInstructors,
        }));
      }

      if (lessonTypesResponse.ok) {
        const lessonTypesData = await lessonTypesResponse.json();
        setStats(prev => ({
          ...prev,
          totalLessonTypes: lessonTypesData.total_count,
        }));
      }

      if (specialtiesResponse.ok) {
        const specialtiesData = await specialtiesResponse.json();
        setStats(prev => ({
          ...prev,
          totalSpecialties: specialtiesData.total_count,
        }));
      }
    } catch (error) {
      console.error('Error loading dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUserInfo = async () => {
    try {
      setLoading(true);
      // Get user info from AsyncStorage
      const [userId, email, userPermissionsStr] = await Promise.all([
        AsyncStorage.getItem('users_id'),
        AsyncStorage.getItem('email'),
        AsyncStorage.getItem('userPermissions')
      ]);

      // Parse stored permissions as fallback
      let storedPermissions = null;
      if (userPermissionsStr) {
        try {
          storedPermissions = JSON.parse(userPermissionsStr);
        } catch (e) {
          //console.log('Could not parse stored permissions');
        }
      }

      let isAdmin = storedPermissions?.is_admin || false;
      let isInstructor = false;
      let instructorId = null;
      let canViewLessons = storedPermissions?.can_view_lessons || false;
      let instructorName = null;

      // Check admin status from user permissions API
      if (userId) {
        try {
          const permissionsResponse = await authFetch(`/users/${userId}/permissions`);
          if (permissionsResponse.ok) {
            const permissionsData = await permissionsResponse.json();
            isAdmin = permissionsData.permissions.is_admin || isAdmin;
            canViewLessons = permissionsData.permissions.can_view_lessons || canViewLessons;
          }
        } catch (error) {
          console.error('Error checking admin status:', error);
          // Use stored permissions as fallback
        }
      }

      // Check if current user is an instructor
      if (userId && email) {
        try {
          // console.log(('🔍 Checking instructor status for userId:', userId);
          const instructorEndpoint = `/admin/check-instructor-status/${userId}`;
          // console.log(('🔍 Instructor status URL:', instructorEndpoint);

          const response = await authFetch(instructorEndpoint);
          // console.log(('🔍 Instructor status response status:', response.status);
          
          if (response.ok) {
            const data = await response.json();
            // console.log(('🔍 Instructor status response data:', data);
            isInstructor = data.is_instructor;
            instructorId = data.instructor_id;

            // If instructor, fetch the instructor's name
            if (isInstructor && instructorId) {
              try {
                const profileResponse = await fetch(buildApiUrl(`/instructor/${instructorId}/profile`));
                if (profileResponse.ok) {
                  const profileData = await profileResponse.json();
                  instructorName = profileData.instructor.full_name;
                }
              } catch (error) {
                console.error('❌ Error fetching instructor profile:', error);
              }
            }
          } else {
            const errorText = await response.text();
            console.error('❌ Instructor status check failed:', response.status, errorText);
          }
        } catch (error) {
          console.error('❌ Error checking instructor status:', error);
        }
      }

      // console.log(('StaffAdminDashboard - User Info:', {
       // isAdmin,
       // userId,
       // email,
      //  isInstructor,
      //  instructorId,
     // });

      setUserInfo({
        isAdmin,
        userId,
        email,
        isInstructor,
        instructorId,
        canViewLessons,
        instructorName,
      });

      // Load stats after user info is set
      await loadDashboardStats();
    } catch (error) {
      console.error('Error loading user info:', error);
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUserInfo();
    setRefreshing(false);
  };

  const getAvailableModules = () => {
    const modules = [];
    
    // console.log(('getAvailableModules - userInfo:', userInfo);

    if (userInfo.isAdmin) {
      // Admin users see all modules
      modules.push(
        {
          id: 'student-registration',
          title: 'Book Lessons',
          description: 'Register students for private lessons',
          icon: 'person-add',
          color: '#673AB7',
          stat: 'Book Lessons',
          screen: 'AdminStudentRegistration',
          bgImage: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=400&q=80',
        },
        {
          id: 'instructors',
          title: 'Lesson Changes',
          description: 'Reschedule student bookings',
          icon: 'swap-horizontal',
          color: '#E91E63',
          stat: 'Reschedule',
          screen: 'LessonChanges',
          bgImage: 'https://images.unsplash.com/photo-1506784365847-bbad939e9335?w=400&q=80',
        },
        {
          id: 'lesson-types',
          title: 'Lesson Types',
          description: 'Manage available lesson categories',
          icon: 'book',
          color: '#2196F3',
          stat: `${stats.totalLessonTypes} Types`,
          screen: 'LessonTypeManagement',
          bgImage: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=400&q=80',
        },
        {
          id: 'curriculum',
          title: 'Curriculum',
          description: 'Manage levels and skill badges per subject',
          icon: 'ribbon',
          color: '#16a34a',
          stat: 'Levels & Badges',
          screen: 'CurriculumManagement',
          bgImage: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=400&q=80',
        },
        {
          id: 'package-management',
          title: 'Package Management',
          description: 'Create and manage lesson packages across all types',
          icon: 'cube',
          color: '#FF5722',
          stat: 'Lesson Packages',
          screen: 'PackageManagement',
          bgImage: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=400&q=80',
        },
        {
          id: 'instructor-assignment',
          title: 'Assign Instructors',
          description: 'Assign instructors to package bookings',
          icon: 'person-add',
          color: '#00BCD4',
          stat: 'Pending Assignments',
          screen: 'InstructorAssignment',
          bgImage: 'https://images.unsplash.com/photo-1531545514256-b1400bc00f31?w=400&q=80',
        },
      );
    } else if (userInfo.isInstructor) {
      // Non-admin instructors only see their own availability and specialty management
      // console.log(('🚀 StaffAdminDashboard - Building instructor modules with userInfo:', userInfo);
      modules.push(
        {
          id: 'my-specialties',
          title: 'My Specialties',
          description: 'View and manage your specialties',
          icon: 'star',
          color: '#FF9800',
          stat: 'Personal Profile',
          screen: 'SpecialtyManagement',
          instructorId: userInfo.instructorId,
        },
        {
          id: 'my-availability',
          title: 'My Availability',
          description: 'Manage your schedule',
          icon: 'calendar',
          color: '#9C27B0',
          stat: 'Schedule Management',
          screen: 'AvailabilityManagement',
          instructorId: userInfo.instructorId,
        }
      );

      // Add booking management if instructor has lesson viewing permissions
      if (userInfo.canViewLessons) {
        modules.push({
          id: 'my-bookings',
          title: 'My Bookings',
          description: 'View students who have booked with you',
          icon: 'people',
          color: '#4CAF50',
          stat: 'Student Bookings',
          screen: 'InstructorBookings',
          instructorId: userInfo.instructorId,
        });
      }
    }
    // Non-instructor staff users see no modules (or could have a limited view)

    return modules;
  };

  const renderModuleCard = (module, index, totalModules) => {
    const accentColors = ['#0284c7', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444', '#3B82F6', '#EC4899'];
    const accentColor = accentColors[index % accentColors.length];
    
    // Determine card size based on position for bento-box effect
    // Row 1: 3 cards, Row 2: 2 cards (wider), Row 3: 2 cards (wider)
    const isWideCard = index >= 3; // Cards 4-7 are wider (2 per row)
    
    return (
      <TouchableOpacity
        key={module.id}
        style={[
          styles.moduleCard,
          isWideCard ? styles.moduleCardWide : styles.moduleCardNarrow,
          { borderColor: accentColor + '50' }
        ]}
        onPress={() => {
          let navigationParams = {};
          if (module.instructorId) {
            navigationParams = { 
              instructorId: module.instructorId, 
              userId: userInfo.userId, 
              isPersonalView: true 
            };
            if (module.id === 'my-bookings') {
              navigationParams.instructorName = userInfo.instructorName || userInfo.email;
            }
          }
          navigation.navigate(module.screen, navigationParams);
        }}
        activeOpacity={0.7}
      >
        <ImageBackground
          source={{ uri: module.bgImage }}
          style={styles.cardBackground}
          imageStyle={styles.cardBackgroundImage}
        >
          <View style={styles.cardOverlay}>
            <View style={[styles.moduleIconWrapper, { backgroundColor: accentColor + '30', borderColor: accentColor + '60' }]}>
              <Ionicons name={module.icon} size={22} color={accentColor} />
            </View>
            <Text style={styles.moduleTitle} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>{module.title}</Text>
          </View>
        </ImageBackground>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              style={styles.backBtn} 
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>
                {userInfo.isAdmin ? 'Private Lesson Admin Dashboard' : userInfo.isInstructor ? 'Instructor' : 'Lessons'}
              </Text>
            </View>
            <View style={styles.headerRight}>
              {userInfo.isAdmin && <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />}
            </View>
          </View>

          {/* Main Content - Scrollable */}
          <ScrollView style={styles.mainContent} showsVerticalScrollIndicator={false}>
            {/* Quick Stats Row - Only for admins */}
            {userInfo.isAdmin && (
              <View style={styles.statsRow}>
                <View style={styles.statBadge}>
                  <Text style={styles.statNumber}>{stats.activeInstructors}</Text>
                  <Text style={styles.statLabel}>Instructors</Text>
                </View>
                <View style={styles.statBadge}>
                  <Text style={styles.statNumber}>{stats.totalLessonTypes}</Text>
                  <Text style={styles.statLabel}>Lesson Types</Text>
                </View>
                <View style={styles.statBadge}>
                  <Text style={styles.statNumber}>{stats.totalSpecialties}</Text>
                  <Text style={styles.statLabel}>Specialties</Text>
                </View>
              </View>
            )}

            {/* Modules Grid */}
            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#0284c7" />
                <Text style={styles.loadingText}>Loading...</Text>
              </View>
            ) : (
              <View style={styles.modulesContainer}>
                {(() => {
                  const availableModules = getAvailableModules();
                  
                  if (availableModules.length === 0) {
                    return (
                      <View style={styles.noModulesContainer}>
                        <Ionicons name="lock-closed" size={32} color="#64748b" />
                        <Text style={styles.noModulesText}>
                          {userInfo.isInstructor 
                            ? 'No tools available.' 
                            : 'No instructor privileges.'}
                        </Text>
                      </View>
                    );
                  }
                  
                  // Bento layout: Row 1 (3 cards), Row 2 (3 cards), Row 3 (3 cards)
                  const row1 = availableModules.slice(0, 3);
                  const row2 = availableModules.slice(3, 6);
                  const row3 = availableModules.slice(6, 9);
                  const row4 = availableModules.slice(9, 12);
                  const hasOnlyOneRow = availableModules.length <= 3;
                  
                  // For instructor view (3 or fewer cards), stack vertically
                  if (hasOnlyOneRow) {
                    return (
                      <>
                        {availableModules.map((m, i) => (
                          <View key={m.id} style={styles.modulesRowSingle}>
                            {renderModuleCard(m, i, availableModules.length)}
                          </View>
                        ))}
                      </>
                    );
                  }
                  
                  return (
                    <>
                      <View style={styles.modulesRow}>
                        {row1.map((m, i) => renderModuleCard(m, i, availableModules.length))}
                      </View>
                      {row2.length > 0 && (
                        <View style={styles.modulesRow}>
                          {row2.map((m, i) => renderModuleCard(m, i + 3, availableModules.length))}
                        </View>
                      )}
                      {row3.length > 0 && (
                        <View style={styles.modulesRow}>
                          {row3.map((m, i) => renderModuleCard(m, i + 6, availableModules.length))}
                        </View>
                      )}
                      {row4.length > 0 && (
                        <View style={styles.modulesRow}>
                          {row4.map((m, i) => renderModuleCard(m, i + 9, availableModules.length))}
                        </View>
                      )}
                    </>
                  );
                })()}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  gradientBackground: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'web' ? 16 : 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  // Main Content
  mainContent: {
    flex: 1,
    padding: 12,
  },
  
  // Stats Row
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statBadge: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0284c7',
  },
  statLabel: {
    fontSize: 10,
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
  
  // Modules Container - Bento Box Layout
  modulesContainer: {
    flex: 1,
    gap: 10,
    paddingBottom: 10,
  },
  modulesRow: {
    flexDirection: 'row',
    gap: 10,
    minHeight: 110,
  },
  modulesRowSingle: {
    height: 110,
    marginBottom: 0,
  },
  moduleCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    minHeight: 105,
  },
  moduleCardNarrow: {
    flex: 1, // 3 cards per row
  },
  moduleCardWide: {
    flex: 1, // 2 cards per row
  },
  cardBackground: {
    flex: 1,
    width: '100%',
  },
  cardBackgroundImage: {
    borderRadius: 14,
    opacity: 0.3,
  },
  cardOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 6,
  },
  moduleIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  moduleTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
    paddingHorizontal: 2,
    numberOfLines: 2,
  },
  
  // Loading styles
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: '#475569',
    marginTop: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  
  // No modules styles
  noModulesContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noModulesText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
  },
});

export default StaffAdminDashboard;
