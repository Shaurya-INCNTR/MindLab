import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, FlatList, ActivityIndicator, RefreshControl, TextInput } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Match HomeScreen dark theme  
const BRAND_ORANGE = '#FF8C42';
const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const BACKGROUND_GRADIENT_END = '#f4f6fb';

const TournamentListScreen = ({ navigation }) => {
  const [tournaments, setTournaments] = useState([]);
  const [filteredTournaments, setFilteredTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc'); // 'asc' or 'desc'
  const [activeTab, setActiveTab] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchTournaments();
  }, []));

  useEffect(() => {
    // Filter and sort tournaments whenever search query, sort criteria, or tournaments change
    filterAndSortTournaments();
  }, [searchQuery, sortBy, sortDirection, tournaments]);

  const fetchTournaments = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('tournaments'));
      if (response.status === 200) {
        const data = await response.json();
        const tournamentsData = data.tournaments || [];
        setTournaments(tournamentsData);
        setLoading(false);
      } else {
        console.error('Failed to fetch tournaments');
        setLoading(false);
      }
    } catch (error) {
      console.error('Error fetching tournaments:', error);
      setLoading(false);
    }
  };


  const filterTournaments = (tournamentsArray, query) => {
    if (!query.trim()) {
      return tournamentsArray;
    }
    
    const lowerQuery = query.toLowerCase();
    return tournamentsArray.filter(tournament => {
      return (
        (tournament.name_of_tournament || '').toLowerCase().includes(lowerQuery) ||
        (tournament.status || '').toLowerCase().includes(lowerQuery) ||
        (tournament.target_audience || '').toLowerCase().includes(lowerQuery) ||
        (tournament.tournament_type || '').toLowerCase().includes(lowerQuery) ||
        (tournament.level || '').toLowerCase().includes(lowerQuery) ||
        (tournament.tournament_description || '').toLowerCase().includes(lowerQuery)
      );
    });
  };

  const sortTournaments = (tournamentsArray, sortCriteria, direction = 'asc') => {
    const sortedTournaments = [...tournamentsArray];
    
    const compareFunction = (a, b) => {
      let result = 0;
      
      switch (sortCriteria) {
        case 'name':
          result = (a.name_of_tournament || '').localeCompare(b.name_of_tournament || '');
          break;
        case 'date':
          const dateA = new Date(a.start_date || '1970-01-01');
          const dateB = new Date(b.start_date || '1970-01-01');
          result = dateA - dateB;
          break;
        case 'status':
          result = (a.status || '').localeCompare(b.status || '');
          break;
        case 'target_audience':
          result = (a.target_audience || '').localeCompare(b.target_audience || '');
          break;
        case 'tournament_type':
          result = (a.tournament_type || '').localeCompare(b.tournament_type || '');
          break;
        case 'tournament_level':
          result = (a.level || '').localeCompare(b.level || '');
          break;
        default:
          result = 0;
      }
      
      return direction === 'desc' ? -result : result;
    };
    
    return sortedTournaments.sort(compareFunction);
  };

  const filterAndSortTournaments = () => {
    const filtered = filterTournaments(tournaments, searchQuery);
    const sortedAndFiltered = sortTournaments(filtered, sortBy, sortDirection);
    setFilteredTournaments(sortedAndFiltered);
  };

  const changeSortBy = (newSortBy) => {
    if (sortBy === newSortBy) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(newSortBy);
      setSortDirection('desc');
    }
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return 'swap-vertical';
    return sortDirection === 'asc' ? 'chevron-up' : 'chevron-down';
  };

  const handleSearchChange = (text) => {
    setSearchQuery(text);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setShowSearch(false);
  };

  const getFilteredTournamentsByTab = () => {
    return filteredTournaments.filter(tournament => {
      const status = (tournament.status || 'INACTIVE').toLowerCase();
      const tournamentName = (tournament.name_of_tournament || '').toLowerCase();
      const tournamentDescription = (tournament.tournament_description || '').toLowerCase();
      
      // Check for template keywords first (highest priority)
      const isTemplate = (
        tournamentName.includes('template') ||
        tournamentName.includes('shaurya') ||
        tournamentName.includes('open house') ||
        tournamentName.includes('test') ||
        tournamentName.includes('donation') ||
        tournamentName.includes('merch') ||
        tournamentDescription.includes('template') ||
        tournamentDescription.includes('shaurya') ||
        tournamentDescription.includes('open house') ||
        tournamentDescription.includes('test') ||
        tournamentDescription.includes('donation') ||
        tournamentDescription.includes('merch')
      );
      
      if (activeTab === 'TEMPLATE') {
        return isTemplate;
      } else if (activeTab === 'ACTIVE') {
        // Exclude templates from active tab
        return !isTemplate && (status === 'active' || status === 'scheduled' || status === 'ongoing' || status === 'upcoming');
      } else if (activeTab === 'DELETED') {
        // Exclude templates from deleted tab
        return !isTemplate && (status === 'cancelled' || status === 'deleted');
      } else if (activeTab === 'INACTIVE') {
        // Exclude templates from inactive tab
        return !isTemplate && (status === 'completed' || status === 'inactive' || status === 'unknown');
      }
      return false;
    });
  };

  const getTournamentCountByTab = (tabName) => {
    // Debug: Let's see what statuses we actually have
    // console.log('All tournament statuses:', filteredTournaments.map(t => t.status));
    
    const tempFiltered = filteredTournaments.filter(tournament => {
      const status = (tournament.status || 'INACTIVE').toLowerCase();
      const tournamentName = (tournament.name_of_tournament || '').toLowerCase();
      const tournamentDescription = (tournament.tournament_description || '').toLowerCase();
      
      // Check for template keywords first (highest priority)
      const isTemplate = (
        tournamentName.includes('template') ||
        tournamentName.includes('shaurya') ||
        tournamentName.includes('open house') ||
        tournamentName.includes('test') ||
        tournamentName.includes('donation') ||
        tournamentName.includes('merch') ||
        tournamentDescription.includes('template') ||
        tournamentDescription.includes('shaurya') ||
        tournamentDescription.includes('open house') ||
        tournamentDescription.includes('test') ||
        tournamentDescription.includes('donation') ||
        tournamentDescription.includes('merch')
      );
      
      // console.log(`Checking tournament status: "${status}" for tab: ${tabName}`);
      
      if (tabName === 'TEMPLATE') {
        return isTemplate;
      } else if (tabName === 'ACTIVE') {
        return !isTemplate && (status === 'active' || status === 'scheduled' || status === 'ongoing' || status === 'upcoming');
      } else if (tabName === 'DELETED') {
        return !isTemplate && (status === 'cancelled' || status === 'deleted');
      } else if (tabName === 'INACTIVE') {
        return !isTemplate && (status === 'completed' || status === 'inactive' || status === 'unknown');
      }
      return false;
    });
    // console.log(`Tab ${tabName} count: ${tempFiltered.length}`);
    return tempFiltered.length;
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    
    try {
      // Handle both JotForm format and regular date format
      // Parse as local date to avoid timezone issues
      let date;
      
      // If it's in YYYY-MM-DD format, parse it manually to avoid UTC interpretation
      if (dateString.includes('-') && dateString.length === 10) {
        const [year, month, day] = dateString.split('-').map(num => parseInt(num, 10));
        date = new Date(year, month - 1, day); // month is 0-indexed
      } else {
        date = new Date(dateString);
      }
      
      const options = { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric'
      };
      return date.toLocaleDateString('en-US', options);
    } catch (error) {
      console.error('Error formatting date:', error);
      return dateString; // Return original string if parsing fails
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case 'scheduled':
        return 'time';
      case 'ongoing':
        return 'play-circle';
      case 'completed':
        return 'trophy';
      case 'cancelled':
        return 'close-circle';
      case 'active':
        return 'checkmark-circle';
      case 'upcoming':
        return 'calendar';
      default:
        return 'help-circle';
    }
  };

  const isPastOrCompletedOrCancelled = (tournament) => {
    const status = tournament.status?.toLowerCase();
    const endDate = new Date(tournament.end_date);
    const today = new Date();
    
    return status === 'completed' || status === 'cancelled' || status === 'unavailable' || endDate < today;
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'upcoming':
      case 'scheduled':
      case 'available':
        return '#28a745';
      case 'ongoing':
        return '#ffc107';
      case 'completed':
        return '#6c757d';
      case 'cancelled':
      case 'unavailable':
        return '#dc3545';
      case 'unknown':
        return '#6f42c1';
      default:
        return '#28a745';
    }
  };

  const renderTournamentItem = ({ item }) => (
    <TouchableOpacity 
      style={styles.tournamentItem}
      onPress={() => navigation.navigate('TournamentDetail', { tournamentId: item.tournament_id })}
    >
      <View style={styles.tournamentHeader}>
        <Text style={styles.tournamentTitle}>{item.name_of_tournament}</Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
        </View>
      </View>
      
      <Text style={styles.tournamentDate}>
        {formatDate(item.start_date)} - {formatDate(item.end_date)}
      </Text>
      
      <View style={styles.tournamentDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="location-outline" size={16} color="#475569" />
          <Text style={styles.detailText}>Innovation Center, Main Hall</Text>
        </View>
        
        <View style={styles.detailRow}>
          <Ionicons name="people-outline" size={16} color="#475569" />
          <Text style={styles.detailText}>
            {item.participant_count ?? 0} participants
          </Text>
        </View>
        
        {item.updated_date && (
          <View style={styles.detailRow}>
            <Ionicons name="time-outline" size={16} color="#475569" />
            <Text style={styles.detailText}>
              Last Update: {formatDate(item.updated_date)}
            </Text>
          </View>
        )}
      </View>
      
      {!isPastOrCompletedOrCancelled(item) && (
        <TouchableOpacity 
          style={styles.editButton}
          onPress={(e) => {
            e.stopPropagation();
            navigation.navigate('TournamentDetail', { tournamentId: item.tournament_id });
          }}
        >
          <MaterialIcons name="edit" size={20} color="#475569" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  const renderTabHeader = () => {
    const tabs = [
      { key: 'ACTIVE', label: 'ACTIVE' },
      { key: 'INACTIVE', label: 'INACTIVE' },
      { key: 'TEMPLATE', label: 'TEMPLATES' },
      { key: 'DELETED', label: 'DELETED' }
    ];
    
    return (
      <View style={styles.tabContainer}>
        {tabs.map((tab) => {
          const count = getTournamentCountByTab(tab.key);
          const isActive = activeTab === tab.key;
          
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, isActive && styles.activeTab]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, isActive && styles.activeTabText]}>
                {tab.label}
              </Text>
              <View style={[styles.tabBadge, isActive && styles.activeTabBadge]}>
                <Text style={[styles.tabBadgeText, isActive && styles.activeTabBadgeText]}>
                  {count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderTournamentList = () => {
    const currentTabTournaments = getFilteredTournamentsByTab();
    
    if (currentTabTournaments.length === 0) {
      return (
        <View style={styles.emptyTabContainer}>
          <Ionicons name="folder-open" size={64} color="#ccc" />
          <Text style={styles.emptyTabTitle}>
            No {activeTab.toLowerCase()} tournaments
          </Text>
          <Text style={styles.emptyTabSubtitle}>
            {activeTab === 'ACTIVE' 
              ? 'No active tournaments at the moment.'
              : activeTab === 'DELETED' 
              ? 'No deleted tournaments found.'
              : activeTab === 'INACTIVE'
              ? 'No inactive tournaments found.'
              : activeTab === 'TEMPLATE'
              ? 'No template/test tournaments found.'
              : 'No tournaments found.'
            }
          </Text>
        </View>
      );
    }

    return currentTabTournaments.map((tournament, index) => (
      <View key={tournament.tournament_id}>
        {renderTournamentItem({ item: tournament, index })}
      </View>
    ));
  };

  return (
    <LinearGradient
      colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
      style={styles.gradientContainer}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <Ionicons name="book" size={20} color="#0f172a" style={{ marginRight: 8 }} />
          <Text style={styles.headerText}>Innovation{"\n"}Center</Text>
        </View>

      {/* Title and Add Button */}
      <View style={styles.titleContainer}>
        <Text style={styles.title}>Chess Tournaments</Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity 
            style={styles.searchToggleButton}
            onPress={() => setShowSearch(!showSearch)}
          >
            <Ionicons name="search" size={20} color="#0f172a" />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.addTournamentButton}
            onPress={() => navigation.navigate('TournamentManagement')}
          >
            <Text style={styles.addButtonText}>Add Tournament</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      {showSearch && (
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color="#64748b" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search tournaments..."
              value={searchQuery}
              onChangeText={handleSearchChange}
              placeholderTextColor="rgba(255, 255, 255, 0.7)"
              autoFocus={showSearch}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={clearSearch} style={styles.clearButton}>
                <Ionicons name="close-circle" size={20} color="#64748b" />
              </TouchableOpacity>
            )}
          </View>
          {searchQuery.length > 0 && (
            <Text style={styles.searchResults}>
              {filteredTournaments.length} tournament(s) found
            </Text>
          )}
        </View>
      )}

      {/* Tournament List */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={ACCENT_CYAN} />
          <Text style={styles.loadingText}>Loading tournaments...</Text>
        </View>
      ) : filteredTournaments.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="search" size={64} color="#ccc" />
          <Text style={styles.emptyTitle}>
            {searchQuery ? 'No tournaments found' : 'No tournaments available'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {searchQuery 
              ? `No tournaments match "${searchQuery}". Try a different search term.`
              : 'Get started by adding your first tournament!'
            }
          </Text>
          {searchQuery && (
            <TouchableOpacity style={styles.clearSearchButton} onPress={clearSearch}>
              <Text style={styles.clearSearchText}>Clear Search</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={fetchTournaments}
              colors={[ACCENT_CYAN]}
            />
          }
        >
          {/* Tab Header */}
          {renderTabHeader()}

          {/* Sort Options */}
          <View style={styles.sortSection}>
            <Text style={styles.sortLabel}>Sort by:</Text>
            <TouchableOpacity 
              style={[styles.sortButton, sortBy === 'name' && styles.activeSortButton]} 
              onPress={() => changeSortBy('name')}
            >
              <Text style={[styles.sortButtonText, sortBy === 'name' && styles.activeSortText]}>
                Name
              </Text>
              <Ionicons name={getSortIcon('name')} size={16} color={sortBy === 'name' ? '#fff' : '#666'} />
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.sortButton, sortBy === 'date' && styles.activeSortButton]} 
              onPress={() => changeSortBy('date')}
            >
              <Text style={[styles.sortButtonText, sortBy === 'date' && styles.activeSortText]}>
                Start Date
              </Text>
              <Ionicons name={getSortIcon('date')} size={16} color={sortBy === 'date' ? '#fff' : '#666'} />
            </TouchableOpacity>
          </View>

          {/* Results Count */}
          <View style={styles.resultsSection}>
            <Text style={styles.resultsText}>
              {loading ? 'Loading...' : `${getFilteredTournamentsByTab().length} tournament${getFilteredTournamentsByTab().length !== 1 ? 's' : ''} found`}
            </Text>
          </View>
          
          {/* Tournament List for Active Tab */}
          {renderTournamentList()}
        </ScrollView>
      )}

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        <TouchableOpacity style={styles.navItem} onPress={() => navigation.navigate('Welcome')}>
          <Ionicons name="home" size={24} color="#475569" />
          <Text style={styles.navText}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem}>
          <Ionicons name="trophy" size={24} color="#0284c7" />
          <Text style={[styles.navText, { color: '#0284c7' }]}>Tournaments</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem} onPress={() => navigation.navigate('Profile')}>
          <Ionicons name="person" size={24} color="#475569" />
          <Text style={styles.navText}>Profile</Text>
        </TouchableOpacity>
      </View>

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
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    margin: 12,
    marginBottom: 16,
    alignSelf: 'stretch',
    minHeight: 48,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  headerText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 20,
    lineHeight: 22,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  titleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchToggleButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    padding: 8,
    marginRight: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  addTournamentButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  addButtonText: {
    color: '#333',
    fontWeight: 'bold',
    fontSize: 14,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  searchContainer: {
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  searchIcon: {
    marginRight: 12,
    color: '#475569',
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#0f172a',
    paddingVertical: 0,
  },
  clearButton: {
    marginLeft: 8,
  },
  searchResults: {
    fontSize: 14,
    color: '#475569',
    marginTop: 8,
    marginLeft: 16,
    fontStyle: 'italic',
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#1e293b',
    fontSize: 16,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 16,
    textAlign: 'center',
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#475569',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 22,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  clearSearchButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 20,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  clearSearchText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 14,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // Tab Styles
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    marginHorizontal: 18,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    backgroundColor: 'transparent',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0, 0, 0, 0.1)',
  },
  activeTab: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginRight: 6,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  activeTabText: {
    color: '#0f172a',
  },
  tabBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  activeTabBadge: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  tabBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1e293b',
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  activeTabBadgeText: {
    color: '#0f172a',
  },
  emptyTabContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  emptyTabTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 16,
    textAlign: 'center',
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptyTabSubtitle: {
    fontSize: 16,
    color: '#475569',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 22,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  scrollContainer: {
    flex: 1,
  },
  listContainer: {
    paddingHorizontal: 18,
    paddingBottom: 100,
  },
  tournamentItem: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    padding: 16,
    marginBottom: 12,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    position: 'relative',
  },
  tournamentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  tournamentTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    flex: 1,
    marginRight: 12,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  statusBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  tournamentDate: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 12,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tournamentDetails: {
    marginBottom: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  detailText: {
    fontSize: 14,
    color: '#475569',
    marginLeft: 6,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  editButton: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    padding: 8,
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -4 },
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
  },
  navText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sortSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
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
    textshadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginRight: 8,
    backgroundColor: '#f5f5f5',
    borderWidth: 2,
    borderColor: '#e0e0e0',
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
    color: '#666',
    marginRight: 4,
  },
  activeSortText: {
    color: '#fff',
    fontWeight: '700',
    textshadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  resultsSection: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  resultsText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
    textshadowColor: 'rgba(0,0,0,0.05)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
});

export default TournamentListScreen;
