import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildApiUrl } from '../config/apiConfig';
import WebCompatibleAlert from '../components/WebCompatibleAlert';
import BookingNotesCell from '../components/BookingNotesCell';
import BookingBadgesCell from '../components/BookingBadgesCell';

const ACCENT_CYAN = '#0284c7';
const BRAND_GREEN = '#7AC143';
const DEEP_PURPLE = '#673AB7';
const CAMP_ORANGE = '#c2410c';

const getTypeBadge = (lessonKind) => {
  if (lessonKind === 'camp') return { style: 'typeBadgeCamp', textStyle: 'typeBadgeTextCamp', label: 'CMP' };
  if (lessonKind === 'group') return { style: 'typeBadgeGroup', textStyle: 'typeBadgeTextGroup', label: 'GRP' };
  return { style: 'typeBadgePrivate', textStyle: 'typeBadgeTextPrivate', label: 'PVT' };
};

const InstructorClassesDetail = ({ navigation, route }) => {
  const { width: screenWidth } = useWindowDimensions();
  const isMobile = screenWidth < 600;
  
  const { instructor, instructorId, instructorName } = route.params;
  const [classes, setClasses] = useState([]);
  const [filteredClasses, setFilteredClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterType, setFilterType] = useState('all'); // 'all', 'past', 'today', 'future'
  const [currentUser, setCurrentUser] = useState({ id: null, name: '' });
  const [sortField, setSortField] = useState('lesson_date');
  const [sortDir, setSortDir] = useState('desc');
  const [collapsedGroups, setCollapsedGroups] = useState({});

  useEffect(() => {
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
      } catch (e) {}
    })();
  }, []);

  useEffect(() => {
    loadInstructorClasses();
  }, [instructorId]);

  useEffect(() => {
    filterClasses();
  }, [classes, filterType]);

  const loadInstructorClasses = async () => {
    try {
      setLoading(true);
      
      const response = await fetch(buildApiUrl(`/instructor/${instructorId}/classes`));
      if (!response.ok) {
        throw new Error('Failed to fetch classes');
      }
      
      const data = await response.json();
      const classesData = data.classes || [];
      
      // Sort classes by date (most recent first)
      const sortedClasses = classesData.sort((a, b) => new Date(b.lesson_date) - new Date(a.lesson_date));
      
      setClasses(sortedClasses);
    } catch (error) {
      console.error('Error loading instructor classes:', error);
      WebCompatibleAlert.alert('Error', 'Failed to load class data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const filterClasses = () => {
    if (filterType === 'all') {
      setFilteredClasses(classes);
      return;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let filtered = [];
    switch (filterType) {
      case 'past':
        filtered = classes.filter(cls => {
          const classDate = new Date(cls.lesson_date);
          return classDate < today;
        });
        break;
      case 'today':
        filtered = classes.filter(cls => {
          const classDate = new Date(cls.lesson_date);
          return classDate.toDateString() === today.toDateString();
        });
        break;
      case 'future':
        filtered = classes.filter(cls => {
          const classDate = new Date(cls.lesson_date);
          return classDate > today;
        });
        break;
      default:
        filtered = classes;
    }

    setFilteredClasses(filtered);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInstructorClasses();
    setRefreshing(false);
  };

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const getSortValue = (item, field) => {
    switch (field) {
      case 'student_name': return (item.student_name || '').toLowerCase();
      case 'lesson_kind': return item.lesson_kind || '';
      case 'lesson_type_name': return (item.lesson_type_name || '').toLowerCase();
      case 'level_name': return (item.level_name || '').toLowerCase();
      case 'lesson_date': return `${item.lesson_date || ''} ${item.lesson_time || ''}`;
      case 'lesson_time': return item.lesson_time || '';
      case 'price': return parseFloat(item.price) || 0;
      case 'status': return item.status || '';
      default: return '';
    }
  };

  // Sorted-then-bucketed into Type + Subject groups (e.g. "GRP • Chess") so a
  // long mixed list of private/group sessions reads as organized sections
  // instead of one interleaved table.
  const groupedSections = useMemo(() => {
    const sorted = [...filteredClasses].sort((a, b) => {
      const va = getSortValue(a, sortField);
      const vb = getSortValue(b, sortField);
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    const groups = new Map();
    for (const item of sorted) {
      const lessonKind = item.lesson_kind || 'private';
      const subject = item.lesson_type_name || 'Unknown';
      const key = `${lessonKind}|${subject}`;
      if (!groups.has(key)) {
        groups.set(key, { key, lessonKind, subject, items: [] });
      }
      groups.get(key).items.push(item);
    }

    const KIND_ORDER = { private: 0, group: 1, camp: 2 };
    return Array.from(groups.values()).sort((a, b) => {
      if (a.lessonKind !== b.lessonKind) return (KIND_ORDER[a.lessonKind] ?? 1) - (KIND_ORDER[b.lessonKind] ?? 1);
      return a.subject.localeCompare(b.subject);
    });
  }, [filteredClasses, sortField, sortDir]);

  const flatListData = useMemo(() => {
    const flat = [];
    for (const group of groupedSections) {
      flat.push({ __header: true, key: group.key, lessonKind: group.lessonKind, subject: group.subject, count: group.items.length });
      if (!collapsedGroups[group.key]) {
        flat.push(...group.items);
      }
    }
    return flat;
  }, [groupedSections, collapsedGroups]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatTime = (timeString) => {
    const time = new Date(`2000-01-01T${timeString}`);
    return time.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getClassStatus = (classDate) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lessonDate = new Date(classDate);

    if (lessonDate.toDateString() === today.toDateString()) {
      return { status: 'Today', color: ACCENT_CYAN, icon: 'today' };
    } else if (lessonDate > today) {
      return { status: 'Upcoming', color: BRAND_GREEN, icon: 'schedule' };
    } else {
      return { status: 'Completed', color: '#666', icon: 'check-circle' };
    }
  };

  const getPaymentStatus = (paymentStatus) => {
    switch (paymentStatus) {
      case 'paid':
      case 'completed':
        return { status: 'Paid', color: BRAND_GREEN, icon: 'check-circle' };
      case 'pending':
        return { status: 'Pending', color: ACCENT_CYAN, icon: 'schedule' };
      case 'failed':
        return { status: 'Failed', color: '#f44336', icon: 'error' };
      case 'refunded':
        return { status: 'Refunded', color: '#9C27B0', icon: 'undo' };
      default:
        return { status: 'Unknown', color: '#666', icon: 'help' };
    }
  };

  const renderFilterButton = (type, label, count) => (
    <TouchableOpacity
      key={type}
      style={[styles.filterButton, filterType === type && styles.filterButtonActive]}
      onPress={() => setFilterType(type)}
    >
      <Text style={[styles.filterButtonText, filterType === type && styles.filterButtonTextActive]}>
        {label} {count !== undefined && `(${count})`}
      </Text>
    </TouchableOpacity>
  );

  const sortArrow = (field) => (sortField === field ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');

  const renderSortableHeader = (label, field, flexStyle) => (
    <TouchableOpacity style={[styles.tableHeaderCell, flexStyle]} onPress={() => toggleSort(field)} activeOpacity={0.6}>
      <Text style={[styles.tableHeaderText, { fontSize: 11 }]}>{label}{sortArrow(field)}</Text>
    </TouchableOpacity>
  );

  const renderTableHeader = () => {
    if (isMobile) return null;
    return (
      <View style={styles.tableHeader}>
        {renderSortableHeader('Student', 'student_name', { flex: 2 })}
        {renderSortableHeader('Type', 'lesson_kind', { flex: 0.7 })}
        {renderSortableHeader('Subject', 'lesson_type_name', { flex: 1.5 })}
        {renderSortableHeader('Level', 'level_name', { flex: 1 })}
        {renderSortableHeader('Date', 'lesson_date', { flex: 1.5 })}
        {renderSortableHeader('Time', 'lesson_time', { flex: 1 })}
        {renderSortableHeader('Price', 'price', { flex: 0.8, alignItems: 'flex-end' })}
        {renderSortableHeader('Status', 'status', { flex: 1, alignItems: 'flex-end' })}
        <Text style={[styles.tableHeaderText, { flex: 2.2, textAlign: 'center', fontSize: 11 }]}>Notes / Badges</Text>
      </View>
    );
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'confirmed': return BRAND_GREEN;
      case 'pending': return ACCENT_CYAN;
      case 'cancelled': return '#f44336';
      case 'completed': return '#9C27B0';
      default: return '#666';
    }
  };

  const renderClassRow = ({ item, index }) => {
    const notesCell = (
      <BookingNotesCell
        studentId={item.student_id}
        dependentId={item.dependent_id ?? null}
        typeId={item.type_id}
        levelId={item.level_id ?? null}
        subjectName={item.lesson_type_name || ''}
        studentName={item.student_name || ''}
        initialNote={item.admin_notes || ''}
        currentUserId={currentUser.id}
        currentUserName={currentUser.name}
        compact={isMobile}
        onSaved={({ note }) => {
          setClasses(prev => prev.map(c => {
            const same =
              c.student_id === item.student_id &&
              (c.dependent_id ?? null) === (item.dependent_id ?? null) &&
              c.type_id === item.type_id;
            return same ? { ...c, admin_notes: note } : c;
          }));
        }}
      />
    );
    const badgesCell = (
      <BookingBadgesCell
        studentId={item.student_id}
        dependentId={item.dependent_id ?? null}
        typeId={item.type_id}
        subjectName={item.lesson_type_name || ''}
        learnerName={item.student_name || ''}
        instructorId={instructorId || null}
        compact={isMobile}
      />
    );

    // ---------- MOBILE CARD ----------
    if (isMobile) {
      return (
        <View style={[styles.mobileCard, index % 2 === 1 && styles.mobileCardAlt]}>
          <View style={styles.mobileTopRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <View style={[styles.typeBadge, styles[getTypeBadge(item.lesson_kind).style], { marginRight: 6 }]}>
                <Text style={[styles.typeBadgeText, styles[getTypeBadge(item.lesson_kind).textStyle]]}>
                  {getTypeBadge(item.lesson_kind).label}
                </Text>
              </View>
              <Text style={styles.mobileStudent} numberOfLines={1}>{item.student_name}</Text>
            </View>
            <Text style={[styles.mobileStatus, { color: getStatusColor(item.status) }]}>
              {item.status ? item.status.charAt(0).toUpperCase() + item.status.slice(1) : '-'}
            </Text>
          </View>
          <View style={styles.mobileMidRow}>
            <Text style={styles.mobileSubject} numberOfLines={1}>{item.lesson_type_name || '-'}</Text>
            <Text style={styles.mobileDate} numberOfLines={1}>
              {formatDate(item.lesson_date)} • {formatTime(item.lesson_time)}
            </Text>
          </View>
          <View style={styles.mobileBottomRow}>
            {notesCell}
            <View style={styles.mobileActionDivider} />
            {badgesCell}
          </View>
        </View>
      );
    }

    // ---------- WEB TABLE ROW ----------
    return (
      <View style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlt]}>
        <Text style={[styles.tableCell, { flex: 2, fontSize: 14 }]} numberOfLines={1}>{item.student_name}</Text>
        <View style={{ flex: 0.7 }}>
          <View style={[styles.typeBadge, styles[getTypeBadge(item.lesson_kind).style]]}>
            <Text style={[styles.typeBadgeText, styles[getTypeBadge(item.lesson_kind).textStyle]]}>
              {getTypeBadge(item.lesson_kind).label}
            </Text>
          </View>
        </View>
        <Text style={[styles.tableCell, { flex: 1.5, fontSize: 14 }]} numberOfLines={1}>{item.lesson_type_name || '-'}</Text>
        <View style={{ flex: 1, paddingRight: 8 }}>
          {item.level_name ? (
            <View style={{
              alignSelf: 'flex-start',
              paddingVertical: 2,
              paddingHorizontal: 8,
              borderRadius: 4,
              backgroundColor: '#e0f2fe',
              borderWidth: 1,
              borderColor: '#0284c7',
            }}>
              <Text style={{ color: '#0284c7', fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' }} numberOfLines={1}>
                {item.level_name}
              </Text>
            </View>
          ) : (
            <Text style={[styles.tableCell, { fontSize: 14, color: '#94a3b8' }]}>-</Text>
          )}
        </View>
        <Text style={[styles.tableCell, { flex: 1.5, fontSize: 14 }]} numberOfLines={1}>{formatDate(item.lesson_date)}</Text>
        <Text style={[styles.tableCell, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{formatTime(item.lesson_time)}</Text>
        <Text style={[styles.tableCell, { flex: 0.8, textAlign: 'right', color: ACCENT_CYAN }]}>${item.price || 0}</Text>
        <Text style={[styles.tableCell, { flex: 1, textAlign: 'right', fontSize: 14, color: getStatusColor(item.status) }]}>
          {item.status ? item.status.charAt(0).toUpperCase() + item.status.slice(1) : '-'}
        </Text>
        <View style={{ flex: 2.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {notesCell}
          <Text style={{ color: '#cbd5e1', fontSize: 12 }}>|</Text>
          {badgesCell}
        </View>
      </View>
    );
  };

  const renderGroupHeader = (group) => {
    const collapsed = !!collapsedGroups[group.key];
    return (
      <TouchableOpacity
        style={styles.groupHeaderRow}
        onPress={() => setCollapsedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
        activeOpacity={0.7}
      >
        <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-down'} size={16} color="#475569" />
        <View style={[styles.typeBadge, styles[getTypeBadge(group.lessonKind).style], { marginLeft: 8, marginRight: 8 }]}>
          <Text style={[styles.typeBadgeText, styles[getTypeBadge(group.lessonKind).textStyle]]}>
            {getTypeBadge(group.lessonKind).label}
          </Text>
        </View>
        <Text style={styles.groupHeaderText}>{group.subject}</Text>
        <Text style={styles.groupHeaderCount}>({group.count})</Text>
      </TouchableOpacity>
    );
  };

  const renderListItem = ({ item, index }) => {
    if (item.__header) return renderGroupHeader(item);
    return renderClassRow({ item, index });
  };

  const getClassCounts = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const past = classes.filter(cls => new Date(cls.lesson_date) < today).length;
    const todayCount = classes.filter(cls => {
      const classDate = new Date(cls.lesson_date);
      return classDate.toDateString() === today.toDateString();
    }).length;
    const future = classes.filter(cls => new Date(cls.lesson_date) > today).length;

    return { past, today: todayCount, future, total: classes.length };
  };

  const counts = getClassCounts();

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1']}
        style={styles.gradientBackground}
      >
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                // Always navigate to the logical parent. After a refresh, the
                // stack contains [Home, InstructorClassesDetail], so goBack()
                // would land on Home instead of the overview.
                const parentRoute = navigation.getState()?.routes?.slice(-2, -1)?.[0]?.name;
                if (parentRoute === 'InstructorClassesOverview') {
                  navigation.goBack();
                } else {
                  navigation.navigate('InstructorClassesOverview');
                }
              }}
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color="#0f172a" />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerText}>{instructorName}</Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('MyStudents', { instructorId })}
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#16a34a', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
            >
              <Ionicons name="ribbon-outline" size={14} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 4, fontSize: 12 }}>Students</Text>
            </TouchableOpacity>
          </View>

          {/* Filter Buttons */}
          <View style={styles.filterContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
              {renderFilterButton('all', 'All Classes', counts.total)}
              {renderFilterButton('past', 'Past', counts.past)}
              {renderFilterButton('today', 'Today', counts.today)}
              {renderFilterButton('future', 'Future', counts.future)}
            </ScrollView>
          </View>

          {/* Content */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading classes...</Text>
            </View>
          ) : filteredClasses.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={64} color="rgba(255, 255, 255, 0.5)" />
              <Text style={styles.emptyTitle}>No Classes Found</Text>
              <Text style={styles.emptyMessage}>
                {filterType === 'all' 
                  ? 'This instructor has no classes scheduled.'
                  : `No ${filterType} classes found.`}
              </Text>
            </View>
          ) : (
            <View style={styles.tableContainer}>
              {renderTableHeader()}
              <FlatList
                data={flatListData}
                renderItem={renderListItem}
                keyExtractor={(item) => (item.__header ? `header-${item.key}` : `${item.booking_id || item.lesson_date}-${item.lesson_time}`)}
                showsVerticalScrollIndicator={false}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[DEEP_PURPLE]}
                    tintColor="#fff"
                  />
                }
              />
            </View>
          )}
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 15,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0f172a',
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headerRight: {
    width: 40,
  },
  filterContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterButton: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
  },
  filterButtonActive: {
    backgroundColor: '#0284c7',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0f172a',
  },
  filterButtonTextActive: {
    color: '#ffffff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  loadingText: {
    marginTop: 20,
    fontSize: 16,
    color: '#0f172a',
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 20,
    marginBottom: 10,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 16,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 24,
  },
  tableContainer: {
    flex: 1,
    marginHorizontal: 16,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284c7',
    textTransform: 'uppercase',
  },
  tableHeaderCell: {
    justifyContent: 'center',
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
  },
  groupHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  groupHeaderCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginLeft: 6,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableRowAlt: {
    backgroundColor: '#f8fafc',
  },
  tableCell: {
    fontSize: 14,
    color: '#0f172a',
  },
  typeBadge: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 4,
    borderWidth: 1,
  },
  typeBadgePrivate: {
    backgroundColor: '#ede9fe',
    borderColor: DEEP_PURPLE,
  },
  typeBadgeGroup: {
    backgroundColor: '#dcfce7',
    borderColor: BRAND_GREEN,
  },
  typeBadgeCamp: {
    backgroundColor: '#fff7ed',
    borderColor: CAMP_ORANGE,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  typeBadgeTextPrivate: {
    color: DEEP_PURPLE,
  },
  typeBadgeTextGroup: {
    color: '#15803d',
  },
  typeBadgeTextCamp: {
    color: CAMP_ORANGE,
  },
  // ---- Mobile card row ----
  mobileCard: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  mobileCardAlt: {
    backgroundColor: '#f8fafc',
  },
  mobileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  mobileStudent: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  mobileStatus: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 8,
  },
  mobileMidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  mobileSubject: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  mobileDate: {
    fontSize: 11,
    color: '#64748b',
    marginLeft: 8,
  },
  mobileBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  mobileActionDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#cbd5e1',
    marginHorizontal: 8,
  },
});

export default InstructorClassesDetail;
