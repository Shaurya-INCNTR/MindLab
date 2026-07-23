import React, { useRef, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet, Linking, SafeAreaView, Animated, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');

const WhatWeDoScreen = ({ navigation }) => {
  // Floating animations for organic shapes
  const floatAnim1 = useRef(new Animated.Value(0)).current;
  const floatAnim2 = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Floating animation for background shapes
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim1, {
          toValue: 1,
          duration: 6000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim1, {
          toValue: 0,
          duration: 6000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim2, {
          toValue: 1,
          duration: 8000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim2, {
          toValue: 0,
          duration: 8000,
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Subtle pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.02,
          duration: 2000,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  return (
    <View style={styles.container}>
      {/* Gradient Background */}
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        {/* Floating Background Shapes */}
        <Animated.View style={[styles.floatingShape1, {
          transform: [{
            translateY: floatAnim1.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -30]
            })
          }, {
            translateX: floatAnim1.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 20]
            })
          }]
        }]} />
        
        <Animated.View style={[styles.floatingShape2, {
          transform: [{
            translateY: floatAnim2.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 25]
            })
          }, {
            translateX: floatAnim2.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -15]
            })
          }]
        }]} />

        <SafeAreaView style={styles.safeArea}>
          <ScrollView 
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Header Section */}
            <Animated.View style={[styles.headerCard, { transform: [{ scale: scaleAnim }] }]}>
              <View style={styles.glassCard}>
                <View style={styles.headerContent}>
                  <Image source={require('./assets/logo.jpg')} style={styles.logo} resizeMode="contain" />
                  <Text style={styles.heading}>Empowering Future Innovators</Text>
                </View>
              </View>
            </Animated.View>

            {/* Mission Section */}
            <View style={styles.glassCard}>
              <Text style={styles.subheading}>Inspiring a Love for STEAM</Text>
              <Text style={styles.text}>
                At South Jersey Innovation Center (SJIC), we ignite curiosity and innovation in all ages. As a non-profit, our mission is to inspire a passion for Science, Technology, Engineering, Art, and Mathematics (STEAM) and uplift our community through transformative education.
              </Text>
            </View>

            {/* Learning Section */}
            <View style={styles.glassCard}>
              <Text style={styles.subheading}>Hands-On Learning</Text>
              <Text style={styles.text}>
                Our programs go beyond traditional learning—offering chess, coding, robotics, art, and advanced math. We foster critical thinking, creativity, and real-world problem-solving in a vibrant, supportive environment.
              </Text>
            </View>

            {/* Community Section */}
            <View style={styles.glassCard}>
              <Text style={styles.subheading}>Community-Driven Impact</Text>
              <Text style={styles.text}>
                SJIC thrives on the support of our community, partners, and families. Together, we make STEAM education accessible and exciting for everyone.
              </Text>
            </View>

            {/* Join Section */}
            <View style={styles.glassCard}>
              <Text style={styles.subheading}>Join the Movement</Text>
              <Text style={styles.text}>
                Be part of a community shaping tomorrow's leaders and innovators. Discover, create, and grow with us at SJIC.
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={styles.buttonContainer}>
              <TouchableOpacity style={styles.glassButton} onPress={() => navigation.navigate('Login')}>
                <Text style={styles.buttonText}>Register</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.glassButton} onPress={() => Linking.openURL('https://form.jotform.com/240076322745150')}>
                <Text style={styles.buttonText}>Support Us</Text>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradientBackground: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  floatingShape1: {
    position: 'absolute',
    top: height * 0.1,
    right: width * 0.1,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.2)',
  },
  floatingShape2: {
    position: 'absolute',
    bottom: height * 0.2,
    left: width * 0.05,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(2, 132, 199, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.15)',
  },
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  headerCard: {
    marginBottom: 24,
  },
  glassCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
  },
  headerContent: {
    alignItems: 'center',
  },
  logo: {
    width: 160,
    height: 48,
    marginBottom: 16,
    borderRadius: 10,
  },
  heading: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  subheading: {
    fontSize: 20,
    color: '#0f172a',
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  text: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '500',
    opacity: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.05)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 20,
    paddingHorizontal: 20,
  },
  glassButton: {
    backgroundColor: '#0284c7',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#0284c7',
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    shadowColor: '#0284c7',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
    minWidth: 120,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
});

export default WhatWeDoScreen;
