import SystemSettings from './SystemSettings';
import { buildApiUrl } from '../config/apiConfig';

class DebugLogger {
  static async log(message, data = null, category = 'INFO') {
    try {
      const isDebugMode = await SystemSettings.isDebugMode();
      
      if (isDebugMode) {
        const timestamp = new Date().toISOString();
        const logEntry = {
          timestamp,
          category,
          message,
          data: data ? JSON.stringify(data, null, 2) : null,
          screen: this.getCurrentScreen()
        };
        
        // Console log for development
        // console.log(`[DEBUG ${category}] ${timestamp}:`, message);
        // if (data) {
          // console.log('Data:', data);
        // }
        
        // Store debug logs in AsyncStorage for admin review
        await this.storeDebugLog(logEntry);
        
        // Send to backend if configured
        await this.sendToBackend(logEntry);
      }
    } catch (error) {
      console.error('Debug logger error:', error);
    }
  }

  static async error(message, error = null) {
    await this.log(message, error, 'ERROR');
  }

  static async warn(message, data = null) {
    await this.log(message, data, 'WARNING');
  }

  static async info(message, data = null) {
    await this.log(message, data, 'INFO');
  }

  static async apiCall(url, method, requestData = null, responseData = null) {
    await this.log(`API Call: ${method} ${url}`, {
      request: requestData,
      response: responseData
    }, 'API');
  }

  static async userAction(action, data = null) {
    await this.log(`User Action: ${action}`, data, 'USER');
  }

  static async storeDebugLog(logEntry) {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const existingLogs = await AsyncStorage.getItem('debug_logs');
      let logs = existingLogs ? JSON.parse(existingLogs) : [];
      
      // Keep only last 100 logs to prevent storage bloat
      logs.push(logEntry);
      if (logs.length > 100) {
        logs = logs.slice(-100);
      }
      
      await AsyncStorage.setItem('debug_logs', JSON.stringify(logs));
    } catch (error) {
      console.error('Error storing debug log:', error);
    }
  }

  static async getDebugLogs() {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const logs = await AsyncStorage.getItem('debug_logs');
      return logs ? JSON.parse(logs) : [];
    } catch (error) {
      console.error('Error retrieving debug logs:', error);
      return [];
    }
  }

  static async clearDebugLogs() {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.removeItem('debug_logs');
    } catch (error) {
      console.error('Error clearing debug logs:', error);
    }
  }

  static async sendToBackend(logEntry) {
    try {
      // Only send if we have a backend endpoint configured
      const response = await fetch(buildApiUrl('debug-logs'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(logEntry),
        timeout: 5000
      });
      
      if (!response.ok) {
        console.warn('Failed to send debug log to backend');
      }
    } catch (error) {
      // Silently fail - debug logging shouldn't break the app
      console.warn('Debug log backend send failed:', error.message);
    }
  }

  static getCurrentScreen() {
    // This would need to be enhanced with navigation state tracking
    // For now, return a placeholder
    return 'Unknown';
  }

  static async getSystemInfo() {
    try {
      const isDebugMode = await SystemSettings.isDebugMode();
      if (!isDebugMode) return null;

      return {
        debugMode: isDebugMode,
        timestamp: new Date().toISOString(),
        platform: require('react-native').Platform.OS,
        version: require('react-native').Platform.Version,
        // Add more system info as needed
      };
    } catch (error) {
      console.error('Error getting system info:', error);
      return null;
    }
  }
}

export default DebugLogger;
