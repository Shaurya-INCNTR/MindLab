// Web entry point for SJIC Lab
import { Platform } from 'react-native';
import { AppRegistry } from 'react-native';
import App from './App';

// Ensure we're running on web
//console.log('SJIC Lab starting on platform:', Platform.OS);

// Register the app
AppRegistry.registerComponent('main', () => App);

// Start the app
AppRegistry.runApplication('main', {
  initialProps: {},
  rootTag: document.getElementById('root')
});