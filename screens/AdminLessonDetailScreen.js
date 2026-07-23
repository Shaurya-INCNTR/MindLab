import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  FlatList,
  Modal,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#7C3AED';
const LIGHT_GRAY = '#ffffff';

const AdminLessonDetailScreen = ({ route, navigation }) => {
  const { lesson: initialLesson } = route.params;
  const [lesson, setLesson] = useState(initialLesson);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('details');
  const [enrollmentTab, setEnrollmentTab] = useState('active'); // 'active' or 'cancelled'
  
  // Enrollment modal state
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false);
  const [availableStudents, setAvailableStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
   // console.log('AdminLessonDetailScreen - Initial lesson data:', lesson);
    if (lesson?.lesson_id) {
     // console.log('Fetching enrollments for lesson ID:', lesson.lesson_id);
      fetchLessonEnrollments();
    } else {
      console.warn('No lesson_id found in lesson data:', lesson);
    }
  }, [lesson?.lesson_id]);

  // Handle refresh when returning from payment screen
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (route.params?.refresh) {
        fetchLessonEnrollments();
        // Clear the refresh param to prevent unnecessary refreshes
        navigation.setParams({ refresh: undefined });
      }
    });

    return unsubscribe;
  }, [navigation, route.params?.refresh]);

  const fetchLessonEnrollments = async () => {
    try {
      setEnrollmentsLoading(true);
     // console.log('Fetching enrollments for lesson:', lesson.lesson_id);
      
      // Use the specific endpoint for lesson enrollments
      const url = buildApiUrl(`/private-lessons/${lesson.lesson_id}/enrollments`);
     // console.log('Enrollments URL:', url);
      
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
       // console.log('Enrollments data:', data);
        setEnrollments(data.enrollments || []);
      } else {
        console.error('Failed to fetch enrollments:', response.status, response.statusText);
        setEnrollments([]);
      }
    } catch (error) {
      console.error('Error fetching lesson enrollments:', error);
      setEnrollments([]);
    } finally {
      setEnrollmentsLoading(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#ff9500';
      case 'confirmed': return BRAND_GREEN;
      case 'completed': return DEEP_PURPLE;
      case 'cancelled': return '#ff3b30';
      default: return '#666';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Not set';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatAgeRestriction = () => {
    if (!lesson.has_age_restriction) return 'No age restrictions';
    
    const minAge = lesson.min_age || 0;
    const maxAge = lesson.max_age;
    
    if (minAge && maxAge) {
      return `Ages ${minAge} - ${maxAge}`;
    } else if (minAge) {
      return `Ages ${minAge}+`;
    } else if (maxAge) {
      return `Ages up to ${maxAge}`;
    }
    return 'Age restrictions apply';
  };

  const formatPaymentMethods = () => {
    if (!lesson.payment_methods || lesson.payment_methods.length === 0) {
      return 'Cash';
    }
    
    if (Array.isArray(lesson.payment_methods)) {
      return lesson.payment_methods.map(method => {
        switch (method) {
          case 'credit_card': return 'Credit Card';
          case 'cash': return 'Cash';
          case 'check': return 'Check';
          case 'venmo': return 'Venmo';
          case 'paypal': return 'PayPal';
          default: return method.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
        }
      }).join(', ');
    }
    
    return lesson.payment_methods;
  };

  const handleEditLesson = () => {
    navigation.navigate('TutoringManagement', { editLesson: lesson });
  };

  const handleStudentClick = (enrollment) => {
    // Navigate to StudentDetail screen with student information
   // console.log('Navigating to student detail for:', enrollment.student_id, enrollment.student_name);
    navigation.navigate('StudentDetail', { 
      studentId: enrollment.student_id,
      studentName: enrollment.student_name || `${enrollment.student_first_name || ''} ${enrollment.student_last_name || ''}`.trim() || `Student #${enrollment.student_id}`
    });
  };

  const handleEnrollStudent = () => {
    setShowEnrollmentModal(true);
    fetchAvailableStudents();
  };

  const handleCancelEnrollment = (enrollment) => {
    WebCompatibleAlert.alert(
      'Cancel Enrollment',
      `Are you sure you want to cancel the enrollment for ${enrollment.student_name || 'this student'}?`,
      [
        { text: 'Keep Enrollment', style: 'cancel' },
        {
          text: 'Cancel Enrollment',
          style: 'destructive',
          onPress: () => confirmCancelEnrollment(enrollment)
        }
      ]
    );
  };

  const confirmCancelEnrollment = async (enrollment) => {
    try {
      setLoading(true);
      
     // console.log('Cancelling enrollment:', enrollment.booking_id);
      
      // Use PUT method to update enrollment status to 'cancelled'
      const response = await fetch(
        buildApiUrl(`/private-lesson-enrollments/${enrollment.booking_id}`),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: 'cancelled'
          })
        }
      );

     // console.log('Cancel enrollment response status:', response.status);

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Enrollment cancelled successfully');
        // Refresh enrollments
        fetchLessonEnrollments();
      } else {
        // Check if response is JSON before parsing
        const contentType = response.headers.get('content-type');
       // console.log('Response content-type:', contentType);
        
        if (contentType && contentType.includes('application/json')) {
          const data = await response.json();
          WebCompatibleAlert.alert('Error', data.error || `Failed to cancel enrollment (${response.status})`);
        } else {
          // Response is not JSON, probably HTML error page
          const text = await response.text();
         // console.log('Non-JSON response:', text.substring(0, 200));
          WebCompatibleAlert.alert('Error', `Server error (${response.status}). Please try again.`);
        }
      }
    } catch (error) {
      console.error('Error cancelling enrollment:', error);
      if (error.message.includes('JSON Parse error')) {
        WebCompatibleAlert.alert('Error', 'Server returned an invalid response. Please try again.');
      } else {
        WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableStudents = async () => {
    try {
      setStudentsLoading(true);
      
      // Get all students
      const studentsResponse = await fetch(buildApiUrl('/students'));
      const studentsData = await studentsResponse.json();
      
      if (studentsResponse.ok && studentsData.students) {
        // Filter out students who have active enrollments (exclude only non-cancelled enrollments)
        const activeEnrolledStudentIds = enrollments
          .filter(e => e.status !== 'cancelled')
          .map(e => e.student_id);
        const available = studentsData.students.filter(
          student => !activeEnrolledStudentIds.includes(student.users_id)
        );
        setAvailableStudents(available);
      } else {
        setAvailableStudents([]);
      }
    } catch (error) {
      console.error('Error fetching available students:', error);
      setAvailableStudents([]);
      WebCompatibleAlert.alert('Error', 'Failed to load students');
    } finally {
      setStudentsLoading(false);
    }
  };

  const confirmEnrollment = async () => {
    if (!selectedStudent) return;

    // Navigate to PaymentScreen instead of directly enrolling
    setShowEnrollmentModal(false);
    navigation.navigate('Payment', {
      lesson: lesson,
      student: selectedStudent,
      enrollmentData: {
        lesson_id: lesson.lesson_id,
        student_id: selectedStudent.users_id,
        status: 'pending'
      }
    });
    setSelectedStudent(null);
  };

  // Helper functions for filtering enrollments
  const getActiveEnrollments = () => {
    return enrollments.filter(enrollment => 
      enrollment.status !== 'cancelled'
    );
  };

  const getCancelledEnrollments = () => {
    return enrollments.filter(enrollment => 
      enrollment.status === 'cancelled'
    );
  };

  const getCurrentEnrollments = () => {
    return enrollmentTab === 'active' ? getActiveEnrollments() : getCancelledEnrollments();
  };

  const renderDetailRow = (icon, label, value, valueStyle = {}) => (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={20} color={DEEP_PURPLE} />
      </View>
      <View style={styles.detailContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, valueStyle]}>{value}</Text>
      </View>
    </View>
  );

  const renderTabButton = (tabKey, tabLabel, icon) => (
    <TouchableOpacity
      key={tabKey}
      style={[styles.tabButton, activeTab === tabKey && styles.activeTabButton]}
      onPress={() => setActiveTab(tabKey)}
    >
      <Ionicons 
        name={icon} 
        size={20} 
        color={activeTab === tabKey ? '#fff' : 'rgba(255, 255, 255, 0.7)'} 
      />
      <Text style={[styles.tabButtonText, activeTab === tabKey && styles.activeTabButtonText]}>
        {tabLabel}
      </Text>
      {tabKey === 'enrollments' && getActiveEnrollments().length > 0 && (
        <View style={styles.tabBadge}>
          <Text style={styles.tabBadgeText}>{getActiveEnrollments().length}</Text>
        </View>
      )}
    </TouchableOpacity>
  );

  const renderEnrollmentItem = ({ item: enrollment }) => (
    <View style={styles.enrollmentItem}>
      <TouchableOpacity
        style={styles.enrollmentContent}
        onPress={() => handleStudentClick(enrollment)}
      >
        <View style={styles.enrollmentHeader}>
          <View style={styles.studentInfo}>
            <Text style={styles.studentName}>
              {enrollment.is_dependent_booking 
                ? `${enrollment.dependent_name || 'Dependent'}` 
                : (enrollment.student_name || `${enrollment.student_first_name || ''} ${enrollment.student_last_name || ''}`.trim() || `Student #${enrollment.student_id}`)}
            </Text>
            {enrollment.is_dependent_booking && (
              <View style={styles.dependentBadgeRow}>
                <View style={styles.dependentBadge}>
                  <Ionicons name="people" size={12} color="#fff" />
                  <Text style={styles.dependentBadgeText}>Dependent</Text>
                </View>
                <Text style={styles.parentInfoText}>
                  Parent: {enrollment.parent_name} ({enrollment.parent_email})
                </Text>
              </View>
            )}
            <Text style={styles.studentId}>ID: {enrollment.student_id}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(enrollment.status) }]}>
            <Text style={styles.statusText}>{enrollment.status?.toUpperCase()}</Text>
          </View>
        </View>
        
        <View style={styles.enrollmentMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color="rgba(255, 255, 255, 0.8)" />
            <Text style={styles.metaText}>
              Enrolled: {formatDate(enrollment.created_at)}
            </Text>
          </View>
          
          {enrollment.lesson_date && (
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color="rgba(255, 255, 255, 0.8)" />
              <Text style={styles.metaText}>
                Lesson: {formatDate(enrollment.lesson_date)}
              </Text>
            </View>
          )}
          
          {enrollment.student_notes && (
            <View style={styles.metaItem}>
              <Ionicons name="document-text-outline" size={14} color="rgba(255, 255, 255, 0.8)" />
              <Text style={styles.metaText} numberOfLines={1}>
                Note: {enrollment.student_notes}
              </Text>
            </View>
          )}
        </View>
        
        <View style={styles.enrollmentFooter}>
          <Text style={styles.bookingId}>Booking #{enrollment.booking_id}</Text>
          <Ionicons name="chevron-forward" size={18} color="rgba(15, 23, 42, 0.6)" />
        </View>
      </TouchableOpacity>
      
      {/* Cancel Enrollment Button */}
      {enrollment.status !== 'cancelled' && (
        <View style={styles.enrollmentActions}>
          <TouchableOpacity
            style={styles.cancelEnrollmentButton}
            onPress={() => handleCancelEnrollment(enrollment)}
          >
            <LinearGradient
              colors={['#ff4757', '#ff3742']}
              style={styles.cancelButtonGradient}
            >
              <Ionicons name="close-circle" size={16} color="#fff" />
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={DEEP_PURPLE} />
          <Text style={styles.loadingText}>Loading lesson details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.container}
    >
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
          <TouchableOpacity
            style={styles.editHeaderButton}
            onPress={handleEditLesson}
          >
            <Ionicons name="pencil" size={20} color="#0f172a" />
          </TouchableOpacity>
          </View>
        </View>

        <View style={styles.content}>
        {/* Lesson Header */}
        <View style={styles.lessonHeader}>
          <View style={styles.lessonTitleContainer}>
            <Text style={styles.lessonName}>{lesson.name}</Text>
            <View style={styles.lessonMeta}>
              <Text style={styles.lessonCategory}>{lesson.category}</Text>
              <View style={[styles.visibilityBadge, { backgroundColor: lesson.is_visible ? BRAND_GREEN : '#999' }]}>
                <Text style={styles.visibilityText}>
                  {lesson.is_visible ? 'Visible' : 'Hidden'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          {renderTabButton('details', 'Details', 'information-circle-outline')}
          {renderTabButton('enrollments', 'Enrollments', 'people-outline')}
        </View>

        {/* Tab Content */}
        {activeTab === 'details' ? (
          <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
            {/* Description */}
            {lesson.description && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Description</Text>
                <Text style={styles.description}>{lesson.description}</Text>
              </View>
            )}

            {/* Basic Information */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Basic Information</Text>
              {renderDetailRow('time', 'Duration', `${lesson.duration} hour${lesson.duration !== 1 ? 's' : ''}`)}
              {renderDetailRow('cash', 'Price', `$${parseFloat(lesson.price || 0).toFixed(2)}`, { color: BRAND_GREEN, fontWeight: 'bold' })}
              {renderDetailRow('people', 'Age Restrictions', formatAgeRestriction())}
              {lesson.has_age_restriction && renderDetailRow('calendar', 'Age Calculation', lesson.age_calculation_date === 'purchase' ? 'On purchase date' : 'On lesson date')}
            </View>

            {/* Booking Information */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Booking Information</Text>
              {renderDetailRow('clock', 'Availability Increment', `${lesson.availability_increment || 60} minutes`)}
              {renderDetailRow('card', 'Payment Methods', formatPaymentMethods())}
              {renderDetailRow('receipt', 'Ledger Code', lesson.ledger_code || '0000')}
            </View>

            {/* System Information */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>System Information</Text>
              {renderDetailRow('finger-print', 'Lesson ID', lesson.lesson_id)}
              {renderDetailRow('calendar', 'Created', formatDate(lesson.created_at))}
              {lesson.updated_at && renderDetailRow('refresh', 'Last Updated', formatDate(lesson.updated_at))}
            </View>

            {/* Action Buttons */}
            <View style={styles.actionSection}>
              <TouchableOpacity
                style={styles.editButton}
                onPress={handleEditLesson}
              >
                <LinearGradient
                  colors={[ACCENT_CYAN, '#00a0cc']}
                  style={styles.actionButtonGradient}
                >
                  <Ionicons name="pencil" size={20} color="#fff" />
                  <Text style={styles.actionButtonText}>Edit Lesson</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
          <View style={styles.enrollmentsContainer}>
            {/* Enrollments Tab Content */}
            <View style={styles.enrollmentsHeader}>
              <Text style={styles.enrollmentsTitle}>Student Enrollments</Text>
              <View style={styles.enrollmentsHeaderRight}>
                {enrollmentsLoading ? (
                  <ActivityIndicator size="small" color={DEEP_PURPLE} />
                ) : (
                  <Text style={styles.enrollmentsCount}>
                    {getActiveEnrollments().length} active student{getActiveEnrollments().length !== 1 ? 's' : ''}
                  </Text>
                )}
                <TouchableOpacity
                  style={styles.enrollButton}
                  onPress={handleEnrollStudent}
                >
                  <LinearGradient
                    colors={[BRAND_GREEN, '#6bb33a']}
                    style={styles.enrollButtonGradient}
                  >
                    <Ionicons name="person-add" size={16} color="#fff" />
                    <Text style={styles.enrollButtonText}>Enroll</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>

            {/* Enrollment Sub-tabs */}
            <View style={styles.enrollmentTabs}>
              <TouchableOpacity
                style={[
                  styles.enrollmentTabButton,
                  enrollmentTab === 'active' && styles.enrollmentTabButtonActive
                ]}
                onPress={() => setEnrollmentTab('active')}
              >
                <Text style={[
                  styles.enrollmentTabText,
                  enrollmentTab === 'active' && styles.enrollmentTabTextActive
                ]}>
                  Active ({getActiveEnrollments().length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.enrollmentTabButton,
                  enrollmentTab === 'cancelled' && styles.enrollmentTabButtonActive
                ]}
                onPress={() => setEnrollmentTab('cancelled')}
              >
                <Text style={[
                  styles.enrollmentTabText,
                  enrollmentTab === 'cancelled' && styles.enrollmentTabTextActive
                ]}>
                  Cancelled ({getCancelledEnrollments().length})
                </Text>
              </TouchableOpacity>
            </View>
            
            {enrollmentsLoading ? (
              <View style={styles.enrollmentsLoading}>
                <ActivityIndicator size="large" color={DEEP_PURPLE} />
                <Text style={styles.enrollmentsLoadingText}>Loading enrollments...</Text>
              </View>
            ) : getCurrentEnrollments().length === 0 ? (
              <View style={styles.noEnrollments}>
                <MaterialIcons name="school" size={48} color="rgba(255, 255, 255, 0.3)" />
                <Text style={styles.noEnrollmentsText}>
                  {enrollmentTab === 'active' ? 'No active enrollments' : 'No cancelled enrollments'}
                </Text>
                <Text style={styles.noEnrollmentsSubtext}>
                  {enrollmentTab === 'active' 
                    ? 'No students are currently enrolled in this lesson.'
                    : 'No enrollments have been cancelled for this lesson.'}
                </Text>
              </View>
            ) : (
              <FlatList
                data={getCurrentEnrollments()}
                renderItem={renderEnrollmentItem}
                keyExtractor={(item) => item.booking_id.toString()}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.enrollmentsList}
                style={styles.enrollmentsFlatList}
              />
            )}
          </View>
        )}
      </View>

      {/* Enrollment Modal */}
      <Modal
        visible={showEnrollmentModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.modalContainer}
        >
          <SafeAreaView style={{ flex: 1 }}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowEnrollmentModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Enroll Student</Text>
              <TouchableOpacity
                onPress={confirmEnrollment}
                disabled={!selectedStudent}
                style={[styles.modalSaveButton, (!selectedStudent) && styles.modalSaveButtonDisabled]}
              >
                <Text style={[styles.modalSaveText, (!selectedStudent) && styles.modalSaveTextDisabled]}>
                  Continue to Payment
                </Text>
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalContent}>
              <Text style={styles.modalSubtitle}>
                Select a student to enroll in "{lesson.name}"
              </Text>
              
              {studentsLoading ? (
                <View style={styles.modalLoading}>
                  <ActivityIndicator size="large" color={DEEP_PURPLE} />
                  <Text style={styles.modalLoadingText}>Loading students...</Text>
                </View>
              ) : availableStudents.length === 0 ? (
                <View style={styles.modalEmpty}>
                  <MaterialIcons name="school" size={48} color="rgba(255, 255, 255, 0.3)" />
                  <Text style={styles.modalEmptyText}>No available students</Text>
                  <Text style={styles.modalEmptySubtext}>
                    All students are already enrolled in this lesson or no students exist.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={availableStudents}
                  keyExtractor={(item) => item.users_id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.studentOption,
                        selectedStudent?.users_id === item.users_id && styles.studentOptionSelected
                      ]}
                      onPress={() => setSelectedStudent(item)}
                    >
                      <View style={styles.studentOptionContent}>
                        <Text style={[
                          styles.studentOptionName,
                          selectedStudent?.users_id === item.users_id && styles.studentOptionNameSelected
                        ]}>
                          {item.firstname} {item.lastname}
                        </Text>
                        <Text style={[
                          styles.studentOptionEmail,
                          selectedStudent?.users_id === item.users_id && styles.studentOptionEmailSelected
                        ]}>
                          {item.email}
                        </Text>
                      </View>
                      <View style={[
                        styles.studentOptionRadio,
                        selectedStudent?.users_id === item.users_id && styles.studentOptionRadioSelected
                      ]}>
                        {selectedStudent?.users_id === item.users_id && (
                          <View style={styles.studentOptionRadioInner} />
                        )}
                      </View>
                    </TouchableOpacity>
                  )}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.studentsList}
                />
              )}
            </View>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#1e293b',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  header: {
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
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
    backgroundColor: 'rgba(124, 58, 237, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  editHeaderButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ACCENT_CYAN,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  content: {
    flex: 1,
  },
  lessonHeader: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 20,
    marginTop: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  lessonTitleContainer: {
    alignItems: 'center',
  },
  lessonName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 12,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  lessonMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lessonCategory: {
    fontSize: 16,
    color: ACCENT_CYAN,
    fontWeight: '600',
  },
  visibilityBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  visibilityText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: 'bold',
  },
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  description: {
    fontSize: 16,
    color: '#1e293b',
    lineHeight: 24,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  detailIcon: {
    width: 40,
    alignItems: 'center',
    marginTop: 2,
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '500',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollmentsSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  enrollmentsCount: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: '500',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 4,
    marginHorizontal: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 6,
  },
  activeTabButton: {
    backgroundColor: '#e2e8f0',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  tabButtonText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  activeTabButtonText: {
    color: '#0f172a',
    fontWeight: '600',
  },
  tabBadge: {
    backgroundColor: DEEP_PURPLE,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 4,
  },
  tabBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  tabContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  enrollmentsContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  enrollmentsFlatList: {
    flex: 1,
  },
  enrollmentsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  enrollmentsHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  enrollmentsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollButton: {
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  enrollButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  enrollButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  enrollmentsList: {
    paddingBottom: 20,
  },
  enrollmentItem: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  enrollmentContent: {
    padding: 16,
  },
  enrollmentActions: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  cancelEnrollmentButton: {
    borderRadius: 8,
    overflow: 'hidden',
    alignSelf: 'flex-end',
    marginTop: 8,
    shadowColor: '#ff4757',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  cancelButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  cancelButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  enrollmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  studentInfo: {
    flex: 1,
    marginRight: 12,
  },
  studentName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  studentId: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  dependentBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
    marginBottom: 2,
  },
  dependentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6366f1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 4,
  },
  dependentBadgeText: {
    fontSize: 11,
    color: '#fff',
    fontWeight: '600',
  },
  parentInfoText: {
    fontSize: 11,
    color: '#475569',
    fontStyle: 'italic',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  enrollmentMeta: {
    gap: 8,
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
    color: '#475569',
    flex: 1,
  },
  enrollmentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  bookingId: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  enrollmentsLoading: {
    padding: 40,
    alignItems: 'center',
  },
  enrollmentsLoadingText: {
    fontSize: 16,
    color: '#1e293b',
    marginTop: 12,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  noEnrollments: {
    padding: 40,
    alignItems: 'center',
  },
  noEnrollmentsText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 12,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  noEnrollmentsSubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollmentTabs: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    margin: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  enrollmentTabButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  enrollmentTabButtonActive: {
    backgroundColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  enrollmentTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  enrollmentTabTextActive: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  actionSection: {
    marginTop: 20,
    marginBottom: 40,
  },
  editButton: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  actionButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  modalCancelText: {
    fontSize: 16,
    color: '#0284c7',
    fontWeight: '600',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalSaveButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: BRAND_GREEN,
  },
  modalSaveButtonDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  modalSaveText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  modalSaveTextDisabled: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#1e293b',
    marginBottom: 20,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  modalLoadingText: {
    fontSize: 16,
    color: '#1e293b',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  modalEmptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 16,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  modalEmptySubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  studentsList: {
    paddingBottom: 20,
  },
  studentOption: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  studentOptionSelected: {
    backgroundColor: 'rgba(122, 193, 67, 0.3)',
    borderColor: BRAND_GREEN,
    borderWidth: 2,
  },
  studentOptionContent: {
    flex: 1,
  },
  studentOptionName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  studentOptionNameSelected: {
    color: '#0f172a',
  },
  studentOptionEmail: {
    fontSize: 14,
    color: '#475569',
  },
  studentOptionEmailSelected: {
    color: '#1e293b',
  },
  studentOptionRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentOptionRadioSelected: {
    borderColor: '#fff',
    backgroundColor: BRAND_GREEN,
  },
  studentOptionRadioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
});

export default AdminLessonDetailScreen;
