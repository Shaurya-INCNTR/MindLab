// Test connectivity to your API server
import { Platform } from 'react-native';
import { buildApiUrl } from '../config/apiConfig';

export const testServerConnection = async () => {
  // console.log(('Testing server connection...');
  // console.log(('Platform:', Platform.OS);
  // console.log(('API Base URL:', buildApiUrl(''));
  
  try {
    // Test basic connectivity
    const testUrl = buildApiUrl('ping'); // or any simple endpoint
    // console.log(('Testing URL:', testUrl);
    
    const response = await fetch(testUrl, {
      method: 'GET',
      mode: Platform.OS === 'web' ? 'cors' : undefined,
      headers: {
        'Accept': 'application/json',
      },
    });
    
    // console.log(('Test response status:', response.status);
    // console.log(('Test response headers:', [...response.headers.entries()]);
    
    if (response.ok) {
      const data = await response.text();
      // console.log(('Server response:', data);
      return { success: true, status: response.status, data };
    } else {
      console.error('Server returned error status:', response.status);
      return { success: false, status: response.status, error: 'Server error' };
    }
  } catch (error) {
    console.error('Connection test failed:', error);
    return { success: false, error: error.message };
  }
};

// Test with a simple login endpoint
export const testLoginEndpoint = async () => {
  // console.log(('Testing login endpoint...');
  
  try {
    const loginUrl = buildApiUrl('login');
    // console.log(('Login URL:', loginUrl);
    
    // Make a test request with invalid credentials to see if endpoint responds
    const response = await fetch(loginUrl, {
      method: 'POST',
      mode: Platform.OS === 'web' ? 'cors' : undefined,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        email: 'test@test.com',
        password: 'invalid',
        userType: 'staff'
      }),
    });
    
    // console.log(('Login test response status:', response.status);
    // console.log(('Login test response headers:', [...response.headers.entries()]);
    
    // Even if login fails (401/403), we know the endpoint is reachable
    if (response.status === 401 || response.status === 403 || response.status === 400) {
      // console.log(('Login endpoint is reachable (expected auth failure)');
      return { success: true, reachable: true, status: response.status };
    }
    
    const data = await response.text();
    // console.log(('Login test response:', data);
    
    return { success: true, reachable: true, status: response.status, data };
  } catch (error) {
    console.error('Login endpoint test failed:', error);
    return { success: false, reachable: false, error: error.message };
  }
};