import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen light theme (elderly-friendly)
const BRAND_ORANGE = '#f58220';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7ac143';

const PlayerDetailScreen = ({ navigation, route }) => {
  const { playerId } = route.params;
  const [player, setPlayer] = useState(null);
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('player'); // 'player' or 'tournaments'
  const [updatingRating, setUpdatingRating] = useState(false);

  useEffect(() => {
    fetchPlayerDetails();
    fetchPlayerTournaments();
  }, [playerId]);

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
      const formData1 = new URLSearchParams();
      formData1.append('memid', uscfId);
      formData1.append('mode', 'Lookup');
      
      // console.log(`🔍 Attempting lookup for ${uscfId} with mode=Lookup`);
      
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

        // Method 3: Try another direct POST without initial GET
        if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
          // console.log(`🔄 Trying direct POST method...`);
          
          const directResponse = await fetch('https://www.uschess.org/msa/thin.php', {
            method: 'POST',
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.5',
              'Connection': 'keep-alive',
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: formData1.toString()
          });
          
          if (directResponse.ok) {
            const directHtmlData = await directResponse.text();
            // console.log(`📋 Direct POST contains data:`, directHtmlData.includes(`value='${uscfId}'`) || directHtmlData.includes(`value="${uscfId}"`));
            
            if (directHtmlData.includes(`value='${uscfId}'`) || directHtmlData.includes(`value="${uscfId}"`)) {
              response = directResponse;
              htmlData = directHtmlData;
              // console.log(`✅ Direct POST method successful for ${uscfId}`);
            }
          }
        }
      }

      if (response.ok) {
        // console.log(`   - Response status: ${response.status}`);
        // console.log(`   - HTML length: ${htmlData.length}`);
        // console.log(`   - Contains USCF ID: ${htmlData.includes(`value='${uscfId}'`) || htmlData.includes(`value="${uscfId}"`)}`);
        
        // Check if we got a successful lookup by verifying the USCF ID is populated
        if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
          // console.log(`❌ Form submission failed - USCF ID ${uscfId} not found in response`);
          return null;
        }

        // console.log(`✅ Successful lookup confirmed for ${uscfId}`);
        
        // Check first if rating field exists but is empty (unrated player)
        const hasData = htmlData.includes('value=\'') && !htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"]/) && htmlData.match(/name=['"]rating1['"][^>]*value=['"][^'"]+['"]/);
        
        if (!hasData) {
          const emptyRating = htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"][^>]*>/i);
          if (emptyRating) {
            // console.log(`USCF ID ${uscfId} found but no rating available`);
            return null;
          }
        }

        // Enhanced parsing logic for Regular Rating
        // Try multiple regex patterns to catch different HTML structures
        // Method 1: Look for table row containing "Reg. Rating" text
        const regRatingMatch1 = htmlData.match(/<tr[^>]*>[\s\S]*?Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/tr>/i);
        
        // Method 2: Direct input field matching (most common)
        const regRatingMatch2 = htmlData.match(/<input[^>]*name=['"]rating1['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 3: Table cell approach
        const regRatingMatch3 = htmlData.match(/<td[^>]*>\s*Reg\.\s*Rating\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
        
        // Method 4: Generic "Reg. Rating" followed by input
        const regRatingMatch4 = htmlData.match(/Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 5: Input without quotes in name attribute
        const regRatingMatch5 = htmlData.match(/<input[^>]*name=rating1[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Method 6: Alternative text variations
        const regRatingMatch6 = htmlData.match(/Regular\s+Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);

        // Debug all methods
        // console.log(`Method 1 result:`, regRatingMatch1 ? regRatingMatch1[1] : 'No match');
        // console.log(`Method 2 result:`, regRatingMatch2 ? regRatingMatch2[1] : 'No match');
        // console.log(`Method 3 result:`, regRatingMatch3 ? regRatingMatch3[1] : 'No match');
        // console.log(`Method 4 result:`, regRatingMatch4 ? regRatingMatch4[1] : 'No match');
        // console.log(`Method 5 result:`, regRatingMatch5 ? regRatingMatch5[1] : 'No match');
        // console.log(`Method 6 result:`, regRatingMatch6 ? regRatingMatch6[1] : 'No match');
        
        // Try each method in order of reliability
        const ratingMethods = [
          { match: regRatingMatch2, method: 'Method 2 (Direct rating1 input)' },
          { match: regRatingMatch1, method: 'Method 1 (Table row with Reg. Rating)' },
          { match: regRatingMatch3, method: 'Method 3 (Table cell approach)' },
          { match: regRatingMatch4, method: 'Method 4 (Generic Reg. Rating)' },
          { match: regRatingMatch5, method: 'Method 5 (Unquoted name attribute)' },
          { match: regRatingMatch6, method: 'Method 6 (Regular Rating text)' }
        ];
        
        let regRatingMatch = null;
        let matchMethod = '';
        
        for (const ratingMethod of ratingMethods) {
          if (ratingMethod.match && ratingMethod.match[1] && ratingMethod.match[1].trim() !== '') {
            regRatingMatch = ratingMethod.match;
            matchMethod = ratingMethod.method;
            break;
          }
        }
        
        if (regRatingMatch && regRatingMatch[1] && regRatingMatch[1].trim() !== '') {
          const ratingValue = regRatingMatch[1].trim();
          // console.log(`USCF Rating found for ${uscfId}: "${ratingValue}" using ${matchMethod}`);
          
          // Extract date from rating if present (format: "1234*2024-01-15")
          const ratingDateMatch = ratingValue.match(/(\d{4}-\d{2}-\d{2})/);
          const ratingDate = ratingDateMatch ? ratingDateMatch[1] : new Date().toISOString().split('T')[0];
          
          // Log detailed information about rating extraction
          if (ratingDateMatch) {
            // console.log(`   App extracted: ${ratingValue}`);
            // console.log(`   Rating date: ${ratingDate}`);
            // console.log(`   Note: App uses current date, website may show different rating if using older supplement date`);
            // console.log(`   Rating changes over time - this explains potential discrepancies between website and app`);
          }
          
          // Extract only numeric rating, removing asterisks and date suffixes
          const numericRatingMatch = ratingValue.match(/^(\d+)/);
          if (numericRatingMatch && numericRatingMatch[1]) {
            const rating = parseInt(numericRatingMatch[1]);
            // console.log(`Parsed USCF Rating for ${uscfId}: ${rating} (as of ${ratingDate})`);
            
            // Additional validation - ensure we got a reasonable rating (between 100-3000)
            if (rating >= 100 && rating <= 3000) {
              return rating;
            } else {
              // console.log(`Invalid rating range for ${uscfId}: ${rating}`);
              return null;
            }
          }
        }

        // console.log(`No rating found for USCF ID: ${uscfId} (player exists but unrated)`);
        return null;
      }
      
      // console.log(`HTTP error fetching USCF rating for ${uscfId}: ${response.status}`);
      return null;
    } catch (error) {
      console.error(`Error fetching USCF rating for ID ${uscfId}:`, error);
      return null;
    }
  };

  // Function to update player rating with USCF data
  const updatePlayerRatingFromUSCF = async (playerData) => {
    if (!playerData || !playerData.uscf_id || isInvalidUSCFID(playerData.uscf_id)) {
      return playerData; // Return original data if no valid USCF ID
    }

    setUpdatingRating(true);
    try {
      // console.log(`Fetching USCF rating for player ${playerData.player_name} (ID: ${playerData.uscf_id})`);
      const uscfRating = await fetchUSCFRating(playerData.uscf_id);
      
      if (uscfRating) {
        // Update the database with the new USCF rating
        const updateResponse = await fetch(buildApiUrl(`players/${playerId}/update-rating`), {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rating: uscfRating
          })
        });

        if (updateResponse.ok) {
          const updateResult = await updateResponse.json();
          // console.log('Database update successful:', updateResult);
          
          // Return updated player data
          return {
            ...playerData,
            rating: uscfRating.toString(),
            uscf_rating: uscfRating,
            rating_source: 'USCF'
          };
        } else {
          const errorResult = await updateResponse.json();
          console.error('Database update failed:', errorResult);
          
          // Still return updated data locally even if database update fails
          return {
            ...playerData,
            rating: uscfRating.toString(),
            uscf_rating: uscfRating,
            rating_source: 'USCF (Local)'
          };
        }
      }
    } catch (error) {
      console.error(`Failed to update USCF rating for player ${playerId}:`, error);
    } finally {
      setUpdatingRating(false);
    }
    
    return playerData; // Return original data if update failed
  };

  const fetchPlayerDetails = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`players/${playerId}`));
      const data = await response.json();
      
      if (response.ok) {
        // Set the initial player data immediately - this will show the screen
        // console.log('Player data received:', JSON.stringify(data.player, null, 2));
        // console.log('Date of birth value:', data.player.date_of_birth);
        setPlayer(data.player);
        setLoading(false); // Stop the main loading spinner
        
        // Then automatically fetch and update USCF rating in the background
        // This will show the rating loading spinner only
        const updatedPlayer = await updatePlayerRatingFromUSCF(data.player);
        
        // Update player state with the latest rating data
        if (updatedPlayer !== data.player) {
          setPlayer(updatedPlayer);
          // console.log(`Player ${updatedPlayer.player_name} rating updated from USCF: ${updatedPlayer.rating}`);
        }
      } else {
        Alert.alert('Error', data.error || 'Failed to fetch player details');
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error fetching player details:', error);
      Alert.alert('Error', 'Network error. Please try again.');
      navigation.goBack();
    }
  };

  const fetchPlayerTournaments = async () => {
    try {
      setTournamentsLoading(true);
      const response = await fetch(buildApiUrl(`/players/${playerId}/tournaments`));
      const data = await response.json();
      
      if (response.ok) {
        setTournaments(data.tournaments || []);
      } else {
        console.error('Error fetching tournaments:', data.error);
        // Don't show alert for tournament fetch errors, just log them
        setTournaments([]);
      }
    } catch (error) {
      console.error('Error fetching player tournaments:', error);
      setTournaments([]);
    } finally {
      setTournamentsLoading(false);
    }
  };

  const formatDate = (dateString) => {
    // console.log('formatDate called with:', dateString, 'type:', typeof dateString);
    if (!dateString) {
      // console.log('No date string provided, returning N/A');
      return 'N/A';
    }
    const date = new Date(dateString);
    // console.log('Parsed date:', date, 'isValid:', !isNaN(date.getTime()));
    if (isNaN(date.getTime())) {
      // console.log('Invalid date, returning N/A');
      return 'N/A';
    }
    const formatted = date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    // console.log('Formatted date:', formatted);
    return formatted;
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

  const InfoCard = ({ title, children, icon }) => (
    <View style={styles.infoCard}>
      <View style={styles.cardHeader}>
        <Ionicons name={icon} size={24} color={ACCENT_CYAN} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      <View style={styles.cardContent}>
        {children}
      </View>
    </View>
  );

  const InfoRow = ({ label, value, icon }) => (
    <View style={styles.infoRow}>
      <View style={styles.infoLabel}>
        {icon && <Ionicons name={icon} size={18} color="#475569" style={styles.infoIcon} />}
        <Text style={styles.labelText}>{label}</Text>
      </View>
      <Text style={styles.valueText}>{value || 'N/A'}</Text>
    </View>
  );

  const TournamentCard = ({ tournament }) => (
    <View style={styles.tournamentCard}>
      <View style={styles.tournamentHeader}>
        <Text style={styles.tournamentName}>{tournament.name_of_tournament}</Text>
        <View style={[styles.statusBadge, 
          tournament.status === 'Active' ? styles.activeStatus : 
          tournament.status === 'Completed' ? styles.completedStatus : styles.defaultStatus
        ]}>
          <Text style={styles.statusText}>{tournament.status || 'Unknown'}</Text>
        </View>
      </View>
      
      <View style={styles.tournamentDetails}>
        <View style={styles.tournamentRow}>
          <Ionicons name="calendar-outline" size={16} color="#475569" />
          <Text style={styles.tournamentDetailText}>
            {formatDate(tournament.start_date)} 
            {tournament.end_date && tournament.end_date !== tournament.start_date && 
              ` - ${formatDate(tournament.end_date)}`
            }
          </Text>
        </View>
        
        {tournament.level && (
          <View style={styles.tournamentRow}>
            <Ionicons name="trophy-outline" size={16} color="#475569" />
            <Text style={styles.tournamentDetailText}>{tournament.level}</Text>
          </View>
        )}
        
        {tournament.tournament_type && (
          <View style={styles.tournamentRow}>
            <Ionicons name="grid-outline" size={16} color="#475569" />
            <Text style={styles.tournamentDetailText}>{tournament.tournament_type}</Text>
          </View>
        )}
        
        {tournament.entry_fee && (
          <View style={styles.tournamentRow}>
            <Ionicons name="cash-outline" size={16} color="#475569" />
            <Text style={styles.tournamentDetailText}>${tournament.entry_fee}</Text>
          </View>
        )}
      </View>
      
      {tournament.tournament_url && (
        <TouchableOpacity 
          style={styles.viewTournamentButton}
          onPress={() => {
            // Navigate to tournament details or open URL
            navigation.navigate('PublicTournamentDetail', { 
              tournamentId: tournament.tournament_id 
            });
          }}
        >
          <Ionicons name="arrow-forward" size={16} color={ACCENT_CYAN} />
          <Text style={styles.viewTournamentText}>View Details</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const TabButton = ({ title, tabKey, isActive, onPress }) => (
    <TouchableOpacity 
      style={[styles.tabButton, isActive && styles.activeTabButton]} 
      onPress={onPress}
    >
      <Text style={[styles.tabButtonText, isActive && styles.activeTabButtonText]}>
        {title}
      </Text>
    </TouchableOpacity>
  );

  const PlayerInfoTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      {/* Basic Information */}
      <InfoCard title="Basic Information" icon="person">
        <InfoRow 
          label="Player Name" 
          value={player.player_name}
          icon="person-outline"
        />
        <InfoRow 
          label="Date of Birth" 
          value={formatDate(player.date_of_birth)}
          icon="calendar-outline"
        />
        <InfoRow 
          label="Age" 
          value={calculateAge(player.date_of_birth) + ' years old'}
          icon="time-outline"
        />
        <InfoRow 
          label="Email" 
          value={player.email}
          icon="mail-outline"
        />
        <InfoRow 
          label="Phone" 
          value={player.phone}
          icon="call-outline"
        />
      </InfoCard>

      {/* Chess Information */}
      <InfoCard title="Chess Information" icon="game-controller">
        <View style={styles.ratingRow}>
          <InfoRow 
            label="Current Rating" 
            value={updatingRating ? 'Updating from USCF...' : (player.rating || 'Unrated')}
            icon={updatingRating ? "refresh" : "star-outline"}
          />
          {updatingRating && (
            <ActivityIndicator size="small" color={ACCENT_CYAN} style={styles.ratingLoader} />
          )}
          {player.rating_source === 'USCF' && (
            <Text style={styles.ratingSource}>✓ USCF</Text>
          )}
        </View>
        <InfoRow 
          label="USCF ID" 
          value={player.uscf_id || 'N/A'}
          icon="card-outline"
        />
        <InfoRow 
          label="US Chess Federation Expiration" 
          value={formatDate(player.us_chess_fed_expiration_date)}
          icon="time-outline"
        />
      </InfoCard>

      {/* Additional Information */}
      <InfoCard title="Additional Information" icon="information-circle">
        <InfoRow 
          label="Shirt Size" 
          value={player.shirt_size}
          icon="shirt-outline"
        />
        <InfoRow 
          label="Date Joined" 
          value={formatDate(player.created_date)}
          icon="person-add-outline"
        />
        <InfoRow 
          label="Last Updated" 
          value={formatDate(player.updated_date)}
          icon="refresh-outline"
        />
        <InfoRow 
          label="Last Updated By" 
          value={player.last_updated_by}
          icon="person-circle-outline"
        />
      </InfoCard>

      {/* System Information */}
      <InfoCard title="System Information" icon="settings">
        <InfoRow 
          label="Player ID" 
          value={player.player_id}
          icon="key-outline"
        />
      </InfoCard>

      <View style={styles.bottomSpacing} />
    </ScrollView>
  );

  const TournamentsTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      <InfoCard title="Tournament Participation" icon="trophy">
        {tournamentsLoading ? (
          <View style={styles.tournamentLoadingContainer}>
            <ActivityIndicator size="small" color={ACCENT_CYAN} />
            <Text style={styles.tournamentLoadingText}>Loading tournaments...</Text>
          </View>
        ) : tournaments.length > 0 ? (
          <>
            <Text style={styles.tournamentSummary}>
              Participated in {tournaments.length} tournament{tournaments.length !== 1 ? 's' : ''}
            </Text>
            {tournaments.map((tournament, index) => (
              <TournamentCard key={tournament.tournament_id || index} tournament={tournament} />
            ))}
          </>
        ) : (
          <View style={styles.noTournamentsContainer}>
            <Ionicons name="trophy-outline" size={48} color="#ccc" />
            <Text style={styles.noTournamentsText}>No tournament participation found</Text>
            <Text style={styles.noTournamentsSubText}>
              This player hasn't participated in any tournaments yet.
            </Text>
          </View>
        )}
      </InfoCard>

      <View style={styles.bottomSpacing} />
    </ScrollView>
  );

  if (loading) {
    return (
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientContainer}
      >
        <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Player Details</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading player details...</Text>
        </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (!player) {
    return (
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientContainer}
      >
        <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Player Details</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle" size={64} color="#ccc" />
          <Text style={styles.errorText}>Player not found</Text>
        </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Player Details</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Player Header */}
      <View style={styles.playerHeader}>
        <View style={styles.playerNameSection}>
          <Text style={styles.playerName}>{player.player_name}</Text>
          <View style={styles.ratingBadge}>
            <View style={styles.ratingBadgeContent}>
              <Text style={styles.ratingText}>
                {player.rating ? `Rating: ${player.rating}` : 'Unrated'}
              </Text>
              {updatingRating && (
                <ActivityIndicator 
                  size="small" 
                  color="#fff" 
                  style={styles.ratingBadgeLoader} 
                />
              )}
            </View>
            {player.rating_source === 'USCF' && (
              <Text style={styles.ratingBadgeSource}>✓ USCF</Text>
            )}
          </View>
        </View>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TabButton
          title="Player Info"
          tabKey="player"
          isActive={activeTab === 'player'}
          onPress={() => setActiveTab('player')}
        />
        <TabButton
          title="Tournaments"
          tabKey="tournaments"
          isActive={activeTab === 'tournaments'}
          onPress={() => setActiveTab('tournaments')}
        />
      </View>

      {/* Tab Content */}
      <View style={styles.contentContainer}>
        {activeTab === 'player' ? <PlayerInfoTab /> : <TournamentsTab />}
      </View>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  placeholder: {
    width: 34,
  },
  content: {
    flex: 1,
  },
  // Tab styles
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: '#0f172a',
  },
  tabButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#475569',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  activeTabButtonText: {
    color: '#0f172a',
  },
  contentContainer: {
    flex: 1,
  },
  tabContent: {
    flex: 1,
    paddingTop: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '500',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    marginTop: 16,
    fontSize: 18,
    color: '#1e293b',
    fontWeight: '600',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  playerHeader: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
  },
  playerNameSection: {
    alignItems: 'center',
  },
  playerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 12,
    textAlign: 'center',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ratingBadge: {
    backgroundColor: BRAND_GREEN,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 25,
  },
  ratingBadgeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingBadgeLoader: {
    marginLeft: 8,
  },
  ratingBadgeSource: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  ratingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  infoCard: {
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginLeft: 12,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  cardContent: {
    padding: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  infoLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  infoIcon: {
    marginRight: 8,
  },
  labelText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  valueText: {
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
    textShadowColor: 'rgba(255, 255, 255, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ratingRow: {
    marginBottom: 12,
  },
  ratingLoader: {
    marginLeft: 8,
    marginTop: 4,
  },
  ratingSource: {
    fontSize: 12,
    color: BRAND_GREEN,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'right',
  },
  bottomSpacing: {
    height: 20,
  },
  // Tournament card styles
  tournamentCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftcolor: ACCENT_CYAN,
  },
  tournamentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  tournamentName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    marginRight: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeStatus: {
    backgroundColor: BRAND_GREEN,
  },
  completedStatus: {
    backgroundColor: '#6c757d',
  },
  defaultStatus: {
    backgroundColor: '#ffc107',
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  tournamentDetails: {
    marginBottom: 8,
  },
  tournamentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  tournamentDetailText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
  },
  viewTournamentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e9ecef',
  },
  viewTournamentText: {
    fontSize: 14,
    color: ACCENT_CYAN,
    fontWeight: '600',
    marginLeft: 4,
  },
  tournamentLoadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  tournamentLoadingText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666',
  },
  tournamentSummary: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  noTournamentsContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  noTournamentsText: {
    fontSize: 16,
    color: '#999',
    marginTop: 12,
    fontWeight: '600',
  },
  noTournamentsSubText: {
    fontSize: 14,
    color: '#bbb',
    marginTop: 4,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});

export default PlayerDetailScreen;
