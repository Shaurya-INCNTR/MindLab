import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const BRAND_ORANGE = '#FF8C42';
const BRAND_GREEN = '#7AC143';

const STEMLoadingAnimation = ({ visible, message = "Creating Tournament..." }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  // Atoms animation values
  const atom1 = useRef(new Animated.Value(0)).current;
  const atom2 = useRef(new Animated.Value(0)).current;
  const atom3 = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    if (visible) {
      // Start animations
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
      ]).start();

      // Continuous rotation animation for main gear
      Animated.loop(
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      ).start();

      // Pulse animation for center
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Atom orbital animations
      Animated.loop(
        Animated.timing(atom1, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        })
      ).start();

      Animated.loop(
        Animated.timing(atom2, {
          toValue: 1,
          duration: 2500,
          useNativeDriver: true,
        })
      ).start();

      Animated.loop(
        Animated.timing(atom3, {
          toValue: 1,
          duration: 3000,
          useNativeDriver: true,
        })
      ).start();
    } else {
      // Reset animations
      fadeAnim.setValue(0);
      rotateAnim.setValue(0);
      scaleAnim.setValue(0.8);
      pulseAnim.setValue(1);
      atom1.setValue(0);
      atom2.setValue(0);
      atom3.setValue(0);
    }
  }, [visible]);

  if (!visible) return null;

  const rotate = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const atom1Rotate = atom1.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const atom2Rotate = atom2.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  const atom3Rotate = atom3.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View 
      style={[
        styles.overlay,
        {
          opacity: fadeAnim,
          transform: [{ scale: scaleAnim }]
        }
      ]}
    >
      <View style={styles.container}>
        
        {/* Main STEM Animation Container */}
        <View style={styles.animationContainer}>
          
          {/* Central Hub (Computer/Brain) */}
          <Animated.View 
            style={[
              styles.centralHub,
              {
                transform: [{ scale: pulseAnim }]
              }
            ]}
          >
            <Ionicons name="laptop" size={40} color="#fff" />
          </Animated.View>

          {/* Rotating Gear (Engineering) */}
          <Animated.View 
            style={[
              styles.gear,
              {
                transform: [{ rotate }]
              }
            ]}
          >
            <Ionicons name="settings" size={60} color={BRAND_ORANGE} />
          </Animated.View>

          {/* Atom Orbitals (Science) */}
          <Animated.View 
            style={[
              styles.atomContainer,
              {
                transform: [{ rotate: atom1Rotate }]
              }
            ]}
          >
            <View style={styles.orbital1}>
              <View style={styles.electron} />
            </View>
          </Animated.View>

          <Animated.View 
            style={[
              styles.atomContainer,
              {
                transform: [{ rotate: atom2Rotate }]
              }
            ]}
          >
            <View style={styles.orbital2}>
              <View style={styles.electron} />
            </View>
          </Animated.View>

          <Animated.View 
            style={[
              styles.atomContainer,
              {
                transform: [{ rotate: atom3Rotate }]
              }
            ]}
          >
            <View style={styles.orbital3}>
              <View style={styles.electron} />
            </View>
          </Animated.View>

          {/* Mathematical Elements */}
          <View style={styles.mathElement1}>
            <Text style={styles.mathSymbol}>∑</Text>
          </View>
          
          <View style={styles.mathElement2}>
            <Text style={styles.mathSymbol}>π</Text>
          </View>
          
          <View style={styles.mathElement3}>
            <Text style={styles.mathSymbol}>∞</Text>
          </View>

          {/* Data Flow Lines */}
          <View style={styles.dataLine1} />
          <View style={styles.dataLine2} />
          <View style={styles.dataLine3} />
          <View style={styles.dataLine4} />
        </View>

        {/* Loading Text */}
        <View style={styles.textContainer}>
          <Text style={styles.title}>🔬 STEM Processing</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <Animated.View 
                style={[
                  styles.progressFill,
                  {
                    transform: [{ scaleX: pulseAnim }]
                  }
                ]} 
              />
            </View>
          </View>
          <Text style={styles.subtitle}>
            🧮 Calculating • ⚗️ Processing • 🔧 Building • 🚀 Launching
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  animationContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
    position: 'relative',
  },
  centralHub: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: BRAND_GREEN,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    zIndex: 10,
    elevation: 10,
    shadowColor: BRAND_GREEN,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  gear: {
    position: 'absolute',
    zIndex: 5,
  },
  atomContainer: {
    position: 'absolute',
    width: 160,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  orbital1: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
    borderColor: '#4ECDC4',
    borderStyle: 'dashed',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 5,
  },
  orbital2: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 2,
    borderColor: '#45B7D1',
    borderStyle: 'dashed',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 5,
    transform: [{ rotate: '60deg' }],
  },
  orbital3: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: '#96CEB4',
    borderStyle: 'dashed',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 5,
    transform: [{ rotate: '-60deg' }],
  },
  electron: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFD93D',
    shadowColor: '#FFD93D',
    shadowOpacity: 0.8,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
  mathElement1: {
    position: 'absolute',
    top: 20,
    left: 20,
  },
  mathElement2: {
    position: 'absolute',
    top: 20,
    right: 20,
  },
  mathElement3: {
    position: 'absolute',
    bottom: 20,
    left: 20,
  },
  mathSymbol: {
    fontSize: 24,
    color: '#A8E6CF',
    fontWeight: 'bold',
  },
  dataLine1: {
    position: 'absolute',
    top: 50,
    left: 0,
    width: 40,
    height: 2,
    backgroundColor: BRAND_ORANGE,
    opacity: 0.6,
  },
  dataLine2: {
    position: 'absolute',
    top: 50,
    right: 0,
    width: 40,
    height: 2,
    backgroundColor: BRAND_ORANGE,
    opacity: 0.6,
  },
  dataLine3: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    width: 40,
    height: 2,
    backgroundColor: BRAND_ORANGE,
    opacity: 0.6,
  },
  dataLine4: {
    position: 'absolute',
    bottom: 50,
    right: 0,
    width: 40,
    height: 2,
    backgroundColor: BRAND_ORANGE,
    opacity: 0.6,
  },
  textContainer: {
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 20,
    textAlign: 'center',
    fontWeight: '500',
  },
  progressContainer: {
    width: 200,
    marginBottom: 16,
  },
  progressBar: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND_ORANGE,
    width: '100%',
    transformOrigin: 'left',
  },
  subtitle: {
    fontSize: 14,
    color: '#ccc',
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 20,
  },
});

export default STEMLoadingAnimation;
