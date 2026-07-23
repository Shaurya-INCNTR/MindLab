import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  Modal,
  FlatList
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SystemSettings from '../utils/SystemSettings';
import DebugLogger from '../utils/DebugLogger';
import { isFeatureEnabled, updateFeatureFlag } from '../utils/FeatureFlagsManager';
import { getAppSetting, updateAppSetting } from '../utils/AppSettingsManager';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const BACKGROUND_GRADIENT_START = '#fafbfc';
const BACKGROUND_GRADIENT_END = '#f1f3f6';
const DARK_TEXT = '#1a1a1a';
const MEDIUM_TEXT = '#4a5568';
const LIGHT_TEXT = '#718096';
const DANGER_RED = '#e53e3e';

const SystemSettingsScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugLogs, setDebugLogs] = useState([]);
  const [groupLessonsEnabled, setGroupLessonsEnabled] = useState(true);
  const [groupLessonsSaving, setGroupLessonsSaving] = useState(false);
  const [paymentInvoicesEnabled, setPaymentInvoicesEnabled] = useState(true);
  const [paymentInvoicesSaving, setPaymentInvoicesSaving] = useState(false);
  const [scheduleSeason, setScheduleSeason] = useState('Summer');
  const [scheduleSeasonSaving, setScheduleSeasonSaving] = useState(false);
  
  // System control states
  const [settings, setSettings] = useState({
    allowNewTournaments: true,
    allowTournamentUpdates: true,
    allowTournamentDeletion: true,
    allowRegistrations: true,
    allowStudentRegistrations: true,
    allowPlayerRegistrations: true,
    allowPlayerUpdates: true,
    allowPlayerDeletion: true,
    allowJotFormSync: true,
    maintenanceMode: false,
    debugMode: false,
    emailNotifications: true
  });

  useEffect(() => {
    checkAdminAccess();
    loadSystemSettings();
    loadFeatureFlags();
    loadAppSettings();
  }, []);

  const checkAdminAccess = async () => {
    try {
      const adminStatus = await SystemSettings.isAdmin();
      if (!adminStatus) {
        Alert.alert(
          'Access Denied',
          'This area is restricted to system administrators only.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
        return;
      }
      setIsAdmin(true);
    } catch (error) {
      console.error('Error checking admin access:', error);
      navigation.goBack();
    }
  };

  const loadSystemSettings = async () => {
    try {
      setLoading(true);
      const settings = await SystemSettings.getSettings();
     // console.log('Loaded settings:', settings);
      
      // Ensure all new settings exist with default values
      const defaultSettings = {
        allowNewTournaments: true,
        allowTournamentUpdates: true,
        allowTournamentDeletion: true,
        allowRegistrations: true,
        allowStudentRegistrations: true,
        allowPlayerRegistrations: true,
        allowPlayerUpdates: true,
        allowPlayerDeletion: true,
        allowJotFormSync: true,
        maintenanceMode: false,
        debugMode: false,
        emailNotifications: true
      };
      
      const mergedSettings = { ...defaultSettings, ...settings };
      //console.log('Merged settings:', mergedSettings);
      setSettings(mergedSettings);
    } catch (error) {
      console.error('Error loading system settings:', error);
      Alert.alert('Error', 'Failed to load system settings');
    } finally {
      setLoading(false);
    }
  };

  const loadFeatureFlags = async () => {
    try {
      const enabled = await isFeatureEnabled('group_lessons');
      setGroupLessonsEnabled(enabled);
    } catch (error) {
      console.error('Error loading feature flags:', error);
    }
    try {
      const enabled = await isFeatureEnabled('payment_invoices');
      setPaymentInvoicesEnabled(enabled);
    } catch (error) {
      console.error('Error loading feature flags:', error);
    }
  };

  const loadAppSettings = async () => {
    try {
      const season = await getAppSetting('home_schedule_season', 'Summer');
      setScheduleSeason(season);
    } catch (error) {
      console.error('Error loading app settings:', error);
    }
  };

  const saveScheduleSeason = async () => {
    setScheduleSeasonSaving(true);
    try {
      await updateAppSetting(
        'home_schedule_season',
        scheduleSeason,
        'Season word shown in the Home screen calendar heading, e.g. "Summer Class Schedule"'
      );
      await DebugLogger.userAction(`Home schedule season set to "${scheduleSeason}"`);
      Alert.alert('Success', 'Home screen heading updated.');
    } catch (error) {
      console.error('Error updating home_schedule_season setting:', error);
      Alert.alert('Error', 'Failed to update the Home screen heading. Please try again.');
    } finally {
      setScheduleSeasonSaving(false);
    }
  };

  const toggleGroupLessons = async (value) => {
    setGroupLessonsEnabled(value);
    setGroupLessonsSaving(true);
    try {
      await updateFeatureFlag(
        'group_lessons',
        value,
        'Controls visibility of the Group Lessons option on the Welcome screen'
      );
      await DebugLogger.userAction(`Group Lessons feature flag set to ${value}`);
    } catch (error) {
      console.error('Error updating group_lessons feature flag:', error);
      setGroupLessonsEnabled(!value);
      Alert.alert('Error', 'Failed to update Group Lessons visibility. Please try again.');
    } finally {
      setGroupLessonsSaving(false);
    }
  };

  const togglePaymentInvoices = async (value) => {
    setPaymentInvoicesEnabled(value);
    setPaymentInvoicesSaving(true);
    try {
      await updateFeatureFlag(
        'payment_invoices',
        value,
        'Controls visibility of the Payment Invoice button on the Payment Management screen'
      );
      await DebugLogger.userAction(`Payment Invoices feature flag set to ${value}`);
    } catch (error) {
      console.error('Error updating payment_invoices feature flag:', error);
      setPaymentInvoicesEnabled(!value);
      Alert.alert('Error', 'Failed to update Payment Invoices visibility. Please try again.');
    } finally {
      setPaymentInvoicesSaving(false);
    }
  };

  const saveSystemSettings = async () => {
    try {
      setSaving(true);
      await SystemSettings.saveSettings(settings);
      await DebugLogger.userAction('System settings updated', settings);
      Alert.alert('Success', 'System settings updated successfully!');
    } catch (error) {
      console.error('Error saving system settings:', error);
      await DebugLogger.error('Failed to save system settings', error);
      Alert.alert('Error', error.message || 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key, value) => {
    setSettings(prev => ({
      ...prev,
      [key]: value
    }));
    DebugLogger.userAction(`Setting ${key} changed to ${value}`);
  };

  const openDebugPanel = async () => {
    try {
      const logs = await DebugLogger.getDebugLogs();
      setDebugLogs(logs);
      setShowDebugModal(true);
    } catch (error) {
      Alert.alert('Error', 'Failed to load debug logs');
    }
  };

  const clearDebugLogs = async () => {
    Alert.alert(
      'Clear Debug Logs',
      'Are you sure you want to clear all debug logs?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await DebugLogger.clearDebugLogs();
            setDebugLogs([]);
            await DebugLogger.userAction('Debug logs cleared');
          }
        }
      ]
    );
  };

  const resetToDefaults = () => {
    Alert.alert(
      'Reset to Defaults',
      'Are you sure you want to reset all settings to their default values?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            setSettings({
              allowNewTournaments: true,
              allowTournamentUpdates: true,
              allowTournamentDeletion: true,
              allowRegistrations: true,
              allowStudentRegistrations: true,
              allowPlayerRegistrations: true,
              allowPlayerUpdates: true,
              allowPlayerDeletion: true,
              allowJotFormSync: true,
              maintenanceMode: false,
              debugMode: false
            });
          }
        }
      ]
    );
  };

  const renderSettingItem = (title, description, key, icon, isWarning = false) => (
    <View style={[styles.settingItem, isWarning && styles.warningItem]}>
      <View style={styles.settingContent}>
        <View style={styles.settingHeader}>
          <View style={[styles.settingIcon, isWarning && styles.warningIcon]}>
            <Ionicons name={icon} size={20} color={isWarning ? DANGER_RED : ACCENT_CYAN} />
          </View>
          <View style={styles.settingTexts}>
            <Text style={[styles.settingTitle, isWarning && styles.warningTitle]}>{title}</Text>
            <Text style={styles.settingDescription}>{description}</Text>
          </View>
        </View>
      </View>
      <Switch
        value={settings[key]}
        onValueChange={(value) => updateSetting(key, value)}
        trackColor={{ false: '#e2e8f0', true: isWarning ? DANGER_RED + '40' : BRAND_GREEN + '40' }}
        thumbColor={settings[key] ? (isWarning ? DANGER_RED : BRAND_GREEN) : '#cbd5e0'}
        ios_backgroundColor="#e2e8f0"
      />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading system settings...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.accessDeniedContainer}>
          <Ionicons name="warning" size={64} color={DANGER_RED} />
          <Text style={styles.accessDeniedText}>Access Denied</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Debug: Log current settings
  //console.log('Current settings in render:', settings);

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="settings" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.headerText}>System Settings</Text>
          </View>
          <TouchableOpacity onPress={resetToDefaults} style={styles.resetButton}>
            <Feather name="refresh-ccw" size={20} color="#0f172a" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Admin Notice */}
        <View style={styles.adminNotice}>
          <Ionicons name="shield-checkmark" size={24} color="#0284c7" />
          <View style={styles.adminNoticeText}>
            <Text style={styles.adminNoticeTitle}>Administrator Controls</Text>
            <Text style={styles.adminNoticeDesc}>
              Control system-wide functionality and access permissions
            </Text>
          </View>
        </View>

        {/* Scheduling & Closures Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Scheduling & Closures</Text>
          <TouchableOpacity
            style={styles.navItem}
            onPress={() => navigation.navigate('AdminClosureDays')}
            activeOpacity={0.7}
          >
            <View style={styles.navItemIcon}>
              <Ionicons name="calendar-outline" size={20} color={ACCENT_CYAN} />
            </View>
            <View style={styles.navItemText}>
              <Text style={styles.navItemTitle}>Manage Closure Days</Text>
              <Text style={styles.navItemSubtitle}>
                Block dates so no private lessons can be booked (federal holidays preloaded)
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={LIGHT_TEXT} />
          </TouchableOpacity>
        </View>

        {/* Home Screen Content Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Home Screen Content</Text>
          <View style={styles.settingItem}>
            <View style={styles.settingContent}>
              <View style={styles.settingHeader}>
                <View style={styles.settingIcon}>
                  <Ionicons name="text" size={20} color={ACCENT_CYAN} />
                </View>
                <View style={styles.settingTexts}>
                  <Text style={styles.settingTitle}>Schedule Heading Word</Text>
                  <Text style={styles.settingDescription}>
                    The word shown before "Class Schedule" on the Home screen calendar (e.g. "Summer")
                  </Text>
                </View>
              </View>
            </View>
          </View>
          <View style={styles.textSettingRow}>
            <TextInput
              style={styles.textSettingInput}
              value={scheduleSeason}
              onChangeText={setScheduleSeason}
              placeholder="Summer"
              maxLength={40}
            />
            <TouchableOpacity
              style={[styles.textSettingSaveButton, scheduleSeasonSaving && styles.saveButtonDisabled]}
              onPress={saveScheduleSeason}
              disabled={scheduleSeasonSaving}
            >
              {scheduleSeasonSaving ? (
                <ActivityIndicator size="small" color="#0f172a" />
              ) : (
                <Text style={styles.textSettingSaveButtonText}>Save</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Lessons Management Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lessons Management</Text>
          <View style={styles.settingItem}>
            <View style={styles.settingContent}>
              <View style={styles.settingHeader}>
                <View style={styles.settingIcon}>
                  <Ionicons name="people-circle" size={20} color={ACCENT_CYAN} />
                </View>
                <View style={styles.settingTexts}>
                  <Text style={styles.settingTitle}>Group Lessons</Text>
                  <Text style={styles.settingDescription}>
                    Show or hide the Group Lessons option on the Welcome screen
                  </Text>
                </View>
              </View>
            </View>
            {groupLessonsSaving ? (
              <ActivityIndicator size="small" color={ACCENT_CYAN} />
            ) : (
              <Switch
                value={groupLessonsEnabled}
                onValueChange={toggleGroupLessons}
                trackColor={{ false: '#e2e8f0', true: BRAND_GREEN + '40' }}
                thumbColor={groupLessonsEnabled ? BRAND_GREEN : '#cbd5e0'}
                ios_backgroundColor="#e2e8f0"
              />
            )}
          </View>
        </View>

        {/* Payments Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Payments</Text>
          <View style={styles.settingItem}>
            <View style={styles.settingContent}>
              <View style={styles.settingHeader}>
                <View style={styles.settingIcon}>
                  <Ionicons name="receipt" size={20} color={ACCENT_CYAN} />
                </View>
                <View style={styles.settingTexts}>
                  <Text style={styles.settingTitle}>Payment Invoices</Text>
                  <Text style={styles.settingDescription}>
                    Show or hide the Payment Invoice button on the Payment Management screen
                  </Text>
                </View>
              </View>
            </View>
            {paymentInvoicesSaving ? (
              <ActivityIndicator size="small" color={ACCENT_CYAN} />
            ) : (
              <Switch
                value={paymentInvoicesEnabled}
                onValueChange={togglePaymentInvoices}
                trackColor={{ false: '#e2e8f0', true: BRAND_GREEN + '40' }}
                thumbColor={paymentInvoicesEnabled ? BRAND_GREEN : '#cbd5e0'}
                ios_backgroundColor="#e2e8f0"
              />
            )}
          </View>
        </View>

        {/* Tournament Management Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tournament Management</Text>
          {renderSettingItem(
            'Allow New Tournaments',
            'Enable creation of new tournaments',
            'allowNewTournaments',
            'add-circle'
          )}
          {renderSettingItem(
            'Allow Tournament Updates',
            'Enable editing of existing tournaments',
            'allowTournamentUpdates',
            'create'
          )}
          {renderSettingItem(
            'Allow Tournament Deletion',
            'Enable permanent deletion of tournaments',
            'allowTournamentDeletion',
            'trash',
            true
          )}
        </View>

        {/* Registration & Players Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Registration & Players</Text>
          {renderSettingItem(
            'Allow General Registrations',
            'Enable all new registrations (master toggle)',
            'allowRegistrations',
            'person-add'
          )}
          {renderSettingItem(
            'Allow Student Registrations',
            'Enable new student account registrations',
            'allowStudentRegistrations',
            'library-outline'
          )}
          {renderSettingItem(
            'Allow Player Registrations',
            'Enable new player account registrations',
            'allowPlayerRegistrations',
            'trophy-outline'
          )}
          {renderSettingItem(
            'Allow Player Updates',
            'Enable editing of player information',
            'allowPlayerUpdates',
            'create'
          )}
          {renderSettingItem(
            'Allow Player Deletion',
            'Enable permanent deletion of player records',
            'allowPlayerDeletion',
            'person-remove',
            true
          )}
        </View>

        {/* Data Management Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data Management</Text>
          {renderSettingItem(
            'Allow JotForm Sync',
            'Enable synchronization of player data from JotForm',
            'allowJotFormSync',
            'cloud-download'
          )}
        </View>

        {/* Notifications Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          {renderSettingItem(
            'Email Notifications',
            'Send emails for bookings, cancellations, reschedules, and instructor assignments',
            'emailNotifications',
            'mail'
          )}
        </View>

        {/* System Control Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>System Control</Text>
          {renderSettingItem(
            'Maintenance Mode',
            'Temporarily disable system for maintenance',
            'maintenanceMode',
            'construct',
            true
          )}
          {renderSettingItem(
            'Debug Mode',
            'Enable detailed logging and error reporting',
            'debugMode',
            'bug'
          )}
        </View>

        {/* Save Button */}
        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
          onPress={saveSystemSettings}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color="#0f172a" style={{ marginRight: 8 }} />
              <Text style={styles.saveButtonText}>Save Settings</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Warning Notice */}
        <View style={styles.warningNotice}>
          <Ionicons name="warning" size={20} color={DANGER_RED} />
          <Text style={styles.warningNoticeText}>
            Changes take effect immediately. Use caution when disabling critical functionality.
          </Text>
        </View>

        {/* Debug Panel Button - Only show when debug mode is enabled */}
        {settings.debugMode && (
          <TouchableOpacity
            style={styles.debugButton}
            onPress={openDebugPanel}
          >
            <Ionicons name="terminal" size={20} color="#0f172a" style={{ marginRight: 8 }} />
            <Text style={styles.debugButtonText}>View Debug Logs</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* Debug Modal */}
      <Modal
        visible={showDebugModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={styles.debugModalContainer}>
          <View style={styles.debugModalHeader}>
            <Text style={styles.debugModalTitle}>Debug Logs</Text>
            <View style={styles.debugModalActions}>
              <TouchableOpacity
                style={styles.debugClearButton}
                onPress={clearDebugLogs}
              >
                <Ionicons name="trash" size={20} color={DANGER_RED} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.debugCloseButton}
                onPress={() => setShowDebugModal(false)}
              >
                <Ionicons name="close" size={24} color={DARK_TEXT} />
              </TouchableOpacity>
            </View>
          </View>
          
          <FlatList
            data={debugLogs.slice().reverse()} // Show newest first
            style={styles.debugLogsList}
            keyExtractor={(item, index) => index.toString()}
            renderItem={({ item }) => (
              <View style={styles.debugLogItem}>
                <View style={styles.debugLogHeader}>
                  <Text style={[styles.debugLogCategory, 
                    item.category === 'ERROR' && styles.debugLogError,
                    item.category === 'WARNING' && styles.debugLogWarning,
                    item.category === 'API' && styles.debugLogApi,
                    item.category === 'USER' && styles.debugLogUser
                  ]}>
                    [{item.category}]
                  </Text>
                  <Text style={styles.debugLogTime}>
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </Text>
                </View>
                <Text style={styles.debugLogMessage}>{item.message}</Text>
                {item.data && (
                  <Text style={styles.debugLogData}>{item.data}</Text>
                )}
              </View>
            )}
            ListEmptyComponent={() => (
              <View style={styles.debugEmptyState}>
                <Ionicons name="document-text" size={48} color={LIGHT_TEXT} />
                <Text style={styles.debugEmptyText}>No debug logs available</Text>
              </View>
            )}
          />
        </SafeAreaView>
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 10,
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  backButton: {
    marginRight: 16,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    color: '#0f172a',
    fontSize: 22,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  resetButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  accessDeniedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  accessDeniedText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  adminNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 20,
    borderRadius: 10,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  adminNoticeText: {
    flex: 1,
    marginLeft: 16,
  },
  adminNoticeTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  adminNoticeDesc: {
    fontSize: 14,
    color: '#475569',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  section: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 10,
    padding: 20,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
  },
  navItemIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  navItemText: { flex: 1 },
  navItemTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  navItemSubtitle: { fontSize: 12, color: '#475569', marginTop: 2 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  warningItem: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderLeftWidth: 4,
    borderLeftColor: 'rgba(255, 255, 255, 0.5)',
    borderRadius: 5,
  },
  settingContent: {
    flex: 1,
  },
  settingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  warningIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  settingTexts: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  warningTitle: {
    color: '#0f172a',
    fontWeight: 'bold',
  },
  settingDescription: {
    fontSize: 14,
    color: '#475569',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  textSettingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
  },
  textSettingInput: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0f172a',
  },
  textSettingSaveButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  textSettingSaveButtonText: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '700',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    paddingVertical: 16,
    borderRadius: 10,
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 20,
  },
  saveButtonDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  saveButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  warningNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 16,
    borderRadius: 10,
    marginHorizontal: 16,
    marginBottom: 20,
  },
  warningNoticeText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  debugButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    padding: 16,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginBottom: 16,
  },
  debugButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  debugModalContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  debugModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ACCENT_CYAN,
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 20,
  },
  debugModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  debugModalActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  debugClearButton: {
    padding: 8,
    marginRight: 12,
  },
  debugCloseButton: {
    padding: 4,
  },
  debugLogsList: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  debugLogItem: {
    backgroundColor: '#fff',
    margin: 8,
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: BRAND_GREEN,
  },
  debugLogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  debugLogCategory: {
    fontSize: 12,
    fontWeight: 'bold',
    color: BRAND_GREEN,
  },
  debugLogError: {
    color: DANGER_RED,
  },
  debugLogWarning: {
    color: ACCENT_CYAN,
  },
  debugLogApi: {
    color: '#007bff',
  },
  debugLogUser: {
    color: '#6f42c1',
  },
  debugLogTime: {
    fontSize: 12,
    color: LIGHT_TEXT,
  },
  debugLogMessage: {
    fontSize: 14,
    color: DARK_TEXT,
    marginBottom: 4,
  },
  debugLogData: {
    fontSize: 12,
    color: MEDIUM_TEXT,
    fontFamily: 'monospace',
    backgroundColor: '#f1f3f4',
    padding: 8,
    borderRadius: 4,
  },
  debugEmptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  debugEmptyText: {
    fontSize: 16,
    color: LIGHT_TEXT,
    marginTop: 12,
  },
});

export default SystemSettingsScreen;
