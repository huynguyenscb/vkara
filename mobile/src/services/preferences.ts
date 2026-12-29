import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { SongHistoryItem, SongSearchResult } from '../types/song';
import { normalizeVietnamese } from '../utils/vietnameseSearch';

const KEYS = {
  RECENT_SEARCHES: 'tim_karaoke_recent_searches_v1',
  SAVED_SONGS: 'tim_karaoke_saved_songs_v1',
  SONG_HISTORY: 'tim_karaoke_song_history_v1',
  API_BASE_URL: 'tim_karaoke_api_base_url_v1',
  LAST_SYNCED_AT: 'tim_karaoke_last_synced_at_v1',
  LAST_GITHUB_CATALOG_VERSION: 'tim_karaoke_github_catalog_version_v1',
  DISMISSED_APP_UPDATE_VERSION: 'tim_karaoke_dismissed_app_update_version_v1',
};

const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL || '';

const DEFAULT_RECENT = ['cắt đôi nỗi sầu', 'người tình mùa đông', 'duyên phận'];

export async function loadRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.RECENT_SEARCHES);
    if (!raw) return DEFAULT_RECENT;
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : DEFAULT_RECENT;
  } catch {
    return DEFAULT_RECENT;
  }
}

export async function saveRecentSearches(items: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      KEYS.RECENT_SEARCHES,
      JSON.stringify(items.slice(0, 10))
    );
  } catch {
    // ignore storage errors
  }
}

export async function loadSavedSongs(): Promise<SongSearchResult[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SAVED_SONGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SongSearchResult[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function persistSavedSongs(
  songs: SongSearchResult[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.SAVED_SONGS, JSON.stringify(songs));
  } catch {
    // ignore storage errors
  }
}

export async function loadApiBaseUrl(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.API_BASE_URL);
    const value = (raw || DEFAULT_API_URL).trim();
    if (
      Platform.OS !== 'web' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(value)
    ) {
      return '';
    }
    return value;
  } catch {
    return DEFAULT_API_URL;
  }
}

export async function saveApiBaseUrl(url: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.API_BASE_URL, url);
  } catch {
    // ignore
  }
}

export async function loadLastSyncedAt(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.LAST_SYNCED_AT);
  } catch {
    return null;
  }
}

export async function saveLastSyncedAt(iso: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.LAST_SYNCED_AT, iso);
  } catch {
    // ignore
  }
}

export async function loadLastGithubCatalogVersion(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.LAST_GITHUB_CATALOG_VERSION);
  } catch {
    return null;
  }
}

export async function saveLastGithubCatalogVersion(
  version: string
): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.LAST_GITHUB_CATALOG_VERSION, version);
  } catch {
    // ignore
  }
}

export async function loadDismissedUpdateVersion(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.DISMISSED_APP_UPDATE_VERSION);
  } catch {
    return null;
  }
}

export async function saveDismissedUpdateVersion(
  version: string
): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.DISMISSED_APP_UPDATE_VERSION, version);
  } catch {
    // ignore
  }
}

const MAX_HISTORY_ITEMS = 100;

export async function loadSongHistory(): Promise<SongHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SONG_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SongHistoryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function persistSongHistory(
  items: SongHistoryItem[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      KEYS.SONG_HISTORY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // ignore
  }
}

export function mergeSongHistoryEntry(
  prev: SongHistoryItem[],
  song: SongSearchResult,
  action: 'view' | 'sing',
  searchQuery = ''
): SongHistoryItem[] {
  const now = new Date().toISOString();
  const titleKey = `${song.category}__${normalizeVietnamese(song.title)}`;
  const cleanQuery = searchQuery.trim();

  const existingIndex = prev.findIndex(
    (item) =>
      item.id === song.id ||
      `${item.song.category}__${normalizeVietnamese(item.song.title)}` ===
        titleKey
  );

  if (existingIndex !== -1) {
    const existing = prev[existingIndex];
    const updated: SongHistoryItem = {
      ...existing,
      song: {
        ...existing.song,
        ...song,
        matchedSnippet: song.matchedSnippet || existing.song.matchedSnippet,
      },
      viewCount: existing.viewCount + (action === 'view' ? 1 : 0),
      singCount: existing.singCount + (action === 'sing' ? 1 : 0),
      lastQuery: cleanQuery || existing.lastQuery,
      lastViewedAt: now,
    };
    const rest = prev.filter((_, idx) => idx !== existingIndex);
    return [updated, ...rest].slice(0, MAX_HISTORY_ITEMS);
  }

  const created: SongHistoryItem = {
    id: song.id,
    song,
    viewCount: action === 'view' ? 1 : 1,
    singCount: action === 'sing' ? 1 : 0,
    lastQuery: cleanQuery,
    lastViewedAt: now,
  };

  return [created, ...prev].slice(0, MAX_HISTORY_ITEMS);
}
