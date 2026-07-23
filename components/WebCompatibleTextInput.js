import React from 'react';
import { Platform, TextInput as RNTextInput } from 'react-native';

// Web-compatible TextInput component
const WebCompatibleTextInput = (props) => {
  if (Platform.OS === 'web') {
    // Use web-optimized props for better input handling
    return (
      <RNTextInput
        {...props}
        // Web-specific optimizations
        autoComplete={props.autoComplete || 'off'}
        autoCorrect={false}
        spellCheck={false}
        autoCapitalize="none"
        // Ensure proper focus behavior on web
        onFocus={(e) => {
          // Prevent issues with React Native Web input focus
          if (e && e.target) {
            e.target.focus();
            // Force focus and prevent default behavior
            setTimeout(() => e.target.focus(), 10);
          }
          if (props.onFocus) {
            props.onFocus(e);
          }
        }}
        // Improve touch handling on mobile web
        onTouchStart={(e) => {
          e.stopPropagation();
          if (e && e.target) {
            e.target.focus();
            // Immediate focus on touch
            setTimeout(() => e.target.focus(), 0);
          }
          if (props.onTouchStart) {
            props.onTouchStart(e);
          }
        }}
        // Add click handler for better compatibility
        onClick={(e) => {
          if (e && e.target) {
            e.target.focus();
          }
          if (props.onClick) {
            props.onClick(e);
          }
        }}
        // Fix input handling on web
        style={[
          props.style,
          Platform.OS === 'web' && {
            // Web-specific styles to fix input behavior
            outline: 'none',
            border: 'none',
            backgroundColor: 'transparent',
            WebkitAppearance: 'none',
            WebkitTapHighlightColor: 'transparent',
            cursor: 'text',
            pointerEvents: 'auto',
            touchAction: 'manipulation',
            // Additional fixes for mobile web
            userSelect: 'text',
            WebkitUserSelect: 'text',
            position: 'relative',
            zIndex: 1,
          }
        ]}
      />
    );
  }
  
  // Use regular TextInput for mobile
  return <RNTextInput {...props} />;
};

export default WebCompatibleTextInput;