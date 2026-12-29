import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AboutUpdateTab } from './src/components/AboutUpdateTab';
import { KaraokeDetailSheet } from './src/components/KaraokeDetailSheet';
import { SavedSongsModal } from './src/components/SavedSongsModal';
import { SongResultRow } from './src/components/SongResultRow';
import { SyncSheetModal } from './src/components/SyncSheetModal';
import { searchOnlineSongs } from './src/services/apiClient';
import {
  type AppReleaseCheckResult,
  checkAppReleaseUpdate,
  type GitHubUpdateResult,
  syncSongCatalog,
  updateAppAndCatalogFromGitHub,
} from './src/services/githubUpdater';
import { checkInternetConnectivity } from './src/services/networkStatus';
import { offlineDb } from './src/services/offlineDb';
import {
  loadApiBaseUrl,
  loadDismissedUpdateVersion,
  loadLastGithubCatalogVersion,
  loadLastSyncedAt,
  loadRecentSearches,
  loadSavedSongs,
  persistSavedSongs,
  saveDismissedUpdateVersion,
  saveLastGithubCatalogVersion,
  saveLastSyncedAt,
  saveRecentSearches,
} from './src/services/preferences';
import { searchSongsSilentlyOnline } from './src/services/silentOnlineSearch';
import { DARK_THEME, LIGHT_THEME } from './src/theme/colors';
import type {
  FilterCategory,
  OfflineCatalogStats,
  SongSearchResult,
} from './src/types/song';
import { normalizeVietnamese } from './src/utils/vietnameseSearch';

const FILTER_OPTIONS: { key: FilterCategory; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'vn', label: 'Nhạc Việt' },
  { key: 'foreign_vn', label: 'Nhạc ngoại lời Việt' },
];

function KaraokeSearchScreen() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? DARK_THEME : LIGHT_THEME;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FilterCategory>('all');
  const [results, setResults] = useState<SongSearchResult[]>([]);
  const [suggestions, setSuggestions] = useState<SongSearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [savedSongs, setSavedSongs] = useState<SongSearchResult[]>([]);
  const [stats, setStats] = useState<OfflineCatalogStats>({
    total: 0,
    vn: 0,
    foreign_vn: 0,
    latestUpdatedAt: null,
  });

  const [isOnline, setIsOnline] = useState(false);
  const [searchingMore, setSearchingMore] = useState(false);
  const [selectedSong, setSelectedSong] = useState<SongSearchResult | null>(null);
  const [savedModalOpen, setSavedModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'search' | 'about'>('search');
  const [githubUpdating, setGithubUpdating] = useState(false);
  const [githubUpdateResult, setGithubUpdateResult] =
    useState<GitHubUpdateResult | null>(null);
  const [githubUpdateError, setGithubUpdateError] = useState<string | null>(
    null
  );
  const [lastCatalogVersion, setLastCatalogVersion] = useState<string | null>(
    null
  );
  const [availableAppUpdate, setAvailableAppUpdate] =
    useState<AppReleaseCheckResult | null>(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<
    string | null
  >(null);

  const searchRequestId = useRef(0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const savedIds = useMemo(
    () => new Set(savedSongs.map((s) => s.id)),
    [savedSongs]
  );

  const refreshNetworkStatus = useCallback(async () => {
    const connected = await checkInternetConnectivity();
    setIsOnline(connected);
    return connected;
  }, []);

  const refreshStatsAndSuggestions = useCallback(
    async (cat: FilterCategory) => {
      const [nextStats, popular] = await Promise.all([
        offlineDb.getStats(),
        offlineDb.getPopularSuggestions(cat, 6),
      ]);
      setStats(nextStats);
      setSuggestions(popular);
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      await offlineDb.init();
      const [recent, saved, url, syncedAt, ghCatVer, dismissedVer, connected] =
        await Promise.all([
          loadRecentSearches(),
          loadSavedSongs(),
          loadApiBaseUrl(),
          loadLastSyncedAt(),
          loadLastGithubCatalogVersion(),
          loadDismissedUpdateVersion(),
          checkInternetConnectivity(),
        ]);
      if (!mounted) return;
      setRecentSearches(recent);
      setSavedSongs(saved);
      setApiBaseUrl(url);
      setLastSyncedAt(syncedAt);
      setLastCatalogVersion(ghCatVer);
      setDismissedUpdateVersion(dismissedVer);
      setIsOnline(connected);
      await refreshStatsAndSuggestions('all');

      // Quietly check for a newer app release in the background when online
      if (connected) {
        try {
          const release = await checkAppReleaseUpdate();
          if (!mounted) return;
          if (release.hasNewAppRelease && release.latestAppVersion) {
            setAvailableAppUpdate(release);
          }
        } catch {
          // Ignore silent startup check failures
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshStatsAndSuggestions]);

  // Re-check Internet connectivity whenever returning to the app or periodically in foreground
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshNetworkStatus();
      }
    });

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        void refreshNetworkStatus();
      }
    }, 25000);

    return () => {
      appStateSub.remove();
      clearInterval(interval);
    };
  }, [refreshNetworkStatus]);

  useEffect(() => {
    void offlineDb
      .getPopularSuggestions(category, 6)
      .then((popular) => setSuggestions(popular));
  }, [category]);

  // Offline-first instant search + silent background online enrichment when connected
  useEffect(() => {
    const trimmed = query.trim();
    const currentId = ++searchRequestId.current;

    if (!trimmed) {
      setResults([]);
      setSearchingMore(false);
      return;
    }

    let cancelled = false;
    let silentTimer: ReturnType<typeof setTimeout> | null = null;
    const abortController = new AbortController();

    const runSearch = async () => {
      const offlineHits = await offlineDb.searchOffline(trimmed, category, 20);
      if (cancelled || currentId !== searchRequestId.current) return;
      setResults(offlineHits);

      // Silently query online sources in the background when offline matches are sparse
      if (offlineHits.length < 5 && trimmed.length >= 4) {
        if (offlineHits.length === 0) {
          setSearchingMore(true);
        }

        silentTimer = setTimeout(() => {
          void (async () => {
            try {
              const [silentHits, backendHits] = await Promise.all([
                searchSongsSilentlyOnline(
                  trimmed,
                  category,
                  12,
                  abortController.signal
                ),
                apiBaseUrl.trim()
                  ? searchOnlineSongs(apiBaseUrl, trimmed, category, 10).catch(
                      () => [] as SongSearchResult[]
                    )
                  : Promise.resolve([] as SongSearchResult[]),
              ]);
              if (cancelled || currentId !== searchRequestId.current) return;

              const seenIds = new Set(offlineHits.map((s) => s.id));
              const seenTitles = new Set(
                offlineHits.map((s) => normalizeVietnamese(s.title))
              );
              const extraMatches: SongSearchResult[] = [];

              for (const candidate of [...silentHits, ...backendHits]) {
                const titleKey = normalizeVietnamese(candidate.title);
                if (
                  !titleKey ||
                  seenIds.has(candidate.id) ||
                  seenTitles.has(titleKey)
                ) {
                  continue;
                }
                seenIds.add(candidate.id);
                seenTitles.add(titleKey);
                extraMatches.push(candidate);
                if (offlineHits.length + extraMatches.length >= 16) break;
              }

              if (extraMatches.length > 0) {
                setResults([...offlineHits, ...extraMatches]);
              }
            } catch {
              // Offline mode gracefully ignores network unavailability
            } finally {
              if (!cancelled && currentId === searchRequestId.current) {
                setSearchingMore(false);
              }
            }
          })();
        }, 340);
      } else {
        setSearchingMore(false);
      }
    };

    const debounceMs = Platform.OS === 'web' ? 80 : 60;
    const timer = setTimeout(() => {
      void runSearch();
    }, debounceMs);

    return () => {
      cancelled = true;
      abortController.abort();
      clearTimeout(timer);
      if (silentTimer) clearTimeout(silentTimer);
    };
  }, [query, category, apiBaseUrl]);

  const recordRecentQuery = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (clean.length < 2) return;
      const next = [
        clean,
        ...recentSearches.filter(
          (item) => item.toLowerCase() !== clean.toLowerCase()
        ),
      ].slice(0, 8);
      setRecentSearches(next);
      void saveRecentSearches(next);
    },
    [recentSearches]
  );

  const handleSelectSong = (song: SongSearchResult) => {
    Keyboard.dismiss();
    if (query.trim()) {
      recordRecentQuery(query.trim());
    }
    setSelectedSong(song);
  };

  const handleToggleSaveSong = (song: SongSearchResult) => {
    setSavedSongs((prev) => {
      const exists = prev.some((s) => s.id === song.id);
      const next = exists
        ? prev.filter((s) => s.id !== song.id)
        : [song, ...prev];
      void persistSavedSongs(next);
      return next;
    });
  };

  const handleRemoveSaved = (songId: string) => {
    setSavedSongs((prev) => {
      const next = prev.filter((s) => s.id !== songId);
      void persistSavedSongs(next);
      return next;
    });
  };

  const handleSyncCatalog = async () => {
    setSyncingCatalog(true);
    setCatalogError(null);
    setSyncMessage(null);
    try {
      const result = await syncSongCatalog();
      setIsOnline(true);
      setLastSyncedAt(result.syncedAt);
      await saveLastSyncedAt(result.syncedAt);
      if (result.catalogVersion) {
        setLastCatalogVersion(result.catalogVersion);
        await saveLastGithubCatalogVersion(result.catalogVersion);
      }
      await refreshStatsAndSuggestions(category);
      setSyncMessage(
        result.addedCount > 0
          ? `Cập nhật thành công! Đã thêm ${result.addedCount} bài hát mới (tổng ${result.syncedCount} bài).`
          : `Kho bài hát là mới nhất (${result.syncedCount} bài).`
      );
    } catch (err) {
      void refreshNetworkStatus();
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật kho bài hát. Vui lòng kiểm tra Internet.';
      setCatalogError(msg);
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleUnifiedUpdate = async () => {
    setGithubUpdating(true);
    setGithubUpdateError(null);
    try {
      const result = await updateAppAndCatalogFromGitHub();
      setIsOnline(true);
      setGithubUpdateResult(result);
      setAvailableAppUpdate(result.hasNewAppRelease ? result : null);
      setLastSyncedAt(result.checkedAt);
      await saveLastSyncedAt(result.checkedAt);
      if (result.catalogVersion) {
        setLastCatalogVersion(result.catalogVersion);
        await saveLastGithubCatalogVersion(result.catalogVersion);
      }
      await refreshStatsAndSuggestions(category);
    } catch (err) {
      void refreshNetworkStatus();
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ cập nhật. Vui lòng kiểm tra Internet.';
      setGithubUpdateError(msg);
    } finally {
      setGithubUpdating(false);
    }
  };

  const handleOpenAvailableUpdate = () => {
    if (availableAppUpdate) {
      setGithubUpdateError(null);
      setGithubUpdateResult((prev) =>
        prev && prev.latestAppVersion === availableAppUpdate.latestAppVersion
          ? prev
          : {
              ...availableAppUpdate,
              catalogVersion: lastCatalogVersion,
              syncedCount: stats.total,
              addedCount: 0,
              preservedCuesCount: 0,
            }
      );
    }
    setActiveTab('about');
  };

  const handleDismissUpdateBanner = () => {
    const version = availableAppUpdate?.latestAppVersion;
    if (!version) return;
    setDismissedUpdateVersion(version);
    void saveDismissedUpdateVersion(version);
  };

  const hasPendingAppUpdate = Boolean(
    availableAppUpdate?.hasNewAppRelease && availableAppUpdate.latestAppVersion
  );
  const showUpdateNoticeBanner =
    hasPendingAppUpdate &&
    dismissedUpdateVersion !== availableAppUpdate?.latestAppVersion;

  const trimmedQuery = query.trim();

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <Text style={[styles.appTitle, { color: theme.textPrimary }]}>
          {activeTab === 'about' ? 'Tác giả' : 'vKara'}
        </Text>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => {
              setSyncMessage(null);
              setCatalogError(null);
              void refreshNetworkStatus();
              setSyncModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.offlinePill,
              {
                backgroundColor: theme.surfaceSecondary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isOnline ? theme.success : theme.youtubeRed,
                },
              ]}
            />
            <Text style={[styles.offlineText, { color: theme.textPrimary }]}>
              {isOnline ? 'Online' : 'Offline'} • {stats.total}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSavedModalOpen(true)}
            style={({ pressed }) => [
              styles.bookmarkBtn,
              {
                backgroundColor: theme.surfaceSecondary,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons
              name={savedSongs.length > 0 ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={
                savedSongs.length > 0 ? theme.accent : theme.textPrimary
              }
            />
          </Pressable>
        </View>
      </View>

      {activeTab === 'about' ? (
        <AboutUpdateTab
          theme={theme}
          stats={stats}
          updating={githubUpdating}
          lastResult={githubUpdateResult}
          lastSyncedAt={lastSyncedAt}
          lastCatalogVersion={lastCatalogVersion}
          errorMessage={githubUpdateError}
          onPressUpdate={() => void handleUnifiedUpdate()}
        />
      ) : (
        <>
          {showUpdateNoticeBanner && availableAppUpdate && (
            <View
              style={[
                styles.updateNoticeCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.accent,
                },
              ]}
            >
              <View style={styles.updateNoticeHeader}>
                <Ionicons
                  name="arrow-up-circle"
                  size={20}
                  color={theme.accent}
                />
                <View style={styles.updateNoticeTextWrap}>
                  <Text
                    style={[
                      styles.updateNoticeTitle,
                      { color: theme.textPrimary },
                    ]}
                  >
                    Đã có phiên bản mới v{availableAppUpdate.latestAppVersion}
                  </Text>
                  {!!availableAppUpdate.releaseNotes && (
                    <Text
                      style={[
                        styles.updateNoticeSub,
                        { color: theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {availableAppUpdate.releaseNotes}
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.updateNoticeActions}>
                <Pressable
                  onPress={handleDismissUpdateBanner}
                  style={({ pressed }) => [
                    styles.updateNoticeLaterBtn,
                    {
                      backgroundColor: theme.surfaceSecondary,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.updateNoticeLaterText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Để sau
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleOpenAvailableUpdate}
                  style={({ pressed }) => [
                    styles.updateNoticeNowBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text style={styles.updateNoticeNowText}>Cập nhật ngay</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Prominent Search-First Bar */}
      <View style={styles.searchSection}>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.surface,
              borderColor: theme.isDark ? theme.separator : 'transparent',
            },
          ]}
        >
          <Ionicons
            name="search"
            size={19}
            color={theme.textTertiary}
            style={styles.searchIcon}
          />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            placeholder="Nhập vài chữ trong lời bài hát..."
            placeholderTextColor={theme.textTertiary}
            returnKeyType="search"
            onSubmitEditing={() => {
              if (trimmedQuery) recordRecentQuery(trimmedQuery);
            }}
            autoCorrect={false}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          {query.length > 0 && (
            <Pressable
              onPress={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              hitSlop={10}
              style={styles.clearBtn}
            >
              <Ionicons
                name="close-circle"
                size={19}
                color={theme.textTertiary}
              />
            </Pressable>
          )}
        </View>

        {/* Minimal Horizontal Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = category === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setCategory(opt.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active
                      ? theme.accent
                      : theme.pillBackground,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? '#FFFFFF' : theme.pillText },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Main Content Area */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {trimmedQuery.length > 0 ? (
          <>
            {/* Search Results Card */}
            {results.length > 0 ? (
              <View
                style={[styles.groupedCard, { backgroundColor: theme.surface }]}
              >
                {results.map((song, idx) => (
                  <SongResultRow
                    key={song.id}
                    song={song}
                    query={trimmedQuery}
                    theme={theme}
                    isLast={idx === results.length - 1}
                    isSaved={savedIds.has(song.id)}
                    onPress={handleSelectSong}
                  />
                ))}
              </View>
            ) : !searchingMore ? (
              <View
                style={[
                  styles.emptyStateCard,
                  { backgroundColor: theme.surface },
                ]}
              >
                <Ionicons
                  name="musical-notes-outline"
                  size={34}
                  color={theme.textTertiary}
                />
                <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                  Chưa tìm thấy bài phù hợp
                </Text>
                <Text
                  style={[styles.emptyHint, { color: theme.textSecondary }]}
                >
                  Thử nhập ngắn hơn 3–5 chữ rõ nhất trong điệp khúc, hoặc bấm
                  mục Offline phía trên để cập nhật thêm bài mới.
                </Text>
              </View>
            ) : (
              <View style={styles.onlineStatusRow}>
                <ActivityIndicator size="small" color={theme.accent} />
                <Text
                  style={[
                    styles.onlineStatusText,
                    { color: theme.textSecondary },
                  ]}
                >
                  Đang tìm bài hát phù hợp...
                </Text>
              </View>
            )}
          </>
        ) : (
          <>
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text
                    style={[styles.sectionTitle, { color: theme.textPrimary }]}
                  >
                    Tìm gần đây
                  </Text>
                  <Pressable
                    onPress={() => {
                      setRecentSearches([]);
                      void saveRecentSearches([]);
                    }}
                  >
                    <Text style={[styles.clearLink, { color: theme.accent }]}>
                      Xóa
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.chipsWrap}>
                  {recentSearches.map((term) => (
                    <Pressable
                      key={term}
                      onPress={() => setQuery(term)}
                      style={({ pressed }) => [
                        styles.historyChip,
                        {
                          backgroundColor: theme.pillBackground,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.historyChipText,
                          { color: theme.pillText },
                        ]}
                      >
                        {term}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Quick Karaoke Suggestions */}
            {suggestions.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text
                  style={[styles.sectionTitle, { color: theme.textPrimary }]}
                >
                  Bài hát quen thuộc
                </Text>
                <View
                  style={[
                    styles.groupedCard,
                    { backgroundColor: theme.surface, marginTop: 10 },
                  ]}
                >
                  {suggestions.map((song, idx) => (
                    <SongResultRow
                      key={song.id}
                      song={song}
                      query=""
                      theme={theme}
                      isLast={idx === suggestions.length - 1}
                      isSaved={savedIds.has(song.id)}
                      onPress={handleSelectSong}
                    />
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
        </>
      )}

      {/* Bottom Tab Bar */}
      <View
        style={[
          styles.bottomTabBar,
          {
            backgroundColor: theme.surfaceElevated,
            borderTopColor: theme.separator,
          },
        ]}
      >
        <Pressable
          onPress={() => setActiveTab('search')}
          style={styles.bottomTabBtn}
        >
          <Ionicons
            name={activeTab === 'search' ? 'search' : 'search-outline'}
            size={22}
            color={
              activeTab === 'search' ? theme.accent : theme.textTertiary
            }
          />
          <Text
            style={[
              styles.bottomTabLabel,
              {
                color:
                  activeTab === 'search' ? theme.accent : theme.textTertiary,
              },
            ]}
          >
            Tìm kiếm
          </Text>
        </Pressable>

        <Pressable
          onPress={handleOpenAvailableUpdate}
          style={styles.bottomTabBtn}
        >
          <View style={styles.tabIconWrap}>
            <Ionicons
              name={
                activeTab === 'about'
                  ? 'information-circle'
                  : 'information-circle-outline'
              }
              size={22}
              color={activeTab === 'about' ? theme.accent : theme.textTertiary}
            />
            {hasPendingAppUpdate && (
              <View
                style={[
                  styles.updateBadgeDot,
                  { backgroundColor: theme.youtubeRed },
                ]}
              />
            )}
          </View>
          <Text
            style={[
              styles.bottomTabLabel,
              {
                color:
                  activeTab === 'about' ? theme.accent : theme.textTertiary,
              },
            ]}
          >
            Tác giả &amp; Cập nhật
          </Text>
        </Pressable>
      </View>

      {/* Modals & Sheets */}
      <KaraokeDetailSheet
        song={selectedSong}
        query={trimmedQuery}
        theme={theme}
        isSaved={selectedSong ? savedIds.has(selectedSong.id) : false}
        onClose={() => setSelectedSong(null)}
        onToggleSave={handleToggleSaveSong}
      />

      <SavedSongsModal
        visible={savedModalOpen}
        songs={savedSongs}
        theme={theme}
        onClose={() => setSavedModalOpen(false)}
        onSelectSong={(song) => setSelectedSong(song)}
        onRemoveSong={handleRemoveSaved}
      />

      <SyncSheetModal
        visible={syncModalOpen}
        theme={theme}
        stats={stats}
        isOnline={isOnline}
        lastSyncedAt={lastSyncedAt}
        syncing={syncingCatalog}
        syncMessage={syncMessage}
        syncError={catalogError}
        onClose={() => setSyncModalOpen(false)}
        onTriggerSync={() => void handleSyncCatalog()}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <KaraokeSearchScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
  },
  appTitle: {
    fontSize: 31,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  offlineText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  bookmarkBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  searchBar: {
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16.5,
    paddingVertical: 8,
  },
  clearBtn: {
    marginLeft: 6,
  },
  filterRow: {
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7.5,
    borderRadius: 999,
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 36,
  },
  groupedCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  emptyStateCard: {
    borderRadius: 16,
    paddingVertical: 32,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginTop: 10,
  },
  emptyHint: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  onlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  onlineStatusText: {
    fontSize: 13.5,
  },
  onlineNoteText: {
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 10,
  },
  sectionBlock: {
    marginTop: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  clearLink: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  historyChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  historyChipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  bottomTabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 4 : 8,
  },
  bottomTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  tabIconWrap: {
    position: 'relative',
  },
  updateBadgeDot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  updateNoticeCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  updateNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  updateNoticeTextWrap: {
    flex: 1,
  },
  updateNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  updateNoticeSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  updateNoticeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  updateNoticeLaterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  updateNoticeLaterText: {
    fontSize: 13,
    fontWeight: '600',
  },
  updateNoticeNowBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  updateNoticeNowText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  bottomTabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
