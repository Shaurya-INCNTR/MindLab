import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
  useWindowDimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import SystemSettings from '../utils/SystemSettings';
import ActivityTracker from '../utils/ActivityTracker';

// Match HomeScreen light theme - elderly-friendly
const BRAND_ORANGE = '#FF8C42';
const BRAND_GREEN = '#7AC143';
const ACCENT_CYAN = '#0284c7';
const BACKGROUND_GRADIENT_END = '#f1f5f9';

const ProfileScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 700;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [formData, setFormData] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [allUsers, setAllUsers] = useState([]);
  const [showUsersList, setShowUsersList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [searching, setSearching] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null); // Add this state
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [activeUserTab, setActiveUserTab] = useState('staff'); // Add tab state for user management
  // Permission states for selected user
  const [userPermissions, setUserPermissions] = useState({
    canViewChess: false,
    canViewLessons: false,
    canViewForms: false
  });
  const [loadingPermissions, setLoadingPermissions] = useState(false);

  useEffect(() => {
    loadUserProfile();
  }, []);

  const loadUserProfile = async (userId = null) => {
    try {
      setLoading(true);
      
      // Get user ID and email from storage
      const currentUserIdFromStorage = await AsyncStorage.getItem('users_id');
      const userEmail = await AsyncStorage.getItem('email');
      
      if (!currentUserIdFromStorage) {
        Alert.alert('Error', 'User session not found. Please login again.');
        navigation.replace('Login');
        return;
      }

      setCurrentUserId(currentUserIdFromStorage); // Set the current user ID state
      setCurrentUserEmail(userEmail);
      
      // Check admin status using SystemSettings
      const adminStatus = await SystemSettings.isAdmin();
      setIsAdmin(adminStatus);

      // Use provided userId or fall back to current user's ID
      const targetUserId = userId || currentUserIdFromStorage;

      // Fetch user profile

      const response = await fetch(buildApiUrl(`/profile/${targetUserId}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      
      if (data.success) {
        setUser(data.user);
        setFormData(data.user);
        setSelectedUserId(targetUserId);
        
        // Debug: Log user data to see user_type field
      //  console.log('User data loaded:', data.user);
      //  console.log('User type field:', data.user.user_type, data.user.usertype);
        
        // If admin, also load all users
        if (adminStatus) {
          loadAllUsers(userEmail);
        }
      } else {
        Alert.alert('Error', data.error || 'Failed to load profile');
      }
    } catch (error) {
      console.error('Error loading profile:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const loadAllUsers = async (email) => {
    try {
      const response = await fetch(buildApiUrl(`/users?requester_email=${encodeURIComponent(email)}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      
      if (data.success) {
        setAllUsers(data.users);
      }
    } catch (error) {
      console.error('Error loading all users:', error);
    }
  };

  const loadUserPermissions = async (userId) => {
    try {
      setLoadingPermissions(true);
      
      const response = await authFetch(`/users/${userId}/permissions`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      
      if (data.success) {
        setUserPermissions({
          canViewChess: data.permissions.can_view_chess || false,
          canViewLessons: data.permissions.can_view_lessons || false,
          canViewForms: data.permissions.can_view_forms || false
        });
      } else {
        console.error('Failed to load user permissions:', data.error);
        // Set default permissions if loading fails
        setUserPermissions({
          canViewChess: false,
          canViewLessons: false,
          canViewForms: false
        });
      }
    } catch (error) {
      console.error('Error loading user permissions:', error);
      // Set default permissions if loading fails
      setUserPermissions({
        canViewChess: false,
        canViewLessons: false,
        canViewForms: false
      });
    } finally {
      setLoadingPermissions(false);
    }
  };

  const updateUserPermission = async (permissionType, value) => {
    try {
      const response = await fetch(buildApiUrl('/admin/update-user-permissions'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requester_email: currentUserEmail,
          target_user_id: selectedUserId,
          [permissionType]: value
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        // Update local state
        setUserPermissions(prev => ({
          ...prev,
          [permissionType === 'can_view_chess' ? 'canViewChess' : 
           permissionType === 'can_view_lessons' ? 'canViewLessons' : 'canViewForms']: value
        }));
      } else {
        Alert.alert('Error', data.error || 'Failed to update permission');
        // Revert the toggle state if update failed
        // This will be handled by the UI component
      }
    } catch (error) {
      console.error('Error updating user permission:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    }
  };

  const searchUsers = async (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    
    try {
      setSearching(true);
      const response = await fetch(buildApiUrl(`/users/search?requester_email=${encodeURIComponent(currentUserEmail)}&q=${encodeURIComponent(query)}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      
      if (data.success) {
        setSearchResults(data.users);
      }
    } catch (error) {
      console.error('Error searching users:', error);
    } finally {
      setSearching(false);
    }
  };

  const selectUser = async (userId) => {
    try {
      setLoading(true);
      
      const response = await fetch(buildApiUrl(`/profile/${userId}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      
      if (data.success) {
        setUser(data.user);
        setFormData(data.user);
        setSelectedUserId(userId);
        setShowUsersModal(false);
        setSearchQuery('');
        setSearchResults([]);
        
        // Load permissions if user is staff
        const userRole = data.user.role || data.user.user_type || '';
        if (userRole.toLowerCase() === 'staff') {
          loadUserPermissions(userId);
        } else {
          // Clear permissions for non-staff users
          setUserPermissions({
            canViewChess: false,
            canViewLessons: false,
            canViewForms: false
          });
        }
      } else {
        Alert.alert('Error', data.error || 'Failed to load user profile');
      }
    } catch (error) {
      console.error('Error loading user profile:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminRoleChange = async (targetUserId, firstName, lastName, makeAdmin) => {
    try {
      const action = makeAdmin ? 'promote' : 'remove admin access from';
      const actionPast = makeAdmin ? 'promoted to admin' : 'removed from admin role';
      
      Alert.alert(
        makeAdmin ? 'Promote to Admin' : 'Remove Admin Access',
        `Are you sure you want to ${action} ${firstName} ${lastName}?`,
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: makeAdmin ? 'Promote' : 'Remove',
            style: makeAdmin ? 'default' : 'destructive',
            onPress: async () => {
              try {
                const response = await fetch(buildApiUrl('/admin/manage-admin-role'), {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    requester_email: currentUserEmail,
                    target_user_id: targetUserId,
                    make_admin: makeAdmin
                  }),
                });

                const data = await response.json();
                
                if (data.success) {
                  Alert.alert(
                    'Success', 
                    `${firstName} ${lastName} has been ${actionPast} successfully.`
                  );
                  
                  // Refresh the users list to show updated admin status
                  loadAllUsers(currentUserEmail);
                } else {
                  Alert.alert('Error', data.error || `Failed to ${action} user`);
                }
              } catch (error) {
                console.error('Error managing admin role:', error);
                Alert.alert('Error', 'Network error. Please check your connection.');
              }
            },
          },
        ]
      );
    } catch (error) {
      console.error('Error in handleAdminRoleChange:', error);
      Alert.alert('Error', 'An unexpected error occurred.');
    }
  };

  const getFilteredUsers = () => {
    const usersToFilter = searchQuery ? searchResults : allUsers;
    
    return usersToFilter.filter(user => {
      const userRole = user.role || user.user_type || '';
      
      switch (activeUserTab) {
        case 'staff':
          return userRole.toLowerCase() === 'staff';
        case 'students':
          return userRole.toLowerCase() === 'student';
        case 'players':
          return userRole.toLowerCase() === 'player';
        case 'all':
        default:
          return true;
      }
    });
  };

  const getUserTabCounts = () => {
    const usersToCount = searchQuery ? searchResults : allUsers;
    
    return {
      staff: usersToCount.filter(user => (user.role || user.user_type || '').toLowerCase() === 'staff').length,
      students: usersToCount.filter(user => (user.role || user.user_type || '').toLowerCase() === 'student').length,
      players: usersToCount.filter(user => (user.role || user.user_type || '').toLowerCase() === 'player').length,
      all: usersToCount.length
    };
  };

  const renderUserTabs = () => {
    const counts = getUserTabCounts();
    
    const tabs = [
      { key: 'staff', label: 'Staff', count: counts.staff },
      { key: 'students', label: 'Students', count: counts.students },
      { key: 'players', label: 'Players', count: counts.players },
      { key: 'all', label: 'All Users', count: counts.all }
    ];

    return (
      <View style={styles.tabContainer}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.tab,
              activeUserTab === tab.key && styles.activeTab
            ]}
            onPress={() => setActiveUserTab(tab.key)}
          >
            <Text style={[
              styles.tabText,
              activeUserTab === tab.key && styles.activeTabText
            ]}>
              {tab.label}
            </Text>
            <Text style={[
              styles.tabCount,
              activeUserTab === tab.key && styles.activeTabCount
            ]}>
              ({tab.count})
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderStatusDropdown = () => {
    const statusOptions = ['active', 'inactive'];
    const currentStatus = formData.status || 'active';
    
    // Check if editing own profile
    const isEditingOwnProfile = !selectedUserId || selectedUserId === currentUserId;
    
    // Admin can edit all fields for any user
    // Regular users cannot edit status for their own profile
    let canEdit = isAdmin || (!isEditingOwnProfile);
    
    if (!isAdmin && isEditingOwnProfile) {
      canEdit = false;
    }
    
    return (
      <View style={[styles.inputGroup, { width: '100%' }]}>
        <Text style={styles.inputLabel}>Account Status</Text>
        <TouchableOpacity
          style={[
            styles.dropdownButton,
            !canEdit && styles.disabledInput
          ]}
          onPress={() => canEdit && setShowStatusDropdown(true)}
          disabled={!canEdit}
        >
          <Text style={[
            styles.dropdownButtonText,
            !canEdit && { color: '#95a5a6' }
          ]}>
            {currentStatus}
          </Text>
          <Ionicons 
            name="chevron-down" 
            size={20} 
            color={canEdit ? '#666' : '#95a5a6'} 
          />
        </TouchableOpacity>
        {!canEdit && (
          <Text style={styles.disabledText}>
            {!isEditingOwnProfile ? 'You can only edit your own profile' : 'Contact admin to change status'}
          </Text>
        )}
        
        {/* Status Dropdown Modal */}
        <Modal
          visible={showStatusDropdown}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowStatusDropdown(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowStatusDropdown(false)}
          >
            <View style={styles.dropdownModal}>
              <Text style={styles.dropdownTitle}>Select Status</Text>
              {statusOptions.map((option) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.dropdownOption,
                    currentStatus === option && styles.selectedDropdownOption
                  ]}
                  onPress={() => {
                    setFormData(prev => ({ ...prev, status: option }));
                    setShowStatusDropdown(false);
                  }}
                >
                  <Text style={[
                    styles.dropdownOptionText,
                    currentStatus === option && styles.selectedDropdownOptionText
                  ]}>
                    {option}
                  </Text>
                  {currentStatus === option && (
                    <Ionicons name="checkmark" size={20} color={BRAND_GREEN} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
    );
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      
      const userEmail = await AsyncStorage.getItem('email');
      const targetUserId = selectedUserId || await AsyncStorage.getItem('users_id');
      
      // Add requester email to form data
      const updateData = {
        ...formData,
        requester_email: userEmail
      };

      const response = await fetch(buildApiUrl(`/profile/${targetUserId}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updateData),
      });

      const data = await response.json();
      
      if (data.success) {
        Alert.alert('Success', 'Profile updated successfully!');
        setUser(formData);
        
        // Refresh all users list if admin
        if (isAdmin) {
          loadAllUsers(userEmail);
        }
      } else {
        Alert.alert('Error', data.error || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Error saving profile:', error);
      Alert.alert('Error', 'Network error. Please check your connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const userEmail = await AsyncStorage.getItem('email');
      const userId = await AsyncStorage.getItem('users_id');
      
      // First, check if user has any active enrollments
      //console.log('Checking enrollments for user:', userId);
      
      const enrollmentsResponse = await fetch(buildApiUrl(`/private-lesson-enrollments/${userId}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!enrollmentsResponse.ok) {
        console.error('Failed to fetch enrollments');
        // Continue with deletion process even if enrollment check fails
        proceedWithAccountDeletion(userId, userEmail);
        return;
      }

      const enrollmentsData = await enrollmentsResponse.json();
      
      // Filter enrollments for non-cancelled status
      const userEnrollments = (enrollmentsData.enrollments || []).filter(enrollment => 
        enrollment.status !== 'cancelled'
      );

      //console.log('Found active enrollments:', userEnrollments.length);

      if (userEnrollments.length > 0) {
        // User has active enrollments, show warning with enrollment details
        const enrollmentsList = userEnrollments.map(enrollment => 
          `• ${enrollment.lesson_name || 'Private Lesson'} (${enrollment.status})`
        ).join('\n');

        Alert.alert(
          'Active Private Lesson Enrollments',
          `You have ${userEnrollments.length} active private lesson enrollment(s):\n\n${enrollmentsList}\n\nDeleting your account will automatically cancel all your private lesson enrollments. Do you want to continue?`,
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Continue & Delete Account',
              style: 'destructive',
              onPress: () => cancelEnrollmentsAndDeleteAccount(userEnrollments, userId, userEmail),
            },
          ]
        );
      } else {
        // No active enrollments, proceed with standard deletion
        proceedWithAccountDeletion(userId, userEmail);
      }
    } catch (error) {
      console.error('Error checking enrollments:', error);
      Alert.alert('Error', 'Unable to check enrollment status. Please try again.');
    }
  };

  const cancelEnrollmentsAndDeleteAccount = async (enrollments, userId, userEmail) => {
    try {
     // console.log('Cancelling enrollments for user:', userId);
      
      // Cancel all active enrollments
      const cancellationPromises = enrollments.map(enrollment => 
        fetch(buildApiUrl(`/private-lesson-enrollments/${enrollment.booking_id}`), {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: 'cancelled'
          }),
        })
      );

      const cancellationResults = await Promise.allSettled(cancellationPromises);
      
      // Check if all cancellations were successful
      const failedCancellations = cancellationResults.filter(result => result.status === 'rejected');
      
      if (failedCancellations.length > 0) {
        console.error('Some enrollment cancellations failed:', failedCancellations);
        Alert.alert(
          'Partial Success',
          'Some enrollments could not be cancelled automatically. Please contact support. Your account deletion request will still be processed.',
          [
            {
              text: 'Continue',
              onPress: () => proceedWithAccountDeletion(userId, userEmail),
            }
          ]
        );
      } else {
        //console.log('All enrollments cancelled successfully');
        Alert.alert(
          'Enrollments Cancelled',
          `${enrollments.length} private lesson enrollment(s) have been cancelled successfully. Proceeding with account deletion request.`,
          [
            {
              text: 'OK',
              onPress: () => proceedWithAccountDeletion(userId, userEmail),
            }
          ]
        );
      }
    } catch (error) {
      console.error('Error cancelling enrollments:', error);
      Alert.alert(
        'Error',
        'Failed to cancel some enrollments. Please contact support. Your account deletion request will still be processed.',
        [
          {
            text: 'Continue',
            onPress: () => proceedWithAccountDeletion(userId, userEmail),
          }
        ]
      );
    }
  };

  const proceedWithAccountDeletion = async (userId, userEmail) => {
    Alert.alert(
      'Request Account Deletion',
      'Are you sure you want to request account deletion? Your request will be sent to the administrator for approval. You will still be able to use your account until the admin processes your request.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Request Deletion',
          style: 'destructive',
          onPress: async () => {
            try {
              // Call API to set status to 'PendingDelete'
              const response = await fetch(buildApiUrl('request-account-deletion'), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  users_id: userId,
                  email: userEmail,
                }),
              });

              const data = await response.json();
              
              if (data.success) {
                Alert.alert(
                  'Deletion Request Submitted',
                  'Your account deletion request has been submitted to the administrator. You will receive a notification once your request is processed. You can continue using your account until then.',
                  [
                    {
                      text: 'OK',
                      onPress: () => {
                        // Refresh the profile to show updated status
                        loadUserProfile();
                      },
                    },
                  ]
                );
              } else {
                Alert.alert('Error', data.error || 'Failed to submit deletion request. Please try again.');
              }
            } catch (error) {
              console.error('Error requesting account deletion:', error);
              Alert.alert('Error', 'Network error. Please check your connection and try again.');
            }
          },
        },
      ]
    );
  };

  const renderTextInput = (field, label, placeholder, editable = true, fullWidth = false) => {
    // Check if editing own profile
    const isEditingOwnProfile = !selectedUserId || selectedUserId === currentUserId;

    // Admin can edit all fields for any user
    // Regular users can edit all fields EXCEPT email and status for their own profile
    let canEdit = editable;

    if (isAdmin) {
      // Admin can edit everything
      canEdit = editable;
    } else if (isEditingOwnProfile) {
      // Regular user editing their own profile - can edit everything except email and status
      canEdit = editable && (field !== 'email' && field !== 'status');
    } else {
      // Regular user trying to edit someone else's profile - not allowed
      canEdit = false;
    }

    return (
      <View style={[styles.inputGroup, { width: isMobile || fullWidth ? '100%' : '48%' }]} key={field}>
        <Text style={styles.inputLabel}>{label}</Text>
        <TextInput
          style={[
            styles.input, 
            !canEdit && styles.disabledInput,
            // Add focus styling
            {
              borderColor: canEdit ? '#e0e6ed' : '#dee2e6',
            }
          ]}
          value={formData[field] || ''}
          onChangeText={(text) => setFormData(prev => ({ ...prev, [field]: text }))}
          placeholder={placeholder}
          placeholderTextColor="#adb5bd"
          editable={canEdit}
          multiline={field === 'question'}
          numberOfLines={field === 'question' ? 3 : 1}
          secureTextEntry={field === 'password' || field === 'answer'}
          onFocus={() => {
            // Add focus effect if needed
          }}
        />
        {!canEdit && (
          <Text style={styles.disabledText}>
            {!isEditingOwnProfile ? 'You can only edit your own profile' :
             field === 'email' ? 'Contact admin to change email' : 
             field === 'status' ? 'Contact admin to change status' : 
             'Contact admin to change this field'}
          </Text>
        )}
      </View>
    );
  };

  const renderDropdown = (field, label, options, editable = true, fullWidth = false) => {
    // Check if editing own profile
    const isEditingOwnProfile = !selectedUserId || selectedUserId === currentUserId;

    // Admin can edit all fields for any user
    // Regular users can edit all fields EXCEPT email and status for their own profile
    let canEdit = editable;

    if (isAdmin) {
      // Admin can edit everything
      canEdit = editable;
    } else if (isEditingOwnProfile) {
      // Regular user editing their own profile - can edit everything except email and status
      canEdit = editable && (field !== 'email' && field !== 'status');
    } else {
      // Regular user trying to edit someone else's profile - not allowed
      canEdit = false;
    }

    return (
      <View style={[styles.inputGroup, { width: isMobile || fullWidth ? '100%' : '48%' }]} key={field}>
        <Text style={styles.inputLabel}>{label}</Text>
        <View style={[
          styles.pickerWrapper,
          !canEdit && styles.disabledInput,
          {
            borderColor: canEdit ? '#e0e6ed' : '#dee2e6',
          }
        ]}>
          <Picker
            selectedValue={formData[field] || ''}
            onValueChange={(value) => canEdit && setFormData({...formData, [field]: value})}
            style={[styles.picker, !canEdit && styles.disabledPicker]}
            enabled={canEdit}
          >
            {options.map((option) => (
              <Picker.Item 
                key={option.value} 
                label={option.label} 
                value={option.value} 
              />
            ))}
          </Picker>
        </View>
        {!canEdit && (
          <Text style={styles.disabledText}>
            {!isEditingOwnProfile ? 'You can only edit your own profile' :
             'Contact admin to change this field'}
          </Text>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#ff6b6b" />
          <Text style={styles.errorText}>Failed to load profile</Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadUserProfile}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const profileInitials = `${(formData.firstname || '').charAt(0)}${(formData.lastname || '').charAt(0)}`.toUpperCase() || 'U';
  const profileRole = (formData.role || formData.user_type || 'Member').toString().toUpperCase();

  return (
    <ActivityTracker>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.container}
      >
        <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView 
          style={styles.keyboardContainer} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isAdmin && selectedUserId ? 
              `Editing: ${user?.firstname} ${user?.lastname}` : 
              'My Profile'
            }
          </Text>
          {isAdmin && (
            <TouchableOpacity 
              onPress={() => setShowUsersModal(true)} 
              style={styles.adminButton}
            >
              <Ionicons name="people" size={20} color="#0f172a" />
              <Text style={styles.adminButtonText}>
                Manage
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Admin Notice Banner */}
        {isAdmin && (
          <View style={styles.adminNotice}>
            <Ionicons name="shield-checkmark" size={20} color={ACCENT_CYAN} />
            <Text style={styles.adminNoticeText}>
              You are logged in as Administrator. 
            </Text>
            <TouchableOpacity 
              onPress={() => setShowUsersModal(true)}
              style={styles.adminNoticeButton}
            >
              <Text style={styles.adminNoticeButtonText}>Manage All Users</Text>
            </TouchableOpacity>
          </View>
        )}

        <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.formContainer}>

            {/* Profile Header Card */}
            <View style={styles.profileHeaderCard}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>{profileInitials}</Text>
              </View>
              <View style={styles.profileHeaderInfo}>
                <Text style={styles.profileName}>
                  {formData.firstname || 'First'} {formData.lastname || 'Last'}
                </Text>
                <Text style={styles.profileEmail}>{formData.email || 'No email on file'}</Text>
                <View style={styles.profileRoleBadge}>
                  <Text style={styles.profileRoleBadgeText}>{profileRole}</Text>
                </View>
              </View>
            </View>

            {/* Personal Information */}
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="person" size={20} color={ACCENT_CYAN} />
                <Text style={styles.sectionTitleText}>Personal Information</Text>
              </View>
              <View style={styles.fieldsRow}>
              {/* First Name - Editable for Admin, Read-only label for others */}
              {isAdmin ? (
                renderTextInput('firstname', 'First Name', 'Enter your first name')
              ) : (
                <View style={[styles.inputGroup, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.inputLabel}>First Name</Text>
                  <View style={styles.readOnlyField}>
                    <Text style={styles.readOnlyText}>
                      {formData.firstname || 'Not specified'}
                    </Text>
                  </View>
                </View>
              )}
              {/* Last Name - Editable for Admin, Read-only label for others */}
              {isAdmin ? (
                renderTextInput('lastname', 'Last Name', 'Enter your last name')
              ) : (
                <View style={[styles.inputGroup, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.inputLabel}>Last Name</Text>
                  <View style={styles.readOnlyField}>
                    <Text style={styles.readOnlyText}>
                      {formData.lastname || 'Not specified'}
                    </Text>
                  </View>
                </View>
              )}
              {/* Username - Editable for Admin, Read-only label for others */}
              {isAdmin ? (
                renderTextInput('username', 'Username', 'Enter your username')
              ) : (
                <View style={[styles.inputGroup, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.inputLabel}>Username</Text>
                  <View style={styles.readOnlyField}>
                    <Text style={styles.readOnlyText}>
                      {formData.username || 'Not specified'}
                    </Text>
                  </View>
                </View>
              )}
              {renderTextInput('email', 'Email', 'Enter your email address')}
              {/* Role - Editable for Admin, Read-only label for others */}
              {isAdmin ? (
                <View style={[styles.inputGroup, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.inputLabel}>Role</Text>
                  <TextInput
                    style={[
                      styles.input,
                      // Disable if admin is editing own profile and trying to change from staff
                      ((!selectedUserId || selectedUserId === currentUserId) && formData.role === 'staff') && styles.disabledInput,
                      {
                        borderColor: '#e0e6ed',
                      }
                    ]}
                    value={formData.role || ''}
                    onChangeText={(text) => {
                      // Check if editing own profile and current role is staff
                      const isEditingOwnProfile = !selectedUserId || selectedUserId === currentUserId;
                      if (isEditingOwnProfile && formData.role === 'staff' && text !== 'staff') {
                        // Don't allow admin to change their own role away from staff
                        return;
                      }
                      setFormData(prev => ({ ...prev, role: text }));
                    }}
                    placeholder="Enter your role"
                    placeholderTextColor="#adb5bd"
                    editable={true}
                    onFocus={() => {
                      // Add focus effect if needed
                    }}
                  />
                  {((!selectedUserId || selectedUserId === currentUserId) && formData.role === 'staff') && (
                    <Text style={styles.disabledText}>
                      Cannot change your own admin role from staff
                    </Text>
                  )}
                </View>
              ) : (
                <View style={[styles.inputGroup, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.inputLabel}>Role</Text>
                  <View style={styles.readOnlyField}>
                    <Text style={styles.readOnlyText}>
                      {formData.role || 'Not specified'}
                    </Text>
                  </View>
                </View>
              )}
              {/* User Type - Only show to Admin */}
              {isAdmin && (
                <View style={[styles.inputGroup, { width: '100%' }]}>
                  <Text style={styles.inputLabel}>User Type</Text>

                  <View style={styles.radioGroup}>
                    {[
                      { label: 'Student', value: 'student' },
                      { label: 'Staff', value: 'staff' },
                      { label: 'Player', value: 'player' }
                    ].map((option) => {
                      // Check multiple possible field names for user type
                      const currentUserType = formData.user_type || formData.usertype || formData.role;
                      const isSelected = currentUserType === option.value;
                      
                      // Check if editing own profile
                      const isEditingOwnProfile = !selectedUserId || selectedUserId === currentUserId;
                      
                      // Admin cannot change their own role away from staff
                      const isDisabled = isEditingOwnProfile && option.value !== 'staff';
                      
                      return (
                        <TouchableOpacity
                          key={option.value}
                          style={[
                            styles.radioOption,
                            isDisabled && styles.disabledRadioOption
                          ]}
                          onPress={() => {
                            if (!isDisabled) {
                              setFormData({...formData, user_type: option.value, role: option.value});
                            }
                          }}
                          disabled={isDisabled}
                        >
                          <View style={[
                            styles.radioCircle,
                            isDisabled && styles.disabledRadioCircle
                          ]}>
                            {isSelected && (
                              <View style={[
                                styles.radioSelected,
                                isDisabled && styles.disabledRadioSelected
                              ]} />
                            )}
                          </View>
                          <Text style={[
                            styles.radioLabel,
                            isDisabled && styles.disabledRadioLabel
                          ]}>
                            {option.label}
                          </Text>
                          {isDisabled && (
                            <Text style={styles.disabledHint}> (Cannot change own admin role)</Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
              </View>
            </View>

            {/* Staff Permissions - Only show when admin is editing a staff user */}
            {isAdmin && selectedUserId && selectedUserId !== currentUserId && 
             ((formData.role && formData.role.toLowerCase() === 'staff') || 
              (formData.user_type && formData.user_type.toLowerCase() === 'staff')) && (
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="shield-checkmark" size={20} color={ACCENT_CYAN} />
                  <Text style={styles.sectionTitleText}>Staff Permissions</Text>
                </View>
                <Text style={styles.permissionsSectionSubtitle}>
                  Control what features this staff member can access
                </Text>
                
                {loadingPermissions ? (
                  <View style={styles.loadingPermissionsContainer}>
                    <ActivityIndicator size="small" color={ACCENT_CYAN} />
                    <Text style={styles.loadingPermissionsText}>Loading permissions...</Text>
                  </View>
                ) : (
                  <View style={styles.permissionsContainer}>
                    {/* Chess Access Toggle */}
                    <View style={styles.permissionRow}>
                      <View style={styles.permissionInfo}>
                        <Text style={styles.permissionTitle}>Grant Chess Access</Text>
                        <Text style={styles.permissionDescription}>
                          Allow access to chess-related features and tournaments
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.toggleSwitch,
                          userPermissions.canViewChess && styles.toggleSwitchActive
                        ]}
                        onPress={() => {
                          const newValue = !userPermissions.canViewChess;
                          updateUserPermission('can_view_chess', newValue);
                        }}
                      >
                        <View style={[
                          styles.toggleThumb,
                          userPermissions.canViewChess && styles.toggleThumbActive
                        ]} />
                      </TouchableOpacity>
                    </View>

                    {/* Private Lesson Access Toggle */}
                    <View style={styles.permissionRow}>
                      <View style={styles.permissionInfo}>
                        <Text style={styles.permissionTitle}>Grant Private Lesson Access</Text>
                        <Text style={styles.permissionDescription}>
                          Allow access to private lesson management and booking features
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.toggleSwitch,
                          userPermissions.canViewLessons && styles.toggleSwitchActive
                        ]}
                        onPress={() => {
                          const newValue = !userPermissions.canViewLessons;
                          updateUserPermission('can_view_lessons', newValue);
                        }}
                      >
                        <View style={[
                          styles.toggleThumb,
                          userPermissions.canViewLessons && styles.toggleThumbActive
                        ]} />
                      </TouchableOpacity>
                    </View>

                    {/* Interest Form Access Toggle */}
                    <View style={styles.permissionRow}>
                      <View style={styles.permissionInfo}>
                        <Text style={styles.permissionTitle}>Grant Interest Form Access</Text>
                        <Text style={styles.permissionDescription}>
                          Allow access to view and manage interest forms and registrations
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.toggleSwitch,
                          userPermissions.canViewForms && styles.toggleSwitchActive
                        ]}
                        onPress={() => {
                          const newValue = !userPermissions.canViewForms;
                          updateUserPermission('can_view_forms', newValue);
                        }}
                      >
                        <View style={[
                          styles.toggleThumb,
                          userPermissions.canViewForms && styles.toggleThumbActive
                        ]} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Address Information */}
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="location" size={20} color={ACCENT_CYAN} />
                <Text style={styles.sectionTitleText}>Address Information</Text>
              </View>
              <View style={styles.fieldsRow}>
                {renderTextInput('address_line_1', 'Address Line 1', 'Enter street address', true, true)}
                {renderTextInput('address_line_2', 'Address Line 2', 'Enter apartment, suite, etc. (optional)')}
                {renderTextInput('address_line_3', 'Address Line 3', 'Enter additional address info (optional)')}
                {renderTextInput('city', 'City', 'Enter your city')}
                {renderTextInput('state', 'State', 'Enter state (2 letters)')}
                {renderTextInput('zip', 'ZIP Code', 'Enter your ZIP code')}
              </View>
            </View>

            {/* Security Information */}
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="lock-closed" size={20} color={ACCENT_CYAN} />
                <Text style={styles.sectionTitleText}>Security Information</Text>
              </View>
              <View style={styles.fieldsRow}>
                {renderTextInput('question', 'Security Question', 'Enter your security question')}
                {renderTextInput('answer', 'Security Answer', 'Enter your security answer')}
              </View>
              {isAdmin && (
                <View style={styles.adminOnlyField}>
                  <Text style={styles.adminFieldLabel}>Admin Only:</Text>
                  {renderTextInput('password', 'Password', 'Enter new password (leave blank to keep current)', true, true)}
                </View>
              )}
            </View>

            {/* Account Status (Admin/Display Only) */}
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="information-circle" size={20} color={ACCENT_CYAN} />
                <Text style={styles.sectionTitleText}>Account Information</Text>
              </View>
              {renderStatusDropdown()}

              {/* Read-only info */}
              <View style={styles.statsGrid}>
                <View style={[styles.statCard, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.statLabel}>User ID</Text>
                  <Text style={styles.statValue}>{user.users_id}</Text>
                </View>
                <View style={[styles.statCard, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.statLabel}>Created Date</Text>
                  <Text style={styles.statValue}>
                    {user.created_date ? new Date(user.created_date).toLocaleDateString() : 'N/A'}
                  </Text>
                </View>
                <View style={[styles.statCard, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.statLabel}>Last Updated</Text>
                  <Text style={styles.statValue}>
                    {user.updated_date ? new Date(user.updated_date).toLocaleDateString() : 'N/A'}
                  </Text>
                </View>
                <View style={[styles.statCard, { width: isMobile ? '100%' : '48%' }]}>
                  <Text style={styles.statLabel}>Last Updated By</Text>
                  <Text style={styles.statValue}>{user.last_updated_by || 'N/A'}</Text>
                </View>
              </View>
            </View>

            {/* Save Button */}
            <TouchableOpacity 
              style={[styles.saveButton, saving && styles.saveButtonDisabled]} 
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="save" size={20} color="#fff" style={styles.saveIcon} />
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Delete Account Button (Non-admin users only, when viewing own profile) */}
            {!isAdmin && (!selectedUserId || selectedUserId === currentUserId) && (
              <TouchableOpacity 
                style={styles.deleteAccountButton} 
                onPress={handleDeleteAccount}
              >
                <Ionicons name="trash" size={20} color="#fff" style={styles.deleteIcon} />
                <Text style={styles.deleteAccountButtonText}>Delete My Account</Text>
              </TouchableOpacity>
            )}

            {/* Return to My Profile Button (Admin only, when editing others) */}
            {isAdmin && selectedUserId && selectedUserId !== currentUserId && (
              <TouchableOpacity 
                style={styles.returnToMyProfileButton} 
                onPress={() => loadUserProfile()}
              >
                <Ionicons name="person" size={20} color={ACCENT_CYAN} style={styles.saveIcon} />
                <Text style={styles.returnToMyProfileButtonText}>Return to My Profile</Text>
              </TouchableOpacity>
            )}

          </View>
        </ScrollView>

        {/* Users Management Modal */}
        <Modal
          visible={showUsersModal}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setShowUsersModal(false)}
        >
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>Manage Users</Text>
              <TouchableOpacity
                onPress={() => setShowUsersModal(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            {/* User Type Tabs */}
            {renderUserTabs()}
            
            {/* User Deletion Management Button */}
            <View style={styles.deletionManagementContainer}>
              <TouchableOpacity
                style={styles.deletionManagementButton}
                onPress={() => {
                  setShowUsersModal(false);
                  navigation.navigate('PendingDeletions');
                }}
              >
                <Ionicons name="trash-outline" size={18} color="#fff" />
                <Text style={styles.deletionManagementText}>Manage User Deletion Requests</Text>
                <Ionicons name="chevron-forward" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalSearchContainer}>
              <TextInput
                style={styles.modalSearchInput}
                value={searchQuery}
                onChangeText={(text) => {
                  setSearchQuery(text);
                  searchUsers(text);
                }}
                placeholder="Search users by name or email..."
                placeholderTextColor="#999"
              />
              {searching && <ActivityIndicator size="small" color={ACCENT_CYAN} style={styles.searchSpinner} />}
            </View>
            
            <ScrollView style={styles.modalUsersList}>
              {getFilteredUsers().map((userItem) => (
                <View key={userItem.users_id} style={styles.modalUserContainer}>
                  <TouchableOpacity
                    style={[
                      styles.modalUserItem,
                      selectedUserId === userItem.users_id && styles.modalSelectedUserItem
                    ]}
                    onPress={() => selectUser(userItem.users_id)}
                  >
                    <View style={styles.modalUserInfo}>
                      <Text style={styles.modalUserName}>
                        {userItem.firstname} {userItem.lastname}
                        {userItem.admin_user === 'Y' && (
                          <Text style={styles.adminBadge}> (Admin)</Text>
                        )}
                      </Text>
                      <Text style={styles.modalUserEmail}>{userItem.email}</Text>
                      <View style={styles.modalUserStatusContainer}>
                        <Text style={[
                          styles.modalUserStatus,
                          userItem.status === 'active' ? styles.statusActive : styles.statusInactive
                        ]}>
                          {userItem.status}
                        </Text>
                        <Text style={styles.modalUserRole}>
                          {userItem.role || userItem.user_type || 'No role'}
                        </Text>
                      </View>
                      
                      {/* Admin Role Management - Inline within user card for staff members */}
                      {((userItem.role === 'staff') || (userItem.user_type === 'staff')) && userItem.users_id !== currentUserId && (
                        <View style={styles.inlineAdminControls}>
                          <Text style={styles.inlineAdminLabel}>Admin Access:</Text>
                          {userItem.admin_user === 'Y' ? (
                            <TouchableOpacity
                              style={styles.inlineRemoveAdminButton}
                              onPress={(e) => {
                                e.stopPropagation();
                                handleAdminRoleChange(userItem.users_id, userItem.firstname, userItem.lastname, false);
                              }}
                            >
                              <Ionicons name="shield-checkmark" size={14} color="#fff" />
                              <Text style={styles.inlineRemoveAdminButtonText}>Remove Admin</Text>
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity
                              style={styles.inlineMakeAdminButton}
                              onPress={(e) => {
                                e.stopPropagation();
                                handleAdminRoleChange(userItem.users_id, userItem.firstname, userItem.lastname, true);
                              }}
                            >
                              <Ionicons name="shield" size={14} color="#fff" />
                              <Text style={styles.inlineMakeAdminButtonText}>Make Admin</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#666" />
                  </TouchableOpacity>
                </View>
              ))}
              {getFilteredUsers().length === 0 && (
                <Text style={styles.modalNoUsersText}>
                  {searchQuery ? 
                    `No ${activeUserTab === 'all' ? 'users' : activeUserTab} found matching your search.` : 
                    `No ${activeUserTab === 'all' ? 'users' : activeUserTab} available.`
                  }
                </Text>
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>
        </KeyboardAvoidingView>
        </SafeAreaView>
      </LinearGradient>
    </ActivityTracker>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 20,
    fontSize: 18,
    color: '#0f172a',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#f8fafc',
  },
  errorText: {
    fontSize: 20,
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginTop: 20,
    marginBottom: 30,
    textAlign: 'center',
    fontWeight: '500',
  },
  retryButton: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.1)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  retryButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingTop: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },
  backButton: {
    marginRight: 16,
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  headerTitle: {
    flex: 1,
    color: '#0f172a',
    fontSize: 22,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  adminButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  adminButtonText: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: 'bold',
    marginLeft: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  adminNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 248, 225, 0.9)',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 224, 130, 0.8)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  adminNoticeText: {
    flex: 1,
    fontSize: 15,
    color: '#e65100',
    marginLeft: 12,
    fontWeight: '500',
  },
  adminNoticeButton: {
    backgroundColor: 'rgba(255, 140, 66, 0.8)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  adminNoticeButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  adminOnlyField: {
    backgroundColor: 'rgba(255, 243, 224, 0.9)',
    padding: 16,
    borderRadius: 12,
    marginTop: 12,
    borderLeftWidth: 4,
    borderLeftColor: 'rgba(255, 140, 66, 0.8)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  adminFieldLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scrollContainer: {
    flex: 1,
  },
  formContainer: {
    padding: 20,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  profileHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.05)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ACCENT_CYAN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#ffffff',
  },
  profileHeaderInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 8,
  },
  profileRoleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  profileRoleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: ACCENT_CYAN,
    letterSpacing: 0.5,
  },
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.05)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
    paddingBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#e2e8f0',
  },
  sectionTitleText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  fieldsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  statCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
    marginLeft: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.05)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  input: {
    borderWidth: 2,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    backgroundColor: '#ffffff',
    minHeight: 50,
    fontWeight: '500',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.05)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  disabledInput: {
    backgroundColor: '#f8fafc',
    color: '#64748b',
    borderColor: '#e2e8f0',
  },
  disabledText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 6,
    fontStyle: 'italic',
    marginLeft: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  readOnlyField: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#f8f9fa',
    minHeight: 50,
    justifyContent: 'center',
  },
  readOnlyText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#495057',
  },
  pickerWrapper: {
    marginBottom: 20,
  },
  picker: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    height: 50,
    paddingHorizontal: 12,
    fontSize: 16,
    color: '#2c3e50',
    fontWeight: '500',
  },
  disabledPicker: {
    backgroundColor: '#f8f9fa',
    color: '#95a5a6',
    borderColor: '#dee2e6',
  },
  saveButton: {
    backgroundColor: 'rgba(122, 193, 67, 0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 25,
    marginTop: 12,
    marginBottom: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  saveButtonDisabled: {
    backgroundColor: 'rgba(222, 226, 230, 0.6)',
    shadowOpacity: 0,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  saveIcon: {
    marginRight: 10,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  deleteAccountButton: {
    backgroundColor: 'rgba(220, 53, 69, 0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 25,
    marginTop: 8,
    marginBottom: 20,
    shadowColor: '#dc3545',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 2,
    borderColor: '#dc3545',
  },
  deleteIcon: {
    marginRight: 8,
  },
  deleteAccountButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  returnToMyProfileButton: {
    backgroundColor: '#fff',
    borderWidth: 2,
    bordercolor: ACCENT_CYAN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 25,
    marginTop: 16,
    marginBottom: 40,
    shadowcolor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  returnToMyProfileButtonText: {
    color: ACCENT_CYAN,
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  // Dropdown Styles
  dropdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    borderColor: '#e0e6ed',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#fff',
    minHeight: 50,
  },
  dropdownButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#2c3e50',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropdownModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    margin: 20,
    minWidth: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  dropdownTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 16,
    textAlign: 'center',
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginVertical: 2,
  },
  selectedDropdownOption: {
    backgroundColor: '#e8f5e8',
  },
  dropdownOptionText: {
    fontSize: 16,
    color: '#2c3e50',
    fontWeight: '500',
  },
  selectedDropdownOptionText: {
    color: BRAND_GREEN,
    fontWeight: 'bold',
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(255, 230, 204, 0.95)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  modalHeaderTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // Tab Styles
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginHorizontal: 2,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  activeTab: {
    backgroundcolor: ACCENT_CYAN,
    shadowcolor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6c757d',
    marginRight: 4,
  },
  activeTabText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  tabCount: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6c757d',
  },
  activeTabCount: {
    color: '#fff',
    fontWeight: 'bold',
  },
  modalCloseButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: '#f8f9fa',
  },
  modalSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  modalSearchInput: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 25,
    paddingHorizontal: 20,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fafafa',
    fontWeight: '500',
  },
  searchSpinner: {
    marginLeft: 12,
  },
  modalUsersList: {
    flex: 1,
    padding: 16,
  },
  modalUserItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 16,
    marginVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  modalSelectedUserItem: {
    backgroundColor: '#e8f5e8',
    borderColor: BRAND_GREEN,
    borderWidth: 2,
    shadowColor: BRAND_GREEN,
    shadowOpacity: 0.2,
  },
  modalUserInfo: {
    flex: 1,
  },
  modalUserName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#2c3e50',
    marginBottom: 4,
  },
  modalUserEmail: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 6,
    fontWeight: '500',
  },
  modalUserStatusContainer: {
    alignSelf: 'flex-start',
  },
  modalUserStatus: {
    fontSize: 12,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statusActive: {
    backgroundColor: '#d4edda',
    color: '#155724',
  },
  statusInactive: {
    backgroundColor: '#f8d7da',
    color: '#721c24',
  },
  modalNoUsersText: {
    padding: 40,
    textAlign: 'center',
    color: '#95a5a6',
    fontStyle: 'italic',
    fontSize: 16,
  },
  // Admin Role Management Styles
  modalUserContainer: {
    marginVertical: 4,
  },
  adminBadge: {
    color: ACCENT_CYAN,
    fontWeight: 'bold',
    fontSize: 12,
  },
  modalUserRole: {
    fontSize: 12,
    color: '#7f8c8d',
    marginTop: 4,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  // Inline admin controls (within user card)
  inlineAdminControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
  },
  inlineAdminLabel: {
    fontSize: 12,
    color: '#6c757d',
    fontWeight: '600',
  },
  inlineMakeAdminButton: {
    backgroundColor: BRAND_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  inlineMakeAdminButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4,
  },
  inlineRemoveAdminButton: {
    backgroundColor: '#dc3545',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  inlineRemoveAdminButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4,
  },
  // Legacy admin controls (keep for backward compatibility)
  adminRoleControls: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  adminRoleLabel: {
    fontSize: 14,
    color: '#495057',
    fontWeight: '600',
  },
  adminToggleContainer: {
    flexDirection: 'row',
  },
  makeAdminButton: {
    backgroundColor: BRAND_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  makeAdminButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  removeAdminButton: {
    backgroundColor: '#dc3545',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  removeAdminButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  // Radio Button Styles
  radioGroup: {
    flexDirection: 'column',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: '#e2e8f0',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  radioSelected: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0284c7',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  radioLabel: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.05)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  debugText: {
    fontSize: 12,
    color: '#ffeb3b',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    padding: 8,
    borderRadius: 4,
    marginBottom: 8,
    fontFamily: 'monospace',
  },
  debugInfo: {
    backgroundColor: 'rgba(255, 235, 59, 0.2)',
    padding: 8,
    marginVertical: 4,
    borderRadius: 4,
  },
  disabledRadioOption: {
    opacity: 0.5,
  },
  disabledRadioCircle: {
    borderColor: 'rgba(255, 255, 255, 0.4)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  disabledRadioSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  disabledRadioLabel: {
    color: 'rgba(255, 255, 255, 0.6)',
  },
  disabledHint: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    fontStyle: 'italic',
    marginLeft: 8,
  },
  deletionManagementContainer: {
    marginHorizontal: 16,
    marginVertical: 12,
  },
  deletionManagementButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#dc3545',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    shadowColor: '#dc3545',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  deletionManagementText: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
    marginRight: 8,
  },
  // Permission Toggle Styles
  permissionsSectionSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  loadingPermissionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadingPermissionsText: {
    marginLeft: 8,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  permissionsContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  permissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  permissionInfo: {
    flex: 1,
    marginRight: 16,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
  },
  permissionDescription: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 18,
  },
  toggleSwitch: {
    width: 50,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  toggleSwitchActive: {
    backgroundColor: BRAND_GREEN,
    borderColor: BRAND_GREEN,
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
    alignSelf: 'flex-start',
  },
  toggleThumbActive: {
    alignSelf: 'flex-end',
  },
});

export default ProfileScreen;
