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
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const InstructorSelectionScreen = ({ route, navigation }) => {
  const { lessonType, userInfo } = route.params || {};
 // console.log('InstructorSelectionScreen params:', route.params);
//  console.log('lessonType:', lessonType);
  
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedInstructor, setSelectedInstructor] = useState(null);

  useEffect(() => {
    fetchInstructors();
  }, []);

  const fetchInstructors = async () => {
    try {
      setLoading(true);
      
      if (!lessonType || !lessonType.name) {
        WebCompatibleAlert.alert('Error', 'Lesson type information is missing');
        return;
      }

      // Fetch instructors filtered by the selected lesson type
      const response = await fetch(buildApiUrl(`/instructors/by-specialty/${encodeURIComponent(lessonType.name)}`));
      
      if (response.ok) {
        const data = await response.json();
        const allInstructors = data.instructors || [];
        
        // For student bookings, filter out instructors with no future availability
        const instructorsWithAvailability = await Promise.all(
          allInstructors.map(async (instructor) => {
            try {
              // Get future availability (next 30 days)
              const today = new Date().toISOString().split('T')[0];
              const futureDate = new Date();
              futureDate.setDate(futureDate.getDate() + 30);
              const endDate = futureDate.toISOString().split('T')[0];

              const availabilityResponse = await fetch(
                buildApiUrl(`/admin/instructor-availability?instructor_id=${instructor.instructor_id}&date_from=${today}&date_to=${endDate}`)
              );

              if (availabilityResponse.ok) {
                const availabilityData = await availabilityResponse.json();
                const hasAvailability = availabilityData.availability && availabilityData.availability.length > 0;
                
                return hasAvailability ? instructor : null;
              } else {
                // If we can't check availability, include the instructor to be safe
                return instructor;
              }
            } catch (error) {
              console.error(`Error checking availability for instructor ${instructor.instructor_id}:`, error);
              // If we can't check availability, include the instructor to be safe
              return instructor;
            }
          })
        );
        
        // Filter out null entries (instructors with no availability)
        const availableInstructors = instructorsWithAvailability.filter(instructor => instructor !== null);
        
        // Also filter out instructors who have no packages for this lesson type
        // Fetch packages to cross-reference
        try {
          const lessonId = lessonType.type_id || lessonType.lesson_id;
          const pkgResponse = await fetch(buildApiUrl(`/lesson-packages/${lessonId}`));
          if (pkgResponse.ok) {
            const pkgData = await pkgResponse.json();
            const pkgs = pkgData.packages || [];
            const instructorIdsWithPackages = new Set(
              pkgs.filter(p => p.instructor_id).map(p => String(p.instructor_id))
            );
            
            // Only show instructors who have their own instructor-specific packages
            // (generic packages are covered by the "Any Available Instructor" option)
            const instructorsWithPackages = availableInstructors.filter(inst => {
              const instId = String(inst.instructor_id || inst.id);
              // Exclude "Any Instructor" placeholder (id=27)
              if (instId === '27') return false;
              return instructorIdsWithPackages.has(instId);
            });
            
            setInstructors(instructorsWithPackages);
            
            if (instructorsWithPackages.length === 0) {
              WebCompatibleAlert.alert('No Instructors Available', `No instructors with packages are currently offering ${lessonType.name} lessons. Please try again later or choose a different subject.`);
            }
          } else {
            setInstructors(availableInstructors);
          }
        } catch (pkgError) {
          console.error('Error checking packages:', pkgError);
          setInstructors(availableInstructors);
        }
      } else {
        // Fallback to all instructors if the filtered endpoint fails
        console.warn('Filtered instructor endpoint failed, falling back to all instructors');
        const fallbackResponse = await fetch(buildApiUrl('/instructors'));
        
        if (fallbackResponse.ok) {
          const fallbackData = await fallbackResponse.json();
          const allInstructors = fallbackData.instructors || [];
          
          // Filter client-side based on specialties
          const specialtyInstructors = allInstructors.filter(instructor => 
            instructor.specialties && instructor.specialties.includes(lessonType.name)
          );
          
          // Also check availability for fallback instructors
          const instructorsWithAvailability = await Promise.all(
            specialtyInstructors.map(async (instructor) => {
              try {
                // Get future availability (next 30 days)
                const today = new Date().toISOString().split('T')[0];
                const futureDate = new Date();
                futureDate.setDate(futureDate.getDate() + 30);
                const endDate = futureDate.toISOString().split('T')[0];

                const availabilityResponse = await fetch(
                  buildApiUrl(`/admin/instructor-availability?instructor_id=${instructor.instructor_id}&date_from=${today}&date_to=${endDate}`)
                );

                if (availabilityResponse.ok) {
                  const availabilityData = await availabilityResponse.json();
                  const hasAvailability = availabilityData.availability && availabilityData.availability.length > 0;
                  
                  return hasAvailability ? instructor : null;
                } else {
                  // If we can't check availability, include the instructor to be safe
                  return instructor;
                }
              } catch (error) {
                console.error(`Error checking availability for instructor ${instructor.instructor_id}:`, error);
                // If we can't check availability, include the instructor to be safe
                return instructor;
              }
            })
          );
          
          // Filter out null entries (instructors with no availability)
          const availableInstructors = instructorsWithAvailability.filter(instructor => instructor !== null);
          
          // Also filter out instructors who have no packages
          try {
            const lessonId = lessonType.type_id || lessonType.lesson_id;
            const pkgResponse = await fetch(buildApiUrl(`/lesson-packages/${lessonId}`));
            if (pkgResponse.ok) {
              const pkgData = await pkgResponse.json();
              const pkgs = pkgData.packages || [];
              const instructorIdsWithPackages = new Set(
                pkgs.filter(p => p.instructor_id).map(p => String(p.instructor_id))
              );
              
              // Only show instructors who have their own instructor-specific packages
              const instructorsWithPackages = availableInstructors.filter(inst => {
                const instId = String(inst.instructor_id || inst.id);
                if (instId === '27') return false;
                return instructorIdsWithPackages.has(instId);
              });
              
              setInstructors(instructorsWithPackages);
              
              if (instructorsWithPackages.length === 0) {
                WebCompatibleAlert.alert('No Instructors Available', `No instructors with packages are currently offering ${lessonType.name} lessons. Please try again later or choose a different subject.`);
              }
            } else {
              setInstructors(availableInstructors);
            }
          } catch (pkgError) {
            console.error('Error checking packages in fallback:', pkgError);
            setInstructors(availableInstructors);
          }
        } else {
          WebCompatibleAlert.alert('Error', 'Failed to fetch instructors');
        }
      }
    } catch (error) {
      console.error('Error fetching instructors:', error);
      WebCompatibleAlert.alert('Error', 'Unable to load instructors');
    } finally {
      setLoading(false);
    }
  };

  const handleInstructorSelect = (instructor) => {
    setSelectedInstructor(instructor);
  };

  const handleContinue = () => {
    if (!selectedInstructor) {
      WebCompatibleAlert.alert('Selection Required', 'Please select an instructor to continue');
      return;
    }
    
    navigation.navigate('LessonPackageSelection', { 
      lessonType, 
      instructor: selectedInstructor,
      userInfo 
    });
  };

  const renderStars = (rating) => {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 !== 0;
    
    for (let i = 0; i < fullStars; i++) {
      stars.push(
        <Ionicons key={i} name="star" size={14} color="#FFD700" />
      );
    }
    
    if (hasHalfStar) {
      stars.push(
        <Ionicons key="half" name="star-half" size={14} color="#FFD700" />
      );
    }
    
    const remainingStars = 5 - Math.ceil(rating);
    for (let i = 0; i < remainingStars; i++) {
      stars.push(
        <Ionicons key={`empty-${i}`} name="star-outline" size={14} color="#FFD700" />
      );
    }
    
    return stars;
  };

  const renderInstructorCard = ({ item }) => (
    <TouchableOpacity
      style={[
        styles.instructorCard,
        selectedInstructor?.instructor_id === item.instructor_id && styles.selectedCard
      ]}
      onPress={() => handleInstructorSelect(item)}
      activeOpacity={0.95}
    >
      <View style={styles.cardHeader}>
        <View style={styles.avatarContainer}>
          {item.profile_image_url ? (
            <Image source={{ uri: item.profile_image_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={32} color="rgba(255, 255, 255, 0.8)" />
            </View>
          )}
        </View>
        
        <View style={styles.instructorInfo}>
          <Text style={styles.instructorName}>{item.full_name}</Text>
          
          <View style={styles.specialtiesContainer}>
            {item.specialties.slice(0, 3).map((specialty, index) => (
              <View key={index} style={styles.specialtyTag}>
                <Text style={styles.specialtyText}>{specialty}</Text>
              </View>
            ))}
            {item.specialties.length > 3 && (
              <Text style={styles.moreSpecialties}>+{item.specialties.length - 3} more</Text>
            )}
          </View>
        </View>
        
        <View style={styles.priceContainer}>
          <Text style={styles.priceLabel}>Lesson Price</Text>
          <Text style={styles.price}>${lessonType?.base_price || lessonType?.price || 'TBD'}</Text>
          <Text style={styles.priceUnit}>per lesson</Text>
        </View>
      </View>

      {item.bio && (
        <Text style={styles.bio} numberOfLines={3}>
          {item.bio}
        </Text>
      )}

      <View style={styles.cardFooter}>
        <View style={styles.availabilityContainer}>
          <Ionicons name="time-outline" size={16} color={BRAND_GREEN} />
          <Text style={styles.availabilityText}>
            Available {item.available_days.length} days/week
          </Text>
        </View>
        
        {selectedInstructor?.instructor_id === item.instructor_id && (
          <View style={styles.selectedBadge}>
            <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} />
            <Text style={styles.selectedText}>Selected</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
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
              <Ionicons name="people" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.headerText}>Choose Instructor</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          {/* Title */}
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Select Your Instructor</Text>
            <Text style={styles.subtitle}>Choose the perfect instructor for "{lessonType.name}"</Text>
          </View>

          {/* Progress Indicator */}
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <View style={[styles.progressStep, styles.completedStep]}>
                <Text style={styles.stepNumber}>1</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={[styles.progressStep, styles.currentStep]}>
                <Text style={styles.stepNumber}>2</Text>
              </View>
              <View style={styles.progressLine} />
              <View style={styles.progressStep}>
                <Text style={styles.stepNumber}>3</Text>
              </View>
            </View>
            <View style={styles.progressLabels}>
              <Text style={styles.progressLabel}>Lesson</Text>
              <Text style={[styles.progressLabel, styles.currentLabel]}>Instructor</Text>
              <Text style={styles.progressLabel}>Schedule</Text>
            </View>
          </View>

          {/* Instructors List */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading instructors...</Text>
            </View>
          ) : instructors.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={64} color="rgba(255, 255, 255, 0.5)" />
              <Text style={styles.emptyText}>No instructors available</Text>
              <Text style={styles.emptySubtext}>Please try again later</Text>
            </View>
          ) : (
            <View style={styles.instructorsList}>
              {/* Any Instructor Option */}
              <TouchableOpacity
                style={[
                  styles.anyInstructorCard,
                  selectedInstructor?.isAnyInstructor && styles.selectedCard
                ]}
                onPress={() => setSelectedInstructor({ instructor_id: null, full_name: 'Any Available Instructor', isAnyInstructor: true })}
              >
                <View style={styles.anyInstructorContent}>
                  <View style={styles.anyInstructorIcon}>
                    <Ionicons name="people" size={32} color={ACCENT_CYAN} />
                  </View>
                  <View style={styles.anyInstructorInfo}>
                    <Text style={styles.anyInstructorTitle}>Any Available Instructor</Text>
                    <Text style={styles.anyInstructorSubtitle}>Choose from all generic packages for {lessonType?.name}</Text>
                  </View>
                  {selectedInstructor?.isAnyInstructor && (
                    <View style={styles.selectedBadge}>
                      <Ionicons name="checkmark-circle" size={24} color={BRAND_GREEN} />
                    </View>
                  )}
                </View>
              </TouchableOpacity>
              
              <Text style={styles.orDivider}>— OR SELECT A SPECIFIC INSTRUCTOR —</Text>
              
              <FlatList
                data={instructors}
                renderItem={renderInstructorCard}
                keyExtractor={(item) => item.instructor_id.toString()}
                contentContainerStyle={styles.instructorsListContent}
                showsVerticalScrollIndicator={false}
              />
            </View>
          )}

          {/* Continue Button */}
          {selectedInstructor && (
            <View style={styles.continueContainer}>
              <TouchableOpacity
                style={styles.continueButton}
                onPress={handleContinue}
              >
                <Text style={styles.continueButtonText}>Continue to Scheduling</Text>
                <Ionicons name="arrow-forward" size={20} color="#ffffff" />
              </TouchableOpacity>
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
    paddingHorizontal: 20,
    paddingVertical: 12,
    paddingTop: 45,
    marginBottom: 12,
  },
  backButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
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
    color: '#0f172a',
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
    color: '#0f172a',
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
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginTop: 4,
  },
  progressContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  progressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  progressStep: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  completedStep: {
    backgroundColor: BRAND_GREEN,
    borderColor: BRAND_GREEN,
  },
  currentStep: {
    backgroundcolor: ACCENT_CYAN,
    bordercolor: ACCENT_CYAN,
  },
  stepNumber: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 14,
  },
  progressLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 8,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  progressLabel: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  currentLabel: {
    color: '#0f172a',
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
    color: '#0f172a',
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
    color: '#0f172a',
    marginTop: 20,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 16,
    color: '#475569',
    marginTop: 8,
    textAlign: 'center',
  },
  instructorsList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  instructorsListContent: {
    paddingBottom: 100,
  },
  anyInstructorCard: {
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 16,
  },
  anyInstructorContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  anyInstructorIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  anyInstructorInfo: {
    flex: 1,
  },
  anyInstructorTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
  },
  anyInstructorSubtitle: {
    fontSize: 13,
    color: '#475569',
  },
  orDivider: {
    color: '#475569',
    fontSize: 12,
    textAlign: 'center',
    marginVertical: 16,
    letterSpacing: 1,
  },
  instructorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  selectedCard: {
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    backgroundColor: 'rgba(122, 193, 67, 0.3)',
  },
  cardHeader: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  instructorInfo: {
    flex: 1,
    marginRight: 12,
  },
  instructorName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  starsContainer: {
    flexDirection: 'row',
    marginRight: 8,
  },
  ratingText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  specialtiesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  specialtyTag: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 6,
    marginBottom: 4,
  },
  specialtyText: {
    fontSize: 11,
    color: '#0f172a',
    fontWeight: '600',
  },
  moreSpecialties: {
    fontSize: 11,
    color: '#475569',
    fontStyle: 'italic',
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  price: {
    fontSize: 18,
    fontWeight: '700',
    color: BRAND_GREEN,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  priceUnit: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  bio: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  availabilityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  availabilityText: {
    fontSize: 12,
    color: '#475569',
    marginLeft: 6,
    fontWeight: '500',
  },
  selectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(122, 193, 67, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  selectedText: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '600',
    marginLeft: 4,
  },
  continueContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 32,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ACCENT_CYAN,
    paddingVertical: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  continueButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
});

export default InstructorSelectionScreen;
