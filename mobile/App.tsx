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
import { FeedbackModal } from './src/components/FeedbackModal';
import { type HistoryMode, HistoryTab } from './src/components/HistoryTab';
import { KaraokeDetailSheet } from './src/components/KaraokeDetailSheet';
import { SavedSongsModal } from './src/components/SavedSongsModal';
import { SongResultRow } from './src/components/SongResultRow';
import { SyncSheetModal } from './src/components/SyncSheetModal';
import { searchOnlineSongs } from './src/services/apiClient';
import { flushPendingFeedback } from './src/services/feedbackService';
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
  clearHistoryByMode,
  loadApiBaseUrl,
  loadDismissedUpdateVersion,
  loadLastGithubCatalogVersion,
  loadLastSyncedAt,
  loadRecentSearches,
  loadSavedSongs,
  loadSongHistory,
  mergeSongHistoryEntry,
  persistSavedSongs,
  persistSongHistory,
  removeHistoryItemFromMode,
  saveDismissedUpdateVersion,
  saveLastGithubCatalogVersion,
  saveLastSyncedAt,
  saveRecentSearches,
  toggleFavoriteHistoryItem,
} from './src/services/preferences';
import { useVoiceSearch } from './src/hooks/useVoiceSearch';
import { searchSongsSilentlyOnline } from './src/services/silentOnlineSearch';
import { DARK_THEME, LIGHT_THEME } from './src/theme/colors';
import type {
  FilterCategory,
  OfflineCatalogStats,
  SongHistoryItem,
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
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);

  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'search' | 'history' | 'about'>(
    'search'
  );
  const [songHistory, setSongHistory] = useState<SongHistoryItem[]>([]);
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
  const lastNetworkProbeRef = useRef(0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const savedIds = useMemo(
    () => new Set(savedSongs.map((s) => s.id)),
    [savedSongs]
  );

  const refreshNetworkStatus = useCallback(async () => {
    lastNetworkProbeRef.current = Date.now();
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
      const [
        recent,
        saved,
        historyItems,
        url,
        syncedAt,
        ghCatVer,
        dismissedVer,
        connected,
      ] = await Promise.all([
        loadRecentSearches(),
        loadSavedSongs(),
        loadSongHistory(),
        loadApiBaseUrl(),
        loadLastSyncedAt(),
        loadLastGithubCatalogVersion(),
        loadDismissedUpdateVersion(),
        checkInternetConnectivity(),
      ]);
      if (!mounted) return;
      setRecentSearches(recent);
      setSavedSongs(saved);
      setSongHistory(historyItems);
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
    if (isOnline) {
      void flushPendingFeedback();
    }
  }, [isOnline]);

  useEffect(() => {
    void offlineDb
      .getPopularSuggestions(category, 6)
      .then((popular) => setSuggestions(popular));
  }, [category]);

  const handleVoiceTranscript = useCallback((text: string, isFinal: boolean) => {
    setQuery(text);
    if (isFinal && text.trim().length >= 2) {
      const clean = text.trim();
      setRecentSearches((prev) => {
        const next = [
          clean,
          ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
        ].slice(0, 8);
        void saveRecentSearches(next);
        return next;
      });
    }
  }, []);

  const voiceSearch = useVoiceSearch({
    onTranscript: handleVoiceTranscript,
  });

  useEffect(() => {
    if (activeTab !== 'search' && voiceSearch.isListening) {
      voiceSearch.stopVoiceSearch();
    }
  }, [activeTab, voiceSearch]);

  // Online-first precision search when connected, seamless offline fallback when disconnected
  useEffect(() => {
    const trimmed = query.trim();
    const currentId = ++searchRequestId.current;

    if (!trimmed) {
      setResults([]);
      setSearchingMore(false);
      return;
    }

    let cancelled = false;
    let onlineTimer: ReturnType<typeof setTimeout> | null = null;
    const abortController = new AbortController();

    const runSearch = async () => {
      const offlineHits = await offlineDb.searchOffline(trimmed, category, 20);
      if (cancelled || currentId !== searchRequestId.current) return;

      const strongOfflineHits = offlineHits.filter((s) => s.score >= 100);
      const exactOfflineLyricHits = offlineHits.filter(
        (s) => s.matchSource === 'lyrics' && s.score >= 105
      );

      // When online and query has >= 3 chars, ALWAYS prioritize online search first
      if (isOnline && trimmed.length >= 3) {
        if (strongOfflineHits.length > 0) {
          setResults(strongOfflineHits);
        } else {
          setResults([]);
          setSearchingMore(true);
        }

        const onlineDelayMs = voiceSearch.isListening ? 620 : 220;
        onlineTimer = setTimeout(() => {
          void (async () => {
            try {
              const [onlineHits, backendHits] = await Promise.all([
                searchSongsSilentlyOnline(
                  trimmed,
                  category,
                  8,
                  abortController.signal
                ),
                apiBaseUrl.trim()
                  ? searchOnlineSongs(apiBaseUrl, trimmed, category, 6).catch(
                      () => [] as SongSearchResult[]
                    )
                  : Promise.resolve([] as SongSearchResult[]),
              ]);
              if (cancelled || currentId !== searchRequestId.current) return;

              const offlineByTitle = new Map<string, SongSearchResult>();
              for (const off of offlineHits) {
                const key = normalizeVietnamese(off.title);
                if (key && !offlineByTitle.has(key)) {
                  offlineByTitle.set(key, off);
                }
              }

              // If a top YouTube result omitted singer name, enrich from matching offline song if present
              const primaryOnline = [...onlineHits, ...backendHits].map(
                (item) => {
                  if (item.artists[0] === 'Nhiều ca sĩ') {
                    const matchedOff = offlineByTitle.get(
                      normalizeVietnamese(item.title)
                    );
                    if (
                      matchedOff &&
                      matchedOff.artists[0] &&
                      matchedOff.artists[0] !== 'Chưa rõ ca sĩ'
                    ) {
                      return { ...item, artists: matchedOff.artists };
                    }
                  }
                  return item;
                }
              );

              if (primaryOnline.length === 0) {
                setResults(offlineHits.slice(0, 10));
                return;
              }

              // Rank priority: YouTube-first popular main songs -> exact offline lyric matches -> strong offline title/artist matches (max 10 crisp results)
              const merged: SongSearchResult[] = [];
              const seenIds = new Set<string>();
              const seenTitles = new Set<string>();

              const pushUnique = (list: SongSearchResult[], maxTotal: number) => {
                for (const item of list) {
                  if (merged.length >= maxTotal) break;
                  const titleKey = normalizeVietnamese(item.title);
                  if (
                    !titleKey ||
                    seenIds.has(item.id) ||
                    seenTitles.has(titleKey)
                  ) {
                    continue;
                  }
                  seenIds.add(item.id);
                  seenTitles.add(titleKey);
                  merged.push(item);
                }
              };

              // Put YouTube-first popular main songs right at the top
              pushUnique(primaryOnline, 8);
              pushUnique(exactOfflineLyricHits, 10);
              if (merged.length < 6) {
                pushUnique(strongOfflineHits, 10);
              }

              setResults(merged);
            } catch {
              if (!cancelled && currentId === searchRequestId.current) {
                setResults(offlineHits.slice(0, 10));
              }
            } finally {
              if (!cancelled && currentId === searchRequestId.current) {
                setSearchingMore(false);
              }
            }
          })();
        }, onlineDelayMs);
      } else {
        setSearchingMore(false);
        setResults(offlineHits);
        if (
          !isOnline &&
          trimmed.length >= 3 &&
          Date.now() - lastNetworkProbeRef.current > 4000
        ) {
          void refreshNetworkStatus();
        }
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
      if (onlineTimer) clearTimeout(onlineTimer);
    };
  }, [
    query,
    category,
    apiBaseUrl,
    isOnline,
    refreshNetworkStatus,
    voiceSearch.isListening,
  ]);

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

  const recordSongHabit = useCallback(
    (song: SongSearchResult, action: 'view' | 'sing', searchTerm = '') => {
      setSongHistory((prev) => {
        const next = mergeSongHistoryEntry(prev, song, action, searchTerm);
        void persistSongHistory(next);
        return next;
      });

      // Silently cache viewed/sung songs & lyric cues offline for instant no-internet lookup
      void offlineDb
        .saveLearnedSongOffline(song, searchTerm)
        .then((addedNew) => {
          if (addedNew) {
            void refreshStatsAndSuggestions(category);
          }
        })
        .catch(() => {
          // Silent background caching never interrupts user flow
        });
    },
    [category, refreshStatsAndSuggestions]
  );

  const handleSelectSong = (song: SongSearchResult) => {
    Keyboard.dismiss();
    const cleanQuery = query.trim();
    if (cleanQuery) {
      recordRecentQuery(cleanQuery);
    }
    recordSongHabit(song, 'view', cleanQuery);
    setSelectedSong(song);
  };

  const handleSingSong = (song: SongSearchResult) => {
    recordSongHabit(song, 'sing', query.trim());
  };

  const handleToggleFavoriteHistory = (id: string) => {
    setSongHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      const next = toggleFavoriteHistoryItem(prev, id);
      void persistSongHistory(next);
      if (target && !target.isFavorite) {
        // Ensure hearted songs are cached offline for instant access
        void offlineDb
          .saveLearnedSongOffline(target.song, target.lastQuery)
          .catch(() => {});
      }
      return next;
    });
  };

  const handleRemoveHistoryItem = (id: string, mode: HistoryMode) => {
    setSongHistory((prev) => {
      const next = removeHistoryItemFromMode(prev, id, mode);
      void persistSongHistory(next);
      return next;
    });
  };

  const handleClearSongHistory = (mode: HistoryMode) => {
    setSongHistory((prev) => {
      const next = clearHistoryByMode(prev, mode);
      void persistSongHistory(next);
      return next;
    });
  };

  // Blend the user's hearted & recently sung/viewed songs into "Bài hát quen thuộc"
  const familiarSuggestions = useMemo(() => {
    const habitSongs = [...songHistory]
      .filter((item) => category === 'all' || item.song.category === category)
      .sort((a, b) => {
        const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
        if (favDiff !== 0) return favDiff;
        const scoreA = a.singCount * 3 + a.viewCount;
        const scoreB = b.singCount * 3 + b.viewCount;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.lastViewedAt.localeCompare(a.lastViewedAt);
      })
      .map((item) => item.song);

    const merged: SongSearchResult[] = [];
    const seenTitles = new Set<string>();
    for (const s of [...habitSongs, ...suggestions]) {
      const key = normalizeVietnamese(s.title);
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      merged.push(s);
      if (merged.length >= 6) break;
    }
    return merged;
  }, [songHistory, suggestions, category]);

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

  const handleSilentCatalogSync = async () => {
    try {
      const synced = await syncSongCatalog();
      setIsOnline(true);
      setLastSyncedAt(synced.syncedAt);
      await saveLastSyncedAt(synced.syncedAt);
      if (synced.catalogVersion) {
        setLastCatalogVersion(synced.catalogVersion);
        await saveLastGithubCatalogVersion(synced.catalogVersion);
      }
      await refreshStatsAndSuggestions(category);
    } catch {
      // Ignore silent catalog sync error while app APK update proceeds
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
          {activeTab === 'about'
            ? 'Tác giả'
            : activeTab === 'history'
            ? 'Lịch sử'
            : 'vKara'}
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
          onSilentSyncCatalog={() => void handleSilentCatalogSync()}
          onOpenFeedback={() => setFeedbackModalOpen(true)}
        />
      ) : activeTab === 'history' ? (
        <HistoryTab
          theme={theme}
          history={songHistory}
          savedIds={savedIds}
          onSelectSong={handleSelectSong}
          onToggleFavorite={handleToggleFavoriteHistory}
          onRemoveItem={handleRemoveHistoryItem}
          onClearMode={handleClearSongHistory}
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
              borderColor: voiceSearch.isListening
                ? theme.youtubeRed
                : theme.isDark
                ? theme.separator
                : 'transparent',
              borderWidth: voiceSearch.isListening
                ? 1.5
                : StyleSheet.hairlineWidth,
            },
          ]}
        >
          <Ionicons
            name="search"
            size={19}
            color={voiceSearch.isListening ? theme.youtubeRed : theme.textTertiary}
            style={styles.searchIcon}
          />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={(text) => {
              if (voiceSearch.isListening) {
                voiceSearch.stopVoiceSearch();
              }
              if (voiceSearch.voiceError) {
                voiceSearch.clearVoiceFeedback();
              }
              setQuery(text);
            }}
            placeholder={
              voiceSearch.isListening
                ? 'Đang nghe... Hãy đọc tên bài hoặc lời hát'
                : 'Nhập vài chữ hoặc bấm mic để đọc...'
            }
            placeholderTextColor={
              voiceSearch.isListening ? theme.youtubeRed : theme.textTertiary
            }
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
                if (voiceSearch.isListening) {
                  voiceSearch.stopVoiceSearch();
                }
                setQuery('');
                inputRef.current?.focus();
              }}
              hitSlop={10}
              style={styles.clearBtn}
              accessibilityLabel="Xóa từ khóa"
            >
              <Ionicons
                name="close-circle"
                size={19}
                color={theme.textTertiary}
              />
            </Pressable>
          )}
          <Pressable
            onPress={() => {
              inputRef.current?.blur();
              void voiceSearch.toggleVoiceSearch();
            }}
            hitSlop={8}
            accessibilityLabel={
              voiceSearch.isListening
                ? 'Dừng tìm kiếm bằng giọng nói'
                : 'Tìm kiếm bằng giọng nói'
            }
            style={({ pressed }) => [
              styles.micBtn,
              {
                backgroundColor: voiceSearch.isListening
                  ? theme.youtubeRed
                  : theme.surfaceSecondary,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Ionicons
              name={voiceSearch.isListening ? 'stop' : 'mic'}
              size={voiceSearch.isListening ? 14 : 17}
              color={voiceSearch.isListening ? '#FFFFFF' : theme.accent}
            />
          </Pressable>
        </View>

        {(voiceSearch.isListening || !!voiceSearch.voiceError) && (
          <View
            style={[
              styles.voiceBanner,
              {
                backgroundColor: voiceSearch.isListening
                  ? theme.isDark
                    ? 'rgba(255, 69, 58, 0.14)'
                    : 'rgba(255, 59, 48, 0.08)'
                  : theme.surfaceSecondary,
              },
            ]}
          >
            <View style={styles.voiceBannerLeft}>
              <View
                style={[
                  styles.voiceDot,
                  {
                    backgroundColor: voiceSearch.isListening
                      ? theme.youtubeRed
                      : theme.textTertiary,
                  },
                ]}
              />
              <Text
                style={[
                  styles.voiceBannerText,
                  {
                    color: voiceSearch.isListening
                      ? theme.youtubeRed
                      : theme.textSecondary,
                  },
                ]}
                numberOfLines={2}
              >
                {voiceSearch.isListening
                  ? voiceSearch.voiceHint ||
                    'Đang nghe... Hãy đọc tên bài hát hoặc câu hát'
                  : voiceSearch.voiceError}
              </Text>
            </View>
            {voiceSearch.isListening ? (
              <Pressable
                onPress={voiceSearch.stopVoiceSearch}
                hitSlop={8}
              >
                <Text
                  style={[
                    styles.voiceActionText,
                    { color: theme.youtubeRed },
                  ]}
                >
                  Dừng
                </Text>
              </Pressable>
            ) : voiceSearch.canOpenSettings ? (
              <Pressable
                onPress={voiceSearch.openAppSettings}
                hitSlop={8}
              >
                <Text
                  style={[
                    styles.voiceActionText,
                    { color: theme.accent },
                  ]}
                >
                  Cài đặt
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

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
            {familiarSuggestions.length > 0 && (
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
                  {familiarSuggestions.map((song, idx) => (
                    <SongResultRow
                      key={song.id}
                      song={song}
                      query=""
                      theme={theme}
                      isLast={idx === familiarSuggestions.length - 1}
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
          onPress={() => setActiveTab('history')}
          style={styles.bottomTabBtn}
        >
          <Ionicons
            name={activeTab === 'history' ? 'time' : 'time-outline'}
            size={22}
            color={
              activeTab === 'history' ? theme.accent : theme.textTertiary
            }
          />
          <Text
            style={[
              styles.bottomTabLabel,
              {
                color:
                  activeTab === 'history' ? theme.accent : theme.textTertiary,
              },
            ]}
          >
            Lịch sử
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
        onSingSong={handleSingSong}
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

      <FeedbackModal
        visible={feedbackModalOpen}
        theme={theme}
        isOnline={isOnline}
        onClose={() => setFeedbackModalOpen(false)}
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
  micBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  voiceBanner: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  voiceBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  voiceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  voiceBannerText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  voiceActionText: {
    fontSize: 13,
    fontWeight: '700',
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
