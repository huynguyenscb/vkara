import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Keyboard,
  Linking,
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
import { FlagIcon } from './src/components/FlagIcon';
import { type HistoryMode, HistoryTab } from './src/components/HistoryTab';
import { KaraokeDetailSheet } from './src/components/KaraokeDetailSheet';
import {
  KaraokePlayerModal,
  type KaraokeQueueItem,
} from './src/components/KaraokePlayerModal';
import { OnboardingOverlay } from './src/components/OnboardingOverlay';
import { SongResultRow } from './src/components/SongResultRow';
import { SplashIntroOverlay } from './src/components/SplashIntroOverlay';
import { Top100ChartView } from './src/components/Top100ChartView';
import {
  type AppLanguage,
  formatDisplayText,
  getTranslations,
} from './src/i18n/translations';
import { searchOnlineSongs } from './src/services/apiClient';
import { contributeSongToSharedCatalog } from './src/services/catalogContributor';
import { flushPendingFeedback } from './src/services/feedbackService';
import {
  type AppReleaseCheckResult,
  checkAppReleaseUpdate,
  type GitHubUpdateResult,
  syncSongCatalog,
  syncSongCatalogIfNewer,
  updateAppAndCatalogFromGitHub,
} from './src/services/githubUpdater';
import { checkInternetConnectivity } from './src/services/networkStatus';
import { offlineDb } from './src/services/offlineDb';
import {
  clearHistoryByMode,
  getSongIdentityKey,
  type KaraokeToneId,
  loadApiBaseUrl,
  detectDefaultAppLanguage,
  loadAppLanguage,
  loadDismissedUpdateVersion,
  loadLastGithubCatalogVersion,
  loadLastSyncedAt,
  loadOnboardingSeen,
  loadRecentSearches,
  loadSavedSongs,
  loadSongHistory,
  loadThemePreference,
  mergeSongHistoryEntry,
  migrateLegacySavedSongsIntoHistory,
  persistSongHistory,
  removeHistoryItemFromMode,
  saveAppLanguage,
  saveDismissedUpdateVersion,
  saveLastGithubCatalogVersion,
  saveLastSyncedAt,
  saveOnboardingSeen,
  saveRecentSearches,
  saveThemePreference,
  type ThemePreference,
  toggleFavoriteHistoryItem,
  toggleSavedSongInHistory,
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

const APP_ICON = require('./assets/icon.png');

const FILTER_OPTIONS: { key: FilterCategory; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'vn', label: 'Nhạc Việt' },
  { key: 'foreign_vn', label: 'Nhạc ngoại lời Việt' },
];

const THEME_RIBBON_OPTIONS: {
  key: ThemePreference;
  icon: 'phone-portrait-outline' | 'sunny-outline' | 'moon-outline';
}[] = [
  { key: 'system', icon: 'phone-portrait-outline' },
  { key: 'light', icon: 'sunny-outline' },
  { key: 'dark', icon: 'moon-outline' },
];

const FAMILIAR_PAGE_SIZE = 20;
const FAMILIAR_MAX_PAGES = 6;
const FAMILIAR_MAX_ITEMS = FAMILIAR_PAGE_SIZE * FAMILIAR_MAX_PAGES;

type PaginationItem = number | 'ellipsis-left' | 'ellipsis-right';

function getPaginationItems(
  currentPage: number,
  totalPages: number
): PaginationItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, 'ellipsis-right', totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [
      1,
      'ellipsis-left',
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [
    1,
    'ellipsis-left',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    'ellipsis-right',
    totalPages,
  ];
}

const APP_VI_COLLATOR =
  typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
    ? new Intl.Collator('vi', { sensitivity: 'base', numeric: true })
    : null;

const APP_VI_COLLATOR_EXACT =
  typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
    ? new Intl.Collator('vi')
    : null;

function compareVietnameseTitles(a: string, b: string): number {
  const ta = a.trim();
  const tb = b.trim();
  if (APP_VI_COLLATOR) {
    const cmp = APP_VI_COLLATOR.compare(ta, tb);
    if (cmp !== 0) return cmp;
    return APP_VI_COLLATOR_EXACT
      ? APP_VI_COLLATOR_EXACT.compare(ta, tb)
      : ta < tb
      ? -1
      : ta > tb
      ? 1
      : 0;
  }
  const na = normalizeVietnamese(ta);
  const nb = normalizeVietnamese(tb);
  return na < nb ? -1 : na > nb ? 1 : 0;
}

function KaraokeSearchScreen() {
  const colorScheme = useColorScheme();
  const [themePreference, setThemePreference] =
    useState<ThemePreference>('dark');
  const isDarkTheme =
    themePreference === 'dark' ||
    (themePreference === 'system' && colorScheme === 'dark');
  const theme = isDarkTheme ? DARK_THEME : LIGHT_THEME;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FilterCategory>('all');
  const [showTop100, setShowTop100] = useState(false);
  const [language, setLanguage] = useState<AppLanguage>(() =>
    detectDefaultAppLanguage()
  );
  const t = useMemo(() => getTranslations(language), [language]);
  const [familiarPage, setFamiliarPage] = useState(1);
  const [results, setResults] = useState<SongSearchResult[]>([]);
  const [suggestions, setSuggestions] = useState<SongSearchResult[]>(() =>
    offlineDb.getInitialSeedSuggestions('all', FAMILIAR_MAX_ITEMS)
  );
  const [todayPicks, setTodayPicks] = useState<SongSearchResult[]>([]);
  const [showTodayPicks, setShowTodayPicks] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [stats, setStats] = useState<OfflineCatalogStats>({
    total: 0,
    vn: 0,
    foreign_vn: 0,
    latestUpdatedAt: null,
  });

  const [isOnline, setIsOnline] = useState(false);
  const [searchingMore, setSearchingMore] = useState(false);
  const [selectedSong, setSelectedSong] = useState<SongSearchResult | null>(null);
  const [playerSession, setPlayerSession] = useState<{
    song: SongSearchResult;
    tone: KaraokeToneId;
  } | null>(null);
  const [karaokeQueue, setKaraokeQueue] = useState<KaraokeQueueItem[]>([]);
  const playerLaunchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);

  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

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
  const [showSplashIntro, setShowSplashIntro] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const handleSplashFinish = useCallback(() => {
    setShowSplashIntro(false);
  }, []);

  const handleFinishOnboarding = useCallback(() => {
    setShowOnboarding(false);
    void saveOnboardingSeen(true);
  }, []);

  const handleChangeThemePreference = useCallback((mode: ThemePreference) => {
    setThemePreference(mode);
    void saveThemePreference(mode);
  }, []);

  const handleToggleLanguage = useCallback(() => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setLanguage((prev) => {
      const next: AppLanguage = prev === 'vi' ? 'en' : 'vi';
      void saveAppLanguage(next);
      return next;
    });
  }, []);

  const searchRequestId = useRef(0);
  const lastNetworkProbeRef = useRef(0);
  const didMountCategoryRef = useRef(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const mainScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const savedLibraryIndex = useMemo(() => {
    const ids = new Set<string>();
    const keys = new Set<string>();
    for (const item of songHistory) {
      if (!item.isFavorite) continue;
      ids.add(item.id);
      ids.add(item.song.id);
      keys.add(getSongIdentityKey(item.song));
    }
    return { ids, keys };
  }, [songHistory]);

  const isSongSavedInLibrary = useCallback(
    (song: SongSearchResult | null): boolean => {
      if (!song) return false;
      return (
        savedLibraryIndex.ids.has(song.id) ||
        savedLibraryIndex.keys.has(getSongIdentityKey(song))
      );
    },
    [savedLibraryIndex]
  );

  const refreshNetworkStatus = useCallback(async () => {
    lastNetworkProbeRef.current = Date.now();
    const connected = await checkInternetConnectivity();
    setIsOnline(connected);
    return connected;
  }, []);

  const refreshStatsAndSuggestions = useCallback(
    async (cat: FilterCategory) => {
      const [nextStats, catalogSongs] = await Promise.all([
        offlineDb.getStats(),
        offlineDb.getCatalogSongs(cat, FAMILIAR_MAX_ITEMS),
      ]);
      setStats(nextStats);
      setSuggestions(catalogSongs);
    },
    []
  );

  // Load saved light/dark/system preference, language & first-launch onboarding flag while splash plays
  useEffect(() => {
    let active = true;
    void loadThemePreference().then((savedMode) => {
      if (active) setThemePreference(savedMode);
    });
    void loadAppLanguage().then((savedLang) => {
      if (active) setLanguage(savedLang);
    });
    void loadOnboardingSeen().then((seen) => {
      if (active && !seen) setShowOnboarding(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let netTimer: ReturnType<typeof setTimeout> | null = null;

    // 1. Wait briefly for intro entrance, then load SQLite in parallel while splash finishes
    const localTimer = setTimeout(() => {
      void (async () => {
        await offlineDb.init();
        const [
          recent,
          legacySaved,
          historyItems,
          url,
          syncedAt,
          ghCatVer,
          dismissedVer,
        ] = await Promise.all([
          loadRecentSearches(),
          loadSavedSongs(),
          loadSongHistory(),
          loadApiBaseUrl(),
          loadLastSyncedAt(),
          loadLastGithubCatalogVersion(),
          loadDismissedUpdateVersion(),
        ]);
        if (!mounted) return;
        const { merged: unifiedHistory, changed } =
          migrateLegacySavedSongsIntoHistory(historyItems, legacySaved);
        if (changed) {
          void persistSongHistory(unifiedHistory);
        }
        setRecentSearches(recent);
        setSongHistory(unifiedHistory);
        setApiBaseUrl(url);
        setLastSyncedAt(syncedAt);
        setLastCatalogVersion(ghCatVer);
        setDismissedUpdateVersion(dismissedVer);
        await refreshStatsAndSuggestions('all');
      })();
    }, 380);

    // 2. Check connectivity & app updates promptly, then defer heavy 24h catalog auto-sync
    let catalogSyncTimer: ReturnType<typeof setTimeout> | null = null;
    netTimer = setTimeout(() => {
      void (async () => {
        const connected = await checkInternetConnectivity();
        if (!mounted) return;
        setIsOnline(connected);
        if (!connected) return;

        // Check app release update (non-blocking)
        try {
          const release = await checkAppReleaseUpdate();
          if (!mounted) return;
          if (release.hasNewAppRelease && release.latestAppVersion) {
            setAvailableAppUpdate(release);
          }
        } catch {
          // Ignore silent startup check failures
        }

        // Defer silent 24h catalog auto-sync until user is already smoothly interacting
        catalogSyncTimer = setTimeout(() => {
          void (async () => {
            try {
              const [storedSyncedAt, storedCatVer] = await Promise.all([
                loadLastSyncedAt(),
                loadLastGithubCatalogVersion(),
              ]);
              if (!mounted) return;
              const lastSyncMs = storedSyncedAt
                ? Date.parse(storedSyncedAt)
                : NaN;
              const isStale =
                !Number.isFinite(lastSyncMs) ||
                Date.now() - lastSyncMs >= AUTO_CATALOG_SYNC_INTERVAL_MS;
              if (!isStale) return;

              const syncCheck = await syncSongCatalogIfNewer(storedCatVer);
              if (!mounted) return;
              setLastSyncedAt(syncCheck.checkedAt);
              await saveLastSyncedAt(syncCheck.checkedAt);
              if (syncCheck.catalogVersion) {
                setLastCatalogVersion(syncCheck.catalogVersion);
                await saveLastGithubCatalogVersion(syncCheck.catalogVersion);
              }
              if (syncCheck.updated) {
                await refreshStatsAndSuggestions('all');
              }
            } catch {
              // Ignore silent background catalog sync failures
            }
          })();
        }, 2800);
      })();
    }, 900);

    return () => {
      mounted = false;
      clearTimeout(localTimer);
      if (netTimer) clearTimeout(netTimer);
      if (catalogSyncTimer) clearTimeout(catalogSyncTimer);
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
    if (!didMountCategoryRef.current) {
      didMountCategoryRef.current = true;
      return;
    }
    setFamiliarPage(1);
    void offlineDb
      .getCatalogSongs(category, FAMILIAR_MAX_ITEMS)
      .then((catalogSongs) => setSuggestions(catalogSongs));
    if (showTodayPicks) {
      void offlineDb
        .getRandomCatalogSongs(category, 5)
        .then((picks) => setTodayPicks(picks));
    }
  }, [category, showTodayPicks]);

  const handleShuffleTodayPicks = useCallback(() => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const prevIds = new Set(todayPicks.map((s) => s.id));
    setShowTodayPicks(true);
    void offlineDb
      .getRandomCatalogSongs(category, 5, prevIds)
      .then((picks) => setTodayPicks(picks));
  }, [category, todayPicks]);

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
    language,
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
      const offlineHits = await offlineDb.searchOffline(trimmed, category, 30);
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
        }
        setSearchingMore(true);

        const onlineDelayMs = voiceSearch.isListening ? 620 : 220;
        onlineTimer = setTimeout(() => {
          void (async () => {
            try {
              const [onlineHits, backendHits] = await Promise.all([
                searchSongsSilentlyOnline(
                  trimmed,
                  category,
                  40,
                  abortController.signal
                ),
                apiBaseUrl.trim()
                  ? searchOnlineSongs(apiBaseUrl, trimmed, category, 15).catch(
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

              // Enrich online results from our curated offline catalog when artist or verified lyric snippet is missing
              const primaryOnline = [...onlineHits, ...backendHits].map(
                (item) => {
                  const matchedOff = offlineByTitle.get(
                    normalizeVietnamese(item.title)
                  );
                  if (!matchedOff) return item;

                  const nextArtists =
                    item.artists[0] === 'Nhiều ca sĩ' &&
                    matchedOff.artists[0] &&
                    matchedOff.artists[0] !== 'Chưa rõ ca sĩ'
                      ? matchedOff.artists
                      : item.artists;
                  const nextSnippet =
                    item.matchedSnippet ||
                    (matchedOff.matchSource === 'lyrics' &&
                    matchedOff.score >= 100
                      ? matchedOff.matchedSnippet
                      : '');

                  if (
                    nextArtists !== item.artists ||
                    nextSnippet !== item.matchedSnippet
                  ) {
                    return {
                      ...item,
                      artists: nextArtists,
                      matchedSnippet: nextSnippet,
                    };
                  }
                  return item;
                }
              );

              if (primaryOnline.length === 0) {
                setResults(offlineHits.slice(0, 20));
                return;
              }

              // Rank priority: verified online main songs (up to 35 for artist/catalog queries) ->
              // exact offline lyric matches -> strong offline title/artist matches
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

              pushUnique(primaryOnline, 40);
              pushUnique(exactOfflineLyricHits, 40);
              const isShortArtistOrTitleQuery =
                trimmed.split(/\s+/).filter(Boolean).length <= 4;
              if (merged.length < 5 || isShortArtistOrTitleQuery) {
                pushUnique(strongOfflineHits, isShortArtistOrTitleQuery ? 40 : 12);
              }

              setResults(merged);
            } catch {
              if (!cancelled && currentId === searchRequestId.current) {
                setResults(offlineHits.slice(0, 20));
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
    void contributeSongToSharedCatalog(song, isOnline);
    setSelectedSong(song);
  };

  const handleSingSong = (song: SongSearchResult) => {
    recordSongHabit(song, 'sing', query.trim());
  };

  const handleOpenInAppPlayer = useCallback(
    (song: SongSearchResult, tone: KaraokeToneId) => {
      if (playerLaunchTimerRef.current) {
        clearTimeout(playerLaunchTimerRef.current);
        playerLaunchTimerRef.current = null;
      }
      setSelectedSong(null);
      // On iOS, allow KaraokeDetailSheet modal dismissal to finish before presenting the full-screen player
      playerLaunchTimerRef.current = setTimeout(
        () => {
          setPlayerSession({ song, tone });
          playerLaunchTimerRef.current = null;
        },
        Platform.OS === 'ios' ? 280 : 35
      );
    },
    []
  );

  const handleAddToQueue = useCallback(
    (song: SongSearchResult, tone: KaraokeToneId) => {
      setKaraokeQueue((prev) => {
        const key = getSongIdentityKey(song);
        if (prev.some((item) => getSongIdentityKey(item.song) === key)) {
          return prev;
        }
        return [
          ...prev,
          {
            queueId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            song,
            tone,
          },
        ];
      });
    },
    []
  );

  const handleRemoveFromQueue = useCallback((queueId: string) => {
    setKaraokeQueue((prev) => prev.filter((item) => item.queueId !== queueId));
  }, []);

  const handleMoveQueueItemToTop = useCallback((queueId: string) => {
    setKaraokeQueue((prev) => {
      const idx = prev.findIndex((item) => item.queueId === queueId);
      if (idx <= 0) return prev;
      const target = { ...prev[idx], prioritized: true };
      return [target, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  }, []);

  const handleSelectQueueItem = useCallback((item: KaraokeQueueItem) => {
    setPlayerSession({ song: item.song, tone: item.tone });
  }, []);

  const handlePlayNextInQueue = useCallback(() => {
    if (karaokeQueue.length === 0) return;
    const currentKey = playerSession
      ? getSongIdentityKey(playerSession.song)
      : null;
    const currentIdx = currentKey
      ? karaokeQueue.findIndex(
          (item) => getSongIdentityKey(item.song) === currentKey
        )
      : -1;

    // Automatically remove the finished song from the queue
    const remaining =
      currentIdx >= 0
        ? karaokeQueue.filter((_, idx) => idx !== currentIdx)
        : karaokeQueue;

    if (currentIdx >= 0) {
      setKaraokeQueue(remaining);
    }

    const nextItem = remaining.some((item) => item.prioritized)
      ? remaining.find((item) => item.prioritized)
      : currentIdx >= 0
      ? remaining[currentIdx] ?? remaining[0]
      : remaining[0];
    if (nextItem) {
      setPlayerSession({ song: nextItem.song, tone: nextItem.tone });
    }
  }, [karaokeQueue, playerSession]);

  useEffect(() => {
    return () => {
      if (playerLaunchTimerRef.current) {
        clearTimeout(playerLaunchTimerRef.current);
      }
    };
  }, []);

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

  // Show a fast, curated A–Z subset (up to 6 pages × 20 = 120 songs) while keeping the full catalog searchable
  const familiarSuggestions = useMemo(() => {
    const historyMatches = songHistory
      .filter((item) => category === 'all' || item.song.category === category)
      .map((item) => item.song);

    if (historyMatches.length === 0) {
      return suggestions.slice(0, FAMILIAR_MAX_ITEMS);
    }

    const merged: SongSearchResult[] = [];
    const seenTitles = new Set<string>();
    for (const s of [...historyMatches, ...suggestions]) {
      const key = normalizeVietnamese(s.title);
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      merged.push(s);
      if (merged.length >= FAMILIAR_MAX_ITEMS) break;
    }

    merged.sort((a, b) => compareVietnameseTitles(a.title, b.title));
    return merged;
  }, [songHistory, suggestions, category]);

  const totalFamiliarPages = Math.max(
    1,
    Math.ceil(familiarSuggestions.length / FAMILIAR_PAGE_SIZE)
  );
  const safeFamiliarPage = Math.min(familiarPage, totalFamiliarPages);

  const pagedFamiliarSongs = useMemo(() => {
    const start = (safeFamiliarPage - 1) * FAMILIAR_PAGE_SIZE;
    return familiarSuggestions.slice(start, start + FAMILIAR_PAGE_SIZE);
  }, [familiarSuggestions, safeFamiliarPage]);

  const familiarPaginationItems = useMemo(
    () => getPaginationItems(safeFamiliarPage, totalFamiliarPages),
    [safeFamiliarPage, totalFamiliarPages]
  );

  const handleSelectFamiliarPage = useCallback((nextPage: number) => {
    setFamiliarPage(nextPage);
    mainScrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const handleToggleSaveSong = (song: SongSearchResult) => {
    setSongHistory((prev) => {
      const { next, isNowSaved } = toggleSavedSongInHistory(prev, song);
      void persistSongHistory(next);
      if (isNowSaved) {
        // Ensure songs saved to Tủ bài are cached offline for instant no-internet access
        void offlineDb
          .saveLearnedSongOffline(song, query.trim())
          .catch(() => {});
      }
      return next;
    });
  };

  const handleUnifiedUpdate = async () => {
    setGithubUpdating(true);
    setGithubUpdateError(null);
    try {
      const result = await updateAppAndCatalogFromGitHub();
      setIsOnline(true);
      setGithubUpdateResult(result);
      if (Platform.OS !== 'ios') {
        setAvailableAppUpdate(result.hasNewAppRelease ? result : null);
      }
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
          : t.updateServerErrorFallback;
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

  const handleOpenAboutTab = () => {
    if (Platform.OS !== 'ios' && availableAppUpdate) {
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

  const handlePressUpdateBannerNow = () => {
    if (Platform.OS === 'ios') {
      if (availableAppUpdate?.releaseUrl) {
        void Linking.openURL(availableAppUpdate.releaseUrl);
      }
      return;
    }
    handleOpenAboutTab();
  };

  const handleDismissUpdateBanner = () => {
    const version = availableAppUpdate?.latestAppVersion;
    if (!version) return;
    setDismissedUpdateVersion(version);
    void saveDismissedUpdateVersion(version);
  };

  const hasPendingAppUpdate = Boolean(
    availableAppUpdate?.hasNewAppRelease &&
      availableAppUpdate.latestAppVersion &&
      (Platform.OS !== 'ios' || Boolean(availableAppUpdate.releaseUrl))
  );
  const showUpdateNoticeBanner =
    hasPendingAppUpdate &&
    dismissedUpdateVersion !== availableAppUpdate?.latestAppVersion;

  const trimmedQuery = query.trim();

  return (
    <View style={[styles.rootWrap, { backgroundColor: theme.background }]}>
      <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Subtle ambient background glows */}
      <View
        pointerEvents="none"
        style={[
          styles.ambientGlowTop,
          { backgroundColor: theme.backgroundGlow },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.ambientGlowBottom,
          { backgroundColor: theme.backgroundGlowSecondary },
        ]}
      />

      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          {activeTab === 'search' && (
            <Image
              source={APP_ICON}
              style={[
                styles.topLogo,
                { borderColor: theme.glassBorder },
              ]}
            />
          )}
          <Text style={[styles.appTitle, { color: theme.textPrimary }]}>
            {activeTab === 'about'
              ? t.headerAbout
              : activeTab === 'history'
              ? t.headerHistory
              : 'vKara'}
          </Text>
        </View>

        <View style={styles.topActions}>
          {/* Static non-interactive Online/Offline status indicator */}
          <View
            accessible
            accessibilityLabel={isOnline ? t.statusOnline : t.statusOffline}
            style={[
              styles.offlinePill,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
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
              {isOnline ? t.statusOnline : t.statusOffline}
            </Text>
          </View>

          <Pressable
            onPress={handleToggleLanguage}
            accessibilityLabel={t.langSwitchLabel}
            hitSlop={6}
            style={({ pressed }) => [
              styles.langFlagBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <FlagIcon language={language} width={22} />
          </Pressable>
        </View>
      </View>

      {/* Slim Top Theme Ribbon: Tự động | Sáng | Tối */}
      <View style={styles.themeRibbonRow}>
        <Text
          style={[styles.themeRibbonLabel, { color: theme.textSecondary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {t.themeSectionTitle} •{' '}
          <Text style={{ color: theme.accent, fontWeight: '700' }}>
            {theme.isDark ? 'Midnight Rose' : 'Pearl Studio'}
          </Text>
        </Text>

        <View
          style={[
            styles.themeRibbonTrack,
            {
              backgroundColor: theme.surfaceSecondary,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          {THEME_RIBBON_OPTIONS.map((opt) => {
            const active = themePreference === opt.key;
            const optLabel =
              opt.key === 'system'
                ? t.themeSystem
                : opt.key === 'light'
                ? t.themeLight
                : t.themeDark;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  if (Platform.OS !== 'web') {
                    void Haptics.selectionAsync().catch(() => {});
                  }
                  handleChangeThemePreference(opt.key);
                }}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.themeRibbonBtn,
                  active && { backgroundColor: theme.accent },
                  pressed && !active && { opacity: 0.72 },
                ]}
              >
                <Ionicons
                  name={opt.icon}
                  size={12}
                  color={
                    active ? theme.accentTextOnFill : theme.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.themeRibbonBtnText,
                    {
                      color: active
                        ? theme.accentTextOnFill
                        : theme.textPrimary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {optLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {activeTab === 'about' ? (
        <AboutUpdateTab
          theme={theme}
          t={t}
          stats={stats}
          updating={githubUpdating}
          lastResult={githubUpdateResult}
          lastSyncedAt={lastSyncedAt}
          lastCatalogVersion={lastCatalogVersion}
          errorMessage={githubUpdateError}
          onPressUpdate={() => void handleUnifiedUpdate()}
          onSilentSyncCatalog={() => void handleSilentCatalogSync()}
          onOpenFeedback={() => setFeedbackModalOpen(true)}
          onReplayOnboarding={() => setShowOnboarding(true)}
        />
      ) : activeTab === 'history' ? (
        <HistoryTab
          theme={theme}
          t={t}
          history={songHistory}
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
                    {t.updateAvailable(availableAppUpdate.latestAppVersion ?? '')}
                  </Text>
                  {!!availableAppUpdate.releaseNotes && (
                    <Text
                      style={[
                        styles.updateNoticeSub,
                        { color: theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {formatDisplayText(availableAppUpdate.releaseNotes, t)}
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
                    {t.updateLater}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handlePressUpdateBannerNow}
                  style={({ pressed }) => [
                    styles.updateNoticeNowBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.updateNoticeNowText,
                      { color: theme.accentTextOnFill },
                    ]}
                  >
                    {Platform.OS === 'ios' ? t.aboutUpdateOnAppStore : t.updateNow}
                  </Text>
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
                : theme.glassBorder,
              borderWidth: voiceSearch.isListening ? 1.5 : 1,
              shadowColor: theme.shadowColor,
              shadowOpacity: theme.isDark ? 0.35 : 0.08,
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
                ? t.searchListeningPlaceholder
                : t.searchPlaceholder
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
              accessibilityLabel={t.clearSearchLabel}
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
                ? t.micStopLabel
                : t.micStartLabel
            }
            style={({ pressed }) => [
              styles.micBtn,
              {
                backgroundColor: voiceSearch.isListening
                  ? theme.youtubeRed
                  : theme.accent,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons
              name={voiceSearch.isListening ? 'stop' : 'mic'}
              size={voiceSearch.isListening ? 14 : 18}
              color={
                voiceSearch.isListening ? '#FFFFFF' : theme.accentTextOnFill
              }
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
                    t.searchListeningHint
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
                  {t.stop}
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
                  {t.settings}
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
            const active = !showTop100 && category === opt.key;
            const pillLabel =
              opt.key === 'all'
                ? t.filterAll
                : opt.key === 'vn'
                ? t.filterVn
                : t.filterForeignVn;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setShowTop100(false);
                  setCategory(opt.key);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active
                      ? theme.accent
                      : theme.pillBackground,
                    borderColor: active ? theme.accent : theme.cardBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    {
                      color: active ? theme.accentTextOnFill : theme.pillText,
                    },
                  ]}
                >
                  {pillLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Prominent Full-Width Top 100 VN Chart Button directly below filter row */}
        <Pressable
          onPress={() => {
            setQuery('');
            setShowTop100((prev) => !prev);
          }}
          style={({ pressed }) => [
            styles.top100BannerBtn,
            {
              backgroundColor: showTop100
                ? theme.accent
                : theme.isDark
                ? 'rgba(245, 158, 11, 0.14)'
                : 'rgba(245, 158, 11, 0.11)',
              borderColor: showTop100
                ? theme.accent
                : theme.isDark
                ? 'rgba(245, 158, 11, 0.5)'
                : 'rgba(217, 119, 6, 0.45)',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.top100TrophyBubble,
              {
                backgroundColor: showTop100
                  ? 'rgba(255,255,255,0.22)'
                  : 'rgba(245,158,11,0.2)',
              },
            ]}
          >
            <Ionicons
              name="trophy"
              size={15}
              color={showTop100 ? '#FFFFFF' : '#F59E0B'}
            />
          </View>
          <Text
            style={[
              styles.top100BannerText,
              {
                color: showTop100
                  ? '#FFFFFF'
                  : theme.isDark
                  ? '#FDE68A'
                  : '#92400E',
              },
            ]}
            numberOfLines={1}
          >
            {t.filterTop100}
          </Text>
          <Ionicons
            name={showTop100 ? 'chevron-down' : 'chevron-forward'}
            size={16}
            color={
              showTop100
                ? '#FFFFFF'
                : theme.isDark
                ? '#FCD34D'
                : '#B45309'
            }
          />
        </Pressable>
      </View>

      {/* Main Content Area */}
      <ScrollView
        ref={mainScrollRef}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {trimmedQuery.length > 0 ? (
          <>
            {/* Search Results Card Stack */}
            {results.length > 0 ? (
              <>
                <View style={styles.resultsMetaRow}>
                  <Text
                    style={[
                      styles.resultsMetaText,
                      { color: theme.textTertiary },
                    ]}
                  >
                    {t.resultsCount(results.length)}
                  </Text>
                  {searchingMore && (
                    <View style={styles.resultsExpandingWrap}>
                      <ActivityIndicator size="small" color={theme.accent} />
                      <Text
                        style={[
                          styles.resultsMetaText,
                          { color: theme.textTertiary },
                        ]}
                      >
                        {t.resultsExpanding}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.songCardsStack}>
                  {results.map((song, idx) => (
                    <SongResultRow
                      key={song.id}
                      song={song}
                      query={trimmedQuery}
                      theme={theme}
                      t={t}
                      isLast={idx === results.length - 1}
                      isSaved={isSongSavedInLibrary(song)}
                      onPress={handleSelectSong}
                    />
                  ))}
                </View>
              </>
            ) : !searchingMore ? (
              <View
                style={[
                  styles.emptyStateCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <Ionicons
                  name="musical-notes-outline"
                  size={34}
                  color={theme.textTertiary}
                />
                <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                  {t.emptySearchTitle}
                </Text>
                <Text
                  style={[styles.emptyHint, { color: theme.textSecondary }]}
                >
                  {t.emptySearchHint}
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
                  {t.searchingMore}
                </Text>
              </View>
            )}
          </>
        ) : showTop100 ? (
          <Top100ChartView
            theme={theme}
            t={t}
            onSelectSong={handleSelectSong}
            onChangePage={() =>
              mainScrollRef.current?.scrollTo({ y: 0, animated: true })
            }
          />
        ) : (
          <>
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text
                    style={[styles.sectionTitle, { color: theme.textPrimary }]}
                  >
                    {t.recentSearches}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setRecentSearches([]);
                      void saveRecentSearches([]);
                    }}
                  >
                    <Text style={[styles.clearLink, { color: theme.accent }]}>
                      {t.clear}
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
                          borderColor: theme.cardBorder,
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
                        {formatDisplayText(term, t)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Today's Random Karaoke Discovery ("Hôm nay hát gì?" / "Đổi gợi ý") */}
            <View style={styles.sectionBlock}>
              {showTodayPicks && todayPicks.length > 0 ? (
                <>
                  <View style={styles.sectionHeaderRow}>
                    <View style={styles.todayTitleRow}>
                      <Ionicons
                        name="sparkles"
                        size={17}
                        color={theme.accent}
                      />
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {t.todayTitle}
                      </Text>
                    </View>
                    <View style={styles.todayHeaderActions}>
                      <Pressable
                        onPress={handleShuffleTodayPicks}
                        hitSlop={6}
                        style={({ pressed }) => [
                          styles.shufflePillBtn,
                          {
                            backgroundColor: theme.accentSoft,
                            borderColor: theme.glassBorder,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <Ionicons
                          name="shuffle"
                          size={14}
                          color={theme.accent}
                        />
                        <Text
                          style={[
                            styles.shufflePillText,
                            { color: theme.accent },
                          ]}
                        >
                          {t.todayShuffle}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setShowTodayPicks(false)}
                        hitSlop={8}
                        accessibilityLabel={t.hideTodayLabel}
                        style={({ pressed }) => [
                          styles.todayCloseBtn,
                          {
                            backgroundColor: theme.surfaceSecondary,
                            opacity: pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Ionicons
                          name="close"
                          size={14}
                          color={theme.textSecondary}
                        />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.songCardsStack}>
                    {todayPicks.map((song, idx) => (
                      <SongResultRow
                        key={`today-${song.id}`}
                        song={song}
                        query=""
                        theme={theme}
                        t={t}
                        isLast={idx === todayPicks.length - 1}
                        isSaved={isSongSavedInLibrary(song)}
                        onPress={handleSelectSong}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <Pressable
                  onPress={handleShuffleTodayPicks}
                  style={({ pressed }) => [
                    styles.todayPromptCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.glassBorder,
                      shadowColor: theme.shadowColor,
                      shadowOpacity: theme.isDark ? 0.28 : 0.06,
                      opacity: pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.todayIconBubble,
                      { backgroundColor: theme.iconBubbleBg },
                    ]}
                  >
                    <Ionicons
                      name="sparkles"
                      size={18}
                      color={theme.iconBubbleIcon}
                    />
                  </View>
                  <View style={styles.todayPromptTextWrap}>
                    <Text
                      style={[
                        styles.todayPromptTitle,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {t.todayTitle}
                    </Text>
                    <Text
                      style={[
                        styles.todayPromptSub,
                        { color: theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {t.todaySub}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.todayActionPill,
                      { backgroundColor: theme.accent },
                    ]}
                  >
                    <Ionicons
                      name="shuffle"
                      size={14}
                      color={theme.accentTextOnFill}
                    />
                    <Text
                      style={[
                        styles.todayActionPillText,
                        { color: theme.accentTextOnFill },
                      ]}
                    >
                      {t.todayShuffle}
                    </Text>
                  </View>
                </Pressable>
              )}
            </View>

            {/* Fast A-Z Paginated Song Directory (up to 6 pages, 20 songs per page) */}
            {pagedFamiliarSongs.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text
                    style={[styles.sectionTitle, { color: theme.textPrimary }]}
                  >
                    {t.familiarTitle}
                  </Text>
                  <Text
                    style={[
                      styles.pageIndicatorText,
                      { color: theme.textTertiary },
                    ]}
                  >
                    {totalFamiliarPages > 1
                      ? t.pageLabel(safeFamiliarPage, totalFamiliarPages)
                      : 'A–Z'}
                  </Text>
                </View>
                <View style={styles.songCardsStack}>
                  {pagedFamiliarSongs.map((song, idx) => (
                    <SongResultRow
                      key={song.id}
                      song={song}
                      query=""
                      theme={theme}
                      t={t}
                      isLast={idx === pagedFamiliarSongs.length - 1}
                      isSaved={isSongSavedInLibrary(song)}
                      onPress={handleSelectSong}
                    />
                  ))}
                </View>

                {totalFamiliarPages > 1 && (
                  <View style={styles.paginationBar}>
                    <Pressable
                      onPress={() =>
                        handleSelectFamiliarPage(
                          Math.max(1, safeFamiliarPage - 1)
                        )
                      }
                      disabled={safeFamiliarPage <= 1}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.pageNavBtn,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.separator,
                          opacity:
                            safeFamiliarPage <= 1 ? 0.35 : pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name="chevron-back"
                        size={16}
                        color={theme.textPrimary}
                      />
                    </Pressable>

                    {familiarPaginationItems.map((item) => {
                      if (typeof item !== 'number') {
                        return (
                          <Text
                            key={item}
                            style={[
                              styles.pageEllipsis,
                              { color: theme.textTertiary },
                            ]}
                          >
                            …
                          </Text>
                        );
                      }
                      const isCurrent = item === safeFamiliarPage;
                      return (
                        <Pressable
                          key={`page-${item}`}
                          onPress={() => handleSelectFamiliarPage(item)}
                          hitSlop={4}
                          style={({ pressed }) => [
                            styles.pageNumberBtn,
                            {
                              backgroundColor: isCurrent
                                ? theme.accent
                                : theme.surface,
                              borderColor: isCurrent
                                ? theme.accent
                                : theme.cardBorder,
                              opacity: pressed && !isCurrent ? 0.75 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pageNumberText,
                              {
                                color: isCurrent
                                  ? theme.accentTextOnFill
                                  : theme.textPrimary,
                              },
                            ]}
                          >
                            {item}
                          </Text>
                        </Pressable>
                      );
                    })}

                    <Pressable
                      onPress={() =>
                        handleSelectFamiliarPage(
                          Math.min(totalFamiliarPages, safeFamiliarPage + 1)
                        )
                      }
                      disabled={safeFamiliarPage >= totalFamiliarPages}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.pageNavBtn,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.separator,
                          opacity:
                            safeFamiliarPage >= totalFamiliarPages
                              ? 0.35
                              : pressed
                              ? 0.7
                              : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={theme.textPrimary}
                      />
                    </Pressable>
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
        </>
      )}

      {/* Floating Pill Bottom Tab Bar */}
      <View
        style={[
          styles.bottomTabBar,
          {
            backgroundColor: theme.glassBg,
            borderColor: theme.glassBorder,
            shadowColor: theme.shadowColor,
            shadowOpacity: theme.isDark ? 0.42 : 0.12,
          },
        ]}
      >
        <Pressable
          onPress={() => setActiveTab('search')}
          style={[
            styles.bottomTabBtn,
            activeTab === 'search' && {
              backgroundColor: theme.accentSoft,
            },
          ]}
        >
          <Ionicons
            name={activeTab === 'search' ? 'search' : 'search-outline'}
            size={21}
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
            {t.tabSearch}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab('history')}
          style={[
            styles.bottomTabBtn,
            activeTab === 'history' && {
              backgroundColor: theme.accentSoft,
            },
          ]}
        >
          <Ionicons
            name={activeTab === 'history' ? 'time' : 'time-outline'}
            size={21}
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
            {t.tabHistory}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleOpenAboutTab}
          style={[
            styles.bottomTabBtn,
            activeTab === 'about' && {
              backgroundColor: theme.accentSoft,
            },
          ]}
        >
          <View style={styles.tabIconWrap}>
            <Ionicons
              name={
                activeTab === 'about'
                  ? 'information-circle'
                  : 'information-circle-outline'
              }
              size={21}
              color={activeTab === 'about' ? theme.accent : theme.textTertiary}
            />
            {Platform.OS !== 'ios' && hasPendingAppUpdate && (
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
            numberOfLines={1}
          >
            {Platform.OS === 'ios'
              ? t.headerAbout
              : language === 'en'
              ? t.tabAbout
              : 'Tác giả & Cập nhật'}
          </Text>
        </Pressable>
      </View>

      {/* Modals & Sheets */}
      <KaraokeDetailSheet
        song={selectedSong}
        query={trimmedQuery}
        theme={theme}
        t={t}
        isSaved={isSongSavedInLibrary(selectedSong)}
        onClose={() => setSelectedSong(null)}
        onToggleSave={handleToggleSaveSong}
        onSingSong={handleSingSong}
        onOpenInAppPlayer={handleOpenInAppPlayer}
        onAddToQueue={handleAddToQueue}
      />

      <KaraokePlayerModal
        visible={!!playerSession}
        song={playerSession?.song ?? null}
        initialTone={playerSession?.tone ?? 'standard'}
        theme={theme}
        t={t}
        isOnline={isOnline}
        isSaved={isSongSavedInLibrary(playerSession?.song ?? null)}
        queue={karaokeQueue}
        onClose={() => setPlayerSession(null)}
        onToggleSave={handleToggleSaveSong}
        onToneChange={(s, nextTone) =>
          setPlayerSession((prev) =>
            prev && prev.song.id === s.id ? { ...prev, tone: nextTone } : prev
          )
        }
        onAddToQueue={handleAddToQueue}
        onRemoveFromQueue={handleRemoveFromQueue}
        onMoveQueueItemToTop={handleMoveQueueItemToTop}
        onSelectQueueItem={handleSelectQueueItem}
        onPlayNextInQueue={handlePlayNextInQueue}
      />

      <FeedbackModal
        visible={feedbackModalOpen}
        theme={theme}
        t={t}
        isOnline={isOnline}
        onClose={() => setFeedbackModalOpen(false)}
      />
    </SafeAreaView>

      <OnboardingOverlay
        visible={showOnboarding}
        theme={theme}
        themePreference={themePreference}
        t={t}
        onChangeTheme={handleChangeThemePreference}
        onFinish={handleFinishOnboarding}
      />

      <SplashIntroOverlay
        visible={showSplashIntro}
        durationMs={950}
        isDark={isDarkTheme}
        language={language}
        onFinish={handleSplashFinish}
      />
    </View>
  );
}

const AUTO_CATALOG_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

export default function App() {
  return (
    <SafeAreaProvider>
      <KaraokeSearchScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootWrap: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    overflow: 'hidden',
  },
  ambientGlowTop: {
    position: 'absolute',
    top: -90,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  ambientGlowBottom: {
    position: 'absolute',
    bottom: 60,
    right: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topLogo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
  },
  appTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  statusDot: {
    width: 7.5,
    height: 7.5,
    borderRadius: 4,
  },
  offlineText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  bookmarkBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langFlagBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeRibbonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 9,
    gap: 8,
  },
  themeRibbonLabel: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  themeRibbonTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 2.5,
    gap: 2,
    flexShrink: 0,
  },
  themeRibbonBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3.5,
    paddingHorizontal: 8.5,
    height: 26,
    borderRadius: 999,
  },
  themeRibbonBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  top100BannerBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  top100TrophyBubble: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top100BannerText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  searchBar: {
    height: 50,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 7,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  searchIcon: {
    marginRight: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 15.5,
    paddingVertical: 8,
  },
  clearBtn: {
    marginLeft: 6,
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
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
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  songCardsStack: {
    gap: 10,
  },
  emptyStateCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 34,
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
  resultsMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  resultsMetaText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  resultsExpandingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    paddingHorizontal: 14,
    paddingVertical: 8.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyChipText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  bottomTabBar: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: Platform.OS === 'ios' ? 4 : 10,
    borderRadius: 28,
    borderWidth: 1,
    padding: 5,
    gap: 4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  bottomTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 22,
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
    fontSize: 13,
    fontWeight: '700',
  },
  bottomTabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  pageIndicatorText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  paginationBar: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pageNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberBtn: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  pageEllipsis: {
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  todayTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shufflePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  shufflePillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  todayCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 11,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  todayIconBubble: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPromptTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  todayPromptTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  todayPromptSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  todayActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  todayActionPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
