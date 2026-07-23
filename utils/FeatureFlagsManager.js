import { buildApiUrl } from '../config/apiConfig';

class FeatureFlagsManager {
  constructor() {
    // No caching - always fetch fresh data
  }

  /**
   * Fetch all feature flags from the API
   */
  async fetchFeatureFlags() {
    try {
      //console.log('FeatureFlags: Fetching from API...');
      const response = await fetch(buildApiUrl('/feature-flags'));
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.success && data.feature_flags) {
        //console.log('FeatureFlags: Data fetched successfully', data.feature_flags);
        return data.feature_flags;
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      console.error('FeatureFlags: Error fetching feature flags:', error);
      
      // Return default values if fetch fails
      return {
        private_lesson: { value: true },
        student_access: { value: true },
        player_access: { value: true }
      };
    }
  }

  /**
   * Check if a specific feature is enabled
   */
  async isFeatureEnabled(featureKey) {
    try {
      const flags = await this.fetchFeatureFlags();
      const feature = flags[featureKey];
      
      if (feature && typeof feature.value === 'boolean') {
        return feature.value;
      }
      
      // Default to true if feature not found
      console.warn(`FeatureFlags: Feature '${featureKey}' not found, defaulting to enabled`);
      return true;
    } catch (error) {
      console.error(`FeatureFlags: Error checking feature '${featureKey}':`, error);
      return true; // Default to enabled on error
    }
  }

  /**
   * Get feature flag value with default
   */
  async getFeatureValue(featureKey, defaultValue = true) {
    try {
      const flags = await this.fetchFeatureFlags();
      const feature = flags[featureKey];
      
      if (feature && typeof feature.value === 'boolean') {
        return feature.value;
      }
      
      return defaultValue;
    } catch (error) {
      console.error(`FeatureFlags: Error getting feature value for '${featureKey}':`, error);
      return defaultValue;
    }
  }

  /**
   * Update a feature flag (admin function)
   */
  async updateFeatureFlag(featureKey, value, description = null) {
    try {
      const payload = { feature_value: value ? 1 : 0 };
      if (description) {
        payload.description = description;
      }

      const response = await fetch(buildApiUrl(`/feature-flags/${featureKey}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.success) {
        //console.log(`FeatureFlags: Successfully updated '${featureKey}' to ${value}`);
        return true;
      } else {
        throw new Error(data.error || 'Update failed');
      }
    } catch (error) {
      console.error(`FeatureFlags: Error updating feature '${featureKey}':`, error);
      throw error;
    }
  }
}

// Export singleton instance
export const featureFlagsManager = new FeatureFlagsManager();

// Export convenience functions
export const isFeatureEnabled = (featureKey) => featureFlagsManager.isFeatureEnabled(featureKey);
export const getFeatureValue = (featureKey, defaultValue) => featureFlagsManager.getFeatureValue(featureKey, defaultValue);
export const updateFeatureFlag = (featureKey, value, description) => featureFlagsManager.updateFeatureFlag(featureKey, value, description);

export default featureFlagsManager;
