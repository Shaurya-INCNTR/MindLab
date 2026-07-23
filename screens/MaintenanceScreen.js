import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';

const MaintenanceScreen = ({ message, redirectUrl, onRetry }) => {
  // console.log(('MaintenanceScreen props:', { message, redirectUrl, onRetry });

  const handleVisitWebsite = () => {
    // console.log(('Visit website clicked');
    // Simple alert instead of Linking for now
    alert('Please visit: ' + redirectUrl);
  };

  const handleRetry = () => {
    // console.log(('Retry clicked');
    if (onRetry) {
      onRetry();
    }
  };

  // console.log(('MaintenanceScreen rendering...');

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>🔧 Maintenance Mode</Text>
        
        <Text style={styles.message}>
          {message || 'App is under maintenance'}
        </Text>
        
        <TouchableOpacity style={styles.button} onPress={handleVisitWebsite}>
          <Text style={styles.buttonText}>Visit Website</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.button} onPress={handleRetry}>
          <Text style={styles.buttonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2196F3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 20,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    color: 'white',
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 22,
  },
  button: {
    backgroundColor: 'white',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    marginBottom: 10,
    minWidth: 200,
    alignItems: 'center',
  },
  buttonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default MaintenanceScreen;
