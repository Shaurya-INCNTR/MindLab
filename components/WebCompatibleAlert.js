import { Platform, Alert as RNAlert } from 'react-native';

// Web-compatible Alert component
const WebCompatibleAlert = {
  alert: (title, message, buttons = [], options = {}) => {
    if (Platform.OS === 'web') {
      // Use browser alert/confirm for web
      
      if (buttons.length === 0) {
        // No buttons - just show alert
        window.alert(`${title}\n\n${message}`);
      } else if (buttons.length === 1) {
        // Single button - use alert
        window.alert(`${title}\n\n${message}`);
        if (buttons[0].onPress) {
          buttons[0].onPress();
        }
      } else {
        // Multiple buttons - use confirm
        // Find the cancel button and the action button
        const cancelBtn = buttons.find(b => b.style === 'cancel') || buttons[0];
        const actionBtn = buttons.find(b => b.style !== 'cancel') || buttons[1];
        
        const confirmMessage = `${title}\n\n${message}\n\nClick OK to "${actionBtn.text}"\nClick Cancel to go back`;
        
        const result = window.confirm(confirmMessage);
        if (result) {
          // User clicked OK - trigger action button
          if (actionBtn && actionBtn.onPress) {
            actionBtn.onPress();
          }
        } else {
          // User clicked Cancel - trigger cancel button
          if (cancelBtn && cancelBtn.onPress) {
            cancelBtn.onPress();
          }
        }
      }
    } else {
      // Use regular React Native Alert for mobile
      RNAlert.alert(title, message, buttons, options);
    }
  }
};

export default WebCompatibleAlert;