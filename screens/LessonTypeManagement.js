import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  RefreshControl,
  Switch,
  SafeAreaView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import AllBookingsCard from '../components/AllBookingsCard';

const LessonTypeManagement = ({ navigation, route }) => {
  const [lessonTypes, setLessonTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [packageModalVisible, setPackageModalVisible] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [selectedLessonTypeForPackages, setSelectedLessonTypeForPackages] = useState(null);
  const [packages, setPackages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [editingPackage, setEditingPackage] = useState(null);
  
  // Category management states
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [categoryFormData, setCategoryFormData] = useState({
    tier_name: '',
    tier_level: '',
    description: '',
    is_active: true
  });
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryErrors, setCategoryErrors] = useState({});
  
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    icon: '',
    base_price: '',
    is_active: true,
  });
  const [packageFormData, setPackageFormData] = useState({
    category_id: '',
    class_count: '',
    duration_minutes: '60',
    price: '',
    is_active: true,
  });
  const [errors, setErrors] = useState({});
  const [packageErrors, setPackageErrors] = useState({});

  useEffect(() => {
    loadLessonTypes();
    
    // Handle navigation params for creating new lesson type
    if (route.params?.action === 'create') {
      openCreateModal();
    }
  }, []);

  const loadLessonTypes = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
      if (response.ok) {
        const data = await response.json();
        setLessonTypes(data.lesson_types);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load lesson types');
      }
    } catch (error) {
      console.error('Error loading lesson types:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadLessonTypes();
    setRefreshing(false);
  };

  const openCreateModal = () => {
    setEditingType(null);
    setFormData({
      name: '',
      description: '',
      icon: '',
      base_price: '',
      is_active: true,
    });
    setErrors({});
    setModalVisible(true);
  };

  const openEditModal = (lessonType) => {
    setEditingType(lessonType);
    setFormData({
      name: lessonType.name || '',
      description: lessonType.description || '',
      icon: lessonType.icon || '',
      base_price: lessonType.base_price?.toString() || '',
      is_active: lessonType.is_active === 1,
    });
    setErrors({});
    setModalVisible(true);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Lesson type name is required';
    }

    if (formData.base_price && (isNaN(formData.base_price) || parseFloat(formData.base_price) < 0)) {
      newErrors.base_price = 'Base price must be a valid positive number';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }

    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        icon: formData.icon.trim(),
        base_price: formData.base_price ? parseFloat(formData.base_price) : 0,
        is_active: formData.is_active ? 1 : 0,
      };

      const url = editingType
        ? buildApiUrl(`/admin/lesson-types/${editingType.type_id}`)
        : buildApiUrl('/admin/lesson-types');
      
      const method = editingType ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        WebCompatibleAlert.alert(
          'Success',
          `Lesson type ${editingType ? 'updated' : 'created'} successfully`
        );
        setModalVisible(false);
        loadLessonTypes();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to save lesson type');
      }
    } catch (error) {
      console.error('Error saving lesson type:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDelete = (lessonType) => {
    WebCompatibleAlert.alert(
      'Confirm Deactivation',
      `Are you sure you want to deactivate "${lessonType.name}"? This will make it unavailable for new instructor assignments.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: () => deleteLessonType(lessonType.type_id),
        },
      ]
    );
  };

  const deleteLessonType = async (typeId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/lesson-types/${typeId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Lesson type deactivated successfully');
        loadLessonTypes();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to deactivate lesson type');
      }
    } catch (error) {
      console.error('Error deleting lesson type:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const toggleStatus = async (lessonType) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/lesson-types/${lessonType.type_id}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          is_active: lessonType.is_active === 1 ? 0 : 1,
        }),
      });

      if (response.ok) {
        loadLessonTypes();
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to update lesson type status');
      }
    } catch (error) {
      console.error('Error updating lesson type status:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  // Category Management Functions
  const validateCategoryForm = () => {
    const newErrors = {};
    
    if (!categoryFormData.tier_name || categoryFormData.tier_name.trim().length === 0) {
      newErrors.tier_name = 'Category name is required';
    }
    
    if (!categoryFormData.tier_level || isNaN(categoryFormData.tier_level) || parseInt(categoryFormData.tier_level) <= 0) {
      newErrors.tier_level = 'Valid tier level is required (positive number)';
    }
    
    if (!categoryFormData.description || categoryFormData.description.trim().length === 0) {
      newErrors.description = 'Description is required';
    }

    setCategoryErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveCategory = async () => {
    if (!validateCategoryForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }

    try {
      const payload = {
        tier_name: categoryFormData.tier_name.trim(),
        tier_level: parseInt(categoryFormData.tier_level),
        description: categoryFormData.description.trim(),
        is_active: categoryFormData.is_active ? 1 : 0,
      };

      const url = editingCategory
        ? buildApiUrl(`/admin/package-categories/${editingCategory.category_id}`)
        : buildApiUrl('/admin/package-categories');
      
      const method = editingCategory ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        WebCompatibleAlert.alert(
          'Success',
          `Category ${editingCategory ? 'updated' : 'created'} successfully`
        );
        await loadCategoriesFromAPI();
        setCategoryModalVisible(false);
        resetCategoryForm();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to save category');
      }
    } catch (error) {
      console.error('Error saving category:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDeleteCategory = (category) => {
    WebCompatibleAlert.alert(
      'Delete Category',
      `Are you sure you want to delete "${category.tier_name}"? This will affect all packages using this category.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteCategory(category.category_id) }
      ]
    );
  };

  const deleteCategory = async (categoryId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/package-categories/${categoryId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Category deleted successfully');
        await loadCategoriesFromAPI();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to delete category');
      }
    } catch (error) {
      console.error('Error deleting category:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    resetCategoryForm();
    setCategoryModalVisible(true);
  };

  const resetCategoryForm = () => {
    setCategoryFormData({
      tier_name: '',
      tier_level: '',
      description: '',
      is_active: true
    });
    setCategoryErrors({});
  };

  const openEditCategoryModal = (category) => {
    setEditingCategory(category);
    setCategoryFormData({
      tier_name: category.tier_name,
      tier_level: category.tier_level.toString(),
      description: category.description,
      is_active: category.is_active === 1,
    });
    setCategoryErrors({});
    setCategoryModalVisible(true);
  };

  const loadCategoriesFromAPI = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/package-categories'));
      if (response.ok) {
        const data = await response.json();
        setCategories(data.categories || []);
      } else {
        //console.log('Categories API failed, using defaults');
        // Fallback to hardcoded categories
        const defaultCategories = [
          { category_id: 1, tier_name: 'Bronze', tier_level: 1, description: 'Standard tier with basic features', is_active: 1 },
          { category_id: 2, tier_name: 'Gold', tier_level: 2, description: 'Premium tier with enhanced features', is_active: 1 }
        ];
        setCategories(defaultCategories);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
      // Fallback to hardcoded categories
      const defaultCategories = [
        { category_id: 1, tier_name: 'Bronze', tier_level: 1, description: 'Standard tier with basic features', is_active: 1 },
        { category_id: 2, tier_name: 'Gold', tier_level: 2, description: 'Premium tier with enhanced features', is_active: 1 }
      ];
      setCategories(defaultCategories);
    }
  };

  // Category Management Functions

  // Package Management Functions
  const loadPackageData = async () => {
    try {
      // Load categories from API with fallback
      await loadCategoriesFromAPI();

      // Try to load subjects from API
      try {
        const subjectsRes = await fetch(buildApiUrl('/admin/package-subjects'));
        if (subjectsRes.ok) {
          const subjectsData = await subjectsRes.json();
          setSubjects(subjectsData.subjects || []);
        } else {
          //console.log('Subjects API failed:', subjectsRes.status);
        }
      } catch (error) {
        //console.log('Subjects API error:', error);
      }
    } catch (error) {
      console.error('Error loading package data:', error);
    }
  };

  const loadPackagesForLessonType = async (lessonTypeId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/lesson-packages/${lessonTypeId}`));
      if (response.ok) {
        const data = await response.json();
        setPackages(data.packages || []);
      }
    } catch (error) {
      console.error('Error loading packages:', error);
    }
  };

  const openPackageManagement = async (lessonType) => {
    setSelectedLessonTypeForPackages(lessonType);
    await loadPackageData();
    await loadPackagesForLessonType(lessonType.type_id);
    setPackageModalVisible(true);
  };

  const openCreatePackageModal = () => {
    setEditingPackage(null);
    setPackageFormData({
      category_id: '',
      class_count: '',
      duration_minutes: '60',
      price: '',
      is_active: true,
    });
    setPackageErrors({});
  };

  const openEditPackageModal = (packageData) => {
    setEditingPackage(packageData);
    setPackageFormData({
      category_id: packageData.category_id.toString(),
      class_count: packageData.class_count.toString(),
      duration_minutes: packageData.duration_minutes.toString(),
      price: packageData.price.toString(),
      is_active: packageData.is_active === 1,
    });
    setPackageErrors({});
  };

  const validatePackageForm = () => {
    const newErrors = {};
    
    if (!packageFormData.category_id) {
      newErrors.category_id = 'Category is required';
    }
    
    if (!packageFormData.class_count || isNaN(packageFormData.class_count) || parseInt(packageFormData.class_count) <= 0) {
      newErrors.class_count = 'Class count must be a positive number';
    }
    
    if (!packageFormData.duration_minutes || isNaN(packageFormData.duration_minutes) || parseInt(packageFormData.duration_minutes) <= 0) {
      newErrors.duration_minutes = 'Duration must be a positive number';
    }
    
    if (!packageFormData.price || isNaN(packageFormData.price) || parseFloat(packageFormData.price) <= 0) {
      newErrors.price = 'Price must be a positive number';
    }

    setPackageErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSavePackage = async () => {
    if (!validatePackageForm()) {
      WebCompatibleAlert.alert('Validation Error', 'Please fix the errors before saving');
      return;
    }

    try {
      const payload = {
        lesson_type_id: selectedLessonTypeForPackages.type_id,
        category_id: parseInt(packageFormData.category_id),
        class_count: parseInt(packageFormData.class_count),
        duration_minutes: parseInt(packageFormData.duration_minutes),
        price: parseFloat(packageFormData.price),
        is_active: packageFormData.is_active ? 1 : 0,
      };

      const url = editingPackage
        ? buildApiUrl(`/admin/lesson-packages/${editingPackage.package_id}`)
        : buildApiUrl('/admin/lesson-packages');
      
      const method = editingPackage ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        WebCompatibleAlert.alert(
          'Success',
          `Package ${editingPackage ? 'updated' : 'created'} successfully`
        );
        await loadPackagesForLessonType(selectedLessonTypeForPackages.type_id);
        setEditingPackage(null);
        setPackageFormData({
          category_id: '',
          class_count: '',
          duration_minutes: '60',
          price: '',
          is_active: true,
        });
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to save package');
      }
    } catch (error) {
      console.error('Error saving package:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const handleDeletePackage = (packageData) => {
    WebCompatibleAlert.alert(
      'Delete Package',
      `Are you sure you want to delete this package with ${packageData.class_count} classes?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deletePackage(packageData.package_id) }
      ]
    );
  };

  const deletePackage = async (packageId) => {
    try {
      const response = await fetch(buildApiUrl(`/admin/lesson-packages/${packageId}`), {
        method: 'DELETE',
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Package deleted successfully');
        await loadPackagesForLessonType(selectedLessonTypeForPackages.type_id);
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to delete package');
      }
    } catch (error) {
      console.error('Error deleting package:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  const renderIcon = (icon, lessonTypeName = '') => {
    // Check lesson type name FIRST for specific overrides
    const name = lessonTypeName.toLowerCase();
    
    // Special handling for Chess - always use chess emoji
    if (name === 'chess') {
      return <Text style={styles.iconText}>♟️</Text>;
    }
    
    // Special handling for Robotics - always use robot emoji
    if (name === 'robotics') {
      return <Text style={styles.iconText}>🤖</Text>;
    }
    
    // Special handling for AI/Artificial Intelligence
    if (name === 'ai' || name.includes('artificial')) {
      return <Ionicons name="hardware-chip" size={24} color="#0284c7" />;
    }
    
    if (!icon) {
      return <Ionicons name="book" size={24} color="#0284c7" />;
    }
    
    // Check if it's an emoji (contains non-ASCII characters or is a single character that's not a typical icon name)
    const isEmoji = /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u.test(icon) || 
                    (icon.length <= 3 && !/^[a-z-]+$/.test(icon));
    
  //  console.log(`🎨 Icon: "${icon}", isEmoji: ${isEmoji}`);
    
    if (isEmoji) {
      return <Text style={styles.iconText}>{icon}</Text>;
    } else {
      // It's an Ionicon name
      return <Ionicons name={icon} size={24} color="#0284c7" />;
    }
  };

  const renderLessonTypeCard = (lessonType) => {
    const isWeb = Platform.OS === 'web';
    
    return (
    <View key={lessonType.type_id} style={[
      styles.lessonTypeCard,
      isWeb && { 
        padding: 14, 
        marginBottom: 0, 
        borderRadius: 12,
        width: 'calc(33.333% - 8px)',
        minWidth: 280,
        maxWidth: 400,
      }
    ]}>
      {/* Top row: Icon + Status */}
      <View style={[
        styles.cardHeader, 
        isWeb && { marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }
      ]}>
        <View style={[
          styles.iconContainer,
          isWeb && { width: 44, height: 44, borderRadius: 22 }
        ]}>
          {renderIcon(lessonType.icon, lessonType.name)}
        </View>
        
        <View style={[styles.statusContainer, isWeb && { alignItems: 'flex-end' }]}>
          <Switch
            value={lessonType.is_active === 1}
            onValueChange={() => toggleStatus(lessonType)}
            trackColor={{ false: '#767577', true: '#4CAF50' }}
            thumbColor={lessonType.is_active === 1 ? '#fff' : '#f4f3f4'}
            style={isWeb ? { transform: [{ scaleX: 0.75 }, { scaleY: 0.75 }] } : {}}
          />
          <Text style={[
            styles.statusText,
            { color: lessonType.is_active === 1 ? '#4CAF50' : '#666' },
            isWeb && { fontSize: 10, marginTop: 2 }
          ]}>
            {lessonType.is_active === 1 ? 'Active' : 'Inactive'}
          </Text>
        </View>
      </View>

      {/* Content: Name, Description */}
      {isWeb ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 4 }}>
            {lessonType.name}
          </Text>
          <Text style={{ fontSize: 12, color: '#475569', lineHeight: 16 }} numberOfLines={2}>
            {lessonType.description || 'No description provided'}
          </Text>
        </View>
      ) : (
        <View style={styles.lessonTypeInfo}>
          <View style={styles.iconContainer}>
            {renderIcon(lessonType.icon, lessonType.name)}
          </View>
          <View style={styles.lessonTypeDetails}>
            <Text style={styles.lessonTypeName}>{lessonType.name}</Text>
            <Text style={styles.lessonTypeDescription} numberOfLines={2}>
              {lessonType.description || 'No description provided'}
            </Text>
            <Text style={styles.lessonTypePrice}>
              Base Price: ${lessonType.base_price || '0.00'}
            </Text>
          </View>
        </View>
      )}

      <View style={[styles.cardFooter, isWeb && { paddingTop: 10, marginTop: 'auto', justifyContent: 'space-between' }]}>
        <TouchableOpacity
          style={[styles.actionButton, isWeb && { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, marginLeft: 0 }]}
          onPress={() => openEditModal(lessonType)}
        >
          <Ionicons name="create" size={isWeb ? 13 : 16} color="#2196F3" />
          <Text style={[styles.actionButtonText, { color: '#2196F3' }, isWeb && { fontSize: 10 }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, isWeb && { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 }]}
          onPress={() => openPackageManagement(lessonType)}
        >
          <Ionicons name="cube" size={isWeb ? 13 : 16} color="#0284c7" />
          <Text style={[styles.actionButtonText, { color: '#0284c7' }, isWeb && { fontSize: 10 }]}>Packages</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, isWeb && { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 }]}
          onPress={() => handleDelete(lessonType)}
        >
          <Ionicons name="trash" size={isWeb ? 13 : 16} color="#f44336" />
          <Text style={[styles.actionButtonText, { color: '#f44336' }, isWeb && { fontSize: 10 }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
  };

  const renderFormModal = () => (
    <Modal
      visible={modalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingType ? 'Edit Lesson Type' : 'Create New Lesson Type'}
            </Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>
                Lesson Type Name <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Enter lesson type name"
              />
              {errors.name && (
                <Text style={styles.errorText}>{errors.name}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={formData.description}
                onChangeText={(text) => setFormData({ ...formData, description: text })}
                placeholder="Enter lesson type description"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Icon</Text>
              <TextInput
                style={styles.input}
                value={formData.icon}
                onChangeText={(text) => setFormData({ ...formData, icon: text })}
                placeholder="Enter emoji (📚, 🎯, 💻, 🤖 for AI) or Ionicon name (book-outline)"
                maxLength={20}
              />
              <Text style={styles.helpText}>
                Optional: Enter an emoji or Ionicon name to represent this lesson type. For AI/Artificial Intelligence, try 🤖 (robot), 🧠 (brain), or hardware-chip-outline
              </Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Base Price ($)</Text>
              <TextInput
                style={[styles.input, errors.base_price && styles.inputError]}
                value={formData.base_price}
                onChangeText={(text) => setFormData({ ...formData, base_price: text })}
                placeholder="Enter base price"
                keyboardType="numeric"
              />
              {errors.base_price && (
                <Text style={styles.errorText}>{errors.base_price}</Text>
              )}
              <Text style={styles.helpText}>
                Optional: Suggested base price for this lesson type
              </Text>
            </View>

            <View style={styles.switchContainer}>
              <View style={styles.switchInfo}>
                <Text style={styles.switchLabel}>Active Status</Text>
                <Text style={styles.switchDescription}>
                  Active lesson types can be assigned to instructors
                </Text>
              </View>
              <Switch
                value={formData.is_active}
                onValueChange={(value) => setFormData({ ...formData, is_active: value })}
                trackColor={{ false: '#767577', true: '#4CAF50' }}
                thumbColor={formData.is_active ? '#fff' : '#f4f3f4'}
              />
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setModalVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSave}
            >
              <Text style={styles.saveButtonText}>
                {editingType ? 'Update' : 'Create'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderPackageManagementModal = () => (
    <Modal
      visible={packageModalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setPackageModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxHeight: '90%' }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Manage Packages - {selectedLessonTypeForPackages?.name}
            </Text>
            <TouchableOpacity onPress={() => setPackageModalVisible(false)}>
              <Ionicons name="close" size={24} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {/* Add Package Form */}
            <View style={styles.packageFormContainer}>
              <Text style={styles.packageSectionTitle}>
                {editingPackage ? 'Edit Package' : 'Add New Package'}
              </Text>
              
              <View style={styles.packageFormRow}>
                <View style={styles.packageInputContainer}>
                  <View style={styles.packageInputWithButton}>
                    <Text style={styles.label}>Category *</Text>
                    <TouchableOpacity 
                      style={styles.manageCategoriesButton}
                      onPress={openCreateCategoryModal}
                    >
                      <Ionicons name="settings" size={16} color="#2196F3" />
                      <Text style={styles.manageCategoriesText}>Manage</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={[styles.pickerContainer, packageErrors.category_id && styles.inputError]}>
                    {/* Add a simple dropdown alternative */}
                    <TouchableOpacity 
                      style={styles.pickerButton}
                      onPress={() => {
                        // Show category options
                        //console.log('Available categories:', categories);
                        WebCompatibleAlert.alert(
                          'Select Category',
                          'Choose a category:',
                          categories.map(cat => ({
                            text: cat.tier_name,
                            onPress: () => setPackageFormData({...packageFormData, category_id: cat.category_id.toString()})
                          })).concat([{text: 'Cancel', style: 'cancel'}])
                        );
                      }}
                    >
                      <Text style={styles.pickerButtonText}>
                        {packageFormData.category_id ? 
                          categories.find(c => c.category_id.toString() === packageFormData.category_id)?.tier_name || 'Select Category' 
                          : 'Select Category'}
                      </Text>
                      <Ionicons name="chevron-down" size={16} color="#666" />
                    </TouchableOpacity>
                  </View>
                  {packageErrors.category_id && <Text style={styles.errorText}>{packageErrors.category_id}</Text>}
                </View>
              </View>

              <View style={styles.packageFormRow}>
                <View style={styles.packageInputHalf}>
                  <Text style={styles.label}>Class Count *</Text>
                  <TextInput
                    style={[styles.input, packageErrors.class_count && styles.inputError]}
                    value={packageFormData.class_count}
                    onChangeText={(text) => setPackageFormData({ ...packageFormData, class_count: text })}
                    placeholder="Enter number of classes"
                    keyboardType="numeric"
                  />
                  {packageErrors.class_count && <Text style={styles.errorText}>{packageErrors.class_count}</Text>}
                </View>

                <View style={styles.packageInputHalf}>
                  <Text style={styles.label}>Duration (minutes) *</Text>
                  <TextInput
                    style={[styles.input, packageErrors.duration_minutes && styles.inputError]}
                    value={packageFormData.duration_minutes}
                    onChangeText={(text) => setPackageFormData({ ...packageFormData, duration_minutes: text })}
                    placeholder="Enter duration"
                    keyboardType="numeric"
                  />
                  {packageErrors.duration_minutes && <Text style={styles.errorText}>{packageErrors.duration_minutes}</Text>}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Price *</Text>
                <TextInput
                  style={[styles.input, packageErrors.price && styles.inputError]}
                  value={packageFormData.price}
                  onChangeText={(text) => setPackageFormData({ ...packageFormData, price: text })}
                  placeholder="Enter package price"
                  keyboardType="decimal-pad"
                />
                {packageErrors.price && <Text style={styles.errorText}>{packageErrors.price}</Text>}
              </View>

              <View style={styles.switchContainer}>
                <Text style={styles.label}>Active</Text>
                <Switch
                  value={packageFormData.is_active}
                  onValueChange={(value) => setPackageFormData({ ...packageFormData, is_active: value })}
                  trackColor={{ false: '#767577', true: '#4CAF50' }}
                  thumbColor={packageFormData.is_active ? '#fff' : '#f4f3f4'}
                />
              </View>

              <View style={styles.packageFormButtons}>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={handleSavePackage}
                >
                  <Text style={styles.saveButtonText}>
                    {editingPackage ? 'Update Package' : 'Add Package'}
                  </Text>
                </TouchableOpacity>
                
                {editingPackage && (
                  <TouchableOpacity
                    style={[styles.cancelButton, { marginLeft: 10 }]}
                    onPress={() => {
                      setEditingPackage(null);
                      setPackageFormData({
                        category_id: '',
                        class_count: '',
                        duration_minutes: '60',
                        price: '',
                        is_active: true,
                      });
                    }}
                  >
                    <Text style={styles.cancelButtonText}>Cancel Edit</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Existing Packages List */}
            <View style={styles.packagesListContainer}>
              <Text style={styles.packageSectionTitle}>Existing Packages</Text>
              {packages.length === 0 ? (
                <View style={styles.emptyPackagesContainer}>
                  <Text style={styles.emptyPackagesText}>No packages created yet</Text>
                  <TouchableOpacity
                    style={styles.createFirstPackageButton}
                    onPress={openCreatePackageModal}
                  >
                    <Text style={styles.createFirstPackageText}>Create First Package</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                packages.map((pkg) => (
                  <View key={pkg.package_id} style={styles.packageCard}>
                    <View style={styles.packageCardHeader}>
                      <View style={styles.packageInfo}>
                        <Text style={styles.packageTitle}>
                          {categories.find(c => c.category_id === pkg.category_id)?.tier_name || 'Unknown'} - {subjects.find(s => s.subject_id === pkg.subject_id)?.subject_name || 'Unknown'}
                        </Text>
                        <Text style={styles.packageDetails}>
                          {pkg.class_count} classes × {pkg.duration_minutes} min - ${pkg.price}
                        </Text>
                      </View>
                      <View style={styles.packageActions}>
                        <TouchableOpacity
                          style={styles.editPackageButton}
                          onPress={() => openEditPackageModal(pkg)}
                        >
                          <Ionicons name="create" size={16} color="#2196F3" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deletePackageButton}
                          onPress={() => handleDeletePackage(pkg)}
                        >
                          <Ionicons name="trash" size={16} color="#f44336" />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <Text style={[styles.packageStatus, { color: pkg.is_active ? '#4CAF50' : '#666' }]}>
                      {pkg.is_active ? 'Active' : 'Inactive'}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Floating Background Shapes */}
        <View style={styles.floatingShape1} />
        <View style={styles.floatingShape2} />
        <View style={styles.floatingShape3} />
        
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="library" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Lesson Type Management</Text>
          </View>
          <View style={styles.headerRight}>
            <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
            <TouchableOpacity style={styles.addButton} onPress={openCreateModal}>
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
        {loading ? (
          <View style={styles.loadingContainer}>
            <View style={styles.loadingCard}>
              <Ionicons name="hourglass-outline" size={48} color="#0284c7" />
              <Text style={styles.loadingText}>Loading lesson types...</Text>
            </View>
          </View>
        ) : lessonTypes.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyCard}>
              <Ionicons name="library-outline" size={64} color="#94a3b8" />
              <Text style={styles.emptyText}>No lesson types found</Text>
              <Text style={styles.emptySubtext}>
                Get started by creating your first lesson type to organize your teaching offerings.
              </Text>
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={openCreateModal}
              >
                <LinearGradient
                  colors={['#6366f1', '#4f46e5']}
                  style={styles.addFirstButtonGradient}
                >
                  <Ionicons name="add" size={20} color="#fff" />
                  <Text style={styles.addFirstButtonText}>Create First Lesson Type</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={Platform.OS === 'web' ? {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-start',
            gap: 12,
          } : {}}>
            {lessonTypes.map(renderLessonTypeCard)}
          </View>
        )}
      </ScrollView>

      {renderFormModal()}
      {renderPackageManagementModal()}
      
      {/* Category Management Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={categoryModalVisible}
        onRequestClose={() => setCategoryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Manage Categories</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setCategoryModalVisible(false)}
              >
                <Ionicons name="close" size={24} color="#cbd5e1" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent}>
              <View style={styles.formContainer}>
                <Text style={styles.sectionTitle}>Add New Category</Text>
                
                {/* Category Name */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Category Name *</Text>
                  <TextInput
                    style={styles.input}
                    value={categoryFormData.tier_name}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, tier_name: text })}
                    placeholder="e.g., Platinum, Silver"
                  />
                </View>

                {/* Tier Level */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Tier Level *</Text>
                  <TextInput
                    style={styles.input}
                    value={categoryFormData.tier_level}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, tier_level: text })}
                    placeholder="e.g., 3, 4, 5"
                    keyboardType="numeric"
                  />
                </View>

                {/* Description */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Description *</Text>
                  <TextInput
                    style={styles.input}
                    value={categoryFormData.description}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, description: text })}
                    placeholder="Describe this category tier"
                    multiline
                    numberOfLines={3}
                  />
                </View>

                {/* Current Categories */}
                <View style={styles.existingCategoriesContainer}>
                  <Text style={styles.sectionTitle}>Current Categories</Text>
                  {categories.map((category) => (
                    <View key={category.category_id} style={styles.categoryItem}>
                      <View style={styles.categoryInfo}>
                        <Text style={styles.categoryName}>{category.tier_name}</Text>
                        <Text style={styles.categoryDetails}>Level {category.tier_level} • {category.description}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setCategoryModalVisible(false)}>
                <Text style={styles.cancelButtonText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveButton} onPress={() => WebCompatibleAlert.alert('Info', 'Category creation will be available once backend APIs are working')}>
                <Text style={styles.saveButtonText}>Add Category</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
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
  floatingShape1: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
    top: -50,
    right: -50,
    zIndex: 0,
  },
  floatingShape2: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(2, 132, 199, 0.05)',
    bottom: 100,
    left: -30,
    zIndex: 0,
  },
  floatingShape3: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(2, 132, 199, 0.03)',
    top: '50%',
    right: 20,
    zIndex: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    paddingTop: 20,
    zIndex: 1,
  },
  backButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  addButton: {
    backgroundColor: '#7AC143',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    zIndex: 1,
  },
  lessonTypeCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  lessonTypeInfo: {
    flexDirection: 'row',
    flex: 1,
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  iconText: {
    fontSize: 24,
    textAlign: 'center',
  },
  lessonTypeDetails: {
    flex: 1,
  },
  lessonTypeName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  lessonTypeDescription: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 6,
    lineHeight: 20,
  },
  lessonTypePrice: {
    fontSize: 15,
    color: '#7AC143',
    fontWeight: '600',
  },
  statusContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontSize: 12,
    marginTop: 5,
    fontWeight: '600',
    color: '#475569',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 12,
    marginTop: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  actionButtonText: {
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '600',
    color: '#0f172a',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 100,
  },
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loadingText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 100,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 300,
  },
  emptyText: {
    fontSize: 18,
    color: '#0f172a',
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    color: '#475569',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
    lineHeight: 20,
  },
  addFirstButton: {
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  addFirstButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  addFirstButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 20,
    width: '90%',
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 140, 66, 0.3)',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalBody: {
    padding: 20,
    maxHeight: 400,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E2E2E',
    marginBottom: 8,
  },
  required: {
    color: '#f44336',
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255, 140, 66, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    fontSize: 16,
    backgroundColor: '#fff',
  },
  inputError: {
    borderColor: '#f44336',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  errorText: {
    color: '#f44336',
    fontSize: 14,
    marginTop: 5,
  },
  helpText: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
    lineHeight: 16,
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  switchInfo: {
    flex: 1,
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E2E2E',
    marginBottom: 3,
  },
  switchDescription: {
    fontSize: 14,
    color: '#666',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 140, 66, 0.3)',
  },
  cancelButton: {
    backgroundColor: 'rgba(128, 128, 128, 0.2)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(128, 128, 128, 0.3)',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: 'rgba(122, 193, 67, 0.8)',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#7AC143',
  },
  saveButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '700',
  },
  // Package Management Styles
  packageFormContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  packageSectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 16,
  },
  packageFormRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  packageInputHalf: {
    flex: 0.48,
  },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  pickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  pickerButtonText: {
    fontSize: 16,
    color: '#333',
    flex: 1,
  },
  packageFormButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: 16,
  },
  packagesListContainer: {
    marginTop: 20,
  },
  emptyPackagesContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  emptyPackagesText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 12,
  },
  createFirstPackageButton: {
    backgroundColor: 'rgba(255, 140, 66, 0.8)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  createFirstPackageText: {
    color: '#fff',
    fontWeight: '600',
  },
  packageCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  packageCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  packageInfo: {
    flex: 1,
  },
  packageTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  packageDetails: {
    fontSize: 14,
    color: '#666',
  },
  packageActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editPackageButton: {
    padding: 8,
    marginRight: 8,
  },
  deletePackageButton: {
    padding: 8,
  },
  packageStatus: {
    fontSize: 14,
    fontWeight: '500',
  },
  packageInputContainer: {
    flex: 1,
  },
  packageInputWithButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  manageCategoriesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  manageCategoriesText: {
    color: '#2196F3',
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    marginTop: 20,
  },
  existingCategoriesContainer: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
  },
  categoryItem: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  categoryDetails: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
});

export default LessonTypeManagement;
