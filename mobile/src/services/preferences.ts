import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';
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
  THEME_PREFERENCE: 'vkara_theme_preference_v1',
  APP_LANGUAGE: 'vkara_app_language_v1',
  SONG_TONE_MAP: 'vkara_song_tone_map_v1',
  ONBOARDING_SEEN: 'vkara_onboarding_seen_v1',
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

export const MAX_RECENT_HISTORY_ITEMS = 25;
const MAX_FAVORITE_HISTORY_ITEMS = 60;

export function pruneSongHistory(items: SongHistoryItem[]): SongHistoryItem[] {
  const normalized = items.map((item) => ({
    ...item,
    isFavorite: Boolean(item.isFavorite),
    inRecent: item.inRecent !== false,
  }));

  const recentIds = new Set(
    normalized
      .filter((item) => item.inRecent)
      .sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt))
      .slice(0, MAX_RECENT_HISTORY_ITEMS)
      .map((item) => item.id)
  );

  const favoriteIds = new Set(
    normalized
      .filter((item) => item.isFavorite)
      .sort((a, b) =>
        (b.favoritedAt || b.lastViewedAt).localeCompare(
          a.favoritedAt || a.lastViewedAt
        )
      )
      .slice(0, MAX_FAVORITE_HISTORY_ITEMS)
      .map((item) => item.id)
  );

  const kept: SongHistoryItem[] = [];
  for (const item of normalized) {
    const keepRecent = recentIds.has(item.id);
    const keepFavorite = favoriteIds.has(item.id);
    if (!keepRecent && !keepFavorite) continue;
    kept.push({
      ...item,
      inRecent: keepRecent,
      isFavorite: keepFavorite,
    });
  }

  return kept.sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt));
}

export async function loadSongHistory(): Promise<SongHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SONG_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SongHistoryItem[];
    if (!Array.isArray(parsed)) return [];
    const pruned = pruneSongHistory(parsed);
    if (pruned.length !== parsed.length) {
      void persistSongHistory(pruned);
    }
    return pruned;
  } catch {
    return [];
  }
}

export async function persistSongHistory(
  items: SongHistoryItem[]
): Promise<void> {
  try {
    const pruned = pruneSongHistory(items);
    await AsyncStorage.setItem(KEYS.SONG_HISTORY, JSON.stringify(pruned));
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
      inRecent: true,
    };
    const rest = prev.filter((_, idx) => idx !== existingIndex);
    return pruneSongHistory([updated, ...rest]);
  }

  const created: SongHistoryItem = {
    id: song.id,
    song,
    viewCount: 1,
    singCount: action === 'sing' ? 1 : 0,
    lastQuery: cleanQuery,
    lastViewedAt: now,
    isFavorite: false,
    inRecent: true,
  };

  return pruneSongHistory([created, ...prev]);
}

export function getSongIdentityKey(song: Pick<SongSearchResult, 'title' | 'category'>): string {
  return `${song.category}__${normalizeVietnamese(song.title)}`;
}

export function songMatchesHistoryItem(
  item: SongHistoryItem,
  song: Pick<SongSearchResult, 'id' | 'title' | 'category'>
): boolean {
  return (
    item.id === song.id ||
    item.song.id === song.id ||
    getSongIdentityKey(item.song) === getSongIdentityKey(song)
  );
}

export function toggleFavoriteHistoryItem(
  prev: SongHistoryItem[],
  id: string
): SongHistoryItem[] {
  const now = new Date().toISOString();
  const next = prev.map((item) => {
    if (item.id !== id) return item;
    const nextFav = !item.isFavorite;
    return {
      ...item,
      isFavorite: nextFav,
      favoritedAt: nextFav ? now : undefined,
    };
  });
  return pruneSongHistory(next);
}

export function toggleSavedSongInHistory(
  prev: SongHistoryItem[],
  song: SongSearchResult
): { next: SongHistoryItem[]; isNowSaved: boolean } {
  const now = new Date().toISOString();
  const existingIndex = prev.findIndex((item) =>
    songMatchesHistoryItem(item, song)
  );

  if (existingIndex !== -1) {
    const existing = prev[existingIndex];
    const nextSaved = !existing.isFavorite;
    const updated: SongHistoryItem = {
      ...existing,
      song: {
        ...existing.song,
        ...song,
        matchedSnippet: song.matchedSnippet || existing.song.matchedSnippet,
      },
      isFavorite: nextSaved,
      favoritedAt: nextSaved ? now : undefined,
    };
    const next = prev.map((item, idx) =>
      idx === existingIndex ? updated : item
    );
    return { next: pruneSongHistory(next), isNowSaved: nextSaved };
  }

  const created: SongHistoryItem = {
    id: song.id,
    song,
    viewCount: 1,
    singCount: 0,
    lastQuery: '',
    lastViewedAt: now,
    isFavorite: true,
    favoritedAt: now,
    inRecent: false,
  };
  return { next: pruneSongHistory([created, ...prev]), isNowSaved: true };
}

export function migrateLegacySavedSongsIntoHistory(
  history: SongHistoryItem[],
  legacySaved: SongSearchResult[]
): { merged: SongHistoryItem[]; changed: boolean } {
  if (!legacySaved || legacySaved.length === 0) {
    return { merged: history, changed: false };
  }
  const now = new Date().toISOString();
  let next = [...history];
  let changed = false;

  for (const song of legacySaved) {
    const idx = next.findIndex((item) => songMatchesHistoryItem(item, song));
    if (idx !== -1) {
      if (!next[idx].isFavorite) {
        next[idx] = {
          ...next[idx],
          isFavorite: true,
          favoritedAt: next[idx].favoritedAt || now,
        };
        changed = true;
      }
    } else {
      next.push({
        id: song.id,
        song,
        viewCount: 1,
        singCount: 0,
        lastQuery: '',
        lastViewedAt: now,
        isFavorite: true,
        favoritedAt: now,
        inRecent: false,
      });
      changed = true;
    }
  }

  return { merged: changed ? pruneSongHistory(next) : history, changed };
}

export function removeHistoryItemFromMode(
  prev: SongHistoryItem[],
  id: string,
  mode: 'recent' | 'frequent'
): SongHistoryItem[] {
  const next = prev.map((item) => {
    if (item.id !== id) return item;
    if (mode === 'recent') {
      return { ...item, inRecent: false };
    }
    return { ...item, isFavorite: false, favoritedAt: undefined };
  });
  return pruneSongHistory(next);
}

export function clearHistoryByMode(
  prev: SongHistoryItem[],
  mode: 'recent' | 'frequent'
): SongHistoryItem[] {
  const next = prev.map((item) => {
    if (mode === 'recent') {
      return { ...item, inRecent: false };
    }
    return { ...item, isFavorite: false, favoritedAt: undefined };
  });
  return pruneSongHistory(next);
}

export type ThemePreference = 'system' | 'light' | 'dark';

export async function loadThemePreference(): Promise<ThemePreference> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.THEME_PREFERENCE);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
    return 'dark';
  } catch {
    return 'dark';
  }
}

export async function saveThemePreference(
  mode: ThemePreference
): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.THEME_PREFERENCE, mode);
  } catch {
    // ignore storage errors
  }
}

export type KaraokeToneId = 'standard' | 'male' | 'female' | 'duet' | 'remix';

export interface KaraokeToneOption {
  id: KaraokeToneId;
  label: string;
  querySuffix: string;
}

export const KARAOKE_TONE_OPTIONS: KaraokeToneOption[] = [
  { id: 'standard', label: 'Chuẩn', querySuffix: '' },
  { id: 'male', label: 'Tone Nam', querySuffix: 'tone nam' },
  { id: 'female', label: 'Tone Nữ', querySuffix: 'tone nữ' },
  { id: 'duet', label: 'Song ca', querySuffix: 'song ca' },
  { id: 'remix', label: 'Remix', querySuffix: 'remix' },
];

const MAX_STORED_TONES = 250;
let cachedToneMap: Record<string, KaraokeToneId> | null = null;

async function getSongToneMap(): Promise<Record<string, KaraokeToneId>> {
  if (cachedToneMap) return cachedToneMap;
  try {
    const raw = await AsyncStorage.getItem(KEYS.SONG_TONE_MAP);
    if (!raw) {
      cachedToneMap = {};
      return cachedToneMap;
    }
    const parsed = JSON.parse(raw) as Record<string, KaraokeToneId>;
    cachedToneMap = parsed && typeof parsed === 'object' ? parsed : {};
    return cachedToneMap;
  } catch {
    cachedToneMap = {};
    return cachedToneMap;
  }
}

export async function loadSongTone(songTitle: string): Promise<KaraokeToneId> {
  const key = normalizeVietnamese(songTitle);
  if (!key) return 'standard';
  const map = await getSongToneMap();
  const saved = map[key];
  if (
    saved === 'standard' ||
    saved === 'male' ||
    saved === 'female' ||
    saved === 'duet' ||
    saved === 'remix'
  ) {
    return saved;
  }
  return 'standard';
}

export type AppLanguagePref = 'vi' | 'en';

function isVietnameseLocaleTag(raw: string): boolean {
  const c = String(raw || '').trim().toLowerCase();
  return (
    c === 'vi' ||
    c.startsWith('vi-') ||
    c.startsWith('vi_') ||
    c.endsWith('-vn') ||
    c.endsWith('_vn')
  );
}

/**
 * Picks the first-launch app language automatically with zero extra dependencies:
 * - Vietnam device language/region (or Asia/Ho_Chi_Minh timezone) -> 'vi'
 * - International devices -> 'en'
 * Users can always switch manually anytime via the flag button (saved in AsyncStorage).
 */
export function detectDefaultAppLanguage(): AppLanguagePref {
  try {
    // 1. iOS native preferred languages & region (SettingsManager)
    if (Platform.OS === 'ios') {
      const settings = NativeModules.SettingsManager?.settings;
      const appleLanguages: string[] = Array.isArray(settings?.AppleLanguages)
        ? settings.AppleLanguages
        : [];
      const appleLocale = String(settings?.AppleLocale || '');
      const candidates = [appleLocale, ...appleLanguages].filter(Boolean);
      if (candidates.some(isVietnameseLocaleTag)) {
        return 'vi';
      }
    }

    // 2. Android native locale (I18nManager)
    if (Platform.OS === 'android') {
      const id = String(NativeModules.I18nManager?.localeIdentifier || '');
      if (isVietnameseLocaleTag(id)) {
        return 'vi';
      }
    }

    // 3. Universal Intl locale & Vietnam timezone fallback
    const resolved = Intl.DateTimeFormat().resolvedOptions();
    if (isVietnameseLocaleTag(String(resolved.locale || ''))) {
      return 'vi';
    }
    const tz = String(resolved.timeZone || '').toLowerCase();
    if (tz === 'asia/ho_chi_minh' || tz === 'asia/saigon') {
      return 'vi';
    }

    return 'en';
  } catch {
    return 'vi';
  }
}

export async function loadAppLanguage(): Promise<AppLanguagePref> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.APP_LANGUAGE);
    if (raw === 'vi' || raw === 'en') {
      return raw;
    }
    return detectDefaultAppLanguage();
  } catch {
    return detectDefaultAppLanguage();
  }
}

export async function saveAppLanguage(lang: AppLanguagePref): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.APP_LANGUAGE, lang);
  } catch {
    // ignore storage errors
  }
}

export async function saveSongTone(
  songTitle: string,
  tone: KaraokeToneId
): Promise<void> {
  const key = normalizeVietnamese(songTitle);
  if (!key) return;
  const map = { ...(await getSongToneMap()) };
  if (tone === 'standard') {
    delete map[key];
  } else {
    map[key] = tone;
  }

  const entries = Object.entries(map);
  const trimmed =
    entries.length > MAX_STORED_TONES
      ? Object.fromEntries(entries.slice(entries.length - MAX_STORED_TONES))
      : map;
  cachedToneMap = trimmed;
  try {
    await AsyncStorage.setItem(KEYS.SONG_TONE_MAP, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export async function loadOnboardingSeen(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.ONBOARDING_SEEN);
    return raw === '1';
  } catch {
    return false;
  }
}

export async function saveOnboardingSeen(seen = true): Promise<void> {
  try {
    if (seen) {
      await AsyncStorage.setItem(KEYS.ONBOARDING_SEEN, '1');
    } else {
      await AsyncStorage.removeItem(KEYS.ONBOARDING_SEEN);
    }
  } catch {
    // ignore storage errors
  }
}


