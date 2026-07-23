import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';



// Default system settings (fallback if API is unavailable)
const DEFAULT_SETTINGS = {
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

export class SystemSettings {
  static async getSettings() {
    try {
      // First try to get from API
      const response = await fetch(buildApiUrl('/system-settings'), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 5000 // 5 second timeout
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.settings) {
          // Cache the settings locally
          await AsyncStorage.setItem('systemSettings', JSON.stringify(data.settings));
          await AsyncStorage.setItem('systemSettingsLastUpdate', Date.now().toString());
          return data.settings;
        }
      }
      
      // Fallback to cached settings if API fails
      const cachedSettings = await AsyncStorage.getItem('systemSettings');
      if (cachedSettings) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(cachedSettings) };
      }
      
      return DEFAULT_SETTINGS;
    } catch (error) {
      console.error('Error loading system settings:', error);
      
      // Try to get cached settings
      try {
        const cachedSettings = await AsyncStorage.getItem('systemSettings');
        if (cachedSettings) {
          return { ...DEFAULT_SETTINGS, ...JSON.parse(cachedSettings) };
        }
      } catch (cacheError) {
        console.error('Error loading cached settings:', cacheError);
      }
      
      return DEFAULT_SETTINGS;
    }
  }

  static async getSetting(key) {
    const settings = await this.getSettings();
    return settings[key] ?? DEFAULT_SETTINGS[key];
  }

  static async isFeatureEnabled(feature) {
    return await this.getSetting(feature);
  }

  static async saveSettings(newSettings) {
    try {
      const adminEmail = await AsyncStorage.getItem('email');
      
      // Check admin status via API instead of hardcoding
      const isAdminUser = await this.isAdmin();
      if (!isAdminUser) {
        throw new Error('Unauthorized. Admin access required.');
      }

      const response = await fetch(buildApiUrl('/system-settings'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          settings: newSettings,
          admin_email: adminEmail
        })
      });

      const data = await response.json();
      
      if (response.ok && data.success) {
        // Update local cache
        await AsyncStorage.setItem('systemSettings', JSON.stringify(newSettings));
        await AsyncStorage.setItem('systemSettingsLastUpdate', Date.now().toString());
        return { success: true, message: data.message };
      } else {
        throw new Error(data.error || 'Failed to update settings');
      }
    } catch (error) {
      console.error('Error saving system settings:', error);
      throw error;
    }
  }

  // Check if user is admin
  static async isAdmin() {
    try {
      const email = await AsyncStorage.getItem('email');
      if (!email) return false;
      
      const response = await fetch(buildApiUrl('/check-admin-status'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email })
      });
      
      const data = await response.json();
      return data.is_admin || false;
    } catch (error) {
      console.error('Error checking admin status:', error);
      return false;
    }
  }

  // Quick maintenance mode check (separate API endpoint for performance)
  static async checkMaintenanceMode() {
    try {
      const response = await fetch(buildApiUrl('/system-settings/check-maintenance'), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 3000 // Quick timeout for maintenance check
      });

      if (response.ok) {
        const data = await response.json();
        return data.maintenanceMode || false;
      }
      
      // Fallback to cached value
      return await this.getSetting('maintenanceMode');
    } catch (error) {
      console.error('Error checking maintenance mode:', error);
      return await this.getSetting('maintenanceMode');
    }
  }

  // Convenience methods for common checks
  static async canCreateTournaments() {
    return await this.getSetting('allowNewTournaments');
  }

  static async canUpdateTournaments() {
    return await this.getSetting('allowTournamentUpdates');
  }

  static async canDeleteTournaments() {
    return await this.getSetting('allowTournamentDeletion');
  }

  static async canRegisterPlayers() {
    return await this.getSetting('allowRegistrations');
  }

  static async canRegisterStudents() {
    const generalRegistrations = await this.getSetting('allowRegistrations');
    const studentRegistrations = await this.getSetting('allowStudentRegistrations');
    return generalRegistrations && studentRegistrations;
  }

  static async canRegisterPlayersSpecific() {
    const generalRegistrations = await this.getSetting('allowRegistrations');
    const playerRegistrations = await this.getSetting('allowPlayerRegistrations');
    return generalRegistrations && playerRegistrations;
  }

  static async canUpdatePlayers() {
    return await this.getSetting('allowPlayerUpdates');
  }

  static async canDeletePlayers() {
    return await this.getSetting('allowPlayerDeletion');
  }

  static async canSyncJotForm() {
    return await this.getSetting('allowJotFormSync');
  }

  static async isMaintenanceMode() {
    return await this.getSetting('maintenanceMode');
  }

  static async isDebugMode() {
    return await this.getSetting('debugMode');
  }
}

export default SystemSettings;
