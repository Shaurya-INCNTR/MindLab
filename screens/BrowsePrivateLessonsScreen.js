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
  TextInput
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const BrowsePrivateLessonsScreen = ({ navigation, route }) => {
  const [lessonTypes, setLessonTypes] = useState([]);
  const [instructorStats, setInstructorStats] = useState({});
  const [lessonPackages, setLessonPackages] = useState({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const { firstname, lastname, email, users_id } = route.params || {};

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // First fetch lesson types
      const lessonTypesResponse = await fetch(buildApiUrl('/lesson-types'));
      if (!lessonTypesResponse.ok) {
        WebCompatibleAlert.alert('Error', 'Failed to fetch lesson types');
        return;
      }
      const lessonTypesData = await lessonTypesResponse.json();
      const fetchedLessonTypes = lessonTypesData.lesson_types || [];
      setLessonTypes(fetchedLessonTypes);

      // Then fetch instructors and calculate stats
      const instructorsResponse = await fetch(buildApiUrl('/instructors'));
      if (!instructorsResponse.ok) {
        WebCompatibleAlert.alert('Error', 'Failed to fetch instructors');
        return;
      }
      const instructorsData = await instructorsResponse.json();
      const instructors = instructorsData.instructors || [];
      
      // Group instructors by lesson type using the more efficient approach
      const stats = {};
      
      // Calculate stats for each lesson type
      for (const type of fetchedLessonTypes) {
        try {
          // Fetch instructors for this specific lesson type
          const specialtyResponse = await fetch(buildApiUrl(`/instructors/by-specialty/${encodeURIComponent(type.name)}`));
          
          if (specialtyResponse.ok) {
            const specialtyData = await specialtyResponse.json();
            const typeInstructors = specialtyData.instructors || [];
            
            stats[type.type_id] = {
              count: typeInstructors.length,
              priceRange: typeInstructors.length > 0 
                ? {
                    min: Math.min(...typeInstructors.map(inst => parseFloat(inst.hourly_rate))),
                    max: Math.max(...typeInstructors.map(inst => parseFloat(inst.hourly_rate)))
                  }
                : { min: 0, max: 0 }
            };
          } else {
            // Fallback to filtering from all instructors
            const typeInstructors = instructors.filter(instructor => 
              instructor.specialties && instructor.specialties.includes(type.name)
            );
            stats[type.type_id] = {
              count: typeInstructors.length,
              priceRange: typeInstructors.length > 0 
                ? {
                    min: Math.min(...typeInstructors.map(inst => parseFloat(inst.hourly_rate))),
                    max: Math.max(...typeInstructors.map(inst => parseFloat(inst.hourly_rate)))
                  }
                : { min: 0, max: 0 }
            };
          }
        } catch (error) {
          console.error(`Error fetching instructors for ${type.name}:`, error);
          // Fallback stats
          stats[type.type_id] = { count: 0, priceRange: { min: 0, max: 0 } };
        }
      }
      setInstructorStats(stats);

      // Fetch packages for each lesson type
      const packagesResponse = await fetch(buildApiUrl('/packages/all'));
      if (packagesResponse.ok) {
        const packagesData = await packagesResponse.json();
        const allPackages = packagesData.packages || [];
        
        // Group packages by lesson type
        const packagesByType = {};
        allPackages.forEach(pkg => {
          if (!packagesByType[pkg.lesson_type_id]) {
            packagesByType[pkg.lesson_type_id] = [];
          }
          packagesByType[pkg.lesson_type_id].push(pkg);
        });
        
        setLessonPackages(packagesByType);
      } else {
        console.error('Failed to fetch packages');
        setLessonPackages({});
      }

    } catch (error) {
      console.error('Error loading data:', error);
      WebCompatibleAlert.alert('Error', 'Unable to load data');
    } finally {
      setLoading(false);
    }
  };

  const filteredLessonTypes = lessonTypes.filter(lessonType => {
    const matchesSearch = lessonType.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         lessonType.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch; // API already filters for is_active = TRUE
  });

  const getIconForLessonType = (icon) => {
    const iconMap = {
      'brain-outline': 'bulb-outline',
      'calculator-outline': 'calculator-outline',
      'code-slash-outline': 'code-slash-outline',
      'game-controller-outline': 'game-controller-outline',
      'school-outline': 'school-outline'
    };
    return iconMap[icon] || 'school-outline';
  };

  const renderLessonCard = ({ item }) => {
    const stats = instructorStats[item.type_id] || { count: 0, priceRange: { min: 0, max: 0 } };
    const hasInstructors = stats.count > 0;
    
    return (
      <TouchableOpacity
        style={[styles.lessonCard, !hasInstructors && styles.lessonCardDisabled]}
        onPress={hasInstructors ? () => navigation.navigate('InstructorSelection', { 
          lessonType: item,
          userInfo: { firstname, lastname, email, users_id }
        }) : null}
        activeOpacity={hasInstructors ? 0.95 : 1}
        disabled={!hasInstructors}
      >
        <View style={styles.lessonHeader}>
          <View style={styles.lessonTitleSection}>
            <View style={styles.titleRow}>
              <Ionicons 
                name={getIconForLessonType(item.icon)} 
                size={24} 
                color={ACCENT_CYAN} 
                style={styles.lessonIcon}
              />
              <Text style={styles.lessonTitle}>{item.name}</Text>
            </View>
            <Text style={styles.lessonCategory}>Private Coaching</Text>
          </View>
          <View style={styles.priceSection}>
            <Text style={styles.priceLabel}>Starting at</Text>
            <Text style={styles.price}>
              ${stats.priceRange.min > 0 ? stats.priceRange.min : item.base_price}
            </Text>
            <Text style={styles.duration}>per hour</Text>
          </View>
        </View>

        <Text style={styles.lessonDescription} numberOfLines={3}>
          {item.description}
        </Text>

        <View style={styles.lessonDetails}>
          <View style={styles.detailItem}>
            <Ionicons name="people-outline" size={16} color={ACCENT_CYAN} />
            <Text style={styles.detailText}>
              {stats.count} expert instructor{stats.count !== 1 ? 's' : ''} available
            </Text>
          </View>
          
          <View style={styles.detailItem}>
            <Ionicons name="time-outline" size={16} color={ACCENT_CYAN} />
            <Text style={styles.detailText}>Flexible scheduling available</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <View style={styles.packageBadges}>
            {lessonPackages[item.type_id] && lessonPackages[item.type_id].length > 0 ? (
              // Get unique category names and show them
              [...new Set(lessonPackages[item.type_id].map(pkg => pkg.category_name))]
                .slice(0, 3) // Show max 3 unique categories
                .map((categoryName, index) => {
                  const categoryColors = {
                    'Gold': 'rgba(255, 215, 0, 0.3)',
                    'Bronze': 'rgba(139, 69, 19, 0.3)',
                    'Silver': 'rgba(192, 192, 192, 0.3)',
                    'Premium': 'rgba(138, 43, 226, 0.3)',
                    'Basic': 'rgba(128, 128, 128, 0.3)'
                  };
                  
                  return (
                    <View 
                      key={`${item.type_id}-${categoryName}`} 
                      style={[
                        styles.packageBadge, 
                        { backgroundColor: categoryColors[categoryName] || 'rgba(100, 100, 100, 0.3)' },
                        !hasInstructors && styles.packageBadgeDisabled
                      ]}
                    >
                      <Text style={[styles.packageBadgeText, !hasInstructors && styles.packageBadgeTextDisabled]}>
                        {categoryName}
                      </Text>
                    </View>
                  );
                })
            ) : (
              <Text style={[styles.noPackagesText, !hasInstructors && styles.noPackagesTextDisabled]}>No packages available</Text>
            )}
          </View>
          <View style={[styles.bookButton, !hasInstructors && styles.bookButtonDisabled]}>
            <Text style={[styles.bookButtonText, !hasInstructors && styles.bookButtonTextDisabled]}>
              {hasInstructors ? 'Start Booking' : 'No Instructors'}
            </Text>
            {hasInstructors && <Ionicons name="arrow-forward" size={14} color="#ffffff" />}
          </View>
        </View>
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
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Ionicons name="school" size={20} color="#1e293b" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Private Lessons</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Private Lessons</Text>
            <Text style={styles.subtitle}>Choose your subject and find the perfect instructor</Text>
          </View>

          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchInputWrapper}>
              <Ionicons name="search" size={20} color="#64748b" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search subjects..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholderTextColor="#94a3b8"
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearButton}>
                  <Ionicons name="close-circle" size={20} color="#64748b" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Package Info Banner - Two Booking Options */}
          <View style={styles.bookingOptionsContainer}>
            {/* Option 1: Choose Instructor First (existing flow) */}
            <View style={styles.bookingOptionCard}>
              <View style={styles.bookingOptionHeader}>
                <Ionicons name="person-outline" size={24} color={ACCENT_CYAN} />
                <Text style={styles.bookingOptionTitle}>Choose Instructor</Text>
              </View>
              <Text style={styles.bookingOptionDesc}>
                Select an instructor first, then pick available time slots
              </Text>
              <Text style={styles.bookingOptionHint}>
                ↓ Select a subject below
              </Text>
            </View>
            
            {/* Option 2: Package First (new flow) */}
            <TouchableOpacity 
              style={[styles.bookingOptionCard, styles.bookingOptionCardHighlight]}
              onPress={() => navigation.navigate('PackageFirstBooking', { 
                userInfo: { firstname, lastname, email, users_id } 
              })}
            >
              <View style={styles.bookingOptionHeader}>
                <Ionicons name="cube-outline" size={24} color="#FFD700" />
                <Text style={[styles.bookingOptionTitle, { color: '#FFD700' }]}>Buy Package First</Text>
                <View style={styles.newBadge}>
                  <Text style={styles.newBadgeText}>NEW</Text>
                </View>
              </View>
              <Text style={styles.bookingOptionDesc}>
                Purchase a class package and we'll assign the best instructor for you
              </Text>
              <View style={styles.bookingOptionButton}>
                <Text style={styles.bookingOptionButtonText}>Start Package Booking</Text>
                <Ionicons name="arrow-forward" size={16} color="#1e293b" />
              </View>
            </TouchableOpacity>
          </View>

          {/* Lesson Types List */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#0284c7" />
              <Text style={styles.loadingText}>Loading lesson types...</Text>
            </View>
          ) : filteredLessonTypes.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="school-outline" size={64} color="#94a3b8" />
              <Text style={styles.emptyText}>No subjects found</Text>
              <Text style={styles.emptySubtext}>Try adjusting your search</Text>
            </View>
          ) : (
            <FlatList
              data={filteredLessonTypes}
              renderItem={renderLessonCard}
              keyExtractor={(item) => item.type_id.toString()}
              style={styles.lessonsList}
              contentContainerStyle={styles.lessonsListContent}
              showsVerticalScrollIndicator={false}
            />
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
    paddingHorizontal: 20,
    paddingVertical: 12,
    paddingTop: 45,
    marginBottom: 12,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    color: '#1e293b',
    fontWeight: '700',
    fontSize: 19,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerRight: {
    width: 32,
  },
  titleContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1e293b',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 20,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.05)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#1e293b',
    paddingVertical: 4,
  },
  clearButton: {
    marginLeft: 8,
    padding: 4,
  },
  categoryScrollView: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  categoryChip: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  selectedCategoryChip: {
    backgroundColor: '#f1f5f9',
    borderColor: '#0284c7',
  },
  categoryChipText: {
    color: '#475569',
    fontWeight: '600',
    fontSize: 14,
  },
  selectedCategoryChipText: {
    color: '#0284c7',
    fontWeight: '700',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    margin: 20,
  },
  loadingText: {
    color: '#1e293b',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 24,
    margin: 20,
  },
  emptyText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1e293b',
    marginTop: 20,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 16,
    color: '#475569',
    marginTop: 8,
    textAlign: 'center',
  },
  lessonsList: {
    flex: 1,
  },
  lessonsListContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  lessonCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  lessonCardDisabled: {
    backgroundColor: '#f8fafc',
    opacity: 0.6,
    borderColor: '#e2e8f0',
  },
  lessonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lessonTitleSection: {
    flex: 1,
    marginRight: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  lessonIcon: {
    marginRight: 8,
  },
  lessonTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    lineHeight: 22,
  },
  lessonCategory: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  // Booking Options
  bookingOptionsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 10,
  },
  bookingOptionCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  bookingOptionCardHighlight: {
    borderColor: 'rgba(255, 215, 0, 0.6)',
    backgroundColor: 'rgba(255, 215, 0, 0.08)',
  },
  bookingOptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    flexWrap: 'wrap',
  },
  bookingOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: ACCENT_CYAN,
    marginLeft: 6,
  },
  newBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6,
  },
  newBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#ffffff',
  },
  bookingOptionDesc: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 15,
    marginBottom: 8,
  },
  bookingOptionHint: {
    fontSize: 10,
    color: '#0284c7',
    fontWeight: '600',
  },
  bookingOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFD700',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  bookingOptionButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1e293b',
    marginRight: 4,
  },
  packageInfoBanner: {
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: 'rgba(255, 215, 0, 0.2)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.4)',
    padding: 12,
  },
  packageInfoContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  packageInfoText: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
    flex: 1,
  },
  packageBadges: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  packageBadge: {
    backgroundColor: 'rgba(255, 215, 0, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
  },
  packageBadgeText: {
    color: '#1e293b',
    fontSize: 10,
    fontWeight: '700',
  },
  packageBadgeDisabled: {
    opacity: 0.5,
  },
  packageBadgeTextDisabled: {
    color: '#94a3b8',
  },
  noPackagesText: {
    color: '#64748b',
    fontSize: 10,
    fontStyle: 'italic',
  },
  noPackagesTextDisabled: {
    color: '#94a3b8',
  },
  priceSection: {
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  price: {
    fontSize: 20,
    fontWeight: '700',
    color: BRAND_GREEN,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  duration: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  lessonDescription: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 12,
  },
  lessonDetails: {
    marginBottom: 12,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  detailText: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 8,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  availabilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(122, 193, 67, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  availabilityText: {
    fontSize: 12,
    color: '#1e293b',
    fontWeight: '600',
    marginLeft: 4,
  },
  bookButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 0,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  bookButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
    marginRight: 6,
  },
  bookButtonDisabled: {
    backgroundColor: '#e2e8f0',
  },
  bookButtonTextDisabled: {
    color: '#94a3b8',
    marginRight: 0,
  },
  packageBadgeDisabled: {
    opacity: 0.5,
  },
  noPackagesTextDisabled: {
    color: '#94a3b8',
  },
});

export default BrowsePrivateLessonsScreen;
