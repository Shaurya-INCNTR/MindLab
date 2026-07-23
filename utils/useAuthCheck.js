import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Custom hook to check authentication status and redirect if needed
 * @param {boolean} requireAuth - Whether this screen requires authentication
 * @param {number} checkInterval - How often to check (in milliseconds), default 3000
 */
export const useAuthCheck = (requireAuth = true, checkInterval = 3000) => {
  const navigation = useNavigation();

  useEffect(() => {
    if (!requireAuth) return;

    let intervalId;

    const checkAuthStatus = async () => {
      try {
        const userId = await AsyncStorage.getItem('users_id');
        const userType = await AsyncStorage.getItem('userType');
        
        // If no user session, redirect to login
        if (!userId || !userType) {
         // console.log('useAuthCheck: No valid session found, redirecting to login');
          navigation.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        }
      } catch (error) {
        console.error('useAuthCheck: Error checking auth status:', error);
        // On error, redirect to login as safety measure
        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      }
    };

    // Check immediately when component mounts
    checkAuthStatus();

    // Set up periodic checks
    intervalId = setInterval(checkAuthStatus, checkInterval);

    // Cleanup
    return () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [requireAuth, navigation, checkInterval]);
};

export default useAuthCheck;
