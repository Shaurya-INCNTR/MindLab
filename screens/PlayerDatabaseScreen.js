import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  Animated,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen light theme (elderly-friendly)
const BRAND_ORANGE = '#f58220';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7ac143';

const PlayerDatabaseScreen = ({ navigation }) => {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('player_name');
  const [sortOrder, setSortOrder] = useState('ASC');
  const [refreshing, setRefreshing] = useState(false);
  const [fetchingRatings, setFetchingRatings] = useState({});
  const [bulkRatingRefresh, setBulkRatingRefresh] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState({ current: 0, total: 0 });

  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [ageFilter, setAgeFilter] = useState('all');
  const [customMinAge, setCustomMinAge] = useState('');
  const [customMaxAge, setCustomMaxAge] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [customMinRating, setCustomMinRating] = useState('');
  const [customMaxRating, setCustomMaxRating] = useState('');

  // Add Player Modal States
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [fetchingRating, setFetchingRating] = useState(false);
  const [showDateOfBirthPicker, setShowDateOfBirthPicker] = useState(false);
  const [showExpirationPicker, setShowExpirationPicker] = useState(false);
  const [newPlayerData, setNewPlayerData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    uscfId: '',
    rating: '',
    dateOfBirth: null,
    uscfExpiration: null,
    address1: '',
    address2: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'USA',
  });

  // Animation ref for flashing effect on invalid USCF IDs
  const flashAnimation = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    fetchPlayers();
  }, [sortBy, sortOrder, ageFilter, customMinAge, customMaxAge, ratingFilter, customMinRating, customMaxRating]);

  useEffect(() => {
    // Start flashing animation for invalid USCF IDs and unavailable ratings
    const flashingLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flashAnimation, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(flashAnimation, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
      { iterations: -1 }
    );
    flashingLoop.start();

    return () => {
      flashingLoop.stop();
    };
  }, [flashAnimation]);

  // Helper function to check if USCF ID is invalid
  const isInvalidUSCFID = (uscfId) => {
    if (!uscfId || uscfId.trim() === '') return true;
    if (uscfId === '0' || uscfId === '00' || uscfId === '000' || uscfId === '0000' || uscfId === '00000' || uscfId === '000000') return true;
    if (/^0+$/.test(uscfId)) return true; // All zeros of any length
    return false;
  };

  // Function to fetch rating from US Chess Federation
  const fetchUSCFRating = async (uscfId) => {
    if (!uscfId || isInvalidUSCFID(uscfId)) {
      return null;
    }

    try {
      // First, get the initial form page
      const initialResponse = await fetch('https://www.uschess.org/msa/thin.php', {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1'
        }
      });

      if (!initialResponse.ok) {
        //console.log(`Failed to get initial form: ${initialResponse.status}`);
        return null;
      }

      // Now submit the lookup form with the USCF ID
      // Try different form submission approaches
      
      // Method 1: Try with 'mode=Lookup'
      const formData1 = new URLSearchParams();
      formData1.append('memid', uscfId);
      formData1.append('mode', 'Lookup');
      
      // console.log(`🔍 Attempting lookup for ${uscfId} with mode=Lookup`);
     // console.log(`📝 Form data: ${formData1.toString()}`);
      
      let response = await fetch('https://www.uschess.org/msa/thin.php', {
        method: 'POST',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          'Referer': 'https://www.uschess.org/msa/thin.php',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: formData1.toString()
      });
      
      let htmlData = await response.text();
     // console.log(`📋 Response from mode=Lookup contains data:`, htmlData.includes('value=\'15249281\'') || htmlData.includes(`value='${uscfId}'`));
      
      // If the first method doesn't work, try alternative approaches
      if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
        //console.log(`🔄 First method failed, trying alternative form submission...`);
        
        // Method 2: Try direct GET with parameters
        const getResponse = await fetch(`https://www.uschess.org/msa/thin.php?memid=${uscfId}&mode=Lookup`, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Connection': 'keep-alive'
          }
        });
        
        if (getResponse.ok) {
          const getHtmlData = await getResponse.text();
          //console.log(`📋 GET method contains data:`, getHtmlData.includes(`value='${uscfId}'`) || getHtmlData.includes(`value="${uscfId}"`));
          
          if (getHtmlData.includes(`value='${uscfId}'`) || getHtmlData.includes(`value="${uscfId}"`)) {
            response = getResponse;
            htmlData = getHtmlData;
            //console.log(`✅ GET method successful for ${uscfId}`);
          }
        }
      }
      
      // If still no luck, try without initial GET
      if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
        // console.log(`🔄 Trying direct POST without initial GET...`);
        
        const formData3 = new URLSearchParams();
        formData3.append('memid', uscfId);
        formData3.append('mode', 'Lookup');
        
        const directResponse = await fetch('https://www.uschess.org/msa/thin.php', {
          method: 'POST',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: formData3.toString()
        });
        
        if (directResponse.ok) {
          const directHtmlData = await directResponse.text();
          // console.log(`📋 Direct POST contains data:`, directHtmlData.includes(`value='${uscfId}'`) || directHtmlData.includes(`value="${uscfId}"`));
          
          if (directHtmlData.includes(`value='${uscfId}'`) || directHtmlData.includes(`value="${uscfId}"`)) {
            response = directResponse;
            htmlData = directHtmlData;
            // console.log(`✅ Direct POST successful for ${uscfId}`);
          }
        }
      }

      if (response.ok) {
        // console.log(`🎯 Final HTML data validation for ${uscfId}:`);
        // console.log(`   - Contains USCF ID: ${htmlData.includes(`value='${uscfId}'`) || htmlData.includes(`value="${uscfId}"`)}`);
        // console.log(`   - HTML snippet: ${htmlData.substring(0, 200)}...`);
        
        // Check if we got a successful lookup by verifying the USCF ID is populated
        if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
          // console.log(`❌ Form submission failed - USCF ID ${uscfId} not found in response`);
          return null;
        }
        
        // console.log(`✅ Successful lookup confirmed for ${uscfId}`);
        
        // console.log(`HTML snippet for ${uscfId}:`, htmlData.substring(0, 500));
        
        // Check if we got a successful lookup
        const hasData = htmlData.includes('value=\'') && !htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"]/) && htmlData.match(/name=['"]rating1['"][^>]*value=['"][^'"]+['"]/);
        
        if (!hasData) {
          if (htmlData.includes('not found') || htmlData.includes('invalid') || htmlData.includes('error')) {
            // console.log(`USCF ID ${uscfId} not found in database`);
            return null;
          }
          
          const emptyRating = htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"][^>]*>/i);
          if (emptyRating) {
            // console.log(`USCF ID ${uscfId} found but no rating available`);
            return null;
          }
        }
        
        // Enhanced parsing logic for Regular Rating
        // console.log(`Full HTML response for debugging USCF ID ${uscfId}:`, htmlData);
        
        // Method 1: Most specific - look for the exact "Reg. Rating" table row structure
        const regRatingMatch1 = htmlData.match(/<tr[^>]*>[\s\S]*?Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/tr>/i);
        
        // Method 2: Look for input with name="rating1" which should be Regular Rating
        const regRatingMatch2 = htmlData.match(/<input[^>]*name=['"]rating1['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 3: Look for table cell containing "Reg. Rating" and the next cell with input
        const regRatingMatch3 = htmlData.match(/<td[^>]*>\s*Reg\.\s*Rating\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
        
        // Method 4: Look for the label "Reg. Rating" followed by an input field
        const regRatingMatch4 = htmlData.match(/Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 5: Alternative pattern for form structure
        const regRatingMatch5 = htmlData.match(/<input[^>]*name=rating1[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 6: Look for "Regular Rating" (full text) pattern
        const regRatingMatch6 = htmlData.match(/Regular\s+Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Debug: Log all pattern matching results
        // console.log(`=== All Pattern Matching Results for ${uscfId} ===`);
        // console.log(`Method 1 result:`, regRatingMatch1 ? regRatingMatch1[1] : 'No match');
        // console.log(`Method 2 result:`, regRatingMatch2 ? regRatingMatch2[1] : 'No match');
        // console.log(`Method 3 result:`, regRatingMatch3 ? regRatingMatch3[1] : 'No match');
        // console.log(`Method 4 result:`, regRatingMatch4 ? regRatingMatch4[1] : 'No match');
        // console.log(`Method 5 result:`, regRatingMatch5 ? regRatingMatch5[1] : 'No match');
        // console.log(`Method 6 result:`, regRatingMatch6 ? regRatingMatch6[1] : 'No match');
        // console.log(`=== End Pattern Results ===`);
        
        // Try all methods in order of specificity and log which one matches
        let regRatingMatch = null;
        let matchMethod = '';
        
        if (regRatingMatch1 && regRatingMatch1[1]) {
          regRatingMatch = regRatingMatch1;
          matchMethod = 'Method 1: Table row structure';
        } else if (regRatingMatch2 && regRatingMatch2[1]) {
          regRatingMatch = regRatingMatch2;
          matchMethod = 'Method 2: name=rating1';
        } else if (regRatingMatch3 && regRatingMatch3[1]) {
          regRatingMatch = regRatingMatch3;
          matchMethod = 'Method 3: Table cell structure';
        } else if (regRatingMatch4 && regRatingMatch4[1]) {
          regRatingMatch = regRatingMatch4;
          matchMethod = 'Method 4: Label followed by input';
        } else if (regRatingMatch5 && regRatingMatch5[1]) {
          regRatingMatch = regRatingMatch5;
          matchMethod = 'Method 5: name=rating1 (no quotes)';
        } else if (regRatingMatch6 && regRatingMatch6[1]) {
          regRatingMatch = regRatingMatch6;
          matchMethod = 'Method 6: Regular Rating full text';
        }
        
        // console.log(`Primary matching method used for ${uscfId}: ${matchMethod}`);
        
        if (regRatingMatch && regRatingMatch[1] && regRatingMatch[1].trim() !== '') {
          const ratingValue = regRatingMatch[1].trim();
          // console.log(`USCF Rating found for ${uscfId}: "${ratingValue}" using ${matchMethod}`);
          
          // Extract rating date for additional context
          const ratingDateMatch = ratingValue.match(/(\d{4}-\d{2}-\d{2})/);
          const ratingDate = ratingDateMatch ? ratingDateMatch[1] : 'Unknown date';
          
          // Important Debug: Check if this is the known discrepancy case
          if (uscfId === '15249281') {
            // console.log(`⚠️  SPECIAL DEBUG for USCF ID 15249281:`);
            // console.log(`   App extracted: ${ratingValue}`);
            // console.log(`   Rating date: ${ratingDate}`);
            // console.log(`   Note: App uses current date, website may show different rating if using older supplement date`);
            // console.log(`   Rating changes over time - this explains potential discrepancies between website and app`);
          }
          
          // Extract only numeric rating, removing asterisks and date suffixes
          // Format is typically: "2469* 2025-06-01" or "2469 2025-06-01" or just "2469"
          const numericRatingMatch = ratingValue.match(/^(\d+)/);
          if (numericRatingMatch && numericRatingMatch[1]) {
            const rating = parseInt(numericRatingMatch[1]);
           // console.log(`Parsed USCF Rating for ${uscfId}: ${rating} (as of ${ratingDate})`);
            
            // Additional validation - ensure we got a reasonable rating (between 100-3000)
            if (rating >= 100 && rating <= 3000) {
              // Also extract USCF expiration date
              let expirationDate = null;
              
              const expPattern1 = htmlData.match(/<input[^>]*name=['"]exp['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern2 = htmlData.match(/<input[^>]*name=['"]expires['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern3 = htmlData.match(/Expires[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern4 = htmlData.match(/<td[^>]*>\s*Expires\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
              
              //console.log(`=== Expiration Date Pattern Results for ${uscfId} ===`);
              //console.log(`Pattern 1 (name=exp):`, expPattern1 ? expPattern1[1] : 'No match');
              //console.log(`Pattern 2 (name=expires):`, expPattern2 ? expPattern2[1] : 'No match');
             // console.log(`Pattern 3 (Expires label):`, expPattern3 ? expPattern3[1] : 'No match');
              //console.log(`Pattern 4 (Expires table cell):`, expPattern4 ? expPattern4[1] : 'No match');
              
              let expMatch = null;
              if (expPattern3 && expPattern3[1]) {
                expMatch = expPattern3[1];
              } else if (expPattern4 && expPattern4[1]) {
                expMatch = expPattern4[1];
              } else if (expPattern2 && expPattern2[1]) {
                expMatch = expPattern2[1];
              } else if (expPattern1 && expPattern1[1]) {
                expMatch = expPattern1[1];
              }
              
              if (expMatch && expMatch.trim() !== '') {
                try {
                  const expDateStr = expMatch.trim();
                  //console.log(`Parsing expiration date: "${expDateStr}"`);
                  
                  if (expDateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    // Format: YYYY-MM-DD
                    const parts = expDateStr.split('-');
                    expirationDate = new Date(parts[0], parts[1] - 1, parts[2]);
                  } else if (expDateStr.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
                    // Format: MM/DD/YYYY
                    const parts = expDateStr.split('/');
                    expirationDate = new Date(parts[2], parts[0] - 1, parts[1]);
                  } else if (expDateStr.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
                    // Format: M/D/YYYY or MM/D/YYYY
                    const parts = expDateStr.split('/');
                    expirationDate = new Date(parts[2], parts[0] - 1, parts[1]);
                  }
                  
                  if (expirationDate && !isNaN(expirationDate.getTime())) {
                    //console.log(`Valid expiration date found for ${uscfId}: ${expirationDate.toISOString()}`);
                  } else {
                    //console.log(`Could not parse expiration date: "${expDateStr}"`);
                    expirationDate = null;
                  }
                } catch (error) {
                  //console.log(`Error parsing expiration date "${expMatch}":`, error);
                  expirationDate = null;
                }
              } else {
               // console.log(`No expiration date found for ${uscfId}`);
              }
              
              return { rating, expirationDate };
            } else {
             // console.log(`Invalid rating range for ${uscfId}: ${rating}`);
              return null;
            }
          }
        }

        //console.log(`No rating found for USCF ID: ${uscfId} (player exists but unrated)`);
        
        return { rating: null, expirationDate: null };
      }
      
     // console.log(`HTTP error fetching USCF rating for ${uscfId}: ${response.status}`);
      return null;
    } catch (error) {
      console.error(`Error fetching USCF rating for ID ${uscfId}:`, error);
      return null;
    }
  };

  // Function to refresh USCF rating for a specific player
  const refreshPlayerUSCFRating = async (playerId, uscfId) => {
    if (!uscfId || isInvalidUSCFID(uscfId)) {
      Alert.alert('Invalid USCF ID', 'This player does not have a valid USCF ID to fetch rating from.');
      return;
    }

    setFetchingRatings(prev => ({ ...prev, [playerId]: true }));

    try {
      const uscfData = await fetchUSCFRating(uscfId);
      
      if (uscfData !== null) {
        // Extract rating and expiration date from the returned object
        const uscfRating = uscfData.rating;
        const expirationDate = uscfData.expirationDate;
        
        // Update the database with the new USCF rating
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout
        
        try {
          const updateResponse = await fetch(buildApiUrl(`players/${playerId}/update-rating`), {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              rating: uscfRating
            }),
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);

          if (updateResponse.ok) {
            const updateResult = await updateResponse.json();
            // console.log('Database update successful:', updateResult);
            
            // Update the specific player in the state
            setPlayers(prevPlayers => {
              return prevPlayers.map(player => {
                if (player.player_id === playerId) {
                  return {
                    ...player,
                    uscf_rating: uscfRating,
                    rating_source: 'USCF',
                    rating: uscfRating.toString() // Update rating with USCF rating
                  };
                }
                return player;
              });
            });

            // Show different messages based on whether rating changed
            const displayRating = uscfRating === "UNRATED" ? "UNRATED" : uscfRating;
            const oldDisplayRating = updateResult.old_rating === "UNRATED" ? "UNRATED" : updateResult.old_rating;
            const message = updateResult.rating_changed 
              ? `USCF rating updated: ${oldDisplayRating} → ${displayRating}\nDatabase has been updated successfully.`
              : `USCF rating confirmed: ${displayRating}\nRating was already up-to-date. Last refreshed: ${updateResult.updated_at}`;

            Alert.alert('Success', message, [{ text: 'OK' }]);
          } else {
            const errorResult = await updateResponse.json();
            console.error('Database update failed:', errorResult);
            
            // Still update the UI state even if database update fails
            setPlayers(prevPlayers => {
              return prevPlayers.map(player => {
                if (player.player_id === playerId) {
                  return {
                    ...player,
                    uscf_rating: uscfRating,
                    rating_source: 'USCF (Local)',
                    rating: uscfRating.toString()
                  };
                }
                return player;
              });
            });

            const displayRating = uscfRating === "UNRATED" ? "UNRATED" : uscfRating;
            Alert.alert('Partial Success', `USCF rating found: ${displayRating}\nHowever, failed to update database: ${errorResult.error || 'Unknown error'}`, [{ text: 'OK' }]);
          }
        } catch (fetchError) {
          clearTimeout(timeoutId);
          console.error('Network error during rating update:', fetchError);
          
          // Still update the UI state even if network fails
          setPlayers(prevPlayers => {
            return prevPlayers.map(player => {
              if (player.player_id === playerId) {
                return {
                  ...player,
                  uscf_rating: uscfRating,
                  rating_source: 'USCF (Local)',
                  rating: uscfRating.toString()
                };
              }
              return player;
            });
          });

          const displayRating = uscfRating === "UNRATED" ? "UNRATED" : uscfRating;
          const errorMessage = fetchError.name === 'AbortError' 
            ? 'Network timeout - rating found but database update timed out'
            : 'Network error - rating found but database update failed';
          
          Alert.alert('Partial Success', `USCF rating found: ${displayRating}\n${errorMessage}`, [{ text: 'OK' }]);
        }
      } else {
        Alert.alert('Error', 'Failed to fetch USCF rating. Please check the USCF ID and try again.', [{ text: 'OK' }]);
      }
    } catch (error) {
      console.error(`Failed to fetch USCF rating for player ${playerId}:`, error);
      Alert.alert('Error', 'Failed to fetch USCF rating. Please try again.', [{ text: 'OK' }]);
    } finally {
      setFetchingRatings(prev => ({ ...prev, [playerId]: false }));
    }
  };

  const handleBulkRatingRefresh = async () => {
    // Show confirmation alert
    Alert.alert(
      'Refresh All USCF Ratings',
      'This is a time-consuming task that will refresh USCF ratings for all players. It may take several minutes to complete.\n\nAre you sure you want to continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'OK', 
          onPress: () => showUSCFValidationAlert(),
          style: 'default'
        }
      ]
    );
  };

  const showUSCFValidationAlert = () => {
    Alert.alert(
      'USCF Rating Refresh',
      'Only players with valid USCF IDs will have their ratings refreshed. Players without USCF IDs or with invalid IDs will be skipped.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Continue', 
          onPress: () => startBulkRatingRefresh(),
          style: 'default'
        }
      ]
    );
  };

  const startBulkRatingRefresh = async () => {
    try {
      setBulkRatingRefresh(true);
      
      // Get all players with valid USCF IDs
      const playersWithUSCF = players.filter(player => 
        player.uscf_id && 
        !isInvalidUSCFID(player.uscf_id)
      );
      
      if (playersWithUSCF.length === 0) {
        Alert.alert('No Players', 'No players found with valid USCF IDs to refresh.', [{ text: 'OK' }]);
        setBulkRatingRefresh(false);
        return;
      }

      setRefreshProgress({ current: 0, total: playersWithUSCF.length });
      
      // Process players in batches of 10
      const batchSize = 10;
      const batches = [];
      for (let i = 0; i < playersWithUSCF.length; i += batchSize) {
        batches.push(playersWithUSCF.slice(i, i + batchSize));
      }

      let processedCount = 0;
      
      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        
        // Process current batch in parallel
        const batchPromises = batch.map(async (player) => {
          try {
            // Fetch USCF rating
            const uscfData = await fetchUSCFRating(player.uscf_id);
            
            if (uscfData && uscfData.rating) {
              // Extract just the rating value for API call
              const ratingValue = uscfData.rating;
              
              // Update rating using existing API
              const response = await fetch(buildApiUrl(`players/${player.player_id}/update-rating`), {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ rating: ratingValue }),
              });

              if (response.ok) {
                // Update local state
                setPlayers(prevPlayers => {
                  return prevPlayers.map(p => {
                    if (p.player_id === player.player_id) {
                      return {
                        ...p,
                        uscf_rating: ratingValue,
                        rating_source: 'USCF',
                        rating: ratingValue.toString()
                      };
                    }
                    return p;
                  });
                });
              }
            }
            
            processedCount++;
            setRefreshProgress({ current: processedCount, total: playersWithUSCF.length });
            
          } catch (error) {
            console.error(`Error refreshing rating for player ${player.player_id}:`, error);
            processedCount++;
            setRefreshProgress({ current: processedCount, total: playersWithUSCF.length });
          }
        });

        // Wait for current batch to complete
        await Promise.all(batchPromises);
        
        // Pause for 2 seconds between batches (except for the last batch)
        if (batchIndex < batches.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      Alert.alert(
        'Refresh Complete', 
        `Successfully processed ${playersWithUSCF.length} players with USCF IDs.`,
        [{ text: 'OK' }]
      );
      
    } catch (error) {
      console.error('Bulk rating refresh error:', error);
      Alert.alert('Error', 'Failed to complete bulk rating refresh. Please try again.', [{ text: 'OK' }]);
    } finally {
      setBulkRatingRefresh(false);
      setRefreshProgress({ current: 0, total: 0 });
    }
  };

  const fetchPlayers = async (search = searchText) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      params.append('sort_by', sortBy);
      params.append('sort_order', sortOrder);

      // Add age filter parameters
      if (ageFilter !== 'all') {
        if (ageFilter === 'custom') {
          if (customMinAge) params.append('min_age', customMinAge);
          if (customMaxAge) params.append('max_age', customMaxAge);
        } else {
          // Predefined age ranges
          const ageRanges = {
            'youth': { min: 0, max: 17 },
            'adult': { min: 18, max: 64 },
            'senior': { min: 65, max: null },
            '5-8': { min: 5, max: 8 },
            '9-12': { min: 9, max: 12 },
            '13-17': { min: 13, max: 17 },
            '18-35': { min: 18, max: 35 },
            '36-50': { min: 36, max: 50 },
            '51+': { min: 51, max: null }
          };
          
          if (ageRanges[ageFilter]) {
            params.append('min_age', ageRanges[ageFilter].min);
            if (ageRanges[ageFilter].max) {
              params.append('max_age', ageRanges[ageFilter].max);
            }
          }
        }
      }

      // Add rating filter parameters
      if (ratingFilter !== 'all') {
        if (ratingFilter === 'custom') {
          if (customMinRating) params.append('min_rating', customMinRating);
          if (customMaxRating) params.append('max_rating', customMaxRating);
        } else {
          // Predefined rating ranges
          const ratingRanges = {
            'unrated': { min: 0, max: 0 },
            'beginner': { min: 1, max: 799 },
            'class-d': { min: 800, max: 999 },
            'class-c': { min: 1000, max: 1199 },
            'class-b': { min: 1200, max: 1399 },
            'class-a': { min: 1400, max: 1599 },
            'expert': { min: 1600, max: 1999 },
            'master': { min: 2000, max: 2199 },
            'senior-master': { min: 2200, max: 2399 },
            'gm-level': { min: 2400, max: null }
          };
          
          if (ratingRanges[ratingFilter]) {
            params.append('min_rating', ratingRanges[ratingFilter].min);
            if (ratingRanges[ratingFilter].max) {
              params.append('max_rating', ratingRanges[ratingFilter].max);
            }
          }
        }
      }

      //console.log('Fetching players with params:', params.toString());
      const response = await fetch(buildApiUrl(`players?${params.toString()}`));
      const data = await response.json();
      
      if (response.ok) {
        setPlayers(data.players || []);
       // console.log(`Fetched ${data.players?.length || 0} players with filters`);
      } else {
        Alert.alert('Error', data.error || 'Failed to fetch players');
      }
    } catch (error) {
      console.error('Error fetching players:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSearch = () => {
    fetchPlayers(searchText);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchPlayers();
  };

  const clearAllFilters = () => {
    setAgeFilter('all');
    setCustomMinAge('');
    setCustomMaxAge('');
    setRatingFilter('all');
    setCustomMinRating('');
    setCustomMaxRating('');
    setShowFilters(false);
  };

  const applyCustomAgeFilter = () => {
    if (customMinAge || customMaxAge) {
      setAgeFilter('custom');
    }
  };

  const applyCustomRatingFilter = () => {
    if (customMinRating || customMaxRating) {
      setRatingFilter('custom');
    }
  };

  const changeSortBy = (newSortBy) => {
    if (sortBy === newSortBy) {
      setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC');
    } else {
      setSortBy(newSortBy);
      setSortOrder('DESC');
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const calculateAge = (birthDate) => {
    if (!birthDate) return 'N/A';
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return 'swap-vertical';
    return sortOrder === 'ASC' ? 'chevron-up' : 'chevron-down';
  };

  // Add Player functionality
  const handleAddPlayer = async () => {
    // Validate required fields
    if (!newPlayerData.firstName || !newPlayerData.lastName || !newPlayerData.email) {
      Alert.alert('Error', 'Please fill out all required fields: First Name, Last Name, and Email');
      return;
    }

    //('🔍 Form validation passed. Player data before submission:');
    //console.log('firstName:', `"${newPlayerData.firstName}"`);
   // console.log('lastName:', `"${newPlayerData.lastName}"`);
   // console.log('email:', `"${newPlayerData.email}"`);

    setAddingPlayer(true);
    try {
      // Prepare player data
      const playerData = {
        player_name: `${newPlayerData.firstName} ${newPlayerData.lastName}`.trim(),
        first_name: newPlayerData.firstName,
        last_name: newPlayerData.lastName,
        email: newPlayerData.email,
        phone: newPlayerData.phone,
        uscf_id: newPlayerData.uscfId,
        rating: newPlayerData.rating || null,
        date_of_birth: newPlayerData.dateOfBirth ? newPlayerData.dateOfBirth.toISOString().split('T')[0] : null,
        uscf_expiration: newPlayerData.uscfExpiration ? newPlayerData.uscfExpiration.toISOString().split('T')[0] : null,
        address1: newPlayerData.address1,
        address2: newPlayerData.address2,
        city: newPlayerData.city,
        state: newPlayerData.state,
        zip_code: newPlayerData.zipCode,
        country: newPlayerData.country,
      };

     // console.log('📤 Sending player data to backend:', JSON.stringify(playerData, null, 2));

      const createPlayerResponse = await fetch(buildApiUrl('/players'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(playerData),
      });

      if (createPlayerResponse.ok) {
        const newPlayer = await createPlayerResponse.json();
        Alert.alert(
          'Player Added Successfully!', 
          `${newPlayerData.firstName} ${newPlayerData.lastName} has been added to the database.`,
          [
            {
              text: 'OK',
              onPress: () => {
                // Reset form
                setNewPlayerData({
                  firstName: '',
                  lastName: '',
                  email: '',
                  phone: '',
                  uscfId: '',
                  rating: '',
                  dateOfBirth: null,
                  uscfExpiration: null,
                  address1: '',
                  address2: '',
                  city: '',
                  state: '',
                  zipCode: '',
                  country: 'USA',
                });
                setShowAddPlayerModal(false);
                // Refresh the player list
                fetchPlayers();
              }
            }
          ]
        );
      } else {
        const errorData = await createPlayerResponse.json();
        Alert.alert('Error', errorData.error || 'Failed to add player');
      }
    } catch (error) {
      console.error('Error adding player:', error);
      Alert.alert('Error', 'Failed to add player. Please try again.');
    } finally {
      setAddingPlayer(false);
    }
  };

  const renderPlayer = ({ item }) => {
    const hasInvalidUSCF = isInvalidUSCFID(item.uscf_id);
    const isLoadingRating = fetchingRatings[item.player_id];

    return (
      <TouchableOpacity 
        style={styles.playerCard}
        onPress={() => navigation.navigate('PlayerDetail', { playerId: item.player_id })}
        activeOpacity={0.7}
      >
        <View style={styles.playerHeader}>
          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>
              {item.player_name}
            </Text>
          </View>
          
          {/* Rating Section with Refresh Icon */}
          <View style={styles.ratingSection}>
            <View style={[
              styles.ratingBadge, 
              !item.rating && styles.unratedBadge,
              item.uscf_rating && styles.uscfRatingBadge
            ]}>
              <Text style={styles.ratingText}>
                {typeof item.uscf_rating === 'object' ? item.uscf_rating?.rating : (item.uscf_rating || item.rating || 'Unrated')}
              </Text>
              {(item.uscf_rating && (typeof item.uscf_rating !== 'object' || item.uscf_rating?.rating)) && (
                <Text style={styles.ratingSourceText}>USCF</Text>
              )}
            </View>
            
            {/* Refresh Icon - only show if player has USCF ID */}
            {item.uscf_id && !hasInvalidUSCF && (
              <TouchableOpacity
                style={styles.refreshRatingButton}
                onPress={() => refreshPlayerUSCFRating(item.player_id, item.uscf_id)}
                disabled={isLoadingRating}
              >
                {isLoadingRating ? (
                  <ActivityIndicator size="small" color={ACCENT_CYAN} />
                ) : (
                  <Ionicons name="refresh" size={16} color={ACCENT_CYAN} />
                )}
              </TouchableOpacity>
            )}
          </View>
          
          <Ionicons name="chevron-forward" size={20} color="#ccc" style={styles.chevronIcon} />
        </View>
        
        <View style={styles.playerDetails}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar" size={16} color="#cbd5e1" />
            <Text style={styles.detailText}>
              Born: {formatDate(item.date_of_birth)} (Age: {calculateAge(item.date_of_birth)})
            </Text>
          </View>
          
          <View style={styles.detailRow}>
            <Ionicons name="mail" size={16} color="#cbd5e1" />
            <Text style={styles.detailText}>{item.email}</Text>
          </View>
          
          {/* USCF ID Row */}
          <View style={styles.detailRow}>
            <Ionicons name="card" size={16} color="#cbd5e1" />
            <Animated.Text 
              style={[
                styles.detailText, 
                hasInvalidUSCF && {
                  color: '#dc3545',
                  opacity: flashAnimation,
                  fontWeight: 'bold'
                }
              ]}
            >
              USCF ID: {hasInvalidUSCF ? 'Missing' : (item.uscf_id || 'N/A')}
            </Animated.Text>
          </View>
          
          <View style={styles.detailRow}>
            <Ionicons name="person-add" size={16} color="#cbd5e1" />
            <Text style={styles.detailText}>
              Joined: {formatDate(item.created_date)}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Player Database</Text>
          <TouchableOpacity onPress={handleRefresh} style={styles.refreshButton}>
            <Ionicons name="refresh" size={24} color="#0f172a" />
          </TouchableOpacity>
        </View>

      {/* Search Section */}
      <View style={styles.searchSection}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#cbd5e1" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search players by name..."
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={() => { setSearchText(''); fetchPlayers(''); }}>
              <Ionicons name="close-circle" size={20} color="#cbd5e1" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
          <Text style={styles.searchButtonText}>Search</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Section */}
      <View style={styles.filterSection}>
        <View style={styles.filterHeader}>
          <Text style={styles.filterTitle}>Filters</Text>
          <View style={styles.filterButtons}>
            <TouchableOpacity
              style={styles.toggleFilterButton}
              onPress={() => setShowFilters(!showFilters)}
            >
              <Ionicons 
                name={showFilters ? "chevron-up" : "chevron-down"} 
                size={20} 
                color="#666" 
              />
            </TouchableOpacity>
            {(ageFilter !== 'all' || ratingFilter !== 'all') && (
              <TouchableOpacity
                style={styles.clearFiltersButton}
                onPress={clearAllFilters}
              >
                <Ionicons name="close-circle" size={16} color="#ff6b6b" />
                <Text style={styles.clearFiltersText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {showFilters && (
          <View style={styles.filterContent}>
            {/* Age Filter */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>Age Range</Text>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                style={styles.filterChipsContainer}
              >
                {['all', 'youth', '5-8', '9-12', '13-17', '18-35', '36-50', '51+', 'custom'].map((filter) => (
                  <TouchableOpacity
                    key={filter}
                    style={[
                      styles.filterChip,
                      ageFilter === filter && styles.activeFilterChip
                    ]}
                    onPress={() => setAgeFilter(filter)}
                  >
                    <Text style={[
                      styles.filterChipText,
                      ageFilter === filter && styles.activeFilterChipText
                    ]}>
                      {filter === 'all' ? 'All Ages' : 
                       filter === 'youth' ? 'Youth (0-17)' : 
                       filter === 'custom' ? 'Custom' : 
                       filter.includes('+') ? `${filter.replace('+', '')}+` : 
                       `${filter} years`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {ageFilter === 'custom' && (
                <View style={styles.customRangeContainer}>
                  <View style={styles.rangeInputGroup}>
                    <Text style={styles.rangeInputLabel}>Min Age:</Text>
                    <TextInput
                      style={styles.rangeInput}
                      value={customMinAge}
                      onChangeText={setCustomMinAge}
                      placeholder="0"
                      keyboardType="numeric"
                      maxLength={3}
                    />
                  </View>
                  <View style={styles.rangeInputGroup}>
                    <Text style={styles.rangeInputLabel}>Max Age:</Text>
                    <TextInput
                      style={styles.rangeInput}
                      value={customMaxAge}
                      onChangeText={setCustomMaxAge}
                      placeholder="99"
                      keyboardType="numeric"
                      maxLength={3}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.applyButton}
                    onPress={applyCustomAgeFilter}
                  >
                    <Text style={styles.applyButtonText}>Apply</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Rating Filter */}
            <View style={styles.filterGroup}>
              <Text style={styles.filterGroupTitle}>Rating Range</Text>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                style={styles.filterChipsContainer}
              >
                {['all', 'unrated', 'beginner', 'class-d', 'class-c', 'class-b', 'class-a', 'expert', 'master', 'gm-level', 'custom'].map((filter) => (
                  <TouchableOpacity
                    key={filter}
                    style={[
                      styles.filterChip,
                      ratingFilter === filter && styles.activeFilterChip
                    ]}
                    onPress={() => setRatingFilter(filter)}
                  >
                    <Text style={[
                      styles.filterChipText,
                      ratingFilter === filter && styles.activeFilterChipText
                    ]}>
                      {filter === 'all' ? 'All Ratings' : 
                       filter === 'unrated' ? 'Unrated' : 
                       filter === 'beginner' ? 'Beginner (1-799)' : 
                       filter === 'class-d' ? 'Class D (800-999)' : 
                       filter === 'class-c' ? 'Class C (1000-1199)' : 
                       filter === 'class-b' ? 'Class B (1200-1399)' : 
                       filter === 'class-a' ? 'Class A (1400-1599)' : 
                       filter === 'expert' ? 'Expert (1600-1999)' : 
                       filter === 'master' ? 'Master (2000-2199)' : 
                       filter === 'gm-level' ? 'GM Level (2400+)' : 
                       'Custom'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {ratingFilter === 'custom' && (
                <View style={styles.customRangeContainer}>
                  <View style={styles.rangeInputGroup}>
                    <Text style={styles.rangeInputLabel}>Min Rating:</Text>
                    <TextInput
                      style={styles.rangeInput}
                      value={customMinRating}
                      onChangeText={setCustomMinRating}
                      placeholder="0"
                      keyboardType="numeric"
                      maxLength={4}
                    />
                  </View>
                  <View style={styles.rangeInputGroup}>
                    <Text style={styles.rangeInputLabel}>Max Rating:</Text>
                    <TextInput
                      style={styles.rangeInput}
                      value={customMaxRating}
                      onChangeText={setCustomMaxRating}
                      placeholder="3000"
                      keyboardType="numeric"
                      maxLength={4}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.applyButton}
                    onPress={applyCustomRatingFilter}
                  >
                    <Text style={styles.applyButtonText}>Apply</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Add Player and Bulk Rating Refresh Buttons */}
      <View style={styles.addPlayerSection}>
        <TouchableOpacity 
          style={styles.addPlayerButton} 
          onPress={() => setShowAddPlayerModal(true)}
        >
          <Ionicons name="person-add" size={20} color="rgba(122, 193, 67, 1)" />
          <Text style={styles.addPlayerButtonText}>Add Player</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.bulkRefreshButton, bulkRatingRefresh && styles.disabledButton]} 
          onPress={handleBulkRatingRefresh}
          disabled={bulkRatingRefresh}
        >
          {bulkRatingRefresh ? (
            <ActivityIndicator size="small" color="rgba(108, 92, 231, 1)" />
          ) : (
            <Ionicons name="sync" size={20} color="rgba(108, 92, 231, 1)" />
          )}
          <Text style={styles.bulkRefreshButtonText}>
            {bulkRatingRefresh ? 'Refreshing...' : 'Refresh All Ratings'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Progress Indicator for Bulk Rating Refresh */}
      {bulkRatingRefresh && refreshProgress.total > 0 && (
        <View style={styles.progressContainer}>
          <Text style={styles.progressText}>
            Refreshing USCF Ratings: {refreshProgress.current} / {refreshProgress.total}
          </Text>
          <View style={styles.progressBar}>
            <View 
              style={[
                styles.progressFill, 
                { width: `${(refreshProgress.current / refreshProgress.total) * 100}%` }
              ]} 
            />
          </View>
        </View>
      )}

      {/* Sort Options */}
      <View style={styles.sortSection}>
        <Text style={styles.sortLabel}>Sort by:</Text>
        <TouchableOpacity 
          style={[styles.sortButton, sortBy === 'rating' && styles.activeSortButton]} 
          onPress={() => changeSortBy('rating')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'rating' && styles.activeSortText]}>
            Rating
          </Text>
          <Ionicons name={getSortIcon('rating')} size={16} color={sortBy === 'rating' ? '#fff' : '#666'} />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.sortButton, sortBy === 'date_of_birth' && styles.activeSortButton]} 
          onPress={() => changeSortBy('date_of_birth')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'date_of_birth' && styles.activeSortText]}>
            Birth Date
          </Text>
          <Ionicons name={getSortIcon('date_of_birth')} size={16} color={sortBy === 'date_of_birth' ? '#fff' : '#666'} />
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.sortButton, sortBy === 'age' && styles.activeSortButton]} 
          onPress={() => changeSortBy('age')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'age' && styles.activeSortText]}>
            Age
          </Text>
          <Ionicons name={getSortIcon('age')} size={16} color={sortBy === 'age' ? '#fff' : '#666'} />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.sortButton, sortBy === 'player_name' && styles.activeSortButton]} 
          onPress={() => changeSortBy('player_name')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'player_name' && styles.activeSortText]}>
            Name
          </Text>
          <Ionicons name={getSortIcon('player_name')} size={16} color={sortBy === 'player_name' ? '#fff' : '#666'} />
        </TouchableOpacity>
      </View>

      {/* Results Count */}
      <View style={styles.resultsSection}>
        <Text style={styles.resultsText}>
          {loading ? 'Loading...' : `${players.length} player${players.length !== 1 ? 's' : ''} found`}
        </Text>
      </View>

      {/* Players List */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading players...</Text>
        </View>
      ) : (
        <FlatList
          data={players}
          renderItem={renderPlayer}
          keyExtractor={(item) => item.player_id || item.id}
          style={styles.playersList}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No players found</Text>
              <Text style={styles.emptySubText}>
                {searchText ? 'Try adjusting your search criteria' : 'No players in the database yet'}
              </Text>
            </View>
          }
        />
      )}

      {/* Add Player Modal */}
      <Modal
        visible={showAddPlayerModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAddPlayerModal(false)}
      >
        <KeyboardAvoidingView 
          style={styles.modalContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <SafeAreaView style={styles.modalContent}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <TouchableOpacity 
                onPress={() => setShowAddPlayerModal(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={28} color="#666" />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Add New Player</Text>
              <View style={styles.modalHeaderSpacer} />
            </View>

            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              {/* Personal Information */}
              <View style={styles.formSection}>
                <Text style={styles.sectionTitle}>Personal Information</Text>
                
                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>First Name *</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.firstName}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, firstName: value}))}
                      placeholder="Enter first name"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>Last Name *</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.lastName}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, lastName: value}))}
                      placeholder="Enter last name"
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Email Address *</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={newPlayerData.email}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, email: value}))}
                    placeholder="Enter email address"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Phone Number</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={newPlayerData.phone}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, phone: value}))}
                    placeholder="Enter phone number"
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>Date of Birth</Text>
                    <TouchableOpacity
                      style={styles.modalInput}
                      onPress={() => setShowDateOfBirthPicker(true)}
                    >
                      <Text style={styles.dateText}>
                        {newPlayerData.dateOfBirth ? newPlayerData.dateOfBirth.toLocaleDateString() : 'Select Date of Birth'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>USCF ID</Text>
                    <TextInput
                      style={[styles.modalInput, fetchingRating && styles.inputDisabled]}
                      value={newPlayerData.uscfId}
                      onChangeText={async (value) => {
                        setNewPlayerData(prev => ({...prev, uscfId: value}));
                        
                        if (value.length >= 8 && !isInvalidUSCFID(value)) {
                          setFetchingRating(true);
                          try {
                            const uscfData = await fetchUSCFRating(value);
                            if (uscfData) {
                              const rating = uscfData.rating ? uscfData.rating.toString() : "UNRATED";
                              setNewPlayerData(prev => ({
                                ...prev, 
                                rating: rating,
                                uscfExpiration: (uscfData.rating && uscfData.expirationDate) ? uscfData.expirationDate : null
                              }));
                            } else {
                              // If no data found, set as UNRATED and clear expiration
                              setNewPlayerData(prev => ({...prev, rating: "UNRATED", uscfExpiration: null}));
                            }
                          } catch (error) {
                            console.error('Error fetching USCF rating:', error);
                            setNewPlayerData(prev => ({...prev, rating: "UNRATED", uscfExpiration: null}));
                          } finally {
                            setFetchingRating(false);
                          }
                        } else if (value.length < 8) {
                          // Clear rating and expiration if USCF ID is too short
                          setNewPlayerData(prev => ({...prev, rating: '', uscfExpiration: null}));
                        }
                      }}
                      placeholder="Enter USCF ID"
                      keyboardType="numeric"
                      editable={!fetchingRating}
                    />
                    {fetchingRating && (
                      <View style={styles.fetchingIndicator}>
                        <ActivityIndicator size="small" color={ACCENT_CYAN} />
                        <Text style={styles.fetchingText}>Fetching rating...</Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Chess Rating</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={newPlayerData.rating}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, rating: value}))}
                    placeholder="Rating (will be auto-filled from USCF ID)"
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>USCF Expiration Date</Text>
                  <TouchableOpacity
                    style={styles.modalInput}
                    onPress={() => setShowExpirationPicker(true)}
                  >
                    <Text style={styles.dateText}>
                      {newPlayerData.uscfExpiration ? newPlayerData.uscfExpiration.toLocaleDateString() : 'Select Expiration Date (if rated)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Address Information */}
              <View style={styles.formSection}>
                <Text style={styles.sectionTitle}>Address Information</Text>
                
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Street Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={newPlayerData.address1}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, address1: value}))}
                    placeholder="Enter street address"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Address Line 2</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={newPlayerData.address2}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, address2: value}))}
                    placeholder="Apartment, suite, etc. (optional)"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>City</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.city}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, city: value}))}
                      placeholder="Enter city"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>State</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.state}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, state: value}))}
                      placeholder="Enter state"
                    />
                  </View>
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>ZIP Code</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.zipCode}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, zipCode: value}))}
                      placeholder="Enter ZIP code"
                      keyboardType="numeric"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.inputLabel}>Country</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={newPlayerData.country}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, country: value}))}
                      placeholder="Enter country"
                    />
                  </View>
                </View>
              </View>

              {/* Submit Button */}
              <TouchableOpacity 
                style={[styles.submitButton, addingPlayer && styles.submitButtonDisabled]}
                onPress={handleAddPlayer}
                disabled={addingPlayer}
              >
                {addingPlayer ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="person-add" size={20} color="#fff" />
                    <Text style={styles.submitButtonText}>Add Player</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>

        {/* Date Pickers */}
        {showDateOfBirthPicker && (
          <DateTimePicker
            value={newPlayerData.dateOfBirth || new Date()}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
              setShowDateOfBirthPicker(false);
              if (selectedDate) {
                setNewPlayerData(prev => ({...prev, dateOfBirth: selectedDate}));
              }
            }}
          />
        )}
        
        {showExpirationPicker && (
          <DateTimePicker
            value={newPlayerData.uscfExpiration || new Date()}
            mode="date"
            display="default"
            onChange={(event, selectedDate) => {
              setShowExpirationPicker(false);
              if (selectedDate) {
                setNewPlayerData(prev => ({...prev, uscfExpiration: selectedDate}));
              }
            }}
          />
        )}
      </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  refreshButton: {
    padding: 5,
  },
  searchSection: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#0f172a',
    fontWeight: '500',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  searchButton: {
    backgroundColor: 'rgba(245, 130, 32, 0.8)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    borderColor: '#cc7843',
  },
  searchButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sortSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  sortLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 12,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    textShadowColor: 'rgba(0,0,0,0.05)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginRight: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  activeSortButton: {
    backgroundColor: ACCENT_CYAN,
    borderColor: '#cc7843',
    elevation: 4,
    shadowColor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  sortButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
    marginRight: 4,
  },
  activeSortText: {
    color: '#fff',
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  resultsSection: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  resultsText: {
    fontSize: 14,
    color: '#1e293b',
    fontWeight: '600',
    textShadowColor: 'rgba(255,255,255,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '600',
    textShadowColor: 'rgba(255,255,255,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  playersList: {
    flex: 1,
  },
  playerCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    marginHorizontal: 16,
    marginVertical: 6,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  playerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    marginBottom: 4,
  },
  playerEmail: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ratingSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ratingBadge: {
    backgroundColor: 'rgba(122, 193, 67, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  uscfRatingBadge: {
    backgroundColor: 'rgba(40, 167, 69, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
  },
  unratedBadge: {
    backgroundColor: 'rgba(220, 53, 69, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
    borderColor: '#c82333',
  },
  ratingText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ratingSourceText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  refreshRatingButton: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 28,
    minHeight: 28,
    elevation: 2,
    shadowColor: ACCENT_CYAN,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  chevronIcon: {
    marginLeft: 8,
  },
  playerDetails: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#1e293b',
    marginLeft: 8,
    flex: 1,
    fontWeight: '500',
    textShadowColor: 'rgba(255,255,255,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginTop: 16,
    marginBottom: 8,
    textShadowColor: 'rgba(255,255,255,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptySubText: {
    fontSize: 14,
    color: 'rgba(248, 250, 252, 0.8)',
    textAlign: 'center',
    paddingHorizontal: 40,
    fontWeight: '500',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  // Add Player Section Styles
  addPlayerSection: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    flexDirection: 'row',
    gap: 10,
  },
  addPlayerButton: {
    backgroundColor: 'rgba(122, 193, 67, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(122, 193, 67, 0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
    flex: 1,
  },
  addPlayerButtonText: {
    color: 'rgba(122, 193, 67, 1)',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
    textShadowColor: 'rgba(0,0,0,0.1)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  bulkRefreshButton: {
    backgroundColor: 'rgba(108, 92, 231, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(108, 92, 231, 0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
    flex: 1,
  },
  bulkRefreshButtonText: {
    color: 'rgba(108, 92, 231, 1)',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
    textShadowColor: 'rgba(0,0,0,0.1)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  disabledButton: {
    backgroundColor: '#b2bec3',
    opacity: 0.7,
  },
  progressContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  progressText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#495057',
    marginBottom: 8,
    textAlign: 'center',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#e9ecef',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: ACCENT_CYAN,
    borderRadius: 3,
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(255, 230, 204, 0.95)',
  },
  modalContent: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  modalCloseButton: {
    padding: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#fff',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    flex: 1,
    textAlign: 'center',
  },
  modalHeaderSpacer: {
    width: 38,
  },
  modalScrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  formSection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  inputHalf: {
    flex: 0.48,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: '#fff',
    minHeight: 48,
  },
  inputDisabled: {
    backgroundColor: '#f5f5f5',
    color: '#999',
  },
  fetchingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  fetchingText: {
    fontSize: 12,
    color: ACCENT_CYAN,
    marginLeft: 6,
    fontWeight: '500',
  },
  dateText: {
    fontSize: 16,
    color: '#333',
    paddingVertical: 4,
  },
  submitButton: {
    backgroundColor: BRAND_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginVertical: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0.1,
    elevation: 2,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginLeft: 8,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  
  // Filter Styles
  filterSection: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    marginHorizontal: 15,
    marginVertical: 10,
    borderRadius: 12,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  filterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  filterTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  filterButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toggleFilterButton: {
    padding: 5,
    marginLeft: 10,
  },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#ffe6e6',
  },
  clearFiltersText: {
    fontSize: 12,
    color: '#ff6b6b',
    marginLeft: 4,
    fontWeight: '600',
  },
  filterContent: {
    marginTop: 15,
  },
  filterGroup: {
    marginBottom: 15,
  },
  filterGroupTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 8,
  },
  filterChipsContainer: {
    marginBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  activeFilterChip: {
    backgroundColor: ACCENT_CYAN,
    borderColor: ACCENT_CYAN,
  },
  filterChipText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  activeFilterChipText: {
    color: '#fff',
    fontWeight: '600',
  },
  customRangeContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  rangeInputGroup: {
    flex: 1,
    marginRight: 10,
  },
  rangeInputLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
    fontWeight: '500',
  },
  rangeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#333',
    backgroundColor: '#fff',
  },
  applyButton: {
    backgroundColor: BRAND_GREEN,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginLeft: 5,
  },
  applyButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});

export default PlayerDatabaseScreen;
