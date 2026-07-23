import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ActivityIndicator, Clipboard } from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const BACKGROUND_GRADIENT_END = '#f4f6fb';

const JotFormViewScreen = ({ navigation, route }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  
  // Get the form URL and tournament name from navigation params
  const { formUrl, tournamentName, formId } = route.params || {};

  // console.log('JotFormViewScreen received params:', { formUrl, tournamentName, formId });

  const handleGoBack = () => {
    navigation.navigate('Welcome');
  };

  const handleLogout = () => {
    WebCompatibleAlert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { 
          text: 'Logout', 
          style: 'destructive',
          onPress: async () => {
            // Clear stored data and navigate to welcome screen
            await AsyncStorage.clear();
            navigation.reset({
              index: 0,
              routes: [{ name: 'Welcome' }],
            });
          }
        },
        { text: 'Cancel', style: 'cancel' }
      ]
    );
  };

  const handleRefresh = () => {
    setIsLoading(true);
    setHasError(false);
  };

  const handleCopyUrl = async () => {
    try {
      Clipboard.setString(formUrl);
      WebCompatibleAlert.alert(
        'URL Copied',
        'The registration form URL has been copied to your clipboard.',
        [{ text: 'OK' }]
      );
    } catch (error) {
      WebCompatibleAlert.alert(
        'Copy Failed',
        'Unable to copy the URL to clipboard. Please try again.',
        [{ text: 'OK' }]
      );
    }
  };

  const handleWebViewLoad = () => {
    setIsLoading(false);
  };

  const handleWebViewError = () => {
    setIsLoading(false);
    setHasError(true);
  };

  if (!formUrl) {
    return (
      <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
        <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Ionicons name="book" size={20} color="#0f172a" style={{ marginRight: 8 }} />
          <Text style={styles.headerText}>Innovation{"\n"}Center</Text>
        </View>
        
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#e74c3c" />
          <Text style={styles.errorTitle}>Form URL Missing</Text>
          <Text style={styles.errorText}>
            The registration form URL was not provided. Please try creating the tournament again.
          </Text>
          <TouchableOpacity style={styles.primaryButton} onPress={handleGoBack}>
            <Text style={styles.primaryButtonText}>Go Back to Home</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem} onPress={handleGoBack}>
            <Ionicons name="home" size={24} color={ACCENT_CYAN} />
            <Text style={[styles.navText, { color: ACCENT_CYAN }]}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={handleLogout}>
            <Ionicons name="log-out" size={24} color="#666" />
            <Text style={styles.navText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
      <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="book" size={20} color="#0f172a" style={{ marginRight: 8 }} />
        <Text style={styles.headerText}>Innovation{"\n"}Center</Text>
      </View>

      {/* Title */}
      <View style={styles.titleContainer}>
        <View style={styles.titleRow}>
          <View style={styles.titleContent}>
            <Text style={styles.title}>Registration Form</Text>
            <Text style={styles.subtitle} numberOfLines={2}>
              {tournamentName ? `${tournamentName} - Ready for Registration` : 'Tournament Registration Form'}
            </Text>
          </View>
          <TouchableOpacity style={styles.refreshButton} onPress={handleRefresh}>
            <Ionicons name="refresh" size={20} color="#666" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Success Banner */}
      <View style={styles.successBanner}>
        <Ionicons name="checkmark-circle" size={20} color={BRAND_GREEN} />
        <Text style={styles.successText}>
          Tournament created successfully! Registration form is now live.
        </Text>
      </View>

      {/* Form Info */}
      <View style={styles.infoContainer}>
        <View style={styles.infoRow}>
          <Ionicons name="link" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText}>Form ID: {formId || 'Unknown'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="globe" size={16} color={ACCENT_CYAN} />
          <Text style={styles.infoText} numberOfLines={1}>
            {formUrl}
          </Text>
          <TouchableOpacity style={styles.copyButton} onPress={handleCopyUrl}>
            <Ionicons name="copy" size={16} color={BRAND_GREEN} />
          </TouchableOpacity>
        </View>
      </View>

      {/* WebView Container */}
      <View style={styles.webViewContainer}>
        {isLoading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={ACCENT_CYAN} />
            <Text style={styles.loadingText}>Loading registration form...</Text>
          </View>
        )}
        
        {hasError ? (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle" size={48} color="#e74c3c" />
            <Text style={styles.errorTitle}>Failed to Load Form</Text>
            <Text style={styles.errorText}>
              Unable to load the registration form. Please check your internet connection.
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <WebView
            source={{ uri: formUrl }}
            style={styles.webView}
            onLoad={handleWebViewLoad}
            onError={handleWebViewError}
            onHttpError={handleWebViewError}
            startInLoadingState={true}
            scalesPageToFit={true}
            bounces={false}
            scrollEnabled={true}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            allowsInlineMediaPlayback={true}
            mediaPlaybackRequiresUserAction={false}
          />
        )}
      </View>

      {/* Action Buttons */}
      <View style={styles.actionButtonsContainer}>
        <TouchableOpacity style={styles.secondaryButton} onPress={handleGoBack}>
          <Ionicons name="home" size={20} color={ACCENT_CYAN} />
          <Text style={styles.secondaryButtonText}>Back to Home</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out" size={20} color="#fff" />
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        <TouchableOpacity style={styles.navItem} onPress={handleGoBack}>
          <Ionicons name="home" size={24} color={ACCENT_CYAN} />
          <Text style={[styles.navText, { color: ACCENT_CYAN }]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem}>
          <Ionicons name="document-text" size={24} color="#666" />
          <Text style={styles.navText}>Form</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem} onPress={handleLogout}>
          <Ionicons name="log-out" size={24} color="#666" />
          <Text style={styles.navText}>Logout</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundcolor: ACCENT_CYAN,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    margin: 12,
    marginBottom: 16,
    alignSelf: 'stretch',
    minHeight: 48,
  },
  headerText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 20,
    lineHeight: 22,
  },
  titleContainer: {
    marginHorizontal: 18,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleContent: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#262626',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    lineHeight: 18,
  },
  refreshButton: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND_GREEN + '20',
    borderColor: BRAND_GREEN,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  successText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    color: BRAND_GREEN,
    fontWeight: '500',
    lineHeight: 18,
  },
  infoContainer: {
    backgroundColor: '#fff',
    borderRadius: 8,
    marginHorizontal: 16,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoText: {
    marginLeft: 8,
    fontSize: 12,
    color: '#666',
    flex: 1,
  },
  copyButton: {
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginLeft: 8,
  },
  webViewContainer: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 8,
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#fff',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#e74c3c',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  retryButton: {
    backgroundcolor: ACCENT_CYAN,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 14,
    borderWidth: 2,
    bordercolor: ACCENT_CYAN,
  },
  secondaryButtonText: {
    marginLeft: 8,
    color: ACCENT_CYAN,
    fontWeight: 'bold',
    fontSize: 16,
  },
  logoutButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#dc3545',
    borderRadius: 8,
    paddingVertical: 14,
  },
  logoutButtonText: {
    marginLeft: 8,
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  primaryButton: {
    backgroundcolor: ACCENT_CYAN,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 8,
    marginTop: 24,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  bottomNav: {
    backgroundColor: '#fff',
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: -2 },
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
  },
  navText: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
});

export default JotFormViewScreen;
