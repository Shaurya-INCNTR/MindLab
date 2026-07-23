import React, { useEffect, useRef } from 'react';
import { 
  View, 
  PanResponder, 
  TouchableWithoutFeedback,
  ScrollView,
  Keyboard
} from 'react-native';
import inactivityManager from './InactivityManager';

/**
 * Higher-order component that wraps screens with inactivity detection
 * @param {React.Component} WrappedComponent - The component to wrap
 * @param {Object} options - Configuration options
 * @returns {React.Component} - The wrapped component with inactivity detection
 */
const withInactivityDetection = (WrappedComponent, options = {}) => {
  const {
    excludeFromInactivity = false, // Set to true for screens that shouldn't trigger timeout (like login)
    trackKeyboard = true, // Whether to track keyboard events
    trackTouch = true, // Whether to track touch events
    trackScroll = true, // Whether to track scroll events
  } = options;

  return React.forwardRef((props, ref) => {
    const lastActivityRef = useRef(Date.now());

    // Record user activity
    const recordActivity = () => {
      if (excludeFromInactivity) return;
      
      const now = Date.now();
      // Throttle activity recording to avoid excessive calls (max once per second)
      if (now - lastActivityRef.current > 1000) {
        lastActivityRef.current = now;
        inactivityManager.recordActivity();
      }
    };

    // Create PanResponder for touch detection
    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => {
          if (trackTouch) recordActivity();
          return false; // Don't capture the touch, let it pass through
        },
        onMoveShouldSetPanResponder: () => {
          if (trackTouch) recordActivity();
          return false;
        },
        onPanResponderGrant: () => {
          if (trackTouch) recordActivity();
        },
        onPanResponderMove: () => {
          if (trackTouch) recordActivity();
        },
        onPanResponderTerminationRequest: () => true,
        onPanResponderRelease: () => {
          if (trackTouch) recordActivity();
        },
      })
    ).current;

    useEffect(() => {
      let keyboardListener;

      // Set up keyboard listener
      if (trackKeyboard) {
        keyboardListener = Keyboard.addListener('keyboardDidShow', recordActivity);
      }

      // Record initial activity when component mounts
      if (!excludeFromInactivity) {
        recordActivity();
      }

      // Cleanup
      return () => {
        if (keyboardListener) {
          keyboardListener.remove();
        }
      };
    }, []);

    // Handle scroll events
    const handleScroll = () => {
      if (trackScroll) recordActivity();
    };

    // Handle press events
    const handlePress = () => {
      recordActivity();
    };

    return (
      <TouchableWithoutFeedback onPress={handlePress}>
        <View style={{ flex: 1 }} {...panResponder.panHandlers}>
          <WrappedComponent
            {...props}
            ref={ref}
            onScroll={handleScroll}
            onPress={handlePress}
            recordActivity={recordActivity}
          />
        </View>
      </TouchableWithoutFeedback>
    );
  });
};

export default withInactivityDetection;
