import React, { useEffect } from 'react';
import { View, AppState } from 'react-native';
import inactivityManager from './InactivityManager';

/**
 * Activity Tracker Component - wraps screens to track user activity
 * This component should be used for screens where users are authenticated
 */
const ActivityTracker = ({ children, excludeFromTracking = false }) => {
  useEffect(() => {
    let appStateSubscription;
    let touchStartTime = 0;
    let mounted = true; // Track if component is still mounted

    // Function to record activity
    const recordActivity = () => {
      if (!excludeFromTracking && mounted) {
        // Use setTimeout to defer activity recording and avoid React update conflicts
        setTimeout(() => {
          if (mounted) {
            inactivityManager.recordActivity();
          }
        }, 0);
      }
    };

    // Record activity when component mounts
    recordActivity();

    // Track app state changes
    const handleAppStateChange = (nextAppState) => {
      if (nextAppState === 'active' && mounted) {
        recordActivity();
      }
    };

    appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    // Add global touch listener
    const handleTouchStart = () => {
      touchStartTime = Date.now();
      recordActivity();
    };

    const handleTouchEnd = () => {
      const touchDuration = Date.now() - touchStartTime;
      if (touchDuration > 100) { // Only count substantial touches
        recordActivity();
      }
    };

    // Cleanup
    return () => {
      mounted = false; // Mark as unmounted
      if (appStateSubscription) {
        appStateSubscription.remove();
      }
    };
  }, [excludeFromTracking]);

  // Wrapper view that captures touch events
  return (
    <View 
      style={{ flex: 1 }}
      onTouchStart={() => {
        if (!excludeFromTracking) {
          inactivityManager.recordActivity();
        }
      }}
      onTouchMove={() => {
        if (!excludeFromTracking) {
          inactivityManager.recordActivity();
        }
      }}
    >
      {children}
    </View>
  );
};

export default ActivityTracker;
