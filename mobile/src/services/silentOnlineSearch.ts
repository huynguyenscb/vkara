import type {
  FilterCategory,
  SongCategory,
  SongSearchResult,
} from '../types/song';
import {
  formatSingleLineSnippet,
  normalizeVietnamese,
  scoreTextMatch,
  tokenizeNormalized,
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
    description?: string;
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
  /\b(tuyen tap|lien khuc|nonstop|medley|top\s*\d+|nhac hay nhat|nhac song|nhac che|mix\s*\d+|full album|playlist|reaction|review|huong dan|podcast|livestream|1 gio|2 gio|3 gio|\d+\s*tieng|shorts|mashup)\b/i;

const FOREIGN_VN_PATTERN =
  /\b(nhac hoa loi viet|nhac ngoai loi viet|nhac trung loi viet|nhac han loi viet|nhac anh loi viet|nhac phap loi viet|nhac nhat loi viet|nhac thai loi viet|nhac hoa|nhac ngoai|loi viet)\b/i;

const GENERIC_CHANNEL_PATTERN =
  /\b(karaoke|beat|nhac song|official|music|channel|tv|media|entertainment|records|studio|lyrics?|vietnam|bolero|am nhac|giai tri|top\s*hits)\b/i;

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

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

function extractMatchingLyricLine(
  text: string | undefined,
  query: string
): { snippet: string; exactPhrase: boolean; overlapRatio: number } | null {
  if (!text) return null;
  const qNorm = normalizeVietnamese(query);
  const qTokens = tokenizeNormalized(query).filter((t) => t.length >= 2);
  if (!qNorm || qTokens.length === 0) return null;

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\[[\d:.]+\]\s*/, '').trim())
    .filter((line) => line.length >= 6);

  let bestLine: string | null = null;
  let bestRatio = 0;

  for (const line of lines) {
    const lineNorm = normalizeVietnamese(line);
    if (lineNorm.includes(qNorm)) {
      return {
        snippet: formatSingleLineSnippet(line, 100),
        exactPhrase: true,
        overlapRatio: 1,
      };
    }
    let hits = 0;
    for (const token of qTokens) {
      if (lineNorm.includes(token)) hits += 1;
    }
    const ratio = hits / qTokens.length;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestLine = line;
    }
  }

  const minRequired = qTokens.length <= 2 ? 0.99 : 0.6;
  if (bestLine && bestRatio >= minRequired) {
    return {
      snippet: formatSingleLineSnippet(bestLine, 100),
      exactPhrase: false,
      overlapRatio: bestRatio,
    };
  }

  return null;
}

export function parseYouTubeApiItemToSong(
  rawTitle: string,
  channelName: string,
  query: string,
  requestedCategory: FilterCategory,
  videoId: string,
  publishedAt?: string,
  rawDescription?: string
): SongSearchResult | null {
  const decodedTitle = decodeHtmlEntities(rawTitle);
  const decodedChannel = decodeHtmlEntities(channelName);
  const decodedDesc = decodeHtmlEntities(rawDescription ?? '');
  const fullText = `${decodedTitle} ${decodedChannel} ${decodedDesc}`;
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

  const descLyricMatch = extractMatchingLyricLine(decodedDesc, query);
  const titleScore = scoreTextMatch(title, query);
  let score = 0.86;
  if (descLyricMatch?.exactPhrase) {
    score = 0.96;
  } else if (descLyricMatch) {
    score = 0.91;
  } else if (titleScore >= 100) {
    score = 0.95;
  } else if (titleScore >= 60) {
    score = 0.89;
  }

  return {
    id: `yt-${videoId}`,
    title,
    artists: artists.slice(0, 3),
    category,
    matchedSnippet:
      descLyricMatch?.snippet ?? formatSingleLineSnippet(query, 90),
    matchSource: titleScore >= 100 && !descLyricMatch ? 'title' : 'lyrics',
    score,
    source: 'online',
    updatedAt: publishedAt || new Date().toISOString(),
  };
}

/**
 * Official YouTube Data API v3 (Google Play Store & YouTube ToS compliant).
 * Searches across all categories (including Vietnamese karaoke/lyric channels)
 * when EXPO_PUBLIC_YOUTUBE_API_KEY is configured.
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
    const tokenCount = tokenizeNormalized(query).length;
    const suffix =
      category === 'foreign_vn'
        ? 'nhạc ngoại lời việt karaoke'
        : tokenCount >= 3
        ? 'lời bài hát karaoke'
        : 'karaoke';
    const searchQuery = `${query} ${suffix}`.trim();
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      regionCode: 'VN',
      relevanceLanguage: 'vi',
      maxResults: String(Math.min(Math.max(limit + 3, 8), 15)),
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
        item.snippet?.publishedAt,
        item.snippet?.description
      );
      if (parsed) {
        // Slightly reward higher YouTube search ranking position
        parsed.score = Math.max(0.55, parsed.score - i * 0.02);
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
 * Strictly filters results so only tracks with actual lyric/title relevance pass.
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

    const queryHasVietnamese = VIETNAMESE_DIACRITIC_REGEX.test(query);
    const results: SongSearchResult[] = [];

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = item.trackName?.trim();
      if (!rawTitle) continue;

      const lyricsSource = item.plainLyrics || item.syncedLyrics;
      const lyricMatch = extractMatchingLyricLine(lyricsSource, query);
      const titleScore = scoreTextMatch(rawTitle, query);
      const artistScore = scoreTextMatch(item.artistName ?? '', query);

      // Reject unrelated tracks that neither match lyrics nor match title/artist
      if (!lyricMatch && titleScore < 60 && artistScore < 75) {
        continue;
      }

      // When user typed Vietnamese diacritics, avoid false English collisions with weak match
      const combinedText = `${rawTitle} ${item.artistName ?? ''} ${lyricsSource ?? ''}`;
      const isVietnameseTrack = VIETNAMESE_DIACRITIC_REGEX.test(combinedText);
      if (
        queryHasVietnamese &&
        !isVietnameseTrack &&
        !lyricMatch?.exactPhrase &&
        titleScore < 100
      ) {
        continue;
      }

      const songCat = detectCategory(
        `${rawTitle} ${item.artistName ?? ''}`,
        category
      );
      if (category !== 'all' && songCat !== category) continue;

      const artists = (item.artistName ?? '')
        .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?)\s*/i)
        .map((a) => a.trim())
        .filter(Boolean);

      let score = 0.78;
      if (lyricMatch?.exactPhrase) {
        score = isVietnameseTrack ? 0.99 : 0.95;
      } else if (titleScore >= 100) {
        score = 0.94;
      } else if (lyricMatch) {
        score = 0.8 + lyricMatch.overlapRatio * 0.12;
      } else {
        score = 0.72;
      }

      results.push({
        id: `lrc-${item.id ?? i}`,
        title: toSmartTitleCase(rawTitle),
        artists: artists.length > 0 ? artists.slice(0, 3) : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet:
          lyricMatch?.snippet ?? formatSingleLineSnippet(query, 90),
        matchSource: lyricMatch ? 'lyrics' : titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.55, score - i * 0.015),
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
 * Official Deezer public track search API (title & artist precision matching).
 */
async function searchDeezerPublic(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  // Deezer matches track titles/artists, not full lyrics; skip long lyric sentences
  if (tokenizeNormalized(query).length >= 7) return [];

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
      const titleScore = scoreTextMatch(cleanTitle, query);
      const artistScore = scoreTextMatch(artistName, query);

      // Keep only genuinely relevant title/artist hits
      if (titleScore < 55 && artistScore < 75) continue;

      const songCat = detectCategory(`${rawTitle} ${artistName}`, category);
      if (category !== 'all' && songCat !== category) continue;

      const baseScore =
        titleScore >= 100 ? 0.9 : titleScore >= 60 ? 0.78 : 0.7;

      results.push({
        id: `dzr-${item.id ?? i}`,
        title: cleanTitle,
        artists: artistName ? [artistName] : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.5, baseScore - i * 0.02),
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
 * Official Apple iTunes Search API for Vietnam catalog (title & artist matching).
 */
async function searchITunesVietnam(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  if (tokenizeNormalized(query).length >= 7) return [];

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

      const artistRaw = item.artistName ?? '';
      const titleScore = scoreTextMatch(cleanTitle, query);
      const artistScore = scoreTextMatch(artistRaw, query);

      // Keep only genuinely relevant title/artist hits
      if (titleScore < 55 && artistScore < 75) continue;

      const songCat = detectCategory(`${rawTitle} ${artistRaw}`, category);
      if (category !== 'all' && songCat !== category) continue;

      const artists = artistRaw
        .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?)\s*/i)
        .map((a) => a.trim())
        .filter(Boolean);

      const baseScore =
        titleScore >= 100 ? 0.91 : titleScore >= 60 ? 0.79 : 0.7;

      results.push({
        id: `itn-${item.trackId ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists.slice(0, 3) : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.5, baseScore - i * 0.02),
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
 * (YouTube Data API v3, LRCLIB, Deezer, iTunes Vietnam) with strict relevance
 * filtering for Google Play Store compliance and high Vietnamese accuracy.
 */
export async function searchSongsSilentlyOnline(
  rawQuery: string,
  category: FilterCategory = 'all',
  limit = 12,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const query = rawQuery.trim();
  if (query.length < 3) return [];

  const cacheKey = `${category}__${normalizeVietnamese(query)}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results.slice(0, limit);
  }

  try {
    const [ytApiResults, lrcResults, deezerResults, itunesResults] =
      await Promise.all([
        searchYouTubeDataApi(query, category, Math.min(limit, 10), signal),
        searchLrcLib(query, category, Math.min(limit, 8), signal),
        searchDeezerPublic(query, category, Math.min(limit, 6), signal),
        searchITunesVietnam(query, category, Math.min(limit, 6), signal),
      ]);

    if (signal?.aborted) return [];

    const merged = deduplicateAndRank(
      [...ytApiResults, ...lrcResults, ...itunesResults, ...deezerResults],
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
