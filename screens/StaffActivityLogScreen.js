import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  SafeAreaView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';

const ACTION_TYPES = ['ALL', 'CREATE', 'UPDATE', 'DELETE'];

const ACTION_COLORS = {
  CREATE: '#16a34a',
  UPDATE: '#0284c7',
  DELETE: '#dc2626',
};

const StaffActivityLogScreen = ({ navigation }) => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(25);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const loadLog = useCallback(async (targetPage = page) => {
    try {
      const adminEmail = await AsyncStorage.getItem('email');
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(limit),
      });
      if (actionFilter !== 'ALL') params.append('action_type', actionFilter);
      if (resourceTypeFilter.trim()) params.append('resource_type', resourceTypeFilter.trim());

      const response = await fetch(buildApiUrl(`/admin/staff-activity-log?${params.toString()}`), {
        headers: { 'Admin-Email': adminEmail || '' },
      });
      const data = await response.json();
      if (response.ok) {
        setEntries(data.activity_log || []);
        setTotal(data.total || 0);
        setPage(data.page || targetPage);
      } else {
        console.error('Failed to load staff activity log:', data.error);
        setEntries([]);
      }
    } catch (error) {
      console.error('Error loading staff activity log:', error);
      setEntries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, limit, actionFilter, resourceTypeFilter]);

  useEffect(() => {
    setLoading(true);
    loadLog(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, resourceTypeFilter]);

  const onRefresh = () => {
    setRefreshing(true);
    loadLog(page);
  };

  const goToPage = (newPage) => {
    if (newPage < 1) return;
    setLoading(true);
    loadLog(newPage);
  };

  const formatDate = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    return d.toLocaleString();
  };

  const renderValues = (label, values) => {
    if (!values || Object.keys(values).length === 0) return null;
    return (
      <View style={styles.valuesBlock}>
        <Text style={styles.valuesLabel}>{label}</Text>
        {Object.entries(values).map(([key, val]) => (
          <Text key={key} style={styles.valuesRow}>
            {key}: <Text style={styles.valuesValue}>{String(val)}</Text>
          </Text>
        ))}
      </View>
    );
  };

  const renderItem = ({ item }) => {
    const isExpanded = expandedId === item.id;
    const hasDetails = (item.old_values && Object.keys(item.old_values).length > 0) ||
      (item.new_values && Object.keys(item.new_values).length > 0);
    const actionColor = ACTION_COLORS[item.action_type] || '#475569';

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={hasDetails ? 0.7 : 1}
        onPress={() => hasDetails && setExpandedId(isExpanded ? null : item.id)}
      >
        <View style={styles.cardTopRow}>
          <View style={[styles.actionBadge, { backgroundColor: actionColor + '20', borderColor: actionColor }]}>
            <Text style={[styles.actionBadgeText, { color: actionColor }]}>{item.action_type}</Text>
          </View>
          <Text style={styles.resourceType}>{item.resource_type}{item.resource_id ? ` #${item.resource_id}` : ''}</Text>
          <Text style={styles.timestamp}>{formatDate(item.created_at)}</Text>
        </View>

        <Text style={styles.description}>{item.description}</Text>

        <View style={styles.cardBottomRow}>
          <Text style={styles.staffName}>
            {item.staff_firstname || item.staff_lastname
              ? `${item.staff_firstname || ''} ${item.staff_lastname || ''}`.trim()
              : 'Unknown staff'}
            {item.staff_email ? ` (${item.staff_email})` : ''}
          </Text>
          <Text style={styles.ipAddress}>{item.ip_address || ''}</Text>
        </View>

        {hasDetails && (
          <View style={styles.expandHint}>
            <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="#94a3b8" />
            <Text style={styles.expandHintText}>{isExpanded ? 'Hide details' : 'Show details'}</Text>
          </View>
        )}

        {isExpanded && (
          <View style={styles.detailsContainer}>
            {renderValues('Before', item.old_values)}
            {renderValues('After', item.new_values)}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Staff Activity Log</Text>
            </View>
            <View style={styles.headerRight} />
          </View>

          <View style={styles.filterRow}>
            {ACTION_TYPES.map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.filterChip, actionFilter === type && styles.filterChipActive]}
                onPress={() => setActionFilter(type)}
              >
                <Text style={[styles.filterChipText, actionFilter === type && styles.filterChipTextActive]}>
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
            <TextInput
              style={styles.resourceInput}
              placeholder="Resource type..."
              placeholderTextColor="#94a3b8"
              value={resourceTypeFilter}
              onChangeText={setResourceTypeFilter}
              autoCapitalize="none"
            />
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#0284c7" />
            </View>
          ) : (
            <FlatList
              data={entries}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="document-text-outline" size={32} color="#94a3b8" />
                  <Text style={styles.emptyText}>No activity recorded yet.</Text>
                </View>
              }
            />
          )}

          <View style={styles.pagination}>
            <TouchableOpacity
              style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
              onPress={() => goToPage(page - 1)}
              disabled={page <= 1}
            >
              <Ionicons name="chevron-back" size={18} color={page <= 1 ? '#cbd5e1' : '#0284c7'} />
            </TouchableOpacity>
            <Text style={styles.pageText}>Page {page} of {totalPages} ({total} total)</Text>
            <TouchableOpacity
              style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
              onPress={() => goToPage(page + 1)}
              disabled={page >= totalPages}
            >
              <Ionicons name="chevron-forward" size={18} color={page >= totalPages ? '#cbd5e1' : '#0284c7'} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  gradientBackground: {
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
    paddingTop: Platform.OS === 'web' ? 16 : 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    width: 36,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0284c7',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterChipActive: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  resourceInput: {
    flex: 1,
    minWidth: 120,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 12,
    color: '#0f172a',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    marginBottom: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  actionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  resourceType: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  timestamp: {
    fontSize: 11,
    color: '#94a3b8',
  },
  description: {
    fontSize: 13,
    color: '#0f172a',
    marginBottom: 6,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  staffName: {
    fontSize: 11,
    color: '#64748b',
    flex: 1,
  },
  ipAddress: {
    fontSize: 11,
    color: '#94a3b8',
  },
  expandHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 4,
  },
  expandHintText: {
    fontSize: 11,
    color: '#94a3b8',
  },
  detailsContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 8,
  },
  valuesBlock: {
    gap: 2,
  },
  valuesLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  valuesRow: {
    fontSize: 12,
    color: '#64748b',
  },
  valuesValue: {
    color: '#0f172a',
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#94a3b8',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  pageBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pageBtnDisabled: {
    opacity: 0.5,
  },
  pageText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
});

export default StaffActivityLogScreen;
