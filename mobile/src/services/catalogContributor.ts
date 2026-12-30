import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SongSearchResult } from '../types/song';
import { normalizeVietnamese } from '../utils/vietnameseSearch';

const CONTRIBUTE_ENDPOINT = 'https://vkara.pages.dev/api/contribute-song';
const CONTRIBUTED_CACHE_KEY = 'vkara_contributed_songs_v1';
const MAX_CACHED_KEYS = 300;
const REQUEST_TIMEOUT_MS = 6500;

let memorySentKeys: Set<string> | null = null;

async function getSentKeys(): Promise<Set<string>> {
  if (memorySentKeys) return memorySentKeys;
  try {
    const raw = await AsyncStorage.getItem(CONTRIBUTED_CACHE_KEY);
    if (!raw) {
      memorySentKeys = new Set<string>();
      return memorySentKeys;
    }
    const parsed = JSON.parse(raw) as string[];
    memorySentKeys = new Set(Array.isArray(parsed) ? parsed : []);
    return memorySentKeys;
  } catch {
    memorySentKeys = new Set<string>();
    return memorySentKeys;
  }
}

async function markKeySent(key: string): Promise<void> {
  const keys = await getSentKeys();
  keys.add(key);
  const arr = Array.from(keys);
  const trimmed =
    arr.length > MAX_CACHED_KEYS ? arr.slice(arr.length - MAX_CACHED_KEYS) : arr;
  memorySentKeys = new Set(trimmed);
  try {
    await AsyncStorage.setItem(CONTRIBUTED_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

/**
 * Silently submits a newly discovered online song (when the user taps it to open
 * the karaoke sheet) to the shared vKara catalog endpoint on Cloudflare Pages.
 *
 * - Never blocks or slows down UI interaction
 * - Never exposes any credentials in the mobile app
 * - Client-side deduplicated via AsyncStorage; server enforces 4-layer anti-spam
 *   and 100% cross-catalog Vietnamese deduplication before committing.
 */
export async function contributeSongToSharedCatalog(
  song: SongSearchResult,
  isOnline: boolean
): Promise<void> {
  if (!isOnline) return;

  // Only sync online-discovered songs (already-offline catalog songs are already in the shared repo)
  // unless it carries a newly matched verified lyric snippet.
  if (song.source !== 'online') return;

  const normTitle = normalizeVietnamese(song.title);
  if (!normTitle || normTitle.length < 2) return;

  const hasSnippet = Boolean(song.matchedSnippet && song.matchedSnippet.trim());
  const cacheKey = `${song.category}__${normTitle}${hasSnippet ? '__lyr' : ''}`;
  const sentKeys = await getSentKeys();
  if (sentKeys.has(cacheKey)) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const resp = await fetch(CONTRIBUTE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-VKara-Client': 'vkara-mobile',
      },
      body: JSON.stringify({
        title: song.title,
        artists: song.artists,
        category: song.category,
        originalTitle: song.originalTitle ?? '',
        lyricSnippet: song.matchedSnippet ?? '',
      }),
      signal: controller.signal,
    });

    if (resp.ok || resp.status === 400) {
      // Mark sent on success (added / enriched / duplicate) or deterministic rejection
      await markKeySent(cacheKey);
    }
  } catch {
    // Silent background sync: ignore network errors and try again next time
  } finally {
    clearTimeout(timer);
  }
}
