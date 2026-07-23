// API Configuration
// Change this configuration for different environments (DEV/PROD)

const API_CONFIG = {
  // Development Configuration
  DEV: {
    BASE_URL: 'http://YOUR_DEV_SERVER_IP:80',
    TIMEOUT: 30000, // 30 seconds
  },
  
  // Production Configuration  
  PROD: {
    BASE_URL: 'http://YOUR_PROD_SERVER_IP:80',
    TIMEOUT: 120000, // 120 seconds
  }
};

// Set the current environment here
// Change this to 'PROD' when deploying to production
const CURRENT_ENVIRONMENT = 'DEV'; // Change to 'DEV' for development

// Export the current configuration
export const API_BASE_URL = API_CONFIG[CURRENT_ENVIRONMENT].BASE_URL;
export const API_TIMEOUT = API_CONFIG[CURRENT_ENVIRONMENT].TIMEOUT;

// Helper function to build full API URLs
export const buildApiUrl = (endpoint) => {
  // Remove leading slash if present to avoid double slashes
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  return `${API_BASE_URL}/${cleanEndpoint}`;
};

// Export the configuration object for advanced usage
export default API_CONFIG[CURRENT_ENVIRONMENT];
