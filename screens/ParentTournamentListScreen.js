import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildApiUrl } from '../config/apiConfig';

// Parent/student-facing tournament list -- visually matches the admin
// TournamentListScreen.js (same cards, status badges, sort, search) but
// reads from the public tournaments endpoint (already ACTIVE-only,
// server-side) and has no Add Tournament button, no edit pencil icon on
// each card, and no ACTIVE/INACTIVE/TEMPLATE/DELETED admin tabs -- parents
// only ever see the same "currently open" list the public endpoint returns.
// Tapping a card goes to PublicTournamentDetail (register-only, read-only),
// never the staff-only TournamentDetail management screen.
const ACCENT_CYAN = '#0284c7';

const ParentTournamentListScreen = ({ navigation }) => {
  const [tournaments, setTournaments] = useState([]);
  const [filteredTournaments, setFilteredTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState('date');
  const [sortDirection, setSortDirection] = useState('asc');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchTournaments();
  }, []));

  useEffect(() => {
    filterAndSortTournaments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, sortBy, sortDirection, tournaments]);

  const fetchTournaments = async () => {
    setLoading(true);
    try {
      const response = await fetch(buildApiUrl('public/tournaments'));
      if (response.status === 200) {
        const data = await response.json();
        setTournaments(data.tournaments || []);
      } else {
        console.error('Failed to fetch tournaments');
      }
    } catch (error) {
      console.error('Error fetching tournaments:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterTournaments = (tournamentsArray, query) => {
    if (!query.trim()) return tournamentsArray;
    const lowerQuery = query.toLowerCase();
    return tournamentsArray.filter(tournament => (
      (tournament.name_of_tournament || '').toLowerCase().includes(lowerQuery) ||
      (tournament.target_audience || '').toLowerCase().includes(lowerQuery) ||
      (tournament.tournament_type || '').toLowerCase().includes(lowerQuery) ||
      (tournament.level || '').toLowerCase().includes(lowerQuery) ||
      (tournament.tournament_description || '').toLowerCase().includes(lowerQuery)
    ));
  };

  const sortTournaments = (tournamentsArray, sortCriteria, direction = 'asc') => {
    const sorted = [...tournamentsArray];
    const compareFunction = (a, b) => {
      let result = 0;
      switch (sortCriteria) {
        case 'name':
          result = (a.name_of_tournament || '').localeCompare(b.name_of_tournament || '');
          break;
        case 'date':
          result = new Date(a.start_date || '1970-01-01') - new Date(b.start_date || '1970-01-01');
          break;
        default:
          result = 0;
      }
      return direction === 'desc' ? -result : result;
    };
    return sorted.sort(compareFunction);
  };

  const filterAndSortTournaments = () => {
    const filtered = filterTournaments(tournaments, searchQuery);
    setFilteredTournaments(sortTournaments(filtered, sortBy, sortDirection));
  };

  const changeSortBy = (newSortBy) => {
    if (sortBy === newSortBy) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(newSortBy);
      setSortDirection('asc');
    }
  };

  const getSortIcon = (field) => {
    if (sortBy !== field) return 'swap-vertical';
    return sortDirection === 'asc' ? 'chevron-up' : 'chevron-down';
  };

  const clearSearch = () => {
    setSearchQuery('');
    setShowSearch(false);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    try {
      let date;
      if (dateString.includes('-') && dateString.length === 10) {
        const [year, month, day] = dateString.split('-').map(num => parseInt(num, 10));
        date = new Date(year, month - 1, day);
      } else {
        date = new Date(dateString);
      }
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return dateString;
    }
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
      default:
        return '#28a745';
    }
  };

  const renderTournamentItem = (item) => (
    <TouchableOpacity
      key={item.tournament_id}
      style={styles.tournamentItem}
      onPress={() => navigation.navigate('PublicTournamentDetail', { tournamentId: item.tournament_id })}
    >
      <View style={styles.tournamentHeader}>
        <Text style={styles.tournamentTitle}>{item.name_of_tournament}</Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={styles.statusText}>{item.status || 'Active'}</Text>
        </View>
      </View>

      <Text style={styles.tournamentDate}>
        {formatDate(item.start_date)} - {formatDate(item.end_date)}
      </Text>

      <View style={styles.tournamentDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="location-outline" size={16} color="#475569" />
          <Text style={styles.detailText}>{item.venue_name || 'Innovation Center, Main Hall'}</Text>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="people-outline" size={16} color="#475569" />
          <Text style={styles.detailText}>{item.participant_count ?? 0} participants</Text>
        </View>

        {!!item.entry_fee && parseFloat(item.entry_fee) > 0 && (
          <View style={styles.detailRow}>
            <Ionicons name="pricetag-outline" size={16} color="#475569" />
            <Text style={styles.detailText}>Entry fee: ${parseFloat(item.entry_fee).toFixed(2)}</Text>
          </View>
        )}
      </View>

      <View style={styles.registerHint}>
        <Text style={styles.registerHintText}>Tap to view details & register</Text>
        <Ionicons name="chevron-forward" size={16} color={ACCENT_CYAN} />
      </View>
    </TouchableOpacity>
  );

  return (
    <LinearGradient colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']} style={styles.gradientContainer}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.navigate('StudentWelcome')} style={{ marginRight: 10 }}>
            <Ionicons name="arrow-back" size={22} color="#0f172a" />
          </TouchableOpacity>
          <Ionicons name="trophy" size={20} color="#0f172a" style={{ marginRight: 8 }} />
          <Text style={styles.headerText}>Chess{"\n"}Tournaments</Text>
        </View>

        <View style={styles.titleContainer}>
          <Text style={styles.title}>Chess Tournaments</Text>
          <TouchableOpacity style={styles.searchToggleButton} onPress={() => setShowSearch(!showSearch)}>
            <Ionicons name="search" size={20} color="#0f172a" />
          </TouchableOpacity>
        </View>

        {showSearch && (
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={20} color="#64748b" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search tournaments..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholderTextColor="#94a3b8"
                autoFocus={showSearch}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={clearSearch} style={styles.clearButton}>
                  <Ionicons name="close-circle" size={20} color="#64748b" />
                </TouchableOpacity>
              )}
            </View>
            {searchQuery.length > 0 && (
              <Text style={styles.searchResults}>{filteredTournaments.length} tournament(s) found</Text>
            )}
          </View>
        )}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={ACCENT_CYAN} />
            <Text style={styles.loadingText}>Loading tournaments...</Text>
          </View>
        ) : filteredTournaments.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="trophy-outline" size={64} color="#ccc" />
            <Text style={styles.emptyTitle}>
              {searchQuery ? 'No tournaments found' : 'No tournaments listed yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery
                ? `No tournaments match "${searchQuery}". Try a different search term.`
                : 'Check back soon for upcoming chess tournaments.'}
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
              <RefreshControl refreshing={loading} onRefresh={fetchTournaments} colors={[ACCENT_CYAN]} />
            }
          >
            <View style={styles.sortSection}>
              <Text style={styles.sortLabel}>Sort by:</Text>
              <TouchableOpacity
                style={[styles.sortButton, sortBy === 'name' && styles.activeSortButton]}
                onPress={() => changeSortBy('name')}
              >
                <Text style={[styles.sortButtonText, sortBy === 'name' && styles.activeSortText]}>Name</Text>
                <Ionicons name={getSortIcon('name')} size={16} color={sortBy === 'name' ? '#fff' : '#666'} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sortButton, sortBy === 'date' && styles.activeSortButton]}
                onPress={() => changeSortBy('date')}
              >
                <Text style={[styles.sortButtonText, sortBy === 'date' && styles.activeSortText]}>Start Date</Text>
                <Ionicons name={getSortIcon('date')} size={16} color={sortBy === 'date' ? '#fff' : '#666'} />
              </TouchableOpacity>
            </View>

            <View style={styles.resultsSection}>
              <Text style={styles.resultsText}>
                {filteredTournaments.length} tournament{filteredTournaments.length !== 1 ? 's' : ''} found
              </Text>
            </View>

            {filteredTournaments.map(renderTournamentItem)}
          </ScrollView>
        )}

        {/* Bottom Navigation */}
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem} onPress={() => navigation.navigate('StudentWelcome')}>
            <Ionicons name="home" size={24} color="#475569" />
            <Text style={styles.navText}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <Ionicons name="trophy" size={24} color={ACCENT_CYAN} />
            <Text style={[styles.navText, { color: ACCENT_CYAN }]}>Tournaments</Text>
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
  gradientContainer: { flex: 1 },
  safeArea: { flex: 1 },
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
    minHeight: 48,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  headerText: { color: '#0f172a', fontWeight: 'bold', fontSize: 18, lineHeight: 20 },
  titleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  title: { fontSize: 24, fontWeight: 'bold', color: '#0f172a', flex: 1 },
  searchToggleButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    padding: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  searchContainer: { paddingHorizontal: 18, marginBottom: 16 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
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
  searchIcon: { marginRight: 12 },
  searchInput: { flex: 1, fontSize: 16, color: '#0f172a', paddingVertical: 0 },
  clearButton: { marginLeft: 8 },
  searchResults: { fontSize: 14, color: '#475569', marginTop: 8, marginLeft: 16, fontStyle: 'italic' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#1e293b', fontSize: 16 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  emptyTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginTop: 16, textAlign: 'center' },
  emptySubtitle: { fontSize: 16, color: '#475569', marginTop: 8, textAlign: 'center', lineHeight: 22 },
  clearSearchButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 20,
  },
  clearSearchText: { color: '#0f172a', fontWeight: 'bold', fontSize: 14 },
  scrollContainer: { flex: 1 },
  listContainer: { paddingHorizontal: 18, paddingBottom: 100 },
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
  },
  tournamentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  tournamentTitle: { fontSize: 18, fontWeight: 'bold', color: '#0f172a', flex: 1, marginRight: 12 },
  statusBadge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  tournamentDate: { fontSize: 14, color: '#475569', marginBottom: 12 },
  tournamentDetails: { marginBottom: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  detailText: { fontSize: 14, color: '#475569', marginLeft: 6 },
  registerHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
  },
  registerHintText: { fontSize: 12, color: ACCENT_CYAN, fontWeight: '600', marginRight: 4 },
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
  navItem: { flex: 1, alignItems: 'center' },
  navText: { fontSize: 12, color: '#475569', marginTop: 4 },
  sortSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    borderRadius: 12,
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  sortLabel: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginRight: 12 },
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
  },
  activeSortButton: { backgroundColor: ACCENT_CYAN, borderColor: ACCENT_CYAN },
  sortButtonText: { fontSize: 14, fontWeight: '600', color: '#666', marginRight: 4 },
  activeSortText: { color: '#fff', fontWeight: '700' },
  resultsSection: { paddingHorizontal: 4, paddingVertical: 8 },
  resultsText: { fontSize: 14, color: '#475569', fontWeight: '600' },
});

export default ParentTournamentListScreen;
