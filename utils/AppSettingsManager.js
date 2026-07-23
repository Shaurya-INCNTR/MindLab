import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from './authFetch';

// Generic admin-editable key/value text store - the string-valued
// counterpart to FeatureFlagsManager.js's booleans. Use this for any copy
// shown in the app that an admin should be able to change without a code
// deploy (e.g. the "Summer" in "Summer Class Schedule" on the Home screen).
class AppSettingsManager {
  /**
   * Fetch all app settings from the API
   */
  async fetchAppSettings() {
    try {
      const response = await fetch(buildApiUrl('/app-settings'));

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success && data.app_settings) {
        return data.app_settings;
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      console.error('AppSettings: Error fetching app settings:', error);
      return {};
    }
  }

  /**
   * Get a single setting's value, falling back to defaultValue if missing
   */
  async getAppSetting(settingKey, defaultValue = '') {
    try {
      const settings = await this.fetchAppSettings();
      const setting = settings[settingKey];

      if (setting && setting.value !== null && setting.value !== undefined) {
        return setting.value;
      }

      return defaultValue;
    } catch (error) {
      console.error(`AppSettings: Error getting setting '${settingKey}':`, error);
      return defaultValue;
    }
  }

  /**
   * Update an app setting (admin function - requires a logged-in admin's
   * bearer token, attached automatically by authFetch)
   */
  async updateAppSetting(settingKey, value, description = null) {
    try {
      const payload = { setting_value: value };
      if (description) {
        payload.description = description;
      }

      const response = await authFetch(`/app-settings/${settingKey}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        return true;
      } else {
        throw new Error(data.error || 'Update failed');
      }
    } catch (error) {
      console.error(`AppSettings: Error updating setting '${settingKey}':`, error);
      throw error;
    }
  }
}

// Export singleton instance
export const appSettingsManager = new AppSettingsManager();

// Export convenience functions
export const fetchAppSettings = () => appSettingsManager.fetchAppSettings();
export const getAppSetting = (settingKey, defaultValue) => appSettingsManager.getAppSetting(settingKey, defaultValue);
export const updateAppSetting = (settingKey, value, description) => appSettingsManager.updateAppSetting(settingKey, value, description);

export default appSettingsManager;
