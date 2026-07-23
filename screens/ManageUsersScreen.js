import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  FlatList,
  RefreshControl,
  Switch,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';

// Match HomeScreen light theme (elderly-friendly)
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const ManageUsersScreen = ({ navigation }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [bulkModalVisible, setBulkModalVisible] = useState(false);
  const [bulkPermissions, setBulkPermissions] = useState({
    can_view_chess: false,
    can_view_lessons: false,
    can_view_forms: false
  });

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl('/admin/all-users'));
      const data = await response.json();
      
      if (response.ok) {
        setUsers(data.users || []);
      } else {
        Alert.alert('Error', 'Failed to load users');
      }
    } catch (error) {
      console.error('Error loading users:', error);
      Alert.alert('Error', 'Network error while loading users');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  };

  const updateUserPermission = async (userId, permissionType, value) => {
    try {
      const user = users.find(u => u.users_id === userId);
      if (!user) return;

      const updatedPermissions = {
        can_view_chess: Boolean(user.can_view_chess),
        can_view_lessons: Boolean(user.can_view_lessons),
        can_view_forms: Boolean(user.can_view_forms),
        [permissionType]: value
      };

      const response = await authFetch(`/admin/users/${userId}/permissions`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedPermissions),
      });

      if (response.ok) {
        // Update local state
        setUsers(prevUsers => 
          prevUsers.map(u => 
            u.users_id === userId 
              ? { ...u, [permissionType]: value ? 1 : 0 }
              : u
          )
        );
      } else {
        const error = await response.json();
        Alert.alert('Error', error.message || 'Failed to update permissions');
      }
    } catch (error) {
      console.error('Error updating permissions:', error);
      Alert.alert('Error', 'Network error while updating permissions');
    }
  };

  const handleBulkUpdate = async () => {
    try {
      const response = await fetch(buildApiUrl('/admin/users/bulk-permissions'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_ids: selectedUsers,
          permissions: bulkPermissions
        }),
      });

      if (response.ok) {
        const result = await response.json();
        Alert.alert('Success', result.message);
        setBulkModalVisible(false);
        setSelectedUsers([]);
        await loadUsers();
      } else {
        const error = await response.json();
        Alert.alert('Error', error.message || 'Failed to update permissions');
      }
    } catch (error) {
      console.error('Error bulk updating permissions:', error);
      Alert.alert('Error', 'Network error while updating permissions');
    }
  };

  const toggleUserSelection = (userId) => {
    // Only allow selection of staff users
    const user = users.find(u => u.users_id === userId);
    if (user && user.user_type !== 'staff') {
      Alert.alert('Info', 'Only staff users can be selected for permission management');
      return;
    }
    
    setSelectedUsers(prev => {
      if (prev.includes(userId)) {
        return prev.filter(id => id !== userId);
      } else {
        return [...prev, userId];
      }
    });
  };

  const selectAllUsers = () => {
    // Only allow selection of staff users for bulk operations
    const staffUsers = users.filter(u => u.user_type === 'staff');
    if (selectedUsers.length === staffUsers.length) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(staffUsers.map(u => u.users_id));
    }
  };

  const renderUserCard = ({ item }) => {
    const isSelected = selectedUsers.includes(item.users_id);
    const isAdmin = item.admin_user === 'Y';
    const isStaff = item.user_type === 'staff';
    const isStudent = item.user_type === 'student';
    const isPlayer = item.user_type === 'player';

    // Get user type badge color
    const getUserTypeBadge = () => {
      switch(item.user_type) {
        case 'staff': return { color: '#10B981', text: 'STAFF' };
        case 'student': return { color: '#3B82F6', text: 'STUDENT' };
        case 'player': return { color: '#8B5CF6', text: 'PLAYER' };
        default: return { color: '#6B7280', text: 'USER' };
      }
    };

    const userTypeBadge = getUserTypeBadge();

    return (
      <View style={[styles.userCard, isSelected && styles.selectedUserCard]}>
        <View style={styles.userHeader}>
          {/* Only show selection checkbox for staff users */}
          {isStaff && (
            <TouchableOpacity
              style={styles.selectButton}
              onPress={() => toggleUserSelection(item.users_id)}
            >
              <Ionicons 
                name={isSelected ? "checkbox" : "square-outline"} 
                size={20} 
                color={isSelected ? ACCENT_CYAN : "rgba(255,255,255,0.6)"} 
              />
            </TouchableOpacity>
          )}
          
          <View style={[styles.userInfo, !isStaff && styles.userInfoFullWidth]}>
            <View style={styles.userNameRow}>
              <Text style={styles.userName}>
                {item.firstname} {item.lastname}
              </Text>
              <View style={[styles.userTypeBadge, { backgroundColor: userTypeBadge.color }]}>
                <Text style={styles.userTypeBadgeText}>{userTypeBadge.text}</Text>
              </View>
              {isAdmin && (
                <View style={styles.adminBadge}>
                  <Text style={styles.adminBadgeText}>ADMIN</Text>
                </View>
              )}
            </View>
            <Text style={styles.userEmail}>{item.email}</Text>
            {item.role && <Text style={styles.userRole}>{item.role}</Text>}
          </View>
        </View>

        {/* Only show permissions for staff users */}
        {isStaff && (
          <View style={styles.permissionsContainer}>
            <Text style={styles.permissionsTitle}>Staff Permissions</Text>
            
            <View style={styles.permissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="chess" size={16} color="#8B5CF6" />
                <Text style={styles.permissionLabel}>Grant Chess Access</Text>
              </View>
              <Switch
                value={Boolean(item.can_view_chess)}
                onValueChange={(value) => updateUserPermission(item.users_id, 'can_view_chess', value)}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: 'rgba(139,92,246,0.6)' }}
                thumbColor={item.can_view_chess ? '#8B5CF6' : 'rgba(255,255,255,0.8)'}
                disabled={isAdmin} // Admins always have access
              />
            </View>

            <View style={styles.permissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="school" size={16} color="#10B981" />
                <Text style={styles.permissionLabel}>Grant Private Lesson Access</Text>
              </View>
              <Switch
                value={Boolean(item.can_view_lessons)}
                onValueChange={(value) => updateUserPermission(item.users_id, 'can_view_lessons', value)}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: 'rgba(16,185,129,0.6)' }}
                thumbColor={item.can_view_lessons ? '#10B981' : 'rgba(255,255,255,0.8)'}
                disabled={isAdmin} // Admins always have access
              />
            </View>

            <View style={styles.permissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="document-text" size={16} color="#EF4444" />
                <Text style={styles.permissionLabel}>Grant Interest Form Access</Text>
              </View>
              <Switch
                value={Boolean(item.can_view_forms)}
                onValueChange={(value) => updateUserPermission(item.users_id, 'can_view_forms', value)}
                trackColor={{ false: 'rgba(255,255,255,0.2)', true: 'rgba(239,68,68,0.6)' }}
                thumbColor={item.can_view_forms ? '#EF4444' : 'rgba(255,255,255,0.8)'}
                disabled={isAdmin} // Admins always have access
              />
            </View>
          </View>
        )}

        {/* Show info message for non-staff users */}
        {!isStaff && (
          <View style={styles.nonStaffInfo}>
            <Ionicons name="information-circle" size={16} color="rgba(255,255,255,0.6)" />
            <Text style={styles.nonStaffInfoText}>
              {isStudent ? 'Student accounts do not require staff permissions' : 
               isPlayer ? 'Player accounts do not require staff permissions' : 
               'This user type does not require staff permissions'}
            </Text>
          </View>
        )}
      </View>
    );
  };

  const renderBulkModal = () => (
    <Modal
      visible={bulkModalVisible}
      transparent={true}
      animationType="slide"
      onRequestClose={() => setBulkModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Bulk Update Staff Permissions ({selectedUsers.length} staff users)
            </Text>
            <TouchableOpacity
              onPress={() => setBulkModalVisible(false)}
              style={styles.modalCloseButton}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <View style={styles.bulkPermissionsContainer}>
            <View style={styles.bulkPermissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="chess" size={20} color="#8B5CF6" />
                <Text style={styles.bulkPermissionLabel}>Grant Chess Access</Text>
              </View>
              <Switch
                value={bulkPermissions.can_view_chess}
                onValueChange={(value) => setBulkPermissions(prev => ({...prev, can_view_chess: value}))}
                trackColor={{ false: '#767577', true: 'rgba(139,92,246,0.6)' }}
                thumbColor={bulkPermissions.can_view_chess ? '#8B5CF6' : '#f4f3f4'}
              />
            </View>

            <View style={styles.bulkPermissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="school" size={20} color="#10B981" />
                <Text style={styles.bulkPermissionLabel}>Grant Private Lesson Access</Text>
              </View>
              <Switch
                value={bulkPermissions.can_view_lessons}
                onValueChange={(value) => setBulkPermissions(prev => ({...prev, can_view_lessons: value}))}
                trackColor={{ false: '#767577', true: 'rgba(16,185,129,0.6)' }}
                thumbColor={bulkPermissions.can_view_lessons ? '#10B981' : '#f4f3f4'}
              />
            </View>

            <View style={styles.bulkPermissionRow}>
              <View style={styles.permissionInfo}>
                <Ionicons name="document-text" size={20} color="#EF4444" />
                <Text style={styles.bulkPermissionLabel}>Grant Interest Form Access</Text>
              </View>
              <Switch
                value={bulkPermissions.can_view_forms}
                onValueChange={(value) => setBulkPermissions(prev => ({...prev, can_view_forms: value}))}
                trackColor={{ false: '#767577', true: 'rgba(239,68,68,0.6)' }}
                thumbColor={bulkPermissions.can_view_forms ? '#EF4444' : '#f4f3f4'}
              />
            </View>
          </View>

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setBulkModalVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.applyButton}
              onPress={handleBulkUpdate}
            >
              <Text style={styles.applyButtonText}>Apply Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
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
              <Text style={styles.headerText}>Manage Users</Text>
            </View>
            <View style={styles.headerRight}>
              {selectedUsers.length > 0 && (
                <TouchableOpacity
                  style={styles.bulkButton}
                  onPress={() => setBulkModalVisible(true)}
                >
                  <Ionicons name="settings" size={20} color="#0f172a" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Selection Controls */}
          {users.length > 0 && (
            <View style={styles.selectionControls}>
              <TouchableOpacity
                style={styles.selectAllButton}
                onPress={selectAllUsers}
              >
                <Ionicons 
                  name={selectedUsers.length === users.filter(u => u.user_type === 'staff').length && users.filter(u => u.user_type === 'staff').length > 0 ? "checkbox" : "square-outline"} 
                  size={18} 
                  color="#0f172a" 
                />
                <Text style={styles.selectAllText}>
                  {selectedUsers.length === users.filter(u => u.user_type === 'staff').length && users.filter(u => u.user_type === 'staff').length > 0 ? 'Deselect All Staff' : 'Select All Staff'}
                </Text>
              </TouchableOpacity>
              
              {selectedUsers.length > 0 && (
                <Text style={styles.selectedCount}>
                  {selectedUsers.length} staff selected
                </Text>
              )}
            </View>
          )}

          {/* Users List */}
          <FlatList
            data={users}
            renderItem={renderUserCard}
            keyExtractor={(item) => item.users_id}
            style={styles.usersList}
            contentContainerStyle={styles.usersListContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            showsVerticalScrollIndicator={false}
          />
        </SafeAreaView>

        {renderBulkModal()}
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
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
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
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerRight: {
    width: 40,
    alignItems: 'flex-end',
  },
  bulkButton: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  selectionControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginHorizontal: 20,
    borderRadius: 12,
    marginBottom: 16,
  },
  selectAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectAllText: {
    color: '#0f172a',
    fontWeight: '600',
    marginLeft: 8,
  },
  selectedCount: {
    color: '#475569',
    fontWeight: '500',
    fontSize: 14,
  },
  usersList: {
    flex: 1,
  },
  usersListContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  userCard: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  selectedUserCard: {
    borderColor: ACCENT_CYAN,
    borderWidth: 2,
    backgroundColor: 'rgba(255,140,66,0.15)',
  },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  selectButton: {
    marginRight: 12,
    padding: 4,
  },
  userInfo: {
    flex: 1,
  },
  userInfoFullWidth: {
    marginLeft: 0, // Remove left margin when no select button
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 8,
  },
  userTypeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginRight: 6,
  },
  userTypeBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  adminBadge: {
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  adminBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  userEmail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 2,
  },
  userRole: {
    fontSize: 12,
    color: '#475569',
    textTransform: 'capitalize',
  },
  permissionsContainer: {
    padding: 16,
  },
  permissionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
  },
  permissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  permissionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  permissionLabel: {
    fontSize: 14,
    color: '#1e293b',
    marginLeft: 8,
    fontWeight: '500',
  },
  nonStaffInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  nonStaffInfoText: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 8,
    fontStyle: 'italic',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    flex: 1,
  },
  modalCloseButton: {
    padding: 4,
  },
  bulkPermissionsContainer: {
    marginBottom: 24,
  },
  bulkPermissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  bulkPermissionLabel: {
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
    fontWeight: '500',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: '600',
  },
  applyButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    backgroundColor: ACCENT_CYAN,
  },
  applyButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});

export default ManageUsersScreen;
