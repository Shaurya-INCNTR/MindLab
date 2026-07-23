/**
 * BookingBadgesCell
 * -----------------
 * Small "Badges" link rendered alongside the "Notes" link in booking rows.
 * Clicking opens the shared AwardBadgeModal for the (student, dependent, subject).
 *
 * Props:
 *   studentId, dependentId, typeId, subjectName, learnerName  - learner+subject identity
 *   instructorId       - stamped on awards when editable
 *   readOnly           - student/parent (or unauthorised) view
 *   compact            - smaller text (mobile)
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AwardBadgeModal from './AwardBadgeModal';

const C = { primary: '#16a34a', slate: '#94a3b8' };

const BookingBadgesCell = ({
  studentId,
  dependentId = null,
  typeId,
  subjectName = '',
  learnerName = '',
  instructorId = null,
  readOnly = false,
  compact = false,
  iconOnly = false,
}) => {
  const [open, setOpen] = useState(false);

  if (!studentId || !typeId) {
    return (
      <Text style={[styles.disabled, compact && styles.compact]}>—</Text>
    );
  }

  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.6}
        style={iconOnly ? styles.iconBtn : null}
        hitSlop={iconOnly ? { top: 8, bottom: 8, left: 8, right: 8 } : undefined}
      >
        {iconOnly ? (
          <Ionicons name="ribbon-outline" size={18} color={C.primary} />
        ) : (
          <Text style={[styles.link, compact && styles.compact]}>Badges</Text>
        )}
      </TouchableOpacity>
      <AwardBadgeModal
        visible={open}
        onClose={() => setOpen(false)}
        studentId={studentId}
        dependentId={dependentId}
        typeId={typeId}
        subjectName={subjectName}
        learnerName={learnerName}
        instructorId={instructorId}
        readOnly={readOnly}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  iconBtn: { padding: 2 },
  link: {
    fontSize: 13,
    fontWeight: '600',
    color: C.primary,
    textDecorationLine: 'underline',
  },
  compact: { fontSize: 11 },
  disabled: { fontSize: 13, color: C.slate },
});

export default BookingBadgesCell;
