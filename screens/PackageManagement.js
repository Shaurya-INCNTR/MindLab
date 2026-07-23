import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  RefreshControl,
  Switch,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import WebCompatibleModal from '../components/WebCompatibleModal';
import AllBookingsCard from '../components/AllBookingsCard';

const PackageManagement = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Package data
  const [packages, setPackages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [lessonTypes, setLessonTypes] = useState([]);
  const [instructors, setInstructors] = useState([]);  // NEW: Instructors for selected lesson type
  
  // Modal states
  const [packageModalVisible, setPackageModalVisible] = useState(false);
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [lessonTypePickerVisible, setLessonTypePickerVisible] = useState(false);
  const [categoryPickerVisible, setCategoryPickerVisible] = useState(false);
  const [instructorPickerVisible, setInstructorPickerVisible] = useState(false);  // NEW
  
  // Form states
  const [packageFormData, setPackageFormData] = useState({
    lesson_type_id: '',
    category_id: '',
    instructor_id: '',  // NEW: Optional instructor
    class_count: '',
    duration_minutes: '60',
    price: '',
    is_active: true,
  });
  const [categoryFormData, setCategoryFormData] = useState({
    tier_name: '',
    tier_level: '',
    description: '',
    is_active: true,
  });
  
  // Edit states
  const [editingPackage, setEditingPackage] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  
  // Tab state
  const [activeTab, setActiveTab] = useState('general'); // 'general' or 'instructor'
  
  // Instructor table state
  const [instSearch, setInstSearch] = useState('');
  const [instSortCol, setInstSortCol] = useState('instructor_name');
  const [instSortDir, setInstSortDir] = useState('asc');
  const [instCategoryFilter, setInstCategoryFilter] = useState('all');
  const [instInstructorFilter, setInstInstructorFilter] = useState('all');
  
  // General table state
  const [genSearch, setGenSearch] = useState('');
  const [genSortCol, setGenSortCol] = useState('lesson_type');
  const [genSortDir, setGenSortDir] = useState('asc');
  const [genCategoryFilter, setGenCategoryFilter] = useState('all');
  
  // Error states
  const [packageErrors, setPackageErrors] = useState({});
  const [categoryErrors, setCategoryErrors] = useState({});

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadPackages(),
        loadCategories(),
        loadLessonTypes()
      ]);
    } finally {
      setLoading(false);
    }
  };

  const loadPackages = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/lesson-packages/all'));
      if (response.ok) {
        const data = await response.json();
        setPackages(data.packages || []);
      }
    } catch (error) {
      console.error('Error loading packages:', error);
    }
  };

  const loadCategories = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/package-categories'));
      if (response.ok) {
        const data = await response.json();
        setCategories(data.categories || []);
      } else {
        // Fallback to default categories
        setCategories([
          { category_id: 1, tier_name: 'Bronze', tier_level: 1, description: 'Standard tier', is_active: 1 },
          { category_id: 2, tier_name: 'Gold', tier_level: 2, description: 'Premium tier', is_active: 1 }
        ]);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
      // Fallback to default categories
      setCategories([
        { category_id: 1, tier_name: 'Bronze', tier_level: 1, description: 'Standard tier', is_active: 1 },
        { category_id: 2, tier_name: 'Gold', tier_level: 2, description: 'Premium tier', is_active: 1 }
      ]);
    }
  };

  const loadLessonTypes = async () => {
    try {
      //console.log('Loading lesson types...');
      const response = await fetch(buildApiUrl('/admin/lesson-types'));
     // console.log('Lesson types response status:', response.status);
      if (response.ok) {
        const data = await response.json();
      //  console.log('Lesson types data:', data);
        setLessonTypes(data.lesson_types || []);
      //  console.log('Set lesson types:', data.lesson_types?.length || 0, 'items');
      } else {
        console.error('Failed to load lesson types:', response.status);
      }
    } catch (error) {
      console.error('Error loading lesson types:', error);
    }
  };

  // NEW: Load instructors for a specific lesson type
  const loadInstructorsForLessonType = async (lessonTypeId) => {
    if (!lessonTypeId) {
      setInstructors([]);
      return;
    }
    try {
      const response = await fetch(buildApiUrl(`/admin/instructors-for-lesson-type/${lessonTypeId}`));
      if (response.ok) {
        const data = await response.json();
        setInstructors(data.instructors || []);
      } else {
        setInstructors([]);
      }
    } catch (error) {
      console.error('Error loading instructors:', error);
      setInstructors([]);
    }
  };
  const onRefresh = async () => {
    setRefreshing(true);
    await loadAllData();
    setRefreshing(false);
  };

  const openCreatePackageModal = () => {
    setEditingPackage(null);
    setInstructors([]);  // Reset instructors
    setPackageFormData({
      lesson_type_id: '',
      category_id: '',
      instructor_id: '',  // NEW
      class_count: '',
      duration_minutes: '60',
      price: '',
      is_active: true,
    });
    setPackageErrors({});
    setInstructorPickerVisible(false);
    setPackageModalVisible(true);
  };

  const openEditPackageModal = (pkg) => {
    setEditingPackage(pkg);
    // Load instructors for this lesson type
    loadInstructorsForLessonType(pkg.lesson_type_id);
    setPackageFormData({
      lesson_type_id: pkg.lesson_type_id.toString(),
      category_id: pkg.category_id.toString(),
      instructor_id: pkg.instructor_id ? pkg.instructor_id.toString() : '',  // NEW
      class_count: pkg.class_count.toString(),
      duration_minutes: pkg.duration_minutes.toString(),
      price: pkg.price.toString(),
      is_active: pkg.is_active === 1,
    });
    setPackageErrors({});
    setPackageModalVisible(true);
  };

  const validatePackageForm = () => {
    const newErrors = {};
    
    if (!packageFormData.lesson_type_id) {
      newErrors.lesson_type_id = 'Lesson type is required';
    }
    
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
        lesson_type_id: parseInt(packageFormData.lesson_type_id),
        category_id: parseInt(packageFormData.category_id),
        instructor_id: packageFormData.instructor_id ? parseInt(packageFormData.instructor_id) : null,  // NEW: Optional instructor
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        WebCompatibleAlert.alert(
          'Success',
          `Package ${editingPackage ? 'updated' : 'created'} successfully`
        );
        setPackageModalVisible(false);
        await loadPackages();
        setPackageFormData({
          lesson_type_id: '',
          category_id: '',
          class_count: '',
          duration_minutes: '60',
          price: '',
          is_active: true,
        });
        setEditingPackage(null);
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to save package');
      }
    } catch (error) {
      console.error('Error saving package:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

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
        await loadCategories();
        setCategoryFormData({
          tier_name: '',
          tier_level: '',
          description: '',
          is_active: true,
        });
        setEditingCategory(null);
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to save category');
      }
    } catch (error) {
      console.error('Error saving category:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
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
        await loadCategories();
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
    setCategoryFormData({
      tier_name: '',
      tier_level: '',
      description: '',
      is_active: true,
    });
    setCategoryErrors({});
    setCategoryModalVisible(true);
  };

  // Hoverable row component for table
  const HoverRow = useCallback(({ children, style }) => {
    const [hovered, setHovered] = useState(false);
    return (
      <View
        style={[style, hovered && styles.instTableRowHover]}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {children}
      </View>
    );
  }, []);

  const renderPackageCard = (pkg) => (
    <View key={pkg.package_id} style={styles.packageCard}>
      <View style={styles.packageHeader}>
        <View style={styles.packageInfo}>
          <Text style={styles.packageTitle}>
            {lessonTypes.find(lt => lt.type_id === pkg.lesson_type_id)?.name || 'Unknown Lesson Type'}
          </Text>
          {/* NEW: Show instructor name if instructor-specific */}
          {pkg.instructor_id && (
            <Text style={styles.packageInstructor}>
              👤 {pkg.instructor_display_name || pkg.instructor_name || 'Instructor'}
            </Text>
          )}
          <Text style={styles.packageDetails}>
            {categories.find(c => c.category_id === pkg.category_id)?.tier_name || 'Unknown'} • {pkg.class_count} classes • ${pkg.price}
          </Text>
          <Text style={styles.packageDuration}>Duration: {pkg.duration_minutes} minutes</Text>
        </View>
        <View style={styles.packageActions}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => openEditPackageModal(pkg)}
          >
            <Ionicons name="create" size={16} color="#2196F3" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => handleDeletePackage(pkg)}
          >
            <Ionicons name="trash" size={16} color="#f44336" />
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.packageFooter}>
        <Text style={[styles.packageStatus, { color: pkg.is_active ? '#4CAF50' : '#666' }]}>
          {pkg.is_active ? 'Active' : 'Inactive'}
        </Text>
        {!pkg.instructor_id && (
          <Text style={styles.genericBadge}>Generic Package</Text>
        )}
      </View>
    </View>
  );

  const handleDeletePackage = (pkg) => {
    WebCompatibleAlert.alert(
      'Delete Package',
      `Are you sure you want to delete this ${pkg.class_count}-class package?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deletePackage(pkg.package_id) }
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
        loadPackages();
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to delete package');
      }
    } catch (error) {
      console.error('Error deleting package:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    }
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="cube" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Package Management</Text>
          </View>
          <View style={styles.headerActions}>
            <AllBookingsCard navigation={navigation} style={{ marginRight: 10 }} />
            <TouchableOpacity style={styles.addCategoryButton} onPress={openCreateCategoryModal}>
              <Ionicons name="pricetag" size={16} color="#fff" />
              <Text style={styles.addCategoryText}>Categories</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.addButton} onPress={openCreatePackageModal}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.addButtonText}>Package</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Content */}
        <ScrollView
          style={styles.scrollView}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Stats Card */}
          <View style={styles.statsCard}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{packages.length}</Text>
              <Text style={styles.statLabel}>Total Packages</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{packages.filter(p => p.is_active).length}</Text>
              <Text style={styles.statLabel}>Active</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{categories.length}</Text>
              <Text style={styles.statLabel}>Categories</Text>
            </View>
          </View>

          {/* General / Instructor Tabs */}
          <View style={styles.packageTabs}>
            <TouchableOpacity 
              style={[styles.packageTab, activeTab === 'general' && styles.packageTabActive]}
              onPress={() => setActiveTab('general')}
            >
              <Ionicons name="cube-outline" size={18} color={activeTab === 'general' ? '#fff' : '#94a3b8'} />
              <Text style={[styles.packageTabText, activeTab === 'general' && styles.packageTabTextActive]}>
                General Packages
              </Text>
              <View style={[styles.packageTabBadge, activeTab === 'general' && styles.packageTabBadgeActive]}>
                <Text style={[styles.packageTabBadgeText, activeTab === 'general' && styles.packageTabBadgeTextActive]}>
                  {packages.filter(p => !p.instructor_id).length}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.packageTab, activeTab === 'instructor' && styles.packageTabActive]}
              onPress={() => setActiveTab('instructor')}
            >
              <Ionicons name="person-outline" size={18} color={activeTab === 'instructor' ? '#fff' : '#94a3b8'} />
              <Text style={[styles.packageTabText, activeTab === 'instructor' && styles.packageTabTextActive]}>
                Instructor Packages
              </Text>
              <View style={[styles.packageTabBadge, activeTab === 'instructor' && styles.packageTabBadgeActive]}>
                <Text style={[styles.packageTabBadgeText, activeTab === 'instructor' && styles.packageTabBadgeTextActive]}>
                  {packages.filter(p => p.instructor_id).length}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* General Packages Table View */}
          {activeTab === 'general' && (() => {
            const genPackages = packages.filter(p => !p.instructor_id);
            if (genPackages.length === 0) {
              return (
                <View style={styles.emptyState}>
                  <Ionicons name="cube-outline" size={48} color="#64748b" />
                  <Text style={styles.emptyStateText}>No general packages</Text>
                  <Text style={styles.emptyStateSubtext}>Create a package without assigning an instructor</Text>
                </View>
              );
            }

            // Apply search filter
            let tableData = genPackages.filter(pkg => {
              if (!genSearch) return true;
              const q = genSearch.toLowerCase();
              const lessonType = lessonTypes.find(lt => lt.type_id === pkg.lesson_type_id);
              const cat = categories.find(c => c.category_id === pkg.category_id);
              return (
                (lessonType?.name || '').toLowerCase().includes(q) ||
                (cat?.tier_name || '').toLowerCase().includes(q) ||
                String(pkg.class_count).includes(q) ||
                String(pkg.price).includes(q)
              );
            });

            // Apply category filter
            if (genCategoryFilter !== 'all') {
              tableData = tableData.filter(p => String(p.category_id) === genCategoryFilter);
            }

            // Apply sort
            const toggleSort = (col) => {
              if (genSortCol === col) {
                setGenSortDir(genSortDir === 'asc' ? 'desc' : 'asc');
              } else {
                setGenSortCol(col);
                setGenSortDir('asc');
              }
            };

            tableData.sort((a, b) => {
              let valA, valB;
              switch (genSortCol) {
                case 'lesson_type':
                  valA = (lessonTypes.find(lt => lt.type_id === a.lesson_type_id)?.name || '').toLowerCase();
                  valB = (lessonTypes.find(lt => lt.type_id === b.lesson_type_id)?.name || '').toLowerCase();
                  break;
                case 'category':
                  valA = (categories.find(c => c.category_id === a.category_id)?.tier_name || '').toLowerCase();
                  valB = (categories.find(c => c.category_id === b.category_id)?.tier_name || '').toLowerCase();
                  break;
                case 'class_count':
                  valA = a.class_count;
                  valB = b.class_count;
                  break;
                case 'duration':
                  valA = a.duration_minutes;
                  valB = b.duration_minutes;
                  break;
                case 'price':
                  valA = parseFloat(a.price);
                  valB = parseFloat(b.price);
                  break;
                case 'status':
                  valA = a.is_active ? 1 : 0;
                  valB = b.is_active ? 1 : 0;
                  break;
                default:
                  valA = (lessonTypes.find(lt => lt.type_id === a.lesson_type_id)?.name || '').toLowerCase();
                  valB = (lessonTypes.find(lt => lt.type_id === b.lesson_type_id)?.name || '').toLowerCase();
              }
              if (valA < valB) return genSortDir === 'asc' ? -1 : 1;
              if (valA > valB) return genSortDir === 'asc' ? 1 : -1;
              return 0;
            });

            const SortHeader = ({ label, col, flex, center }) => (
              <TouchableOpacity
                style={[styles.instTableHeaderCell, { flex }, center && { justifyContent: 'center' }]}
                onPress={() => toggleSort(col)}
              >
                <Text style={styles.instTableHeaderText}>{label}</Text>
                {genSortCol === col && (
                  <Ionicons
                    name={genSortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                    size={12}
                    color="#0284c7"
                  />
                )}
              </TouchableOpacity>
            );

            return (
              <View style={styles.instTableContainer}>
                {/* Search & Filter Bar */}
                <View style={styles.instTableToolbar}>
                  <View style={styles.instSearchBox}>
                    <Ionicons name="search" size={16} color="#64748b" />
                    <TextInput
                      style={styles.instSearchInput}
                      placeholder="Search lesson type, category..."
                      placeholderTextColor="#64748b"
                      value={genSearch}
                      onChangeText={setGenSearch}
                    />
                    {genSearch ? (
                      <TouchableOpacity onPress={() => setGenSearch('')}>
                        <Ionicons name="close-circle" size={16} color="#64748b" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <View style={styles.instFilterBox}>
                    <Ionicons name="filter" size={14} color="#64748b" />
                    <TouchableOpacity
                      style={[styles.instFilterChip, genCategoryFilter === 'all' && styles.instFilterChipActive]}
                      onPress={() => setGenCategoryFilter('all')}
                    >
                      <Text style={[styles.instFilterChipText, genCategoryFilter === 'all' && styles.instFilterChipTextActive]}>All</Text>
                    </TouchableOpacity>
                    {categories.map(cat => (
                      <TouchableOpacity
                        key={cat.category_id}
                        style={[styles.instFilterChip, genCategoryFilter === String(cat.category_id) && styles.instFilterChipActive]}
                        onPress={() => setGenCategoryFilter(genCategoryFilter === String(cat.category_id) ? 'all' : String(cat.category_id))}
                      >
                        <Text style={[styles.instFilterChipText, genCategoryFilter === String(cat.category_id) && styles.instFilterChipTextActive]}>
                          {cat.tier_name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Results count */}
                <Text style={styles.instTableResultCount}>
                  {tableData.length} package{tableData.length !== 1 ? 's' : ''}
                  {genSearch || genCategoryFilter !== 'all' ? ' (filtered)' : ''}
                </Text>

                <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
                <View style={{ flex: 1, minWidth: 650 }}>
                {/* Table Header */}
                <View style={styles.instTableHeader}>
                  <SortHeader label="Lesson Type" col="lesson_type" flex={2.5} />
                  <SortHeader label="Category" col="category" flex={1.5} />
                  <SortHeader label="Classes" col="class_count" flex={1.2} center />
                  <SortHeader label="Duration" col="duration" flex={1.2} center />
                  <SortHeader label="Price" col="price" flex={1.2} center />
                  <SortHeader label="Status" col="status" flex={1} center />
                  <View style={[styles.instTableHeaderCell, { flex: 1, justifyContent: 'center' }]}>
                    <Text style={styles.instTableHeaderText}>Actions</Text>
                  </View>
                </View>

                {/* Table Rows */}
                {tableData.length > 0 ? tableData.map((pkg, idx) => {
                  const lessonType = lessonTypes.find(lt => lt.type_id === pkg.lesson_type_id);
                  const cat = categories.find(c => c.category_id === pkg.category_id);
                  const tierColor = cat?.tier_name === 'Gold' ? '#F59E0B' : cat?.tier_name === 'Bronze' ? '#D97706' : '#0284c7';
                  return (
                    <HoverRow key={pkg.package_id} style={[styles.instTableRow, idx % 2 === 0 && styles.instTableRowAlt]}>
                      <View style={[styles.instTableCell, { flex: 2.5 }]}>
                        <Ionicons name="book-outline" size={16} color="#0284c7" style={{ marginRight: 6 }} />
                        <Text style={styles.instTableCellText} numberOfLines={1}>{lessonType?.name || 'Unknown'}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.5 }]}>
                        <View style={[styles.instTierBadge, { backgroundColor: tierColor + '22' }]}>
                          <Text style={[styles.instTierBadgeText, { color: tierColor }]}>{cat?.tier_name || '—'}</Text>
                        </View>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2, justifyContent: 'center' }]}>
                        <Text style={styles.instTableCellTextCenter}>{pkg.class_count}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2, justifyContent: 'center' }]}>
                        <Text style={styles.instTableCellTextCenter}>{pkg.duration_minutes}m</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2, justifyContent: 'center' }]}>
                        <Text style={[styles.instTableCellText, { color: '#10B981', fontWeight: '700' }]}>${pkg.price}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1, justifyContent: 'center' }]}>
                        <View style={[styles.instStatusBadge, pkg.is_active ? styles.instStatusActive : styles.instStatusInactive]}>
                          <Text style={[styles.instStatusText, pkg.is_active ? styles.instStatusTextActive : styles.instStatusTextInactive]}>
                            {pkg.is_active ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 12 }]}>
                        <TouchableOpacity onPress={() => openEditPackageModal(pkg)}>
                          <Ionicons name="create-outline" size={16} color="#3B82F6" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleDeletePackage(pkg)}>
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </HoverRow>
                  );
                }) : (
                  <View style={styles.instTableEmptyRow}>
                    <Ionicons name="search" size={20} color="#475569" />
                    <Text style={styles.instTableEmptyText}>No packages match your search</Text>
                  </View>
                )}
                </View>
                </ScrollView>
              </View>
            );
          })()}

          {/* Instructor Packages Table View */}
          {activeTab === 'instructor' && (() => {
            const instPackages = packages.filter(p => p.instructor_id);
            if (instPackages.length === 0) {
              return (
                <View style={styles.emptyState}>
                  <Ionicons name="person-outline" size={48} color="#64748b" />
                  <Text style={styles.emptyStateText}>No instructor-specific packages</Text>
                  <Text style={styles.emptyStateSubtext}>Create a package and assign it to a specific instructor</Text>
                </View>
              );
            }

            // Apply search filter
            let tableData = instPackages.filter(pkg => {
              if (!instSearch) return true;
              const q = instSearch.toLowerCase();
              const lessonType = lessonTypes.find(lt => lt.type_id === pkg.lesson_type_id);
              const cat = categories.find(c => c.category_id === pkg.category_id);
              return (
                (pkg.instructor_name || '').toLowerCase().includes(q) ||
                (lessonType?.name || '').toLowerCase().includes(q) ||
                (cat?.tier_name || '').toLowerCase().includes(q) ||
                String(pkg.class_count).includes(q) ||
                String(pkg.price).includes(q)
              );
            });

            // Derive unique instructor names for filter chips
            const uniqueInstructors = [...new Map(instPackages.map(p => [String(p.instructor_id), { id: String(p.instructor_id), name: p.instructor_name || 'Unknown' }])).values()];
            uniqueInstructors.sort((a, b) => a.name.localeCompare(b.name));

            // Apply instructor filter
            if (instInstructorFilter !== 'all') {
              tableData = tableData.filter(p => String(p.instructor_id) === instInstructorFilter);
            }

            // Apply category filter
            if (instCategoryFilter !== 'all') {
              tableData = tableData.filter(p => String(p.category_id) === instCategoryFilter);
            }

            // Apply sort
            const toggleSort = (col) => {
              if (instSortCol === col) {
                setInstSortDir(instSortDir === 'asc' ? 'desc' : 'asc');
              } else {
                setInstSortCol(col);
                setInstSortDir('asc');
              }
            };

            tableData.sort((a, b) => {
              let valA, valB;
              switch (instSortCol) {
                case 'instructor_name':
                  valA = (a.instructor_name || '').toLowerCase();
                  valB = (b.instructor_name || '').toLowerCase();
                  break;
                case 'lesson_type':
                  valA = (lessonTypes.find(lt => lt.type_id === a.lesson_type_id)?.name || '').toLowerCase();
                  valB = (lessonTypes.find(lt => lt.type_id === b.lesson_type_id)?.name || '').toLowerCase();
                  break;
                case 'category':
                  valA = (categories.find(c => c.category_id === a.category_id)?.tier_name || '').toLowerCase();
                  valB = (categories.find(c => c.category_id === b.category_id)?.tier_name || '').toLowerCase();
                  break;
                case 'class_count':
                  valA = a.class_count;
                  valB = b.class_count;
                  break;
                case 'duration':
                  valA = a.duration_minutes;
                  valB = b.duration_minutes;
                  break;
                case 'price':
                  valA = parseFloat(a.price);
                  valB = parseFloat(b.price);
                  break;
                case 'status':
                  valA = a.is_active ? 1 : 0;
                  valB = b.is_active ? 1 : 0;
                  break;
                default:
                  valA = (a.instructor_name || '').toLowerCase();
                  valB = (b.instructor_name || '').toLowerCase();
              }
              if (valA < valB) return instSortDir === 'asc' ? -1 : 1;
              if (valA > valB) return instSortDir === 'asc' ? 1 : -1;
              return 0;
            });

            const SortHeader = ({ label, col, flex, center }) => (
              <TouchableOpacity
                style={[styles.instTableHeaderCell, { flex }, center && { justifyContent: 'center' }]}
                onPress={() => toggleSort(col)}
              >
                <Text style={styles.instTableHeaderText}>{label}</Text>
                {instSortCol === col && (
                  <Ionicons
                    name={instSortDir === 'asc' ? 'chevron-up' : 'chevron-down'}
                    size={12}
                    color="#0284c7"
                  />
                )}
              </TouchableOpacity>
            );

            return (
              <View style={styles.instTableContainer}>
                {/* Search & Filter Bar */}
                <View style={styles.instTableToolbar}>
                  <View style={styles.instSearchBox}>
                    <Ionicons name="search" size={16} color="#64748b" />
                    <TextInput
                      style={styles.instSearchInput}
                      placeholder="Search instructor, lesson type..."
                      placeholderTextColor="#64748b"
                      value={instSearch}
                      onChangeText={setInstSearch}
                    />
                    {instSearch ? (
                      <TouchableOpacity onPress={() => setInstSearch('')}>
                        <Ionicons name="close-circle" size={16} color="#64748b" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <View style={styles.instFilterBox}>
                    <Ionicons name="filter" size={14} color="#64748b" />
                    <TouchableOpacity
                      style={[styles.instFilterChip, instCategoryFilter === 'all' && styles.instFilterChipActive]}
                      onPress={() => setInstCategoryFilter('all')}
                    >
                      <Text style={[styles.instFilterChipText, instCategoryFilter === 'all' && styles.instFilterChipTextActive]}>All</Text>
                    </TouchableOpacity>
                    {categories.map(cat => (
                      <TouchableOpacity
                        key={cat.category_id}
                        style={[styles.instFilterChip, instCategoryFilter === String(cat.category_id) && styles.instFilterChipActive]}
                        onPress={() => setInstCategoryFilter(instCategoryFilter === String(cat.category_id) ? 'all' : String(cat.category_id))}
                      >
                        <Text style={[styles.instFilterChipText, instCategoryFilter === String(cat.category_id) && styles.instFilterChipTextActive]}>
                          {cat.tier_name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Instructor Name Filter */}
                {uniqueInstructors.length > 1 && (
                  <View style={[styles.instFilterBox, { marginTop: 6 }]}>
                    <Ionicons name="person" size={14} color="#64748b" />
                    <TouchableOpacity
                      style={[styles.instFilterChip, instInstructorFilter === 'all' && styles.instFilterChipActive]}
                      onPress={() => setInstInstructorFilter('all')}
                    >
                      <Text style={[styles.instFilterChipText, instInstructorFilter === 'all' && styles.instFilterChipTextActive]}>All</Text>
                    </TouchableOpacity>
                    {uniqueInstructors.map(inst => (
                      <TouchableOpacity
                        key={inst.id}
                        style={[styles.instFilterChip, instInstructorFilter === inst.id && styles.instFilterChipActive]}
                        onPress={() => setInstInstructorFilter(instInstructorFilter === inst.id ? 'all' : inst.id)}
                      >
                        <Text style={[styles.instFilterChipText, instInstructorFilter === inst.id && styles.instFilterChipTextActive]}>
                          {inst.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Results count */}
                <Text style={styles.instTableResultCount}>
                  {tableData.length} package{tableData.length !== 1 ? 's' : ''}
                  {instSearch || instCategoryFilter !== 'all' || instInstructorFilter !== 'all' ? ' (filtered)' : ''}
                </Text>

                <ScrollView horizontal showsHorizontalScrollIndicator={true} contentContainerStyle={{ flexGrow: 1 }}>
                <View style={{ flex: 1, minWidth: 750 }}>
                {/* Table Header */}
                <View style={styles.instTableHeader}>
                  <SortHeader label="Instructor" col="instructor_name" flex={2.5} />
                  <SortHeader label="Lesson Type" col="lesson_type" flex={2} />
                  <SortHeader label="Category" col="category" flex={1.2} />
                  <SortHeader label="Classes" col="class_count" flex={1} center />
                  <SortHeader label="Duration" col="duration" flex={1.2} center />
                  <SortHeader label="Price" col="price" flex={1.2} center />
                  <SortHeader label="Status" col="status" flex={1} center />
                  <View style={[styles.instTableHeaderCell, { flex: 1, justifyContent: 'center' }]}>
                    <Text style={styles.instTableHeaderText}>Actions</Text>
                  </View>
                </View>

                {/* Table Rows */}
                {tableData.length > 0 ? tableData.map((pkg, idx) => {
                  const lessonType = lessonTypes.find(lt => lt.type_id === pkg.lesson_type_id);
                  const cat = categories.find(c => c.category_id === pkg.category_id);
                  const tierColor = cat?.tier_name === 'Gold' ? '#F59E0B' : cat?.tier_name === 'Bronze' ? '#D97706' : '#0284c7';
                  return (
                    <HoverRow key={pkg.package_id} style={[styles.instTableRow, idx % 2 === 0 && styles.instTableRowAlt]}>
                      <View style={[styles.instTableCell, { flex: 2.5 }]}>
                        <Ionicons name="person-circle-outline" size={16} color="#FF9500" style={{ marginRight: 6 }} />
                        <Text style={styles.instTableCellText} numberOfLines={1}>{pkg.instructor_name || 'Unknown'}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 2 }]}>
                        <Text style={styles.instTableCellText} numberOfLines={1}>{lessonType?.name || 'Unknown'}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2 }]}>
                        <View style={[styles.instTierBadge, { backgroundColor: tierColor + '22' }]}>
                          <Text style={[styles.instTierBadgeText, { color: tierColor }]}>{cat?.tier_name || '—'}</Text>
                        </View>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1, justifyContent: 'center' }]}>
                        <Text style={styles.instTableCellTextCenter}>{pkg.class_count}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2, justifyContent: 'center' }]}>
                        <Text style={styles.instTableCellTextCenter}>{pkg.duration_minutes}m</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1.2, justifyContent: 'center' }]}>
                        <Text style={[styles.instTableCellText, { color: '#10B981', fontWeight: '700' }]}>${pkg.price}</Text>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1, justifyContent: 'center' }]}>
                        <View style={[styles.instStatusBadge, pkg.is_active ? styles.instStatusActive : styles.instStatusInactive]}>
                          <Text style={[styles.instStatusText, pkg.is_active ? styles.instStatusTextActive : styles.instStatusTextInactive]}>
                            {pkg.is_active ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.instTableCell, { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 12 }]}>
                        <TouchableOpacity onPress={() => openEditPackageModal(pkg)}>
                          <Ionicons name="create-outline" size={16} color="#3B82F6" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleDeletePackage(pkg)}>
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </HoverRow>
                  );
                }) : (
                  <View style={styles.instTableEmptyRow}>
                    <Ionicons name="search" size={20} color="#475569" />
                    <Text style={styles.instTableEmptyText}>No packages match your search</Text>
                  </View>
                )}
                </View>
                </ScrollView>
              </View>
            );
          })()}
        </ScrollView>

        {/* Package Modal - Fully functional */}
        <WebCompatibleModal
          animationType="slide"
          transparent={true}
          visible={packageModalVisible}
          onRequestClose={() => setPackageModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingPackage ? 'Edit Package' : 'Create Package'}
                </Text>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setPackageModalVisible(false)}
                >
                  <Ionicons name="close" size={24} color="#cbd5e1" />
                </TouchableOpacity>
              </View>
              
              <ScrollView style={styles.modalContent}>
                {/* Lesson Type */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Lesson Type *</Text>
                  <TouchableOpacity 
                    style={[styles.pickerButton, packageErrors.lesson_type_id && styles.inputError]}
                    onPress={() => {
                      if (lessonTypes.length === 0) {
                        WebCompatibleAlert.alert('No Lesson Types', 'No lesson types available. Please add lesson types first.');
                        return;
                      }
                      setLessonTypePickerVisible(!lessonTypePickerVisible);
                    }}
                  >
                    <Text style={styles.pickerButtonText}>
                      {lessonTypes.length === 0 ? 
                        'Loading lesson types...' :
                        (packageFormData.lesson_type_id ? 
                          lessonTypes.find(lt => lt.type_id.toString() === packageFormData.lesson_type_id)?.name || 'Select Lesson Type' 
                          : 'Select Lesson Type')
                      }
                    </Text>
                    <Ionicons name={lessonTypePickerVisible ? "chevron-up" : "chevron-down"} size={16} color="#666" />
                  </TouchableOpacity>
                  {lessonTypePickerVisible && lessonTypes.length > 0 && (
                    <View style={styles.pickerDropdown}>
                      <ScrollView 
                        style={styles.pickerDropdownScroll} 
                        nestedScrollEnabled={true}
                        showsVerticalScrollIndicator={true}
                      >
                        {lessonTypes.map((lt) => (
                          <TouchableOpacity
                            key={lt.type_id}
                            style={[
                              styles.pickerOption,
                              packageFormData.lesson_type_id === lt.type_id.toString() && styles.pickerOptionSelected
                            ]}
                            onPress={() => {
                              setPackageFormData({...packageFormData, lesson_type_id: lt.type_id.toString(), instructor_id: ''});
                              setLessonTypePickerVisible(false);
                              loadInstructorsForLessonType(lt.type_id);  // NEW: Load instructors when lesson type changes
                            }}
                          >
                            <Text style={[
                              styles.pickerOptionText,
                              packageFormData.lesson_type_id === lt.type_id.toString() && styles.pickerOptionTextSelected
                            ]}>
                              {lt.name}
                            </Text>
                            {packageFormData.lesson_type_id === lt.type_id.toString() && (
                              <Ionicons name="checkmark" size={18} color="#0284c7" />
                            )}
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                  {packageErrors.lesson_type_id && <Text style={styles.errorText}>{packageErrors.lesson_type_id}</Text>}
                </View>

                {/* Instructor (Optional) - NEW */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Instructor (Optional)</Text>
                  <Text style={styles.helperText}>Leave empty for a generic package available to any instructor</Text>
                  <TouchableOpacity 
                    style={styles.pickerButton}
                    onPress={() => {
                      if (!packageFormData.lesson_type_id) {
                        WebCompatibleAlert.alert('Select Lesson Type', 'Please select a lesson type first to see available instructors.');
                        return;
                      }
                      setLessonTypePickerVisible(false);
                      setCategoryPickerVisible(false);
                      setInstructorPickerVisible(!instructorPickerVisible);
                    }}
                  >
                    <Text style={styles.pickerButtonText}>
                      {packageFormData.instructor_id ? 
                        (() => {
                          const inst = instructors.find(i => String(i.instructor_id || i.id) === packageFormData.instructor_id);
                          return inst ? (inst.name || inst.full_name || `${inst.first_name} ${inst.last_name}`) : 'Selected Instructor';
                        })()
                        : 'Any Instructor (Generic Package)'}
                    </Text>
                    <Ionicons name={instructorPickerVisible ? "chevron-up" : "chevron-down"} size={16} color="#666" />
                  </TouchableOpacity>
                  {instructorPickerVisible && (
                    <View style={styles.pickerDropdown}>
                      <ScrollView 
                        style={styles.pickerDropdownScroll} 
                        nestedScrollEnabled={true}
                        showsVerticalScrollIndicator={true}
                      >
                        {/* Option for no instructor (generic package) */}
                        <TouchableOpacity
                          style={[
                            styles.pickerOption,
                            !packageFormData.instructor_id && styles.pickerOptionSelected
                          ]}
                          onPress={() => {
                            setPackageFormData({...packageFormData, instructor_id: ''});
                            setInstructorPickerVisible(false);
                          }}
                        >
                          <Text style={[
                            styles.pickerOptionText,
                            !packageFormData.instructor_id && styles.pickerOptionTextSelected
                          ]}>
                            Any Instructor (Generic Package)
                          </Text>
                          {!packageFormData.instructor_id && (
                            <Ionicons name="checkmark" size={18} color="#0284c7" />
                          )}
                        </TouchableOpacity>
                        {instructors.map((inst) => {
                          const instId = inst.instructor_id || inst.id;
                          const instName = inst.name || inst.full_name || `${inst.first_name} ${inst.last_name}`;
                          return (
                            <TouchableOpacity
                              key={instId}
                              style={[
                                styles.pickerOption,
                                packageFormData.instructor_id === String(instId) && styles.pickerOptionSelected
                              ]}
                              onPress={() => {
                                setPackageFormData({...packageFormData, instructor_id: String(instId)});
                                setInstructorPickerVisible(false);
                              }}
                            >
                              <Text style={[
                                styles.pickerOptionText,
                                packageFormData.instructor_id === String(instId) && styles.pickerOptionTextSelected
                              ]}>
                                {instName}
                              </Text>
                              {packageFormData.instructor_id === String(instId) && (
                                <Ionicons name="checkmark" size={18} color="#0284c7" />
                              )}
                            </TouchableOpacity>
                          );
                        })}
                        {instructors.length === 0 && packageFormData.lesson_type_id && (
                          <Text style={styles.noDataText}>No instructors teach this subject yet</Text>
                        )}
                      </ScrollView>
                    </View>
                  )}
                </View>

                {/* Category */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Category *</Text>
                  <TouchableOpacity 
                    style={[styles.pickerButton, packageErrors.category_id && styles.inputError]}
                    onPress={() => {
                      setLessonTypePickerVisible(false);
                      setInstructorPickerVisible(false);
                      setCategoryPickerVisible(!categoryPickerVisible);
                    }}
                  >
                    <Text style={styles.pickerButtonText}>
                      {packageFormData.category_id ? 
                        categories.find(c => c.category_id.toString() === packageFormData.category_id)?.tier_name || 'Select Category' 
                        : 'Select Category'}
                    </Text>
                    <Ionicons name={categoryPickerVisible ? "chevron-up" : "chevron-down"} size={16} color="#666" />
                  </TouchableOpacity>
                  {categoryPickerVisible && categories.length > 0 && (
                    <View style={styles.pickerDropdown}>
                      <ScrollView 
                        style={styles.pickerDropdownScroll} 
                        nestedScrollEnabled={true}
                        showsVerticalScrollIndicator={true}
                      >
                        {categories.map((cat) => (
                          <TouchableOpacity
                            key={cat.category_id}
                            style={[
                              styles.pickerOption,
                              packageFormData.category_id === cat.category_id.toString() && styles.pickerOptionSelected
                            ]}
                            onPress={() => {
                              setPackageFormData({...packageFormData, category_id: cat.category_id.toString()});
                              setCategoryPickerVisible(false);
                            }}
                          >
                            <Text style={[
                              styles.pickerOptionText,
                              packageFormData.category_id === cat.category_id.toString() && styles.pickerOptionTextSelected
                            ]}>
                              {cat.tier_name}
                            </Text>
                            {packageFormData.category_id === cat.category_id.toString() && (
                              <Ionicons name="checkmark" size={18} color="#0284c7" />
                            )}
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  )}
                  {packageErrors.category_id && <Text style={styles.errorText}>{packageErrors.category_id}</Text>}
                </View>

                {/* Class Count and Duration */}
                <View style={styles.formRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Class Count *</Text>
                    <TextInput
                      style={[styles.input, packageErrors.class_count && styles.inputError]}
                      value={packageFormData.class_count}
                      onChangeText={(text) => setPackageFormData({ ...packageFormData, class_count: text })}
                      placeholder="Enter number of classes"
                      placeholderTextColor="#64748b"
                      keyboardType="numeric"
                    />
                    {packageErrors.class_count && <Text style={styles.errorText}>{packageErrors.class_count}</Text>}
                  </View>

                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Duration (minutes) *</Text>
                    <TextInput
                      style={[styles.input, packageErrors.duration_minutes && styles.inputError]}
                      value={packageFormData.duration_minutes}
                      onChangeText={(text) => setPackageFormData({ ...packageFormData, duration_minutes: text })}
                      placeholder="60"
                      placeholderTextColor="#64748b"
                      keyboardType="numeric"
                    />
                    {packageErrors.duration_minutes && <Text style={styles.errorText}>{packageErrors.duration_minutes}</Text>}
                  </View>
                </View>

                {/* Price */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Price *</Text>
                  <TextInput
                    style={[styles.input, packageErrors.price && styles.inputError]}
                    value={packageFormData.price}
                    onChangeText={(text) => setPackageFormData({ ...packageFormData, price: text })}
                    placeholder="Enter price"
                    placeholderTextColor="#64748b"
                    keyboardType="decimal-pad"
                  />
                  {packageErrors.price && <Text style={styles.errorText}>{packageErrors.price}</Text>}
                </View>

                {/* Active Status */}
                <View style={styles.switchContainer}>
                  <Text style={styles.label}>Active</Text>
                  <Switch
                    trackColor={{ false: '#767577', true: '#4CAF50' }}
                    thumbColor={packageFormData.is_active ? '#fff' : '#f4f3f4'}
                    onValueChange={(value) => setPackageFormData({ ...packageFormData, is_active: value })}
                    value={packageFormData.is_active}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelButton} onPress={() => setPackageModalVisible(false)}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveButton} onPress={handleSavePackage}>
                  <Text style={styles.saveButtonText}>
                    {editingPackage ? 'Update Package' : 'Create Package'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </WebCompatibleModal>

        {/* Category Modal - Fully functional */}
        <WebCompatibleModal
          animationType="slide"
          transparent={true}
          visible={categoryModalVisible}
          onRequestClose={() => setCategoryModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Category Management</Text>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setCategoryModalVisible(false)}
                >
                  <Ionicons name="close" size={24} color="#cbd5e1" />
                </TouchableOpacity>
              </View>
              
              <ScrollView style={styles.modalContent}>
                <Text style={styles.sectionTitle}>
                  {editingCategory ? 'Edit Category' : 'Add New Category'}
                </Text>
                
                {/* Category Name */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Category Name *</Text>
                  <TextInput
                    style={[styles.input, categoryErrors.tier_name && styles.inputError]}
                    value={categoryFormData.tier_name}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, tier_name: text })}
                    placeholder="e.g., Platinum, Silver"
                    placeholderTextColor="#64748b"
                  />
                  {categoryErrors.tier_name && <Text style={styles.errorText}>{categoryErrors.tier_name}</Text>}
                </View>

                {/* Tier Level */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Tier Level *</Text>
                  <TextInput
                    style={[styles.input, categoryErrors.tier_level && styles.inputError]}
                    value={categoryFormData.tier_level}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, tier_level: text })}
                    placeholder="e.g., 3, 4, 5"
                    placeholderTextColor="#64748b"
                    keyboardType="numeric"
                  />
                  {categoryErrors.tier_level && <Text style={styles.errorText}>{categoryErrors.tier_level}</Text>}
                </View>

                {/* Description */}
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Description *</Text>
                  <TextInput
                    style={[styles.input, styles.textArea, categoryErrors.description && styles.inputError]}
                    value={categoryFormData.description}
                    onChangeText={(text) => setCategoryFormData({ ...categoryFormData, description: text })}
                    placeholder="Describe this category tier"
                    placeholderTextColor="#64748b"
                    multiline
                    numberOfLines={3}
                  />
                  {categoryErrors.description && <Text style={styles.errorText}>{categoryErrors.description}</Text>}
                </View>

                {/* Active Status */}
                <View style={styles.switchContainer}>
                  <Text style={styles.label}>Active</Text>
                  <Switch
                    trackColor={{ false: '#767577', true: '#4CAF50' }}
                    thumbColor={categoryFormData.is_active ? '#fff' : '#f4f3f4'}
                    onValueChange={(value) => setCategoryFormData({ ...categoryFormData, is_active: value })}
                    value={categoryFormData.is_active}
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
                      <View style={styles.categoryActions}>
                        <TouchableOpacity
                          style={styles.editCategoryButton}
                          onPress={() => openEditCategoryModal(category)}
                        >
                          <Ionicons name="create" size={16} color="#2196F3" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deleteCategoryButton}
                          onPress={() => handleDeleteCategory(category)}
                        >
                          <Ionicons name="trash" size={16} color="#f44336" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelButton} onPress={() => setCategoryModalVisible(false)}>
                  <Text style={styles.cancelButtonText}>
                    {editingCategory ? 'Cancel' : 'Close'}
                  </Text>
                </TouchableOpacity>
                {(!editingCategory || Object.keys(categoryFormData).some(key => categoryFormData[key] !== '')) && (
                  <TouchableOpacity style={styles.saveButton} onPress={handleSaveCategory}>
                    <Text style={styles.saveButtonText}>
                      {editingCategory ? 'Update Category' : 'Add Category'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </WebCompatibleModal>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.1)',
  },
  backButton: {
    backgroundColor: 'rgba(0, 212, 255, 0.1)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addCategoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(139, 92, 246, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.5)',
  },
  addCategoryText: {
    color: '#a78bfa',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.4)',
  },
  addButtonText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 212, 255, 0.08)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0284c7',
  },
  statLabel: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    marginHorizontal: 20,
  },
  packagesList: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.1)',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 16,
  },
  packageCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.15)',
  },
  packageHeader: {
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
    color: '#f8fafc',
    marginBottom: 4,
  },
  packageDetails: {
    fontSize: 14,
    color: '#94a3b8',
    marginBottom: 2,
  },
  packageInstructor: {
    fontSize: 14,
    color: '#0284c7',
    marginBottom: 4,
    fontWeight: '500',
  },
  packageDuration: {
    fontSize: 12,
    color: '#64748b',
  },
  packageActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editButton: {
    padding: 8,
    marginRight: 8,
  },
  deleteButton: {
    padding: 8,
  },
  packageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  packageStatus: {
    fontSize: 14,
    fontWeight: '500',
  },
  genericBadge: {
    fontSize: 11,
    color: '#a78bfa',
    backgroundColor: 'rgba(139, 92, 246, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#94a3b8',
    marginTop: 16,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
  },
  // Tab styles
  packageTabs: {
    flexDirection: 'row',
    marginBottom: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.15)',
  },
  packageTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 6,
  },
  packageTabActive: {
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.4)',
  },
  packageTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94a3b8',
  },
  packageTabTextActive: {
    color: '#fff',
  },
  packageTabBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  packageTabBadgeActive: {
    backgroundColor: 'rgba(0, 212, 255, 0.3)',
  },
  packageTabBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94a3b8',
  },
  packageTabBadgeTextActive: {
    color: '#0284c7',
  },
  // Instructor table styles
  instTableContainer: {
    marginBottom: 24,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instTableToolbar: {
    marginBottom: 12,
    gap: 10,
  },
  instSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  instSearchInput: {
    flex: 1,
    color: '#1e293b',
    fontSize: 14,
    padding: 0,
    outlineStyle: 'none',
  },
  instFilterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  instFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instFilterChipActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderColor: '#0284c7',
  },
  instFilterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  instFilterChipTextActive: {
    color: '#0284c7',
  },
  instTableResultCount: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 8,
  },
  instTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 2,
    borderBottomColor: '#e2e8f0',
    marginBottom: 2,
  },
  instTableHeaderCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  instTableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  instTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  instTableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  instTableRowHover: {
    backgroundColor: '#e0f2fe',
  },
  instTableCell: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  instTableCellText: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '500',
  },
  instTableCellTextCenter: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
  },
  instTierBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  instTierBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  instTableEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  instTableEmptyText: {
    fontSize: 14,
    color: '#475569',
  },
  instStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    alignItems: 'center',
  },
  instStatusActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  instStatusInactive: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  instStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  instStatusTextActive: {
    color: '#10B981',
  },
  instStatusTextInactive: {
    color: '#EF4444',
  },
  // Categorized Package Styles
  categorySection: {
    marginBottom: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.15)',
  },
  categorySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.1)',
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  categorySectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  categoryPackageCount: {
    fontSize: 14,
    color: '#94a3b8',
    fontWeight: '500',
  },
  lessonTypeGroup: {
    marginBottom: 16,
  },
  lessonTypeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 12,
    paddingLeft: 4,
  },
  classCountGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  classCountCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    borderRadius: 12,
    padding: 16,
    minWidth: 140,
    flex: 1,
    maxWidth: 180,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  classCountHeader: {
    alignItems: 'center',
    marginBottom: 12,
  },
  classCountNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0284c7',
  },
  classCountLabel: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  classCountPrice: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f8fafc',
    textAlign: 'center',
    marginBottom: 4,
  },
  classCountDuration: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 12,
  },
  classCountActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    width: '95%',
    maxWidth: 600,
    maxHeight: '90%',
    minHeight: '60%',
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.2)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.15)',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0284c7',
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalMessage: {
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 20,
  },
  categoryItem: {
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 60,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.1)',
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#f8fafc',
  },
  categoryDetails: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 2,
  },
  okButton: {
    backgroundColor: '#0284c7',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginTop: 16,
  },
  okButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 25,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 212, 255, 0.15)',
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#f8fafc',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
    borderRadius: 8,
    padding: 15,
    fontSize: 16,
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    color: '#f8fafc',
    minHeight: 48,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  inputError: {
    borderColor: '#ef4444',
  },
  errorText: {
    color: '#ef4444',
    fontSize: 12,
    marginTop: 5,
  },
  helperText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    marginBottom: 8,
    fontStyle: 'italic',
  },
  noDataText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 14,
    padding: 15,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  pickerButton: {
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
    borderRadius: 8,
    padding: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.8)',
    minHeight: 48,
  },
  pickerButtonText: {
    fontSize: 16,
    color: '#f8fafc',
  },
  pickerDropdown: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
    borderRadius: 8,
    marginTop: 4,
    maxHeight: 200,
    overflow: 'hidden',
  },
  pickerDropdownScroll: {
    maxHeight: 180,
  },
  pickerOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.1)',
  },
  pickerOptionSelected: {
    backgroundColor: 'rgba(0, 212, 255, 0.15)',
  },
  pickerOptionText: {
    fontSize: 15,
    color: '#f8fafc',
  },
  pickerOptionTextSelected: {
    color: '#0284c7',
    fontWeight: '600',
  },
  formRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  inputHalf: {
    flex: 0.48,
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
    paddingVertical: 10,
  },
  existingCategoriesContainer: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 212, 255, 0.15)',
  },
  categoryActions: {
    flexDirection: 'row',
    gap: 10,
  },
  editCategoryButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
  },
  deleteCategoryButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  cancelButton: {
    flex: 1,
    marginRight: 10,
    paddingVertical: 15,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    alignItems: 'center',
    minHeight: 48,
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#94a3b8',
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 8,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    minHeight: 48,
  },
  saveButtonText: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: 'bold',
  },
});

export default PackageManagement;
