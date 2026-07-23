import { useState, useEffect, useRef, useCallback } from 'react';
import { buildApiUrl } from '../config/apiConfig';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

export const useMaintenanceCheck = (checkInterval = 30 * 60 * 1000) => {
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [message, setMessage] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('https://incntr.com');
  const [loading, setLoading] = useState(false);
  
  // Force update states
  const [forceUpdateRequired, setForceUpdateRequired] = useState(false);
  const [forceUpdateMessage, setForceUpdateMessage] = useState('');
  const [storeUrl, setStoreUrl] = useState('');
  const [currentVersion, setCurrentVersion] = useState('');
  const [minimumVersion, setMinimumVersion] = useState('');
  
  const mountedRef = useRef(true);

  const checkAppVersion = useCallback(async () => {
    if (!mountedRef.current) return;
    
    try {
      const appVersion = Constants.expoConfig?.version || Constants.manifest?.version || '1.0.0';
      const platform = Platform.OS;
      
      //console.log('🔍 Checking app version...', { 
      //  appVersion, 
      //  platform,
      //  expoVersion: Constants.expoConfig?.version,
      //  manifestVersion: Constants.manifest?.version 
      //});
      
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Version check timeout')), 10000)
      );
      
      const fetchPromise = fetch(buildApiUrl('/app-version-check'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          version: appVersion,
          platform: platform
        })
      });
      
      const response = await Promise.race([fetchPromise, timeoutPromise]);

      if (!mountedRef.current) return;

      //console.log('🔍 Version check response status:', response.status);

      if (response.ok) {
        const data = await response.json();
        //console.log('🔍 Version check response data:', data);
        
        if (mountedRef.current) {
          if (data.force_update_required) {
            //console.log('🚨 FORCE UPDATE REQUIRED!', {
            //  current: data.current_version,
            //  minimum: data.minimum_version,
            //  required: data.force_update_required
            //});
            setForceUpdateRequired(true);
            setForceUpdateMessage(data.message || 'Please update your app to continue');
            setStoreUrl(data.store_url || '');
            setCurrentVersion(data.current_version || appVersion);
            setMinimumVersion(data.minimum_version || '1.0.0');
            return true; // Force update required
          } else {
            //console.log('✅ No force update required', {
            //  current: data.current_version,
            //  minimum: data.minimum_version
            //});
            setForceUpdateRequired(false);
          }
        }
      } else {
        //console.log('❌ Version check response not OK:', response.status);
      }
      
      return false; // No force update required
    } catch (error) {
      //console.log('❌ Version check failed:', error);
      return false; // Don't block app on version check failure
    }
  }, []);

  const checkMaintenanceStatus = useCallback(async () => {
    if (!mountedRef.current) return;
    
    try {
      //console.log('Checking maintenance status...');
      
      // First check if force update is required
      const forceUpdateNeeded = await checkAppVersion();
      
      if (forceUpdateNeeded && mountedRef.current) {
        setLoading(false);
        return; // Don't proceed with maintenance check if force update is required
      }
      
      // Add timeout to prevent hanging
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout')), 10000)
      );
      
      const fetchPromise = fetch(buildApiUrl('/maintenance-status'), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      const response = await Promise.race([fetchPromise, timeoutPromise]);

      if (!mountedRef.current) return;

      //('Maintenance status response:', response.status);

      if (response.ok) {
        const data = await response.json();
        //console.log('Maintenance data:', data);
        
        if (mountedRef.current) {
          const maintenanceEnabled = data.maintenance_mode || false;
          setIsMaintenanceMode(maintenanceEnabled);
          
          if (maintenanceEnabled) {
            setMessage(data.message || 'App is currently under maintenance.');
            setRedirectUrl(data.redirect_url || 'https://incntr.com');
          }
          setLoading(false);
        }
      } else {
        if (mountedRef.current) {
          setIsMaintenanceMode(false);
          setLoading(false);
        }
      }
    } catch (error) {
      if (mountedRef.current) {
        //console.log('Maintenance check failed:', error);
        setIsMaintenanceMode(false);
        setLoading(false);
      }
    }
  }, [checkAppVersion]);

  useEffect(() => {
    const initialTimeout = setTimeout(checkMaintenanceStatus, 2000);
    const interval = setInterval(checkMaintenanceStatus, checkInterval);

    return () => {
      mountedRef.current = false;
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [checkMaintenanceStatus, checkInterval]);

  const retryCheck = useCallback(() => {
    if (mountedRef.current) {
      //console.log('Retry check initiated by user');
      setLoading(true);
      checkMaintenanceStatus();
    }
  }, [checkMaintenanceStatus]);

  return {
    isMaintenanceMode,
    message,
    redirectUrl,
    loading,
    retryCheck,
    // Force update states
    forceUpdateRequired,
    forceUpdateMessage,
    storeUrl,
    currentVersion,
    minimumVersion,
  };
};