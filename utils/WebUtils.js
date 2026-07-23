import { Platform, Dimensions } from 'react-native';

// Platform detection utilities for web version
export const isWeb = Platform.OS === 'web';
export const isMobile = Platform.OS === 'ios' || Platform.OS === 'android';

// Screen utilities
export const getScreenSize = () => {
  const { width, height } = Dimensions.get('window');
  return { width, height };
};

export const isSmallScreen = () => {
  const { width } = getScreenSize();
  return width < 768;
};

export const isMediumScreen = () => {
  const { width } = getScreenSize();
  return width >= 768 && width < 1024;
};

export const isLargeScreen = () => {
  const { width } = getScreenSize();
  return width >= 1024;
};

// Navigation utilities for web
export const webNavigation = {
  // Handle browser back button
  handleBackButton: (navigation) => {
    if (isWeb && window.history.length > 1) {
      window.history.back();
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    }
  },
  
  // Update browser URL (for deep linking)
  updateURL: (screenName, params = {}) => {
    if (isWeb) {
      const url = new URL(window.location);
      url.searchParams.set('screen', screenName);
      
      Object.keys(params).forEach(key => {
        url.searchParams.set(key, params[key]);
      });
      
      window.history.pushState({}, '', url);
    }
  }
};

// Storage utilities that work on both platforms
export const storage = {
  getItem: async (key) => {
    if (isWeb) {
      return localStorage.getItem(key);
    } else {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      return await AsyncStorage.getItem(key);
    }
  },
  
  setItem: async (key, value) => {
    if (isWeb) {
      localStorage.setItem(key, value);
    } else {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.setItem(key, value);
    }
  },
  
  removeItem: async (key) => {
    if (isWeb) {
      localStorage.removeItem(key);
    } else {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      await AsyncStorage.removeItem(key);
    }
  }
};

// Alert utilities for better web UX
export const webAlert = {
  alert: (title, message, buttons = []) => {
    if (isWeb) {
      // Use browser alert for now, could be enhanced with custom modal
      if (buttons.length > 0 && buttons[0].onPress) {
        if (window.confirm(`${title}\n\n${message}`)) {
          buttons[0].onPress();
        }
      } else {
        window.alert(`${title}\n\n${message}`);
      }
    } else {
      const { Alert } = require('react-native');
      Alert.alert(title, message, buttons);
    }
  }
};

// Image utilities for web optimization
export const webImage = {
  getOptimizedImageUri: (uri, width, height) => {
    if (isWeb && uri && uri.startsWith('http')) {
      // Add image optimization parameters for web
      return `${uri}?w=${width}&h=${height}&q=80`;
    }
    return uri;
  }
};

// Network utilities
export const network = {
  // Check if device is online
  isOnline: () => {
    if (isWeb) {
      return navigator.onLine;
    } else {
      // Use NetInfo for mobile
      return true; // Fallback, implement NetInfo if needed
    }
  },
  
  // Listen for network changes
  onNetworkChange: (callback) => {
    if (isWeb) {
      window.addEventListener('online', () => callback(true));
      window.addEventListener('offline', () => callback(false));
    }
  }
};

export default {
  isWeb,
  isMobile,
  getScreenSize,
  isSmallScreen,
  isMediumScreen,
  isLargeScreen,
  webNavigation,
  storage,
  webAlert,
  webImage,
  network
};