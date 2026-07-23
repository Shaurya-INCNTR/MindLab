import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { storage } from './WebUtils';

class InactivityManager {
  constructor() {
    this.timeout = null;
    this.timeoutDuration = 30 * 60 * 1000; // 30 minutes in milliseconds
    this.onTimeoutCallback = null;
    this.isActive = true;
    this.appStateSubscription = null;
    
    // Bind methods to preserve context
    this.resetTimeout = this.resetTimeout.bind(this);
    this.handleAppStateChange = this.handleAppStateChange.bind(this);
  }

  /**
   * Initialize the inactivity manager
   * @param {Function} onTimeoutCallback - Function to call when timeout occurs
   */
  init(onTimeoutCallback) {
    this.onTimeoutCallback = onTimeoutCallback;
    this.startTimeout();
    
    // Listen for app state changes (background/foreground)
    this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);
  }

  /**
   * Handle app state changes (background/foreground)
   */
  handleAppStateChange(nextAppState) {
    if (nextAppState === 'active') {
      // App came to foreground, reset timeout
      this.isActive = true;
      this.resetTimeout();
    } else if (nextAppState === 'background' || nextAppState === 'inactive') {
      // App went to background, clear timeout
      this.isActive = false;
      this.clearTimeout();
    }
  }

  /**
   * Start the inactivity timeout
   */
  startTimeout() {
    if (!this.isActive) return;
    
    this.clearTimeout();
    this.timeout = setTimeout(() => {
      //console.log(`InactivityManager: User inactive for ${this.timeoutDuration / 1000} seconds, timing out...`);
      this.handleTimeout();
    }, this.timeoutDuration);
  }

  /**
   * Reset the inactivity timeout (called on user activity)
   */
  resetTimeout() {
    if (!this.isActive) return;
    
    this.clearTimeout();
    this.startTimeout();
  }

  /**
   * Clear the current timeout
   */
  clearTimeout() {
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = null;
    }
  }

  /**
   * Handle timeout occurrence
   */
  async handleTimeout() {
    try {
      //console.log('InactivityManager: User inactive for specified duration, timing out...');
      
      // First clear the timeout to prevent multiple triggers
      this.clearTimeout();
      
      // Clear user session data (for cleanup)
      await this.clearUserSession();
      
      // Stop the inactivity manager
      this.isActive = false;
      
      // Call the timeout callback with a small delay to avoid React update conflicts
      if (this.onTimeoutCallback) {
        setTimeout(() => {
          if (this.onTimeoutCallback) {
            this.onTimeoutCallback();
          }
        }, 50);
      }
    } catch (error) {
      console.error('InactivityManager: Error during timeout handling:', error);
      // Still try to call the callback for navigation with delay
      if (this.onTimeoutCallback) {
        setTimeout(() => {
          if (this.onTimeoutCallback) {
            this.onTimeoutCallback();
          }
        }, 50);
      }
    }
  }

  /**
   * Clear user session data from AsyncStorage
   */
  async clearUserSession() {
    try {
      const keys = [
        'email',
        'password',
        'users_id',
        'userType',
        'firstname',
        'lastname',
        'authToken',
        'isAdmin',
      ];
      await AsyncStorage.multiRemove(keys);
      // On web, `storage` (utils/WebUtils.js) backs onto localStorage, a separate
      // store from AsyncStorage — clear both so a "logged out" web session can't
      // retain authToken in localStorage.
      await Promise.all(keys.map((key) => storage.removeItem(key)));
      //console.log('InactivityManager: User session cleared');
    } catch (error) {
      console.error('InactivityManager: Error clearing session:', error);
    }
  }

  /**
   * Manually trigger user activity (for programmatic resets)
   */
  recordActivity() {
    this.resetTimeout();
  }

  /**
   * Force logout - can be called manually when session issues are detected
   */
  async forceLogout() {
    try {
      //console.log('InactivityManager: Force logout triggered');
      
      // Clear timeout and session
      this.clearTimeout();
      await this.clearUserSession();
      this.isActive = false;
      
      // Trigger callback for navigation with delay
      if (this.onTimeoutCallback) {
        setTimeout(() => {
          if (this.onTimeoutCallback) {
            this.onTimeoutCallback();
          }
        }, 50);
      }
    } catch (error) {
      console.error('InactivityManager: Error during force logout:', error);
    }
  }

  /**
   * Destroy the inactivity manager and clean up listeners
   */
  destroy() {
    this.clearTimeout();
    
    // Remove app state listener
    if (this.appStateSubscription) {
      this.appStateSubscription?.remove();
      this.appStateSubscription = null;
    }
    
    this.onTimeoutCallback = null;
    this.isActive = false;
  }

  /**
   * Update timeout duration
   * @param {number} minutes - New timeout duration in minutes
   */
  setTimeoutDuration(minutes) {
    this.timeoutDuration = minutes * 60 * 1000;
    if (this.timeout) {
      // Restart with new duration
      this.resetTimeout();
    }
  }

  /**
   * Get remaining time until timeout (for debugging)
   */
  getRemainingTime() {
    if (!this.timeout) return 0;
    return this.timeoutDuration;
  }
}

// Export singleton instance
export const inactivityManager = new InactivityManager();
export default inactivityManager;
