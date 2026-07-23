import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, TouchableWithoutFeedback, Keyboard, SafeAreaView } from 'react-native';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import WebCompatibleTextInput from '../components/WebCompatibleTextInput';
import { LinearGradient } from 'expo-linear-gradient';

const ForgotPasswordScreen = ({ route, navigation }) => {
  const { email, question } = route.params;
  const [userAnswer, setUserAnswer] = useState('');
  const [answerVerified, setAnswerVerified] = useState(false);
  const [resetToken, setResetToken] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerifyAnswer = async () => {
    if (!userAnswer.trim()) {
      WebCompatibleAlert.alert('Error', 'Please enter your answer.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('/verifysecurityanswer'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, answer: userAnswer }),
      });
      const data = await response.json();
      if (response.status === 200) {
        setResetToken(data.reset_token);
        setAnswerVerified(true);
        WebCompatibleAlert.alert('Success', 'Answer verified. Please enter your new password.');
      } else if (response.status === 400) {
        WebCompatibleAlert.alert('Incorrect Answer', 'The answer you provided does not match our records.');
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Could not verify your answer.');
      }
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (!newPassword || !confirmPassword) {
      WebCompatibleAlert.alert('Error', 'Please enter and confirm your new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      WebCompatibleAlert.alert('Error', 'Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('/resetpassword'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: newPassword, reset_token: resetToken }),
      });
      if (response.status === 200) {
        WebCompatibleAlert.alert('Success', 'Password changed successfully.', [
          { text: 'OK', onPress: () => navigation.replace('Login') }
        ]);
      } else if (response.status === 403) {
        const data = await response.json();
        WebCompatibleAlert.alert('Session Expired', data.error || 'Please verify your security answer again.');
        setAnswerVerified(false);
        setResetToken(null);
      } else {
        WebCompatibleAlert.alert('Error', 'Could not reset password.');
      }
    } catch (e) {
      WebCompatibleAlert.alert('Error', 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={{ flex: 1 }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={styles.container}
            keyboardShouldPersistTaps="handled"
          >
          <Text style={styles.title}>Forgot Password</Text>
          {!answerVerified && (
            <>
              <Text style={styles.label}>Security Question:</Text>
              <Text style={styles.question}>{question}</Text>
            </>
          )}
          {!answerVerified ? (
            <>
              <WebCompatibleTextInput
                style={styles.input}
                placeholderTextColor="rgba(15, 23, 42, 0.45)"
                placeholder="Your Answer"
                value={userAnswer}
                onChangeText={setUserAnswer}
                editable={!loading}
              />
              <TouchableOpacity style={styles.button} onPress={handleVerifyAnswer} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Verify Answer</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <WebCompatibleTextInput
                style={styles.input}
                placeholderTextColor="rgba(15, 23, 42, 0.45)"
                placeholder="New Password"
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                editable={!loading}
              />
              <WebCompatibleTextInput
                style={styles.input}
                placeholderTextColor="rgba(15, 23, 42, 0.45)"
                placeholder="Confirm New Password"
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                editable={!loading}
              />
              <TouchableOpacity style={styles.button} onPress={handleChangePassword} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Change Password</Text>
                )}
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.replace('Login')} disabled={loading}>
            <Text style={styles.backButtonText}>Back to Login</Text>
          </TouchableOpacity>
        </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { 
    flexGrow: 1, 
    padding: 24, 
    justifyContent: 'center',
  },
  title: { 
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 20,
    textAlign: 'center',
  },
  label: {
    fontWeight: 'bold',
    color: '#0f172a',
    fontSize: 16,
  },
  question: {
    marginBottom: 20,
    fontSize: 16,
    color: '#334155',
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.15)',
    color: '#0f172a',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  button: { 
    backgroundColor: 'rgba(122, 193, 67, 0.8)', 
    padding: 15, 
    borderRadius: 8, 
    alignItems: 'center', 
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonText: { 
    color: '#fff', 
    fontWeight: 'bold', 
    fontSize: 18,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  backButton: { marginTop: 20, alignItems: 'center' },
  backButtonText: {
    color: '#0f172a',
    fontSize: 16,
    textDecorationLine: 'underline',
  },
});

export default ForgotPasswordScreen;
