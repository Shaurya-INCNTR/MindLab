import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Small, good-looking replacement for WebCompatibleAlert.alert() in cases
// where the raw browser window.alert()/confirm() looks unpolished (e.g.
// "localhost:8081 says..."). Renders a centered card with an icon, title,
// message, and up to two actions — purely presentational, no business logic.
const TONE_STYLES = {
  info: { icon: 'information-circle', color: '#0284c7', bg: '#e0f2fe' },
  warning: { icon: 'alert-circle', color: '#d97706', bg: '#fef3c7' },
  success: { icon: 'checkmark-circle', color: '#7AC143', bg: '#f0fdf4' },
};

const InfoNoticeModal = ({
  visible,
  tone = 'info',
  title,
  message,
  primaryLabel = 'Got it',
  onPrimary,
  secondaryLabel,
  onSecondary,
  onClose,
}) => {
  const toneStyle = TONE_STYLES[tone] || TONE_STYLES.info;
  const handlePrimary = () => { onPrimary ? onPrimary() : onClose?.(); };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={[styles.iconWrap, { backgroundColor: toneStyle.bg }]}>
            <Ionicons name={toneStyle.icon} size={28} color={toneStyle.color} />
          </View>
          <Text style={styles.title}>{title}</Text>
          {!!message && <Text style={styles.message}>{message}</Text>}
          <View style={styles.actions}>
            {!!secondaryLabel && (
              <TouchableOpacity style={[styles.button, styles.secondaryButton]} onPress={onSecondary} activeOpacity={0.8}>
                <Text style={styles.secondaryButtonText}>{secondaryLabel}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.button, styles.primaryButton, { backgroundColor: toneStyle.color }]}
              onPress={handlePrimary}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryButtonText}>{primaryLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0f172a', textAlign: 'center' },
  message: { fontSize: 14, color: '#64748b', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  actions: { flexDirection: 'row', marginTop: 22, width: '100%' },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {},
  primaryButtonText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  secondaryButton: {
    backgroundColor: '#f1f5f9',
    marginRight: 10,
  },
  secondaryButtonText: { color: '#475569', fontSize: 14, fontWeight: '700' },
});

export default InfoNoticeModal;
