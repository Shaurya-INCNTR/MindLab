import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Modal,
  FlatList,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';

const TOURNAMENT_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
const TOURNAMENT_TYPES = ['Open', 'Invitational', 'Elimination', 'Round-Robin'];
const TOURNAMENT_STATUSES = ['Scheduled', 'Ongoing', 'Completed', 'Cancelled'];
const TARGET_AUDIENCES = ['Kids', 'Teens', 'Adults', 'All'];
const TIME_CONTROL_TYPES = [
  'Classical', 'Rapid', 'Blitz', 'Bullet', 'Armageddon', 'Correspondence', 
  'Fischer Random', 'King of the Hill', 'Three-Check', 'Atomic', 'Horde', 
  'Racing Kings', 'Antichess', 'Custom'
];
const TIME_CONTROL_DURATIONS = ['1+0', '3+0', '3+2', '5+0', '5+3', '10+0', '15+10', '30+0', '90+30'];

const DEFAULT_TIERS = [
  { label: 'Early Bird', fee: '', days_before: '14' },
  { label: 'Standard', fee: '', days_before: '5' },
  { label: 'Day-Of', fee: '', days_before: '0' },
];

const EditTournamentScreen = ({ route, navigation }) => {
  const { tournament, tournamentId } = route.params;

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  // Tiered pricing — mirrors TournamentManagementScreen.js's create-flow
  // editor exactly, seeded from the tournament's existing pricing_tiers
  // (already normalized to a real array or null by TournamentDetailScreen.js).
  const existingTiers = Array.isArray(tournament?.pricing_tiers) && tournament.pricing_tiers.length > 0
    ? tournament.pricing_tiers.map(t => ({
        label: t.label || '',
        fee: t.fee !== undefined && t.fee !== null ? String(t.fee) : '',
        days_before: t.days_before !== undefined && t.days_before !== null ? String(t.days_before) : '',
      }))
    : null;
  const [useTiers, setUseTiers] = useState(!!existingTiers);
  const [tiers, setTiers] = useState(existingTiers || DEFAULT_TIERS);

  const updateTier = (idx, key, val) => {
    setTiers(prev => prev.map((t, i) => i === idx ? { ...t, [key]: val } : t));
  };
  const addTier = () => setTiers(prev => [...prev, { label: '', fee: '', days_before: '' }]);
  const removeTier = (idx) => setTiers(prev => prev.filter((_, i) => i !== idx));
  const [formData, setFormData] = useState({
    tournamentName: tournament?.TOURNAMENT_NAME || '',
    description: tournament?.TOURNAMENT_DESCRIPTION || '',
    tournamentLevel: tournament?.TOURNAMENT_LEVEL || '',
    tournamentType: tournament?.TOURNAMENT_TYPE || '',
    status: tournament?.STATUS || '',
    targetAudience: tournament?.TARGET_AUDIENCE || '',
    startDate: tournament?.START_DATE ? new Date(tournament.START_DATE + 'T00:00:00') : new Date(),
    endDate: tournament?.END_DATE ? new Date(tournament.END_DATE + 'T00:00:00') : new Date(),
    registrationDeadline: tournament?.REGISTRATION_DEADLINE ? new Date(tournament.REGISTRATION_DEADLINE + 'T00:00:00') : new Date(),
    startTime: tournament?.START_TIME || '',
    entryFee: tournament?.ENTRY_FEE?.toString() || '0.00',
    maxParticipants: tournament?.MAX_PARTICIPANTS?.toString() || '',
    numberOfMatches: tournament?.NUMBER_OF_MATCHES?.toString() || '',
    timeControlType: tournament?.TIME_CONTROL_TYPE || '',
    timeControlDuration: tournament?.TIME_CONTROL_DURATION || '',
    formatType: tournament?.FORMAT_TYPE || '',
    sections: tournament?.SECTIONS || '',
    rounds: tournament?.ROUNDS || '',
    prizes: tournament?.PRIZES || '',
  });
  
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [showRegistrationDeadlinePicker, setShowRegistrationDeadlinePicker] = useState(false);
  
  // Dropdown states
  // const [showLevelDropdown, setShowLevelDropdown] = useState(false); // Commented out - now text box
  // const [showTypeDropdown, setShowTypeDropdown] = useState(false); // Commented out - field commented out
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  // const [showAudienceDropdown, setShowAudienceDropdown] = useState(false); // Commented out - now text box
  const [showTimeControlTypeDropdown, setShowTimeControlTypeDropdown] = useState(false);
  // const [showTimeControlDurationDropdown, setShowTimeControlDurationDropdown] = useState(false); // Commented out - now text box

  const updateTournament = async () => {
    // Validation
    if (!formData.tournamentName.trim()) {
      WebCompatibleAlert.alert('Error', 'Tournament name is required');
      return;
    }
    if (useTiers) {
      const e = {};
      tiers.forEach((t, i) => {
        if (!t.fee || isNaN(parseFloat(t.fee))) e[`tier_fee_${i}`] = 'Enter a valid price';
        if (t.days_before === '' || isNaN(parseInt(t.days_before))) e[`tier_days_${i}`] = 'Enter days';
      });
      setErrors(e);
      if (Object.keys(e).length > 0) {
        WebCompatibleAlert.alert('Error', 'Please fix the pricing tier errors before saving.');
        return;
      }
    }
    // Tournament level, type, status, and target audience are now optional
    // if (!formData.tournamentLevel) {
    //   Alert.alert('Error', 'Tournament level is required');
    //   return;
    // }
    // if (!formData.tournamentType) {
    //   Alert.alert('Error', 'Tournament type is required');
    //   return;
    // }
    // if (!formData.status) {
    //   Alert.alert('Error', 'Tournament status is required');
    //   return;
    // }
    // if (!formData.targetAudience) {
    //   Alert.alert('Error', 'Target audience is required');
    //   return;
    // }

    setLoading(true);
    try {
      // Format dates to YYYY-MM-DD in local timezone to avoid offset issues
      const formatDateLocal = (date) => {
        // Ensure we're working with a Date object
        const d = new Date(date);
        // Use local timezone to avoid UTC offset issues
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const tournamentData = {
        tournament_name: formData.tournamentName,
        tournament_description: formData.description,
        tournament_level: formData.tournamentLevel,
        tournament_type: formData.tournamentType,
        status: formData.status,
        target_audience: formData.targetAudience,
        start_date: formatDateLocal(formData.startDate),
        end_date: formatDateLocal(formData.endDate),
        registration_deadline: formatDateLocal(formData.registrationDeadline),
        start_time: formData.startTime,
        entry_fee: useTiers ? 0 : (parseFloat(formData.entryFee) || 0.00),
        pricing_tiers: useTiers
          ? tiers
              .map(t => ({ label: t.label.trim() || 'Tier', fee: parseFloat(t.fee), days_before: parseInt(t.days_before) }))
              .sort((a, b) => b.days_before - a.days_before)
          : null,
        max_participants: formData.maxParticipants ? parseInt(formData.maxParticipants) : null,
        number_of_matches: formData.numberOfMatches ? parseInt(formData.numberOfMatches) : null,
        time_control_type: formData.timeControlType,
        time_control_duration: formData.timeControlDuration,
        format_type: formData.formatType,
        sections: formData.sections,
        rounds: formData.rounds,
        prizes: formData.prizes,
      };

      // console.log('Updating tournament with data:', tournamentData);

      const response = await fetch(buildApiUrl(`/tournaments/${tournamentId}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tournamentData),
      });

      if (response.status === 200) {
        WebCompatibleAlert.alert('Success', 'Tournament updated successfully!', [
          {
            text: 'OK',
            onPress: () => {
              // Navigate back and trigger refresh in parent screen
              navigation.goBack();
            }
          }
        ]);
      } else {
        const errorData = await response.json();
        WebCompatibleAlert.alert('Error', errorData.error || 'Failed to update tournament');
      }
    } catch (error) {
      console.error('Error updating tournament:', error);
      WebCompatibleAlert.alert('Error', 'Could not connect to server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const renderDropdown = (show, setShow, options, selectedValue, onSelect, placeholder) => (
    <Modal visible={show} transparent animationType="fade">
      <TouchableOpacity 
        style={styles.modalOverlay} 
        onPress={() => setShow(false)}
      >
        <View style={styles.dropdownModal}>
          <Text style={styles.dropdownTitle}>{placeholder}</Text>
          <FlatList
            data={options}
            keyExtractor={(item) => item}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.dropdownItem,
                  selectedValue === item && styles.selectedDropdownItem
                ]}
                onPress={() => {
                  onSelect(item);
                  setShow(false);
                }}
              >
                <Text style={[
                  styles.dropdownItemText,
                  selectedValue === item && styles.selectedDropdownItemText
                ]}>
                  {item}
                </Text>
                {selectedValue === item && (
                  <Ionicons name="checkmark" size={20} color={ACCENT_CYAN} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>
      </TouchableOpacity>
    </Modal>
  );

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Tournament</Text>
          <TouchableOpacity 
            onPress={updateTournament} 
            style={[styles.saveButton, loading && styles.saveButtonDisabled]}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.label}>Tournament Name *</Text>
          <TextInput
            style={styles.input}
            value={formData.tournamentName}
            onChangeText={(value) => handleInputChange('tournamentName', value)}
            placeholder="Enter tournament name"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={formData.description}
            onChangeText={(value) => handleInputChange('description', value)}
            placeholder="Enter tournament description"
            placeholderTextColor="#94a3b8"
            multiline
            numberOfLines={4}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Tournament Level</Text>
          <TextInput
            style={styles.input}
            value={formData.tournamentLevel}
            onChangeText={(value) => handleInputChange('tournamentLevel', value)}
            placeholder="e.g., Beginner, Intermediate, Advanced"
            placeholderTextColor="#94a3b8"
          />
        </View>

        {/* Commented out Tournament Type field */}
        {/* <View style={styles.section}>
          <Text style={styles.label}>Tournament Type</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowTypeDropdown(true)}
          >
            <Text style={[styles.dropdownText, !formData.tournamentType && styles.placeholderText]}>
              {formData.tournamentType || 'Select Tournament Type'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#666" />
          </TouchableOpacity>
        </View> */}

        <View style={styles.section}>
          <Text style={styles.label}>Status</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowStatusDropdown(true)}
          >
            <Text style={[styles.dropdownText, !formData.status && styles.placeholderText]}>
              {formData.status || 'Select Status'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#666" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Target Audience</Text>
          <TextInput
            style={styles.input}
            value={formData.targetAudience}
            onChangeText={(value) => handleInputChange('targetAudience', value)}
            placeholder="e.g., Kids, Teens, Adults, All"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Registration Deadline</Text>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowRegistrationDeadlinePicker(true)}
          >
            <Text style={styles.dateText}>
              {formData.registrationDeadline.toLocaleDateString()}
            </Text>
            <Ionicons name="calendar" size={20} color={ACCENT_CYAN} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Start Date</Text>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowStartDatePicker(true)}
          >
            <Text style={styles.dateText}>
              {formData.startDate.toLocaleDateString()}
            </Text>
            <Ionicons name="calendar" size={20} color={ACCENT_CYAN} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>End Date</Text>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowEndDatePicker(true)}
          >
            <Text style={styles.dateText}>
              {formData.endDate.toLocaleDateString()}
            </Text>
            <Ionicons name="calendar" size={20} color={ACCENT_CYAN} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Start Time</Text>
          <TextInput
            style={styles.input}
            value={formData.startTime}
            onChangeText={(value) => handleInputChange('startTime', value)}
            placeholder="e.g., 9:00 AM"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Tiered Pricing</Text>
              <Text style={styles.switchDesc}>Charge more the later someone registers</Text>
            </View>
            <Switch
              value={useTiers}
              onValueChange={setUseTiers}
              trackColor={{ false: '#cbd5e1', true: ACCENT_CYAN }}
              thumbColor="#fff"
            />
          </View>

          {!useTiers && (
            <>
              <Text style={styles.label}>Entry Fee ($)</Text>
              <TextInput
                style={styles.input}
                value={formData.entryFee}
                onChangeText={(value) => handleInputChange('entryFee', value)}
                placeholder="0.00"
                placeholderTextColor="#94a3b8"
                keyboardType="decimal-pad"
              />
            </>
          )}

          {useTiers && (
            <View style={styles.tiersWrap}>
              <Text style={styles.tiersHint}>
                Set price tiers from most advance notice (lowest price) to day-of (highest price).
                The applicable price is determined automatically at registration time.
              </Text>

              {tiers.map((t, i) => (
                <View key={i} style={styles.tierCard}>
                  <View style={styles.tierHeaderRow}>
                    <View style={styles.tierBadge}>
                      <Text style={styles.tierBadgeText}>Tier {i + 1}</Text>
                    </View>
                    {tiers.length > 1 && (
                      <TouchableOpacity onPress={() => removeTier(i)} style={styles.tierRemove}>
                        <Ionicons name="close-circle" size={20} color="#dc2626" />
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.tierRow}>
                    <View style={[styles.fieldWrap, { flex: 2, marginRight: 10 }]}>
                      <Text style={styles.fieldLabel}>Label</Text>
                      <TextInput
                        style={styles.tierInput}
                        value={t.label}
                        onChangeText={v => updateTier(i, 'label', v)}
                        placeholder="e.g. Early Bird"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={[styles.fieldWrap, { flex: 1 }]}>
                      <Text style={styles.fieldLabel}>Price ($) <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.tierInput, errors[`tier_fee_${i}`] && styles.inputError]}
                        value={t.fee}
                        onChangeText={v => { updateTier(i, 'fee', v); setErrors(p => ({ ...p, [`tier_fee_${i}`]: null })); }}
                        placeholder="0.00"
                        placeholderTextColor="#94a3b8"
                        keyboardType="decimal-pad"
                      />
                      {errors[`tier_fee_${i}`] && <Text style={styles.errorText}>{errors[`tier_fee_${i}`]}</Text>}
                    </View>
                  </View>

                  <View style={[styles.fieldWrap, { marginTop: 4 }]}>
                    <Text style={styles.fieldLabel}>Applies when ≥ <Text style={{ color: ACCENT_CYAN, fontWeight: '700' }}>{t.days_before || '?'}</Text> days until start <Text style={styles.req}>*</Text></Text>
                    <View style={styles.daysRow}>
                      <TextInput
                        style={[styles.tierInput, styles.daysInput, errors[`tier_days_${i}`] && styles.inputError]}
                        value={t.days_before}
                        onChangeText={v => { updateTier(i, 'days_before', v); setErrors(p => ({ ...p, [`tier_days_${i}`]: null })); }}
                        placeholder="e.g. 14"
                        placeholderTextColor="#94a3b8"
                        keyboardType="numeric"
                      />
                      <Text style={styles.daysSuffix}> days before tournament</Text>
                    </View>
                    {errors[`tier_days_${i}`] && <Text style={styles.errorText}>{errors[`tier_days_${i}`]}</Text>}
                  </View>
                </View>
              ))}

              <TouchableOpacity style={styles.addTierBtn} onPress={addTier}>
                <Ionicons name="add-circle-outline" size={18} color={ACCENT_CYAN} />
                <Text style={styles.addTierText}>Add Another Tier</Text>
              </TouchableOpacity>

              <View style={styles.tierExample}>
                <Ionicons name="information-circle-outline" size={15} color={ACCENT_CYAN} />
                <Text style={styles.tierExampleText}>
                  Example: $50 if 14+ days away · $70 if 5+ days away · $100 if less than 5 days away
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Commented out Maximum Participants field */}
        {/* <View style={styles.section}>
          <Text style={styles.label}>Max Participants</Text>
          <TextInput
            style={styles.input}
            value={formData.maxParticipants}
            onChangeText={(value) => handleInputChange('maxParticipants', value)}
            placeholder="Leave blank for unlimited"
            keyboardType="number-pad"
          />
        </View> */}

        {/* Commented out Number of Matches field */}
        {/* <View style={styles.section}>
          <Text style={styles.label}>Number of Matches</Text>
          <TextInput
            style={styles.input}
            value={formData.numberOfMatches}
            onChangeText={(value) => handleInputChange('numberOfMatches', value)}
            placeholder="Enter number of matches"
            keyboardType="number-pad"
          />
        </View> */}

        <View style={styles.section}>
          <Text style={styles.label}>Time Control Duration</Text>
          <TextInput
            style={styles.input}
            value={formData.timeControlDuration}
            onChangeText={(value) => handleInputChange('timeControlDuration', value)}
            placeholder="e.g., 90+30, 5+3, 10+0"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Time Control Type</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowTimeControlTypeDropdown(true)}
          >
            <Text style={[styles.dropdownText, !formData.timeControlType && styles.placeholderText]}>
              {formData.timeControlType || 'Select Time Control Type'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#666" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Format</Text>
          <TextInput
            style={styles.input}
            value={formData.formatType}
            onChangeText={(value) => handleInputChange('formatType', value)}
            placeholder="e.g., Swiss, Round Robin"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Sections</Text>
          <TextInput
            style={styles.input}
            value={formData.sections}
            onChangeText={(value) => handleInputChange('sections', value)}
            placeholder="e.g., Open, U1800, U1400"
            placeholderTextColor="#94a3b8"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Rounds</Text>
          <TextInput
            style={styles.input}
            value={formData.rounds}
            onChangeText={(value) => handleInputChange('rounds', value)}
            placeholder="e.g., 5 rounds"
            placeholderTextColor="#94a3b8"
            keyboardType="number-pad"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Prizes</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={formData.prizes}
            onChangeText={(value) => handleInputChange('prizes', value)}
            placeholder="Prize details"
            placeholderTextColor="#94a3b8"
            multiline
            numberOfLines={3}
          />
        </View>
      </ScrollView>

      {/* Dropdowns */}
      {/* Commented out since Tournament Level is now a text box */}
      {/* {renderDropdown(
        showLevelDropdown, 
        setShowLevelDropdown, 
        TOURNAMENT_LEVELS, 
        formData.tournamentLevel, 
        (value) => handleInputChange('tournamentLevel', value),
        'Select Tournament Level'
      )} */}

      {/* Commented out since Tournament Type is commented out */}
      {/* {renderDropdown(
        showTypeDropdown, 
        setShowTypeDropdown, 
        TOURNAMENT_TYPES, 
        formData.tournamentType, 
        (value) => handleInputChange('tournamentType', value),
        'Select Tournament Type'
      )} */}

      {renderDropdown(
        showStatusDropdown, 
        setShowStatusDropdown, 
        TOURNAMENT_STATUSES, 
        formData.status, 
        (value) => handleInputChange('status', value),
        'Select Status'
      )}

      {/* Commented out since Target Audience is now a text box */}
      {/* {renderDropdown(
        showAudienceDropdown, 
        setShowAudienceDropdown, 
        TARGET_AUDIENCES, 
        formData.targetAudience, 
        (value) => handleInputChange('targetAudience', value),
        'Select Target Audience'
      )} */}

      {renderDropdown(
        showTimeControlTypeDropdown, 
        setShowTimeControlTypeDropdown, 
        TIME_CONTROL_TYPES, 
        formData.timeControlType, 
        (value) => handleInputChange('timeControlType', value),
        'Select Time Control Type'
      )}

      {/* Commented out since Time Control Duration is now a text box */}
      {/* {renderDropdown(
        showTimeControlDurationDropdown, 
        setShowTimeControlDurationDropdown, 
        TIME_CONTROL_DURATIONS, 
        formData.timeControlDuration, 
        (value) => handleInputChange('timeControlDuration', value),
        'Select Time Control Duration'
      )} */}

      {/* Date Pickers */}
      {showStartDatePicker && (
        <DateTimePicker
          value={formData.startDate}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowStartDatePicker(false);
            if (date) handleInputChange('startDate', date);
          }}
        />
      )}

      {showEndDatePicker && (
        <DateTimePicker
          value={formData.endDate}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowEndDatePicker(false);
            if (date) handleInputChange('endDate', date);
          }}
        />
      )}

      {showRegistrationDeadlinePicker && (
        <DateTimePicker
          value={formData.registrationDeadline}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowRegistrationDeadlinePicker(false);
            if (date) handleInputChange('registrationDeadline', date);
          }}
        />
      )}
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 18,
    paddingVertical: 12,
    margin: 12,
    marginBottom: 16,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#0284c7',
    marginLeft: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  section: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#0f172a',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  dropdown: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  dropdownText: {
    fontSize: 16,
    color: '#0f172a',
  },
  placeholderText: {
    color: '#94a3b8',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropdownModal: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    margin: 20,
    maxHeight: 300,
    minWidth: 280,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dropdownTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  dropdownItem: {
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.05)',
  },
  selectedDropdownItem: {
    backgroundColor: 'rgba(255, 140, 66, 0.1)',
  },
  dropdownItemText: {
    fontSize: 16,
    color: '#333',
  },
  selectedDropdownItemText: {
    color: ACCENT_CYAN,
    fontWeight: '600',
  },
  dateButton: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  dateText: {
    fontSize: 16,
    color: '#0f172a',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    paddingVertical: 4,
  },
  switchDesc: { fontSize: 12, color: '#64748b', marginTop: 2 },
  tiersWrap: { marginTop: 4 },
  tiersHint: { fontSize: 12, color: '#64748b', lineHeight: 18, marginBottom: 14 },
  tierCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tierHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  tierBadge: {
    backgroundColor: '#e0f2fe',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tierBadgeText: { fontSize: 11, fontWeight: '700', color: ACCENT_CYAN, letterSpacing: 0.5 },
  tierRemove: { padding: 2 },
  tierRow: { flexDirection: 'row' },
  fieldWrap: { marginBottom: 8 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  tierInput: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#0f172a',
  },
  inputError: { borderColor: '#dc2626' },
  req: { color: '#dc2626' },
  errorText: { color: '#dc2626', fontSize: 12, marginTop: 4 },
  daysRow: { flexDirection: 'row', alignItems: 'center' },
  daysInput: { width: 80, marginRight: 8 },
  daysSuffix: { fontSize: 13, color: '#64748b' },
  addTierBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 10, paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: ACCENT_CYAN, borderRadius: 10,
    borderStyle: 'dashed', marginBottom: 12, justifyContent: 'center',
  },
  addTierText: { fontSize: 14, color: ACCENT_CYAN, fontWeight: '600' },
  tierExample: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6,
    backgroundColor: '#e0f2fe', borderRadius: 8, padding: 10,
  },
  tierExampleText: { flex: 1, fontSize: 11, color: ACCENT_CYAN, lineHeight: 16 },
});

export default EditTournamentScreen;
