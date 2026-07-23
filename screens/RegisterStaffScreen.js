import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, TouchableWithoutFeedback, Keyboard, ActivityIndicator, Modal } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import SystemSettings from '../utils/SystemSettings';
import { buildApiUrl } from '../config/apiConfig';
import { LinearGradient } from 'expo-linear-gradient';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const RegisterStaffScreen = ({ route }) => {
  const navigation = useNavigation();
  const userType = route?.params?.userType || 'staff';
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    dob: '',
    address1: '',
    address2: '',
    address3: '',
    city: '',
    state: '',
    zip: '',
    cell_number: '',
    email: '',
    confirm_email: '',
    communication_email: '',
    password: '',
    confirm_password: '',
    question: '', // <-- Add for security question
    answer: '',   // <-- Add for answer
    user_type: 'staff', // <-- Add user_type field
  });
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showStateModal, setShowStateModal] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [confirmEmailError, setConfirmEmailError] = useState('');

  // US States with 2-character codes
  const states = [
    { code: 'AL', name: 'Alabama' },
    { code: 'AK', name: 'Alaska' },
    { code: 'AZ', name: 'Arizona' },
    { code: 'AR', name: 'Arkansas' },
    { code: 'CA', name: 'California' },
    { code: 'CO', name: 'Colorado' },
    { code: 'CT', name: 'Connecticut' },
    { code: 'DE', name: 'Delaware' },
    { code: 'FL', name: 'Florida' },
    { code: 'GA', name: 'Georgia' },
    { code: 'HI', name: 'Hawaii' },
    { code: 'ID', name: 'Idaho' },
    { code: 'IL', name: 'Illinois' },
    { code: 'IN', name: 'Indiana' },
    { code: 'IA', name: 'Iowa' },
    { code: 'KS', name: 'Kansas' },
    { code: 'KY', name: 'Kentucky' },
    { code: 'LA', name: 'Louisiana' },
    { code: 'ME', name: 'Maine' },
    { code: 'MD', name: 'Maryland' },
    { code: 'MA', name: 'Massachusetts' },
    { code: 'MI', name: 'Michigan' },
    { code: 'MN', name: 'Minnesota' },
    { code: 'MS', name: 'Mississippi' },
    { code: 'MO', name: 'Missouri' },
    { code: 'MT', name: 'Montana' },
    { code: 'NE', name: 'Nebraska' },
    { code: 'NV', name: 'Nevada' },
    { code: 'NH', name: 'New Hampshire' },
    { code: 'NJ', name: 'New Jersey' },
    { code: 'NM', name: 'New Mexico' },
    { code: 'NY', name: 'New York' },
    { code: 'NC', name: 'North Carolina' },
    { code: 'ND', name: 'North Dakota' },
    { code: 'OH', name: 'Ohio' },
    { code: 'OK', name: 'Oklahoma' },
    { code: 'OR', name: 'Oregon' },
    { code: 'PA', name: 'Pennsylvania' },
    { code: 'RI', name: 'Rhode Island' },
    { code: 'SC', name: 'South Carolina' },
    { code: 'SD', name: 'South Dakota' },
    { code: 'TN', name: 'Tennessee' },
    { code: 'TX', name: 'Texas' },
    { code: 'UT', name: 'Utah' },
    { code: 'VT', name: 'Vermont' },
    { code: 'VA', name: 'Virginia' },
    { code: 'WA', name: 'Washington' },
    { code: 'WV', name: 'West Virginia' },
    { code: 'WI', name: 'Wisconsin' },
    { code: 'WY', name: 'Wyoming' }
  ];

  // Load form data from AsyncStorage on mount
  useEffect(() => {
    (async () => {
      try {
        const savedForm = await AsyncStorage.getItem('registerStaffForm');
        if (savedForm) {
          setForm(JSON.parse(savedForm));
        }
      } catch (e) {}
    })();
  }, []);

  // Fetch security questions from API
  useEffect(() => {
    const fetchQuestions = async () => {
      setQuestionsLoading(true);
      try {
        //console.log('Fetching security questions...');
        const res = await fetch(buildApiUrl('/retrievesecurityquestions'));
        //console.log('Response status:', res.status);
        const data = await res.json();
        //console.log('Response data:', data);
        
        if (data && data.questions && Array.isArray(data.questions)) {
          setQuestions(data.questions);
          //console.log('Questions loaded:', data.questions.length, 'questions');
        } else {
         // console.log('No questions found in response or invalid format');
          setQuestions([]);
        }
      } catch (e) {
        console.error('Error fetching security questions:', e);
        setQuestions([]);
      } finally {
        setQuestionsLoading(false);
      }
    };
    fetchQuestions();
  }, []);

  const saveTimerRef = useRef(null);

  const handleChange = (field, value) => {
    const updatedForm = { ...form, [field]: value };
    setForm(updatedForm);
    // Debounce AsyncStorage save to avoid focus-stealing re-renders
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      AsyncStorage.setItem('registerStaffForm', JSON.stringify(updatedForm));
    }, 500);
  };

  const handleDateChange = (event, date) => {
    setShowDatePicker(false);
    if (date) {
      setSelectedDate(date);
      const formattedDate = date.toISOString().split('T')[0]; // Format as YYYY-MM-DD
      handleChange('dob', formattedDate);
    }
  };

  const showDatePickerModal = () => {
    setShowDatePicker(true);
  };

  const validateEmail = (email) => {
    const emailRegex = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,6}$/;
    return emailRegex.test(email);
  };

  const handleEmailBlur = () => {
    if (form.email && !validateEmail(form.email)) {
      setEmailError('Please enter a valid email address');
    } else {
      setEmailError('');
    }
  };

  const handleConfirmEmailBlur = () => {
    if (form.confirm_email) {
      if (!validateEmail(form.confirm_email)) {
        setConfirmEmailError('Please enter a valid email address');
      } else if (form.email && form.confirm_email !== form.email) {
        setConfirmEmailError('Email addresses do not match');
      } else {
        setConfirmEmailError('');
      }
    }
  };

  const handleRegister = async () => {
    // Check if system is in maintenance mode or registrations are disabled
    const isMaintenanceMode = await SystemSettings.checkMaintenanceMode();
    
    // Check registration permissions based on user type
    let canRegister = false;
    let registrationMessage = '';
    
    if (form.user_type === 'parent') {
      canRegister = await SystemSettings.canRegisterStudents();
      registrationMessage = 'Parent registrations are currently disabled by the system administrator.';
    } else if (form.user_type === 'player') {
      canRegister = await SystemSettings.canRegisterPlayersSpecific();
      registrationMessage = 'Player registrations are currently disabled by the system administrator.';
    } else {
      // For staff, use general registration check
      canRegister = await SystemSettings.canRegisterPlayers();
      registrationMessage = 'Staff registrations are currently disabled by the system administrator.';
    }
    
    if (isMaintenanceMode) {
      WebCompatibleAlert.alert(
        'System Maintenance',
        'The system is currently under maintenance. Registration is temporarily unavailable.',
        [{ text: 'OK' }]
      );
      return;
    }
    
    if (!canRegister) {
      WebCompatibleAlert.alert(
        'Registration Disabled',
        registrationMessage,
        [{ text: 'OK' }]
      );
      return;
    }

    if (userType === 'user') {
      // Route user to external registration form instead of showing alert
      Linking.openURL('https://form.jotform.com/240065439622151');
      return;
    }
    if (form.user_type !== 'staff' && !form.dob) {
      WebCompatibleAlert.alert('Error', 'Please select your Date of Birth.');
      return;
    }
    if (!form.password || !form.confirm_password) {
      WebCompatibleAlert.alert('Error', 'Please enter and confirm your password.');
      return;
    }
    if (form.password !== form.confirm_password) {
      WebCompatibleAlert.alert('Error', 'Passwords do not match.');
      return;
    }
    if (!form.question) {
      WebCompatibleAlert.alert('Error', 'Please select a security question.');
      return;
    }
    if (!form.answer) {
      WebCompatibleAlert.alert('Error', 'Please provide an answer to your security question.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (response.status === 200) {
        await AsyncStorage.removeItem('registerStaffForm');
        navigation.replace('Welcome');
      } else if (response.status === 300) {
        await AsyncStorage.removeItem('registerStaffForm');
        navigation.replace('AccountActivation');
      } else if (response.status === 201) {
        WebCompatibleAlert.alert('Already Registered', 'This user is already registered. Please use login instead.');
      } else if (response.status === 403) {
        const data = await response.json();
        if (data.error === 'minor_registration_blocked') {
          WebCompatibleAlert.alert(
            'Age Restriction',
            'Users under 18 cannot create their own account. Please ask a parent or guardian to register and add you as a dependent from their account.'
          );
        } else {
          WebCompatibleAlert.alert('Registration Blocked', data.message || 'You are not permitted to register at this time.');
        }
      } else {
        navigation.replace('Error');
      }
    } catch (e) {
      navigation.replace('Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            <Text style={styles.title}>Registration</Text>
            <View style={styles.formCard}>
              <TextInput style={styles.input} placeholder="First Name" placeholderTextColor="rgba(255, 255, 255, 0.7)" value={form.first_name} onChangeText={v => handleChange('first_name', v)} />
              <TextInput style={styles.input} placeholder="Last Name" placeholderTextColor="rgba(255, 255, 255, 0.7)" value={form.last_name} onChangeText={v => handleChange('last_name', v)} />
              
              {/* User Type Radio Buttons */}
              <View style={styles.userTypeContainer}>
                <Text style={styles.userTypeLabel}>Register as:</Text>
                <View style={styles.radioButtonContainer}>
                  <TouchableOpacity 
                    style={styles.radioButtonRow} 
                    onPress={() => handleChange('user_type', 'parent')}
                    activeOpacity={0.7}
                  >
                    <View style={styles.radioCircle}>
                      {form.user_type === 'parent' && <View style={styles.selectedRb} />}
                    </View>
                    <Text style={styles.radioText}>Parent</Text>
                  </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.radioButtonRow} 
                onPress={() => handleChange('user_type', 'staff')}
                activeOpacity={0.7}
              >
                <View style={styles.radioCircle}>
                  {form.user_type === 'staff' && <View style={styles.selectedRb} />}
                </View>
                <Text style={styles.radioText}>Staff</Text>
              </TouchableOpacity>
              
              {/* <TouchableOpacity 
                style={styles.radioButtonRow} 
                onPress={() => handleChange('user_type', 'player')}
                activeOpacity={0.7}
              >
                <View style={styles.radioCircle}>
                  {form.user_type === 'player' && <View style={styles.selectedRb} />}
                </View>
                <Text style={styles.radioText}>Player</Text>
              </TouchableOpacity> */}
            </View>
          </View>
          
          {form.user_type !== 'staff' && Platform.OS === 'web' && (
            <View>
              <Text style={{ color: '#475569', fontSize: 12, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '600' }}>Date of Birth</Text>
              <input
                type="date"
                value={form.dob || ''}
                max={new Date().toISOString().split('T')[0]}
                onChange={(e) => {
                  const val = e.target.value;
                  handleChange('dob', val);
                  if (val) setSelectedDate(new Date(val));
                }}
                style={{
                  width: '100%',
                  padding: 12,
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  color: '#0f172a',
                  fontSize: 16,
                  marginBottom: 12,
                  colorScheme: 'light',
                  boxSizing: 'border-box',
                }}
              />
            </View>
          )}

          {form.user_type !== 'staff' && Platform.OS !== 'web' && (
            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={showDatePickerModal}
            >
              <Text style={styles.datePickerText}>
                {form.dob || "Select Date of Birth"}
              </Text>
              <Text style={styles.calendarIcon}>📅</Text>
            </TouchableOpacity>
          )}

          {showDatePicker && Platform.OS !== 'web' && (
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleDateChange}
              maximumDate={new Date()}
            />
          )}
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="Address Line 1" 
            value={form.address1} 
            onChangeText={v => handleChange('address1', v)} 
          />
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="Address Line 2" 
            value={form.address2} 
            onChangeText={v => handleChange('address2', v)} 
          />
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="Address Line 3" 
            value={form.address3} 
            onChangeText={v => handleChange('address3', v)} 
          />
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="City" 
            value={form.city} 
            onChangeText={v => handleChange('city', v)} 
          />
          
          {form.user_type !== 'staff' && (
            <TouchableOpacity
              style={styles.stateButton}
              onPress={() => setShowStateModal(true)}
            >
              <Text style={styles.stateButtonText}>
                {form.state ? `${form.state} - ${states.find(s => s.code === form.state)?.name || ''}` : "Select State"}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
          )}
          
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="Zip" 
            value={form.zip} 
            onChangeText={v => handleChange('zip', v)} 
            keyboardType="number-pad"
          />
          <TextInput 
            style={[styles.input, form.user_type === 'staff' && { display: 'none' }]} 
            placeholder="Cell Number" 
            value={form.cell_number} 
            onChangeText={v => handleChange('cell_number', v)} 
            keyboardType="phone-pad" 
          />
          <TextInput 
            style={styles.input} 
            placeholder="Email Address" 
            value={form.email} 
            onChangeText={v => {
              handleChange('email', v);
              if (emailError) setEmailError(''); // Clear error when user starts typing
            }}
            onBlur={handleEmailBlur}
            keyboardType="email-address" 
          />
          {emailError ? <Text style={styles.errorText}>{emailError}</Text> : null}
          
          <TextInput 
            style={styles.input} 
            placeholder="Confirm Email Address" 
            value={form.confirm_email} 
            onChangeText={v => {
              handleChange('confirm_email', v);
              if (confirmEmailError) setConfirmEmailError(''); // Clear error when user starts typing
            }}
            onBlur={handleConfirmEmailBlur}
            keyboardType="email-address" 
          />
          {confirmEmailError ? <Text style={styles.errorText}>{confirmEmailError}</Text> : null}

          <TextInput
            style={styles.input}
            placeholder="Communication Email (optional)"
            value={form.communication_email}
            onChangeText={v => handleChange('communication_email', v)}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Text style={styles.helperText}>Used for notifications if different from your login email.</Text>

          <TextInput style={styles.input} placeholder="Password" value={form.password} onChangeText={v => handleChange('password', v)} secureTextEntry />
          <TextInput style={styles.input} placeholder="Confirm Password" value={form.confirm_password} onChangeText={v => handleChange('confirm_password', v)} secureTextEntry />

          {/* Security Question Dropdown */}
          <Text style={styles.label}>Security Question</Text>
          {questionsLoading ? (
            <ActivityIndicator size="small" color="#7ac143" />
          ) : (
            <TouchableOpacity
              style={styles.questionButton}
              onPress={() => setShowQuestionModal(true)}
            >
              <Text style={styles.questionButtonText}>
                {form.question || "Select a security question..."}
              </Text>
              <Text style={styles.dropdownArrow}>▼</Text>
            </TouchableOpacity>
          )}
          {!questionsLoading && questions.length === 0 && (
            <Text style={styles.errorText}>Unable to load security questions. Please try again later.</Text>
          )}

          {/* Security Question Modal */}
          <Modal
            visible={showQuestionModal}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowQuestionModal(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Select Security Question</Text>
                {questions.length > 0 ? (
                  <ScrollView style={styles.questionList}>
                    {questions.map((q, idx) => (
                      <TouchableOpacity
                        key={idx}
                        style={styles.questionOption}
                        onPress={() => {
                          handleChange('question', q);
                          setShowQuestionModal(false);
                        }}
                      >
                        <Text style={styles.questionOptionText}>{q}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                ) : (
                  <View style={styles.noQuestionsContainer}>
                    <Text style={styles.noQuestionsText}>
                      No security questions available. Please try again later.
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setShowQuestionModal(false)}
                >
                  <Text style={styles.closeButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* State Selection Modal */}
          <Modal
            visible={showStateModal}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowStateModal(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Select State</Text>
                <ScrollView style={styles.stateList}>
                  {states.map((state) => (
                    <TouchableOpacity
                      key={state.code}
                      style={styles.stateOption}
                      onPress={() => {
                        handleChange('state', state.code);
                        setShowStateModal(false);
                      }}
                    >
                      <Text style={styles.stateOptionText}>
                        {state.code} - {state.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setShowStateModal(false)}
                >
                  <Text style={styles.closeButtonText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* Security Answer Textbox */}
          <TextInput
            style={styles.input}
            placeholder="Your Answer"
            value={form.answer}
            onChangeText={v => handleChange('answer', v)}
          />

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.registerButton} onPress={handleRegister} disabled={loading}>
              <Text style={styles.buttonText}>{loading ? 'Registering...' : 'Register Now'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => navigation.goBack()}>
              <Text style={styles.buttonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
            </View>
        </ScrollView>
    </KeyboardAvoidingView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: { 
    flexGrow: 1, 
    padding: 24, 
    alignItems: 'center' 
  },
  title: { 
    fontSize: 28, 
    fontWeight: 'bold', 
    color: '#0f172a', 
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  formCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 20,
  },
  input: { 
    width: '100%', 
    backgroundColor: '#ffffff', 
    borderRadius: 10, 
    padding: 12, 
    marginBottom: 12, 
    fontSize: 16, 
    borderWidth: 1, 
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  label: { 
    alignSelf: 'flex-start', 
    marginBottom: 4, 
    fontWeight: 'bold', 
    color: '#0f172a', 
    fontSize: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  pickerWrapper: { 
    width: '100%', 
    backgroundColor: '#ffffff', 
    borderRadius: 10, 
    borderWidth: 1, 
    borderColor: '#e2e8f0', 
    marginBottom: 12 
  },
  picker: { 
    width: '100%',
    color: '#0f172a',
  },
  buttonRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    width: '100%', 
    marginTop: 20 
  },
  registerButton: { 
    flex: 1, 
    backgroundColor: '#ffffff', 
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 15, 
    borderRadius: 10, 
    alignItems: 'center', 
    marginRight: 8 
  },
  cancelButton: { 
    flex: 1, 
    backgroundColor: '#ffffff', 
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 15, 
    borderRadius: 10, 
    alignItems: 'center', 
    marginLeft: 8 
  },
  buttonText: { 
    color: '#0f172a', 
    fontWeight: 'bold', 
    fontSize: 18,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  userTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    paddingVertical: 10,
    paddingHorizontal: 5,
  },
  userTypeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginRight: 15,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  radioButtonContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  radioButtonRow: { 
    flexDirection: 'row', 
    alignItems: 'center' 
  },
  radioCircle: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#475569',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: '#ffffff',
  },
  selectedRb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0284c7',
    borderWidth: 2,
    borderColor: '#0284c7',
  },
  radioText: {
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  questionButton: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  questionButtonText: {
    fontSize: 16,
    color: '#0f172a',
    flex: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#475569',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 20,
    width: '90%',
    maxHeight: '70%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0284c7',
    marginBottom: 15,
    textAlign: 'center',
  },
  questionList: {
    maxHeight: 300,
  },
  questionOption: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  questionOptionText: {
    fontSize: 16,
    color: '#0f172a',
  },
  closeButton: {
    backgroundColor: '#0284c7',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 15,
  },
  closeButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  datePickerButton: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  datePickerText: {
    fontSize: 16,
    color: '#0f172a',
    flex: 1,
  },
  calendarIcon: {
    fontSize: 18,
  },
  stateButton: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stateButtonText: {
    fontSize: 16,
    color: '#0f172a',
    flex: 1,
  },
  stateList: {
    maxHeight: 300,
  },
  stateOption: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  stateOptionText: {
    fontSize: 16,
    color: '#0f172a',
  },
  errorText: {
    color: '#e74c3c',
    fontSize: 14,
    marginTop: -8,
    marginBottom: 8,
    marginLeft: 4,
    fontWeight: '500',
  },
  helperText: {
    color: '#64748b',
    fontSize: 12,
    marginTop: -4,
    marginBottom: 10,
    marginLeft: 4,
  },
  noQuestionsContainer: {
    padding: 20,
    alignItems: 'center',
  },
  noQuestionsText: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.6)',
    textAlign: 'center',
  },
});

export default RegisterStaffScreen;
