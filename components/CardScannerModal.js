import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  SafeAreaView,
  ActivityIndicator,
  Dimensions,
  Image,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import WebCompatibleAlert from './WebCompatibleAlert';

const BRAND_ORANGE = '#FF6633';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const CardScannerModal = ({ visible, onClose, onCardScanned }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [capturedImage, setCapturedImage] = useState(null);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualCardData, setManualCardData] = useState({
    cardNumber: '',
    expiryDate: '',
    holderName: ''
  });
  const cameraRef = useRef(null);

  // Request camera permissions when modal becomes visible
  useEffect(() => {
    if (visible && !permission?.granted) {
      requestPermission();
    }
  }, [visible, permission]);

  // Clean up scanning state when modal closes
  useEffect(() => {
    if (!visible) {
      setIsScanning(false);
      setScanProgress(0);
    }
  }, [visible]);

  // Real card scanning using camera capture
  const startScanning = async () => {
    if (!cameraRef.current) {
      WebCompatibleAlert.alert('Error', 'Camera not available');
      return;
    }

    setIsScanning(true);
    setScanProgress(0);

    try {
      // Simulate progress while capturing
      const progressInterval = setInterval(() => {
        setScanProgress(prev => {
          if (prev < 90) {
            return prev + 10;
          }
          return prev;
        });
      }, 100);

      // Take a picture of the card
      const photo = await cameraRef.current.takePictureAsync({
        quality: 1,
        base64: false,
        skipProcessing: false,
      });

      //console.log('📷 Photo captured:', photo.uri);
      setScanProgress(95);

      // Process the image for better viewing
      const processedImage = await ImageManipulator.manipulateAsync(
        photo.uri,
        [
          { resize: { width: 800 } }, // Resize for display
        ],
        {
          compress: 0.8,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      setScanProgress(100);
      clearInterval(progressInterval);

      // Store the captured image and show manual input
      setCapturedImage(processedImage.uri);
      setIsScanning(false);
      setShowManualInput(true);

    } catch (error) {
      console.error('📷 Scanning error:', error);
      setIsScanning(false);
      setScanProgress(0);
      WebCompatibleAlert.alert(
        'Capture Failed',
        'An error occurred while capturing the image. Please try again.',
        [
          { text: 'Try Again' },
          { text: 'Manual Entry', onPress: handleManualEntry }
        ]
      );
    }
  };

  // Handle manual data entry after image capture
  const handleManualDataEntry = () => {
    if (!manualCardData.cardNumber && !manualCardData.expiryDate && !manualCardData.holderName) {
      WebCompatibleAlert.alert('Missing Information', 'Please enter at least one field from your card.');
      return;
    }

    // Format card number with spaces
    let formattedCardNumber = manualCardData.cardNumber.replace(/\D/g, '');
    if (formattedCardNumber.length === 16) {
      formattedCardNumber = formattedCardNumber.replace(/(\d{4})(?=\d)/g, '$1 ');
    }

    const cardInfo = {
      cardNumber: formattedCardNumber,
      expiryDate: manualCardData.expiryDate,
      holderName: manualCardData.holderName.toUpperCase()
    };

    onCardScanned(cardInfo);
    handleClose();
  };

  // Reset all states and close
  const resetAndClose = () => {
    //console.log('📷 Close button pressed');
    setIsScanning(false);
    setScanProgress(0);
    setCapturedImage(null);
    setShowManualInput(false);
    setManualCardData({
      cardNumber: '',
      expiryDate: '',
      holderName: ''
    });
    onClose();
  };

  // Handle close with safety reset (using the original name to maintain compatibility)
  const handleClose = () => {
    resetAndClose();
  };

  // Handle manual entry fallback
  const handleManualEntry = () => {
   // console.log('📷 Manual Entry button pressed');
    resetAndClose();
    WebCompatibleAlert.alert(
      'Manual Entry',
      'Switching to manual card entry mode.',
      [{ text: 'OK' }]
    );
  };

  // Handle permission request
  const handleRequestPermission = async () => {
    const result = await requestPermission();
    if (!result.granted) {
      WebCompatibleAlert.alert(
        'Camera Permission Required',
        'Please grant camera access to scan credit cards.',
        [
          { text: 'Cancel', onPress: onClose },
          { text: 'Try Again', onPress: handleRequestPermission }
        ]
      );
    }
  };

  if (!visible) return null;

  // Handle missing camera access
  if (!permission) {
    return <View style={styles.container} />;
  }
  
  if (!permission.granted) {
    return (
      <Modal 
        visible={visible} 
        animationType="slide" 
        presentationStyle="fullScreen"
        onRequestClose={handleClose}
      >
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Card Scanner</Text>
            <View style={styles.placeholder} />
          </View>
          
          <View style={styles.centerContent}>
            <Text style={styles.errorText}>Camera Permission Required</Text>
            <Text style={styles.errorSubtext}>
              Camera access is needed to scan credit cards automatically
            </Text>
            <TouchableOpacity onPress={handleRequestPermission} style={styles.manualButton}>
              <Text style={styles.manualButtonText}>Grant Permission</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleManualEntry} style={[styles.manualButton, { backgroundColor: 'rgba(255,255,255,0.3)', marginTop: 10 }]}>
              <Text style={styles.manualButtonText}>Enter Manually</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    );
  }

  return (
    <Modal 
      visible={visible} 
      animationType="slide" 
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            onPress={handleClose} 
            style={styles.closeButton}
            activeOpacity={0.7}
          >
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan Credit Card</Text>
          <TouchableOpacity 
            onPress={handleManualEntry} 
            style={styles.manualEntryButton}
            activeOpacity={0.7}
          >
            <Text style={styles.manualEntryText}>Manual</Text>
          </TouchableOpacity>
        </View>

        <CameraView 
          style={styles.camera}
          ref={cameraRef}
          facing="back"
        />

        <View style={styles.overlay} pointerEvents="box-none">
          <View style={styles.scanArea}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
            
            <View style={styles.cardFrame}>
              <Text style={styles.cardPlaceholder}>
                💳 Place card here
              </Text>
            </View>
          </View>
          
          <View style={styles.instructions}>
            <Text style={styles.instructionText}>
              Position your credit card within the frame
            </Text>
            <Text style={styles.instructionSubtext}>
              Make sure the card is well lit and all text is visible
            </Text>
            
            {isScanning ? (
              <View style={styles.processingIndicator}>
                <Text style={styles.processingText}>📸 Scanning... {Math.round(scanProgress)}%</Text>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${scanProgress}%` }]} />
                </View>
              </View>
            ) : (
              <TouchableOpacity onPress={startScanning} style={styles.scanButton}>
                <Text style={styles.scanButtonText}>📷 Scan Card</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SafeAreaView>

      {/* Manual Input Modal */}
      {showManualInput && capturedImage && (
        <Modal
          visible={showManualInput}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={handleClose}
        >
          <SafeAreaView style={styles.manualInputContainer}>
            <View style={styles.manualHeader}>
              <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.manualTitle}>Enter Card Details</Text>
              <TouchableOpacity onPress={handleManualDataEntry} style={styles.doneButton}>
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.imagePreview}>
              <Image source={{ uri: capturedImage }} style={styles.capturedImage} />
              <Text style={styles.instructionText}>Look at your card and enter the details below:</Text>
            </View>

            <View style={styles.inputContainer}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Card Number</Text>
                <TextInput
                  style={styles.input}
                  placeholder="1234 5678 9012 3456"
                  value={manualCardData.cardNumber}
                  onChangeText={(text) => setManualCardData({...manualCardData, cardNumber: text})}
                  keyboardType="numeric"
                  maxLength={19}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Expiry Date</Text>
                <TextInput
                  style={styles.input}
                  placeholder="MM/YY"
                  value={manualCardData.expiryDate}
                  onChangeText={(text) => setManualCardData({...manualCardData, expiryDate: text})}
                  keyboardType="numeric"
                  maxLength={5}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Cardholder Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="John Doe"
                  value={manualCardData.holderName}
                  onChangeText={(text) => setManualCardData({...manualCardData, holderName: text})}
                  autoCapitalize="words"
                />
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreen: {
    margin: 0,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    textAlign: 'center',
  },
  manualEntryButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: BRAND_ORANGE,
  },
  manualEntryText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  placeholder: {
    width: 44,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  errorText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
    textAlign: 'center',
  },
  errorSubtext: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 32,
  },
  manualButton: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
  },
  manualButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanArea: {
    width: screenWidth * 0.85,
    height: screenWidth * 0.85 * 0.63, // Credit card aspect ratio
    position: 'relative',
    marginTop: 80, // Account for header
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: BRAND_ORANGE,
    borderWidth: 4,
  },
  topLeft: {
    top: -2,
    left: -2,
    borderBottomWidth: 0,
    borderRightWidth: 0,
    borderTopLeftRadius: 8,
  },
  topRight: {
    top: -2,
    right: -2,
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    borderTopRightRadius: 8,
  },
  bottomLeft: {
    bottom: -2,
    left: -2,
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomLeftRadius: 8,
  },
  bottomRight: {
    bottom: -2,
    right: -2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderBottomRightRadius: 8,
  },
  cardFrame: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderStyle: 'dashed',
  },
  cardPlaceholder: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 16,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  instructions: {
    position: 'absolute',
    bottom: 100,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  instructionText: {
    fontSize: 16,
    color: '#fff',
    textAlign: 'center',
    fontWeight: '600',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  instructionSubtext: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  scanButton: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 30,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  scanButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  processingIndicator: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 25,
    minWidth: 200,
  },
  processingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  progressBar: {
    width: 150,
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND_ORANGE,
    borderRadius: 2,
  },
  // Manual input modal styles
  manualInputContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  manualHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  manualTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    textAlign: 'center',
  },
  doneButton: {
    backgroundColor: BRAND_ORANGE,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  doneButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  imagePreview: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
    marginBottom: 20,
  },
  capturedImage: {
    width: screenWidth * 0.8,
    height: (screenWidth * 0.8) * 0.63, // Credit card aspect ratio
    borderRadius: 12,
    marginBottom: 16,
  },
  inputContainer: {
    paddingHorizontal: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
});

export default CardScannerModal;