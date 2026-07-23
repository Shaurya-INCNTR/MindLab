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
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKGROUND_GRADIENT_START = '#fafbfc';
const BACKGROUND_GRADIENT_END = '#f1f3f6';
const DARK_TEXT = '#2D3748';
const MEDIUM_TEXT = '#475569';
const CARD_SHADOW = '#1a365d';
// Match HomeScreen dark theme
const BRAND_ORANGE = '#f58220';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7ac143';
const ACCENT_BLUE = '#4299e1';
const DEEP_PURPLE = '#7C3AED';

const StudentDetailScreen = ({ navigation, route }) => {
  const { studentId, studentName, dependentId, dependentName, parentName } = route.params;
  const isDependentView = !!dependentId;
  const [student, setStudent] = useState(null);
  const [privateLessons, setPrivateLessons] = useState([]);
  const [groupEnrollments, setGroupEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lessonsLoading, setLessonsLoading] = useState(false);
  const [sectionsExpanded, setSectionsExpanded] = useState({ private: true, group: true });
  const [activeTab, setActiveTab] = useState(isDependentView ? 'lessons' : 'student'); // default to lessons for dependents
  const [refreshing, setRefreshing] = useState(false);
  const [badgesBySubject, setBadgesBySubject] = useState([]); // [{type_id, subject, skills:[{name, badge_color, level_name}]}]

  useEffect(() => {
    fetchStudentDetails();
    fetchPrivateLessons();
    fetchGroupEnrollments();
    fetchBadgesSummary();
  }, [studentId, dependentId]);

  const fetchStudentDetails = async () => {
    try {
      setLoading(true);
      const url = buildApiUrl(`/students/${studentId}`);
      // console.log(('Fetching student details from:', url);

      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setStudent(data.student);
        // console.log(('Fetched student details:', data.student);
      } else {
        console.error('Failed to fetch student details:', data);
        Alert.alert('Error', data.error || 'Failed to fetch student details');
      }
    } catch (error) {
      console.error('Error fetching student details:', error);
      Alert.alert('Error', 'Network error while fetching student details');
    } finally {
      setLoading(false);
    }
  };

  const fetchPrivateLessons = async () => {
    try {
      setLessonsLoading(true);
      let url = buildApiUrl(`/students/${studentId}/private-lessons`);
      
      if (dependentId) {
        // Viewing a specific dependent - filter to only their bookings
        url += `?dependent_id=${dependentId}`;
      } else {
        // Viewing parent profile - show ALL bookings (parent + all dependents)
        url += `?include_dependents=true`;
      }
      // console.log(('Fetching private lessons from:', url);

      const response = await fetch(url);
      const data = await response.json();

      if (response.ok) {
        setPrivateLessons(data.lessons || []);
        // console.log((`Fetched ${data.lessons?.length || 0} private lessons`);
      } else {
        console.error('Failed to fetch private lessons:', data);
        // Don't show alert for lessons failure as student info is more important
        setPrivateLessons([]);
      }
    } catch (error) {
      console.error('Error fetching private lessons:', error);
      setPrivateLessons([]);
    } finally {
      setLessonsLoading(false);
    }
  };

  const fetchBadgesSummary = async () => {
    try {
      if (!studentId) return;
      const subjParams = new URLSearchParams({ student_id: String(studentId) });
      if (dependentId) subjParams.append('dependent_id', String(dependentId));
      const subjRes = await fetch(buildApiUrl(`/learner/subjects?${subjParams.toString()}`));
      if (!subjRes.ok) { setBadgesBySubject([]); return; }
      const subjData = await subjRes.json();
      const subjects = (subjData.subjects || []).filter(s => (s.earned_count || 0) > 0);
      if (subjects.length === 0) { setBadgesBySubject([]); return; }
      const results = await Promise.all(subjects.map(async (s) => {
        const p = new URLSearchParams({ student_id: String(studentId), type_id: String(s.type_id) });
        if (dependentId) p.append('dependent_id', String(dependentId));
        try {
          const r = await fetch(buildApiUrl(`/learner/skill-progress?${p.toString()}`));
          if (!r.ok) return { ...s, skills: [] };
          const d = await r.json();
          const skills = [];
          (d.levels || []).forEach(lvl => {
            (lvl.skills || []).forEach(sk => {
              if (sk.awarded) skills.push({ name: sk.name, badge_color: sk.badge_color || BRAND_GREEN, level_name: lvl.level_name });
            });
          });
          return { ...s, skills };
        } catch (_) {
          return { ...s, skills: [] };
        }
      }));
      setBadgesBySubject(results.filter(r => r.skills.length > 0));
    } catch (e) {
      console.warn('Failed to load badges summary:', e);
      setBadgesBySubject([]);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.removeItem('userToken');
              await AsyncStorage.removeItem('userData');
              navigation.reset({
                index: 0,
                routes: [{ name: 'Login' }],
              });
            } catch (error) {
              console.error('Error during logout:', error);
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const fetchGroupEnrollments = async () => {
    try {
      let url = buildApiUrl(`/group-lessons/students/${studentId}/enrollments`);
      if (dependentId) url += `?dependent_id=${dependentId}`;
      const response = await fetch(url);
      const data = await response.json();
      if (response.ok) {
        setGroupEnrollments(data.enrollments || []);
      } else {
        setGroupEnrollments([]);
      }
    } catch (e) {
      setGroupEnrollments([]);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchStudentDetails(), fetchPrivateLessons(), fetchGroupEnrollments()]);
    setRefreshing(false);
  };

  const formatAddress = (student) => {
    if (!student) return 'N/A';
    const parts = [
      student.address_line_1,
      student.address_line_2,
      student.address_line_3,
      student.city,
      student.state,
      student.zip
    ].filter(part => part && part.trim() !== '');
    
    return parts.length > 0 ? parts.join(', ') : 'No address provided';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Not provided';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (error) {
      return dateString;
    }
  };

  const formatTime = (timeString) => {
    if (!timeString) return 'Not specified';
    try {
      // Handle HH:MM format
      const [hours, minutes] = timeString.split(':');
      const date = new Date();
      date.setHours(parseInt(hours), parseInt(minutes));
      return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      return timeString;
    }
  };

  const renderStudentInfo = () => (
    <ScrollView 
      style={styles.tabContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          colors={[ACCENT_CYAN]}
          tintColor={ACCENT_CYAN}
        />
      }
    >
      <View style={styles.infoSection}>
        <View style={styles.sectionHeader}>
          <MaterialIcons name="person" size={24} color={ACCENT_CYAN} />
          <Text style={styles.sectionTitle}>Basic Information</Text>
        </View>
        
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Full Name</Text>
            <Text style={styles.infoValue}>
              {student?.full_name || `${student?.firstname || ''} ${student?.lastname || ''}`.trim() || 'N/A'}
            </Text>
          </View>
          
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={[styles.infoValue, styles.emailText]}>{student?.email || 'N/A'}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Student ID</Text>
            <Text style={styles.infoValue}>{student?.users_id || 'N/A'}</Text>
          </View>
          
          {student?.status && (
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Status</Text>
              <Text style={[styles.infoValue, styles.statusValue]}>
                {student.status.charAt(0).toUpperCase() + student.status.slice(1)}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.infoSection}>
        <View style={styles.sectionHeader}>
          <MaterialIcons name="location-on" size={24} color={ACCENT_CYAN} />
          <Text style={styles.sectionTitle}>Address Information</Text>
        </View>
        
        <View style={styles.addressContainer}>
          <Text style={styles.addressText}>{formatAddress(student)}</Text>
        </View>
      </View>

      <View style={styles.infoSection}>
        <View style={styles.sectionHeader}>
          <MaterialIcons name="event" size={24} color={ACCENT_CYAN} />
          <Text style={styles.sectionTitle}>Account Details</Text>
        </View>
        
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Created Date</Text>
            <Text style={styles.infoValue}>{formatDate(student?.created_date)}</Text>
          </View>
          
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Last Updated</Text>
            <Text style={styles.infoValue}>{formatDate(student?.updated_date)}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );

  const renderLessonCard = (lesson, index) => (
    <View key={lesson.booking_id || index} style={styles.lessonCard}>
      <LinearGradient
        colors={['rgba(2,132,199,0.08)', 'rgba(2,132,199,0.03)']}
        style={styles.lessonCardGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.lessonCardContent}>
          <View style={styles.lessonHeader}>
            <View style={styles.lessonInfo}>
              <Text style={styles.lessonTopic}>{lesson.lesson_name || 'General Lesson'}</Text>
              <Text style={styles.lessonDate}>{formatDate(lesson.lesson_date)}</Text>
              {lesson.lesson_description && (
                <Text style={styles.lessonDescription}>{lesson.lesson_description}</Text>
              )}
              {lesson.student_name && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 }}>
                  <Ionicons name="person" size={13} color="#0284c7" />
                  <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '700' }}>{lesson.student_name}</Text>
                </View>
              )}
            </View>
            <View style={styles.lessonStatus}>
              <View style={[styles.statusBadge, {
                backgroundColor: lesson.booking_status === 'confirmed' ? BRAND_GREEN :
                                lesson.booking_status === 'pending' ? BRAND_ORANGE : '#ccc'
              }]}>
                <Text style={styles.statusText}>{lesson.booking_status || 'Unknown'}</Text>
              </View>
            </View>
          </View>
          
          <View style={styles.lessonDetails}>
            <View style={styles.lessonDetailRow}>
              <MaterialIcons name="schedule" size={16} color="#64748b" />
              <Text style={styles.lessonDetailText}>
                Duration: {lesson.duration || 'N/A'} hours
              </Text>
            </View>
            
            {lesson.lesson_category && (
              <View style={styles.lessonDetailRow}>
                <MaterialIcons name="category" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText}>Category: {lesson.lesson_category}</Text>
              </View>
            )}
            
            <View style={styles.lessonDetailRow}>
              <MaterialIcons name="attach-money" size={16} color="#64748b" />
              <Text style={styles.lessonDetailText}>
                Price: ${parseFloat(lesson.price || 0).toFixed(2)}
              </Text>
            </View>
            
            <View style={styles.lessonDetailRow}>
              <MaterialIcons name="payment" size={16} color="#64748b" />
              <Text style={[styles.lessonDetailText, {
                color: lesson.payment_status === 'paid' ? BRAND_GREEN : BRAND_ORANGE
              }]}>
                Payment: {lesson.payment_status || 'Unknown'}
              </Text>
            </View>
            
            {lesson.has_age_restriction && lesson.min_age && lesson.max_age && (
              <View style={styles.lessonDetailRow}>
                <MaterialIcons name="child-care" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText}>
                  Age Range: {lesson.min_age}-{lesson.max_age} years
                </Text>
              </View>
            )}
            
            {lesson.student_notes && (
              <View style={styles.lessonDetailRow}>
                <MaterialIcons name="note" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText} numberOfLines={2}>
                  Student Notes: {lesson.student_notes}
                </Text>
              </View>
            )}
            
            {lesson.instructor_notes && (
              <View style={styles.lessonDetailRow}>
                <MaterialIcons name="note" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText} numberOfLines={2}>
                  Instructor Notes: {lesson.instructor_notes}
                </Text>
              </View>
            )}
          </View>
        </View>
      </LinearGradient>
    </View>
  );

  const renderGroupEnrollmentCard = (enr, index) => {
    const statusColor = enr.status === 'enrolled' ? BRAND_GREEN : enr.status === 'waitlisted' ? BRAND_ORANGE : '#94a3b8';
    const payColor = enr.payment_status === 'paid' ? BRAND_GREEN : BRAND_ORANGE;
    return (
      <View key={enr.enrollment_id || index} style={[styles.lessonCard, { borderLeftColor: DEEP_PURPLE }]}>
        <View style={styles.lessonCardContent}>
          <View style={styles.lessonHeader}>
            <View style={styles.lessonInfo}>
              <Text style={styles.lessonTopic}>{enr.class_name || 'Group Class'}</Text>
              <Text style={styles.lessonDate}>
                {enr.day_of_week}{enr.start_time ? ` · ${formatTime(enr.start_time)}` : ''}
              </Text>
              {enr.subject_name && (
                <Text style={styles.lessonDescription}>
                  {enr.subject_name}{enr.level_name ? ` — ${enr.level_name}` : ''}
                </Text>
              )}
              {enr.learner_name && enr.learner_name !== 'Myself' && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 }}>
                  <Ionicons name="person" size={13} color={DEEP_PURPLE} />
                  <Text style={{ color: '#0f172a', fontSize: 13, fontWeight: '700' }}>{enr.learner_name}</Text>
                </View>
              )}
            </View>
            <View style={styles.lessonStatus}>
              <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
                <Text style={styles.statusText}>{enr.status || 'Unknown'}</Text>
              </View>
            </View>
          </View>

          <View style={styles.lessonDetails}>
            {enr.season_name && (
              <View style={styles.lessonDetailRow}>
                <Ionicons name="calendar" size={15} color="#64748b" />
                <Text style={styles.lessonDetailText}>Season: {enr.season_name}</Text>
              </View>
            )}
            {enr.start_date && (
              <View style={styles.lessonDetailRow}>
                <MaterialIcons name="date-range" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText}>
                  {formatDate(enr.start_date)}{enr.end_date ? ` → ${formatDate(enr.end_date)}` : ''}
                </Text>
              </View>
            )}
            {enr.instructor_name && (
              <View style={styles.lessonDetailRow}>
                <Ionicons name="person-circle" size={16} color="#64748b" />
                <Text style={styles.lessonDetailText}>Instructor: {enr.instructor_name}</Text>
              </View>
            )}
            <View style={styles.lessonDetailRow}>
              <MaterialIcons name="attach-money" size={16} color="#64748b" />
              <Text style={styles.lessonDetailText}>
                Price: ${parseFloat(enr.price_paid || 0).toFixed(2)}
              </Text>
            </View>
            <View style={styles.lessonDetailRow}>
              <MaterialIcons name="payment" size={16} color="#64748b" />
              <Text style={[styles.lessonDetailText, { color: payColor }]}>
                Payment: {enr.payment_status || 'Unknown'}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  };

  const renderSectionHeader = (label, count, color, icon, sectionKey) => {
    const expanded = sectionsExpanded[sectionKey];
    return (
      <TouchableOpacity
        style={[styles.sectionToggleHeader, sectionKey === 'group' && { marginTop: 12 }]}
        onPress={() => setSectionsExpanded(prev => ({ ...prev, [sectionKey]: !prev[sectionKey] }))}
        activeOpacity={0.8}
      >
        {icon}
        <Text style={[styles.lessonsTitle, { color, flex: 1 }]}>{label}</Text>
        <View style={[styles.lessonsCountChip, { backgroundColor: color }]}>
          <Text style={styles.lessonsCountText}>{count}</Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={color}
          style={{ marginLeft: 10 }}
        />
      </TouchableOpacity>
    );
  };

  const renderLessonsTab = () => (
    <ScrollView
      style={styles.tabContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          colors={[ACCENT_CYAN]}
          tintColor={ACCENT_CYAN}
        />
      }
    >
      {lessonsLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading lessons...</Text>
        </View>
      ) : (
        <>
          {/* Private Lessons Section */}
          {renderSectionHeader(
            'Private Lessons',
            privateLessons.length,
            ACCENT_CYAN,
            <MaterialIcons name="book" size={22} color={ACCENT_CYAN} style={{ marginRight: 8 }} />,
            'private'
          )}
          {sectionsExpanded.private && (
            privateLessons.length === 0 ? (
              <View style={[styles.emptyLessonsContainer, { paddingVertical: 20 }]}>
                <Text style={styles.emptyLessonsText}>No private lessons</Text>
              </View>
            ) : (
              <View style={styles.lessonsContainer}>
                {privateLessons.map(renderLessonCard)}
              </View>
            )
          )}

          {/* Group Lessons Section */}
          {renderSectionHeader(
            'Group Lessons',
            groupEnrollments.length,
            DEEP_PURPLE,
            <Ionicons name="people" size={22} color={DEEP_PURPLE} style={{ marginRight: 8 }} />,
            'group'
          )}
          {sectionsExpanded.group && (
            groupEnrollments.length === 0 ? (
              <View style={[styles.emptyLessonsContainer, { paddingVertical: 20 }]}>
                <Text style={styles.emptyLessonsText}>No group enrollments</Text>
              </View>
            ) : (
              <View style={styles.lessonsContainer}>
                {groupEnrollments.map(renderGroupEnrollmentCard)}
              </View>
            )
          )}
        </>
      )}
    </ScrollView>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient
          colors={['#ffffff', '#f8fafc', '#f1f5f9']}
          style={styles.loadingContainer}
        >
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading student details...</Text>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  if (!student) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient
          colors={['#ffffff', '#f8fafc', '#f1f5f9']}
          style={styles.errorContainer}
        >
          <MaterialIcons name="error-outline" size={64} color="#ccc" />
          <Text style={styles.errorText}>Student not found</Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={['#ffffff', '#f8fafc', '#f1f5f9']}
        style={styles.container}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color={ACCENT_CYAN} />
            </TouchableOpacity>
            
            <View style={styles.headerInfo}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {isDependentView ? dependentName : (studentName || student.full_name || `${student.firstname} ${student.lastname}`)}
              </Text>
              {isDependentView ? (
                <Text style={styles.headerSubtitle}>Dependent of {parentName || `${student.firstname} ${student.lastname}`}</Text>
              ) : (
                <Text style={styles.headerSubtitle}>{student.email}</Text>
              )}
            </View>
            
            <TouchableOpacity
              style={styles.signOutButton}
              onPress={handleLogout}
            >
              <MaterialIcons name="logout" size={24} color={ACCENT_CYAN} />
            </TouchableOpacity>
          </View>
        </View>

        {isDependentView && (
          <View style={styles.dependentBanner}>
            <Ionicons name="people" size={16} color={ACCENT_CYAN} />
            <Text style={styles.dependentBannerText}>
              Viewing lessons for <Text style={{ fontWeight: '700', color: '#0f172a' }}>{dependentName}</Text> (booked under parent account)
            </Text>
          </View>
        )}

        {badgesBySubject.length > 0 && (
          <View style={styles.badgesSummaryWrap}>
            <View style={styles.badgesSummaryHeader}>
              <Ionicons name="trophy" size={16} color="#b45309" />
              <Text style={styles.badgesSummaryTitle}>Badges Earned</Text>
              <View style={styles.badgesSummaryTotalChip}>
                <Text style={styles.badgesSummaryTotalChipText}>
                  {badgesBySubject.reduce((acc, s) => acc + s.skills.length, 0)}
                </Text>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.badgesSummaryScroll}
            >
              {badgesBySubject.map(sub => (
                <View key={sub.type_id} style={styles.subjectBadgeCard}>
                  <View style={styles.subjectBadgeHeader}>
                    <Text style={styles.subjectBadgeName} numberOfLines={1}>{sub.subject}</Text>
                    <View style={styles.subjectBadgeCount}>
                      <Text style={styles.subjectBadgeCountText}>{sub.skills.length}</Text>
                    </View>
                  </View>
                  <View style={styles.subjectBadgeChips}>
                    {sub.skills.slice(0, 4).map((sk, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.subjectBadgeChip,
                          { borderColor: sk.badge_color, backgroundColor: (sk.badge_color || BRAND_GREEN) + '1A' },
                        ]}
                      >
                        <Ionicons name="ribbon" size={10} color={sk.badge_color} style={{ marginRight: 3 }} />
                        <Text style={[styles.subjectBadgeChipText, { color: sk.badge_color }]} numberOfLines={1}>
                          {sk.name}
                        </Text>
                      </View>
                    ))}
                    {sub.skills.length > 4 && (
                      <View style={[styles.subjectBadgeChip, { borderColor: '#cbd5e1', backgroundColor: '#f1f5f9' }]}>
                        <Text style={[styles.subjectBadgeChipText, { color: '#475569' }]}>+{sub.skills.length - 4} more</Text>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'student' && styles.activeTab]}
            onPress={() => setActiveTab('student')}
          >
            <MaterialIcons 
              name="person" 
              size={20} 
              color={activeTab === 'student' ? '#000' : MEDIUM_TEXT} 
            />
            <Text style={[styles.tabText, activeTab === 'student' && styles.activeTabText]}>
              {isDependentView ? 'Parent Info' : 'Student Info'}
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.tab, activeTab === 'lessons' && styles.activeTab]}
            onPress={() => setActiveTab('lessons')}
          >
            <MaterialIcons 
              name="book" 
              size={20} 
              color={activeTab === 'lessons' ? '#000' : MEDIUM_TEXT} 
            />
            <Text style={[styles.tabText, activeTab === 'lessons' && styles.activeTabText]}>
              Lessons
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'student' ? renderStudentInfo() : renderLessonsTab()}
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: MEDIUM_TEXT,
  },
  errorText: {
    fontSize: 18,
    color: MEDIUM_TEXT,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  header: {
    padding: 20,
    paddingBottom: 16,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'rgba(0,212,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  signOutButton: {
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  backButtonText: {
    color: ACCENT_CYAN,
    fontSize: 16,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  headerInfo: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  headerSubtitle: {
    fontSize: 14,
    color: MEDIUM_TEXT,
    textAlign: 'center',
  },
  refreshButton: {
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'rgba(0,212,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  dependentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT_CYAN,
    marginHorizontal: 20,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 8,
  },
  dependentBannerText: {
    flex: 1,
    fontSize: 13,
    color: MEDIUM_TEXT,
    lineHeight: 18,
  },
  badgesSummaryWrap: {
    marginHorizontal: 20,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  badgesSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  badgesSummaryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  badgesSummaryTotalChip: {
    marginLeft: 'auto',
    backgroundColor: '#fef3c7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  badgesSummaryTotalChipText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '700',
  },
  badgesSummaryScroll: {
    paddingRight: 8,
    gap: 8,
  },
  subjectBadgeCard: {
    minWidth: 180,
    maxWidth: 280,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginRight: 8,
  },
  subjectBadgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  subjectBadgeName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  subjectBadgeCount: {
    backgroundColor: '#0f172a',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    marginLeft: 6,
  },
  subjectBadgeCountText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  subjectBadgeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  subjectBadgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 140,
  },
  subjectBadgeChipText: {
    fontSize: 10,
    fontWeight: '600',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 0,
    backgroundColor: '#f1f5f9',
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  activeTab: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  tabText: {
    fontSize: 14,
    color: MEDIUM_TEXT,
    marginLeft: 8,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  activeTabText: {
    color: '#000',
    fontWeight: '700',
  },
  tabContent: {
    flex: 1,
    paddingHorizontal: 20,
  },
  infoSection: {
    marginBottom: 24,
    backgroundColor: '#ffffff',
    borderRadius: 0,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT_CYAN,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginLeft: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  infoItem: {
    width: '48%',
    marginBottom: 16,
  },
  infoLabel: {
    fontSize: 12,
    color: MEDIUM_TEXT,
    marginBottom: 4,
    textTransform: 'uppercase',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '500',
  },
  emailText: {
    color: ACCENT_CYAN,
  },
  statusValue: {
    color: BRAND_GREEN,
  },
  addressContainer: {
    padding: 12,
    backgroundColor: 'rgba(0,212,255,0.06)',
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(0,212,255,0.15)',
  },
  addressText: {
    fontSize: 16,
    color: MEDIUM_TEXT,
    lineHeight: 22,
  },
  lessonsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  lessonsTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginLeft: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  lessonsCount: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 8,
  },
  lessonsCountText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  lessonsCountChip: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 2,
    marginLeft: 8,
  },
  lessonsContainer: {
    paddingBottom: 20,
  },
  lessonCard: {
    marginBottom: 16,
    backgroundColor: '#ffffff',
    borderRadius: 0,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 3,
    borderLeftColor: ACCENT_CYAN,
  },
  lessonCardContent: {
    padding: 16,
  },
  lessonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  lessonInfo: {
    flex: 1,
  },
  lessonTopic: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
  },
  lessonDate: {
    fontSize: 14,
    color: MEDIUM_TEXT,
  },
  lessonDescription: {
    fontSize: 12,
    color: MEDIUM_TEXT,
    marginTop: 4,
    fontStyle: 'italic',
  },
  lessonStatus: {
    marginLeft: 12,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 0,
  },
  statusText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  lessonDetails: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.1)',
  },
  lessonDetailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  lessonDetailText: {
    fontSize: 14,
    color: MEDIUM_TEXT,
    marginLeft: 8,
    flex: 1,
  },
  emptyLessonsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyLessonsText: {
    fontSize: 18,
    color: MEDIUM_TEXT,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 8,
    fontWeight: '500',
  },
  emptyLessonsSubtext: {
    fontSize: 14,
    color: MEDIUM_TEXT,
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default StudentDetailScreen;
