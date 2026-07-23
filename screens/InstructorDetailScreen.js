import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  RefreshControl,
  Image,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';

const InstructorDetailScreen = ({ navigation, route }) => {
  const { instructorId } = route.params;
  const [instructor, setInstructor] = useState(null);
  const [lessonTypes, setLessonTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('info'); // 'info', 'specialties', 'availability', 'reviews'
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchInstructorDetails();
    fetchLessonTypes();
  }, [instructorId]);

  const fetchInstructorDetails = async () => {
    try {
      setLoading(true);
      const url = buildApiUrl(`/instructor-details/${instructorId}`);
    //  console.log('Fetching instructor details from:', url);

      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setInstructor(data.instructor);
    //    console.log('Fetched instructor details:', data.instructor);
    //    console.log('Time slots data:', data.instructor.time_slots);
      } else {
        console.error('Failed to fetch instructor details:', data);
        Alert.alert('Error', data.error || 'Failed to fetch instructor details');
      }
    } catch (error) {
      console.error('Error fetching instructor details:', error);
      Alert.alert('Error', 'Network error while fetching instructor details');
    } finally {
      setLoading(false);
    }
  };

  const fetchLessonTypes = async () => {
    try {
      const response = await fetch(buildApiUrl('/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setLessonTypes(data.lesson_types || []);
      }
    } catch (error) {
      console.error('Error fetching lesson types:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchInstructorDetails();
    await fetchLessonTypes();
    setRefreshing(false);
  };

  const renderStars = (rating) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <Ionicons
          key={i}
          name={i <= rating ? 'star' : 'star-outline'}
          size={16}
          color="#FFD700"
        />
      );
    }
    return stars;
  };

  const formatTimeSlot = (timeSlot) => {
    const formatTime = (time) => {
      const [hours, minutes] = time.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour % 12 || 12;
      return `${displayHour}:${minutes} ${ampm}`;
    };

    return `${formatTime(timeSlot.start_time)} - ${formatTime(timeSlot.end_time)}`;
  };

  const renderInfoTab = () => (
    <View style={styles.tabContent}>
      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>Contact Information</Text>
        <View style={styles.infoRow}>
          <Ionicons name="mail" size={20} color="#0284c7" />
          <Text style={styles.infoText}>{instructor.email}</Text>
        </View>
        {instructor.phone && (
          <View style={styles.infoRow}>
            <Ionicons name="call" size={20} color="#0284c7" />
            <Text style={styles.infoText}>{instructor.phone}</Text>
          </View>
        )}
        <View style={styles.infoRow}>
          <Ionicons name="cash" size={20} color="#7AC143" />
          <Text style={styles.infoText}>
            {lessonTypes.length > 0 
              ? `Lesson pricing: $${Math.min(...lessonTypes.map(lt => lt.base_price))}-$${Math.max(...lessonTypes.map(lt => lt.base_price))} per session`
              : 'Lesson pricing varies by type'
            }
          </Text>
        </View>
      </View>

      {instructor.bio && (
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Biography</Text>
          <Text style={styles.bioText}>{instructor.bio}</Text>
        </View>
      )}
    </View>
  );

  const renderSpecialtiesTab = () => (
    <View style={styles.tabContent}>
      {instructor.specialties && instructor.specialties.length > 0 ? (
        instructor.specialties.map((specialty, index) => (
          <View key={index} style={styles.specialtyCard}>
            <View style={styles.specialtyHeader}>
              <Text style={styles.specialtyName}>{specialty.name}</Text>
              {specialty.icon && (
                <MaterialIcons name={specialty.icon} size={24} color="#0284c7" />
              )}
            </View>
            {specialty.description && (
              <Text style={styles.specialtyDescription}>{specialty.description}</Text>
            )}
          </View>
        ))
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="school-outline" size={48} color="rgba(255, 255, 255, 0.6)" />
          <Text style={styles.emptyText}>No specialties listed</Text>
        </View>
      )}
    </View>
  );

  const renderAvailabilityTab = () => (
    <View style={styles.tabContent}>
      {instructor.time_slots && instructor.time_slots.length > 0 ? (
        <View style={styles.availabilityCard}>
          <Text style={styles.sectionTitle}>Available Time Slots</Text>
          {instructor.time_slots.map((slot, index) => (
            <View key={index} style={styles.timeSlotRow}>
              <View style={styles.dateTimeContainer}>
                <Text style={styles.dayText}>{slot.day_of_week.charAt(0).toUpperCase() + slot.day_of_week.slice(1)}</Text>
                {slot.availability_date && (
                  <Text style={styles.dateText}>
                    {new Date(slot.availability_date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </Text>
                )}
              </View>
              <Text style={styles.timeText}>{formatTimeSlot(slot)}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={48} color="rgba(255, 255, 255, 0.6)" />
          <Text style={styles.emptyText}>No availability information</Text>
        </View>
      )}
    </View>
  );

  const renderReviewsTab = () => (
    <View style={styles.tabContent}>
      {instructor.reviews && instructor.reviews.length > 0 ? (
        instructor.reviews.map((review, index) => (
          <View key={index} style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.reviewerName}>{review.reviewer_name}</Text>
              <View style={styles.starsContainer}>
                {renderStars(review.rating)}
              </View>
            </View>
            <Text style={styles.reviewText}>{review.review_text}</Text>
            <Text style={styles.reviewDate}>
              {new Date(review.created_at).toLocaleDateString()}
            </Text>
          </View>
        ))
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubble-outline" size={48} color="rgba(255, 255, 255, 0.6)" />
          <Text style={styles.emptyText}>No reviews yet</Text>
        </View>
      )}
    </View>
  );

  if (loading) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Instructor Details</Text>
          </View>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0f172a" />
            <Text style={styles.loadingText}>Loading instructor details...</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (!instructor) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Instructor Details</Text>
          </View>
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle" size={64} color="rgba(255, 255, 255, 0.7)" />
            <Text style={styles.errorText}>Instructor not found</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Instructor Details</Text>
        </View>

        {/* Instructor Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileImageContainer}>
            {instructor.profile_image_url ? (
              <Image source={{ uri: instructor.profile_image_url }} style={styles.profileImage} />
            ) : (
              <View style={styles.defaultProfileImage}>
                <Ionicons name="person" size={40} color="#0284c7" />
              </View>
            )}
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.instructorName}>{instructor.full_name}</Text>
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScrollView}>
            {[
              { key: 'info', label: 'Info', icon: 'information-circle' },
              { key: 'specialties', label: 'Specialties', icon: 'school' },
              { key: 'availability', label: 'Schedule', icon: 'calendar' },
              { key: 'reviews', label: 'Reviews', icon: 'chatbubble' },
            ].map((tab) => (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, activeTab === tab.key && styles.activeTab]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Ionicons 
                  name={tab.icon} 
                  size={20} 
                  color={activeTab === tab.key ? '#fff' : 'rgba(255, 255, 255, 0.7)'} 
                />
                <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Tab Content */}
        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {activeTab === 'info' && renderInfoTab()}
          {activeTab === 'specialties' && renderSpecialtiesTab()}
          {activeTab === 'availability' && renderAvailabilityTab()}
          {activeTab === 'reviews' && renderReviewsTab()}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
  },
  backButton: {
    backgroundColor: 'rgba(2, 132, 199, 0.25)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 40, // Compensate for back button width
  },
  profileCard: {
    backgroundColor: '#ffffff',
    marginHorizontal: 20,
    marginBottom: 20,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  profileImageContainer: {
    marginRight: 16,
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  defaultProfileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  starsContainer: {
    flexDirection: 'row',
    marginRight: 8,
  },
  ratingText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '500',
  },
  tabContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  tabScrollView: {
    flexGrow: 0,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  activeTab: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderColor: '#0284c7',
  },
  tabText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  activeTabText: {
    color: '#0f172a',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  tabContent: {
    paddingBottom: 20,
  },
  infoCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  infoText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 12,
  },
  bioText: {
    color: '#475569',
    fontSize: 16,
    lineHeight: 24,
  },
  specialtyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  specialtyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  specialtyName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
  },
  specialtyDescription: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
  },
  availabilityCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  timeSlotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  dateTimeContainer: {
    flex: 1,
  },
  dayText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  dateText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  timeText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '500',
  },
  reviewCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewerName: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  reviewText: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  reviewDate: {
    color: '#475569',
    fontSize: 12,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: '#475569',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
});

export default InstructorDetailScreen;
