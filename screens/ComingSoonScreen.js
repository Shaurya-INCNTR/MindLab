import React, { useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  TouchableOpacity, 
  Animated,
  Dimensions,
  ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialIcons, Feather } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const PREMIUM_GOLD = '#F59E0B';

const ComingSoonScreen = ({ navigation, route }) => {
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(-100)).current;

  // Get feature info from route params
  const { 
    featureName = 'Interest Forms Management', 
    featureDescription = 'Advanced form management and analytics dashboard',
    returnScreen = 'Welcome' 
  } = route.params || {};

  useEffect(() => {
    // Start entrance animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();

    // Start continuous pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 2000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Start continuous rotation
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        useNativeDriver: true,
      })
    ).start();

    // Start floating animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 3000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Start shimmer animation
    Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 100,
        duration: 2500,
        useNativeDriver: true,
      })
    ).start();
  }, []);

  const handleGoBack = () => {
    navigation.navigate(returnScreen);
  };

  // Animation interpolations
  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const float = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -15],
  });

  const shimmerTranslate = shimmerAnim.interpolate({
    inputRange: [-100, 100],
    outputRange: [-width, width],
  });

  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [-100, 0, 100],
    outputRange: [0, 0.6, 0],
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.container}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton} 
            onPress={handleGoBack}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Feature Preview</Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Main Content - Wrapped in ScrollView */}
        <ScrollView 
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View 
            style={[
              styles.contentContainer,
              {
                opacity: fadeAnim,
                transform: [
                  { scale: scaleAnim },
                  { translateY: slideAnim }
                ]
              }
            ]}
          >
          {/* Feature Icon with Animation */}
          <Animated.View 
            style={[
              styles.iconContainer,
              {
                transform: [
                  { scale: pulseAnim },
                  { translateY: float }
                ]
              }
            ]}
          >
            <LinearGradient
              colors={[PREMIUM_GOLD, '#D97706']}
              style={styles.iconGradient}
            >
              <Animated.View
                style={[
                  styles.shimmerOverlay,
                  {
                    transform: [{ translateX: shimmerTranslate }],
                    opacity: shimmerOpacity,
                  },
                ]}
              />
              <Animated.View style={{ transform: [{ rotate: spin }] }}>
                <MaterialIcons name="description" size={60} color="#fff" />
              </Animated.View>
            </LinearGradient>
          </Animated.View>

          {/* Coming Soon Text */}
          <View style={styles.textContainer}>
            <Text style={styles.comingSoonText}>Coming Soon</Text>
            <Text style={styles.featureName}>{featureName}</Text>
            <Text style={styles.featureDescription}>{featureDescription}</Text>
          </View>

          {/* Feature Preview Cards */}
          <View style={styles.previewContainer}>
            <View style={styles.previewCard}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)']}
                style={styles.previewGradient}
              >
                <Animated.View
                  style={[
                    styles.shimmerOverlay,
                    {
                      transform: [{ translateX: shimmerTranslate }],
                      opacity: shimmerOpacity,
                    },
                  ]}
                />
                <View style={styles.previewContent}>
                  <View style={styles.previewIconContainer}>
                    <Ionicons name="analytics-outline" size={24} color="#fff" />
                  </View>
                  <Text style={styles.previewTitle}>Smart Analytics</Text>
                  <Text style={styles.previewSubtitle}>Real-time form submission insights</Text>
                </View>
              </LinearGradient>
            </View>

            <View style={styles.previewCard}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)']}
                style={styles.previewGradient}
              >
                <Animated.View
                  style={[
                    styles.shimmerOverlay,
                    {
                      transform: [{ translateX: shimmerTranslate }],
                      opacity: shimmerOpacity,
                    },
                  ]}
                />
                <View style={styles.previewContent}>
                  <View style={styles.previewIconContainer}>
                    <MaterialIcons name="auto-awesome" size={24} color="#fff" />
                  </View>
                  <Text style={styles.previewTitle}>Auto-Processing</Text>
                  <Text style={styles.previewSubtitle}>Intelligent form data handling</Text>
                </View>
              </LinearGradient>
            </View>

            <View style={styles.previewCard}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)']}
                style={styles.previewGradient}
              >
                <Animated.View
                  style={[
                    styles.shimmerOverlay,
                    {
                      transform: [{ translateX: shimmerTranslate }],
                      opacity: shimmerOpacity,
                    },
                  ]}
                />
                <View style={styles.previewContent}>
                  <View style={styles.previewIconContainer}>
                    <Feather name="users" size={24} color="#fff" />
                  </View>
                  <Text style={styles.previewTitle}>User Management</Text>
                  <Text style={styles.previewSubtitle}>Advanced permissions & roles</Text>
                </View>
              </LinearGradient>
            </View>
          </View>

          {/* Status Badge */}
          <View style={styles.statusContainer}>
            <LinearGradient
              colors={[BRAND_GREEN, '#66B032']}
              style={styles.statusBadge}
            >
              <Animated.View
                style={[
                  styles.shimmerOverlay,
                  {
                    transform: [{ translateX: shimmerTranslate }],
                    opacity: shimmerOpacity,
                  },
                ]}
              />
              <View style={styles.statusContent}>
                <Animated.View style={{ transform: [{ rotate: spin }] }}>
                  <Ionicons name="construct-outline" size={16} color="#fff" />
                </Animated.View>
                <Text style={styles.statusText}>In Development</Text>
              </View>
            </LinearGradient>
          </View>

          {/* Call to Action */}
          <Text style={styles.callToAction}>
            This exciting new feature is currently being developed.{'\n'}
            Stay tuned for updates!
          </Text>
        </Animated.View>
        </ScrollView>

        {/* Bottom Action */}
        <View style={styles.bottomContainer}>
          <TouchableOpacity 
            style={styles.backToMenuButton} 
            onPress={handleGoBack}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.2)', 'rgba(255, 255, 255, 0.1)']}
              style={styles.backButtonGradient}
            >
              <Animated.View
                style={[
                  styles.shimmerOverlay,
                  {
                    transform: [{ translateX: shimmerTranslate }],
                    opacity: shimmerOpacity,
                  },
                ]}
              />
              <Ionicons name="arrow-back" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.backButtonText}>Back to Dashboard</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FF6633',
  },
  container: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
  },
  headerSpacer: {
    width: 44,
  },
  contentContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20, // Add bottom padding to prevent overlap
  },
  iconContainer: {
    marginBottom: 30,
  },
  iconGradient: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
    overflow: 'hidden',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  comingSoonText: {
    fontSize: 16,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.8)',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 8,
  },
  featureName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 34,
  },
  featureDescription: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: width * 0.8,
  },
  previewContainer: {
    width: '100%',
    marginBottom: 30,
  },
  previewCard: {
    marginBottom: 15,
  },
  previewGradient: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  previewContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 15,
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
    flex: 1,
  },
  previewSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    flex: 1,
  },
  statusContainer: {
    marginBottom: 30,
  },
  statusBadge: {
    borderRadius: 25,
    paddingHorizontal: 20,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  statusContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginLeft: 8,
  },
  callToAction: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: width * 0.8,
    marginBottom: 30, // Add bottom margin to prevent overlap with button
  },
  bottomContainer: {
    paddingHorizontal: 20,
    paddingTop: 20, // Add top padding
    paddingBottom: 40, // Increase bottom padding for better spacing
  },
  backToMenuButton: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  backButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    overflow: 'hidden',
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
});

export default ComingSoonScreen;
