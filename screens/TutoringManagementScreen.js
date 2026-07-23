import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  TextInput,
  Modal,
  Switch,
  SafeAreaView,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import ActivityTracker from '../utils/ActivityTracker';

// Light elderly-friendly theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#7C3AED';

const { width, height } = Dimensions.get('window');

const CATEGORIES = [
  'Sports & Fitness',
  'Nature & Outdoor', 
  'Education & Learning',
  'Art & Culture',
  'Other'
];

const DURATION_OPTIONS = [
  { label: '30 minutes', value: 0.5 },
  { label: '45 minutes', value: 0.75 },
  { label: '1 hour', value: 1 },
  { label: '1.5 hours', value: 1.5 },
  { label: '2 hours', value: 2 },
  { label: '2.5 hours', value: 2.5 },
  { label: '3 hours', value: 3 },
  { label: 'Custom', value: 'custom' }
];

const AVAILABILITY_OPTIONS = [
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 },
  { label: 'Custom', value: 'custom' }
];

const TutoringManagementScreen = ({ navigation }) => {
  const [lessons, setLessons] = useState([]);
  const [filteredLessons, setFilteredLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Form state
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: CATEGORIES[0],
    is_visible: true,
    has_age_restriction: false,
    min_age: '',
    max_age: '',
    age_calculation_date: 'purchase', // 'purchase' or 'lesson'
    duration: 1,
    price: '',
    availability_increment: 60,
    custom_duration: '',
    custom_increment: '',
    ledger_code: '0000',
    payment_methods: ['cash']
  });

  const closeAllModals = () => {
    // No longer needed but keeping for consistency
  };

  useEffect(() => {
    fetchLessons();
  }, []);

  useEffect(() => {
    filterLessons();
  }, [lessons, searchQuery]);

  const filterLessons = () => {
    if (!searchQuery.trim()) {
      setFilteredLessons(lessons);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = lessons.filter(lesson => 
      lesson.name?.toLowerCase().includes(query) ||
      lesson.description?.toLowerCase().includes(query) ||
      lesson.category?.toLowerCase().includes(query)
    );
    setFilteredLessons(filtered);
  };

  const fetchLessons = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('/private-lessons'));
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Ensure we have valid data structure
      if (data && Array.isArray(data.lessons)) {
        // Filter out any invalid lesson objects
        const validLessons = data.lessons.filter(lesson => 
          lesson && 
          typeof lesson === 'object' && 
          lesson.lesson_id &&
          lesson.name
        );
        setLessons(validLessons);
        setFilteredLessons(validLessons);
      } else {
        console.warn('Invalid lessons data structure:', data);
        setLessons([]);
        setFilteredLessons([]);
      }
    } catch (error) {
      console.error('Error fetching lessons:', error);
      setLessons([]);
      setFilteredLessons([]);
      Alert.alert('Error', 'Failed to load lessons. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLesson = () => {
    setEditingLesson(null);
    setForm({
      name: '',
      description: '',
      category: CATEGORIES[0],
      is_visible: true,
      has_age_restriction: false,
      min_age: '',
      max_age: '',
      age_calculation_date: 'purchase',
      duration: 1,
      price: '',
      availability_increment: 60,
      custom_duration: '',
      custom_increment: '',
      ledger_code: '0000',
      payment_methods: ['cash']
    });
    setShowCreateModal(true);
  };

  const handleEditLesson = (lesson) => {
    setEditingLesson(lesson);
    setForm({
      name: lesson.name || '',
      description: lesson.description || '',
      category: lesson.category || CATEGORIES[0],
      is_visible: lesson.is_visible || false,
      has_age_restriction: lesson.has_age_restriction || false,
      min_age: lesson.min_age ? lesson.min_age.toString() : '',
      max_age: lesson.max_age ? lesson.max_age.toString() : '',
      age_calculation_date: lesson.age_calculation_date || 'purchase',
      duration: lesson.duration || 1,
      price: lesson.price ? lesson.price.toString() : '',
      availability_increment: lesson.availability_increment || 60,
      custom_duration: '',
      custom_increment: '',
      ledger_code: lesson.ledger_code || '0000',
      payment_methods: lesson.payment_methods || ['cash']
    });
    setShowCreateModal(true);
  };

  const handleViewDetails = (lesson) => {
    navigation.navigate('AdminLessonDetail', { lesson });
  };

  const handleDeleteLesson = (lesson) => {
    Alert.alert(
      'Delete Lesson',
      `Are you sure you want to delete "${lesson.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(buildApiUrl(`/private-lessons/${lesson.lesson_id}`), {
                method: 'DELETE'
              });
              
              if (response.ok) {
                Alert.alert('Success', 'Lesson deleted successfully');
                fetchLessons();
              } else {
                const data = await response.json();
                Alert.alert('Error', data.error || 'Failed to delete lesson');
              }
            } catch (error) {
              console.error('Error deleting lesson:', error);
              Alert.alert('Error', 'Network error. Please try again.');
            }
          }
        }
      ]
    );
  };

  const validateForm = () => {
    if (!form.name.trim()) {
      Alert.alert('Error', 'Please enter a lesson name');
      return false;
    }
    
    if (!form.price.trim()) {
      Alert.alert('Error', 'Please enter a price');
      return false;
    }
    
    const price = parseFloat(form.price);
    if (isNaN(price) || price <= 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return false;
    }

    if (form.has_age_restriction) {
      if (!form.min_age.trim() && !form.max_age.trim()) {
        Alert.alert('Error', 'Please enter age restrictions');
        return false;
      }
      
      const minAge = form.min_age ? parseInt(form.min_age) : null;
      const maxAge = form.max_age ? parseInt(form.max_age) : null;
      
      if (minAge && maxAge && minAge >= maxAge) {
        Alert.alert('Error', 'Minimum age must be less than maximum age');
        return false;
      }
    }

    return true;
  };

  const handleSubmitLesson = async () => {
    if (!validateForm()) return;

    try {
      const lessonData = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        is_visible: form.is_visible,
        has_age_restriction: form.has_age_restriction,
        min_age: form.has_age_restriction && form.min_age ? parseInt(form.min_age) : null,
        max_age: form.has_age_restriction && form.max_age ? parseInt(form.max_age) : null,
        age_calculation_date: form.has_age_restriction ? form.age_calculation_date : null,
        duration: form.duration === 'custom' ? parseFloat(form.custom_duration) : form.duration,
        price: parseFloat(form.price),
        availability_increment: form.availability_increment === 'custom' ? parseInt(form.custom_increment) : form.availability_increment,
        ledger_code: form.ledger_code,
        payment_methods: form.payment_methods
      };

      const url = editingLesson 
        ? buildApiUrl(`/private-lessons/${editingLesson.lesson_id}`)
        : buildApiUrl('/private-lessons');
      
      const method = editingLesson ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lessonData)
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert('Success', `Lesson ${editingLesson ? 'updated' : 'created'} successfully`);
        setShowCreateModal(false);
        fetchLessons();
      } else {
        Alert.alert('Error', data.error || `Failed to ${editingLesson ? 'update' : 'create'} lesson`);
      }
    } catch (error) {
      console.error('Error submitting lesson:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    }
  };

  const renderLessonCard = (lesson) => {
    if (!lesson || !lesson.lesson_id || !lesson.name) {
      return null;
    }
    
    // Ensure all required fields have safe values
    const safeLesson = {
      lesson_id: lesson.lesson_id,
      name: lesson.name || 'Untitled Lesson',
      category: lesson.category || 'Education & Learning',
      description: lesson.description || '',
      is_visible: lesson.is_visible === true || lesson.is_visible === 1 || lesson.is_visible === '1',
      duration: parseFloat(lesson.duration) || 1,
      price: parseFloat(lesson.price) || 0,
      has_age_restriction: lesson.has_age_restriction === true || lesson.has_age_restriction === 1 || lesson.has_age_restriction === '1',
      min_age: lesson.min_age || null,
      max_age: lesson.max_age || null
    };
    
    return (
      <View key={safeLesson.lesson_id} style={styles.lessonCard}>
        <View style={styles.lessonCardInner}>
          <View style={styles.lessonHeader}>
            <View style={styles.lessonTitleContainer}>
              <Text style={styles.lessonName}>{safeLesson.name}</Text>
              <View style={styles.lessonMeta}>
                <View style={styles.categoryContainer}>
                  <Ionicons name="library" size={14} color={ACCENT_CYAN} />
                  <Text style={styles.lessonCategory}>{safeLesson.category}</Text>
                </View>
                <View style={[styles.visibilityBadge, { backgroundColor: safeLesson.is_visible ? BRAND_GREEN : '#95a5a6' }]}>
                  <Ionicons 
                    name={safeLesson.is_visible ? "eye" : "eye-off"} 
                    size={10} 
                    color="#fff" 
                  />
                  <Text style={styles.visibilityText}>
                    {safeLesson.is_visible ? 'Visible' : 'Hidden'}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.lessonActions}>
              <TouchableOpacity
                style={[styles.actionButton, styles.viewButton]}
                onPress={() => handleViewDetails(lesson)}
              >
                <Ionicons name="eye" size={16} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.editButton]}
                onPress={() => handleEditLesson(lesson)}
              >
                <Ionicons name="pencil" size={16} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.deleteButton]}
                onPress={() => handleDeleteLesson(lesson)}
              >
                <Ionicons name="trash" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
          
          {safeLesson.description ? (
            <Text style={styles.lessonDescription} numberOfLines={2}>
              {safeLesson.description}
            </Text>
          ) : null}
          
          <View style={styles.lessonDetails}>
            <View style={styles.detailItem}>
              <View style={styles.detailIcon}>
                <Ionicons name="time" size={16} color={ACCENT_CYAN} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Duration</Text>
                <Text style={styles.detailValue}>{safeLesson.duration}h</Text>
              </View>
            </View>
            <View style={styles.detailDivider} />
            <View style={styles.detailItem}>
              <View style={styles.detailIcon}>
                <Ionicons name="cash" size={16} color={BRAND_GREEN} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Price</Text>
                <Text style={[styles.detailValue, styles.priceValue]}>${safeLesson.price.toFixed(2)}</Text>
              </View>
            </View>
            {safeLesson.has_age_restriction && (
              <>
                <View style={styles.detailDivider} />
                <View style={styles.detailItem}>
                  <View style={styles.detailIcon}>
                    <Ionicons name="people" size={16} color={DEEP_PURPLE} />
                  </View>
                  <View style={styles.detailContent}>
                    <Text style={styles.detailLabel}>Age Range</Text>
                    <Text style={styles.detailValue}>
                      {safeLesson.min_age || 0}-{safeLesson.max_age || '∞'} years
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    );
  };

  const renderForm = () => (
    <ScrollView style={styles.formContainer} showsVerticalScrollIndicator={false}>
      <Text style={styles.formTitle}>
        {editingLesson ? 'Edit Private Lesson' : 'Create Private Lesson'}
      </Text>

      {/* Name */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Name *</Text>
        <TextInput
          style={styles.textInput}
          value={form.name}
          onChangeText={(text) => setForm(prev => ({ ...prev, name: text }))}
          placeholder="Enter lesson name"
        />
      </View>

      {/* Description */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Description</Text>
        <TextInput
          style={[styles.textInput, styles.textArea]}
          value={form.description}
          onChangeText={(text) => setForm(prev => ({ ...prev, description: text }))}
          placeholder="Enter lesson description"
          multiline
          numberOfLines={3}
        />
      </View>

      {/* Category Selection */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Category *</Text>
        <View style={styles.checkboxGroup}>
          {CATEGORIES.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.checkboxOption,
                form.category === category && styles.checkboxOptionSelected
              ]}
              onPress={() => setForm(prev => ({ ...prev, category }))}
            >
              <View style={[
                styles.radioButton,
                form.category === category && styles.radioButtonSelected
              ]}>
                {form.category === category && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text style={[
                styles.checkboxText,
                form.category === category && styles.checkboxTextSelected
              ]}>
                {category}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Visibility */}
      <View style={styles.inputGroup}>
        <View style={styles.switchContainer}>
          <Text style={styles.inputLabel}>Visibility</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              {form.is_visible ? 'Show to students' : 'Hide from students'}
            </Text>
            <Switch
              value={form.is_visible}
              onValueChange={(value) => setForm(prev => ({ ...prev, is_visible: value }))}
              trackColor={{ false: '#767577', true: BRAND_GREEN }}
              thumbColor={form.is_visible ? '#fff' : '#f4f3f4'}
            />
          </View>
        </View>
      </View>

      {/* Age Restrictions */}
      <View style={styles.inputGroup}>
        <View style={styles.switchContainer}>
          <Text style={styles.inputLabel}>Age Restrictions</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              {form.has_age_restriction ? 'Has age restrictions' : 'No age restrictions'}
            </Text>
            <Switch
              value={form.has_age_restriction}
              onValueChange={(value) => setForm(prev => ({ 
                ...prev, 
                has_age_restriction: value,
                min_age: value ? prev.min_age : '',
                max_age: value ? prev.max_age : ''
              }))}
              trackColor={{ false: '#767577', true: BRAND_GREEN }}
              thumbColor={form.has_age_restriction ? '#fff' : '#f4f3f4'}
            />
          </View>
        </View>
      </View>

      {form.has_age_restriction && (
        <View style={styles.ageRestrictionsContainer}>
          <View style={styles.ageInputRow}>
            <View style={styles.ageInputContainer}>
              <Text style={styles.inputLabel}>Min Age</Text>
              <TextInput
                style={styles.textInput}
                value={form.min_age}
                onChangeText={(text) => setForm(prev => ({ ...prev, min_age: text }))}
                placeholder="Min"
                keyboardType="numeric"
              />
            </View>
            <View style={styles.ageInputContainer}>
              <Text style={styles.inputLabel}>Max Age</Text>
              <TextInput
                style={styles.textInput}
                value={form.max_age}
                onChangeText={(text) => setForm(prev => ({ ...prev, max_age: text }))}
                placeholder="Max"
                keyboardType="numeric"
              />
            </View>
          </View>
          
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Participants must be this age:</Text>
            <View style={styles.radioGroup}>
              <TouchableOpacity
                style={styles.radioOption}
                onPress={() => setForm(prev => ({ ...prev, age_calculation_date: 'purchase' }))}
              >
                <View style={[styles.radioCircle, form.age_calculation_date === 'purchase' && styles.radioSelected]} />
                <Text style={styles.radioText}>On purchase date</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.radioOption}
                onPress={() => setForm(prev => ({ ...prev, age_calculation_date: 'lesson' }))}
              >
                <View style={[styles.radioCircle, form.age_calculation_date === 'lesson' && styles.radioSelected]} />
                <Text style={styles.radioText}>On the date</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Duration */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Duration *</Text>
        <TouchableOpacity
          style={styles.dropdownButton}
          onPress={() => {
            closeAllModals();
            setShowDurationModal(true);
          }}
        >
          <Text style={styles.dropdownText}>
            {form.duration === 'custom' ? `${form.custom_duration} hours` : `${form.duration} hour${form.duration !== 1 ? 's' : ''}`}
          </Text>
          <Ionicons name="chevron-down" size={20} color="#666" />
        </TouchableOpacity>
        {form.duration === 'custom' && (
          <TextInput
            style={[styles.textInput, { marginTop: 8 }]}
            value={form.custom_duration}
            onChangeText={(text) => setForm(prev => ({ ...prev, custom_duration: text }))}
            placeholder="Enter custom duration (hours)"
            keyboardType="numeric"
          />
        )}
      </View>

      {/* Price */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Price *</Text>
        <TextInput
          style={styles.textInput}
          value={form.price}
          onChangeText={(text) => setForm(prev => ({ ...prev, price: text }))}
          placeholder="45"
          keyboardType="numeric"
        />
      </View>

      {/* Availability Increments */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Show availabilities in increments of:</Text>
        <View style={styles.checkboxGroup}>
          {AVAILABILITY_OPTIONS.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.checkboxOption,
                form.availability_increment === option.value && styles.checkboxOptionSelected
              ]}
              onPress={() => setForm(prev => ({ ...prev, availability_increment: option.value }))}
            >
              <View style={[
                styles.radioButton,
                form.availability_increment === option.value && styles.radioButtonSelected
              ]}>
                {form.availability_increment === option.value && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text style={[
                styles.checkboxText,
                form.availability_increment === option.value && styles.checkboxTextSelected
              ]}>
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {form.availability_increment === 'custom' && (
          <TextInput
            style={[styles.textInput, { marginTop: 10 }]}
            value={form.custom_increment}
            onChangeText={(text) => setForm(prev => ({ ...prev, custom_increment: text }))}
            placeholder="Enter custom increment in minutes"
            keyboardType="numeric"
          />
        )}
      </View>

      {/* Ledger Code */}
      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>Ledger Code</Text>
        <TextInput
          style={styles.textInput}
          value={form.ledger_code}
          onChangeText={(text) => setForm(prev => ({ ...prev, ledger_code: text }))}
          placeholder="0000 - Default ledger code"
        />
      </View>

      <View style={styles.formButtons}>
        <TouchableOpacity
          style={[styles.button, styles.cancelButton]}
          onPress={() => setShowCreateModal(false)}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.submitButton]}
          onPress={handleSubmitLesson}
        >
          <Text style={styles.submitButtonText}>
            {editingLesson ? 'Update' : 'Create'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={BRAND_GREEN} />
        <Text style={styles.loadingText}>Loading lessons...</Text>
      </View>
    );
  }

  return (
    <ActivityTracker>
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
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Private Lessons</Text>
            <Text style={styles.headerSubtitle}>Management</Text>
          </View>
          <TouchableOpacity
            style={styles.addButton}
            onPress={handleCreateLesson}
          >
            <LinearGradient
              colors={[BRAND_GREEN, '#6bb33a']}
              style={styles.addButtonGradient}
            >
              <Ionicons name="add" size={20} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        </View>
          </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Ionicons name="search" size={20} color="#64748b" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search lessons..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color="#64748b" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView 
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {!filteredLessons || filteredLessons.length === 0 ? (
          searchQuery.trim() ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="search" size={64} color="#e0e0e0" />
              </View>
              <Text style={styles.emptyTitle}>No lessons found</Text>
              <Text style={styles.emptySubtitle}>
                No lessons match your search "{searchQuery}". Try a different search term.
              </Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <MaterialIcons name="school" size={64} color="#e0e0e0" />
              </View>
              <Text style={styles.emptyTitle}>No Private Lessons Yet</Text>
              <Text style={styles.emptySubtitle}>
                Create your first private lesson to get started with personalized learning experiences
              </Text>
              <TouchableOpacity
                style={styles.emptyButton}
                onPress={handleCreateLesson}
              >
                <LinearGradient
                  colors={[BRAND_GREEN, '#6bb33a']}
                  style={styles.emptyButtonGradient}
                >
                  <Ionicons name="add-circle" size={20} color="#fff" />
                  <Text style={styles.emptyButtonText}>Create First Lesson</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <View style={styles.lessonsContainer}>
            <View style={styles.statsContainer}>
              <Text style={styles.statsText}>
                {searchQuery ? `${filteredLessons.length} of ${lessons.length} lessons` : `${lessons.length} lesson${lessons.length !== 1 ? 's' : ''} available`}
              </Text>
            </View>
            {filteredLessons.map((lesson) => lesson && lesson.lesson_id ? renderLessonCard(lesson) : null)}
          </View>
        )}
      </ScrollView>

      {/* Create/Edit Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.modalContainer}
        >
          <SafeAreaView style={{ flex: 1 }}>
            <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowCreateModal(false)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {editingLesson ? 'Edit Lesson' : 'New Lesson'}
            </Text>
            <View style={{ width: 60 }} />
          </View>
          {renderForm()}
          </SafeAreaView>
        </LinearGradient>
      </Modal>
        </SafeAreaView>
      </LinearGradient>
    </ActivityTracker>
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
    color: '#666',
    fontWeight: '500',
  },
  header: {
    paddingTop: Platform.OS === 'ios' ? 0 : 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(124, 58, 237, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    alignItems: 'center',
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    lineHeight: 28,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#475569',
    fontWeight: '500',
    marginTop: 2,
  },
  addButton: {
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  addButtonGradient: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  searchContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#0f172a',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  statsContainer: {
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  statsText: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 12,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  emptyButton: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: BRAND_GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  emptyButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 8,
  },
  emptyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  lessonsContainer: {
    gap: 16,
  },
  lessonCard: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  lessonCardInner: {
    padding: 20,
  },
  lessonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  lessonTitleContainer: {
    flex: 1,
    marginRight: 16,
  },
  lessonName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
    lineHeight: 24,
  },
  lessonMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  lessonCategory: {
    fontSize: 13,
    color: '#0f172a',
    fontWeight: '600',
  },
  visibilityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  visibilityText: {
    fontSize: 11,
    color: '#fff',
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  lessonActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  viewButton: {
    backgroundColor: DEEP_PURPLE,
  },
  editButton: {
    backgroundColor: ACCENT_CYAN,
  },
  deleteButton: {
    backgroundColor: '#ef4444',
  },
  lessonDescription: {
    fontSize: 15,
    color: '#6b7280',
    marginBottom: 20,
    lineHeight: 22,
  },
  lessonDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 16,
    padding: 16,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    color: '#9ca3af',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 16,
    color: '#374151',
    fontWeight: 'bold',
  },
  priceValue: {
    color: BRAND_GREEN,
  },
  detailDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#e5e7eb',
    marginHorizontal: 12,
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
    color: '#0f172a',
    fontWeight: '600',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  formContainer: {
    flex: 1,
    padding: 20,
  },
  formTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 24,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  dropdownButton: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropdownText: {
    fontSize: 16,
    color: '#0f172a',
  },
  switchContainer: {
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchLabel: {
    fontSize: 14,
    color: '#0f172a',
  },
  ageRestrictionsContainer: {
    marginTop: 16,
    padding: 16,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  ageInputRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  ageInputContainer: {
    flex: 1,
  },
  radioGroup: {
    gap: 12,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  radioSelected: {
    borderColor: BRAND_GREEN,
    backgroundColor: BRAND_GREEN,
  },
  radioText: {
    fontSize: 14,
    color: '#0f172a',
  },
  formButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
    marginBottom: 40,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: BRAND_GREEN,
  },
  submitButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerModal: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    width: width * 0.8,
    maxHeight: height * 0.6,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  pickerOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  pickerOptionText: {
    fontSize: 16,
    color: '#333',
  },
  checkboxGroup: {
    marginTop: 8,
  },
  checkboxOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  checkboxOptionSelected: {
    borderColor: BRAND_GREEN,
    backgroundColor: `${BRAND_GREEN}10`,
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioButtonSelected: {
    borderColor: BRAND_GREEN,
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: BRAND_GREEN,
  },
  checkboxText: {
    fontSize: 16,
    color: '#0f172a',
    flex: 1,
  },
  checkboxTextSelected: {
    color: BRAND_GREEN,
    fontWeight: '600',
  },
});

export default TutoringManagementScreen;
