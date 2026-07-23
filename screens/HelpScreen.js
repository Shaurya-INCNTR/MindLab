import React, { useState } from 'react';
import { View, Text, StyleSheet, Button, ScrollView, TextInput, Alert, SafeAreaView } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { LinearGradient } from 'expo-linear-gradient';


const HelpScreen = () => {
  const [gender, setGender] = useState('male');
  const [season, setSeason] = useState('winter');
  const [selectedCategories, setSelectedCategories] = useState({});
  const [quantities, setQuantities] = useState({});
  const [otherType, setOtherType] = useState('');


  const clothingCategories = {
    Tops: ['T-shirts', 'Blouses', 'Shirts', 'Tank Tops'],
    Sweaters: ['Sweatshirts', 'Sweaters'],
    Dresses: ['Dresses', 'Formal Wear'],
    Outerwear: ['Coats', 'Jackets', 'Blazers', 'Raincoats', 'Overcoats'],
    Bottoms: ['Pants', 'Slacks', 'Jeans', 'Sweatpants', 'Skirts', 'Shorts'],
    Shoes: ['Shoes', 'Boots', 'Sandals'],
    Accessories: ['Hats', 'Gloves', 'Mittens', 'Scarves', 'Belts', 'Ties', 'Wallets'],
    Underwear: ['Underwear', 'Bras'],
    Sleepwear: ['Pajamas', 'Sleepwear'],
    Others: ['Other'],
  };


  const handleCategoryChange = (category) => {
    setSelectedCategories((prev) => ({ ...prev, [category]: !prev[category] }));
    if (!selectedCategories[category]) {
      setQuantities({ ...quantities, [category]: 1 });
    } else {
      const updatedQuantities = { ...quantities };
      delete updatedQuantities[category];
      setQuantities(updatedQuantities);
    }
  };


  const handleDonate = () => {
    Alert.alert('Donation Submitted', 'Thank you for your contribution!');
  };


  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradient}>
      <SafeAreaView style={styles.container}>
        <ScrollView style={styles.scrollView}>
      <Text style={styles.header}>Help Those in Need</Text>


      <Text style={styles.label}>Gender:</Text>
      <Picker selectedValue={gender} style={styles.picker} onValueChange={(itemValue) => setGender(itemValue)}>
        <Picker.Item label="Male" value="male" />
        <Picker.Item label="Female" value="female" />
      </Picker>


      <Text style={styles.label}>Select Season:</Text>
      {['Winter', 'Spring', 'Summer', 'Fall'].map((seasonOption) => (
        <View key={seasonOption} style={styles.radioContainer}>
          <Text style={styles.item}>{seasonOption}</Text>
          <input
            type="radio"
            value={seasonOption}
            checked={season === seasonOption}
            onChange={() => setSeason(seasonOption)}
          />
        </View>
      ))}


      <Text style={styles.label}>Clothing Categories:</Text>
      {Object.keys(clothingCategories).map((category) => (
        <View key={category} style={styles.checkboxContainer}>
          <Text style={styles.item}>{category}</Text>
          <input
            type="checkbox"
            checked={selectedCategories[category] || false}
            onChange={() => handleCategoryChange(category)}
          />
          {selectedCategories[category] && (
            <View>
              {clothingCategories[category].map((item) => (
                <Text key={item} style={styles.item}>
                  {item}
                </Text>
              ))}
              <TextInput
                style={styles.quantityInput}
                placeholder="Quantity (1-20)"
                placeholderTextColor="rgba(255, 255, 255, 0.7)"
                keyboardType="numeric"
                onChangeText={(value) => setQuantities({ ...quantities, [category]: value })}
              />
            </View>
          )}
        </View>
      ))}


      <Text style={styles.label}>Other (If any):</Text>
      <TextInput
        style={styles.input}
        value={otherType}
        onChangeText={setOtherType}
        placeholder="Enter clothing type"
        placeholderTextColor="rgba(255, 255, 255, 0.7)"
      />


      <Button title="Donate" onPress={handleDonate} />
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
};


const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  container: {
    flex: 1,
    padding: 20,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 20,
    color: 'white',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  label: {
    fontSize: 18,
    marginTop: 10,
    color: 'white',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  picker: {
    height: 50,
    width: '100%',
    color: 'white',
  },
  radioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  checkboxContainer: {
    marginVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  item: {
    paddingLeft: 10,
    color: 'white',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  quantityInput: {
    marginVertical: 5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    color: 'white',
  },
  input: {
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    color: 'white',
  },
});


export default HelpScreen;





