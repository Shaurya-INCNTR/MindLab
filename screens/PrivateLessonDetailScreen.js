import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#7C3AED';
const LIGHT_GRAY = '#f8f9fa';

const PrivateLessonDetailScreen = ({ route, navigation }) => {
  const { lesson, userData } = route.params;
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [notes, setNotes] = useState('');

  const handleEnroll = async () => {
    try {
      setEnrolling(true);
      
      // Try to get user info from route params first, then AsyncStorage
      let user = userData;
      if (!user || !user.users_id) {
        const userInfo = await AsyncStorage.getItem('userInfo');
        //console.log('Raw userInfo from AsyncStorage:', userInfo);
        
        if (!userInfo) {
          Alert.alert('Error', 'Please log in again');
          return;
        }
        
        user = JSON.parse(userInfo);
      }
      
     // console.log('User object being used:', user);
      /*console.log('User ID field check:', {
        users_id: user.users_id,
        user_id: user.user_id,
        id: user.id,
        allKeys: Object.keys(user)
      });*/
      
      // Check for different possible user ID field names
      const studentId = user.users_id || user.user_id || user.id;
      if (!studentId) {
        Alert.alert('Error', 'User ID not found. Please log in again.');
        return;
      }
      
      const enrollmentData = {
        lesson_id: lesson.lesson_id,
        student_id: studentId,
        student_notes: notes.trim() || null,
        status: 'pending'
      };

      //console.log('Enrollment data being sent:', enrollmentData);

      const response = await fetch(buildApiUrl('/private-lesson-enrollments'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(enrollmentData),
      });

      const data = await response.json();

      if (response.ok) {
        setShowEnrollModal(false);
        setNotes('');
        Alert.alert(
          'Enrollment Successful!',
          'Your enrollment request has been submitted. We will contact you soon to schedule your lesson.',
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack()
            }
          ]
        );
      } else {
        Alert.alert('Error', data.error || 'Failed to enroll in lesson');
      }
    } catch (error) {
      console.error('Error enrolling in lesson:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setEnrolling(false);
    }
  };

  const formatPaymentMethods = (methods) => {
    if (!methods || !Array.isArray(methods)) return 'Cash';
    return methods.map(method => {
      switch (method) {
        case 'credit_card': return 'Credit Card';
        case 'cash': return 'Cash';
        case 'check': return 'Check';
        case 'venmo': return 'Venmo';
        case 'paypal': return 'PayPal';
        default: return method;
      }
    }).join(', ');
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Lesson Details</Text>
            <View style={{ width: 44 }} />
          </View>
        </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.mainCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.lessonName}>{lesson.name}</Text>
            <Text style={styles.lessonPrice}>${parseFloat(lesson.price || 0).toFixed(2)}</Text>
          </View>
          
          <Text style={styles.lessonCategory}>{lesson.category}</Text>
          
          {lesson.description && (
            <Text style={styles.lessonDescription}>{lesson.description}</Text>
          )}
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>Lesson Information</Text>
          
          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons name="time" size={20} color={ACCENT_CYAN} />
              <Text style={styles.infoLabel}>Duration</Text>
            </View>
            <Text style={styles.infoValue}>{parseFloat(lesson.duration || 1)} hour{parseFloat(lesson.duration || 1) !== 1 ? 's' : ''}</Text>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons name="cash" size={20} color={BRAND_GREEN} />
              <Text style={styles.infoLabel}>Price</Text>
            </View>
            <Text style={styles.infoValue}>${parseFloat(lesson.price || 0).toFixed(2)}</Text>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons name="calendar" size={20} color={DEEP_PURPLE} />
              <Text style={styles.infoLabel}>Booking Increments</Text>
            </View>
            <Text style={styles.infoValue}>{lesson.availability_increment || 60} minutes</Text>
          </View>

          {lesson.has_age_restriction && (
            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Ionicons name="people" size={20} color={ACCENT_CYAN} />
                <Text style={styles.infoLabel}>Age Requirement</Text>
              </View>
              <Text style={styles.infoValue}>
                {lesson.min_age || 0}-{lesson.max_age || '∞'} years
              </Text>
            </View>
          )}

          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons name="card" size={20} color={DEEP_PURPLE} />
              <Text style={styles.infoLabel}>Payment Methods</Text>
            </View>
            <Text style={styles.infoValue}>{formatPaymentMethods(lesson.payment_methods)}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.enrollButton}
          onPress={() => navigation.navigate('InstructorSelection', { lesson })}
        >
          <View style={styles.enrollButtonContent}>
            <MaterialIcons name="school" size={24} color="#fff" />
            <Text style={styles.enrollButtonText}>Start Booking</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </View>
        </TouchableOpacity>
      </ScrollView>

      {/* Enrollment Modal */}
      <Modal
        visible={showEnrollModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.modalContainer}>
          <SafeAreaView style={styles.modalSafeArea}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderContent}>
                <TouchableOpacity
                  style={styles.modalCloseButton}
                  onPress={() => setShowEnrollModal(false)}
                >
                  <Ionicons name="close" size={24} color="#0f172a" />
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Enroll in Lesson</Text>
                <View style={{ width: 24 }} />
              </View>
            </View>

          <ScrollView style={styles.modalContent}>
            <View style={styles.enrollmentSummary}>
              <Text style={styles.summaryTitle}>Lesson Summary</Text>
              <Text style={styles.summaryLesson}>{lesson.name}</Text>
              <Text style={styles.summaryDetails}>
                {parseFloat(lesson.duration || 1)} hour{parseFloat(lesson.duration || 1) !== 1 ? 's' : ''} • ${parseFloat(lesson.price || 0).toFixed(2)}
              </Text>
            </View>

            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Additional Notes (Optional)</Text>
              <Text style={styles.notesHint}>
                Let us know about any specific requirements, preferred times, or questions you have.
              </Text>
              <TextInput
                style={styles.notesInput}
                value={notes}
                onChangeText={setNotes}
                placeholder="Enter any notes or special requests..."
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.enrollmentInfo}>
              <View style={styles.infoBox}>
                <Ionicons name="information-circle" size={24} color={ACCENT_CYAN} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoTitle}>What happens next?</Text>
                  <Text style={styles.infoText}>
                    • Your enrollment request will be reviewed{'\n'}
                    • We'll contact you within 24 hours{'\n'}
                    • Schedule your lesson at a convenient time{'\n'}
                    • Payment will be processed before the lesson
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.confirmButton, enrolling && styles.confirmButtonDisabled]}
              onPress={handleEnroll}
              disabled={enrolling}
            >
              <View style={styles.confirmButtonContent}>
                {enrolling ? (
                  <>
                    <Text style={styles.confirmButtonText}>Enrolling...</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.confirmButtonText}>Confirm Enrollment</Text>
                    <Ionicons name="checkmark" size={20} color="#fff" />
                  </>
                )}
              </View>
            </TouchableOpacity>
          </ScrollView>
          </SafeAreaView>
        </LinearGradient>
      </Modal>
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
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  mainCard: {
    marginTop: 20,
    borderRadius: 16,
    padding: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lessonName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    marginRight: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  lessonPrice: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  lessonCategory: {
    fontSize: 16,
    color: '#475569',
    fontWeight: '600',
    marginBottom: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  lessonDescription: {
    fontSize: 16,
    color: '#1e293b',
    lineHeight: 24,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  detailsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 24,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  infoLabel: {
    fontSize: 16,
    color: '#1e293b',
    marginLeft: 12,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoValue: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollButton: {
    marginTop: 24,
    marginBottom: 40,
    borderRadius: 16,
    backgroundColor: 'rgba(245, 130, 32, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  enrollButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
  enrollButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginHorizontal: 12,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalContainer: {
    flex: 1,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: 20,
  },
  enrollmentSummary: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginTop: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  summaryLesson: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  summaryDetails: {
    fontSize: 16,
    color: '#1e293b',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  notesSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  notesLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  notesHint: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#0f172a',
    minHeight: 100,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollmentInfo: {
    marginTop: 16,
  },
  infoBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  infoTextContainer: {
    flex: 1,
    marginLeft: 16,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  infoText: {
    fontSize: 14,
    color: '#1e293b',
    lineHeight: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  confirmButton: {
    marginTop: 24,
    marginBottom: 40,
    borderRadius: 16,
    backgroundColor: 'rgba(122, 193, 67, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  confirmButtonDisabled: {
    opacity: 0.7,
    backgroundColor: 'rgba(153, 153, 153, 0.8)',
  },
  confirmButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});

export default PrivateLessonDetailScreen;
