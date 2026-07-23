import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Compact header button version - sits next to other header icons
const AllBookingsCard = ({ navigation, style }) => {
  return (
    <TouchableOpacity
      style={[styles.container, style]}
      onPress={() => navigation.navigate('BookingManagement')}
      activeOpacity={0.7}
    >
      <View style={styles.iconBadge}>
        <Ionicons name="calendar" size={18} color="#fff" />
      </View>
      <Text style={styles.label}>All Bookings</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  iconBadge: {
    marginRight: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
});

export default AllBookingsCard;
