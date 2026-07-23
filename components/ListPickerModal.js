import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Generic modal list-picker. Renders every option as a tappable row inside a
// bottom sheet, so it works correctly on web with any number of options —
// unlike WebCompatibleAlert.alert(), which collapses to a binary
// window.confirm() on web and can only ever surface one non-cancel choice.
const ListPickerModal = ({ visible, title, options = [], selectedValue, onSelect, onClose }) => (
  <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
    <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
      <View style={styles.sheet} onStartShouldSetResponder={() => true}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={22} color="#64748b" />
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {options.map((opt) => {
            const selected = String(opt.value) === String(selectedValue);
            return (
              <TouchableOpacity
                key={String(opt.value)}
                style={[styles.option, selected && styles.optionSelected]}
                onPress={() => { onSelect(opt.value); onClose(); }}
                activeOpacity={0.7}
              >
                <Text style={[styles.optionText, selected && styles.optionTextSelected]} numberOfLines={2}>
                  {opt.label}
                </Text>
                {selected && <Ionicons name="checkmark" size={18} color="#7AC143" />}
              </TouchableOpacity>
            );
          })}
          {options.length === 0 && (
            <Text style={styles.emptyText}>No options available</Text>
          )}
        </ScrollView>
      </View>
    </TouchableOpacity>
  </Modal>
);

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#0f172a', flex: 1, marginRight: 12 },
  list: { paddingHorizontal: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginVertical: 3,
  },
  optionSelected: { backgroundColor: '#f0fdf4' },
  optionText: { fontSize: 14, fontWeight: '600', color: '#0f172a', flex: 1, marginRight: 10 },
  optionTextSelected: { color: '#15803d' },
  emptyText: { fontSize: 13, color: '#94a3b8', textAlign: 'center', paddingVertical: 24 },
});

export default ListPickerModal;
