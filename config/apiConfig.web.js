// Web-specific API configuration for CORS handling
import { Platform } from 'react-native';

const API_CONFIG = {
  // Development Configuration
  DEV: {
    BASE_URL: Platform.OS === 'web' 
      ? 'http://YOUR_DEV_SERVER_IP:80'  // Direct connection from web browser
      : 'http://YOUR_DEV_SERVER_IP:80', // Mobile app connection
    TIMEOUT: 30000, // 30 seconds
  },
  
  // Production Configuration  
  PROD: {
    BASE_URL: Platform.OS === 'web'
      ? 'http://YOUR_PROD_SERVER_IP:80'  // Web browser connection
      : 'http://YOUR_PROD_SERVER_IP:80', // Mobile app connection
    TIMEOUT: 120000, // 120 seconds
  }
};

// Set the current environment here
const CURRENT_ENVIRONMENT = 'DEV'; // Change to 'PROD' for production environment

// Export the current configuration
export const API_BASE_URL = API_CONFIG[CURRENT_ENVIRONMENT].BASE_URL;
export const API_TIMEOUT = API_CONFIG[CURRENT_ENVIRONMENT].TIMEOUT;

// Helper function to build full API URLs with platform detection
export const buildApiUrl = (endpoint) => {
  // Remove leading slash if present to avoid double slashes
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  const url = `${API_BASE_URL}/${cleanEndpoint}`;
  
  if (Platform.OS === 'web') {
   // console.log('Building API URL for web:', url);
  }
  
  return url;
};

// Web-specific fetch wrapper to handle CORS
export const webFetch = async (url, options = {}) => {
  if (Platform.OS !== 'web') {
    // Use regular fetch for mobile
    return fetch(url, options);
  }

  // Web-specific fetch with CORS handling
  const webOptions = {
    ...options,
    mode: 'cors', // Explicitly set CORS mode
    credentials: 'omit', // Don't send credentials for CORS
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...options.headers,
    },
  };

  //console.log('Making web request to:', url);
 // console.log('Web request options:', webOptions);

  try {
    const response = await fetch(url, webOptions);
    //console.log('Web response received:', response.status, response.statusText);
    return response;
  } catch (error) {
    console.error('Web fetch error:', error);
    
    // If CORS error, try without explicit CORS mode
    if (error.message.includes('CORS') || error.message.includes('Network')) {
     // console.log('Retrying without explicit CORS mode...');
      const fallbackOptions = {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      };
      return fetch(url, fallbackOptions);
    }
    
    throw error;
  }
};

// Export the configuration object for advanced usage
export default API_CONFIG[CURRENT_ENVIRONMENT];