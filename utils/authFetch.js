// authFetch.js
// Auth-aware fetch wrapper: attaches the stored session token as a
// `Authorization: Bearer <token>` header, and force-logs-out on a 401
// response from the server (revoked/expired token).
import { storage } from './WebUtils';
import { buildApiUrl, webFetch } from '../config/apiConfig.web';
import inactivityManager from './InactivityManager';

export async function authFetch(endpoint, options = {}, config = {}) {
  const token = await storage.getItem('authToken');
  const headers = {
    ...options.headers,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const response = await webFetch(buildApiUrl(endpoint), { ...options, headers });
  if (response.status === 401) {
    if (config.onUnauthorized) {
      config.onUnauthorized();
    } else {
      await inactivityManager.forceLogout();
    }
  }
  return response;
}

export async function logout(navigation) {
  try {
    await authFetch('logout', { method: 'POST' }, { onUnauthorized: () => {} });
  } catch (e) {
    console.error('Error calling /logout:', e);
  }
  await inactivityManager.clearUserSession();
  navigation.replace('Login');
}
