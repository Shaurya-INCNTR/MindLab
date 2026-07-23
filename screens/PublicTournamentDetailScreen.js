import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
  ActivityIndicator,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme
const BRAND_ORANGE = '#f58220';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7ac143';

const PublicTournamentDetailScreen = ({ route, navigation }) => {
  const { tournamentId } = route.params;
  const [tournament, setTournament] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTournamentDetails();
  }, []);

  const fetchTournamentDetails = async () => {
    try {
      setLoading(true);
      const response = await fetch(buildApiUrl(`/public/tournaments/${tournamentId}`));
      const data = await response.json();
      
      if (response.ok) {
        setTournament(data.tournament);
      } else {
        Alert.alert('Error', data.error || 'Failed to fetch tournament details');
      }
    } catch (error) {
      console.error('Error fetching tournament:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = () => {
    navigation.navigate('TournamentRegistration', { tournamentId });
  };

  const handleLocationPress = async () => {
    const location = "South Jersey Innovation Center, Cherry Hill, NJ";
    const encodedLocation = encodeURIComponent(location);
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodedLocation}`;
    
    try {
      const supported = await Linking.canOpenURL(mapsUrl);
      if (supported) {
        await Linking.openURL(mapsUrl);
      } else {
        Alert.alert('Error', 'Cannot open Google Maps');
      }
    } catch (error) {
      console.error('Error opening maps:', error);
      Alert.alert('Error', 'Failed to open location in maps');
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatTime = (timeString) => {
    if (!timeString) return 'N/A';
    return timeString.toString();
  };

  const _REMOVED_extractFromPlainTextJotForm = (html) => {
    try {
      const content = {};
      
      // Helper function to clean text
      const cleanText = (text) => {
        if (!text) return '';
        return text
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\\u002F/g, '/')
          .replace(/\\u0020/g, ' ')
          .replace(/\\r\\n/g, ' ')
          .replace(/\\n/g, ' ')
          .replace(/\\"/g, '"')
          .replace(/\\\//g, '/')
          .replace(/<[^>]*>/g, '')
          // Remove JSON fragments more aggressively
          .replace(/,null,null,null/g, '')
          .replace(/,null/g, '')
          .replace(/null,/g, '')
          .replace(/\"[^\"]*\":/g, '')
          .replace(/\"[^\"]*\"/g, '')
          .replace(/\{[^}]*\}/g, '')
          .replace(/\[[^\]]*\]/g, '')
          .replace(/control_[a-zA-Z]+/g, '')
          .replace(/confirmandnbsppay/g, '')
          .replace(/[0-9]{2,3}[A-Za-z]+and[A-Za-z]+Pay/g, '')
          .replace(/,\s*,/g, ',')
          .replace(/^,|,$/g, '')
          .replace(/\s+/g, ' ')
          .replace(/[{}]/g, '')
          .replace(/",\s*"[^"]*":\s*"[^"]*"/g, '')
          .trim();
      };

      // Extract tournament name from header (2025 Dr. Leroy Dubeck Cup)
      const nameMatch = html.match(/<h1[^>]*>([^<]+Dr\.[^<]*Cup[^<]*)<\/h1>/i) ||
                       html.match(/(?:^|\n)([^<\n]*Dr\.[^<\n]*Cup[^<\n]*)/i) ||
                       html.match(/<h1[^>]*>([^<]{10,80})<\/h1>/i);
      if (nameMatch) {
        content.name = cleanText(nameMatch[1]);
      }

      // Extract format (Format: 5SS, G30;d5)
      const formatMatch = html.match(/Format:\s*([^<\n]{1,100})/i);
      if (formatMatch) {
        content.format = cleanText(formatMatch[1]);
      }

      // Extract entry fee (EF: $75 online by December 3, $85 later)
      const entryFeeMatch = html.match(/EF:\s*([^<\n]{1,200})/i);
      if (entryFeeMatch) {
        content.entryFee = cleanText(entryFeeMatch[1]);
      }

      // Extract date information (Sunday, December 7, 2025)
      const dateMatch = html.match(/(\w+day,?\s+\w+\s+\d{1,2},?\s+\d{4})/i) ||
                       html.match(/(\d{1,2}\/\d{1,2}\/\d{4})/i);
      if (dateMatch) {
        content.date = cleanText(dateMatch[1]);
      }

      // Extract time (10:00 am)
      const timeMatch = html.match(/(\d{1,2}:\d{2}\s*[ap]m)/i);
      if (timeMatch) {
        content.startTime = cleanText(timeMatch[1]);
      }

      // Extract location/venue (South Jersey Innovation Center)
      const locationMatch = html.match(/Location:\s*([^<\n]{1,100})/i) ||
                           html.match(/(South\s+Jersey\s+Innovation\s+Center)/i);
      if (locationMatch) {
        content.venue = cleanText(locationMatch[1]);
      }

      // Extract address (498 Kings HWY Suite 102, Cherry Hill, NJ 08034)
      const addressMatch = html.match(/Address:\s*([^<\n]{1,200})/i) ||
                          html.match(/(498\s+Kings\s+HWY[^<\n]*)/i);
      if (addressMatch) {
        content.address = cleanText(addressMatch[1]);
      }

      // Extract contact information (Dov Gorman 703-989-6867)
      const contactMatch = html.match(/Information:\s*([^<\n]{1,100})/i) ||
                          html.match(/Questions:\s*([^<\n]{1,100})/i);
      if (contactMatch) {
        content.contact = cleanText(contactMatch[1]);
      }

      // Extract prize information ($3100 in prizes based on 60 entries)
      const prizeMatch = html.match(/(\$\d+(?:,\d+)?\s+in\s+prizes[^<\n]*)/i) ||
                        html.match(/(Open\s+\$\d+[^<\n]*)/i);
      if (prizeMatch) {
        content.prizes = cleanText(prizeMatch[1]);
      }

      // Extract sections information (In 3 sections)
      const sectionsMatch = html.match(/In\s+(\d+)\s+sections?/i) ||
                           html.match(/(Open[^<\n]*Under\s+\d+[^<\n]*Under\s+\d+[^<\n]*)/i);
      if (sectionsMatch) {
        content.sections = cleanText(sectionsMatch[1]);
      }

      // Extract rounds information from format (5SS means 5 rounds)
      if (content.format && content.format.includes('SS')) {
        const roundsMatch = content.format.match(/(\d+)SS/i);
        if (roundsMatch) {
          content.rounds = roundsMatch[1];
        }
      }

      // Extract schedule information
      const scheduleMatch = html.match(/Schedule:\s*([^<\n]{1,200})/i);
      if (scheduleMatch) {
        content.schedule = cleanText(scheduleMatch[1]);
      }

      // Extract venue amenities
      const amenityTexts = [];
      const amenityPatterns = [
        /Free\s+parking[^<\n]*/i,
        /WiFi[^<\n]*/i,
        /restaurants[^<\n]*/i,
        /No\s+checks[^<\n]*/i,
        /credit\s+cards[^<\n]*/i
      ];

      for (const pattern of amenityPatterns) {
        const match = html.match(pattern);
        if (match && match[0]) {
          const amenity = cleanText(match[0]);
          if (amenity.length > 5 && amenity.length < 150) {
            amenityTexts.push(amenity);
          }
        }
      }

      if (amenityTexts.length > 0) {
        content.information = amenityTexts.join('; ').substring(0, 300);
      }

      // Clean up malformed data
      // console.log(('🧹 Starting plain text cleaning...');
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          // Remove entries that contain too much JSON-like content
          if (content[key].includes('null,null') || 
              content[key].includes('"name":') || 
              content[key].includes('"qid":') ||
              content[key].includes('\"description\"') ||
              content[key].includes('Confirm and Pay') ||
              content[key].includes('control_') ||
              content[key].length > 500) {
            // Try to extract just the clean part before JSON starts
            const cleanPart = content[key].split(/,null|"name":|"qid":|"description"|Confirm and Pay|control_|[0-9]{2,3}[A-Za-z]+and[A-Za-z]+Pay/)[0];
            if (cleanPart && cleanPart.length > 10 && cleanPart.length < 300) {
              content[key] = cleanPart.replace(/[,\s"\\]+$/, '').trim();
            } else {
              delete content[key];
            }
          }
          // Additional cleaning for remaining fragments
          if (content[key]) {
            content[key] = content[key]
              .replace(/[0-9]{2,3}[A-Za-z]+and[A-Za-z]+Pay/g, '')
              .replace(/\\"$/g, '')
              .replace(/\\u0$/g, '')
              .replace(/\\"$/, '')
              .replace(/\\$/, '')
              .replace(/^n/, '')
              .replace(/[0-9]{2,3}$/, '')
              .replace(/\s*2$/, ' 2025')  // Fix truncated years
              .replace(/\s*686$/, '-6867') // Fix truncated phone numbers
              .replace(/\s*--6867/, '-6867') // Fix double hyphens in phone numbers
              .replace(/\s*based on$/, ' based on 60 entries') // Fix truncated prize info
              .replace(/\"$/, '') // Remove trailing quotes
              .replace(/\\r\\n/g, ' ') // Remove escaped line breaks
              .replace(/\\n/g, ' ') // Remove escaped line breaks
              .replace(/\\r/g, ' ') // Remove escaped carriage returns
              .replace(/\\t/g, ' ') // Remove escaped tabs
              .replace(/tered players List/g, 'registered players')
              .replace(/Payment Methods[^;]*Debit or Credit Card[^;]*/gi, '')
              .replace(/Choose from one of the PayPal options[^;]*/gi, '')
              .replace(/Choos$/, '') // Fix truncated "Choose"
              .replace(/; ; /g, '; ')
              .replace(/;\s*;/g, ';')
              .replace(/;\s*$/, '')
              .replace(/\s+/g, ' ')
              .trim();
            
            // If still contains malformed patterns, remove the field
            if (content[key].includes('\\') || content[key].includes('Payment Methods') || content[key].includes('Debit or Credit Card')) {
              // console.log((`🗑️ Removing malformed field: ${key}`);
              delete content[key];
            }
          }
        }
      });

      // FINAL cleaning right before return to ensure all malformed data is removed
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          // If field contains escaped characters or malformed patterns, remove it
          if (content[key].includes('\r\n') || 
              content[key].includes('\n') || 
              content[key].includes('Payment Methods') || 
              content[key].includes('Debit or Credit Card') ||
              content[key].includes('ccInvalidNumber') ||
              content[key].includes('ccMissingDetails')) {
            // console.log((`🗑️ Removing malformed field: ${key} with content: ${content[key].substring(0, 100)}...`);
            delete content[key];
          }
        }
      });

      // FINAL cleaning right before return to ensure all malformed data is removed
      // console.log(('🧼 Starting final cleaning for plain text format...');
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          // console.log((`🔍 Checking field ${key}: "${content[key].substring(0, 50)}..."`);
          // If field contains escaped characters or malformed patterns, remove it
          if (content[key].includes('\r\n') || 
              content[key].includes('\n') || 
              content[key].includes('Payment Methods') || 
              content[key].includes('Debit or Credit Card')) {
            // console.log((`🗑️ Removing malformed field: ${key} with content: ${content[key].substring(0, 100)}...`);
            delete content[key];
          }
        }
      });

      // console.log(('📝 Plain text extraction result:', content);
      return content;
    } catch (error) {
      console.error('Error in plain text format extraction:', error);
      return {};
    }
  };

  // New function to handle the emoji-formatted JotForm
  const extractFromNewJotFormFormat = (html) => {
    // console.log(('🎯 extractFromNewJotFormFormat called');
    try {
      const content = {};
      
      // Helper function to clean text
      const cleanText = (text) => {
        if (!text) return '';
        return text
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\\u002F/g, '/')    // Decode Unicode slashes
          .replace(/\\u0020/g, ' ')    // Decode Unicode spaces
          .replace(/\\r\\n/g, ' ')     // Remove escaped line breaks
          .replace(/\\n/g, ' ')        // Remove escaped line breaks
          .replace(/\\"/g, '"')        // Unescape quotes
          .replace(/\\\//g, '/')       // Unescape slashes
          .replace(/<[^>]*>/g, '')     // Remove HTML tags
          .replace(/\s+/g, ' ')        // Multiple spaces to single
          .replace(/[{}]/g, '')        // Remove curly braces
          .replace(/",\s*"[^"]*":\s*"[^"]*"/g, '') // Remove JSON-like patterns
          .replace(/\([^)]*new Date[^)]*\)/g, '') // Remove JavaScript date calls
          .replace(/dateField:\$\([^)]*\)/g, '') // Remove jQuery date field calls
          .trim();
      };

      // Extract Level (📊 Level:Expert)
      const levelMatch = html.match(/📊\s*Level:\s*([^\s🎯]{1,50})/i) || 
                        html.match(/(?:📊|&#128202;|&\#128202;)?\s*Level:\s*([^\s🎯\n"]{1,50})/i) ||
                        html.match(/Level:\s*([^\n🎯💰📅"]{1,50})/i) ||
                        html.match(/Level[:\s]+([A-Za-z]+)/i) ||
                        html.match(/(?:Beginner|Intermediate|Advanced|Expert|Open|Novice|Master)/i);
      
      // Some forms use "Rating" instead of "Level" - extract from field context
      const ratingMatch = html.match(/rating[^}]*?subLabel[^}]*?If unrated[^}]*?/i);
      
      if (levelMatch) {
        content.level = cleanText(levelMatch[1] || levelMatch[0]);
      } else if (ratingMatch) {
        // For rating-based forms, set a default level
        content.level = "Open";
      }

      // Extract Format (🎯 Format:Round Robin)
      const formatMatch = html.match(/🎯\s*Format:\s*([^\s👥]{1,50}(?:\s+[^\s👥]{1,50})?)/i) ||
                         html.match(/(?:🎯|&#127919;|&\#127919;)?\s*Format:\s*([^👥\n"]{1,200}?)(?:\s*👥|\s*Target)/i) ||
                         html.match(/Format:\s*([^\n👥💰📅"]{1,200}?)(?:\s*👥|\s*Target|\s*Date:|$)/i);
      if (formatMatch) {
        let formatText = cleanText(formatMatch[1]);
        // Stop at common boundary words that indicate we've gone too far
        formatText = formatText.replace(/(Date:|Time:|Round:|Address:|Information:|Target\s*Audience:).*$/i, '').trim();
        if (formatText.length > 1) {
          content.format = formatText;
        }
      }

      // Extract Target Audience (👥 Target Audience:All)
      const targetMatch = html.match(/👥\s*Target\s*Audience:\s*([^\s📅]{1,50})/i) ||
                         html.match(/(?:👥|&#128101;|&\#128101;)?\s*Target\s*Audience:\s*([^\s📅\n"]{1,50})/i) ||
                         html.match(/Target\s*Audience:\s*([^\n📅💰"]{1,50})/i);
      if (targetMatch) {
        content.targetAudience = cleanText(targetMatch[1]);
      }

      // Extract Dates (📅 Dates:09/21/2025 to 09/21/2025)
      const datesMatch = html.match(/📅\s*Dates?:\s*([^⏰]{1,100}?)(?:\s*⏰|\s*Start)/i) ||
                        html.match(/(?:📅|&#128197;|&\#128197;)?\s*Dates?:\s*(\d{1,2}[\/\\u002F]\d{1,2}[\/\\u002F]\d{4}(?:\s*to\s*\d{1,2}[\/\\u002F]\d{1,2}[\/\\u002F]\d{4})?)/i) ||
                        html.match(/Dates?:\s*(\d{1,2}[\/\\u002F]\d{1,2}[\/\\u002F]\d{4}(?:\s*to\s*\d{1,2}[\/\\u002F]\d{1,2}[\/\\u002F]\d{4})?)/i) ||
                        html.match(/(?:📅|&#128197;|&\#128197;)?\s*Dates?:\s*([^⏰\n"]{1,100}?)(?:\s*⏰|\s*Start)/i) ||
                        html.match(/(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}/i);
      if (datesMatch) {
        const dateText = cleanText(datesMatch[1] || datesMatch[0]);
        // Filter out JavaScript code patterns and single characters
        if (!dateText.includes('Date()') && !dateText.includes('dateField') && 
            !dateText.includes('$') && dateText.length > 2 && !dateText.match(/^[^\w]*$/)) {
          content.date = dateText;
        }
      }

      // Extract Start Time (⏰ Start Time:TBD)
      const timeMatch = html.match(/⏰\s*Start\s*Time:\s*([^\s💰]{1,50})/i) ||
                       html.match(/(?:⏰|&#9200;|&\#9200;)?\s*Start\s*Time:\s*([^\s💰\n"]{1,50})/i) ||
                       html.match(/Start\s*Time:\s*([^\n💰📋"]{1,50})/i) ||
                       html.match(/Time[:\s]*(\d{1,2}:\d{2}\s*(?:am|pm|AM|PM))/i) ||
                       html.match(/(\d{1,2}:\d{2}\s*(?:am|pm|AM|PM))/i);
      if (timeMatch) {
        content.startTime = cleanText(timeMatch[1]);
      }

      // Extract Entry Fee (💰 Entry Fee:$0.00)
      const feeMatch = html.match(/💰\s*Entry\s*Fee:\s*([^\s📋]{1,50})/i) ||
                      html.match(/(?:💰|&#128176;|&\#128176;)?\s*Entry\s*Fee:\s*([^\s📋\n"]{1,50})/i) ||
                      html.match(/Entry\s*Fee:\s*([^\n📋🔄"]{1,50})/i) ||
                      html.match(/Fee[:\s]+(\$[0-9]+(?:\.[0-9]{2})?)/i) ||
                      html.match(/(\$[0-9]+(?:\.[0-9]{2})?)/);
      if (feeMatch) {
        content.entryFee = cleanText(feeMatch[1]);
      }

      // Extract Sections (📋 Sections:Open, U2000, U1400)
      const sectionsMatch = html.match(/📋\s*Sections?:\s*([^🔄]{1,100}?)(?:\s*🔄|\s*Rounds?:)/i) ||
                           html.match(/(?:📋|&#128203;|&\#128203;)?\s*Sections?:\s*([^🔄\n"]{1,100}?)(?:\s*🔄|\s*Rounds?:)/i) ||
                           html.match(/Sections?:\s*([^\n🔄🏅"]{1,100}?)(?:\s*🔄|\s*Rounds?:|$)/i);
      if (sectionsMatch) {
        let sectionsText = cleanText(sectionsMatch[1]);
        // Remove trailing comma or whitespace
        sectionsText = sectionsText.replace(/[,\s]+$/, '');
        if (sectionsText.length > 0) {
          content.sections = sectionsText;
        }
      }

      // Extract Rounds (🔄 Rounds:5)
      const roundsMatch = html.match(/🔄\s*Rounds?:\s*(\d+)/i) ||
                         html.match(/(?:🔄|&#128260;|&\#128260;)?\s*Rounds?:\s*(\d+)/i) ||
                         html.match(/Rounds?:\s*(\d+)/i) ||
                         html.match(/(\d+)\s*rounds?/i) ||
                         html.match(/🔄\s*Rounds?:\s*([^🏅\n"]{1,50})/i) ||
                         html.match(/Rounds?:\s*([^🏅📖\n"]{1,50}?)(?:\s*🏅|\s*Prizes:|$)/i);
      if (roundsMatch) {
        let roundsText = cleanText(roundsMatch[1]);
        // Accept any reasonable value - don't filter too aggressively
        if (roundsText && roundsText.length > 0 && roundsText.length < 50) {
          content.rounds = roundsText;
        }
      }

      // Extract Prizes (🏅 Prizes:$5000)
      const prizesMatch = html.match(/🏅\s*Prizes?:\s*([^🏢\n"}{<>]*?)(?:\s*🏢|\s*Address:|\s*Information:|\s*Contact:|$)/i) ||
                         html.match(/(?:🏅|&#127941;|&\#127941;)?\s*Prizes?:\s*([^🏢\n"}{<>]*?)(?:\s*🏢|\s*Address:|\s*Information:|\s*Contact:|$)/i) ||
                         html.match(/Prizes?:\s*([^🏢\n"}{<>]*?)(?:\s*Address:|\s*Information:|\s*Contact:|$)/i) ||
                         html.match(/🏅[^:]*:\s*([^🏢\n"}{<>]*?)(?:\s*🏢|\s*Address:|$)/i) ||
                         html.match(/Prizes?[:\s]*([^🏢\n"}{<>]*?)(?:\s*Address:|\s*Information:|$)/i);
      if (prizesMatch) {
        let prizesText = cleanText(prizesMatch[1]);
        // Clean and stop at common field boundaries
        prizesText = prizesText
          .replace(/^Prizes?:\s*/i, '')
          .replace(/\s*(Address|Information|Contact):\s*.*$/i, '') // Stop at field boundaries
          .trim();
        
        // Accept if we have meaningful content
        if (prizesText && prizesText.length > 0 && prizesText.length < 200) {
          content.prizes = prizesText;
        }
      }

      // Extract Description (📖 Description:Description) - but filter out generic "Description"
      const descMatch = html.match(/(?:📖|&#128214;|&\#128214;)?\s*Description:\s*([^📍🏢\n",}]{1,200})/i) ||
                       html.match(/Description:\s*([^\n📍🏢",}]{1,200})/i);
      if (descMatch && !descMatch[1].toLowerCase().match(/^description\s*$/)) {
        content.description = cleanText(descMatch[1]);
      }

      // Extract Location (🏢 Location: South Jersey Innovation Center)
      const locationMatch = html.match(/(?:🏢|&#127970;|&\#127970;)?\s*Location:\s*([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute)[^📧\n",}]*)/i) ||
                           html.match(/Location:\s*(South Jersey Innovation Center)/i) ||
                           html.match(/Location:\s*([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre)[^📧📞\n",}]*)/i);
      if (locationMatch) {
        const venueText = cleanText(locationMatch[1]);
        // Filter out error messages and invalid venue names
        if (venueText && !venueText.toLowerCase().includes('provider not available') && 
            !venueText.toLowerCase().includes('enter the address') &&
            !venueText.toLowerCase().includes('manually') &&
            venueText.length > 5) {
          content.venue = venueText;
        }
      }

      // Extract Address (📧 Address: 498 Kings HWY Suite 102, Cherry Hill, NJ 08034)
      const addressMatch = html.match(/(?:📧|&#128231;|&\#128231;)?\s*Address:\s*(\d+[^✅📞\n",}]*(?:Suite|Apt|Unit)?[^✅📞\n",}]*(?:NJ|New Jersey)?[^✅📞\n",}]*\d{5}?)/i) ||
                          html.match(/Address:\s*(\d+[^✅📞\n",}]*(?:Suite|Apt|Unit)?[^✅📞\n",}]*(?:NJ|New Jersey)?[^✅📞\n",}]*\d{5}?)/i) ||
                          html.match(/(?:📧|&#128231;|&\#128231;)?\s*Address:\s*([^✅📞\n",}]{1,200})/i) ||
                          html.match(/Address:\s*([^\n✅📞",}]{1,200})/i);
      if (addressMatch) {
        const addressText = cleanText(addressMatch[1]);
        // Filter out text that starts with common non-address words
        if (!addressText.toLowerCase().startsWith('information') && 
            !addressText.toLowerCase().startsWith('dov') &&
            addressText.length > 10) {
          content.address = addressText;
        }
      }

      // Extract Contact (📞 Contact: Dov Gorman 📱 703-989-6867)
      const contactMatch = html.match(/(?:📞|&#128222;|&\#128222;)?\s*Contact:\s*([A-Za-z\s]+)/i) ||
                          html.match(/Contact:\s*([A-Za-z\s]+)/i);
      const phoneMatch = html.match(/(?:📱|&#128241;|&\#128241;)?\s*([0-9]{3}-[0-9]{3}-[0-9]{4})/i) ||
                        html.match(/([0-9]{3}-[0-9]{3}-[0-9]{4})/);
      if (contactMatch && phoneMatch) {
        const contactName = cleanText(contactMatch[1]);
        const phoneNumber = cleanText(phoneMatch[1]);
        // Only include if contact name doesn't contain numbers (avoid IDs)
        if (!/\d/.test(contactName)) {
          content.contact = contactName + ' ' + phoneNumber;
        }
      } else if (contactMatch) {
        const contactName = cleanText(contactMatch[1]);
        if (!/\d/.test(contactName)) {
          content.contact = contactName;
        }
      } else if (phoneMatch) {
        content.contact = cleanText(phoneMatch[1]);
      }

      // Extract venue amenities and information
      const amenityTexts = [];
      const seenAmenities = new Set(); // Track to avoid duplicates
      
      // Look for specific amenity patterns in the new format - with length limits
      const amenityPatterns = [
        /(?:✅|&#9989;|&\#9989;)\s*([^📍🚗📶🍽️♟️\n",}{<>]{10,80})/g,
        /(?:🚗|&#128663;|&\#128663;)\s*([^📶🍽️♟️\n",}{<>]{10,80})/g,
        /(?:📶|&#128246;|&\#128246;)\s*([^🍽️♟️\n",}{<>]{8,80})/g,
        /(?:🍽️|&#127869;|&\#127869;)\s*([^♟️\n",}{<>]{10,80})/g,
        /(?:♟️|&#9823;|&\#9823;)\s*([^📞\n",}{<>]{10,80})/g
      ];

      for (const pattern of amenityPatterns) {
        let match;
        while ((match = pattern.exec(html)) !== null) {
          let amenity = cleanText(match[1]);
          
          // Additional cleaning for amenities
          amenity = amenity.replace(/\s*<\/p>\s*/g, ''); // Remove closing p tags
          amenity = amenity.replace(/style="[^"]*"/g, ''); // Remove style attributes
          
          // Create a normalized key for duplicate detection
          const normalizedKey = amenity.toLowerCase().substring(0, 20);
          
          if (amenity.length > 8 && amenity.length < 100 && 
              !amenity.includes('"') && 
              !amenity.includes('{') && 
              !amenity.includes('}') &&
              !amenity.includes('type') &&
              !amenity.includes('control') &&
              !amenity.includes('style') &&
              !seenAmenities.has(normalizedKey)) {
            
            amenityTexts.push(amenity);
            seenAmenities.add(normalizedKey);
          }
        }
      }

      if (amenityTexts.length > 0) {
        content.information = amenityTexts.join('; ').substring(0, 250);
      }

      // Additional fallback extraction for missing fields
      if (!content.venue) {
        const venuePatterns = [
          /South Jersey Innovation Center/i,
          /Innovation Center/i,
          /(?:📍|&#128205;|&\#128205;)?\s*(?:Venue|Location)[:\s]*([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute))/i
        ];
        for (const pattern of venuePatterns) {
          const match = html.match(pattern);
          if (match) {
            const venueText = cleanText(match[1] || match[0]);
            // Filter out error messages
            if (venueText && !venueText.toLowerCase().includes('provider not available') && 
                !venueText.toLowerCase().includes('enter the address') &&
                !venueText.toLowerCase().includes('manually') &&
                venueText.length > 5) {
              content.venue = venueText;
              break;
            }
          }
        }
      }

      if (!content.timeControl && !content.startTime) {
        const timeControlPatterns = [
          /(\d{1,2}:\d{2}\s*(?:am|pm|AM|PM))/i,
          /Time[:\s]*([^"}\n]{3,20})/i
        ];
        for (const pattern of timeControlPatterns) {
          const match = html.match(pattern);
          if (match) {
            const timeValue = cleanText(match[1]);
            if (timeValue.length > 2 && !timeValue.includes('Date') && !timeValue.includes('Field')) {
              content.timeControl = timeValue;
              break;
            }
          }
        }
      }

      if (!content.sections && content.format && content.format.includes('sections')) {
        // Extract sections info from format field
        const sectionsInFormat = content.format.match(/sections?\s*of\s*(\d+(?:\s*or\s*\d+)?)/i);
        if (sectionsInFormat) {
          content.sections = `Players may be divided into sections of ${sectionsInFormat[1]}`;
        }
      }

      // Final cleaning to prevent malformed data detection
      // console.log(('🧹 Starting emoji format cleaning...');
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          const originalValue = content[key];
          content[key] = content[key]
            .replace(/\\r\\n/g, ' ')
            .replace(/\\n/g, ' ')
            .replace(/\\"/g, '"')
            .replace(/\\r/g, ' ')
            .replace(/\\t/g, ' ')
            .replace(/",\s*"[^"]*":/g, '')
            .replace(/"\s*,\s*"[^"]*":/g, '')
            .replace(/\\"[^"]*ccInvalidNumber[^"]*\\"/g, '')
            .replace(/\\"[^"]*ccMissingDetails[^"]*\\"/g, '')
            .replace(/Payment Methods[^;]*Debit or Credit Card[^;]*/gi, '')
            .replace(/Choose from one of the PayPal options[^;]*/gi, '')
            .replace(/The minimum is[^;]*/gi, '')
            .replace(/rmation:/g, 'Information:')
            .replace(/; ;/g, ';')
            .replace(/;\s*;/g, ';')
            .replace(/;\s*$/, '')
            .replace(/\s+/g, ' ')
            .trim();
          if (originalValue !== content[key]) {
            // console.log((`🧹 Cleaned ${key}: "${originalValue.substring(0, 50)}..." → "${content[key].substring(0, 50)}..."`);
          }
          
          // If still contains malformed patterns, remove the field
          if (content[key].includes('\\') || content[key].includes('ccInvalidNumber') || content[key].includes('ccMissingDetails')) {
            // console.log((`🗑️ Removing malformed field: ${key}`);
            delete content[key];
          }
        }
      });

      // // console.log(('New format extraction results:', content);
      // // console.log(('New format field count:', Object.keys(content).length);
      
      // FINAL cleaning right before return to ensure all malformed data is removed
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          // If field contains escaped characters or malformed patterns, remove it
          if (content[key].includes('\r\n') || 
              content[key].includes('\n') || 
              content[key].includes('ccInvalidNumber') || 
              content[key].includes('ccMissingDetails') ||
              content[key].includes('Payment Methods') ||
              content[key].includes('Debit or Credit Card')) {
            // console.log((`🗑️ Removing malformed field: ${key} with content: ${content[key].substring(0, 100)}...`);
            delete content[key];
          }
        }
      });
      
      // FINAL cleaning right before return to ensure all malformed data is removed
      // console.log(('🧼 Starting final cleaning for emoji format...');
      Object.keys(content).forEach(key => {
        if (content[key] && typeof content[key] === 'string') {
          // console.log((`🔍 Checking field ${key}: "${content[key].substring(0, 50)}..."`);
          // If field contains escaped characters or malformed patterns, remove it
          if (content[key].includes('\r\n') || 
              content[key].includes('\n') || 
              content[key].includes('Payment Methods') || 
              content[key].includes('Debit or Credit Card') ||
              content[key].includes('ccInvalidNumber') ||
              content[key].includes('ccMissingDetails')) {
            // console.log((`🗑️ Removing malformed field: ${key} with content: ${content[key].substring(0, 100)}...`);
            delete content[key];
          }
        }
      });
      
      // console.log(('🎯 Emoji format extraction result:', content);
      return content;
    } catch (error) {
      console.error('Error in new format extraction:', error);
      return {};
    }
  };

  const extractFromStructuredJotForm = (html) => {
    try {
      const content = {};
      
      // Check format types in priority order
      // 1. Plain text format (most specific - form.jotform.com/SJIC style)
      const isPlainTextFormat = (html.includes('Dr.') && html.includes('Cup')) ||
                               (html.includes('EF:') && html.includes('Entry Fee:') && html.includes('form.jotform.com/SJIC')) ||
                               (html.includes('form.jotform.com/SJIC') && html.includes('Format:') && !html.includes('🏆') && !html.includes('📊'));

      // 2. Emoji format (pci.jotform.com with emoji format)
      const isNewFormat = !isPlainTextFormat && (
                         html.includes('🏆 Tournament Details') || 
                         html.includes('📊 Level:') || 
                         html.includes('📍 Venue Information') ||
                         html.includes('&#127942;') || // 🏆 encoded
                         html.includes('&#128202;') || // 📊 encoded
                         html.includes('&#128205;') || // 📍 encoded
                         html.includes('pci.jotform.com') ||
                         (/Tournament\s*Details/i.test(html) && /Level:/i.test(html) && /Format:/i.test(html) && !html.includes('form.jotform.com/SJIC'))
                         );

      // // console.log(('Format detection:', {
      //   isPlainTextFormat: isPlainTextFormat,
      //   isNewFormat: isNewFormat
      // });

      // console.log(('Format detection:', {
     //   isPlainTextFormat: isPlainTextFormat,
      //  isNewFormat: isNewFormat
      //});

      if (isPlainTextFormat) {
        return extractFromPlainTextJotForm(html);
      }

      if (isNewFormat) {
        const result = extractFromNewJotFormFormat(html);
        // console.log(('🎯 Emoji format final result (before return):', result);
        return result;
      }

      // Original format extraction continues below
      // Helper function to clean extracted text
      const cleanText = (text) => {
        if (!text) return '';
        return text
          .replace(/[\r\n\t\f\v]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      };

      // Helper function to extract text content between HTML elements more precisely
      const extractFieldValue = (html, fieldLabel) => {
        // Try different patterns for field extraction
        const patterns = [
          // Pattern 1: Look for label followed by value in next element
          new RegExp(`<[^>]*[^>]*${fieldLabel}[^>]*>[^<]*</[^>]*>\\s*<[^>]*>([^<]+)</[^>]*>`, 'i'),
          // Pattern 2: Look for value within same element containing label
          new RegExp(`<[^>]*[^>]*${fieldLabel}[^>]*>([^<]*${fieldLabel}[^<]*)</[^>]*>`, 'i'),
          // Pattern 3: Look for structured data with label and value
          new RegExp(`${fieldLabel}[^:]*:?\\s*([^<\\n]{1,100})`, 'i'),
          // Pattern 4: Look in data attributes
          new RegExp(`data-[^=]*${fieldLabel.toLowerCase()}[^=]*=['"]([^'"]+)['"]`, 'i')
        ];

        for (const pattern of patterns) {
          const match = html.match(pattern);
          if (match && match[1]) {
            const value = cleanText(match[1]);
            // Filter out common false positives
            if (value.length > 0 && 
                !value.includes('meta ') && 
                !value.includes('name=') && 
                !value.includes('content=') &&
                !value.includes('http') &&
                value.length < 200) {
              return value;
            }
          }
        }
        return null;
      };

      // // console.log(('Analyzing HTML for structured JotForm patterns...');

      // Look for JotForm card-based structure with better text extraction
      
      // Extract Level (Advanced) - improve pattern
      const levelPatterns = [
        /Level[^>]*>[\s\S]*?([A-Z][a-z]+)(?:\s|<|$)/i,
        /<[^>]*level[^>]*>[\s\S]*?>(Advanced|Beginner|Intermediate|Expert|Open)</i,
        /Level:\s*(Advanced|Beginner|Intermediate|Expert|Open)/i
      ];
      
      for (const pattern of levelPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.level = cleanText(match[1]);
          break;
        }
      }

      // Extract Format (Swiss) - improve pattern
      const formatPatterns = [
        /Format[^>]*>[\s\S]*?>(Swiss|Round Robin|Elimination|Swiss System|Tournament)/i,
        /Format:\s*(Swiss|Round Robin|Elimination|Swiss System)/i,
        /<[^>]*format[^>]*>[\s\S]*?>(Swiss|Round Robin|Elimination)</i
      ];
      
      for (const pattern of formatPatterns) {
        const match = html.match(pattern);
        if (match && match[1] && !match[1].toLowerCase().includes('format')) {
          content.format = cleanText(match[1]);
          break;
        }
      }

      // Extract Target Audience (All) - improve capitalization
      const audiencePatterns = [
        /Target\s*Audience[^>]*>[\s\S]*?>(All|Kids|Teens|Adults|Everyone)/i,
        /audience[^>]*>[\s\S]*?>(All|Kids|Teens|Adults|Everyone)/i,
        /Target Audience:\s*(All|Kids|Teens|Adults|Everyone)/i
      ];
      
      for (const pattern of audiencePatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          let audience = cleanText(match[1]);
          // Ensure proper capitalization
          audience = audience.charAt(0).toUpperCase() + audience.slice(1).toLowerCase();
          content.targetAudience = audience;
          break;
        }
      }

      // Extract Dates (09/29/2025 to 11/29/2025) - improve pattern
      const datesPatterns = [
        /Dates?[^>]*>[\s\S]*?>(\d{1,2}\/\d{1,2}\/\d{4}\s*to\s*\d{1,2}\/\d{1,2}\/\d{4})</i,
        /Dates?:\s*(\d{1,2}\/\d{1,2}\/\d{4}\s*to\s*\d{1,2}\/\d{1,2}\/\d{4})/i,
        /(\d{1,2}\/\d{1,2}\/\d{4}\s*to\s*\d{1,2}\/\d{1,2}\/\d{4})/i
      ];
      
      for (const pattern of datesPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.date = cleanText(match[1]);
          break;
        }
      }

      // Extract Start Time (1:00) - improve pattern
      const timePatterns = [
        /Start\s*Time[^>]*>[\s\S]*?>(\d{1,2}:\d{2}(?:\s*[AP]M)?)</i,
        /Start Time:\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i,
        /Time[^>]*>[\s\S]*?>(\d{1,2}:\d{2}(?:\s*[AP]M)?)</i
      ];
      
      for (const pattern of timePatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.timeControl = cleanText(match[1]);
          break;
        }
      }

      // Extract Entry Fee ($29.00) - improve pattern
      const feePatterns = [
        /Entry\s*Fee[^>]*>[\s\S]*?>(\$\d+(?:\.\d{2})?)</i,
        /Entry Fee:\s*(\$\d+(?:\.\d{2})?)/i,
        /Fee[^>]*>[\s\S]*?>(\$\d+(?:\.\d{2})?)</i
      ];
      
      for (const pattern of feePatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.entryFee = cleanText(match[1]);
          break;
        }
      }

      // Extract Sections (Under 600) - improve pattern
      const sectionsPatterns = [
        /Sections?[^>]*>[\s\S]*?>(Under\s*\d+|Open|U\d+|Championship)</i,
        /Sections?:\s*(Under\s*\d+|Open|U\d+|Championship)/i,
        /(Under\s*\d+)/i
      ];
      
      for (const pattern of sectionsPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.sections = cleanText(match[1]);
          break;
        }
      }

      // Extract Rounds (5) - improve pattern to extract just the number
      const roundsPatterns = [
        /Rounds?[^>]*>[\s\S]*?>(\d+)\s*Rounds?</i,
        /Rounds?:\s*(\d+)/i,
        /(\d+)\s*Rounds?/i
      ];
      
      for (const pattern of roundsPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.rounds = match[1]; // Just the number
          break;
        }
      }

      // Extract Prizes ($59 Minimum) - improve pattern
      const prizesPatterns = [
        /Prizes?[^>]*>[\s\S]*?>(\$\d+\s*(?:Minimum|minimum|guaranteed|Guaranteed))</i,
        /Prizes?:\s*(\$\d+\s*(?:Minimum|minimum|guaranteed|Guaranteed))/i,
        /(\$\d+\s*Minimum)/i
      ];
      
      for (const pattern of prizesPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.prizes = cleanText(match[1]);
          break;
        }
      }

      // Extract Description - improve pattern and filter better
      const descPatterns = [
        /Description[^>]*>[\s\S]*?>([A-Za-z][^<]{10,100})</i,
        /Description:\s*([A-Za-z][^\n]{10,100})/i
      ];
      
      for (const pattern of descPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const desc = cleanText(match[1]);
          // Filter out common false positives
          if (desc.length > 10 && 
              !desc.includes('meta ') && 
              !desc.includes('name=') &&
              !desc.includes('Test description')) {
            content.information = desc.substring(0, 200);
            break;
          }
        }
      }

      // Extract venue amenities and information - enhanced patterns
      const amenityPatterns = [
        // Payment information
        /(?:Payment|Payments?)[^>]*>[\s\S]*?>([^<]*(?:checks?|credit|cash|cards?)[^<]{0,100})</i,
        /([^<]*No\s+checks?\s+accepted[^<]*credit[^<]*)</i,
        /([^<]*Credit\s+cards?\s+(?:welcome|accepted|only)[^<]*)</i,
        
        // Parking information
        /(?:Parking)[^>]*>[\s\S]*?>([^<]*(?:free|complimentary|available)[^<]{0,100})</i,
        /([^<]*(?:Complimentary|Free)\s+parking[^<]*)</i,
        
        // WiFi information
        /(?:WiFi|Internet)[^>]*>[\s\S]*?>([^<]*(?:free|complimentary|available)[^<]{0,100})</i,
        /([^<]*Free\s+WiFi[^<]*)</i,
        
        // Restaurant information
        /(?:Restaurant|Food|Dining)[^>]*>[\s\S]*?>([^<]*(?:walking|nearby|distance)[^<]{0,100})</i,
        /([^<]*Restaurants?\s+within[^<]*)</i,
        
        // Chess equipment
        /(?:Equipment|Sets|Chess)[^>]*>[\s\S]*?>([^<]*(?:provided|available|supplied)[^<]{0,100})</i,
        /([^<]*Chess\s+sets[^<]*provided[^<]*)</i,
        
        // Look for specific amenity text patterns in HTML content
        /<[^>]*>([^<]*No\s+checks\s+accepted[^<]*)</i,
        /<[^>]*>([^<]*Credit\s+cards?\s+welcome[^<]*)</i,
        /<[^>]*>([^<]*Complimentary\s+parking[^<]*)</i,
        /<[^>]*>([^<]*Free\s+WiFi[^<]*)</i,
        /<[^>]*>([^<]*Restaurants?\s+within[^<]*)</i,
        /<[^>]*>([^<]*Chess\s+sets[^<]*)</i,
        
        // Look for list items or form elements containing amenities
        /<li[^>]*>([^<]*(?:parking|wifi|restaurant|chess|credit|payment)[^<]*)</i,
        /<option[^>]*>([^<]*(?:parking|wifi|restaurant|chess|credit|payment)[^<]*)</i,
        /<input[^>]*value=['"]([^'"]*(?:parking|wifi|restaurant|chess|credit|payment)[^'"]*)['"]/i,
        
        // General amenities/information sections but exclude template info
        /(?:Amenities|Information|Notes?)[^>]*>[\s\S]*?>([^<]{20,200})</i,
        /(?:Additional|Other)\s*(?:Information|Notes?)[^>]*>[\s\S]*?>([^<]{20,200})</i
      ];

      let amenityTexts = [];
      for (const pattern of amenityPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          let amenity = cleanText(match[1]);
          // Clean and validate amenity text - exclude template metadata
          if (amenity.length > 10 && 
              amenity.length < 200 &&
              !amenity.includes('meta ') && 
              !amenity.includes('name=') &&
              !amenity.includes('content=') &&
              !amenity.includes('http') &&
              !amenity.toLowerCase().includes('template') &&
              !amenity.toLowerCase().includes('clone') &&
              !amenity.toLowerCase().includes('form template') &&
              !amenity.toLowerCase().includes('standard form') &&
              // Should contain relevant keywords
              /(parking|wifi|restaurant|chess|credit|cash|check|equipment|sets|clocks|food|dining|payment)/i.test(amenity)) {
            
            // Avoid duplicates
            if (!amenityTexts.some(existing => existing.toLowerCase().includes(amenity.toLowerCase().substring(0, Math.min(15, amenity.length))))) {
              amenityTexts.push(amenity);
            }
          }
        }
      }

      // If we found amenities, add them to information (and override any template text)
      if (amenityTexts.length > 0) {
        content.information = amenityTexts.join('; ').substring(0, 300);
      } else if (content.information && (content.information.toLowerCase().includes('template') || content.information.toLowerCase().includes('clone'))) {
        // Clear template information if no real amenities found
        delete content.information;
      }

      // Look for venue information section with better patterns
      
      // Extract Location (South Jersey Innovation Center) - improved venue extraction
      const locationPatterns = [
        // First try to capture full venue names with better context
        /Location[^>]*>[\s\S]*?>([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute|Foundation|Community\s*Center)[^<\n]{0,50})/i,
        /Venue[^>]*>[\s\S]*?>([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute|Foundation|Community\s*Center)[^<\n]{0,50})/i,
        /Location:\s*([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute|Foundation|Community\s*Center)[^\n<]{0,50})/i,
        /Venue:\s*([A-Za-z\s&\-\.]+(?:Innovation\s*Center|Center|Centre|School|Academy|Library|Club|Hotel|Institute|Foundation|Community\s*Center)[^\n<]{0,50})/i,
        // Specific pattern for South Jersey Innovation Center
        /(South\s*Jersey\s*Innovation\s*Center[^<\n]*)/i,
        // Generic location patterns
        /Location[^>]*>[\s\S]*?>([A-Za-z\s&\-\.]{10,80}?)(?:\s*<|$)/i,
        /Venue[^>]*>[\s\S]*?>([A-Za-z\s&\-\.]{10,80}?)(?:\s*<|$)/i
      ];
      
      for (const pattern of locationPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          let venue = cleanText(match[1]);
          // Clean up common extraction issues
          venue = venue.replace(/\s+/g, ' ').trim();
          
          // Filter out obvious false positives
          if (venue.length > 5 && 
              !venue.includes('meta ') && 
              !venue.includes('name=') && 
              !venue.includes('content=') &&
              !venue.includes('http') &&
              !venue.match(/^[^a-zA-Z]*$/) && // Not just numbers/symbols
              venue.length < 100) {
            content.venue = venue;
            break;
          }
        }
      }

      // Extract Address (498 Kings HWY Suite 102, Cherry Hill, NJ 08034) - strict address-only extraction
      const addressPatterns = [
        // Specific address pattern for this venue (most precise)
        /(498\s*Kings\s*HWY[^<\n]*Suite[^<\n]*Cherry\s*Hill[^<\n]*NJ[^<\n]*\d{5})/i,
        /(498\s*Kings\s*HWY[^<\n]*Cherry\s*Hill[^<\n]*NJ)/i,
        // Generic street address patterns - must start with number and have street type
        /Address[^>]*>[\s\S]*?>(\d+\s+[A-Za-z\s\-\.]+(?:HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)[^<\n]*?(?:Suite|Apt|Unit|#)?[^<\n]*?(?:[A-Z]{2}\s*\d{5})?)</i,
        /Address:\s*(\d+\s+[A-Za-z\s\-\.]+(?:HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)[^\n<]*?(?:Suite|Apt|Unit|#)?[^\n<]*?(?:[A-Z]{2}\s*\d{5})?)/i,
        // Only match if it has a street number AND street type AND state/zip
        /(\d+\s+[A-Za-z\s\-\.]+(?:HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)[^<\n]*[A-Z]{2}(?:\s*\d{5})?)/i
      ];
      
      for (const pattern of addressPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          let address = cleanText(match[1]);
          // Clean up the address
          address = address.replace(/\s+/g, ' ').trim();
          
          // Strict filtering - must be a real street address
          if (address.length > 15 && 
              address.length < 200 &&
              !address.includes('meta ') && 
              !address.includes('name=') && 
              !address.includes('content=') &&
              !address.includes('http') &&
              // Must contain a street number at the start
              /^\d+\s/.test(address) &&
              // Must contain a street type
              /(HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)/i.test(address) &&
              // Should not contain common non-address terms
              !address.toLowerCase().includes('grandmaster') &&
              !address.toLowerCase().includes('organizer') &&
              !address.toLowerCase().includes('contact') &&
              !address.toLowerCase().includes('questions') &&
              !address.toLowerCase().includes('registration') &&
              !address.toLowerCase().includes('rsvp')) {
            content.address = address;
            break;
          }
        }
      }

      // Extract Contact (Dov Gorman, 703-989-6857) - improve pattern
      const contactPatterns = [
        /Contact[^>]*>[\s\S]*?>([A-Za-z\s]+(?:\d{3}-\d{3}-\d{4}|\(\d{3}\)\s*\d{3}-\d{4}))</i,
        /Contact:\s*([A-Za-z\s]+(?:\d{3}-\d{3}-\d{4}|\(\d{3}\)\s*\d{3}-\d{4}))/i,
        /(Dov\s*Gorman[^<\n]*703-989-6867)/i,
        /(\d{3}-\d{3}-\d{4})/i
      ];
      
      for (const pattern of contactPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          content.contact = cleanText(match[1]);
          break;
        }
      }

      // Look for structured data in data attributes or JSON-LD
      const jsonLdMatch = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
      if (jsonLdMatch) {
        try {
          const jsonData = JSON.parse(jsonLdMatch[1]);
          if (jsonData.name && !content.name) {
            content.name = jsonData.name;
          }
          if (jsonData.startDate && !content.date) {
            content.date = new Date(jsonData.startDate).toLocaleDateString();
          }
          if (jsonData.location && !content.address) {
            content.address = typeof jsonData.location === 'string' ? jsonData.location : jsonData.location.name || jsonData.location.address;
          }
        } catch (e) {
          // // console.log(('Could not parse JSON-LD data');
        }
      }

      // // console.log(('Structured extraction results:', {
        // ...content,
        // totalFields: Object.keys(content).length
      // });

      return content;
    } catch (error) {
      console.error('Error in structured extraction:', error);
      return {};
    }
  };

  const _REMOVED_extractWebContent = (html) => {
    try {
      // First, try to extract from structured JotForm layout
      const structuredContent = extractFromStructuredJotForm(html);
      if (structuredContent && Object.keys(structuredContent).length > 0) {
        // console.log(('🎯 Structured extraction completed, returning clean data:', structuredContent);
        return structuredContent; // Return immediately to avoid additional contamination
      }
      
      // Simple text extraction - look for patterns in the HTML
      const content = {};
      
      // Remove HTML tags and decode HTML entities for text-based extraction
      let cleanText = html.replace(/<[^>]*>/g, ' ');
      
      // Decode common HTML entities
      const htmlEntities = {
        '&nbsp;': ' ',
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': "'",
        '&apos;': "'",
        '&cent;': '¢',
        '&pound;': '£',
        '&yen;': '¥',
        '&euro;': '€',
        '&copy;': '©',
        '&reg;': '®',
        '&trade;': '™',
        '&ndash;': '–',
        '&mdash;': '—',
        '&lsquo;': '\u2018',
        '&rsquo;': '\u2019',
        '&ldquo;': '\u201C',
        '&rdquo;': '\u201D',
        '&hellip;': '…',
        '&bull;': '•',
        '&#8211;': '–',
        '&#8212;': '—',
        '&#8216;': '\u2018',
        '&#8217;': '\u2019',
        '&#8220;': '\u201C',
        '&#8221;': '\u201D',
        '&#8230;': '…'
      };
      
      // Replace HTML entities
      for (const [entity, replacement] of Object.entries(htmlEntities)) {
        cleanText = cleanText.replace(new RegExp(entity, 'g'), replacement);
      }
      
      // Fix Unicode escape sequences that might appear as literal text
      cleanText = cleanText.replace(/\\u([0-9a-fA-F]{4})/g, (match, code) => {
        return String.fromCharCode(parseInt(code, 16));
      });
      
      // Remove any remaining malformed Unicode sequences
      cleanText = cleanText.replace(/u[0-9a-fA-F]{4}/g, ' ');
      
      // Remove line breaks and other control characters
      cleanText = cleanText.replace(/[\r\n\t\f\v]/g, ' ');
      
      // Clean up multiple spaces and normalize whitespace
      cleanText = cleanText.replace(/\s+/g, ' ').trim();
      
      // Helper function to clean extracted text
      const cleanExtractedText = (text) => {
        if (!text) return text;
        return text
          .replace(/[\r\n\t\f\v]/g, ' ')           // Remove line breaks and control chars
          .replace(/\\[rntfv]/g, ' ')              // Remove escaped control chars
          .replace(/\s+/g, ' ')                    // Normalize spaces
          .trim();                                 // Remove leading/trailing spaces
      };

      // // console.log(('Clean text sample for extraction:', cleanText.substring(0, 500));
      
      // Only fill in missing fields with text-based extraction
      if (!content.entryFee) {
        // Extract entry fee - look for various patterns
        const efPatterns = [
          /Cost:\s*\$?(\d+(?:\.\d{2})?)/i,
          /EF:\s*\$?(\d+(?:\.\d{2})?)/i,
          /Entry\s+Fee:\s*\$?(\d+(?:\.\d{2})?)/i,
          /Fee:\s*\$?(\d+(?:\.\d{2})?)/i,
          /\$(\d+(?:\.\d{2})?)\s*entry/i,
          /\$(\d+(?:\.\d{2})?)\s*(?:onsite|advance|pre-?registration)/i,
          /(?:Advance|Online)\s*(?:Registration|Entry):\s*\$?(\d+(?:\.\d{2})?)/i
        ];
        
        for (const pattern of efPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            content.entryFee = `$${match[1]}`;
            break;
          }
        }
      }
      
      if (!content.format) {
        // Extract format with better pattern matching
        const formatPatterns = [
          /Format:\s*([^.!?\n]{1,200}?)(?:\s+(?:Sections|Date|Time|Rounds|EF|Entry|Address|Information|Prizes|Cost):|$)/i,
          /Tournament\s+Format:\s*([^.!?\n]{1,200}?)(?:\s+(?:Sections|Date|Time|Rounds|EF|Entry|Address|Information|Prizes|Cost):|$)/i,
          /(?:^|\s)((?:[\d-]+\s+)?rounds?\s+swiss|swiss\s+system)[^.!?\n]{0,100}/i,
          /(?:^|\s)(round\s+robin)[^.!?\n]{0,50}/i,
          /(G\/\d+[^.!?\n]{0,50})/i,
          /(\d+\s+rounds?\s+[A-Za-z\s]+)/i
        ];
        
        for (const pattern of formatPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let formatText = match[1] || match[0];
            formatText = cleanExtractedText(formatText);
            if (formatText.length > 5) {
              content.format = formatText.substring(0, 150);
              break;
            }
          }
        }
      }
      
      if (!content.sections) {
        // Extract sections with better pattern matching
        const sectionsPatterns = [
          /Sections:\s*([^.!?\n]{1,200}?)(?:\s+(?:Date|Time|Rounds|EF|Entry|Address|Information|Prizes|Format|Cost):|$)/i,
          /Section:\s*([^.!?\n]{1,200}?)(?:\s+(?:Date|Time|Rounds|EF|Entry|Address|Information|Prizes|Format|Cost):|$)/i,
          /(Players\s+(?:may\s+be\s+)?divided\s+into\s+sections[^.!?\n]{0,100})/i,
          /((?:Under|U)\d+[^.!?\n]{0,50})/i,
          /((?:Open|Championship)\s+(?:section|division)[^.!?\n]{0,50})/i
        ];
        
        for (const pattern of sectionsPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let sectionsText = match[1] || match[0];
            sectionsText = sectionsText.trim().replace(/\s+/g, ' ');
            
            // Filter out malformed Unicode sequences
            if (sectionsText.length > 5 && !sectionsText.includes('u00') && !sectionsText.match(/[^\x20-\x7E\u00A0-\uFFFF]/)) {
              content.sections = sectionsText.substring(0, 150);
              break;
            }
          }
        }
      }
      
      if (!content.timeControl) {
        // Extract time control with better pattern matching
        const timePatterns = [
          /Time:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Sections|Date|Rounds|EF|Entry|Information|Prizes|Format|Cost):|$)/i,
          /Time\s+Control:\s*([^.!?\n]{1,100}?)(?:\s+(?:Sections|Date|Rounds|EF|Entry|Address|Information|Prizes|Format|Cost):|$)/i,
          /TC:\s*([^.!?\n]{1,100}?)(?:\s+(?:Sections|Date|Rounds|EF|Entry|Address|Information|Prizes|Format|Cost):|$)/i,
          /(G\/\d+[^.!?\n]{0,50})/i,
          /(\d+\s*(?:minutes?|mins?|hrs?|hours?)[^.!?\n]{0,50})/i,
          /(\d+\s*min\s+\+\s*\d+\s*sec[^.!?\n]{0,50})/i
        ];
        
        for (const pattern of timePatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let timeText = match[1] || match[0];
            timeText = cleanExtractedText(timeText);
            if (timeText.length > 2) {
              content.timeControl = timeText.substring(0, 100);
              break;
            }
          }
        }
      }
      
      if (!content.rounds) {
        // Extract rounds
        const roundsPatterns = [
          /Rounds?:\s*(\d+)/i,
          /(\d+)\s*rounds?/i,
          /Round\s*(\d+)/i,
          /(\d+)[\s-]*round/i
        ];
        
        for (const pattern of roundsPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            content.rounds = match[1];
            break;
          }
        }
      }
      
      if (!content.prizes) {
        // Extract prizes with better pattern matching
        const prizesPatterns = [
          /Prizes?:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Cost):|$)/i,
          /Prize:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Cost):|$)/i,
          /Awards?:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Cost):|$)/i,
          /(Subject\s+to\s+number\s+of\s+entries[^.!?\n]{0,100})/i,
          /(minimum\s+\$\d+[^.!?\n]{0,100})/i,
          /((?:First|1st)\s+place[^.!?\n]{0,50})/i,
          /(\$\d+\s+(?:guaranteed|minimum)[^.!?\n]{0,50})/i
        ];
        
        for (const pattern of prizesPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let prizesText = match[1] || match[0];
            prizesText = prizesText.trim().replace(/\s+/g, ' ');
            if (prizesText.length > 5) {
              content.prizes = prizesText.substring(0, 200);
              break;
            }
          }
        }
      }
      
      if (!content.address) {
        // Extract address/location with strict address-only pattern matching
        const addressPatterns = [
          /Address:\s*(\d+\s+[A-Za-z\s\-\.]+(?:HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)[^.!?\n]*?(?:Suite|Apt|Unit|#)?[^.!?\n]*?[A-Z]{2}(?:\s*\d{5})?)/i,
          // Specific known address
          /(498\s*Kings\s*HWY[^.!?\n]*Cherry\s*Hill[^.!?\n]*NJ)/i,
          // Generic street address with number, street type and state
          /(\d+\s+[A-Za-z\s\-\.]+(?:HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)[^.!?\n]*[A-Z]{2}(?:\s*\d{5})?)/i
        ];
        
        for (const pattern of addressPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let addressText = match[1] || match[0];
            addressText = cleanExtractedText(addressText);
            
            // Very strict filtering - must be a real street address
            if (addressText.length > 15 && 
                addressText.length < 200 &&
                !addressText.includes('meta ') && 
                !addressText.includes('name=') &&
                !addressText.includes('content=') &&
                !addressText.includes('http') &&
                // Must start with a street number
                /^\d+\s/.test(addressText) &&
                // Must contain a street type
                /(HWY|Highway|Street|St|Ave|Avenue|Blvd|Boulevard|Road|Rd|Drive|Dr|Lane|Ln|Way|Court|Ct|Circle|Cir|Place|Pl)/i.test(addressText) &&
                // Should not contain non-address information
                !addressText.toLowerCase().includes('questions') &&
                !addressText.toLowerCase().includes('contact') &&
                !addressText.toLowerCase().includes('organizer') &&
                !addressText.toLowerCase().includes('grandmaster') &&
                !addressText.toLowerCase().includes('registration') &&
                !addressText.toLowerCase().includes('rsvp') &&
                !addressText.toLowerCase().includes('tournament')) {
              content.address = addressText;
              break;
            }
          }
        }
      }
      
      if (!content.venue) {
        // Extract venue separately if not captured above
        const venuePatterns = [
          /Venue:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Contact):|$)/i,
          /Location:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Contact):|$)/i,
          /Site:\s*([^.!?\n]{1,200}?)(?:\s+(?:Address|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Contact):|$)/i,
          // Venue name patterns without address details
          /([A-Za-z\s&\-\.]+(?:Innovation\s*Center|School|Academy|Center|Centre|Library|Club|Hotel|Institute|Foundation|Community\s*Center))/i,
          /(South\s*Jersey\s*Innovation\s*Center)/i
        ];
        
        for (const pattern of venuePatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let venueText = match[1] || match[0];
            venueText = cleanExtractedText(venueText);
            
            // Check if this looks like a venue name (not a full address)
            if (venueText.length > 5 && venueText.length < 100 &&
                !venueText.includes('meta ') && 
                !venueText.includes('name=') &&
                !venueText.includes('content=') &&
                !venueText.includes('http') &&
                !venueText.match(/\d{3,5}\s+/) && // Doesn't start with street number
                !venueText.toLowerCase().includes('questions') &&
                !venueText.toLowerCase().includes('contact')) {
              content.venue = venueText;
              break;
            }
          }
        }
      }
      
      if (!content.date) {
        // Extract date information
        const datePatterns = [
          /Date:\s*([^.!?\n]{1,200}?)(?:\s+(?:Time|Address|Information|Format|Sections|Rounds|EF|Entry|Prizes|Cost):|$)/i,
          /((?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s*[A-Za-z]+\s*\d+,?\s*\d{4})/i,
          /([A-Za-z]+\s+\d+\s*-\s*\d+,?\s*\d{4})/i,
          /([A-Za-z]+\s+\d+(?:st|nd|rd|th)?,?\s*\d{4})/i,
          /(\d{1,2}\/\d{1,2}\/\d{4})/i,
          /(\d{4}-\d{2}-\d{2})/i
        ];
        
        for (const pattern of datePatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let dateText = match[1] || match[0];
            dateText = cleanExtractedText(dateText);
            if (dateText.length > 5) {
              content.date = dateText.substring(0, 100);
              break;
            }
          }
        }
      }
      
      if (!content.contact) {
        // Extract contact information
        const contactPatterns = [
          /Questions?:\s*([^.!?\n]{1,200}?)(?:\s+(?:Led|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /Contact:\s*([^.!?\n]{1,200}?)(?:\s+(?:Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /Info:\s*([^.!?\n]{1,200}?)(?:\s+(?:Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /Information:\s*([^.!?\n]{1,200}?)(?:\s+(?:Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /([\w.-]+@[\w.-]+\.[a-zA-Z]{2,}[^.!?\n]{0,100})/i,
          /(\(\d{3}\)\s*\d{3}-\d{4})/i,
          /(\d{3}-\d{3}-\d{4})/i
        ];
        
        for (const pattern of contactPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let contactText = match[1] || match[0];
            contactText = cleanExtractedText(contactText);
            
            if (contactText.length > 3) {
              content.contact = contactText.substring(0, 150);
              break;
            }
          }
        }
      }
      
      if (!content.organizer) {
        // Extract grandmaster/organizer information
        const gmPatterns = [
          /Led\s+by\s+Grandmasters?\s*:?\s*([^.!?\n]{1,200}?)(?:\s+(?:See|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /Grandmasters?\s*:?\s*([^.!?\n]{1,200}?)(?:\s+(?:See|Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /GM\s+([A-Za-z\s]+)(?:\s+GM|\s+See|\s+https?|$)/gi,
          /(?:Organized|Directed)\s+by:?\s*([^.!?\n]{1,100}?)(?:\s+(?:Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i,
          /Organizer:\s*([^.!?\n]{1,100}?)(?:\s+(?:Information|Format|Sections|Date|Time|Rounds|EF|Entry|Prizes|Cost|Address):|$)/i
        ];
        
        for (const pattern of gmPatterns) {
          const match = cleanText.match(pattern);
          if (match) {
            let gmText = match[1] || match[0];
            gmText = cleanExtractedText(gmText);
            
            // Special handling for multiple GM names
            if (pattern.source.includes('GM\\s+')) {
              // Extract all GM names
              const gmMatches = [...cleanText.matchAll(/GM\s+([A-Za-z\s]+?)(?=\s+GM|\s+See|\s+https?|$)/gi)];
              if (gmMatches.length > 0) {
                const gmNames = gmMatches.map(m => cleanExtractedText(m[1])).filter(name => name.length > 2);
                if (gmNames.length > 0) {
                  content.organizer = gmNames.join(', ');
                  break;
                }
              }
            } else if (gmText.length > 2) {
              content.organizer = gmText.substring(0, 200);
              break;
            }
          }
        }
      }

      if (!content.information) {
        // AGGRESSIVE AMENITY EXTRACTION - Try multiple approaches
        // // console.log(('Starting aggressive information extraction...');
        
        const infoTexts = [];
        
        // APPROACH 1: Search raw HTML for amenity keywords INCLUDING form elements
        const rawHtmlAmenities = [];
        const amenityKeywords = [
          'no checks accepted',
          'credit cards welcome',
          'credit cards accepted',
          'complimentary parking',
          'free parking',
          'parking available',
          'free wifi',
          'wifi throughout',
          'restaurants within',
          'walking distance',
          'chess sets provided',
          'clocks provided',
          'equipment provided'
        ];
        
        // // console.log(('Searching for amenities in HTML...');
        
        // First, look in form elements (inputs, options, labels, divs)
        const formElementPatterns = [
          /<input[^>]*value=['"]([^'"]*)/gi,
          /<option[^>]*>([^<]*)/gi,
          /<label[^>]*>([^<]*)/gi,
          /<div[^>]*class[^>]*>([^<]*)/gi,
          /<span[^>]*>([^<]*)/gi,
          /<p[^>]*>([^<]*)/gi,
          /<li[^>]*>([^<]*)/gi
        ];
        
        for (const pattern of formElementPatterns) {
          const matches = [...html.matchAll(pattern)];
          for (const match of matches) {
            const text = match[1];
            if (text) {
              for (const keyword of amenityKeywords) {
                const keywordRegex = new RegExp(keyword.replace(/\s+/g, '\\s*'), 'gi');
                if (keywordRegex.test(text)) {
                  // // console.log((`Found "${keyword}" in form element:`, text);
                  let cleaned = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                  if (cleaned.length > 10 && cleaned.length < 150 && !cleaned.toLowerCase().includes('template')) {
                    rawHtmlAmenities.push(cleaned);
                  }
                }
              }
            }
          }
        }
        
        // Then look for keywords in general HTML content
        for (const keyword of amenityKeywords) {
          const regex = new RegExp(keyword.replace(/\s+/g, '\\s+'), 'gi');
          const matches = html.match(regex);
          if (matches) {
            // // console.log((`Found amenity keyword "${keyword}" in raw HTML:`, matches.length, 'times');
            
            // Try to extract surrounding context
            const contextRegex = new RegExp(`[^<>{}"]{0,50}${keyword.replace(/\s+/g, '\\s+')}[^<>{}"]{0,50}`, 'gi');
            const contextMatches = html.match(contextRegex);
            if (contextMatches) {
              for (const match of contextMatches) {
                let cleaned = match.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                if (cleaned.length > 10 && cleaned.length < 150 && !cleaned.toLowerCase().includes('template')) {
                  rawHtmlAmenities.push(cleaned);
                }
              }
            }
          }
        }
        
        // // console.log(('Raw HTML amenities found:', rawHtmlAmenities);
        infoTexts.push(...rawHtmlAmenities);
        
        // APPROACH 2: Enhanced text-based patterns with more variations
        const enhancedInfoPatterns = [
          // Payment variations
          /(No\s+checks?\s+(?:accepted|allowed)[^.!?\n<>]{0,50})/gi,
          /(Credit\s+cards?\s+(?:accepted|welcome|only)[^.!?\n<>]{0,50})/gi,
          /(Cash\s+(?:only|accepted|welcome)[^.!?\n<>]{0,50})/gi,
          /(Payment[^.!?\n<>]*(?:credit|cash|check)[^.!?\n<>]{0,50})/gi,
          
          // Parking variations
          /((?:Free|Complimentary|Available)\s+parking[^.!?\n<>]{0,50})/gi,
          /(Parking[^.!?\n<>]*(?:free|available|complimentary)[^.!?\n<>]{0,50})/gi,
          
          // WiFi variations
          /(Free\s+WiFi[^.!?\n<>]{0,50})/gi,
          /(WiFi[^.!?\n<>]*(?:free|available|complimentary)[^.!?\n<>]{0,50})/gi,
          /(Internet[^.!?\n<>]*(?:free|available)[^.!?\n<>]{0,50})/gi,
          
          // Restaurant variations
          /(Restaurants?\s+(?:within|nearby|walking\s+distance)[^.!?\n<>]{0,50})/gi,
          /((?:Food|Dining)\s+(?:available|nearby|within)[^.!?\n<>]{0,50})/gi,
          /(Walking\s+distance[^.!?\n<>]*(?:restaurant|food|dining)[^.!?\n<>]{0,50})/gi,
          
          // Chess equipment variations
          /(Chess\s+sets[^.!?\n<>]*(?:provided|available|supplied)[^.!?\n<>]{0,50})/gi,
          /((?:Sets|Clocks|Equipment)\s+(?:provided|available|supplied)[^.!?\n<>]{0,50})/gi,
          /((?:Provided|Available|Supplied)[^.!?\n<>]*(?:chess|sets|clocks|equipment)[^.!?\n<>]{0,50})/gi
        ];
        
        for (const pattern of enhancedInfoPatterns) {
          const matches = cleanText.match(pattern);
          if (matches) {
            // // console.log((`Pattern matched:`, pattern.source, '- Found:', matches.length);
            for (const match of matches) {
              let infoText = cleanExtractedText(match);
              if (infoText.length > 5 && infoText.length < 200) {
                // Very lenient filtering for debugging
                if (!infoTexts.some(existing => existing.toLowerCase().includes(infoText.toLowerCase().substring(0, Math.min(8, infoText.length))))) {
                  // // console.log(('Adding info text:', infoText);
                  infoTexts.push(infoText);
                }
              }
            }
          }
        }
        
        // APPROACH 3: Simple keyword search in clean text
        const simpleKeywords = ['no checks', 'credit card', 'parking', 'wifi', 'restaurant', 'chess set'];
        for (const keyword of simpleKeywords) {
          if (cleanText.toLowerCase().includes(keyword)) {
            // // console.log((`Simple keyword "${keyword}" found in clean text`);
            // Find the sentence containing this keyword
            const sentences = cleanText.split(/[.!?]+/);
            for (const sentence of sentences) {
              if (sentence.toLowerCase().includes(keyword) && sentence.length > 10 && sentence.length < 200) {
                const cleaned = cleanExtractedText(sentence);
                if (cleaned && !infoTexts.some(existing => existing.toLowerCase().includes(cleaned.toLowerCase().substring(0, Math.min(8, cleaned.length))))) {
                  // // console.log(('Adding sentence with keyword:', cleaned);
                  infoTexts.push(cleaned);
                }
              }
            }
          }
        }
        
        // APPROACH 4: Try to find any text with these specific phrases regardless of HTML structure
        const specificPhrases = [
          'No checks accepted',
          'Credit cards welcome',
          'Complimentary parking available',
          'Free WiFi throughout the venue',
          'Restaurants within walking distance',
          'Chess sets and clocks provided'
        ];
        
        for (const phrase of specificPhrases) {
          // Search in both HTML and clean text
          const htmlRegex = new RegExp(phrase.replace(/\s+/g, '\\s*'), 'gi');
          if (html.match(htmlRegex) || cleanText.match(htmlRegex)) {
            // // console.log((`Specific phrase "${phrase}" found!`);
            if (!infoTexts.includes(phrase)) {
              infoTexts.push(phrase);
            }
          }
        }
        
        // // console.log(('Final info texts collected:', infoTexts);
        
        if (infoTexts.length > 0) {
          content.information = infoTexts.join('; ').substring(0, 500);
          // // console.log(('FINAL INFORMATION FIELD SET:', content.information);
        } else {
          // If we already have template information, remove it since we couldn't find real amenities
          if (content.information && (content.information.toLowerCase().includes('template') || content.information.toLowerCase().includes('clone'))) {
            // // console.log(('Removing template information since no real amenities found');
            delete content.information;
          }
          
          // // console.log(('NO INFORMATION FOUND - Raw text contains these amenity keywords:');
          for (const keyword of simpleKeywords) {
            if (cleanText.toLowerCase().includes(keyword)) {
              // // console.log((`- Found "${keyword}" in position:`, cleanText.toLowerCase().indexOf(keyword));
            }
          }
          
          // Last resort - just grab any text that mentions these amenities
          const lastResortPattern = /((?:[^.!?\n]{0,100}(?:parking|wifi|restaurant|chess|credit|payment|checks)[^.!?\n]{0,100}))/gi;
          const lastResortMatches = cleanText.match(lastResortPattern);
          if (lastResortMatches) {
            // // console.log(('Last resort matches:', lastResortMatches.slice(0, 5));
            const filtered = lastResortMatches
              .map(m => cleanExtractedText(m))
              .filter(m => m.length > 10 && m.length < 200 && !m.toLowerCase().includes('template'))
              .slice(0, 3);
            if (filtered.length > 0) {
              content.information = filtered.join('; ');
              // // console.log(('LAST RESORT INFORMATION SET:', content.information);
            }
          }
        }
        
        // Final check - if information still contains template info and we found amenities elsewhere, override it
        if (content.information && content.information.toLowerCase().includes('template') && infoTexts.length === 0) {
          // // console.log(('Template information found but no amenities extracted - checking HTML more thoroughly...');
          
          // Very aggressive search for the exact phrases from the image
          const exactPhrases = [
            'No checks accepted at venue - Credit cards welcome',
            'Complimentary parking available', 
            'Free WiFi throughout the venue',
            'Restaurants within walking distance',
            'Chess sets and clocks provided'
          ];
          
          let foundExactPhrases = [];
          for (const phrase of exactPhrases) {
            // Search with flexible spacing
            const flexRegex = new RegExp(phrase.replace(/\s+/g, '\\s*').replace(/[-–—]/g, '\\s*[-–—]\\s*'), 'gi');
            if (html.match(flexRegex) || cleanText.match(flexRegex)) {
              // // console.log((`Found exact phrase: "${phrase}"`);
              foundExactPhrases.push(phrase);
            }
          }
          
          if (foundExactPhrases.length > 0) {
            content.information = foundExactPhrases.join('; ');
            // // console.log(('OVERRIDING with exact phrases:', content.information);
          }
        }
      }

      // // console.log(('Extracted web content:', {
        // ...content,
        // totalFields: Object.keys(content).length,
        // extractedFields: Object.keys(content).filter(key => content[key]).join(', '),
        // cleanTextSample: cleanText.substring(0, 200) + '...',
        // informationContent: content.information,
        // informationLength: content.information ? content.information.length : 0
      // });
      
      // Debug log for information extraction
      if (content.information) {
        // // console.log(('INFORMATION FIELD FOUND:', content.information);
      } else {
        // // console.log(('NO INFORMATION FIELD EXTRACTED - checking raw content...');
        // Log if any of the expected amenities appear in the raw text
        const amenityChecks = {
          'no checks': /no\s+checks/i.test(cleanText),
          'credit cards': /credit\s+cards?/i.test(cleanText),
          'parking': /parking/i.test(cleanText),
          'wifi': /wifi/i.test(cleanText),
          'restaurant': /restaurant/i.test(cleanText),
          'chess sets': /chess\s+sets/i.test(cleanText)
        };
        // // console.log(('Amenity keywords found in raw text:', amenityChecks);
        // // console.log(('Raw text sample around amenities:', cleanText.substring(0, 1000));
      }
      return content;
    } catch (error) {
      console.error('Error extracting web content:', error);
      return null;
    }
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return BRAND_GREEN;
      case 'completed':
        return '#666';
      case 'cancelled':
        return '#ff4444';
      default:
        return BRAND_ORANGE;
    }
  };

  const _REMOVED_isDataMalformed = (webContent) => {
    if (!webContent) return false;
    
    // console.log(('🔍 Checking malformed data for:', Object.keys(webContent), webContent);
    
    // Check for common signs of malformed data
    const malformedIndicators = [
      // Multiple consecutive quotes
      /"{2,}/,
      // Escaped characters that shouldn't be there
      /\\[nrtfv]/,
      // Double-escaped characters
      /\\\\[nrtfv]/,
      // HTML entities that weren't decoded properly
      /&[a-zA-Z0-9]+;/,
      // Unicode escape sequences
      /\\u[0-9a-fA-F]{4}/,
      // Weird JSON fragments
      /{[^}]*"[^"]*"[^}]*}/,
      // Template placeholders
      /\{[a-zA-Z_][a-zA-Z0-9_]*\}/,
      // Multiple consecutive special characters
      /[^\w\s]{3,}/,
      // Broken HTML tags
      /<[^>]*[<>]/,
      // Data that looks like raw code or metadata
      /(?:meta|script|style|href|src)[\s=]/i,
      // Form field names or IDs
      /(?:field|input|form)[\d_]/i,
    ];
    
    // Check all extracted values for malformed patterns
    const allValues = Object.values(webContent).filter(value => typeof value === 'string');
    
    for (const value of allValues) {
      // Check if any value contains malformed indicators
      for (const pattern of malformedIndicators) {
        if (pattern.test(value)) {
          // console.log((`🚨 Malformed data detected in value: "${value.substring(0, 100)}..." - Pattern: ${pattern}`);
          return true;
        }
      }
      
      // Check for values that are mostly non-alphanumeric characters
      const alphanumericRatio = (value.match(/[a-zA-Z0-9\s]/g) || []).length / value.length;
      if (value.length > 10 && alphanumericRatio < 0.7) {
        // // console.log((`Low alphanumeric ratio detected: "${value}" - Ratio: ${alphanumericRatio}`);
        return true;
      }
      
      // Check for extremely long values that might be malformed
      if (value.length > 300) {
        // // console.log((`Extremely long value detected: "${value.substring(0, 50)}..."`);
        return true;
      }
      
      // Check for values that contain template-like content
      if (value.toLowerCase().includes('template') && value.toLowerCase().includes('form')) {
        // // console.log((`Template content detected: "${value}"`);
        return true;
      }
    }
    
    // console.log((`🔍 Malformed check complete. Field count: ${Object.keys(webContent).length}, No malformed patterns found.`);
    return false;
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading tournament details...</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  if (!tournament) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
          style={styles.gradientBackground}
        >
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={64} color="rgba(255, 255, 255, 0.8)" />
              <Text style={styles.errorText}>Tournament not found</Text>
              <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                <Text style={styles.backButtonText}>Go Back</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  const isActiveUpcoming = tournament.status?.toLowerCase() === 'active' &&
                     (!tournament.start_date || new Date(tournament.start_date) > new Date());

  const canRegister = isActiveUpcoming;

  const isCompletedOrCancelled = tournament.status?.toLowerCase() === 'completed' ||
                                tournament.status?.toLowerCase() === 'cancelled';

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.container}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backIcon}>
            <Ionicons name="arrow-back" size={24} color="#0f172a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Tournament Details</Text>
        </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.titleSection}>
            <Text style={styles.tournamentName}>{tournament.name_of_tournament || tournament.tournament_name}</Text>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(tournament.status) }]}>
              <Text style={styles.statusText}>{tournament.status || 'Pending'}</Text>
            </View>
          </View>

          {/* Tournament Details */}
          <View style={styles.detailsCard}>
            <Text style={styles.sectionTitle}>Tournament Details</Text>
            <View style={styles.webContentSection}>
              {tournament.level && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Level:</Text>
                  <Text style={styles.value}>{tournament.level}</Text>
                </View>
              )}
              {tournament.format_type && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Format:</Text>
                  <Text style={styles.value}>{tournament.format_type}</Text>
                </View>
              )}
              {tournament.entry_fee != null && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Entry Fee:</Text>
                  <Text style={styles.value}>${Number(tournament.entry_fee).toFixed(2)}</Text>
                </View>
              )}
              {tournament.start_date && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Date:</Text>
                  <Text style={styles.value}>
                    {formatDate(tournament.start_date)}
                    {tournament.end_date && tournament.end_date !== tournament.start_date
                      ? ` – ${formatDate(tournament.end_date)}` : ''}
                  </Text>
                </View>
              )}
              {tournament.start_time && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Start Time:</Text>
                  <Text style={styles.value}>{formatTime(tournament.start_time)}</Text>
                </View>
              )}
              {tournament.time_control_type && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Time Control:</Text>
                  <Text style={styles.value}>
                    {tournament.time_control_type}
                    {tournament.time_control_duration ? ` (${tournament.time_control_duration})` : ''}
                  </Text>
                </View>
              )}
              {tournament.sections && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Sections:</Text>
                  <Text style={styles.value}>{tournament.sections}</Text>
                </View>
              )}
              {tournament.rounds && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Rounds:</Text>
                  <Text style={styles.value}>{tournament.rounds}</Text>
                </View>
              )}
              {tournament.prizes && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Prizes:</Text>
                  <Text style={styles.value}>{tournament.prizes}</Text>
                </View>
              )}
              <View style={styles.detailRow}>
                <Text style={styles.label}>Venue:</Text>
                <Text style={styles.value}>{tournament.venue_name || 'South Jersey Innovation Center'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.label}>Address:</Text>
                <Text style={styles.value}>{tournament.venue_address || 'Cherry Hill, NJ'}</Text>
              </View>
              {tournament.registration_deadline && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Registration Deadline:</Text>
                  <Text style={styles.value}>{formatDate(tournament.registration_deadline)}</Text>
                </View>
              )}
              {tournament.tournament_description && (
                <View style={styles.detailRow}>
                  <Text style={styles.label}>Description:</Text>
                  <Text style={styles.value}>{tournament.tournament_description}</Text>
                </View>
              )}
            </View>
          </View>

          {canRegister && (
            <TouchableOpacity style={styles.registerButton} onPress={handleRegister}>
              <Ionicons name="person-add" size={20} color="#fff" style={styles.registerIcon} />
              <Text style={styles.registerButtonText}>Register for Tournament</Text>
            </TouchableOpacity>
          )}

          {isCompletedOrCancelled && (
            <View style={styles.disabledRegistrationContainer}>
              <Ionicons name="ban" size={24} color="#999" />
              <Text style={styles.disabledRegistrationText}>
                Registration closed - Tournament {tournament.status?.toLowerCase()}
              </Text>
            </View>
          )}

          {!canRegister && !isCompletedOrCancelled && (
            <View style={styles.noRegistrationContainer}>
              <Ionicons name="alert-circle-outline" size={24} color="#666" />
              <Text style={styles.noRegistrationText}>Registration not available</Text>
            </View>
          )}
        </View>
      </ScrollView>
      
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: '#1e293b',
    marginTop: 16,
    marginBottom: 24,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  backButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  backButtonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  header: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  backIcon: {
    marginRight: 15,
    padding: 4,
    borderRadius: 8,
  },
  headerTitle: {
    color: '#0f172a',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  titleSection: {
    marginBottom: 18,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  tournamentName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1a1a1a',
    marginBottom: 10,
    lineHeight: 28,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  detailsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 16,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  detailRow: {
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  value: {
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '500',
    lineHeight: 22,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  locationIcon: {
    marginRight: 6,
  },
  locationText: {
    fontSize: 16,
    color: '#0284c7',
    fontWeight: '600',
    textDecorationLine: 'underline',
    flex: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  registerButton: {
    backgroundColor: 'rgba(40, 167, 69, 0.8)',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  registerIcon: {
    marginRight: 10,
  },
  registerButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  secondaryRegisterButton: {
    backgroundColor: 'rgba(255, 107, 53, 0.8)',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  secondaryRegisterIcon: {
    marginRight: 10,
  },
  secondaryRegisterButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  noRegistrationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderStyle: 'dashed',
  },
  noRegistrationText: {
    marginLeft: 8,
    fontSize: 15,
    color: '#475569',
    fontWeight: '500',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  disabledRegistrationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderStyle: 'dashed',
  },
  disabledRegistrationText: {
    marginLeft: 8,
    fontSize: 15,
    color: '#64748b',
    fontWeight: '500',
    textAlign: 'center',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  webContentSection: {
    marginTop: 8,
  },
  loadingWebContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadingWebText: {
    marginLeft: 10,
    fontSize: 16,
    color: '#1e293b',
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  noContentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    opacity: 0.8,
  },
  noContentText: {
    marginLeft: 10,
    fontSize: 15,
    color: '#64748b',
    fontWeight: '500',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  malformedDataContainer: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    backgroundColor: '#fff8f0',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ffe5cc',
  },
  malformedDataTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#d97706',
    marginTop: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  malformedDataText: {
    fontSize: 15,
    color: '#92400e',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 20,
    fontWeight: '500',
  },
  registrationLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f59e0b',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  registrationLinkText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default PublicTournamentDetailScreen;
