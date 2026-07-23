import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  FlatList,
  Modal,
  Platform,
  Linking,
  Image,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import { authFetch } from '../utils/authFetch';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import BookingNotesCell from '../components/BookingNotesCell';
import BookingBadgesCell from '../components/BookingBadgesCell';
import { isFeatureEnabled } from '../utils/FeatureFlagsManager';
import * as Clipboard from 'expo-clipboard';

// QRCode is only used on native - web uses img tag with QR API
// We don't import it at all for web to avoid bundling issues

const BookingManagementScreen = ({ navigation }) => {
  const { width: screenWidth } = useWindowDimensions();
  const isMobile = screenWidth < 600;
  
  const [bookings, setBookings] = useState([]);
  const [filteredBookings, setFilteredBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('upcoming'); // upcoming, current, past
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('date'); // date, student, instructor, price
  const [sortOrder, setSortOrder] = useState('asc'); // asc, desc
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [updatingPayment, setUpdatingPayment] = useState(false);
  
  // Grouped by instructor states
  const [groupedBookings, setGroupedBookings] = useState({});
  const [collapsedInstructors, setCollapsedInstructors] = useState({});
  
  // PayPal Link states
  const [paypalEnabled, setPaypalEnabled] = useState(false);
  const [showPaypalLinkModal, setShowPaypalLinkModal] = useState(false);
  const [paypalLinkData, setPaypalLinkData] = useState(null);
  const [generatingPaypalLink, setGeneratingPaypalLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  
  // Full table view states
  const [showFullTableModal, setShowFullTableModal] = useState(false);
  const [allEnrollments, setAllEnrollments] = useState([]);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);

  // Current user (used for stamping "updated_by" on shared subject notes)
  const [currentUser, setCurrentUser] = useState({ id: null, name: '' });
  
  const [filters, setFilters] = useState({
    subject: '',
    instructor: '',
    lessonType: '',
    priceRange: { min: '', max: '' },
    dateRange: { start: '', end: '' }
  });

  // Filter dropdown states
  const [showSubjectDropdown, setShowSubjectDropdown] = useState(false);
  const [showInstructorDropdown, setShowInstructorDropdown] = useState(false);

  const tabs = [
    { id: 'upcoming', label: 'Upcoming', icon: 'calendar-outline' },
    { id: 'current', label: 'Current', icon: 'play-outline' },
    { id: 'past', label: 'Past', icon: 'checkmark-circle-outline' }
  ];

  const sortOptions = [
    { id: 'date', label: 'Date & Time' },
    { id: 'student', label: 'Student Name' },
    { id: 'instructor', label: 'Instructor' },
    { id: 'price', label: 'Price' },
    { id: 'subject', label: 'Subject' }
  ];

  // Get unique subjects and instructors for filter dropdowns
  const uniqueSubjects = [...new Set(bookings.map(b => b.subject).filter(Boolean))].sort();
  const uniqueInstructors = [...new Set(bookings.map(b => b.instructor_name).filter(Boolean))].sort();

  useEffect(() => {
    loadBookings();
    checkPaypalEnabled();
    (async () => {
      try {
        const [uid, fn, ln] = await Promise.all([
          AsyncStorage.getItem('users_id'),
          AsyncStorage.getItem('firstname'),
          AsyncStorage.getItem('lastname'),
        ]);
        setCurrentUser({
          id: uid || null,
          name: `${fn || ''} ${ln || ''}`.trim(),
        });
      } catch (e) {
        // Non-fatal - notes will still save without an updated_by stamp
      }
    })();
  }, []);

  useEffect(() => {
    filterAndSortBookings();
  }, [bookings, activeTab, searchQuery, sortBy, sortOrder, filters]);

  // Check if PayPal is enabled via feature flags
  const checkPaypalEnabled = async () => {
    try {
      const enabled = await isFeatureEnabled('card_payment');
      setPaypalEnabled(enabled);
    } catch (error) {
      console.error('Error checking PayPal feature flag:', error);
      setPaypalEnabled(false);
    }
  };

  const loadAllEnrollments = async () => {
    try {
      setLoadingEnrollments(true);
      const response = await fetch(buildApiUrl('/private-lesson-enrollments'));
      if (response.ok) {
        const data = await response.json();
        setAllEnrollments(data.enrollments || []);
      } else {
        WebCompatibleAlert.alert('Error', 'Failed to load enrollment data');
      }
    } catch (error) {
      console.error('Error loading enrollments:', error);
      WebCompatibleAlert.alert('Error', 'Failed to load enrollment data');
    } finally {
      setLoadingEnrollments(false);
    }
  };

  const openFullTableView = () => {
    setShowFullTableModal(true);
    loadAllEnrollments();
  };

  const loadBookings = async () => {
    try {
      setLoading(true);
      const [pvtRes, grpRes, campRes] = await Promise.all([
        fetch(buildApiUrl('/admin/bookings/all')),
        authFetch('/admin/group-lessons/all-enrollments'),
        authFetch('/admin/summer-camps/all-enrollments'),
      ]);
      const pvt = pvtRes.ok ? ((await pvtRes.json()).bookings || []) : [];
      const grp = grpRes.ok ? ((await grpRes.json()).enrollments || []) : [];
      const camp = campRes.ok ? ((await campRes.json()).enrollments || []) : [];
      pvt.forEach(b => { if (!b.lesson_format) b.lesson_format = 'private'; });
      setBookings([...pvt, ...grp, ...camp]);
    } catch (error) {
      console.error('Error loading bookings:', error);
      WebCompatibleAlert.alert('Error', 'Network error occurred');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadBookings();
    setRefreshing(false);
  };

  const filterAndSortBookings = () => {
    let filtered = [...bookings];

    // Filter by tab (upcoming, current, past)
    const now = new Date();
    filtered = filtered.filter(booking => {
      if (booking.lesson_format === 'group' || booking.lesson_format === 'camp') {
        const start = new Date(booking.start_date);
        const end = booking.end_date ? new Date(booking.end_date) : start;
        switch (activeTab) {
          case 'upcoming': return start > now;
          case 'current': return start <= now && end >= now;
          case 'past': return end < now;
          default: return true;
        }
      }
      const bookingDate = new Date(booking.lesson_date + ' ' + booking.lesson_time);
      const endTime = new Date(bookingDate.getTime() + (booking.duration || 60) * 60000);
      switch (activeTab) {
        case 'upcoming': return bookingDate > now;
        case 'current': return bookingDate <= now && endTime >= now;
        case 'past': return endTime < now;
        default: return true;
      }
    });

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(booking =>
        booking.student_name?.toLowerCase().includes(query) ||
        booking.instructor_name?.toLowerCase().includes(query) ||
        booking.subject?.toLowerCase().includes(query) ||
        booking.lesson_type?.toLowerCase().includes(query) ||
        booking.lesson_type_name?.toLowerCase().includes(query) ||
        booking.class_name?.toLowerCase().includes(query)
      );
    }

    // Apply additional filters
    if (filters.subject) {
      filtered = filtered.filter(booking => 
        booking.subject?.toLowerCase().includes(filters.subject.toLowerCase())
      );
    }
    if (filters.instructor) {
      filtered = filtered.filter(booking =>
        booking.instructor_name?.toLowerCase().includes(filters.instructor.toLowerCase())
      );
    }
    if (filters.lessonType) {
      filtered = filtered.filter(booking => {
        const fmt = booking.lesson_format || 'private';
        return filters.lessonType === 'private' ? fmt === 'private' : fmt === filters.lessonType;
      });
    }
    if (filters.priceRange.min) {
      filtered = filtered.filter(booking => 
        parseFloat(booking.price || 0) >= parseFloat(filters.priceRange.min)
      );
    }
    if (filters.priceRange.max) {
      filtered = filtered.filter(booking => 
        parseFloat(booking.price || 0) <= parseFloat(filters.priceRange.max)
      );
    }

    // Sort bookings
    filtered.sort((a, b) => {
      let aValue, bValue;
      
      switch (sortBy) {
        case 'date':
          aValue = (a.lesson_format === 'group' || a.lesson_format === 'camp') ? new Date(a.start_date) : new Date(a.lesson_date + ' ' + a.lesson_time);
          bValue = (b.lesson_format === 'group' || b.lesson_format === 'camp') ? new Date(b.start_date) : new Date(b.lesson_date + ' ' + b.lesson_time);
          break;
        case 'student':
          aValue = a.student_name?.toLowerCase() || '';
          bValue = b.student_name?.toLowerCase() || '';
          break;
        case 'instructor':
          aValue = a.instructor_name?.toLowerCase() || '';
          bValue = b.instructor_name?.toLowerCase() || '';
          break;
        case 'price':
          aValue = parseFloat(a.price || 0);
          bValue = parseFloat(b.price || 0);
          break;
        case 'subject':
          aValue = a.subject?.toLowerCase() || '';
          bValue = b.subject?.toLowerCase() || '';
          break;
        default:
          aValue = a.id || 0;
          bValue = b.id || 0;
      }

      if (sortOrder === 'desc') {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      } else {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      }
    });

    setFilteredBookings(filtered);
    
    // Group by instructor
    const grouped = {};
    filtered.forEach(booking => {
      const instructorName = booking.instructor_name || 'Unassigned';
      if (!grouped[instructorName]) {
        grouped[instructorName] = [];
      }
      grouped[instructorName].push(booking);
    });
    setGroupedBookings(grouped);
  };
  
  // Toggle single instructor collapse state
  const toggleInstructorCollapse = (instructorName) => {
    setCollapsedInstructors(prev => ({
      ...prev,
      [instructorName]: !prev[instructorName]
    }));
  };
  
  // Expand all instructors
  const expandAllInstructors = () => {
    const allExpanded = {};
    Object.keys(groupedBookings).forEach(name => {
      allExpanded[name] = false; // false = not collapsed = expanded
    });
    setCollapsedInstructors(allExpanded);
  };
  
  // Collapse all instructors
  const collapseAllInstructors = () => {
    const allCollapsed = {};
    Object.keys(groupedBookings).forEach(name => {
      allCollapsed[name] = true; // true = collapsed
    });
    setCollapsedInstructors(allCollapsed);
  };

  const formatDate = (dateStr, timeStr) => {
    try {
      const date = new Date(dateStr + ' ' + timeStr);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateStr || 'N/A';
    }
  };

  const formatTime = (timeStr) => {
    try {
      const [hours, minutes] = timeStr.split(':');
      const date = new Date();
      date.setHours(parseInt(hours), parseInt(minutes));
      return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return timeStr || 'N/A';
    }
  };

  const formatPriceShort = (price) => {
    const num = parseFloat(price || 0);
    return Number.isInteger(num) ? num.toFixed(0) : num.toFixed(2).replace(/0$/, '');
  };

  const getStatusColor = (booking) => {
    const now = new Date();
    const bookingDate = new Date(booking.lesson_date + ' ' + booking.lesson_time);
    const endTime = new Date(bookingDate.getTime() + (booking.duration || 60) * 60000);

    if (bookingDate > now) return '#2196F3'; // Blue for upcoming
    if (bookingDate <= now && endTime >= now) return '#4CAF50'; // Green for current
    return '#9E9E9E'; // Gray for past
  };

  const getStatusText = (booking) => {
    const now = new Date();
    const bookingDate = new Date(booking.lesson_date + ' ' + booking.lesson_time);
    const endTime = new Date(bookingDate.getTime() + (booking.duration || 60) * 60000);

    if (bookingDate > now) return 'Upcoming';
    if (bookingDate <= now && endTime >= now) return 'In Progress';
    return 'Completed';
  };

  const renderBookingCard = ({ item: booking }) => (
    <View style={styles.bookingCard}>
      <View style={styles.bookingHeader}>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName}>{booking.student_name || 'Unknown Student'}</Text>
          <View style={styles.statusContainer}>
            <View style={[styles.statusDot, { backgroundColor: getStatusColor(booking) }]} />
            <Text style={[styles.statusText, { color: getStatusColor(booking) }]}>
              {getStatusText(booking)}
            </Text>
          </View>
        </View>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>${parseFloat(booking.price || 0).toFixed(2)}</Text>
        </View>
      </View>

      <View style={styles.bookingDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="person-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>{booking.instructor_name || 'TBA'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="book-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>{booking.subject || booking.lesson_type || 'General'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>
            {formatDate(booking.lesson_date, booking.lesson_time)} at {formatTime(booking.lesson_time)}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={14} color="#64748b" />
          <Text style={styles.detailText}>{booking.duration || 60} minutes</Text>
        </View>
        {booking.payment_status === 'paid' && (
          <View style={styles.detailRow}>
            <Ionicons name="card-outline" size={16} color="#4CAF50" />
            <Text style={[styles.detailText, { color: '#4CAF50' }]}>
              Paid via {booking.payment_method || 'N/A'}
            </Text>
          </View>
        )}
        {booking.payment_status !== 'paid' && (
          <View style={styles.detailRow}>
            <Ionicons name="card-outline" size={16} color="#FF9800" />
            <Text style={[styles.detailText, { color: '#FF9800' }]}>
              Payment {booking.payment_status || 'pending'}
            </Text>
          </View>
        )}
      </View>

      {booking.payment_status !== 'paid' && (
        <TouchableOpacity 
          style={styles.markPaidButton}
          onPress={() => handleMarkPaid(booking)}
        >
          <Ionicons name="checkmark-circle-outline" size={18} color="#4CAF50" />
          <Text style={styles.markPaidText}>Mark as Paid</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const clearFilters = () => {
    setFilters({
      subject: '',
      instructor: '',
      lessonType: '',
      priceRange: { min: '', max: '' },
      dateRange: { start: '', end: '' }
    });
    setSearchQuery('');
  };

  const handleMarkPaid = (booking) => {
    setSelectedBooking(booking);
    setShowPaymentModal(true);
  };

  const updatePaymentStatus = async (paymentMethod) => {
    if (!selectedBooking) return;

   // console.log('PayPal payment method received:', paymentMethod);
    setUpdatingPayment(true);
    try {
      const requestBody = {
        payment_status: 'paid',
        payment_method: paymentMethod
      };
     // console.log('Sending request body:', requestBody);
      
      const response = await fetch(buildApiUrl(`/admin/booking/${selectedBooking.booking_id}/payment`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        WebCompatibleAlert.alert('Success', 'Payment status updated successfully');
        setShowPaymentModal(false);
        setSelectedBooking(null);
        loadBookings(); // Refresh the bookings list
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update payment');
      }
    } catch (error) {
      console.error('Error updating payment:', error);
      WebCompatibleAlert.alert('Error', 'Failed to update payment status');
    } finally {
      setUpdatingPayment(false);
    }
  };

  // Generate PayPal payment link for staff to send to student
  const generatePaypalLink = async () => {
    if (!selectedBooking) return;
    
    setGeneratingPaypalLink(true);
    setLinkCopied(false);
    
    try {
      const response = await fetch(buildApiUrl('/admin/paypal/generate-payment-link'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_id: selectedBooking.booking_id
        })
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        setPaypalLinkData(data);
        setShowPaymentModal(false);
        setShowPaypalLinkModal(true);
      } else {
        WebCompatibleAlert.alert('Error', data.error || 'Failed to generate PayPal link');
      }
    } catch (error) {
      console.error('Error generating PayPal link:', error);
      WebCompatibleAlert.alert('Error', 'Network error. Please try again.');
    } finally {
      setGeneratingPaypalLink(false);
    }
  };

  // Copy payment link to clipboard
  const copyPaymentLink = async () => {
    if (!paypalLinkData?.payment_link) return;
    
    try {
      await Clipboard.setStringAsync(paypalLinkData.payment_link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 3000);
    } catch (error) {
      console.error('Error copying link:', error);
      // Fallback for web
      if (Platform.OS === 'web') {
        try {
          await navigator.clipboard.writeText(paypalLinkData.payment_link);
          setLinkCopied(true);
          setTimeout(() => setLinkCopied(false), 3000);
        } catch (e) {
          WebCompatibleAlert.alert('Copy Link', paypalLinkData.payment_link);
        }
      }
    }
  };

  // Share payment link via different methods
  const shareViaEmail = () => {
    if (!paypalLinkData) return;
    
    const subject = encodeURIComponent(`Payment Link for Your SJIC Lab Lesson`);
    const body = encodeURIComponent(
      `Hello ${paypalLinkData.student_name},\n\n` +
      `Please complete your payment for:\n` +
      `${paypalLinkData.lesson_type}\n` +
      `Date: ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click here to pay securely via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `This link expires in ${paypalLinkData.expires_in}.\n\n` +
      `Thank you!\nSJIC Lab Team`
    );
    
    Linking.openURL(`mailto:?subject=${subject}&body=${body}`);
  };

  const shareViaSMS = () => {
    if (!paypalLinkData) return;
    
    const message = encodeURIComponent(
      `SJIC Lab Payment: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)} for ${paypalLinkData.lesson_type} on ${paypalLinkData.lesson_date}. ` +
      `Pay here: ${paypalLinkData.payment_link}`
    );
    
    const smsUrl = Platform.OS === 'ios' 
      ? `sms:&body=${message}`
      : `sms:?body=${message}`;
    
    Linking.openURL(smsUrl);
  };

  const shareViaWhatsApp = () => {
    if (!paypalLinkData) return;
    
    const message = encodeURIComponent(
      `*SJIC Lab Payment Request*\n\n` +
      `📚 ${paypalLinkData.lesson_type}\n` +
      `📅 ${paypalLinkData.lesson_date} at ${paypalLinkData.lesson_time}\n` +
      `💵 Amount: $${parseFloat(paypalLinkData.amount || 0).toFixed(2)}\n\n` +
      `Click to pay via PayPal:\n${paypalLinkData.payment_link}\n\n` +
      `⏰ Link expires in ${paypalLinkData.expires_in}`
    );
    
    Linking.openURL(`https://wa.me/?text=${message}`);
  };

  // Check payment status for a booking
  const checkPaymentStatus = async () => {
    if (!paypalLinkData?.booking_id) return;
    
    try {
      const response = await fetch(buildApiUrl(`/admin/paypal/check-payment/${paypalLinkData.booking_id}`));
      const data = await response.json();
      
      if (response.ok && data.success) {
        if (data.payment_status === 'paid') {
          WebCompatibleAlert.alert(
            'Payment Received! ✅',
            `The student has completed their PayPal payment.\n\nTransaction: ${data.paypal_order?.transaction_id || 'N/A'}`
          );
          setShowPaypalLinkModal(false);
          setPaypalLinkData(null);
          loadBookings(); // Refresh list
        } else {
          WebCompatibleAlert.alert(
            'Payment Pending',
            'The student has not completed payment yet. They may still be in the payment process.'
          );
        }
      }
    } catch (error) {
      console.error('Error checking payment status:', error);
      WebCompatibleAlert.alert('Error', 'Could not check payment status');
    }
  };

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#1e293b" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="calendar" size={20} color="#1e293b" style={{ marginRight: 8 }} />
            <Text style={styles.headerTitle}>Booking Management</Text>
            <TouchableOpacity style={styles.fullTableLink} onPress={openFullTableView}>
              <Ionicons name="grid-outline" size={16} color="#0284c7" />
              <Text style={styles.fullTableLinkText}>Full Table</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.filterButton} onPress={() => setShowFilterModal(true)}>
            <Ionicons name="filter" size={20} color="#1e293b" />
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={26} color="#0284c7" />
          <TextInput
            style={styles.searchInput}
            placeholder="🔍 Search by student, instructor, or subject..."
            placeholderTextColor="#0284c7"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={26} color="#0284c7" />
            </TouchableOpacity>
          )}
        </View>

        {/* Tabs */}
        <View style={[styles.tabsContainer, isMobile && styles.tabsContainerMobile]}>
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tab, isMobile && styles.tabMobile, activeTab === tab.id && styles.activeTab]}
              onPress={() => setActiveTab(tab.id)}
            >
              <Ionicons 
                name={tab.icon} 
                size={isMobile ? 14 : 18} 
                color={activeTab === tab.id ? '#1e293b' : '#64748b'} 
              />
              <Text style={[styles.tabText, isMobile && styles.tabTextMobile, activeTab === tab.id && styles.activeTabText]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sort Options */}
        <View style={[styles.sortContainer, isMobile && styles.sortContainerMobile]}>
          {!isMobile && <Text style={styles.sortLabel}>Sort by:</Text>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {sortOptions.map(option => (
              <TouchableOpacity
                key={option.id}
                style={[styles.sortOption, sortBy === option.id && styles.activeSortOption]}
                onPress={() => {
                  if (sortBy === option.id) {
                    setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                  } else {
                    setSortBy(option.id);
                    setSortOrder('asc');
                  }
                }}
              >
                <Text style={[styles.sortText, sortBy === option.id && styles.activeSortText]}>
                  {option.label}
                </Text>
                {sortBy === option.id && (
                  <Ionicons 
                    name={sortOrder === 'asc' ? 'chevron-up' : 'chevron-down'} 
                    size={14} 
                    color="#1e293b" 
                  />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Filter Dropdowns */}
        <View style={[styles.filterContainer, isMobile && styles.filterContainerMobile]}>
          {!isMobile && <Text style={styles.filterLabel}>Filter by:</Text>}
          {/* Subject Filter */}
          <View style={styles.filterDropdownWrapper}>
            <TouchableOpacity
              style={[styles.filterDropdown, filters.subject && styles.activeFilterDropdown]}
              onPress={() => {
                setShowSubjectDropdown(!showSubjectDropdown);
                setShowInstructorDropdown(false);
              }}
            >
              <Ionicons name="book-outline" size={16} color={filters.subject ? '#0284c7' : '#64748b'} />
              <Text style={[styles.filterDropdownText, filters.subject && styles.activeFilterDropdownText]} numberOfLines={1}>
                {filters.subject || 'Subject'}
              </Text>
              <Ionicons name={showSubjectDropdown ? 'chevron-up' : 'chevron-down'} size={14} color={filters.subject ? '#0284c7' : '#64748b'} />
            </TouchableOpacity>
            {showSubjectDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView style={styles.dropdownScrollView} nestedScrollEnabled={true}>
                  <TouchableOpacity
                    style={styles.dropdownItem}
                    onPress={() => {
                      setFilters(prev => ({ ...prev, subject: '' }));
                      setShowSubjectDropdown(false);
                    }}
                  >
                    <Text style={[styles.dropdownItemText, !filters.subject && styles.activeDropdownItemText]}>
                      All Subjects
                    </Text>
                    {!filters.subject && <Ionicons name="checkmark" size={16} color="#0284c7" />}
                  </TouchableOpacity>
                  {uniqueSubjects.map(subject => (
                    <TouchableOpacity
                      key={subject}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setFilters(prev => ({ ...prev, subject }));
                        setShowSubjectDropdown(false);
                      }}
                    >
                      <Text style={[styles.dropdownItemText, filters.subject === subject && styles.activeDropdownItemText]} numberOfLines={1}>
                        {subject}
                      </Text>
                      {filters.subject === subject && <Ionicons name="checkmark" size={16} color="#0284c7" />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {/* Instructor Filter */}
          <View style={styles.filterDropdownWrapper}>
            <TouchableOpacity
              style={[styles.filterDropdown, filters.instructor && styles.activeFilterDropdown]}
              onPress={() => {
                setShowInstructorDropdown(!showInstructorDropdown);
                setShowSubjectDropdown(false);
              }}
            >
              <Ionicons name="person-outline" size={16} color={filters.instructor ? '#0284c7' : '#64748b'} />
              <Text style={[styles.filterDropdownText, filters.instructor && styles.activeFilterDropdownText]} numberOfLines={1}>
                {filters.instructor || 'Instructor'}
              </Text>
              <Ionicons name={showInstructorDropdown ? 'chevron-up' : 'chevron-down'} size={14} color={filters.instructor ? '#0284c7' : '#64748b'} />
            </TouchableOpacity>
            {showInstructorDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView style={styles.dropdownScrollView} nestedScrollEnabled={true}>
                  <TouchableOpacity
                    style={styles.dropdownItem}
                    onPress={() => {
                      setFilters(prev => ({ ...prev, instructor: '' }));
                      setShowInstructorDropdown(false);
                    }}
                  >
                    <Text style={[styles.dropdownItemText, !filters.instructor && styles.activeDropdownItemText]}>
                      All Instructors
                    </Text>
                    {!filters.instructor && <Ionicons name="checkmark" size={16} color="#0284c7" />}
                  </TouchableOpacity>
                  {uniqueInstructors.map(instructor => (
                    <TouchableOpacity
                      key={instructor}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setFilters(prev => ({ ...prev, instructor }));
                        setShowInstructorDropdown(false);
                      }}
                    >
                      <Text style={[styles.dropdownItemText, filters.instructor === instructor && styles.activeDropdownItemText]} numberOfLines={1}>
                        {instructor}
                      </Text>
                      {filters.instructor === instructor && <Ionicons name="checkmark" size={16} color="#0284c7" />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {/* Lesson Type Segment */}
          <View style={styles.lessonTypeSegment}>
            {[
              { value: '', label: 'All' },
              { value: 'private', label: 'PVT' },
              { value: 'group', label: 'GRP' },
              { value: 'camp', label: 'CMP' },
            ].map((opt, idx, arr) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.lessonTypeSegmentBtn,
                  idx === 0 && styles.lessonTypeSegmentFirst,
                  idx === arr.length - 1 && styles.lessonTypeSegmentLast,
                  filters.lessonType === opt.value && styles.lessonTypeSegmentActive,
                ]}
                onPress={() => setFilters(prev => ({ ...prev, lessonType: opt.value }))}
              >
                <Text style={[
                  styles.lessonTypeSegmentText,
                  filters.lessonType === opt.value && styles.lessonTypeSegmentTextActive,
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Clear Filters Button */}
          {(filters.subject || filters.instructor || filters.lessonType) && (
            <TouchableOpacity
              style={styles.clearFiltersButton}
              onPress={() => {
                setFilters(prev => ({ ...prev, subject: '', instructor: '', lessonType: '' }));
                setShowSubjectDropdown(false);
                setShowInstructorDropdown(false);
              }}
            >
              <Ionicons name="close-circle" size={16} color="#ef4444" />
              <Text style={styles.clearFiltersText}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Stats Bar */}
        <View style={[styles.statsBar, isMobile && { marginHorizontal: 12, marginBottom: 8, paddingVertical: 6 }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, isMobile && { fontSize: 15 }]}>{filteredBookings.length}</Text>
            <Text style={[styles.statLabel, isMobile && { fontSize: 10 }]}>{activeTab} bookings</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, isMobile && { fontSize: 15 }]}>
              ${filteredBookings.reduce((sum, b) => sum + parseFloat(b.price || 0), 0).toFixed(0)}
            </Text>
            <Text style={[styles.statLabel, isMobile && { fontSize: 10 }]}>Total value</Text>
          </View>
        </View>
        
        {/* Expand/Collapse All Buttons (hidden on mobile to save space) */}
        {!isMobile && !loading && Object.keys(groupedBookings).length > 0 && (
          <View style={styles.expandCollapseBar}>
            <TouchableOpacity style={styles.expandCollapseButton} onPress={expandAllInstructors}>
              <Ionicons name="chevron-down-circle-outline" size={18} color="#0284c7" />
              <Text style={styles.expandCollapseText}>Expand All</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.expandCollapseButton} onPress={collapseAllInstructors}>
              <Ionicons name="chevron-up-circle-outline" size={18} color="#0284c7" />
              <Text style={styles.expandCollapseText}>Collapse All</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Bookings List - Grouped by Instructor */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0284c7" />
            <Text style={styles.loadingText}>Loading bookings...</Text>
          </View>
        ) : Object.keys(groupedBookings).length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={48} color="#64748b" />
            <Text style={styles.emptyStateText}>No {activeTab} bookings found</Text>
            <Text style={styles.emptyStateSubtext}>
              {searchQuery ? 'Try adjusting your search or filters' : 'Bookings will appear here'}
            </Text>
          </View>
        ) : (
          <ScrollView 
            style={styles.groupedScrollView}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            onScrollBeginDrag={() => {
              setShowSubjectDropdown(false);
              setShowInstructorDropdown(false);
            }}
          >
            {Object.keys(groupedBookings).sort().map(instructorName => {
              const instructorBookings = groupedBookings[instructorName];
              const isCollapsed = collapsedInstructors[instructorName];
              const totalValue = instructorBookings.reduce((sum, b) => sum + parseFloat(b.price || 0), 0);
              
              return (
                <View key={instructorName} style={styles.instructorGroup}>
                  <TouchableOpacity 
                    style={styles.instructorHeader}
                    onPress={() => toggleInstructorCollapse(instructorName)}
                  >
                    <View style={styles.instructorHeaderLeft}>
                      <Ionicons 
                        name={isCollapsed ? 'chevron-forward' : 'chevron-down'} 
                        size={20} 
                        color="#0284c7" 
                      />
                      <View style={styles.instructorAvatar}>
                        <Text style={styles.instructorAvatarText}>
                          {instructorName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                        </Text>
                      </View>
                      <View>
                        <Text style={styles.instructorName}>{instructorName}</Text>
                        <Text style={styles.instructorStats}>
                          {instructorBookings.length} booking{instructorBookings.length !== 1 ? 's' : ''} • ${totalValue.toFixed(0)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.instructorBadge}>
                      <Text style={styles.instructorBadgeText}>{instructorBookings.length}</Text>
                    </View>
                  </TouchableOpacity>
                  
                  {!isCollapsed && (
                    <View style={styles.instructorBookings}>
                      {/* Table Header (web/tablet only) */}
                      {!isMobile && (
                        <View style={styles.tableHeader}>
                          <Text style={[styles.tableHeaderText, styles.colStudent]}>Student</Text>
                          <Text style={[styles.tableHeaderText, styles.colSubject]}>Subject</Text>
                          <Text style={[styles.tableHeaderText, styles.colType]}>Type</Text>
                          <Text style={[styles.tableHeaderText, styles.colPosition]}>Position</Text>
                          <Text style={[styles.tableHeaderText, styles.colDateTime]}>Date & Time</Text>
                          <Text style={[styles.tableHeaderText, styles.colPrice]}>Price</Text>
                          <Text style={[styles.tableHeaderText, styles.colPayment]}>Payment</Text>
                          <Text style={[styles.tableHeaderText, styles.colNotes]}>Notes / Badges</Text>
                        </View>
                      )}
                      {/* Rows */}
                      {instructorBookings.map((booking, index) => {
                        const notesCell = (
                          <BookingNotesCell
                            studentId={booking.student_id}
                            dependentId={booking.dependent_id ?? null}
                            typeId={booking.type_id}
                            subjectName={booking.subject || booking.lesson_type || ''}
                            studentName={booking.student_name || ''}
                            initialNote={booking.admin_notes || ''}
                            currentUserId={currentUser.id}
                            currentUserName={currentUser.name}
                            compact={isMobile}
                            onSaved={({ note }) => {
                              setBookings(prev => prev.map(b => {
                                const sameLearner =
                                  b.student_id === booking.student_id &&
                                  (b.dependent_id ?? null) === (booking.dependent_id ?? null) &&
                                  b.type_id === booking.type_id;
                                return sameLearner ? { ...b, admin_notes: note } : b;
                              }));
                            }}
                          />
                        );
                        const badgesCell = (
                          <BookingBadgesCell
                            studentId={booking.student_id}
                            dependentId={booking.dependent_id ?? null}
                            typeId={booking.type_id}
                            subjectName={booking.subject || booking.lesson_type || ''}
                            learnerName={booking.student_name || ''}
                            instructorId={booking.instructor_id || null}
                            compact={isMobile}
                          />
                        );

                        // ---------- MOBILE CARD ----------
                        if (isMobile) {
                          const notesCellIcon = (
                            <BookingNotesCell
                              studentId={booking.student_id}
                              dependentId={booking.dependent_id ?? null}
                              typeId={booking.type_id}
                              subjectName={booking.subject || booking.lesson_type || ''}
                              studentName={booking.student_name || ''}
                              initialNote={booking.admin_notes || ''}
                              currentUserId={currentUser.id}
                              currentUserName={currentUser.name}
                              iconOnly
                              onSaved={({ note }) => {
                                setBookings(prev => prev.map(b => {
                                  const sameLearner =
                                    b.student_id === booking.student_id &&
                                    (b.dependent_id ?? null) === (booking.dependent_id ?? null) &&
                                    b.type_id === booking.type_id;
                                  return sameLearner ? { ...b, admin_notes: note } : b;
                                }));
                              }}
                            />
                          );
                          const badgesCellIcon = (
                            <BookingBadgesCell
                              studentId={booking.student_id}
                              dependentId={booking.dependent_id ?? null}
                              typeId={booking.type_id}
                              subjectName={booking.subject || booking.lesson_type || ''}
                              learnerName={booking.student_name || ''}
                              instructorId={booking.instructor_id || null}
                              iconOnly
                            />
                          );
                          const isPaid = booking.payment_status === 'paid';
                          const isRefunded = booking.payment_status === 'refunded';
                          const dateLabel = formatDate(booking.lesson_date, booking.lesson_time)
                            .replace(', 2026', '').replace(', 2025', '');
                          return (
                            <TouchableOpacity
                              key={booking.id || booking.booking_id}
                              activeOpacity={isPaid || isRefunded ? 1 : 0.6}
                              onPress={isPaid || isRefunded ? undefined : () => handleMarkPaid(booking)}
                              style={[styles.mobileRow, index % 2 === 0 && styles.mobileCardEven]}
                            >
                              <View style={[styles.statusDotSmall, {
                                backgroundColor: isPaid ? '#16a34a' : isRefunded ? '#ef4444' : '#f59e0b',
                                marginRight: 8,
                              }]} />
                              <Text style={styles.mobileRowName} numberOfLines={1}>
                                {booking.student_name || 'Unknown'}
                              </Text>
                              <Text style={styles.mobileRowMeta} numberOfLines={1}>
                                {' · '}{booking.subject || booking.lesson_type || 'General'}{' · '}{dateLabel}
                              </Text>
                              <Text style={styles.mobileRowPrice}>
                                ${formatPriceShort(booking.price)}
                              </Text>
                              <View style={styles.mobileRowActions}>
                                {notesCellIcon}
                                {badgesCellIcon}
                              </View>
                            </TouchableOpacity>
                          );
                        }

                        // ---------- WEB / TABLET TABLE ROW ----------
                        const isGroup = booking.lesson_format === 'group';
                        const isCamp = booking.lesson_format === 'camp';
                        const isRoster = isGroup || isCamp;
                        const DAY_ABBR_BMS = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };
                        const typeBadge = isCamp
                          ? { bg: '#fff7ed', border: '#fdba74', text: '#c2410c', label: 'CMP' }
                          : isGroup
                          ? { bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8', label: 'GRP' }
                          : { bg: '#f0fdf4', border: '#bbf7d0', text: '#16a34a', label: 'PVT' };
                        return (
                          <View
                            key={booking.id || booking.booking_id || booking.enrollment_id}
                            style={[styles.tableRow, index % 2 === 0 && styles.tableRowEven]}
                          >
                            <View style={[styles.tableCell, styles.colStudent]}>
                              <Text style={styles.tableCellText} numberOfLines={1}>
                                {booking.student_name || 'Unknown'}
                              </Text>
                              <View style={styles.statusBadge}>
                                <View style={[styles.statusDotSmall, { backgroundColor: getStatusColor(booking) }]} />
                              </View>
                            </View>
                            <Text style={[styles.tableCellText, styles.colSubject]} numberOfLines={1}>
                              {booking.subject || booking.lesson_type_name || booking.lesson_type || 'General'}
                            </Text>
                            <View style={[styles.colType, { justifyContent: 'center', alignItems: 'center' }]}>
                              <View style={{
                                backgroundColor: typeBadge.bg,
                                borderRadius: 8,
                                paddingHorizontal: 6,
                                paddingVertical: 3,
                                borderWidth: 1,
                                borderColor: typeBadge.border,
                              }}>
                                <Text style={{ color: typeBadge.text, fontSize: 11, fontWeight: '700' }}>
                                  {typeBadge.label}
                                </Text>
                              </View>
                            </View>
                            <View style={[styles.colPosition, { justifyContent: 'center', alignItems: 'center' }]}>
                              <View style={{
                                backgroundColor: isRoster ? (isCamp ? '#ffedd5' : '#f3e8ff') : ((booking.package_size || 1) > 1 ? '#0284c7' : '#94a3b8'),
                                borderRadius: 10,
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                minWidth: 36,
                                alignItems: 'center',
                              }}>
                                <Text style={{ color: isRoster ? (isCamp ? '#c2410c' : '#7c3aed') : '#fff', fontSize: 12, fontWeight: '700' }}>
                                  {isRoster ? (booking.enrollment_status || 'Enrolled') : `${booking.position_in_package || 1}/${booking.package_size || 1}`}
                                </Text>
                              </View>
                            </View>
                            {isCamp ? (
                              <View style={[styles.tableCell, styles.colDateTime]}>
                                <Text style={styles.tableCellText} numberOfLines={1}>
                                  {booking.start_time
                                    ? `${formatTime(booking.start_time)} - ${formatTime(booking.end_time)}`
                                    : 'Ext. Care'}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#94a3b8' }} numberOfLines={1}>
                                  {booking.start_date || ''} – {booking.end_date || ''}
                                </Text>
                              </View>
                            ) : isGroup ? (
                              <View style={[styles.tableCell, styles.colDateTime]}>
                                <Text style={styles.tableCellText} numberOfLines={1}>
                                  {booking.day_of_week ? `${DAY_ABBR_BMS[booking.day_of_week] || booking.day_of_week.slice(0,3)} · ${formatTime(booking.start_time)}` : '-'}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#94a3b8' }} numberOfLines={1}>
                                  {booking.start_date || ''}
                                </Text>
                              </View>
                            ) : (
                              <Text style={[styles.tableCellText, styles.colDateTime]} numberOfLines={1}>
                                {`${formatDate(booking.lesson_date, booking.lesson_time)} ${formatTime(booking.lesson_time)}`}
                              </Text>
                            )}
                            <Text style={[styles.tableCellText, styles.colPrice, styles.priceText]}>
                              ${formatPriceShort(booking.price)}
                            </Text>
                            <View style={[styles.tableCell, styles.colPayment]}>
                              {booking.payment_status === 'paid' ? (
                                <View style={styles.paidBadge}>
                                  <Ionicons name="checkmark-circle" size={14} color="#4CAF50" />
                                  <Text style={styles.paidText}>{booking.payment_method || 'Paid'}</Text>
                                </View>
                              ) : booking.payment_status === 'refunded' ? (
                                <View style={styles.refundedBadge}>
                                  <Ionicons name="arrow-undo-circle" size={14} color="#ef4444" />
                                  <Text style={styles.refundedText}>Refunded</Text>
                                </View>
                              ) : (
                                <TouchableOpacity style={styles.pendingBadge} onPress={() => handleMarkPaid(booking)}>
                                  <Ionicons name="time-outline" size={14} color="#FF9800" />
                                  <Text style={styles.pendingText}>Pending</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                            <View style={[styles.tableCell, styles.colNotes]}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                                {notesCell}
                                <Text style={{ color: '#cbd5e1', fontSize: 12 }}>|</Text>
                                {badgesCell}
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}

        {/* Filter Modal */}
        <Modal
          visible={showFilterModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowFilterModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Filter Bookings</Text>
                <TouchableOpacity onPress={() => setShowFilterModal(false)}>
                  <Ionicons name="close" size={24} color="#0284c7" />
                </TouchableOpacity>
              </View>
              
              <ScrollView style={styles.modalContent}>
                <View style={styles.filterGroup}>
                  <Text style={styles.filterLabel}>Subject</Text>
                  <TextInput
                    style={styles.filterInput}
                    value={filters.subject}
                    onChangeText={(text) => setFilters({...filters, subject: text})}
                    placeholder="Filter by subject..."
                    placeholderTextColor="#64748b"
                  />
                </View>

                <View style={styles.filterGroup}>
                  <Text style={styles.filterLabel}>Instructor</Text>
                  <TextInput
                    style={styles.filterInput}
                    value={filters.instructor}
                    onChangeText={(text) => setFilters({...filters, instructor: text})}
                    placeholder="Filter by instructor..."
                    placeholderTextColor="#64748b"
                  />
                </View>

                <View style={styles.filterGroup}>
                  <Text style={styles.filterLabel}>Price Range</Text>
                  <View style={styles.priceRange}>
                    <TextInput
                      style={[styles.filterInput, styles.priceInput]}
                      value={filters.priceRange.min}
                      onChangeText={(text) => setFilters({...filters, priceRange: {...filters.priceRange, min: text}})}
                      placeholder="Min $"
                      placeholderTextColor="#64748b"
                      keyboardType="numeric"
                    />
                    <Text style={styles.rangeText}>to</Text>
                    <TextInput
                      style={[styles.filterInput, styles.priceInput]}
                      value={filters.priceRange.max}
                      onChangeText={(text) => setFilters({...filters, priceRange: {...filters.priceRange, max: text}})}
                      placeholder="Max $"
                      placeholderTextColor="#64748b"
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
                  <Text style={styles.clearButtonText}>Clear All</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.applyButton} 
                  onPress={() => setShowFilterModal(false)}
                >
                  <Text style={styles.applyButtonText}>Apply Filters</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Payment Method Modal */}
        <Modal
          visible={showPaymentModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowPaymentModal(false)}
        >
          <TouchableOpacity 
            style={styles.modalOverlay} 
            activeOpacity={1}
            onPress={() => setShowPaymentModal(false)}
          >
            <TouchableOpacity 
              style={styles.modalContainer} 
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Mark Payment as Paid</Text>
                <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                  <Ionicons name="close" size={24} color="#0284c7" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalContent}>
                <Text style={styles.paymentPrompt}>
                  Mark booking for {selectedBooking?.student_name} as paid?
                </Text>
                <Text style={styles.paymentAmount}>
                  Amount: ${parseFloat(selectedBooking?.price || 0).toFixed(2)}
                </Text>

                <Text style={styles.filterLabel}>Payment Already Received</Text>
                <View style={styles.paymentMethodContainer}>
                  <TouchableOpacity
                    style={styles.paymentMethodButton}
                    onPress={() => updatePaymentStatus('cash')}
                    disabled={updatingPayment || generatingPaypalLink}
                  >
                    <Ionicons name="cash-outline" size={24} color="#4CAF50" />
                    <Text style={styles.paymentMethodText}>Cash</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.paymentMethodButton}
                    onPress={() => updatePaymentStatus('card')}
                    disabled={updatingPayment || generatingPaypalLink}
                  >
                    <Ionicons name="card-outline" size={24} color="#2196F3" />
                    <Text style={styles.paymentMethodText}>Card</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.paymentMethodButton}
                    onPress={() => updatePaymentStatus('paypal')}
                    disabled={updatingPayment || generatingPaypalLink}
                  >
                    <Ionicons name="logo-paypal" size={24} color="#FF9800" />
                    <Text style={styles.paymentMethodText}>PayPal</Text>
                  </TouchableOpacity>
                </View>

                {/* PayPal Link Option - Send payment link to student */}
                {paypalEnabled && (
                  <>
                    <Text style={[styles.filterLabel, { marginTop: 20 }]}>
                      📲 Send Payment Link to Student
                    </Text>
                    <Text style={styles.paypalLinkDescription}>
                      Generate a PayPal link to send via SMS, Email, WhatsApp, or show as QR code
                    </Text>
                    <TouchableOpacity
                      style={styles.paypalLinkButton}
                      onPress={generatePaypalLink}
                      disabled={updatingPayment || generatingPaypalLink}
                    >
                      {generatingPaypalLink ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="link-outline" size={24} color="#fff" />
                          <Text style={styles.paypalLinkButtonText}>Generate PayPal Link</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </>
                )}

                {updatingPayment && (
                  <View style={styles.loadingContainerAlt}>
                    <ActivityIndicator size="small" color="#FF8C42" />
                    <Text style={styles.loadingTextAlt}>Updating payment...</Text>
                  </View>
                )}
              </ScrollView>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* PayPal Link Modal with QR Code and Sharing Options */}
        <Modal
          visible={showPaypalLinkModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => {
            setShowPaypalLinkModal(false);
            setPaypalLinkData(null);
          }}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>📲 PayPal Payment Link</Text>
                <TouchableOpacity onPress={() => {
                  setShowPaypalLinkModal(false);
                  setPaypalLinkData(null);
                }}>
                  <Ionicons name="close" size={24} color="#0284c7" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalContent}>
                {paypalLinkData && (
                  <>
                    {/* Booking Details */}
                    <View style={styles.paypalBookingInfo}>
                      <Text style={styles.paypalBookingTitle}>
                        {paypalLinkData.lesson_type}
                      </Text>
                      <Text style={styles.paypalBookingDetail}>
                        📅 {paypalLinkData.lesson_date} at {paypalLinkData.lesson_time}
                      </Text>
                      <Text style={styles.paypalBookingDetail}>
                        👤 {paypalLinkData.student_name}
                      </Text>
                      <Text style={styles.paypalBookingAmount}>
                        💵 ${parseFloat(paypalLinkData.amount || 0).toFixed(2)}
                      </Text>
                    </View>

                    {/* QR Code Section */}
                    <View style={styles.qrCodeSection}>
                      <Text style={styles.qrCodeTitle}>
                        📱 Scan to Pay (Student On-Site)
                      </Text>
                      <View style={styles.qrCodeContainer}>
                        {/* Use QR Code API - Image component works on web and native */}
                        {paypalLinkData.payment_link && (
                          <Image
                            source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(paypalLinkData.payment_link)}` }}
                            style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 10 }}
                            resizeMode="contain"
                          />
                        )}
                      </View>
                      <Text style={styles.qrCodeHint}>
                        Student can scan this QR code with their phone camera
                      </Text>
                    </View>

                    {/* Copy Link Section */}
                    <View style={styles.copyLinkSection}>
                      <Text style={styles.copyLinkTitle}>
                        🔗 Or Copy Payment Link
                      </Text>
                      <View style={styles.linkContainer}>
                        <Text style={styles.linkText} numberOfLines={2}>
                          {paypalLinkData.payment_link}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.copyButton, linkCopied && styles.copyButtonCopied]}
                        onPress={copyPaymentLink}
                      >
                        <Ionicons 
                          name={linkCopied ? "checkmark-circle" : "copy-outline"} 
                          size={20} 
                          color="#fff" 
                        />
                        <Text style={styles.copyButtonText}>
                          {linkCopied ? 'Copied!' : 'Copy Link'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Share Options */}
                    <View style={styles.shareSection}>
                      <Text style={styles.shareSectionTitle}>
                        📤 Send Link to Student
                      </Text>
                      <View style={styles.shareButtonsContainer}>
                        <TouchableOpacity 
                          style={[styles.shareButton, { backgroundColor: '#25D366' }]}
                          onPress={shareViaWhatsApp}
                        >
                          <Ionicons name="logo-whatsapp" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>WhatsApp</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                          style={[styles.shareButton, { backgroundColor: '#34B7F1' }]}
                          onPress={shareViaSMS}
                        >
                          <Ionicons name="chatbubble-outline" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>SMS</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                          style={[styles.shareButton, { backgroundColor: '#EA4335' }]}
                          onPress={shareViaEmail}
                        >
                          <Ionicons name="mail-outline" size={24} color="#fff" />
                          <Text style={styles.shareButtonText}>Email</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Check Payment Status */}
                    <TouchableOpacity
                      style={styles.checkStatusButton}
                      onPress={checkPaymentStatus}
                    >
                      <Ionicons name="refresh-outline" size={20} color="#0284c7" />
                      <Text style={styles.checkStatusText}>Check Payment Status</Text>
                    </TouchableOpacity>

                    {/* Expiry Notice */}
                    <Text style={styles.expiryNotice}>
                      ⏰ This link expires in {paypalLinkData.expires_in}
                    </Text>
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Full Table Modal */}
        <Modal
          visible={showFullTableModal}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowFullTableModal(false)}
        >
          <View style={styles.fullTableModalOverlay}>
            <SafeAreaView style={styles.fullTableModalContent}>
              <View style={styles.fullTableHeader}>
                <Text style={styles.fullTableTitle}>📊 All Private Lesson Bookings ({allEnrollments.length})</Text>
                <TouchableOpacity style={styles.fullTableCloseButton} onPress={() => setShowFullTableModal(false)}>
                  <Ionicons name="close" size={24} color="#fff" />
                </TouchableOpacity>
              </View>
              
              {loadingEnrollments ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#0284c7" />
                  <Text style={{ color: '#1e293b', marginTop: 10 }}>Loading all bookings...</Text>
                </View>
              ) : (
                <ScrollView horizontal style={styles.fullTableScrollContainer}>
                  <View style={styles.fullTableContainer}>
                    {/* Table Header */}
                    <View style={styles.fullTableHeaderRow}>
                      <Text style={[styles.fullTableHeaderCell, { width: 60 }]}>ID</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 120 }]}>Student</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 120 }]}>Instructor</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 100 }]}>Subject</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 90 }]}>Date</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 70 }]}>Time</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 50 }]}>Hrs</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 60 }]}>Price</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 80 }]}>Status</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 80 }]}>Payment</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 150 }]}>Email</Text>
                      <Text style={[styles.fullTableHeaderCell, { width: 100 }]}>Created</Text>
                    </View>
                    {/* Table Rows */}
                    <ScrollView style={{ maxHeight: 500 }}>
                      {allEnrollments.map((enrollment, index) => (
                        <View key={enrollment.booking_id} style={[styles.fullTableRow, index % 2 === 1 && styles.fullTableRowAlt]}>
                          <Text style={[styles.fullTableCell, { width: 60 }]}>{enrollment.booking_id}</Text>
                          <Text style={[styles.fullTableCell, { width: 120 }]} numberOfLines={1}>{enrollment.student_name || `${enrollment.student_first_name || ''} ${enrollment.student_last_name || ''}`.trim() || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 120 }]} numberOfLines={1}>{enrollment.instructor_name || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 100 }]} numberOfLines={1}>{enrollment.lesson_name || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 90 }]}>{enrollment.lesson_date || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 70 }]}>{enrollment.lesson_time || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 50 }]}>{enrollment.duration_hours || 1}</Text>
                          <Text style={[styles.fullTableCell, { width: 60, color: '#0284c7' }]}>${enrollment.price || 0}</Text>
                          <Text style={[styles.fullTableCell, { width: 80, color: enrollment.status === 'confirmed' ? '#7AC143' : enrollment.status === 'cancelled' ? '#f44336' : '#0284c7' }]}>{enrollment.status || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 80, color: enrollment.payment_status === 'paid' || enrollment.payment_status === 'completed' ? '#7AC143' : '#FF9800' }]}>{enrollment.payment_status || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 150 }]} numberOfLines={1}>{enrollment.student_email || '-'}</Text>
                          <Text style={[styles.fullTableCell, { width: 100 }]}>{enrollment.created_at?.split(' ')[0] || '-'}</Text>
                        </View>
                      ))}
                    </ScrollView>
                  </View>
                </ScrollView>
              )}
            </SafeAreaView>
          </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#ffffff',
  },
  backButton: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 8,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
  },
  filterButton: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginBottom: 18,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 2,
    borderColor: '#0284c7',
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  searchInput: {
    flex: 1,
    marginLeft: 12,
    color: '#1e293b',
    fontSize: 17,
    fontWeight: '500',
  },
  searchContainerMobile: {
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  searchInputMobile: {
    marginLeft: 8,
    fontSize: 13,
    fontWeight: '500',
    color: '#0f172a',
  },
  tabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#f1f5f9',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
    marginLeft: 4,
  },
  activeTabText: {
    color: '#1e293b',
  },
  tabsContainerMobile: {
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 2,
    borderRadius: 8,
  },
  tabMobile: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  tabTextMobile: {
    fontSize: 12,
    marginLeft: 4,
  },
  sortContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sortLabel: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600',
    marginRight: 10,
  },
  sortOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  activeSortOption: {
    backgroundColor: '#f1f5f9',
  },
  sortText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  activeSortText: {
    color: '#1e293b',
    marginRight: 4,
  },
  filterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
    zIndex: 100,
  },
  sortContainerMobile: {
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  filterContainerMobile: {
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  filterLabel: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '600',
    marginRight: 10,
  },
  filterDropdownWrapper: {
    position: 'relative',
    marginRight: 10,
    zIndex: 100,
  },
  filterDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 120,
    maxWidth: 160,
  },
  activeFilterDropdown: {
    backgroundColor: '#e0f2fe',
    borderColor: '#0284c7',
  },
  filterDropdownText: {
    flex: 1,
    color: '#64748b',
    fontSize: 13,
    fontWeight: '500',
    marginLeft: 6,
    marginRight: 4,
  },
  activeFilterDropdownText: {
    color: '#0284c7',
  },
  dropdownMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    minWidth: 160,
    maxWidth: 220,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
    maxHeight: 250,
    zIndex: 1000,
  },
  dropdownScrollView: {
    maxHeight: 240,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemText: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
  },
  activeDropdownItemText: {
    color: '#0284c7',
    fontWeight: '600',
  },
  clearFiltersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  clearFiltersText: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  lessonTypeSegment: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  lessonTypeSegmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#f8fafc',
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
  },
  lessonTypeSegmentFirst: {
    borderTopLeftRadius: 7,
    borderBottomLeftRadius: 7,
  },
  lessonTypeSegmentLast: {
    borderRightWidth: 0,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 7,
  },
  lessonTypeSegmentActive: {
    backgroundColor: '#0284c7',
  },
  lessonTypeSegmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  lessonTypeSegmentTextActive: {
    color: '#ffffff',
  },
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0284c7',
  },
  statLabel: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 20,
  },
  // Expand/Collapse controls
  expandCollapseBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 20,
    paddingVertical: 8,
    marginBottom: 8,
  },
  expandCollapseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  expandCollapseText: {
    fontSize: 13,
    color: '#0284c7',
    fontWeight: '500',
  },
  // Grouped instructor styles
  groupedScrollView: {
    flex: 1,
    paddingHorizontal: 16,
  },
  instructorGroup: {
    marginBottom: 12,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  instructorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: '#f8fafc',
  },
  instructorHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  instructorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructorAvatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0284c7',
  },
  instructorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
  },
  instructorStats: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  instructorBadge: {
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 28,
    alignItems: 'center',
  },
  instructorBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  instructorBookings: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 8,
  },
  // Table styles
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 6,
  },
  tableHeaderText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 6,
  },
  tableRowEven: {
    backgroundColor: '#f8fafc',
  },
  tableCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tableCellText: {
    fontSize: 12,
    color: '#334155',
  },
  tableCellTextMobile: {
    fontSize: 11,
  },
  // Desktop column widths (flex-based) - COMPACT
  colStudent: {
    flex: 1.5,
    minWidth: 90,
  },
  colSubject: {
    flex: 0.8,
    minWidth: 50,
  },
  colType: {
    flex: 0.4,
    minWidth: 36,
    textAlign: 'center',
    alignItems: 'center',
  },
  colPosition: {
    flex: 0.5,
    minWidth: 40,
    textAlign: 'center',
    alignItems: 'center',
  },
  colDateTime: {
    flex: 1.5,
    minWidth: 110,
  },
  colPrice: {
    flex: 0.6,
    minWidth: 40,
    textAlign: 'right',
    alignItems: 'flex-end',
  },
  colPayment: {
    flex: 1,
    minWidth: 70,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  colNotes: {
    flex: 1.8,
    minWidth: 140,
    paddingLeft: 6,
  },
  // Mobile column widths (compact, fits screen)
  colStudentMobile: {
    flex: 2,
  },
  colSubjectMobile: {
    flex: 1,
  },
  colPositionMobile: {
    flex: 0.5,
  },
  colDateTimeMobile: {
    flex: 2,
  },
  colPriceMobile: {
    flex: 0.8,
    textAlign: 'right',
    alignItems: 'flex-end',
  },
  colPaymentMobile: {
    flex: 0.8,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  colNotesMobile: {
    flex: 1.6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // ---- Mobile card row (replaces table row on phones) ----
  mobileCard: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  mobileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  mobileRowName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    flexShrink: 0,
    maxWidth: '40%',
  },
  mobileRowMeta: {
    flex: 1,
    fontSize: 11,
    color: '#64748b',
    marginLeft: 0,
  },
  mobileRowPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0284c7',
    marginHorizontal: 8,
  },
  mobileRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mobileCardEven: {
    backgroundColor: '#f8fafc',
  },
  mobileCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  mobileStudent: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  mobilePrice: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0284c7',
    marginLeft: 8,
  },
  mobileCardMidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    marginLeft: 16,
  },
  mobileMidLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  mobileSubject: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
    marginRight: 8,
  },
  mobilePositionChip: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  mobilePositionChipText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  mobileDate: {
    fontSize: 11,
    color: '#64748b',
    marginLeft: 8,
  },
  mobileCardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 16,
  },
  mobilePaidPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  mobilePaidText: {
    fontSize: 11,
    color: '#15803d',
    fontWeight: '600',
  },
  mobilePendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff7ed',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  mobilePendingText: {
    fontSize: 11,
    color: '#c2410c',
    fontWeight: '600',
  },
  mobileActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mobileActionDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#cbd5e1',
  },
  badgeMobile: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  priceText: {
    color: '#0284c7',
    fontWeight: '600',
  },
  statusBadge: {
    marginLeft: 4,
  },
  statusDotSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  paidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  paidText: {
    fontSize: 11,
    color: '#4CAF50',
    fontWeight: '500',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 152, 0, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pendingText: {
    fontSize: 11,
    color: '#FF9800',
    fontWeight: '500',
  },
  refundedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  refundedText: {
    fontSize: 11,
    color: '#ef4444',
    fontWeight: '500',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  bookingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 500,
    alignSelf: 'center',
    width: '100%',
  },
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 3,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  price: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0284c7',
  },
  bookingDetails: {
    gap: 5,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailText: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 6,
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#1e293b',
    fontSize: 16,
    marginTop: 12,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1e293b',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    position: 'relative',
    zIndex: 1000,
  },
  modalContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '100%',
    maxWidth: 400,
    minHeight: 200,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0284c7',
  },
  modalContent: {
    padding: 20,
    minHeight: 200,
  },
  filterGroup: {
    marginBottom: 20,
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 8,
  },
  filterInput: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f8fafc',
    color: '#1e293b',
  },
  priceRange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  priceInput: {
    flex: 1,
  },
  rangeText: {
    color: '#475569',
    fontWeight: '600',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 10,
  },
  clearButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 16,
    color: '#475569',
  },
  applyButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#0284c7',
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: 16,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  markPaidButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(76, 175, 80, 0.5)',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginTop: 6,
    gap: 5,
  },
  markPaidText: {
    color: '#4CAF50',
    fontSize: 13,
    fontWeight: '600',
  },
  paymentPrompt: {
    fontSize: 17,
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 10,
    fontWeight: '500',
    lineHeight: 24,
  },
  paymentAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
    textAlign: 'center',
    marginBottom: 25,
    paddingVertical: 8,
    backgroundColor: '#e0f2fe',
    borderRadius: 8,
  },
  paymentMethodContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 15,
    gap: 10,
  },
  paymentMethodButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
    minHeight: 80,
  },
  paymentMethodText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e293b',
    textAlign: 'center',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    padding: 15,
    backgroundColor: '#f0f8ff',
    borderRadius: 8,
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: '#475569',
  },
  // PayPal Link styles
  paypalLinkDescription: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 12,
    lineHeight: 18,
  },
  paypalLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 10,
  },
  paypalLinkButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  loadingContainerAlt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    padding: 15,
    backgroundColor: 'rgba(255, 140, 66, 0.1)',
    borderRadius: 8,
    gap: 10,
  },
  loadingTextAlt: {
    fontSize: 14,
    color: '#FF8C42',
  },
  // PayPal Link Modal styles
  paypalBookingInfo: {
    backgroundColor: '#e0f2fe',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#bae6fd',
  },
  paypalBookingTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 8,
  },
  paypalBookingDetail: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
  },
  paypalBookingAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
    marginTop: 8,
  },
  qrCodeSection: {
    alignItems: 'center',
    marginBottom: 20,
    padding: 20,
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  qrCodeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 16,
  },
  qrCodeContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  qrCodeHint: {
    fontSize: 12,
    color: '#475569',
    marginTop: 12,
    textAlign: 'center',
  },
  copyLinkSection: {
    marginBottom: 20,
  },
  copyLinkTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 10,
  },
  linkContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  linkText: {
    fontSize: 12,
    color: '#0284c7',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0070BA',
    borderRadius: 8,
    paddingVertical: 12,
    gap: 8,
  },
  copyButtonCopied: {
    backgroundColor: '#4CAF50',
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  shareSection: {
    marginBottom: 20,
  },
  shareSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 12,
  },
  shareButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  shareButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 6,
  },
  shareButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  checkStatusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e0f2fe',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#bae6fd',
    marginBottom: 16,
  },
  checkStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0284c7',
  },
  expiryNotice: {
    fontSize: 12,
    color: '#FF9800',
    textAlign: 'center',
    marginTop: 10,
  },
  fullTableLink: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#e0f2fe',
    borderRadius: 12,
    gap: 4,
  },
  fullTableLinkText: {
    fontSize: 12,
    color: '#0284c7',
    fontWeight: '600',
  },
  fullTableModalOverlay: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  fullTableModalContent: {
    flex: 1,
    padding: 16,
  },
  fullTableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  fullTableTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
  },
  fullTableCloseButton: {
    padding: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
  },
  fullTableScrollContainer: {
    flex: 1,
  },
  fullTableContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  fullTableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  fullTableHeaderCell: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
    paddingHorizontal: 4,
  },
  fullTableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  fullTableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  fullTableCell: {
    fontSize: 11,
    color: '#1e293b',
    paddingHorizontal: 4,
  },
});

export default BookingManagementScreen;
