import { useNavigation } from '@react-navigation/core';
import React, { useEffect, useState } from 'react';

import {
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ImageBackground,
  Image,
  Alert,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { auth  } from '../firebase';
import { authReceiver  } from '../firebaseReceiver';
import { Ionicons } from '@expo/vector-icons';
import { MaterialIcons } from '@expo/vector-icons';
import { ref, query, orderByChild, equalTo, get, update } from 'firebase/database';
import { clothingDatabase } from '../firebase';

const validateEmail = (email) => {
  const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/;
  return emailRegex.test(email);
};

const LoginScreen = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('');

  const navigation = useNavigation();


  // Helper to send OTP via your SMS backend
  const sendOtp = async (uid, phone) => {
    try {
      //console.log("In Login - sendOTP");
      //const normalizedPhone = phone.startsWith('+') ? phone : '+1' + phone;
      //console.log('Sending OTP to phone:', normalizedPhone);
      await fetch('http://44.202.16.158/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        destination: normalizedPhone,  // <-- Use 'destination', not 'phone'
        reference: uid       // <-- Use 'reference', not 'uid'
      }),
    });

    } catch (err) {
      console.error('OTP send error:', err);
      Alert.alert('Error', 'Failed to send OTP. Please try again.');
    }
  };

  const handleSignUp = () => {
    if (!userType) {
      Alert.alert('Missing Selection', 'Are you a donor or receiver? Please choose that first.');
      return;
    }
    if (!email || !password) {
      alert('Enter email and password to register!');
      return;
    }
    if (!validateEmail(email)) {
      alert('Please enter a valid email address');
      return;
    }

    const firebaseInstance = userType === 'donor' ? auth : authReceiver;

    firebaseInstance
      .createUserWithEmailAndPassword(email, password)
      .then((userCredentials) => {
        Alert.alert("Registration Successful", "You are registered. Please log in now");
        setEmail('');
        setPassword('');
        setUserType('');
      })
      .catch((error) => alert(error.message));
  };

  const updateShippingStatuses = async (donorEmail) => {
    const pendingShipments = await fetchPendingShipments(donorEmail);
    for (const donation of pendingShipments) {
      if (donation.shipmentId) {
        const newStatus = await fetchShippingStatus(donation.shipmentId);
        if (newStatus) {
          await updateDonationStatus(donation.id, newStatus);
        }
      }
    }
  };

  const handleLogin = async () => {
    if (!userType) {
      Alert.alert('Missing Selection', 'Are you a donor or receiver? Please choose that first.');
      return;
    }
    if (!validateEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }
    if (!password) {
      Alert.alert('Error', 'Please enter a valid password');
      return;
    }

    const firebaseInstance = userType === 'donor' ? auth : authReceiver;

    try {
      // 1) Sign in with email/password
      const userCredentials = await firebaseInstance.signInWithEmailAndPassword(email, password);
      const uid = userCredentials.user.uid;

      // 2) Lookup phone in profile DB
      const profQ = query(
        ref(clothingDatabase, 'profile'),
        orderByChild('email'),
        equalTo(email)
      );
      const profSnap = await get(profQ);

      let phone = null;
      if (profSnap.exists()) {
        profSnap.forEach(child => {
          phone = child.val().phoneNumber;
        });
      }

      // 3a) No phone: force ProfileScreen to collect it
      if (!phone) {
       // Inform the user they must add a phone before proceeding
       return Alert.alert(
         'Phone Number Missing',
         'We don’t have your cell phone on file. Please update your profile to add it before you can log in.',
         [
           {
             text: 'OK',
             onPress: () => navigation.navigate('Profile', { uid, email, userType })
           }
         ]
       );
     }

      // 3b) Send OTP then navigate to OTP screen
      await sendOtp(uid, phone);
      navigation.navigate('OTPVerification', {
        uid,
        phone,
        userType,
        email,
      });

    } catch (error) {
      console.error('Login error:', error.code, error.message);
      if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
        Alert.alert(
          'Authentication Error',
          'Your email and password combination is not correct. Please try again.'
        );
      } else {
        Alert.alert(
          'Authentication Error',
          'Your email and password combination is not correct. Please try again.'
        );
      }
    }
  };

  const updateReceiverNeedsStatuses = async (receiverEmail) => {
    const receiverNeedsRef = ref(clothingDatabase, 'receiverneeds');
    const receiverNeedsQuery = query(receiverNeedsRef, orderByChild('email'), equalTo(receiverEmail));

    try {
      const snapshot = await get(receiverNeedsQuery);
      if (snapshot.exists()) {
        const receiverNeedsRecords = snapshot.val();
        const updates = {};
        for (const key in receiverNeedsRecords) {
          const record = receiverNeedsRecords[key];
          if (record.shipmentId) {
            const newStatus = await fetchShippingStatus(record.shipmentId);
            if (newStatus) {
              updates[`receiverneeds/${key}/status`] = newStatus;
            }
          }
        }
        await update(ref(clothingDatabase), updates);
      }
    } catch (error) {
      console.error("Error updating receiver needs statuses:", error);
    }
  };

  const fetchPendingShipments = async (donorEmail) => {
    const donationsRef = ref(clothingDatabase, 'donations');
    const donationsQuery = query(donationsRef, orderByChild('donorEmail'), equalTo(donorEmail));
    try {
      const snapshot = await get(donationsQuery);
      if (snapshot.exists()) {
        const donationsData = snapshot.val();
        return Object.keys(donationsData)
          .map(key => ({ id: key, ...donationsData[key] }))
          .filter(donation => donation.status === 'Pending Shipping');
      }
      return [];
    } catch (error) {
      console.error("Error fetching donations:", error);
      return [];
    }
  };

  const fetchShippingStatus = async (shipmentId) => {
    const url = `https://api.easypost.com/v2/shipments/${shipmentId}`;
    const headers = {
      'Authorization': `Bearer ${process.env.EASYPOST_API_KEY}`,
      'Content-Type': 'application/json',
    };
    try {
      const response = await fetch(url, { method: 'GET', headers });
      const data = await response.json();
      return data.status || null;
    } catch (error) {
      console.error("Error fetching shipping status:", error);
      return null;
    }
  };

  const updateDonationStatus = async (donationId, newStatus) => {
    try {
      await update(ref(clothingDatabase, `donations/${donationId}`), { status: newStatus });
    } catch (error) {
      console.error("Error updating donation status:", error);
    }
  };

  const handlePasswordReset = () => {
    if (!email) {
      alert('Please enter your email address');
      return;
    }
    if (!validateEmail(email)) {
      alert('Please enter a valid email address');
      return;
    }
    const inst = userType === 'donor' ? auth : authReceiver;
    inst
      .sendPasswordResetEmail(email)
      .then(() => alert('Password reset email sent. Please check your inbox.'))
      .catch((error) => {
        console.error('Error sending password reset email: ', error.message);
        alert(error.message);
      });
  };

  return (
    <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
      <View style={styles.wrapper}>
        <ImageBackground source={require('./assets/background-image.jpg')} style={styles.background}>
          <KeyboardAvoidingView style={styles.container} behavior="padding">
            <LinearGradient colors={['#f0ffe0', '#f0ffe0']} style={styles.gradientBackground}>
              <Image source={require('./assets/logo.jpg')} style={styles.logo} />
              
              <Text style={styles.appName}>SJIC lab</Text>
              <Text style={styles.tagline}>Learn, Innovate and Grow</Text>

              <View style={styles.inputContainer}>
                <View style={styles.inputWrapper}>
                  <Ionicons name="mail-outline" size={24} color="#388E3C" style={styles.icon} />
                  <TextInput
                    placeholder="Email"
                    value={email}
                    onChangeText={setEmail}
                    style={styles.input}
                    placeholderTextColor="#388E3C"
                  />
                </View>
                <View style={styles.inputWrapper}>
                  <Ionicons name="lock-closed-outline" size={24} color="#388E3C" style={styles.icon} />
                  <TextInput
                    placeholder="Password"
                    value={password}
                    onChangeText={setPassword}
                    style={styles.input}
                    secureTextEntry
                    placeholderTextColor="#388E3C"
                  />
                </View>
                <View style={styles.customRadioRow}>
                  <TouchableOpacity style={styles.radioButtonRow} onPress={() => setUserType('donor')}>
                    <View style={styles.radioCircle}>
                      {userType === 'donor' && <View style={styles.selectedRb} />}
                    </View>
                    <Text style={styles.radioText}>I am a donor</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.radioButtonRow} onPress={() => setUserType('receiver')}>
                    <View style={styles.radioCircle}>
                      {userType === 'receiver' && <View style={styles.selectedRb} />}
                    </View>
                    <Text style={styles.radioText}>I am a receiver</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.buttonContainer}>
                <TouchableOpacity onPress={handleLogin} style={styles.button}>
                  <Text style={styles.buttonText}>Login</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSignUp} style={[styles.button, styles.buttonOutline]}>
                  <Text style={styles.buttonOutlineText}>Register</Text>
                </TouchableOpacity>
                <Text></Text>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.button}>
                  <Text style={styles.buttonText}>Back to Home</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handlePasswordReset} style={styles.resetButton}>
                  <Text style={styles.resetButtonText}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>
          </KeyboardAvoidingView>
        </ImageBackground>
      </View>
    </TouchableWithoutFeedback>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  background: {
    flex: 1,
    resizeMode: 'cover',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradientBackground: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 20,
    paddingVertical: 40,
    borderRadius: 20,
    backgroundColor: '#e8f5e9',
  },
  appName: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#1b5e20',
    marginBottom: 10,
  },
  tagline: {
    fontSize: 18,
    color: '#1b5e20',
    marginBottom: 30,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  logo: {
    width: 120,
    height: 120,
    alignSelf: 'center',
    marginTop: 20,
    marginBottom: 30,
    resizeMode: 'contain',
  },
  inputContainer: {
    width: '100%',
    marginBottom: 20,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 25,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 3.84,
    elevation: 5,
  },
  icon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  customRadioRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
    marginBottom: 20,
    gap: 30,
  },
  radioButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioCircle: {
    height: 20,
    width: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#1b5e20',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  selectedRb: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#1b5e20',
  },
  radioText: {
    fontSize: 16,
    color: '#1b5e20',
  },
  buttonContainer: {
    width: '80%',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 40,
  },
  button: {
    backgroundColor: '#1b5e20',
    width: '100%',
    padding: 15,
    borderRadius: 25,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  buttonOutline: {
    backgroundColor: '#e8f5e9',
    marginTop: 10,
    borderColor: '#1b5e20',
    borderWidth: 2,
    padding: 15,
    borderRadius: 25,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 18,
  },
  buttonOutlineText: {
    color: '#1b5e20',
    fontWeight: '700',
    fontSize: 18,
  },
  resetButton: {
    marginTop: 10,
    alignSelf: 'center',
  },
  resetButtonText: {
    color: '#388E3C',
    fontSize: 16,
    textDecorationLine: 'underline',
  },
});
