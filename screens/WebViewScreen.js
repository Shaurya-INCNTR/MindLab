import React, { useRef, useState } from 'react';
import { View, StyleSheet, SafeAreaView, Text, TouchableOpacity } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const ACCENT_CYAN = '#0284c7';
const BRAND_ORANGE = '#0284c7';

const WebViewScreen = ({ route, navigation }) => {
  const { url, title } = route.params;
  const webViewRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(url);

  // JavaScript to inject for auto-filling JotForm login
  const injectedJavaScript = `
    (function() {
      // Function to auto-fill login form when it appears
      function autoFillLogin() {
        // Look for login form elements
        const emailInput = document.querySelector('input[type="email"], input[name="email"], input[placeholder*="email"], input[placeholder*="Email"], input[placeholder*="username"], input[placeholder*="Username"]');
        const passwordInput = document.querySelector('input[type="password"], input[name="password"], input[placeholder*="password"], input[placeholder*="Password"]');
        const loginButton = document.querySelector('button[type="submit"], input[type="submit"], button:contains("Login"), button:contains("Sign in")');
        
        if (emailInput && passwordInput) {
          emailInput.value = 'Sjic';
          passwordInput.value = 'Tesla2023!';
          
          // Trigger input events
          emailInput.dispatchEvent(new Event('input', { bubbles: true }));
          passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
          
          // console.log('Auto-filled login credentials');
          window.ReactNativeWebView.postMessage('credentials_filled');
        }
      }
      
      // Function to monitor for player data
      function extractPlayerData() {
        // Look for table rows or list items that might contain player data
        const playerRows = document.querySelectorAll('tr, .player-row, .submission-row, .user-row');
        const players = [];
        
        playerRows.forEach(row => {
          const cells = row.querySelectorAll('td, .cell, .field');
          if (cells.length > 0) {
            const playerData = {};
            cells.forEach((cell, index) => {
              const text = cell.textContent.trim();
              if (text) {
                playerData['field_' + index] = text;
              }
            });
            if (Object.keys(playerData).length > 0) {
              players.push(playerData);
            }
          }
        });
        
        if (players.length > 0) {
          // console.log('Found players:', players);
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'players_found',
            data: players
          }));
        }
      }
      
      // Auto-fill on page load
      autoFillLogin();
      
      // Monitor for changes and auto-fill again
      const observer = new MutationObserver(function(mutations) {
        autoFillLogin();
        extractPlayerData();
      });
      
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
      
      // Extract data periodically
      setInterval(extractPlayerData, 3000);
      
      true; // Required for injected JavaScript
    })();
  `;

  const handleMessage = (event) => {
    const message = event.nativeEvent.data;
    // console.log('WebView message:', message);
    
    if (message === 'credentials_filled') {
      WebCompatibleAlert.alert('Info', 'Login credentials have been auto-filled. Please click the Login button.');
    } else {
      try {
        const parsed = JSON.parse(message);
        if (parsed.type === 'players_found') {
          // console.log('Players data extracted:', parsed.data);
          WebCompatibleAlert.alert(
            'Players Found', 
            `Found ${parsed.data.length} player records. Check console for details.`,
            [
              { text: 'OK' },
              { 
                text: 'Copy to Clipboard', 
                onPress: () => {
                  // You could implement clipboard functionality here
                  // console.log('Player data for copying:', JSON.stringify(parsed.data, null, 2));
                }
              }
            ]
          );
        }
      } catch (e) {
        // Message is not JSON, ignore
      }
    }
  };

  const handleNavigationStateChange = (navState) => {
    setCanGoBack(navState.canGoBack);
    setCanGoForward(navState.canGoForward);
    setCurrentUrl(navState.url);
  };

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{title || 'Web View'}</Text>
          <TouchableOpacity onPress={() => webViewRef.current?.reload()} style={styles.refreshButton}>
            <Ionicons name="refresh" size={24} color="#0284c7" />
          </TouchableOpacity>
        </View>

        {/* Navigation Controls */}
        <View style={styles.navControls}>
          <TouchableOpacity 
            onPress={() => webViewRef.current?.goBack()} 
            disabled={!canGoBack}
            style={[styles.navButton, !canGoBack && styles.navButtonDisabled]}
          >
            <Ionicons name="chevron-back" size={20} color={canGoBack ? '#0284c7' : '#64748b'} />
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={() => webViewRef.current?.goForward()} 
            disabled={!canGoForward}
            style={[styles.navButton, !canGoForward && styles.navButtonDisabled]}
          >
            <Ionicons name="chevron-forward" size={20} color={canGoForward ? '#0284c7' : '#64748b'} />
          </TouchableOpacity>
          <Text style={styles.urlText} numberOfLines={1}>{currentUrl}</Text>
        </View>

        {/* WebView */}
        <WebView 
          ref={webViewRef}
          source={{ uri: url }} 
          style={styles.webview}
          injectedJavaScript={injectedJavaScript}
          onMessage={handleMessage}
          onNavigationStateChange={handleNavigationStateChange}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 212, 255, 0.1)',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerTitle: {
    color: '#0284c7',
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  navControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  navButton: {
    padding: 8,
    marginRight: 8,
  },
  navButtonDisabled: {
    opacity: 0.3,
  },
  urlText: {
    flex: 1,
    fontSize: 12,
    color: '#475569',
  },
  webview: {
    flex: 1,
  },
});

export default WebViewScreen;
