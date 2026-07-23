import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';

const ParticipantsScreen = ({ navigation, route }) => {
  useEffect(() => {
    // This screen should not be used directly
    // If someone navigates here, show helpful message
    console.warn('ParticipantsScreen is deprecated. Use TournamentParticipantsScreen instead.');
  }, []);

  const handleGoBack = () => {
    navigation.goBack();
  };

  const handleGoToTournamentList = () => {
    navigation.navigate('TournamentList');
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
      <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Participants</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.messageContainer}>
          <Ionicons name="information-circle" size={64} color="#0284c7" />
          <Text style={styles.messageTitle}>Navigation Issue</Text>
          <Text style={styles.messageText}>
            This screen (ParticipantsScreen) is not implemented.
          </Text>
          <Text style={styles.messageSubtext}>
            You should navigate to "View Participants" from a specific tournament to see the TournamentParticipantsScreen.
          </Text>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={handleGoToTournamentList}
          >
            <Text style={styles.actionButtonText}>Go to Tournament List</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    backgroundcolor: ACCENT_CYAN,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingTop: 50,
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  messageContainer: {
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 30,
    borderRadius: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  messageTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 16,
    marginBottom: 12,
  },
  messageText: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 8,
  },
  messageSubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  actionButton: {
    backgroundcolor: ACCENT_CYAN,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default ParticipantsScreen;
