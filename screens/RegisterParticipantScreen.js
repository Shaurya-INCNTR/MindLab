import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  FlatList,
  Animated,
  StatusBar,
  Modal,
  Clipboard,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';

const SHIRT_SIZES = [
  'Kid-Small',
  'Kid-Medium', 
  'Kid-Large',
  'Adult:X-Small',
  'Adult:Small',
  'Adult:Medium',
  'Adult:Large',
  'Adult:X-Large',
  'Adult:XX-Large'
];

const RegisterParticipantScreen = ({ route, navigation }) => {
  const { tournament, tournamentId } = route.params;
  
  // Animation states
  const [fadeAnim] = useState(new Animated.Value(0));
  const [scaleAnim] = useState(new Animated.Value(0.8));
  const [isRegistrationDay, setIsRegistrationDay] = useState(false);
  
  // Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [showNewPlayerForm, setShowNewPlayerForm] = useState(false);
  
  // Registration states
  const [registeringPlayer, setRegisteringPlayer] = useState(false);
  
  // Compute applicable fee from pricing tiers (or flat entry fee)
  const computeApplicableFee = () => {
    const tiers = tournament?.pricing_tiers;
    const startDate = tournament?.START_DATE || tournament?.start_date;
    if (Array.isArray(tiers) && tiers.length > 0 && startDate) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const [y, m, d] = startDate.split('-').map(Number);
      const daysUntil = Math.floor((new Date(y, m - 1, d) - today) / 86400000);
      const sorted = [...tiers].sort((a, b) => b.days_before - a.days_before);
      const match = sorted.find(t => daysUntil >= Number(t.days_before));
      const tier = match || sorted[sorted.length - 1];
      return { fee: Number(tier.fee), label: tier.label, daysUntil };
    }
    return { fee: parseFloat(tournament?.ENTRY_FEE || tournament?.entry_fee || 0), label: null, daysUntil: null };
  };
  const appliedTier = computeApplicableFee();

  // Payment states
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('Pending');
  const [showMarkPaidModal, setShowMarkPaidModal] = useState(false);
  const [showPaypalModal, setShowPaypalModal] = useState(false);
  const [paypalLink, setPaypalLink] = useState('');
  const [paypalParticipantId, setPaypalParticipantId] = useState(null);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [checkingPaypalPayment, setCheckingPaypalPayment] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

  // Gift cards are only offered when the 'gift_cards' feature flag is on —
  // discount codes have no such flag and are always available. Mirrors
  // AdminGroupEnrollmentScreen.js's handling exactly.
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [giftCardInfo, setGiftCardInfo] = useState(null); // { valid, code, balance }
  const [giftCardError, setGiftCardError] = useState('');
  const [validatingGiftCard, setValidatingGiftCard] = useState(false);

  const [discountCode, setDiscountCode] = useState('');
  const [discountInfo, setDiscountInfo] = useState(null); // { valid, code, discount_amount, description }
  const [discountError, setDiscountError] = useState('');
  const [validatingDiscount, setValidatingDiscount] = useState(false);

  useEffect(() => {
    isFeatureEnabled('gift_cards').then(setGiftCardsEnabled).catch(() => setGiftCardsEnabled(false));
  }, []);

  const getGiftCardApplied = () => (giftCardInfo?.valid ? Math.min(giftCardInfo.balance, appliedTier.fee) : 0);
  const getDiscountApplied = () => (discountInfo?.valid ? discountInfo.discount_amount : 0);
  const getFinalTotal = () => Math.max(0, appliedTier.fee - getGiftCardApplied() - getDiscountApplied());

  const handleApplyGiftCard = async () => {
    if (!giftCardCode.trim()) { setGiftCardError('Please enter a gift card code'); return; }
    setValidatingGiftCard(true);
    setGiftCardError('');
    try {
      const resp = await fetch(buildApiUrl('/gift-cards/validate-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: giftCardCode.trim().toUpperCase() }),
      });
      const data = await resp.json();
      if (data.valid) {
        setGiftCardInfo(data);
        setGiftCardError('');
        setDiscountInfo(null);
        setDiscountCode('');
      } else {
        setGiftCardError(data.error || 'Invalid gift card code');
        setGiftCardInfo(null);
      }
    } catch {
      setGiftCardError('Could not validate gift card. Please try again.');
    } finally {
      setValidatingGiftCard(false);
    }
  };

  const handleRemoveGiftCard = () => {
    setGiftCardCode(''); setGiftCardInfo(null); setGiftCardError('');
    setDiscountInfo(null);
  };

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) { setDiscountError('Please enter a discount code'); return; }
    setValidatingDiscount(true);
    setDiscountError('');
    try {
      const afterGiftCard = appliedTier.fee - getGiftCardApplied();
      const resp = await fetch(buildApiUrl('/validate-discount-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: discountCode.trim(), purchase_amount: afterGiftCard, purchase_type: 'tournament' }),
      });
      const data = await resp.json();
      if (data.valid) {
        setDiscountInfo(data);
        setDiscountError('');
      } else {
        setDiscountError(data.error || 'Invalid discount code');
        setDiscountInfo(null);
      }
    } catch {
      setDiscountError('Could not validate discount code. Please try again.');
    } finally {
      setValidatingDiscount(false);
    }
  };

  const handleRemoveDiscount = () => {
    setDiscountCode(''); setDiscountInfo(null); setDiscountError('');
  };

  // New player form states
  const [newPlayerData, setNewPlayerData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    uscfId: '',
    dateOfBirth: new Date(),
    rating: '',
    shirtSize: '',
    address1: '',
    address2: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'United States',
    uscfExpiration: new Date('2000-01-01'),
  });
  
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showDateOfBirthPicker, setShowDateOfBirthPicker] = useState(false);
  const [showShirtSizePicker, setShowShirtSizePicker] = useState(false);
  const [fetchingRating, setFetchingRating] = useState(false);

  // Utility functions
  const checkRegistrationDay = () => {
    if (!tournament?.START_DATE) return false;
    
    // Parse dates properly to avoid timezone issues
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [year, month, day] = tournament.START_DATE.split('-').map(Number);
    const tournamentDate = new Date(year, month - 1, day); // month is 0-indexed
    tournamentDate.setHours(0, 0, 0, 0);
    
    return today.getTime() === tournamentDate.getTime();
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Date TBA';
    
    // Parse date properly to avoid timezone issues
    const [year, month, day] = dateString.split('-').map(Number);
    const date = new Date(year, month - 1, day); // month is 0-indexed
    
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getDaysUntilTournament = () => {
    if (!tournament?.START_DATE) return 0;
    
    // Parse dates properly to avoid timezone issues
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [year, month, day] = tournament.START_DATE.split('-').map(Number);
    const tournamentDate = new Date(year, month - 1, day); // month is 0-indexed
    tournamentDate.setHours(0, 0, 0, 0);
    
    const diffTime = tournamentDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  // Initialize animation and check registration window
  useEffect(() => {
    // Admins can register players any time before the tournament passes (not just on tournament day)
    const daysUntil = getDaysUntilTournament();
    setIsRegistrationDay(daysUntil >= 0);

    // Start animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Waiting Screen Component
  const WaitingScreen = () => {
    const daysUntil = getDaysUntilTournament();
    const isPastTournament = daysUntil < 0;
    
    return (
      <View style={styles.waitingContainer}>
        <View style={styles.waitingCard}>
          <View style={styles.iconContainer}>
            <Ionicons 
              name={isPastTournament ? "time-outline" : "calendar-outline"} 
              size={80} 
              color={ACCENT_CYAN} 
            />
          </View>
          
          <Text style={styles.waitingTitle}>
            {isPastTournament ? 'Tournament Registration Closed' : 'On-Spot Registration Not Yet Open'}
          </Text>
          
          <Text style={styles.waitingSubtitle}>
            {isPastTournament ? 'Registration for this tournament is past due.' : 'On-spot registration will be available on tournament day only.'}
          </Text>
          
          <View style={styles.tournamentDateCard}>
            <Ionicons name="calendar" size={24} color={ACCENT_CYAN} />
            <View style={styles.dateInfo}>
              <Text style={styles.dateLabel}>Tournament Date</Text>
              <Text style={styles.dateValue}>{formatDate(tournament?.START_DATE)}</Text>
            </View>
          </View>
          
          {!isPastTournament && (
            <View style={styles.countdownCard}>
              <Text style={styles.countdownLabel}>
                {daysUntil === 1 ? 'Tomorrow!' : `${daysUntil} days to go`}
              </Text>
              <Text style={styles.countdownSubtext}>
                Registration will open on the tournament day for on-spot registration
              </Text>
            </View>
          )}
          
          <View style={styles.infoCard}>
            <Ionicons name="information-circle" size={20} color={ACCENT_CYAN} />
            <Text style={styles.infoText}>
              {isPastTournament ? 'For future tournaments, check the tournament list for upcoming events.' : 'You will be able to register the player on the date mentioned above.'}
            </Text>
          </View>
          
          <TouchableOpacity
            style={styles.backToListButton}
            onPress={() => navigation.navigate('TournamentList')}
          >
            <LinearGradient
              colors={[ACCENT_CYAN, '#00a0cc']}
              style={styles.backToListGradient}
            >
              <Ionicons name="list" size={20} color="#fff" />
              <Text style={styles.backToListText}>View All Tournaments</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Search functionality
  const searchPlayers = async (query) => {
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    setLoadingSearch(true);
    try {
      const response = await fetch(buildApiUrl(`/players/search_for_registration?q=${encodeURIComponent(query.trim())}`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setSearchResults(data.players || []);
      } else {
        console.error('Failed to search players');
        setSearchResults([]);
      }
    } catch (error) {
      console.error('Error searching players:', error);
      setSearchResults([]);
    } finally {
      setLoadingSearch(false);
    }
  };

  const renderSearchResult = ({ item }) => (
    <TouchableOpacity
      style={[
        styles.playerCard,
        selectedPlayer && selectedPlayer.player_id === item.player_id && styles.selectedPlayerCard
      ]}
      onPress={() => {
        setSelectedPlayer(item);
        setShowNewPlayerForm(false);
        // Don't clear search results - keep them visible with selection indicator
      }}
    >
      <View style={styles.playerInfo}>
        <Text style={styles.playerName}>
          {item.player_name}
        </Text>
        <Text style={styles.playerDetails}>
          {item.email} | USCF: {item.uscf_id || 'N/A'}
        </Text>
        <Text style={styles.playerRating}>
          Rating: {item.rating || 'Unrated'}
        </Text>
      </View>
      {selectedPlayer && selectedPlayer.player_id === item.player_id ? (
        <Ionicons name="checkmark-circle" size={24} color="#7AC143" />
      ) : (
        <Ionicons name="person-add" size={24} color={ACCENT_CYAN} />
      )}
    </TouchableOpacity>
  );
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
        // console.log(`Failed to get initial form: ${initialResponse.status}`);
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
        // console.log(`🔄 First method failed, trying alternative form submission...`);
        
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
          // console.log(`📋 GET method contains data:`, getHtmlData.includes(`value='${uscfId}'`) || getHtmlData.includes(`value="${uscfId}"`));
          
          if (getHtmlData.includes(`value='${uscfId}'`) || getHtmlData.includes(`value="${uscfId}"`)) {
            response = getResponse;
            htmlData = getHtmlData;
            // console.log(`✅ GET method successful for ${uscfId}`);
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
        
        // Debug: Log partial HTML to see the structure
        // console.log(`HTML snippet for ${uscfId}:`, htmlData.substring(0, 500));
        
        // Check if we got a successful lookup (data-filled form vs empty form)
        const hasData = htmlData.includes('value=\'') && !htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"]/) && htmlData.match(/name=['"]rating1['"][^>]*value=['"][^'"]+['"]/);
        
        if (!hasData) {
          // Check for common error patterns
          if (htmlData.includes('not found') || htmlData.includes('invalid') || htmlData.includes('error')) {
            // console.log(`USCF ID ${uscfId} not found in database`);
            return null;
          }
          
          // If all rating fields are empty, player exists but no rating
          const emptyRating = htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"][^>]*>/i);
          if (emptyRating) {
            // console.log(`USCF ID ${uscfId} found but no rating available`);
            return { rating: null, expirationDate: null };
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
          
          // Extract only numeric rating, removing asterisks and date suffixes
          // Format is typically: "2469* 2025-06-01" or "2469 2025-06-01" or just "2469"
          const numericRatingMatch = ratingValue.match(/^(\d+)/);
          if (numericRatingMatch && numericRatingMatch[1]) {
            const rating = parseInt(numericRatingMatch[1]);
            // console.log(`Parsed USCF Rating for ${uscfId}: ${rating} (as of ${ratingDate})`);
            
            // Additional validation - ensure we got a reasonable rating (between 100-3000)
            if (rating >= 100 && rating <= 3000) {
              // console.log(`Valid USCF Rating found for ${uscfId}: ${rating}`);
              
              // Also extract USCF expiration date
              let expirationDate = null;
              
              // Look for expiration date patterns in the HTML - "Expires" is the actual label
              const expPattern1 = htmlData.match(/<input[^>]*name=['"]exp['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern2 = htmlData.match(/<input[^>]*name=['"]expires['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern3 = htmlData.match(/Expires[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern4 = htmlData.match(/<td[^>]*>\s*Expires\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
              const expPattern5 = htmlData.match(/name=['"]expires['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              
              // console.log(`=== Expiration Date Pattern Results for ${uscfId} ===`);
              // console.log(`Pattern 1 (name=exp):`, expPattern1 ? expPattern1[1] : 'No match');
              // console.log(`Pattern 2 (name=expires):`, expPattern2 ? expPattern2[1] : 'No match');
              // console.log(`Pattern 3 (Expires label):`, expPattern3 ? expPattern3[1] : 'No match');
              // console.log(`Pattern 4 (Expires table cell):`, expPattern4 ? expPattern4[1] : 'No match');
              // console.log(`Pattern 5 (name=expires no quotes):`, expPattern5 ? expPattern5[1] : 'No match');
              
              let expMatch = null;
              if (expPattern3 && expPattern3[1]) {
                expMatch = expPattern3[1];
                // console.log(`Using expiration from Expires label pattern: ${expMatch}`);
              } else if (expPattern4 && expPattern4[1]) {
                expMatch = expPattern4[1];
                // console.log(`Using expiration from Expires table cell pattern: ${expMatch}`);
              } else if (expPattern2 && expPattern2[1]) {
                expMatch = expPattern2[1];
                // console.log(`Using expiration from name=expires: ${expMatch}`);
              } else if (expPattern5 && expPattern5[1]) {
                expMatch = expPattern5[1];
                // console.log(`Using expiration from name=expires (no quotes): ${expMatch}`);
              } else if (expPattern1 && expPattern1[1]) {
                expMatch = expPattern1[1];
                // console.log(`Using expiration from name=exp: ${expMatch}`);
              }
              
              if (expMatch && expMatch.trim() !== '') {
                try {
                  // Parse the expiration date (format might be YYYY-MM-DD or MM/DD/YYYY)
                  const expDateStr = expMatch.trim();
                  // console.log(`Parsing expiration date: "${expDateStr}"`);
                  
                  if (expDateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                    // Format: YYYY-MM-DD - Use UTC to avoid timezone issues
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
                    // console.log(`Valid expiration date found for ${uscfId}: ${expirationDate.toISOString()}`);
                  } else {
                    // console.log(`Could not parse expiration date: "${expDateStr}"`);
                    expirationDate = null;
                  }
                } catch (error) {
                  // console.log(`Error parsing expiration date "${expMatch}":`, error);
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

        // If we get here, player exists but no rating available
        // console.log(`No rating found for USCF ID: ${uscfId} (player exists but unrated)`);
        return { rating: null, expirationDate: null };
      }
      
      // console.log(`HTTP error fetching USCF rating for ${uscfId}: ${response.status}`);
      return null;
    } catch (error) {
      console.error(`Error fetching USCF rating for ID ${uscfId}:`, error);
      return null;
    }
  };

  // Core registration — used by all 3 payment paths
  const doRegister = async (player, method, status) => {
    const playerName = player.player_name ||
      `${player.first_name || ''} ${player.last_name || ''}`.trim() ||
      `Player ${player.player_id || ''}`;
    const res = await fetch(buildApiUrl(`/tournaments/${tournamentId}/register-player`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tournament_id: tournamentId,
        player_id: player.player_id,
        player_name: playerName,
        first_name: player.first_name || player.player_name?.split(' ')[0] || '',
        last_name: player.last_name || player.player_name?.split(' ').slice(1).join(' ') || '',
        email: player.email || '',
        phone: player.phone || '',
        uscf_id: player.uscf_id || '',
        rating: player.rating || '',
        date_of_birth: player.date_of_birth || '',
        shirt_size: player.shirt_size || '',
        address_line1: player.address_line1 || '',
        address_line2: player.address_line2 || '',
        city: player.city || '',
        state: player.state || '',
        zip_code: player.zip_code || '',
        uscf_expiration: player.uscf_expiration || '',
        payment_method: method,
        payment_amount: getFinalTotal(),
        payment_status: status,
        discount_code: discountInfo?.valid ? discountInfo.code : null,
        discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
        gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
        gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    return { playerName, status: data.status || 'registered', paymentStatus: data.payment_status, participantId: data.participant_id };
  };

  const waitlistSuffix = (status) => status === 'waitlisted'
    ? ' The tournament is full, so they were placed on the waitlist and will be registered automatically if a spot opens up.'
    : '';

  // ── Payment action handlers ───────────────────────────────────
  const handleMarkAsPaid = async (method) => {
    if (!selectedPlayer) return;
    setShowMarkPaidModal(false);
    setProcessingPayment(true);
    try {
      const { playerName, status } = await doRegister(selectedPlayer, method, 'Paid');
      WebCompatibleAlert.alert('Registered', `${playerName} registered and marked as paid (${method}).${waitlistSuffix(status)}`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      WebCompatibleAlert.alert('Error', err.message || 'Registration failed. Please try again.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handlePendingPayment = async () => {
    if (!selectedPlayer) return;
    setProcessingPayment(true);
    try {
      const { playerName, status } = await doRegister(selectedPlayer, '', 'Pending');
      WebCompatibleAlert.alert('Registered', `${playerName} registered. Payment can be collected later.${waitlistSuffix(status)}`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      WebCompatibleAlert.alert('Error', err.message || 'Registration failed. Please try again.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handlePaypalPayment = async () => {
    if (!selectedPlayer) return;
    setGeneratingPaypalLink(true);
    try {
      const { playerName, status, paymentStatus, participantId } = await doRegister(selectedPlayer, 'paypal', 'Pending');
      const amount = getFinalTotal();
      if (amount <= 0 || (paymentStatus || '').toLowerCase() === 'paid') {
        // A gift card fully covered the fee -- registration was marked Paid
        // server-side already, nothing left to charge via PayPal.
        WebCompatibleAlert.alert('Registered', `${playerName} registered and fully paid via gift card.${waitlistSuffix(status)}`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
        return;
      }
      if (!participantId) {
        WebCompatibleAlert.alert('Registered', `${playerName} registered as Pending, but a PayPal link could not be generated — collect payment from View Participants instead.${waitlistSuffix(status)}`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
        return;
      }
      // Use the tournament-specific link route (not the generic
      // paypal/create-order) so the order is tied to this participant_id
      // and can actually be captured/confirmed afterward via
      // check-payment below -- the old generic-order flow never captured
      // anything, so registrations stayed stuck on "Pending" even after
      // the player paid.
      const res = await authFetch(`/admin/tournaments/registrations/${participantId}/generate-paypal-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const order = await res.json();
      if (res.ok && order.success && order.payment_link) {
        setPaypalLink(order.payment_link);
        setPaypalParticipantId(participantId);
        setShowPaypalModal(true);
      } else {
        WebCompatibleAlert.alert('Registered', `${playerName} registered as Pending. Could not generate PayPal link — share manually.${waitlistSuffix(status)}`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    } catch (err) {
      WebCompatibleAlert.alert('Error', err.message || 'Registration failed. Please try again.');
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  // silent=true is used by the auto-poll effect below — it must not pop an
  // alert every few seconds just because the player hasn't paid yet, only
  // once the payment actually clears.
  const handleCheckPaypalPayment = async (silent = false) => {
    if (!paypalParticipantId) return;
    if (!silent) setCheckingPaypalPayment(true);
    try {
      const res = await authFetch(`/admin/tournaments/registrations/${paypalParticipantId}/check-payment`);
      const data = await res.json();
      if (res.ok && data.success) {
        if ((data.payment_status || '').toLowerCase() === 'paid') {
          WebCompatibleAlert.alert('Payment Received!', 'The player has completed their PayPal payment.', [
            { text: 'OK', onPress: () => navigation.goBack() },
          ]);
          setShowPaypalModal(false);
        } else if (!silent) {
          WebCompatibleAlert.alert('Payment Pending', 'The player has not completed payment yet.');
        }
      } else if (!silent) {
        WebCompatibleAlert.alert('Error', data.error || 'Could not check payment status.');
      }
    } catch (err) {
      if (!silent) WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
    } finally {
      if (!silent) setCheckingPaypalPayment(false);
    }
  };

  // Auto-poll while the PayPal modal is open — the player pays on their own
  // phone/device, so there's no browser callback to tell this screen when
  // they're done. Poll every 4s for up to 10 minutes instead of relying on
  // staff to remember to hit "Check Payment Status" themselves.
  useEffect(() => {
    if (!showPaypalModal || !paypalParticipantId) return undefined;
    let attempts = 0;
    const maxAttempts = 150; // 150 * 4s = 10 minutes
    const interval = setInterval(() => {
      attempts += 1;
      if (attempts > maxAttempts) {
        clearInterval(interval);
        return;
      }
      handleCheckPaypalPayment(true);
    }, 4000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPaypalModal, paypalParticipantId]);

  const handleSubmit = async (overrideMethod, overrideStatus) => {
    if (!selectedPlayer && !showNewPlayerForm) {
      Alert.alert('Error', 'Please select a player or fill out new player information');
      return;
    }

    if (showNewPlayerForm) {
      if (!newPlayerData.firstName || !newPlayerData.lastName || !newPlayerData.email || 
          !newPlayerData.address1 || !newPlayerData.city || !newPlayerData.state || 
          !newPlayerData.zipCode || !newPlayerData.country) {
        Alert.alert('Error', 'Please fill out all required fields (marked with *)');
        return;
      }
    }

    // Validate payment method when status is "Paid"
    if (paymentStatus === 'Paid' && !paymentMethod) {
      Alert.alert('Error', 'Please select a payment method when status is "Paid"');
      return;
    }

    setRegisteringPlayer(true);

    try {
      let playerToRegister = selectedPlayer;

      // If registering a new player, create them first and stop there
      if (showNewPlayerForm) {
        const playerData = {
          name: `${newPlayerData.firstName} ${newPlayerData.lastName}`.trim(),
          first_name: newPlayerData.firstName,
          last_name: newPlayerData.lastName,
          email: newPlayerData.email,
          phone: newPlayerData.phone,
          uscf_id: newPlayerData.uscfId,
          rating: newPlayerData.rating || null,
          date_of_birth: newPlayerData.uscfExpiration.getTime() === new Date('2000-01-01').getTime() ? 
            newPlayerData.dateOfBirth.toISOString().split('T')[0] : 
            newPlayerData.dateOfBirth.toISOString().split('T')[0],
          shirt_size: newPlayerData.shirtSize || null,
          address1: newPlayerData.address1,
          address2: newPlayerData.address2,
          city: newPlayerData.city,
          state: newPlayerData.state,
          zip_code: newPlayerData.zipCode,
          country: newPlayerData.country,
          uscf_expiration: newPlayerData.uscfExpiration.getTime() === new Date('2000-01-01').getTime() ? 
            null : 
            newPlayerData.uscfExpiration.toISOString().split('T')[0],
        };
        
        // console.log('Creating player with data:', JSON.stringify(playerData, null, 2));
        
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
            'Player Created Successfully!', 
            `${newPlayerData.firstName} ${newPlayerData.lastName} has been added to the database. You can now search for and register this player for the tournament.`,
            [
              {
                text: 'OK',
                onPress: () => {
                  // Reset the new player form
                  setShowNewPlayerForm(false);
                  
                  // Create a player object from the form data and response
                  const createdPlayerObject = {
                    player_id: newPlayer.player_id || newPlayer.id,
                    first_name: newPlayerData.firstName,
                    last_name: newPlayerData.lastName,
                    email: newPlayerData.email,
                    phone: newPlayerData.phone,
                    uscf_id: newPlayerData.uscfId,
                    rating: newPlayerData.rating,
                    date_of_birth: newPlayerData.dateOfBirth.toISOString().split('T')[0],
                    shirt_size: newPlayerData.shirtSize,
                    address_line1: newPlayerData.address1,
                    address_line2: newPlayerData.address2,
                    city: newPlayerData.city,
                    state: newPlayerData.state,
                    zip_code: newPlayerData.zipCode,
                    country: newPlayerData.country,
                    uscf_expiration: newPlayerData.uscfExpiration.getTime() === new Date('2000-01-01').getTime() ? 
                      null : 
                      newPlayerData.uscfExpiration.toISOString().split('T')[0],
                    player_name: `${newPlayerData.firstName} ${newPlayerData.lastName}`.trim(),
                  };
                  
                  // Reset form data
                  setNewPlayerData({
                    firstName: '',
                    lastName: '',
                    email: '',
                    phone: '',
                    uscfId: '',
                    dateOfBirth: new Date(),
                    rating: '',
                    shirtSize: '',
                    address1: '',
                    address2: '',
                    city: '',
                    state: '',
                    zipCode: '',
                    country: 'United States',
                    uscfExpiration: new Date('2000-01-01'),
                  });
                  
                  // Set the newly created player as selected
                  setSelectedPlayer(createdPlayerObject);
                  
                  // Set search query to the player's name for visibility
                  const playerName = `${createdPlayerObject.first_name} ${createdPlayerObject.last_name}`.trim();
                  setSearchQuery(playerName);
                  
                  // Clear search results and add the new player to show it in the list
                  setSearchResults([createdPlayerObject]);
                }
              }
            ]
          );
          return; // Stop here - don't proceed to tournament registration
        } else {
          const errorData = await createPlayerResponse.json();
          throw new Error(errorData.message || 'Failed to create new player');
        }
      }

      // Only proceed with tournament registration if we have a selected existing player
      if (!selectedPlayer) {
        Alert.alert('Error', 'Please select a player to register for the tournament');
        return;
      }

      playerToRegister = selectedPlayer;

      // Register the player for the tournament
      // console.log('Player to register:', JSON.stringify(playerToRegister, null, 2));
      
      // Try multiple ways to get the player name
      let playerName = '';
      if (playerToRegister.player_name) {
        playerName = playerToRegister.player_name;
      } else if (playerToRegister.first_name || playerToRegister.last_name) {
        playerName = `${playerToRegister.first_name || ''} ${playerToRegister.last_name || ''}`.trim();
      } else if (playerToRegister.name) {
        playerName = playerToRegister.name;
      } else {
        playerName = `Player ${playerToRegister.player_id || 'Unknown'}`;
      }
      
      // console.log('Final player name:', playerName);
      
      const requestData = {
        tournament_id: tournamentId,
        player_id: playerToRegister.player_id,
        player_name: playerName,
        first_name: playerToRegister.first_name || playerToRegister.player_name?.split(' ')[0] || '',
        last_name: playerToRegister.last_name || playerToRegister.player_name?.split(' ').slice(1).join(' ') || '',
        email: playerToRegister.email || '',
        phone: playerToRegister.phone || '',
        uscf_id: playerToRegister.uscf_id || '',
        rating: playerToRegister.rating || '',
        date_of_birth: playerToRegister.date_of_birth || '',
        shirt_size: playerToRegister.shirt_size || '',
        address_line1: playerToRegister.address_line1 || '',
        address_line2: playerToRegister.address_line2 || '',
        city: playerToRegister.city || '',
        state: playerToRegister.state || '',
        zip_code: playerToRegister.zip_code || '',
        uscf_expiration: playerToRegister.uscf_expiration || '',
        payment_method: paymentMethod,
        payment_amount: getFinalTotal(),
        payment_status: paymentStatus,
        discount_code: discountInfo?.valid ? discountInfo.code : null,
        discount_amount: discountInfo?.valid ? getDiscountApplied() : 0,
        gift_card_code: giftCardInfo?.valid ? giftCardInfo.code : null,
        gift_card_amount: giftCardInfo?.valid ? getGiftCardApplied() : 0,
      };
      
      // console.log('Request data:', JSON.stringify(requestData, null, 2));
      
      const registerResponse = await fetch(buildApiUrl(`/tournaments/${tournamentId}/register-player`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData),
      });

      const responseData = await registerResponse.json();
      // console.log('Registration response:', registerResponse.status, responseData);

      if (registerResponse.ok) {
        Alert.alert(
          'Success',
          responseData.status === 'waitlisted'
            ? `${playerName} has been added to the waitlist — the tournament is full. They'll be registered automatically if a spot opens up.`
            : `${playerName} has been registered for the tournament!`,
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      } else {
        // Handle specific error cases
        const errorMessage = responseData.error || 'Failed to register player for tournament';
        const errorDetails = responseData.details || '';
        
        if (responseData.duplicate_check) {
          // Handle duplicate registration specifically
          Alert.alert(
            'Already Registered',
            `${playerName} is already registered for this tournament.`,
            [{ 
              text: 'OK',
              onPress: () => navigation.goBack() // Navigate back to TournamentDetails
            }]
          );
        } else if (registerResponse.status === 400) {
          // Other validation errors
          Alert.alert(
            'Registration Error',
            errorMessage,
            [{ text: 'OK' }]
          );
        } else {
          // Server errors
          Alert.alert(
            'Error',
            `Failed to register player: ${errorMessage}`,
            [{ text: 'OK' }]
          );
        }
        return; // Don't throw error, we've handled it
      }
    } catch (error) {
      console.error('Error during registration:', error);
      Alert.alert('Error', 'Failed to register player. Please try again.');
    } finally {
      setRegisteringPlayer(false);
    }
  };

  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      const delayDebounce = setTimeout(() => {
        searchPlayers(searchQuery);
      }, 500);
      return () => clearTimeout(delayDebounce);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundcolor={ACCENT_CYAN} />
        
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>
              {isRegistrationDay ? 'Register Participant' : 'Tournament Registration'}
            </Text>
            <View style={styles.placeholder} />
          </View>
        </View>

      {/* Tournament Info */}
      <View style={styles.tournamentInfo}>
        <Text style={styles.tournamentName}>{tournament?.TOURNAMENT_NAME}</Text>
        <View style={styles.tournamentDateContainer}>
          <Ionicons name="calendar" size={14} color={ACCENT_CYAN} />
          <Text style={styles.tournamentDate}>{formatDate(tournament?.START_DATE)}</Text>
        </View>
      </View>

      {/* Conditional Content */}
      {isRegistrationDay ? (
        <KeyboardAvoidingView 
          style={styles.content} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
            {/* On-Spot Registration Header */}
            <Animated.View 
              style={[
                styles.onSpotHeader,
                {
                  opacity: fadeAnim,
                  transform: [{ translateY: Animated.multiply(fadeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0]
                  }), 1)}]
                }
              ]}
            >
              <View style={styles.headerIconContainer}>
                <Animated.View 
                  style={{
                    transform: [{ rotate: fadeAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0deg', '360deg']
                    })}]
                  }}
                >
                  <Ionicons name="checkmark-circle" size={50} color={ACCENT_CYAN} />
                </Animated.View>
                <View style={styles.pulseContainer}>
                  <Animated.View 
                    style={[
                      styles.pulseRing,
                      {
                        opacity: fadeAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 0.3]
                        }),
                        transform: [{ scale: scaleAnim }]
                      }
                    ]}
                  />
                </View>
              </View>
              
              <View style={styles.headerTextContainer}>
                <Text style={styles.onSpotTitle}>On-Spot Registration</Text>
                <Text style={styles.onSpotSubtitle}>
                  Perfect! You can register players today since it's tournament day.
                </Text>
                <View style={styles.statusBadge}>
                  <Ionicons name="time" size={16} color="#fff" />
                  <Text style={styles.statusBadgeText}>Registration Open</Text>
                </View>
              </View>
            </Animated.View>

            {/* Search Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Search Existing Players</Text>
              <View style={styles.searchContainer}>
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search by name or email..."
                  autoCapitalize="words"
                />
                {loadingSearch && (
                  <ActivityIndicator 
                    size="small" 
                    color={ACCENT_CYAN} 
                    style={styles.searchLoader}
                  />
                )}
              </View>

              {/* Search Results */}
              {searchResults.length > 0 && (
                <View style={styles.searchResults}>
                  <FlatList
                    data={searchResults}
                    keyExtractor={(item, index) => item.player_id ? item.player_id.toString() : index.toString()}
                    renderItem={renderSearchResult}
                    scrollEnabled={false}
                  />
                </View>
              )}

              {/* Or Register New Player */}
              <TouchableOpacity
                style={styles.newPlayerButton}
                onPress={() => setShowNewPlayerForm(!showNewPlayerForm)}
              >
                <Text style={styles.newPlayerButtonText}>
                  {showNewPlayerForm ? 'Search Existing Players Instead' : 'Register New Player'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* New Player Form */}
            {showNewPlayerForm && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>New Player Information</Text>
                
                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>First Name *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.firstName}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, firstName: value}))}
                      placeholder="Enter first name"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Last Name *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.lastName}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, lastName: value}))}
                      placeholder="Enter last name"
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Email Address *</Text>
                  <TextInput
                    style={styles.input}
                    value={newPlayerData.email}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, email: value}))}
                    placeholder="Enter email address"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Phone Number</Text>
                  <TextInput
                    style={styles.input}
                    value={newPlayerData.phone}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, phone: value}))}
                    placeholder="Enter phone number"
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Date of Birth *</Text>
                    <TouchableOpacity
                      style={styles.input}
                      onPress={() => setShowDateOfBirthPicker(true)}
                    >
                      <Text style={styles.dateText}>
                        {newPlayerData.dateOfBirth.toLocaleDateString()}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Shirt Size</Text>
                    <TouchableOpacity
                      style={styles.input}
                      onPress={() => setShowShirtSizePicker(true)}
                    >
                      <View style={styles.pickerContent}>
                        <Text style={[styles.pickerText, !newPlayerData.shirtSize && styles.placeholderText]}>
                          {newPlayerData.shirtSize || 'Select shirt size'}
                        </Text>
                        <Ionicons name="chevron-down" size={20} color="#666" />
                      </View>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>USCF ID</Text>
                    <View style={styles.uscfInputContainer}>
                      <TextInput
                        style={[styles.input, fetchingRating && styles.inputDisabled]}
                        value={newPlayerData.uscfId}
                        onChangeText={async (value) => {
                          // console.log(`USCF ID input changed: "${value}"`);
                          setNewPlayerData(prev => ({...prev, uscfId: value}));
                          
                          if (value.length >= 8) {
                            // console.log(`USCF ID has 8+ digits, fetching data for: ${value}`);
                            setFetchingRating(true);
                            try {
                              const uscfData = await fetchUSCFRating(value);
                              // console.log(`USCF data received:`, uscfData);
                              
                              if (uscfData) {
                                // Set rating - use found rating or "UNRATED"
                                const rating = uscfData.rating ? uscfData.rating.toString() : "UNRATED";
                                // console.log(`Setting rating: ${rating}`);
                                setNewPlayerData(prev => ({...prev, rating: rating}));
                                
                                // Set expiration date - use found date or default date
                                const expirationDate = uscfData.expirationDate ? uscfData.expirationDate : new Date('2000-01-01');
                                // console.log(`Setting expiration date: ${expirationDate}`);
                                setNewPlayerData(prev => ({...prev, uscfExpiration: expirationDate}));
                              } else {
                                // No USCF data found - set default values
                                // console.log(`No USCF data found for ID: ${value}, setting default values`);
                                setNewPlayerData(prev => ({
                                  ...prev, 
                                  rating: "UNRATED",
                                  uscfExpiration: new Date('2000-01-01')
                                }));
                              }
                            } catch (error) {
                              // console.log('Error fetching USCF data:', error);
                              // On error, also set default values
                              setNewPlayerData(prev => ({
                                ...prev, 
                                rating: "UNRATED",
                                uscfExpiration: new Date('2000-01-01')
                              }));
                            } finally {
                              setFetchingRating(false);
                            }
                          }
                        }}
                        placeholder="Enter USCF ID"
                        keyboardType="number-pad"
                      />
                      {fetchingRating && (
                        <ActivityIndicator 
                          size="small" 
                          color={ACCENT_CYAN} 
                          style={styles.uscfLoader}
                        />
                      )}
                    </View>
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Current Rating</Text>
                    <View style={styles.ratingContainer}>
                      <TextInput
                        style={[styles.input, fetchingRating && styles.inputDisabled]}
                        value={newPlayerData.rating}
                        onChangeText={(value) => setNewPlayerData(prev => ({...prev, rating: value}))}
                        placeholder="Enter rating"
                        keyboardType="number-pad"
                        editable={!fetchingRating}
                      />
                      {fetchingRating && (
                        <ActivityIndicator 
                          size="small" 
                          color={ACCENT_CYAN} 
                          style={styles.ratingLoader}
                        />
                      )}
                    </View>
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>USCF Expiration Date</Text>
                  <TouchableOpacity
                    style={styles.input}
                    onPress={() => setShowDatePicker(true)}
                  >
                    <Text style={styles.dateText}>
                      {newPlayerData.uscfExpiration.getTime() === new Date('2000-01-01').getTime() 
                        ? 'Select expiration date' 
                        : newPlayerData.uscfExpiration.toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker
                      value={newPlayerData.uscfExpiration}
                      mode="date"
                      display="default"
                      onChange={(event, selectedDate) => {
                        setShowDatePicker(false);
                        if (selectedDate) {
                          setNewPlayerData(prev => ({...prev, uscfExpiration: selectedDate}));
                        }
                      }}
                    />
                  )}
                </View>

                {/* Address Section */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Address Line 1 *</Text>
                  <TextInput
                    style={styles.input}
                    value={newPlayerData.address1}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, address1: value}))}
                    placeholder="Enter street address"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Address Line 2</Text>
                  <TextInput
                    style={styles.input}
                    value={newPlayerData.address2}
                    onChangeText={(value) => setNewPlayerData(prev => ({...prev, address2: value}))}
                    placeholder="Apartment, suite, etc. (optional)"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>City *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.city}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, city: value}))}
                      placeholder="Enter city"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>State *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.state}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, state: value}))}
                      placeholder="Enter state"
                    />
                  </View>
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>ZIP Code *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.zipCode}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, zipCode: value}))}
                      placeholder="Enter ZIP code"
                      keyboardType="number-pad"
                    />
                  </View>
                  
                  <View style={styles.inputHalf}>
                    <Text style={styles.label}>Country *</Text>
                    <TextInput
                      style={styles.input}
                      value={newPlayerData.country}
                      onChangeText={(value) => setNewPlayerData(prev => ({...prev, country: value}))}
                      placeholder="Enter country"
                    />
                  </View>
                </View>
              </View>
            )}

            {/* Pricing tier banner */}
            {appliedTier.label && (
              <View style={{ backgroundColor: '#e0f2fe', borderRadius: 10, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="pricetag-outline" size={16} color={ACCENT_CYAN} />
                <Text style={{ flex: 1, fontSize: 13, color: ACCENT_CYAN, fontWeight: '600' }}>
                  {appliedTier.label} pricing applies — ${appliedTier.fee.toFixed(2)}
                  {appliedTier.daysUntil !== null ? ` (${appliedTier.daysUntil} day${appliedTier.daysUntil !== 1 ? 's' : ''} until tournament)` : ''}
                </Text>
              </View>
            )}

            {/* Discount & Gift Card — mirrors AdminGroupEnrollmentScreen.js */}
            {selectedPlayer && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Discount & Gift Card (Optional)</Text>

                {giftCardsEnabled && (
                  <View style={styles.codeBlock}>
                    <Text style={styles.codeBlockLabel}>Gift Card</Text>
                    <View style={styles.codeRow}>
                      <TextInput
                        style={[styles.codeInput, giftCardInfo?.valid && styles.codeInputApplied]}
                        placeholder="SJIC-XXXXXXXX"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                        value={giftCardCode}
                        onChangeText={(t) => { setGiftCardCode(t.toUpperCase()); setGiftCardError(''); if (giftCardInfo) { setGiftCardInfo(null); setDiscountInfo(null); } }}
                        editable={!giftCardInfo?.valid}
                      />
                      {giftCardInfo?.valid ? (
                        <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveGiftCard}>
                          <Ionicons name="close" size={16} color="#dc2626" />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[styles.codeApplyBtn, (!giftCardCode.trim() || validatingGiftCard) && { opacity: 0.5 }]}
                          onPress={handleApplyGiftCard}
                          disabled={!giftCardCode.trim() || validatingGiftCard}
                        >
                          {validatingGiftCard ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                        </TouchableOpacity>
                      )}
                    </View>
                    {!!giftCardError && <Text style={styles.codeErrorText}>{giftCardError}</Text>}
                    {giftCardInfo?.valid && (
                      <Text style={styles.codeSuccessText}>
                        <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> Gift card applied — ${getGiftCardApplied().toFixed(2)} off (balance: ${Number(giftCardInfo.balance).toFixed(2)})
                      </Text>
                    )}
                  </View>
                )}

                <View style={styles.codeBlock}>
                  <Text style={styles.codeBlockLabel}>Discount Code</Text>
                  <View style={styles.codeRow}>
                    <TextInput
                      style={[styles.codeInput, discountInfo?.valid && styles.codeInputApplied]}
                      placeholder="e.g. SUMMER10"
                      placeholderTextColor="#94a3b8"
                      autoCapitalize="characters"
                      value={discountCode}
                      onChangeText={(t) => { setDiscountCode(t.toUpperCase()); setDiscountError(''); if (discountInfo) setDiscountInfo(null); }}
                      editable={!discountInfo?.valid}
                    />
                    {discountInfo?.valid ? (
                      <TouchableOpacity style={styles.codeRemoveBtn} onPress={handleRemoveDiscount}>
                        <Ionicons name="close" size={16} color="#dc2626" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.codeApplyBtn, (!discountCode.trim() || validatingDiscount) && { opacity: 0.5 }]}
                        onPress={handleApplyDiscount}
                        disabled={!discountCode.trim() || validatingDiscount}
                      >
                        {validatingDiscount ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.codeApplyBtnText}>Apply</Text>}
                      </TouchableOpacity>
                    )}
                  </View>
                  {!!discountError && <Text style={styles.codeErrorText}>{discountError}</Text>}
                  {discountInfo?.valid && (
                    <Text style={styles.codeSuccessText}>
                      <Ionicons name="checkmark-circle" size={12} color="#16a34a" /> {discountInfo.description || 'Discount applied!'} (-${discountInfo.discount_amount.toFixed(2)})
                    </Text>
                  )}
                </View>

                {(getGiftCardApplied() > 0 || getDiscountApplied() > 0) && (
                  <View style={styles.totalBreakdownBox}>
                    <View style={styles.totalBreakdownRow}>
                      <Text style={styles.totalBreakdownLabel}>Entry fee</Text>
                      <Text style={styles.totalBreakdownValue}>${appliedTier.fee.toFixed(2)}</Text>
                    </View>
                    {getGiftCardApplied() > 0 && (
                      <View style={styles.totalBreakdownRow}>
                        <Text style={[styles.totalBreakdownLabel, { color: '#16a34a' }]}>Gift Card</Text>
                        <Text style={[styles.totalBreakdownValue, { color: '#16a34a' }]}>-${getGiftCardApplied().toFixed(2)}</Text>
                      </View>
                    )}
                    {getDiscountApplied() > 0 && (
                      <View style={styles.totalBreakdownRow}>
                        <Text style={[styles.totalBreakdownLabel, { color: '#16a34a' }]}>Discount</Text>
                        <Text style={[styles.totalBreakdownValue, { color: '#16a34a' }]}>-${getDiscountApplied().toFixed(2)}</Text>
                      </View>
                    )}
                    <View style={[styles.totalBreakdownRow, { marginTop: 4 }]}>
                      <Text style={[styles.totalBreakdownLabel, { fontWeight: '700', color: '#0f172a' }]}>Total due now</Text>
                      <Text style={[styles.totalBreakdownValue, { fontWeight: '700', color: '#0f172a' }]}>${getFinalTotal().toFixed(2)}</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Payment Section - 3-button pattern matching group lessons */}
            {selectedPlayer && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Payment — ${getFinalTotal().toFixed(2)}</Text>

                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#16a34a' }]}
                  onPress={() => setShowMarkPaidModal(true)}
                  disabled={processingPayment || generatingPaypalLink}
                >
                  <Ionicons name="cash" size={22} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Mark as Paid</Text>
                    <Text style={styles.payActionDesc}>Collect cash or card on the spot</Text>
                  </View>
                  {processingPayment && <ActivityIndicator size="small" color="#fff" />}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#0070BA' }]}
                  onPress={handlePaypalPayment}
                  disabled={processingPayment || generatingPaypalLink}
                >
                  <Ionicons name="logo-paypal" size={22} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Pay with PayPal</Text>
                    <Text style={styles.payActionDesc}>Generate a payment link to share</Text>
                  </View>
                  {generatingPaypalLink && <ActivityIndicator size="small" color="#fff" />}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#64748b' }]}
                  onPress={handlePendingPayment}
                  disabled={processingPayment || generatingPaypalLink}
                >
                  <Ionicons name="time-outline" size={22} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Pending Payment</Text>
                    <Text style={styles.payActionDesc}>Register now, collect payment later</Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>

          {/* Submit Button - only for new player creation */}
          {showNewPlayerForm && (
            <TouchableOpacity
              style={[styles.submitButton, registeringPlayer && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={registeringPlayer}
            >
              <LinearGradient
                colors={registeringPlayer ? ['#ccc', '#999'] : [ACCENT_CYAN, '#00a0cc']}
                style={styles.submitGradient}
              >
                {registeringPlayer ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.submitText}>Create Player</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          )}

          {/* Mark as Paid modal — pick Cash or Card */}
          <Modal visible={showMarkPaidModal} transparent animationType="fade">
            <View style={styles.modalOverlay}>
              <View style={[styles.modalContent, { paddingBottom: 24 }]}>
                <Text style={[styles.modalTitle, { marginBottom: 16 }]}>How was payment collected?</Text>
                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#16a34a', marginBottom: 10 }]}
                  onPress={() => handleMarkAsPaid('Cash')}
                >
                  <Ionicons name="cash" size={22} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Cash</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#2563eb', marginBottom: 10 }]}
                  onPress={() => handleMarkAsPaid('Card')}
                >
                  <Ionicons name="card" size={22} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Card</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowMarkPaidModal(false)} style={{ paddingVertical: 10, alignItems: 'center' }}>
                  <Text style={{ color: '#64748b', fontSize: 14, fontWeight: '600' }}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          {/* PayPal link modal */}
          <Modal visible={showPaypalModal} transparent animationType="fade">
            <View style={styles.modalOverlay}>
              <View style={[styles.modalContent, { paddingBottom: 24 }]}>
                <Ionicons name="logo-paypal" size={40} color="#0070BA" style={{ alignSelf: 'center', marginBottom: 12 }} />
                <Text style={[styles.modalTitle, { marginBottom: 8 }]}>PayPal Payment Link</Text>
                <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 12, textAlign: 'center' }}>
                  Share this link with the player/parent to complete payment.
                </Text>
                <View style={{ backgroundColor: '#f1f5f9', borderRadius: 8, padding: 10, marginBottom: 14 }}>
                  <Text selectable style={{ fontSize: 11, color: '#334155', lineHeight: 16 }}>{paypalLink}</Text>
                </View>
                {!!paypalLink && (
                  <View style={{ alignItems: 'center', marginBottom: 14 }}>
                    <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 8, fontWeight: '600' }}>📱 Scan to Pay</Text>
                    <View style={{ padding: 10, backgroundColor: '#fff', borderRadius: 12 }}>
                      <Image
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLink)}` }}
                        style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 10 }}
                        resizeMode="contain"
                      />
                    </View>
                    <Text style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, textAlign: 'center' }}>
                      Watching for payment automatically — this will update on its own once they pay.
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#0070BA', marginBottom: 10 }]}
                  onPress={() => { Clipboard.setString(paypalLink); Alert.alert('Copied', 'PayPal link copied to clipboard.'); }}
                >
                  <Ionicons name="copy-outline" size={20} color="#fff" />
                  <View style={styles.payActionText}>
                    <Text style={styles.payActionTitle}>Copy Link</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.payActionBtn, { backgroundColor: '#16a34a', marginBottom: 10 }]}
                  onPress={() => handleCheckPaypalPayment(false)}
                  disabled={checkingPaypalPayment}
                >
                  {checkingPaypalPayment ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={20} color="#fff" />
                      <View style={styles.payActionText}>
                        <Text style={styles.payActionTitle}>Check Payment Status</Text>
                      </View>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setShowPaypalModal(false); setPaypalParticipantId(null); navigation.goBack(); }} style={{ paddingVertical: 10, alignItems: 'center' }}>
                  <Text style={{ color: '#64748b', fontSize: 14, fontWeight: '600' }}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </KeyboardAvoidingView>
      ) : (
        <WaitingScreen />
      )}

      {showShirtSizePicker && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Shirt Size</Text>
              <TouchableOpacity onPress={() => setShowShirtSizePicker(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.shirtSizeList}>
              {SHIRT_SIZES.map((size) => (
                <TouchableOpacity
                  key={size}
                  style={[
                    styles.shirtSizeOption,
                    newPlayerData.shirtSize === size && styles.selectedShirtSize
                  ]}
                  onPress={() => {
                    setNewPlayerData(prev => ({...prev, shirtSize: size}));
                    setShowShirtSizePicker(false);
                  }}
                >
                  <Text style={[
                    styles.shirtSizeText,
                    newPlayerData.shirtSize === size && styles.selectedShirtSizeText
                  ]}>
                    {size}
                  </Text>
                  {newPlayerData.shirtSize === size && (
                    <Ionicons name="checkmark" size={20} color={ACCENT_CYAN} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      )}

      {showDateOfBirthPicker && (
        <DateTimePicker
          value={newPlayerData.dateOfBirth}
          mode="date"
          display="default"
          onChange={(event, date) => {
            setShowDateOfBirthPicker(false);
            if (date) setNewPlayerData(prev => ({...prev, dateOfBirth: date}));
          }}
          maximumDate={new Date()}
        />
      )}

      {showDatePicker && (
        <DateTimePicker
          value={newPlayerData.uscfExpiration}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowDatePicker(false);
            if (selectedDate) {
              setNewPlayerData(prev => ({...prev, uscfExpiration: selectedDate}));
            }
          }}
        />
      )}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    backdropFilter: 'blur(10px)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textAlign: 'center',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  tournamentInfo: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backdropFilter: 'blur(10px)',
  },
  tournamentName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tournamentDateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tournamentDate: {
    fontSize: 14,
    color: '#475569',
    marginLeft: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backdropFilter: 'blur(10px)',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  codeBlock: {
    marginBottom: 14,
  },
  codeBlockLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  codeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  codeInputApplied: {
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4',
    color: '#16a34a',
  },
  codeApplyBtn: {
    backgroundColor: ACCENT_CYAN,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeApplyBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  codeRemoveBtn: {
    backgroundColor: '#fef2f2',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeErrorText: {
    color: '#dc2626',
    fontSize: 12,
    marginTop: 6,
  },
  codeSuccessText: {
    color: '#16a34a',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  totalBreakdownBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  totalBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  totalBreakdownLabel: {
    fontSize: 13,
    color: '#475569',
  },
  totalBreakdownValue: {
    fontSize: 13,
    color: '#475569',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  searchLoader: {
    marginLeft: 8,
  },
  searchResults: {
    marginBottom: 16,
  },
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  selectedPlayerCard: {
    backgroundColor: '#e8f5e8',
    borderWidth: 2,
    borderColor: '#7AC143',
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  playerDetails: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  playerRating: {
    fontSize: 14,
    color: '#666',
  },
  newPlayerButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 1)',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  newPlayerButtonText: {
    color: '#E55100',
    fontSize: 16,
    fontWeight: 'bold',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  inputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  inputHalf: {
    flex: 0.48,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#0f172a',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  readOnlyInput: {
    backgroundColor: '#f1f5f9',
    color: '#64748b',
    borderColor: '#e2e8f0',
  },
  inputDisabled: {
    backgroundColor: '#f8fafc',
    color: '#94a3b8',
  },
  uscfInputContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  uscfLoader: {
    position: 'absolute',
    right: 12,
  },
  ratingContainer: {
    position: 'relative',
  },
  ratingLoader: {
    position: 'absolute',
    right: 12,
    top: 12,
  },
  statusButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusButton: {
    flex: 0.48,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 1)',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  statusButtonActive: {
    backgroundColor: '#2E7D32',
    borderColor: '#2E7D32',
    shadowColor: 'rgba(0, 0, 0, 0.5)',
  },
  statusButtonText: {
    fontSize: 16,
    color: '#E55100',
    fontWeight: 'bold',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  statusButtonTextActive: {
    color: '#fff',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  submitButton: {
    margin: 16,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  submitButtonDisabled: {
    elevation: 0,
    shadowOpacity: 0,
  },
  submitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
  },
  submitText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  // On-Spot Registration Header Styles
  onSpotHeader: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    borderLeftWidth: 4,
    borderLeftcolor: ACCENT_CYAN,
  },
  headerIconContainer: {
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  pulseContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundcolor: ACCENT_CYAN,
    position: 'absolute',
  },
  headerTextContainer: {
    alignItems: 'center',
  },
  onSpotTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  onSpotSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  statusBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  // Waiting Screen Styles
  waitingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  waitingCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
    width: '100%',
    maxWidth: 350,
  },
  iconContainer: {
    marginBottom: 20,
  },
  waitingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#f52408ff',
    textAlign: 'center',
    marginBottom: 12,
  },
  waitingSubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 22,
  },
  tournamentDateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    width: '100%',
  },
  dateInfo: {
    marginLeft: 12,
  },
  dateLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  dateValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  countdownCard: {
    backgroundColor: '#fff5f0',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    width: '100%',
    borderWidth: 1,
    borderColor: '#ffe4d6',
  },
  countdownLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: ACCENT_CYAN,
    textAlign: 'center',
    marginBottom: 8,
  },
  countdownSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#f0f8ff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 30,
    width: '100%',
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#666',
    marginLeft: 12,
    lineHeight: 20,
  },
  backToListButton: {
    borderRadius: 12,
    overflow: 'hidden',
    width: '100%',
  },
  backToListGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  backToListText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  payActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
    gap: 12,
  },
  payActionText: { flex: 1 },
  payActionTitle: { fontSize: 15, fontWeight: '700', color: '#fff' },
  payActionDesc: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  paymentMethodContainer: {
    marginTop: 8,
  },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 1)',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  paymentOptionSelected: {
    borderColor: '#2E7D32',
    backgroundColor: 'rgba(46, 125, 50, 0.1)',
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioButtonSelected: {
    bordercolor: ACCENT_CYAN,
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundcolor: ACCENT_CYAN,
  },
  paymentOptionText: {
    fontSize: 16,
    color: '#E55100',
    fontWeight: '600',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  paymentOptionTextSelected: {
    color: '#2E7D32',
    fontWeight: '700',
    textShadowColor: 'rgba(255, 255, 255, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  paymentMethodDisabled: {
    opacity: 0.5,
  },
  paymentOptionDisabled: {
    backgroundColor: '#f5f5f5',
    borderColor: '#d0d0d0',
  },
  dateText: {
    fontSize: 16,
    color: '#333',
    paddingVertical: 2,
  },
  pickerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerText: {
    fontSize: 16,
    color: '#333',
  },
  placeholderText: {
    color: '#999',
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    width: '80%',
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  shirtSizeList: {
    maxHeight: 300,
  },
  shirtSizeOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  selectedShirtSize: {
    backgroundColor: '#fff5f0',
  },
  shirtSizeText: {
    fontSize: 16,
    color: '#333',
  },
  selectedShirtSizeText: {
    color: ACCENT_CYAN,
    fontWeight: '600',
  },
});

export default RegisterParticipantScreen;
