import type {
  FilterCategory,
  SongCategory,
  SongSearchResult,
} from '../types/song';
import {
  formatSingleLineSnippet,
  normalizeVietnamese,
} from '../utils/vietnameseSearch';

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 80;
const REQUEST_TIMEOUT_MS = 4500;

// Official YouTube Data API v3 key (injected at build time via EXPO_PUBLIC_YOUTUBE_API_KEY)
const YOUTUBE_API_KEY = (process.env.EXPO_PUBLIC_YOUTUBE_API_KEY || '').trim();

interface CacheEntry {
  expiresAt: number;
  results: SongSearchResult[];
}

interface YouTubeApiSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
  };
}

interface YouTubeApiSearchResponse {
  items?: YouTubeApiSearchItem[];
}

interface LrcLibTrack {
  id?: number;
  trackName?: string;
  artistName?: string;
  plainLyrics?: string;
  syncedLyrics?: string;
}

interface DeezerTrack {
  id?: number;
  title?: string;
  title_short?: string;
  artist?: { name?: string };
}

interface DeezerResponse {
  data?: DeezerTrack[];
}

interface ITunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
}

interface ITunesResponse {
  results?: ITunesTrack[];
}

const searchCache = new Map<string, CacheEntry>();

const COMPILATION_PATTERN =
  /\b(tuyen tap|lien khuc|nonstop|medley|top\s*\d+|nhac hay nhat|nhac song|nhac che|mix\s*\d+|full album|playlist|reaction|review|huong dan|podcast|livestream|1 gio|2 gio|3 gio|\d+\s*tieng|shorts)\b/i;

const FOREIGN_VN_PATTERN =
  /\b(nhac hoa loi viet|nhac ngoai loi viet|nhac trung loi viet|nhac han loi viet|nhac anh loi viet|nhac phap loi viet|nhac nhat loi viet|nhac thai loi viet|nhac hoa|nhac ngoai|loi viet)\b/i;

const GENERIC_CHANNEL_PATTERN =
  /\b(karaoke|beat|nhac song|official|music|channel|tv|media|entertainment|records|studio|lyrics?|vietnam|bolero|bolero\s*tv|am nhac|giai tri|top\s*hits)\b/i;

function createLinkedController(
  externalSignal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS
): { controller: AbortController; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    controller,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function toSmartTitleCase(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';

  // Only normalize if string is predominantly uppercase (e.g. "DUYÊN PHẬN")
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g, '');
  if (letters.length >= 4 && upperLetters.length / letters.length > 0.72) {
    return trimmed
      .toLocaleLowerCase('vi-VN')
      .replace(/(^|[\s([\-/])(\p{L})/gu, (_, sep: string, ch: string) => {
        return `${sep}${ch.toLocaleUpperCase('vi-VN')}`;
      });
  }

  return trimmed;
}

function detectCategory(
  rawText: string,
  requestedCategory: FilterCategory
): SongCategory {
  if (requestedCategory === 'foreign_vn') return 'foreign_vn';
  const norm = normalizeVietnamese(rawText);
  if (FOREIGN_VN_PATTERN.test(norm)) return 'foreign_vn';
  return 'vn';
}

function cleanNoiseSegment(segment: string): string {
  return segment
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    .replace(/《[^》]*》/g, ' ')
    .replace(
      /^(?:karaoke|beat|lyrics?|mv|official\s*(?:mv|music\s*video|audio|lyric\s*video)?)\s*[:|\-–—]?\s*/i,
      ''
    )
    .replace(
      /\b(?:karaoke|tone\s*(?:nam|nu|nữ)|beat\s*(?:chuan|chuẩn|goc|gốc|hay)?|official\s*(?:mv|music\s*video|lyric\s*video|lyrics?|audio|visualizer)?|mv\s*official|lyric\s*video|lyrics?|co\s*loi|có\s*lời|khong\s*loi|không\s*lời|nhac\s*song|nhạc\s*sống|full\s*hd|4k|hd|1080p|hq|audio|video|prod\.?\s*[\w\s]+)\b/gi,
      ' '
    )
    .replace(/[#🎵🎶🎤❤️🔥✨★☆•]+/g, ' ')
    .replace(/\s*[-–—|/:]+\s*$/g, '')
    .replace(/^\s*[-–—|/:]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parseYouTubeApiItemToSong(
  rawTitle: string,
  channelName: string,
  query: string,
  requestedCategory: FilterCategory,
  videoId: string,
  publishedAt?: string
): SongSearchResult | null {
  const decodedTitle = decodeHtmlEntities(rawTitle);
  const decodedChannel = decodeHtmlEntities(channelName);
  const fullText = `${decodedTitle} ${decodedChannel}`;
  const normRaw = normalizeVietnamese(decodedTitle);

  if (!decodedTitle.trim() || COMPILATION_PATTERN.test(normRaw)) {
    return null;
  }

  const pipeParts = decodedTitle
    .split(/\s*[|｜]\s*/)
    .map((part) => cleanNoiseSegment(part))
    .filter((part) => part.length >= 2);

  const primarySegment =
    pipeParts.find((part) => /\s[-–—]\s/.test(part)) ??
    pipeParts[0] ??
    cleanNoiseSegment(decodedTitle);

  if (!primarySegment || primarySegment.length < 2) {
    return null;
  }

  let title = primarySegment;
  let artists: string[] = [];

  const dashMatch = primarySegment.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashMatch) {
    const left = cleanNoiseSegment(dashMatch[1]);
    const right = cleanNoiseSegment(dashMatch[2]);
    if (left.length >= 2 && right.length >= 2) {
      title = left;
      artists = right
        .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?|\bx\b)\s*/i)
        .map((a) => toSmartTitleCase(cleanNoiseSegment(a)))
        .filter((a) => a.length >= 2);
    }
  }

  title = toSmartTitleCase(title);
  if (title.length < 2 || title.length > 85) {
    return null;
  }

  if (artists.length === 0) {
    const cleanChannel = cleanNoiseSegment(decodedChannel);
    const normChannel = normalizeVietnamese(cleanChannel);
    if (
      cleanChannel.length >= 2 &&
      cleanChannel.length <= 42 &&
      !GENERIC_CHANNEL_PATTERN.test(normChannel)
    ) {
      artists = [toSmartTitleCase(cleanChannel)];
    } else {
      artists = ['Nhiều ca sĩ'];
    }
  }

  const category = detectCategory(fullText, requestedCategory);
  if (requestedCategory !== 'all' && category !== requestedCategory) {
    return null;
  }

  return {
    id: `yt-${videoId}`,
    title,
    artists: artists.slice(0, 3),
    category,
    matchedSnippet: formatSingleLineSnippet(query, 90),
    matchSource: 'lyrics',
    score: 0.84,
    source: 'online',
    updatedAt: publishedAt || new Date().toISOString(),
  };
}

function extractMatchingLyricLine(
  lyricsText: string | undefined,
  query: string
): string | null {
  if (!lyricsText) return null;
  const qNorm = normalizeVietnamese(query);
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return null;

  const lines = lyricsText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\[[\d:.]+\]\s*/, '').trim())
    .filter((line) => line.length >= 6);

  let bestLine: string | null = null;
  let bestScore = 0;

  for (const line of lines) {
    const lineNorm = normalizeVietnamese(line);
    if (lineNorm.includes(qNorm)) {
      return formatSingleLineSnippet(line, 110);
    }
    let hits = 0;
    for (const token of qTokens) {
      if (lineNorm.includes(token)) hits += 1;
    }
    const ratio = hits / qTokens.length;
    if (ratio > bestScore && ratio >= 0.5) {
      bestScore = ratio;
      bestLine = line;
    }
  }

  return bestLine ? formatSingleLineSnippet(bestLine, 110) : null;
}

/**
 * Official YouTube Data API v3 (Google Play Store & YouTube ToS compliant).
 * Activated automatically when EXPO_PUBLIC_YOUTUBE_API_KEY is configured.
 */
async function searchYouTubeDataApi(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  if (!YOUTUBE_API_KEY) return [];

  const { controller, cleanup } = createLinkedController(
    signal,
    REQUEST_TIMEOUT_MS
  );
  try {
    const suffix =
      category === 'foreign_vn' ? 'nhạc ngoại lời việt' : 'karaoke';
    const searchQuery = `${query} ${suffix}`.trim();
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10',
      regionCode: 'VN',
      relevanceLanguage: 'vi',
      maxResults: String(Math.min(Math.max(limit, 5), 12)),
      q: searchQuery,
      key: YOUTUBE_API_KEY,
    });

    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!resp.ok) return [];

    const data = (await resp.json()) as YouTubeApiSearchResponse;
    const items = data.items ?? [];
    const results: SongSearchResult[] = [];

    for (let i = 0; i < items.length && results.length < limit; i += 1) {
      const item = items[i];
      const videoId = item.id?.videoId;
      const title = item.snippet?.title;
      if (!videoId || !title) continue;

      const parsed = parseYouTubeApiItemToSong(
        title,
        item.snippet?.channelTitle ?? '',
        query,
        category,
        videoId,
        item.snippet?.publishedAt
      );
      if (parsed) {
        parsed.score = Math.max(0.55, 0.88 - i * 0.025);
        results.push(parsed);
      }
    }

    return results;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

/**
 * Official LRCLIB public lyrics search API (no key required).
 */
async function searchLrcLib(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const { controller, cleanup } = createLinkedController(signal, 3800);
  try {
    const url = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const rows = (await resp.json()) as LrcLibTrack[];
    if (!Array.isArray(rows) || rows.length === 0) return [];

    const results: SongSearchResult[] = [];
    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = item.trackName?.trim();
      if (!rawTitle) continue;

      const lyricsSource = item.plainLyrics || item.syncedLyrics;
      const snippet =
        extractMatchingLyricLine(lyricsSource, query) ??
        formatSingleLineSnippet(query, 90);
      const songCat = detectCategory(
        `${rawTitle} ${item.artistName ?? ''}`,
        category
      );
      if (category !== 'all' && songCat !== category) continue;

      const artists = (item.artistName ?? '')
        .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?)\s*/i)
        .map((a) => a.trim())
        .filter(Boolean);

      results.push({
        id: `lrc-${item.id ?? i}`,
        title: toSmartTitleCase(rawTitle),
        artists: artists.length > 0 ? artists.slice(0, 3) : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: snippet,
        matchSource: 'lyrics',
        score: Math.max(0.58, 0.94 - i * 0.03),
        source: 'online',
        updatedAt: new Date().toISOString(),
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

/**
 * Official Deezer public track search API (no key required).
 */
async function searchDeezerPublic(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const { controller, cleanup } = createLinkedController(signal, 3500);
  try {
    const url = `https://api.deezer.com/search/track?q=${encodeURIComponent(
      query
    )}&limit=${Math.min(limit, 8)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const payload = (await resp.json()) as DeezerResponse;
    const rows = payload.data ?? [];
    const results: SongSearchResult[] = [];

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = (item.title_short || item.title || '').trim();
      if (!rawTitle) continue;

      const cleanTitle = toSmartTitleCase(cleanNoiseSegment(rawTitle) || rawTitle);
      if (cleanTitle.length < 2) continue;

      const artistName = item.artist?.name?.trim() || '';
      const songCat = detectCategory(`${rawTitle} ${artistName}`, category);
      if (category !== 'all' && songCat !== category) continue;

      results.push({
        id: `dzr-${item.id ?? i}`,
        title: cleanTitle,
        artists: artistName ? [artistName] : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: 'title',
        score: Math.max(0.45, 0.74 - i * 0.03),
        source: 'online',
        updatedAt: new Date().toISOString(),
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

/**
 * Official Apple iTunes Search API for Vietnam catalog (no key required).
 */
async function searchITunesVietnam(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const { controller, cleanup } = createLinkedController(signal, 3500);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&country=vn&media=music&entity=song&limit=${Math.min(limit, 8)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const data = (await resp.json()) as ITunesResponse;
    const rows = data.results ?? [];
    const results: SongSearchResult[] = [];

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = item.trackName?.trim();
      if (!rawTitle) continue;

      const cleanTitle = toSmartTitleCase(cleanNoiseSegment(rawTitle) || rawTitle);
      if (cleanTitle.length < 2) continue;

      const songCat = detectCategory(
        `${rawTitle} ${item.artistName ?? ''}`,
        category
      );
      if (category !== 'all' && songCat !== category) continue;

      const artists = (item.artistName ?? '')
        .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?)\s*/i)
        .map((a) => a.trim())
        .filter(Boolean);

      results.push({
        id: `itn-${item.trackId ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists.slice(0, 3) : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: 'title',
        score: Math.max(0.42, 0.72 - i * 0.03),
        source: 'online',
        updatedAt: item.releaseDate || new Date().toISOString(),
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

function deduplicateAndRank(
  candidates: SongSearchResult[],
  limit: number
): SongSearchResult[] {
  const byTitleKey = new Map<string, SongSearchResult>();

  for (const song of candidates) {
    const key = normalizeVietnamese(song.title);
    if (!key || key.length < 2) continue;
    const existing = byTitleKey.get(key);
    if (!existing || song.score > existing.score) {
      byTitleKey.set(key, song);
    }
  }

  return Array.from(byTitleKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Silently searches official public music & lyrics APIs in the background
 * (LRCLIB, YouTube Data API v3 when configured, Deezer, iTunes Vietnam).
 * Uses only official JSON APIs (zero HTML scraping) for Google Play Store compliance.
 */
export async function searchSongsSilentlyOnline(
  rawQuery: string,
  category: FilterCategory = 'all',
  limit = 10,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const query = rawQuery.trim();
  if (query.length < 4) return [];

  const cacheKey = `${category}__${normalizeVietnamese(query)}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results.slice(0, limit);
  }

  try {
    const [lrcResults, ytApiResults, deezerResults, itunesResults] =
      await Promise.all([
        searchLrcLib(query, category, Math.min(limit, 8), signal),
        searchYouTubeDataApi(query, category, Math.min(limit, 10), signal),
        searchDeezerPublic(query, category, Math.min(limit, 6), signal),
        searchITunesVietnam(query, category, Math.min(limit, 6), signal),
      ]);

    if (signal?.aborted) return [];

    const merged = deduplicateAndRank(
      [...lrcResults, ...ytApiResults, ...deezerResults, ...itunesResults],
      limit
    );

    if (merged.length > 0) {
      if (searchCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = searchCache.keys().next().value;
        if (oldestKey) searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        results: merged,
      });
    }

    return merged;
  } catch {
    return [];
  }
}
