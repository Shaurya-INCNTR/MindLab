import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Image,
  Clipboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#ff8c00';
const ACCENT_CYAN = '#0284c7';

const STATUS_META = {
  registered: { label: 'Registered', color: '#059669', bg: '#ecfdf5' },
  waitlisted: { label: 'Waitlisted', color: '#d97706', bg: '#fffbeb' },
  dropped: { label: 'Dropped', color: '#dc2626', bg: '#fef2f2' },
};

const PAYMENT_META = {
  paid: { label: 'Paid', color: '#059669', bg: '#ecfdf5' },
  pending: { label: 'Payment Pending', color: '#d97706', bg: '#fffbeb' },
  refunded: { label: 'Refunded', color: '#64748b', bg: '#f1f5f9' },
};

const TournamentParticipantsScreen = ({ route, navigation }) => {
  const { tournament, tournamentId } = route.params;
  
  // Debug logging
  // // console.log(('TournamentParticipantsScreen loaded with params:', { tournament, tournamentId });
  
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [participantsCount, setParticipantsCount] = useState(0);
  const [fetchingRatings, setFetchingRatings] = useState(false);
  const [showDropModal, setShowDropModal] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [showCollectPaymentModal, setShowCollectPaymentModal] = useState(false);
  const [collectPaymentTarget, setCollectPaymentTarget] = useState(null);
  const [collectingPayment, setCollectingPayment] = useState(false);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [showPaypalQrModal, setShowPaypalQrModal] = useState(false);
  const [paypalLinkData, setPaypalLinkData] = useState(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    // // console.log(('TournamentParticipantsScreen: Loading participants for tournament:', tournamentId);
    loadParticipants();
  }, []);

  const loadParticipants = async () => {
    try {
      setLoading(true);
      const response = await authFetch(`/tournaments/${tournamentId}/participants/native`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });

      if (response.status === 200) {
        const data = await response.json();
        
        // // console.log(('Participants data received:', data);
        
        const participantsData = data.participants || [];
        // console.log(('Processing participants:', participantsData.length);
        // console.log(('Total count from API:', data.total_count);
        // console.log(('Data structure keys:', Object.keys(data));
        
        // Debug: log each participant's USCF ID and rating info
        participantsData.forEach((participant, index) => {
          // console.log((`Participant ${index + 1}: ${participant.player_name || participant.PLAYER_NAME} - USCF: ${participant.USCF_ID || participant.uscf_id}`);
        });
        
        // Initialize participants with loading state for USCF ratings
        const participantsWithLoadingState = participantsData.map(participant => {
          const uscfId = participant.USCF_ID || participant.uscf_id;
          return {
            ...participant,
            RATING_FETCHED: uscfId ? false : true // Set to false if has USCF_ID to show loading
          };
        });
        
        setParticipants(participantsWithLoadingState);
        const finalCount = data.total_count || participantsData.length;
        // console.log(('Setting participants count to:', finalCount);
        setParticipantsCount(finalCount);
        
        // Fetch USCF ratings in background
        if (participantsWithLoadingState.length > 0) {
          fetchUSCFRatingsProgressively(participantsWithLoadingState);
        }
        
      } else if (response.status === 500) {
        console.error('Server error (500) - Database cursor issue detected');
        setParticipants([]);
        setParticipantsCount(0);
        
        Alert.alert(
          'Server Error', 
          'There was a database issue on the server. Please try refreshing in a moment.',
          [{ text: 'OK' }]
        );
      } else {
        console.error('Failed to fetch participants - Status:', response.status);
        Alert.alert('Error', 'Failed to load participants. Please try again.');
      }
    } catch (error) {
      console.error('Error fetching participants:', error);
      Alert.alert('Network Error', 'Could not connect to server. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchUSCFRatingsProgressively = async (participantsList) => {
    setFetchingRatings(true);
    
    // Create array of promises for parallel fetching
    const fetchPromises = participantsList.map(async (participant, index) => {
      const uscfId = participant.USCF_ID || participant.uscf_id;
      
      if (uscfId) {
        try {
          // Add a small delay based on index to avoid overwhelming the server
          await new Promise(resolve => setTimeout(resolve, index * 200)); // 200ms delay between starts
          
         // // console.log((`Fetching USCF rating for: ${uscfId}`);
          const uscfData = await fetchUSCFRating(uscfId);
          
          if (uscfData) {
            const rating = uscfData.rating;
            const expirationDate = uscfData.expirationDate;
            
          //  // console.log((`Successfully fetched rating for ${uscfId}: ${rating}`);
            
            // Update the participant with the fetched rating
            setParticipants(prevParticipants => {
              const updatedParticipants = prevParticipants.map(p => {
                const pUscfId = p.USCF_ID || p.uscf_id;
                return pUscfId === uscfId 
                  ? { ...p, CURRENT_RATING: rating, RATING_FETCHED: true, USCF_EXPIRATION: expirationDate }
                  : p;
              });
              return sortParticipantsByRating(updatedParticipants);
            });
            
            // Save to database if participant has a player_id
            if (participant.player_id) {
              try {
                //// console.log((`Attempting to update rating for player ${participant.player_id} with rating: ${rating} (type: ${typeof rating})`);
                
                // Backend expects "UNRATED" string for unrated players, not null
                const updateResponse = await fetch(buildApiUrl(`players/${participant.player_id}/update-rating`), {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    rating: rating  // Send rating as-is: either numeric value or "UNRATED" string
                  })
                });
                
                if (updateResponse.ok) {
                  const successResult = await updateResponse.json();
                  //// console.log((`Successfully updated rating for player ${participant.player_id}: ${rating}`, successResult);
                } else {
                  const errorResult = await updateResponse.json();
                  console.error(`Failed to update database for player ${participant.player_id}:`, {
                    status: updateResponse.status,
                    error: errorResult,
                    sentRating: rating,
                    ratingType: typeof rating
                  });
                }
              } catch (dbError) {
                console.error(`Database update error for player ${participant.player_id}:`, dbError);
              }
            }
          } else {
           // // console.log((`No rating found for ${uscfId}`);
            // Mark as fetched even if no rating found
            setParticipants(prevParticipants => {
              const updatedParticipants = prevParticipants.map(p => {
                const pUscfId = p.USCF_ID || p.uscf_id;
                return pUscfId === uscfId 
                  ? { ...p, RATING_FETCHED: true }
                  : p;
              });
              return updatedParticipants;
            });
          }
          
        } catch (error) {
          console.error(`Error fetching rating for ${uscfId}:`, error);
          // Mark as fetched even on error to stop loading indicator
          setParticipants(prevParticipants => {
            const updatedParticipants = prevParticipants.map(p => {
              const pUscfId = p.USCF_ID || p.uscf_id;
              return pUscfId === uscfId 
                ? { ...p, RATING_FETCHED: true }
                : p;
            });
            return updatedParticipants;
          });
        }
      } else {
        // Mark participants without USCF ID as fetched
        setParticipants(prevParticipants => {
          const updatedParticipants = prevParticipants.map(p => {
            return p === participant
              ? { ...p, RATING_FETCHED: true }
              : p;
          });
          return updatedParticipants;
        });
      }
    });
    
    // Wait for all promises to complete
    await Promise.allSettled(fetchPromises);
    
    setFetchingRatings(false);
  };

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
        return null;
      }

      // Now submit the lookup form with the USCF ID
      const formData1 = new URLSearchParams();
      formData1.append('memid', uscfId);
      formData1.append('mode', 'Lookup');
      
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
      
      // If the first method doesn't work, try alternative approaches
      if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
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
          if (getHtmlData.includes(`value='${uscfId}'`) || getHtmlData.includes(`value="${uscfId}"`)) {
            response = getResponse;
            htmlData = getHtmlData;
          }
        }
      }
      
      // If still no luck, try without initial GET
      if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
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
          if (directHtmlData.includes(`value='${uscfId}'`) || directHtmlData.includes(`value="${uscfId}"`)) {
            response = directResponse;
            htmlData = directHtmlData;
          }
        }
      }

      if (response.ok) {
        // Check if we got a successful lookup by verifying the USCF ID is populated
        if (!htmlData.includes(`value='${uscfId}'`) && !htmlData.includes(`value="${uscfId}"`)) {
          return null;
        }
        
        // Check if we got a successful lookup
        const hasData = htmlData.includes('value=\'') && !htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"]/) && htmlData.match(/name=['"]rating1['"][^>]*value=['"][^'"]+['"]/);
        
        if (!hasData) {
          if (htmlData.includes('not found') || htmlData.includes('invalid') || htmlData.includes('error')) {
            return null;
          }
          
          const emptyRating = htmlData.match(/name=['"]rating1['"][^>]*value=['"]['"][^>]*>/i);
          if (emptyRating) {
            return null;
          }
        }
        
        // Enhanced parsing logic for Regular Rating
        const regRatingMatch1 = htmlData.match(/<tr[^>]*>[\s\S]*?Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/tr>/i);
        const regRatingMatch2 = htmlData.match(/<input[^>]*name=['"]rating1['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
        const regRatingMatch3 = htmlData.match(/<td[^>]*>\s*Reg\.\s*Rating\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
        const regRatingMatch4 = htmlData.match(/Reg\.\s*Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        const regRatingMatch5 = htmlData.match(/<input[^>]*name=rating1[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        const regRatingMatch6 = htmlData.match(/Regular\s+Rating[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
        
        // Try all methods in order of specificity
        let regRatingMatch = null;
        
        if (regRatingMatch1 && regRatingMatch1[1]) {
          regRatingMatch = regRatingMatch1;
        } else if (regRatingMatch2 && regRatingMatch2[1]) {
          regRatingMatch = regRatingMatch2;
        } else if (regRatingMatch3 && regRatingMatch3[1]) {
          regRatingMatch = regRatingMatch3;
        } else if (regRatingMatch4 && regRatingMatch4[1]) {
          regRatingMatch = regRatingMatch4;
        } else if (regRatingMatch5 && regRatingMatch5[1]) {
          regRatingMatch = regRatingMatch5;
        } else if (regRatingMatch6 && regRatingMatch6[1]) {
          regRatingMatch = regRatingMatch6;
        }
        
        if (regRatingMatch && regRatingMatch[1] && regRatingMatch[1].trim() !== '') {
          const ratingValue = regRatingMatch[1].trim();
          
          // Extract rating date for additional context
          const ratingDateMatch = ratingValue.match(/(\d{4}-\d{2}-\d{2})/);
          const ratingDate = ratingDateMatch ? ratingDateMatch[1] : 'Unknown date';
          
          // Extract only numeric rating, removing asterisks and date suffixes
          const numericRatingMatch = ratingValue.match(/^(\d+)/);
          if (numericRatingMatch && numericRatingMatch[1]) {
            const rating = parseInt(numericRatingMatch[1]);
            
            // Additional validation - ensure we got a reasonable rating (between 100-3000)
            if (rating >= 100 && rating <= 3000) {
              // Also extract USCF expiration date
              let expirationDate = null;
              
              const expPattern1 = htmlData.match(/<input[^>]*name=['"]exp['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern2 = htmlData.match(/<input[^>]*name=['"]expires['"][^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern3 = htmlData.match(/Expires[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>/i);
              const expPattern4 = htmlData.match(/<td[^>]*>\s*Expires\s*<\/td>\s*<td[^>]*>[\s\S]*?<input[^>]*value=['"]([^'"]*)['"][^>]*>[\s\S]*?<\/td>/i);
              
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
                    // Valid expiration date found
                  } else {
                    expirationDate = null;
                  }
                } catch (error) {
                  expirationDate = null;
                }
              }
              
              return { rating, expirationDate };
            }
          }
        }
        
        // Check for "UNRATED" status
        const unratedMatch = htmlData.match(/UNRATED|Unrated|unrated/i);
        if (unratedMatch) {
          return { rating: "UNRATED", expirationDate: null };
        }
        
        return null;
      }
    } catch (error) {
      console.error('Error fetching USCF rating:', error);
      return null;
    }
    
    return null;
  };

  // Helper function to check if USCF ID is invalid
  const isInvalidUSCFID = (uscfId) => {
    return !uscfId || uscfId === 'NA' || uscfId === 'N/A' || uscfId === '' || uscfId === '0';
  };

  const sortParticipantsByRating = (participantsList) => {
    return [...participantsList].sort((a, b) => {
      const ratingA = parseInt(a.CURRENT_RATING) || 0;
      const ratingB = parseInt(b.CURRENT_RATING) || 0;
      return ratingB - ratingA; // Descending order (highest first)
    });
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadParticipants();
  };

  const handleParticipantPress = (participant) => {
    if (participant.player_id) {
      navigation.navigate('PlayerDetail', { playerId: participant.player_id });
    } else {
      Alert.alert(
        'Player Not Found', 
        'This participant is not properly linked to a player record. Please contact an administrator.',
        [{ text: 'OK' }]
      );
    }
  };

  const participantId = (item) => item.participant_id;

  const updateLocalParticipant = (participant_id, patch) => {
    setParticipants(prev => prev.map(p => (
      participantId(p) === participant_id ? { ...p, ...patch } : p
    )));
  };

  const executeDrop = async (participant, refundRequested) => {
    const id = participantId(participant);
    setShowDropModal(false);
    setActionLoadingId(id);
    try {
      const response = await authFetch(`/tournaments/${tournamentId}/participants/${id}/drop`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refund_requested: refundRequested }),
      });
      const data = await response.json();
      if (response.ok) {
        updateLocalParticipant(id, { status: 'dropped', dropped_at: new Date().toISOString(), ...(refundRequested ? { PAYMENT_STATUS: 'Refunded' } : {}) });
        if (data.promoted_from_waitlist) {
          updateLocalParticipant(data.promoted_from_waitlist.participant_id, { status: 'registered' });
        }
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to drop participant.');
      }
    } catch (error) {
      console.error('Error dropping participant:', error);
      WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
    } finally {
      setActionLoadingId(null);
      setDropTarget(null);
    }
  };

  // Only ask about a refund when the player actually paid -- if they never
  // paid (or were already refunded) there's nothing to refund, so just drop
  // them with a plain confirm instead of the refund-choice modal.
  const openDropModal = (participant) => {
    const hasPaid = (participant.PAYMENT_STATUS || '').toLowerCase() === 'paid';
    if (!hasPaid) {
      const name = participant.player_name || 'this player';
      WebCompatibleAlert.alert(
        'Drop Player?',
        `Remove ${name} from the roster? If a spot opens up, the next waitlisted player will be promoted automatically.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Drop', style: 'destructive', onPress: () => executeDrop(participant, false) },
        ]
      );
      return;
    }
    setDropTarget(participant);
    setShowDropModal(true);
  };

  const performDrop = (refundRequested) => {
    if (!dropTarget) return;
    executeDrop(dropTarget, refundRequested);
  };

  const handlePromote = (participant) => {
    const id = participantId(participant);
    const name = participant.player_name || 'this player';
    WebCompatibleAlert.alert(
      'Promote from Waitlist?',
      `Move ${name} from the waitlist to registered?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Promote',
          onPress: async () => {
            setActionLoadingId(id);
            try {
              const response = await authFetch(`/tournaments/${tournamentId}/participants/${id}/promote`, { method: 'PUT' });
              const data = await response.json();
              if (response.ok) {
                updateLocalParticipant(id, { status: 'registered' });
              } else {
                WebCompatibleAlert.alert('Error', data.message || data.error || 'Failed to promote participant.');
              }
            } catch (error) {
              console.error('Error promoting participant:', error);
              WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ]
    );
  };

  // A player dropped before ever paying has nothing to "reinstate" -- send
  // staff to the normal registration screen instead, which upserts a fresh
  // registration straight over this same dropped row.
  const handleReenroll = (participant) => {
    const id = participantId(participant);
    const name = participant.player_name || 'this player';
    const neverPaid = (participant.PAYMENT_STATUS || '').toLowerCase() === 'pending';
    const wasRefunded = (participant.PAYMENT_STATUS || '').toLowerCase() === 'refunded';

    if (neverPaid) {
      WebCompatibleAlert.alert(
        'Register Again',
        `${name} was dropped before paying, so there's no payment to reinstate. Register them again from the tournament registration screen.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Register Again', onPress: () => navigation.navigate('RegisterParticipant', { tournament }) },
        ]
      );
      return;
    }

    WebCompatibleAlert.alert(
      'Re-enroll Player?',
      wasRefunded
        ? `${name} was previously refunded. Re-enrolling will reset their payment status to Pending so you can collect payment again. Continue?`
        : `Add ${name} back onto the tournament roster?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Re-enroll',
          onPress: async () => {
            setActionLoadingId(id);
            try {
              const response = await authFetch(`/tournaments/${tournamentId}/participants/${id}/reenroll`, { method: 'PUT' });
              const data = await response.json();
              if (response.ok) {
                updateLocalParticipant(id, {
                  status: data.status,
                  dropped_at: null,
                  ...(data.payment_status_reset ? { PAYMENT_STATUS: 'Pending' } : {}),
                });
              } else {
                WebCompatibleAlert.alert('Error', data.message || data.error || 'Failed to re-enroll participant.');
              }
            } catch (error) {
              console.error('Error re-enrolling participant:', error);
              WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ]
    );
  };

  const openCollectPaymentModal = (participant) => {
    setCollectPaymentTarget(participant);
    setShowCollectPaymentModal(true);
  };

  const handleCollectCashOrCard = async (method) => {
    if (!collectPaymentTarget) return;
    const id = participantId(collectPaymentTarget);
    setCollectingPayment(true);
    try {
      const response = await authFetch(`/admin/tournaments/registrations/${id}/payment`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: 'paid', payment_method: method }),
      });
      const data = await response.json();
      if (response.ok) {
        updateLocalParticipant(id, { PAYMENT_STATUS: 'Paid', PAYMENT_METHOD: method });
        setShowCollectPaymentModal(false);
        setCollectPaymentTarget(null);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to record payment.');
      }
    } catch (error) {
      console.error('Error recording payment:', error);
      WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
    } finally {
      setCollectingPayment(false);
    }
  };

  const handleGeneratePaypalLink = async () => {
    if (!collectPaymentTarget) return;
    const id = participantId(collectPaymentTarget);
    setGeneratingPaypalLink(true);
    setLinkCopied(false);
    try {
      const response = await authFetch(`/admin/tournaments/registrations/${id}/generate-paypal-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setPaypalLinkData({ ...data, participant_id: id });
        setShowCollectPaymentModal(false);
        setShowPaypalQrModal(true);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate PayPal link.');
      }
    } catch (error) {
      console.error('Error generating PayPal link:', error);
      WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  // silent=true is used by the auto-poll effect below — it must not pop an
  // alert every few seconds just because the player hasn't paid yet, only
  // once the payment actually clears.
  const handleCheckPaypalPayment = async (silent = false) => {
    if (!paypalLinkData?.participant_id) return;
    if (!silent) setCheckingPayment(true);
    try {
      const response = await authFetch(`/admin/tournaments/registrations/${paypalLinkData.participant_id}/check-payment`);
      const data = await response.json();
      if (response.ok && data.success) {
        if ((data.payment_status || '').toLowerCase() === 'paid') {
          updateLocalParticipant(paypalLinkData.participant_id, { PAYMENT_STATUS: 'Paid', PAYMENT_METHOD: 'paypal' });
          WebCompatibleAlert.alert('Payment Received!', 'The player has completed their PayPal payment.');
          setShowPaypalQrModal(false);
          setPaypalLinkData(null);
        } else if (!silent) {
          WebCompatibleAlert.alert('Payment Pending', 'The player has not completed payment yet.');
        }
      } else if (!silent) {
        WebCompatibleAlert.alert('Error', data.error || 'Could not check payment status.');
      }
    } catch (error) {
      console.error('Error checking PayPal payment:', error);
      if (!silent) WebCompatibleAlert.alert('Network Error', 'Could not connect to server.');
    } finally {
      if (!silent) setCheckingPayment(false);
    }
  };

  // Auto-poll while the QR modal is open — the player pays on their own
  // phone, a separate device from this screen, so there's no browser
  // callback to tell us when they're done. Poll every 4s for up to 10
  // minutes instead of relying on staff to remember to hit "Check Payment
  // Status" themselves.
  useEffect(() => {
    if (!showPaypalQrModal || !paypalLinkData?.participant_id) return undefined;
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
  }, [showPaypalQrModal, paypalLinkData?.participant_id]);

  const copyPaypalLink = () => {
    if (!paypalLinkData?.payment_link) return;
    Clipboard.setString(paypalLinkData.payment_link);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 3000);
  };

  const renderParticipant = ({ item }) => {
    const status = item.status || 'registered';
    const meta = STATUS_META[status] || STATUS_META.registered;
    const id = participantId(item);
    const isBusy = actionLoadingId === id;
    const paymentStatus = (item.PAYMENT_STATUS || 'pending').toLowerCase();
    const isRefunded = paymentStatus === 'refunded';
    const isPaymentPending = paymentStatus === 'pending';
    const paymentMeta = PAYMENT_META[paymentStatus] || PAYMENT_META.pending;

    return (
      <View style={styles.participantCard}>
        <TouchableOpacity
          style={styles.participantRow}
          onPress={() => handleParticipantPress(item)}
        >
          <View style={styles.participantInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.participantName}>
                {item.PARTICIPANT_NAME || item.player_name || `${item.FIRST_NAME || ''} ${item.LAST_NAME || ''}`.trim() || 'Unknown Player'}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: meta.color }]}>{meta.label}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: paymentMeta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: paymentMeta.color }]}>{paymentMeta.label}</Text>
              </View>
            </View>
            <Text style={styles.participantEmail}>{item.EMAIL || item.email || 'No email'}</Text>
            <Text style={styles.participantDate}>
              USCF ID: {item.USCF_ID || item.uscf_id || 'Not provided'}
            </Text>
            {(item.PHONE || item.phone) && (
              <Text style={styles.participantPhone}>Phone: {item.PHONE || item.phone}</Text>
            )}
            {status === 'dropped' && (
              <Text style={styles.droppedByNote}>
                Dropped{item.last_updated_by ? ` by ${item.last_updated_by}` : ''}
                {item.dropped_at ? ` on ${new Date(item.dropped_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
              </Text>
            )}
            {status === 'dropped' && isRefunded && (
              <Text style={styles.refundedNote}>Refund processed</Text>
            )}
          </View>
          <View style={styles.participantRating}>
            <Text style={styles.ratingLabel}>Rating</Text>
            {item.RATING_FETCHED === false ? (
              <View style={{ alignItems: 'center' }}>
                <ActivityIndicator size="small" color={ACCENT_CYAN} />
                <Text style={[styles.ratingValue, { fontSize: 10, color: '#666' }]}>Loading...</Text>
              </View>
            ) : (
              <Text style={styles.ratingValue}>
                {item.CURRENT_RATING || item.RATING || item.rating || 'Unrated'}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94a3b8" />
        </TouchableOpacity>

        <View style={styles.actionsRow}>
          {isBusy ? (
            <ActivityIndicator size="small" color={ACCENT_CYAN} />
          ) : (
            <>
              {isPaymentPending && status !== 'dropped' && (
                <TouchableOpacity style={[styles.actionBtn, styles.collectBtn]} onPress={() => openCollectPaymentModal(item)}>
                  <Ionicons name="cash-outline" size={16} color="#059669" />
                  <Text style={styles.collectBtnText}>Collect Payment</Text>
                </TouchableOpacity>
              )}
              {status === 'registered' && (
                <TouchableOpacity style={[styles.actionBtn, styles.dropBtn]} onPress={() => openDropModal(item)}>
                  <Ionicons name="person-remove-outline" size={16} color="#dc2626" />
                  <Text style={styles.dropBtnText}>Drop</Text>
                </TouchableOpacity>
              )}
              {status === 'waitlisted' && (
                <>
                  <TouchableOpacity style={[styles.actionBtn, styles.promoteBtn]} onPress={() => handlePromote(item)}>
                    <Ionicons name="arrow-up-circle-outline" size={16} color="#059669" />
                    <Text style={styles.promoteBtnText}>Promote</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.dropBtn]} onPress={() => openDropModal(item)}>
                    <Ionicons name="person-remove-outline" size={16} color="#dc2626" />
                    <Text style={styles.dropBtnText}>Drop</Text>
                  </TouchableOpacity>
                </>
              )}
              {status === 'dropped' && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.reenrollBtn]}
                  onPress={() => handleReenroll(item)}
                >
                  <Ionicons name="person-add-outline" size={16} color={ACCENT_CYAN} />
                  <Text style={styles.reenrollBtnText}>{isPaymentPending ? 'Register Again' : 'Re-enroll'}</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>
    );
  };

  // Plain ScrollView + manual grouping instead of SectionList -- on the web
  // target, SectionList/VirtualizedList has intermittently failed to render
  // a section's rows (the header shows the correct count, but no items)
  // while everything else on the screen works fine. A plain scroll view
  // sidesteps that whole class of bug and matches the pattern already used
  // by AdminGroupEnrollmentScreen.js / CampAdminDetailScreen.js's rosters.
  const rosterSections = [
    { key: 'registered', title: 'Registered', data: participants.filter(p => (p.status || 'registered') === 'registered') },
    { key: 'waitlisted', title: 'Waitlisted', data: participants.filter(p => p.status === 'waitlisted') },
    { key: 'dropped', title: 'Dropped Players', data: participants.filter(p => p.status === 'dropped') },
  ].filter(s => s.data.length > 0);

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
        <Text style={styles.headerTitle}>Participants</Text>
        <TouchableOpacity 
          onPress={() => navigation.navigate('RegisterParticipant', { tournament })}
          style={styles.addButton}
        >
          <Ionicons name="add" size={24} color="#0f172a" />
        </TouchableOpacity>
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{participantsCount}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: STATUS_META.waitlisted.color }]}>
            {participants.filter(p => p.status === 'waitlisted').length}
          </Text>
          <Text style={styles.statLabel}>Waitlisted</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, { color: STATUS_META.dropped.color }]}>
            {participants.filter(p => p.status === 'dropped').length}
          </Text>
          <Text style={styles.statLabel}>Dropped</Text>
        </View>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ACCENT_CYAN]}
          />
        }
      >
        {rosterSections.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={64} color="#94a3b8" />
            <Text style={styles.emptyText}>No participants yet</Text>
            <Text style={styles.emptySubtext}>
              Participants will appear here once they register
            </Text>
          </View>
        ) : (
          rosterSections.map(section => (
            <View key={section.key}>
              <Text style={styles.sectionHeader}>{section.title} ({section.data.length})</Text>
              {section.data.map((item, index) => (
                <View key={participantId(item)?.toString() || item.USCF_ID?.toString() || item.EMAIL || `${section.key}_${index}`}>
                  {renderParticipant({ item })}
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={showDropModal} transparent animationType="fade" onRequestClose={() => setShowDropModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Ionicons name="person-remove-outline" size={32} color="#dc2626" style={{ alignSelf: 'center', marginBottom: 10 }} />
            <Text style={styles.modalTitle}>Drop Player?</Text>
            <Text style={styles.modalMessage}>
              {dropTarget ? `Remove ${dropTarget.player_name || 'this player'} from the roster?` : ''}
              {'\n\n'}If a spot opens up, the next waitlisted player will be promoted automatically.
            </Text>
            <TouchableOpacity
              style={[styles.modalBtn, { backgroundColor: '#dc2626', marginBottom: 10 }]}
              onPress={() => performDrop(false)}
            >
              <Text style={styles.modalBtnText}>Drop (No Refund)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, { backgroundColor: '#7c2d12', marginBottom: 10 }]}
              onPress={() => performDrop(true)}
            >
              <Text style={styles.modalBtnText}>Drop & Mark Refunded</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setShowDropModal(false); setDropTarget(null); }} style={{ paddingVertical: 8, alignItems: 'center' }}>
              <Text style={{ color: '#64748b', fontSize: 14, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showCollectPaymentModal} transparent animationType="fade" onRequestClose={() => setShowCollectPaymentModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Ionicons name="cash-outline" size={32} color="#059669" style={{ alignSelf: 'center', marginBottom: 10 }} />
            <Text style={styles.modalTitle}>Collect Payment</Text>
            <Text style={styles.modalMessage}>
              {collectPaymentTarget
                ? `${collectPaymentTarget.player_name || 'This player'} owes $${parseFloat(collectPaymentTarget.PAYMENT_AMOUNT || 0).toFixed(2)} for this tournament.`
                : ''}
            </Text>
            {(collectingPayment || generatingPaypalLink) ? (
              <ActivityIndicator size="large" color={ACCENT_CYAN} style={{ marginVertical: 20 }} />
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: '#059669', marginBottom: 10 }]}
                  onPress={() => handleCollectCashOrCard('cash')}
                >
                  <Ionicons name="cash" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.modalBtnText}>Accept Cash</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: '#2563eb', marginBottom: 10 }]}
                  onPress={() => handleCollectCashOrCard('card')}
                >
                  <Ionicons name="card" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.modalBtnText}>Accept Card</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: '#0070BA', marginBottom: 10 }]}
                  onPress={handleGeneratePaypalLink}
                >
                  <Ionicons name="logo-paypal" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.modalBtnText}>PayPal (QR Code)</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              onPress={() => { setShowCollectPaymentModal(false); setCollectPaymentTarget(null); }}
              style={{ paddingVertical: 8, alignItems: 'center' }}
            >
              <Text style={{ color: '#64748b', fontSize: 14, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showPaypalQrModal} transparent animationType="fade" onRequestClose={() => setShowPaypalQrModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { paddingBottom: 24 }]}>
            <Ionicons name="logo-paypal" size={32} color="#0070BA" style={{ alignSelf: 'center', marginBottom: 10 }} />
            <Text style={styles.modalTitle}>Scan to Pay</Text>
            {paypalLinkData && (
              <>
                <Text style={styles.modalMessage}>
                  {paypalLinkData.player_name} — ${parseFloat(paypalLinkData.amount || 0).toFixed(2)}
                </Text>
                {paypalLinkData.payment_link && (
                  <View style={{ alignItems: 'center', marginBottom: 14 }}>
                    <View style={{ padding: 10, backgroundColor: '#fff', borderRadius: 12 }}>
                      <Image
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLinkData.payment_link)}` }}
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
                  style={[styles.modalBtn, { backgroundColor: '#0070BA', marginBottom: 10 }]}
                  onPress={copyPaypalLink}
                >
                  <Ionicons name={linkCopied ? 'checkmark-circle' : 'copy-outline'} size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.modalBtnText}>{linkCopied ? 'Copied!' : 'Copy Link'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: '#059669', marginBottom: 10 }]}
                  onPress={() => handleCheckPaypalPayment(false)}
                  disabled={checkingPayment}
                >
                  {checkingPayment ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={18} color="#fff" style={{ marginRight: 8 }} />
                      <Text style={styles.modalBtnText}>Check Payment Status</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              onPress={() => { setShowPaypalQrModal(false); setPaypalLinkData(null); }}
              style={{ paddingVertical: 8, alignItems: 'center' }}
            >
              <Text style={{ color: '#64748b', fontSize: 14, fontWeight: '600' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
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
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  addButton: {
    padding: 8,
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    padding: 16,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  statLabel: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: 16,
  },
  participantCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    padding: 16,
    marginBottom: 12,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  participantInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  participantName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  refundedNote: {
    fontSize: 12,
    color: '#dc2626',
    fontWeight: '600',
    marginTop: 4,
  },
  droppedByNote: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  participantEmail: {
    fontSize: 14,
    color: '#475569',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  participantDate: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  participantPhone: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  participantRating: {
    alignItems: 'center',
    marginRight: 12,
  },
  ratingLabel: {
    fontSize: 12,
    color: '#475569',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ratingValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1e293b',
    marginTop: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginTop: 8,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  dropBtn: {
    backgroundColor: '#fef2f2',
  },
  dropBtnText: {
    color: '#dc2626',
    fontWeight: '600',
    fontSize: 13,
  },
  promoteBtn: {
    backgroundColor: '#ecfdf5',
  },
  promoteBtnText: {
    color: '#059669',
    fontWeight: '600',
    fontSize: 13,
  },
  reenrollBtn: {
    backgroundColor: '#e0f2fe',
  },
  reenrollBtnText: {
    color: ACCENT_CYAN,
    fontWeight: '600',
    fontSize: 13,
  },
  collectBtn: {
    backgroundColor: '#ecfdf5',
  },
  collectBtnText: {
    color: '#059669',
    fontWeight: '600',
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 18,
  },
  modalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  modalBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default TournamentParticipantsScreen;
