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

interface YouTubeVideoStatsItem {
  id?: string;
  statistics?: {
    viewCount?: string;
    likeCount?: string;
  };
  contentDetails?: {
    duration?: string;
  };
}

interface YouTubeVideoStatsResponse {
  items?: YouTubeVideoStatsItem[];
}

interface VideoMetrics {
  viewCount: number;
  durationSec: number | null;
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
  rank?: number;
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

export interface ParsedYouTubeCandidate {
  song: SongSearchResult;
  viewCount: number;
  rankIndex: number;
  hasRealArtist: boolean;
  exactLyricOrTitle: boolean;
}

const searchCache = new Map<string, CacheEntry>();

// Filter out non-main-song uploads: compilations, instrumental covers, shorts, vlogs, spam
const EXCLUDED_VIDEO_PATTERN =
  /\b(tuyen tap|lien khuc|nonstop|medley|top\s*\d+|nhac hay nhat|nhac che|parody|mix\s*\d+|full album|playlist|reaction|review|huong dan|podcast|livestream|1 gio|2 gio|3 gio|\d+\s*tieng|shorts|mashup|guitar solo|piano cover|sao truc|dan tranh|dan bau|violin cover|beatbox|vlog|tiktok|lofi|speed up|slowed|nightcore|8d audio|nhac khong loi|instrumental only|thieu giong|doc tau)\b/i;

const FOREIGN_VN_PATTERN =
  /\b(nhac hoa loi viet|nhac ngoai loi viet|nhac trung loi viet|nhac han loi viet|nhac anh loi viet|nhac phap loi viet|nhac nhat loi viet|nhac thai loi viet|nhac hoa|nhac ngoai|loi viet)\b/i;

// Channel or uploader words that should NEVER be displayed as the singer name
const NON_SINGER_CHANNEL_PATTERN =
  /\b(karaoke|beat|nhac song|nhac cong|organ|official|music|channel|tv|media|entertainment|records|studio|lyrics?|vietnam|bolero|am nhac|giai tri|top\s*hits|guitar|piano|acoustic|solo|band|group|production|audio|video|hd|4k|remix|dj|tiktok|hot|ban goc|ban chuan|phoi moi|de hat|tone nam|tone nu|tong nam|tong nu|song ca|cover)\b/i;

// Promo / spam lines in YouTube descriptions that must never appear as lyric snippets
const PROMO_LINE_PATTERN =
  /(https?:\/\/|www\.|\.com\b|\.vn\b|\.ee\b|shope\.ee|shopee|lazada|facebook|fb\.com|zalo|tiktok|instagram|dang ky|subscribe|ung ho|ban quyen|lien he|booking|email|gmail|donate|momo|stk\b|so tai khoan|#|➡️|➥|►)/i;

// Trailing metadata markers that commonly follow the real Vietnamese song title on YouTube
const TRAILING_TITLE_CUT_REGEX =
  /\s+(?:karaoke|tone\s*(?:nam|nu|nữ)|tong\s*(?:nam|nu|nữ)|tông\s*(?:nam|nu|nữ)|beat\s*(?:chuan|chuẩn|goc|gốc|hay|chat|chất|moi|mới)?|nhac\s*song|nhạc\s*sống|song\s*ca|remix|cha\s*cha|bolero|official\s*(?:mv|music\s*video|audio|lyric)?|mv\s*official|lyric\s*video|lyrics?|video\s*4k|full\s*hd|4k|1080p|ban\s*(?:goc|gốc|chuan|chuẩn|hot|ai)|bản\s*(?:gốc|chuẩn|hot|ai)|phoi\s*moi|phối\s*mới|de\s*hat|dễ\s*hát|de\s*hát|dể\s*hát|co\s*loi|có\s*lời|khong\s*loi|không\s*lời|cover|guitar|organ|nhac\s*tre|nhạc\s*trẻ|nhac\s*tru\s*tinh|nhạc\s*trữ\s*tình)\b/i;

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

  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g, '');
  if (letters.length >= 4 && upperLetters.length / letters.length > 0.7) {
    return trimmed
      .toLocaleLowerCase('vi-VN')
      .replace(/(^|[\s([\-/])(\p{L})/gu, (_, sep: string, ch: string) => {
        return `${sep}${ch.toLocaleUpperCase('vi-VN')}`;
      });
  }

  return trimmed;
}

function parseIsoDurationToSeconds(iso?: string): number | null {
  if (!iso) return null;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const hours = parseInt(match[1] || '0', 10);
  const mins = parseInt(match[2] || '0', 10);
  const secs = parseInt(match[3] || '0', 10);
  return hours * 3600 + mins * 60 + secs;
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

function stripLeadingPrefixes(text: string): string {
  let out = text.trim();
  for (let i = 0; i < 4; i += 1) {
    const next = out
      .replace(/^\s*(?:\[[^\]]*\]|【[^】]*】|\([^)]*\))\s*/g, '')
      .replace(
        /^\s*(?:karaoke(?:\s+nh[ạa]c\s+s[ốo]ng)?(?:\s+tone\s*(?:nam|n[ữư]))?|nh[ạa]c\s+s[ốo]ng|beat(?:\s+chu[ẩa]n)?|lyrics?(?:\s+video)?|official\s*(?:mv|music\s*video|audio|lyric\s*video)?|mv\s*official|mv|b[àa]i\s+h[áa]t|ca\s+kh[úu]c)\s*[:|\-–—]?\s*/i,
        ''
      )
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

function cleanNoiseSegment(segment: string): string {
  return stripLeadingPrefixes(segment)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    .replace(/《[^》]*》/g, ' ')
    .replace(
      /\b(?:karaoke|tone\s*(?:nam|nu|nữ)|tong\s*(?:nam|nu|nữ)|tông\s*(?:nam|nu|nữ)|beat\s*(?:chuan|chuẩn|goc|gốc|hay|chat|chất|moi|mới)?|official\s*(?:mv|music\s*video|lyric\s*video|lyrics?|audio|visualizer)?|mv\s*official|lyric\s*video|lyrics?|co\s*loi|có\s*lời|khong\s*loi|không\s*lời|nhac\s*song|nhạc\s*sống|song\s*ca|remix|cover|full\s*hd|4k|hd|1080p|hq|audio|video|prod\.?\s*[\w\s]+)\b/gi,
      ' '
    )
    .replace(/[#🎵🎶🎤❤️🔥✨★☆•➡️➥►]+/g, ' ')
    .replace(/\s*[-–—|/:,]+\s*$/g, '')
    .replace(/^\s*[-–—|/:,]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function truncateSongTitleAtMetadata(segment: string): string {
  let out = stripLeadingPrefixes(segment)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    .replace(/《[^》]*》/g, ' ')
    .replace(/[#🎵🎶🎤❤️🔥✨★☆•➡️➥►]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const cutMatch = out.match(TRAILING_TITLE_CUT_REGEX);
  if (cutMatch && typeof cutMatch.index === 'number' && cutMatch.index >= 2) {
    out = out.slice(0, cutMatch.index).trim();
  }

  return out
    .replace(/\s*[-–—|/:,]+\s*$/g, '')
    .replace(/^\s*[-–—|/:,]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isLikelyRealArtist(raw: string): boolean {
  const cleaned = raw.trim();
  if (cleaned.length < 2 || cleaned.length > 36) return false;
  if (/[_@#]|https?:|\d{2,}/.test(cleaned)) return false;
  const norm = normalizeVietnamese(cleaned);
  if (!norm || norm.length < 2) return false;
  if (NON_SINGER_CHANNEL_PATTERN.test(norm)) return false;
  const words = norm.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 5) return false;
  return true;
}

function parseArtistList(raw: string): string[] {
  const stripped = raw
    .replace(/^\s*(?:ca\s*s[ĩi]|cs\.?|tr[ìi]nh\s*b[àa]y|st|s[áa]ng\s*t[áa]c|t[áa]c\s*gi[ảa])\s*[:.\-]?\s*/i, '')
    .trim();
  const cut = stripped.match(TRAILING_TITLE_CUT_REGEX);
  const candidate =
    cut && typeof cut.index === 'number' && cut.index >= 2
      ? stripped.slice(0, cut.index).trim()
      : stripped;

  return candidate
    .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?|\bx\b)\s*/i)
    .map((part) => toSmartTitleCase(cleanNoiseSegment(part)))
    .filter((part) => isLikelyRealArtist(part))
    .slice(0, 3);
}

function extractLabeledMetadataFromDescription(
  description: string
): { title?: string; artist?: string } {
  const out: { title?: string; artist?: string } = {};
  if (!description) return out;

  const lines = description.split(/\r?\n/).slice(0, 12);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || PROMO_LINE_PATTERN.test(line)) continue;

    if (!out.title) {
      const mTitle = line.match(
        /^(?:b[àa]i\s*h[áa]t|ca\s*kh[úu]c|t[êe]n\s*b[àa]i\s*h[áa]t)\s*[:\-]\s*(.+)$/i
      );
      if (mTitle && mTitle[1]) {
        const cleaned = toSmartTitleCase(truncateSongTitleAtMetadata(mTitle[1]));
        if (cleaned.length >= 2 && cleaned.length <= 55) {
          out.title = cleaned;
        }
      }
    }

    if (!out.artist) {
      const mArtist = line.match(
        /^(?:ca\s*s[ĩi]|tr[ìi]nh\s*b[àa]y|th[ểe]\s*hi[ệe]n|ca\s*s[ĩi]\s*th[ểe]\s*hi[ệe]n)\s*[:\-]\s*(.+)$/i
      );
      if (mArtist && mArtist[1]) {
        const artists = parseArtistList(mArtist[1]);
        if (artists.length > 0) {
          out.artist = artists[0];
        }
      }
    }
  }

  return out;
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
    .filter((line) => line.length >= 6 && !PROMO_LINE_PATTERN.test(line));

  let bestLine: string | null = null;
  let bestRatio = 0;

  for (const line of lines) {
    const lineNorm = normalizeVietnamese(line);
    if (lineNorm.includes(qNorm)) {
      return {
        snippet: formatSingleLineSnippet(line, 95),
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

  const minRequired = qTokens.length <= 2 ? 0.99 : 0.65;
  if (bestLine && bestRatio >= minRequired) {
    return {
      snippet: formatSingleLineSnippet(bestLine, 95),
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
  rawDescription?: string,
  metrics?: VideoMetrics
): ParsedYouTubeCandidate | null {
  const decodedTitle = decodeHtmlEntities(rawTitle).replace(/\s+/g, ' ').trim();
  const decodedChannel = decodeHtmlEntities(channelName).trim();
  const decodedDesc = decodeHtmlEntities(rawDescription ?? '');
  const normRaw = normalizeVietnamese(`${decodedTitle} ${decodedChannel}`);

  if (!decodedTitle || EXCLUDED_VIDEO_PATTERN.test(normRaw)) {
    return null;
  }

  // Drop Shorts (< 75s) and long medleys/compilations (> 11 min)
  if (
    metrics?.durationSec !== null &&
    metrics?.durationSec !== undefined &&
    (metrics.durationSec < 75 || metrics.durationSec > 660)
  ) {
    return null;
  }

  const rawPipeParts = decodedTitle
    .split(/\s*(?:\|+|\｜+|\/{2,})\s*/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);

  // Pick the best primary segment representing the main song
  let primaryRaw = rawPipeParts[0] ?? decodedTitle;
  const cleanedPrimaryCheck = truncateSongTitleAtMetadata(primaryRaw);
  if (cleanedPrimaryCheck.length < 2 && rawPipeParts.length > 1) {
    primaryRaw =
      rawPipeParts.find(
        (part) => truncateSongTitleAtMetadata(part).length >= 2
      ) ?? primaryRaw;
  }

  let title = '';
  let artists: string[] = [];

  // Pattern A: "Song Title - Artist" (after stripping leading "Karaoke - " prefix)
  const strippedPrimary = stripLeadingPrefixes(primaryRaw);
  const dashMatch = strippedPrimary.match(/^(.+?)\s+[-–—]\s+(.+)$/);

  if (dashMatch) {
    const leftTitle = truncateSongTitleAtMetadata(dashMatch[1]);
    const rightCandidates = parseArtistList(dashMatch[2]);
    if (leftTitle.length >= 2) {
      title = leftTitle;
      if (rightCandidates.length > 0) {
        artists = rightCandidates;
      }
    }
  }

  // Pattern B: "Song Title (Tone Nữ) Artist" (no dash, separated by parenthetical tag)
  if (!title) {
    const parenSplit = strippedPrimary.match(
      /^([^(\[【]+?)\s*(?:\([^)]+\)|\[[^\]]+\])\s*(.+)$/
    );
    if (parenSplit) {
      const leftTitle = truncateSongTitleAtMetadata(parenSplit[1]);
      const rightArtists = parseArtistList(parenSplit[2]);
      if (leftTitle.length >= 2) {
        title = leftTitle;
        if (rightArtists.length > 0) {
          artists = rightArtists;
        }
      }
    }
  }

  // Pattern C: Clean truncated title directly
  if (!title) {
    title = truncateSongTitleAtMetadata(strippedPrimary);
  }

  // Fallback to secondary pipe segments for artist (e.g., "| st: Nguyễn Vĩ" or "| Quang Lê")
  if (artists.length === 0 && rawPipeParts.length > 1) {
    for (let i = 1; i < rawPipeParts.length; i += 1) {
      const part = rawPipeParts[i];
      const normPart = normalizeVietnamese(part);
      if (
        normPart.includes('cover') &&
        !normPart.startsWith('st') &&
        !normPart.startsWith('ca si')
      ) {
        continue;
      }
      const parsed = parseArtistList(part);
      if (parsed.length > 0) {
        artists = parsed;
        break;
      }
    }
  }

  // Fallback to labeled metadata in video description ("Bài hát: ...", "Ca sĩ: ...")
  const descMeta = extractLabeledMetadataFromDescription(decodedDesc);
  if (descMeta.title && (title.length < 2 || title.split(' ').length > 8)) {
    title = descMeta.title;
  }
  if (artists.length === 0 && descMeta.artist) {
    artists = [descMeta.artist];
  }

  title = toSmartTitleCase(title);
  const titleWords = normalizeVietnamese(title).split(' ').filter(Boolean);
  // Reject junk titles: too short, pure numbers, or long clickbait sentences (> 9 words)
  if (
    title.length < 2 ||
    title.length > 62 ||
    titleWords.length === 0 ||
    titleWords.length > 9 ||
    /^\d+$/.test(title)
  ) {
    return null;
  }

  // Channel fallback ONLY if it looks like a genuine singer name
  if (artists.length === 0) {
    const channelArtists = parseArtistList(decodedChannel);
    if (channelArtists.length > 0) {
      artists = channelArtists;
    }
  }

  const hasRealArtist = artists.length > 0;
  if (!hasRealArtist) {
    artists = ['Nhiều ca sĩ'];
  }

  const fullText = `${decodedTitle} ${decodedChannel} ${decodedDesc}`;
  const category = detectCategory(fullText, requestedCategory);
  if (requestedCategory !== 'all' && category !== requestedCategory) {
    return null;
  }

  const descLyricMatch = extractMatchingLyricLine(decodedDesc, query);
  const titleScore = scoreTextMatch(title, query);
  const exactLyricOrTitle = Boolean(
    descLyricMatch?.exactPhrase || titleScore >= 100
  );

  const song: SongSearchResult = {
    id: `yt-${videoId}`,
    title,
    artists: artists.slice(0, 3),
    category,
    matchedSnippet:
      descLyricMatch?.snippet ?? formatSingleLineSnippet(query, 90),
    matchSource: titleScore >= 100 && !descLyricMatch ? 'title' : 'lyrics',
    score: 1.0,
    source: 'online',
    updatedAt: publishedAt || new Date().toISOString(),
  };

  return {
    song,
    viewCount: metrics?.viewCount ?? 0,
    rankIndex: 0,
    hasRealArtist,
    exactLyricOrTitle,
  };
}

/**
 * Batch-fetches real viewCount & video duration (costs only 1 YouTube API unit
 * for up to 50 videos) so popular main tracks rank cleanly at the top and
 * Shorts / 1-hour compilations are filtered out.
 */
async function fetchYouTubeVideoMetrics(
  videoIds: string[],
  signal?: AbortSignal
): Promise<Map<string, VideoMetrics>> {
  const map = new Map<string, VideoMetrics>();
  if (!YOUTUBE_API_KEY || videoIds.length === 0) return map;

  const { controller, cleanup } = createLinkedController(signal, 3200);
  try {
    const params = new URLSearchParams({
      part: 'statistics,contentDetails',
      id: videoIds.slice(0, 20).join(','),
      key: YOUTUBE_API_KEY,
    });
    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${params.toString()}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!resp.ok) return map;

    const data = (await resp.json()) as YouTubeVideoStatsResponse;
    for (const item of data.items ?? []) {
      if (!item.id) continue;
      const views = parseInt(item.statistics?.viewCount || '0', 10);
      map.set(item.id, {
        viewCount: Number.isFinite(views) && views > 0 ? views : 0,
        durationSec: parseIsoDurationToSeconds(item.contentDetails?.duration),
      });
    }
    return map;
  } catch {
    return map;
  } finally {
    cleanup();
  }
}

interface CanonicalSongGroup {
  key: string;
  candidates: ParsedYouTubeCandidate[];
  maxViews: number;
  totalViews: number;
  bestRank: number;
  hasExactMatch: boolean;
  compositeScore: number;
}

/**
 * Groups multiple YouTube results for the same main song, ranks by
 * YouTube relevance + consensus frequency + real viewCount popularity,
 * and drops weak low-view noise when mainstream hits exist.
 */
export function groupAndRankYouTubeCandidates(
  candidates: ParsedYouTubeCandidate[],
  limit: number
): SongSearchResult[] {
  const groups = new Map<string, CanonicalSongGroup>();

  for (const cand of candidates) {
    const key = normalizeVietnamese(cand.song.title);
    if (!key || key.length < 2) continue;

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        candidates: [cand],
        maxViews: cand.viewCount,
        totalViews: cand.viewCount,
        bestRank: cand.rankIndex,
        hasExactMatch: cand.exactLyricOrTitle,
        compositeScore: 0,
      });
    } else {
      existing.candidates.push(cand);
      existing.maxViews = Math.max(existing.maxViews, cand.viewCount);
      existing.totalViews += cand.viewCount;
      existing.bestRank = Math.min(existing.bestRank, cand.rankIndex);
      existing.hasExactMatch = existing.hasExactMatch || cand.exactLyricOrTitle;
    }
  }

  const rankedGroups: CanonicalSongGroup[] = [];
  for (const group of groups.values()) {
    const consensusCount = group.candidates.length;
    const rankScore = Math.max(0, (15 - group.bestRank) / 15) * 0.24;
    const consensusBonus = Math.min(consensusCount - 1, 5) * 0.16;
    const popularityBonus =
      group.maxViews > 0
        ? Math.min(Math.log10(group.maxViews + 10), 8.2) * 0.095
        : 0.15;
    const exactBonus = group.hasExactMatch ? 0.12 : 0;

    // Penalize single low-view obscure uploads when view counts are available
    const lowViewPenalty =
      consensusCount === 1 && group.maxViews > 0 && group.maxViews < 3000
        ? -0.22
        : 0;

    group.compositeScore =
      1.0 +
      rankScore +
      consensusBonus +
      popularityBonus +
      exactBonus +
      lowViewPenalty;

    rankedGroups.push(group);
  }

  rankedGroups.sort((a, b) => b.compositeScore - a.compositeScore);
  if (rankedGroups.length === 0) return [];

  const topScore = rankedGroups[0].compositeScore;
  const results: SongSearchResult[] = [];

  for (const group of rankedGroups) {
    if (results.length >= limit) break;

    // Drop noisy low-view stragglers far below a strong mainstream winner
    if (
      results.length >= 1 &&
      group.candidates.length === 1 &&
      group.maxViews > 0 &&
      group.maxViews < 10000 &&
      topScore - group.compositeScore > 0.5
    ) {
      continue;
    }

    // Pick best representative video: highest viewCount among items with a real artist
    const sortedCands = [...group.candidates].sort((a, b) => {
      if (a.hasRealArtist !== b.hasRealArtist) {
        return a.hasRealArtist ? -1 : 1;
      }
      if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount;
      return a.rankIndex - b.rankIndex;
    });

    const best = sortedCands[0];
    const bestDiacriticTitle =
      group.candidates.find((c) => VIETNAMESE_DIACRITIC_REGEX.test(c.song.title))
        ?.song.title ?? best.song.title;
    const bestLyricCand = group.candidates.find((c) => c.exactLyricOrTitle);

    results.push({
      ...best.song,
      title: bestDiacriticTitle,
      matchedSnippet:
        bestLyricCand?.song.matchedSnippet ?? best.song.matchedSnippet,
      score: Number(group.compositeScore.toFixed(4)),
    });
  }

  return results;
}

interface YouTubeTextRun {
  text?: string;
}

interface YouTubeTextField {
  simpleText?: string;
  runs?: YouTubeTextRun[];
  accessibility?: {
    accessibilityData?: {
      label?: string;
    };
  };
}

interface YouTubeWebVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  description: string;
  viewCount: number;
  durationSec: number | null;
}

function readYouTubeText(field?: YouTubeTextField): string {
  if (!field) return '';
  if (typeof field.simpleText === 'string' && field.simpleText.trim()) {
    return field.simpleText.trim();
  }
  if (Array.isArray(field.runs) && field.runs.length > 0) {
    return field.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function parseClockDurationToSeconds(text?: string): number | null {
  if (!text) return null;
  const parts = text
    .trim()
    .split(':')
    .map((p) => parseInt(p.replace(/[^\d]/g, ''), 10));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function parseHumanViewCount(raw?: string): number {
  if (!raw) return 0;
  const norm = normalizeVietnamese(raw);
  if (!norm || norm.includes('khong co') || norm.includes('no view')) return 0;

  // Compact Vietnamese/English shorthand: "10 triệu", "1,3 tr", "82 nghìn", "4.1M", "850K"
  const compactMatch = norm.match(
    /(\d+(?:[.,]\d+)?)\s*(ty|t\b|b\b|trieu|tr\b|m\b|nghin|ngan|n\b|k\b)/i
  );
  if (compactMatch) {
    const num = parseFloat(compactMatch[1].replace(',', '.'));
    const unit = compactMatch[2].toLowerCase();
    if (Number.isFinite(num)) {
      if (unit === 'ty' || unit === 't' || unit === 'b') {
        return Math.round(num * 1_000_000_000);
      }
      if (unit === 'trieu' || unit === 'tr' || unit === 'm') {
        return Math.round(num * 1_000_000);
      }
      if (unit === 'nghin' || unit === 'ngan' || unit === 'n' || unit === 'k') {
        return Math.round(num * 1_000);
      }
    }
  }

  // Exact formatted integers: "10.171.821 lượt xem" or "1,362,496 views"
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function extractYtInitialDataJson(html: string): Record<string, unknown> | null {
  // Desktop format: var ytInitialData = {...};</script>
  const desktopMarkers = ['var ytInitialData = ', 'window["ytInitialData"] = '];
  for (const marker of desktopMarkers) {
    const start = html.indexOf(marker);
    if (start !== -1) {
      const jsonStart = start + marker.length;
      const scriptEnd = html.indexOf('</script>', jsonStart);
      if (scriptEnd !== -1) {
        const raw = html.slice(jsonStart, scriptEnd).trim().replace(/;+\s*$/, '');
        if (raw.startsWith('{')) {
          try {
            return JSON.parse(raw) as Record<string, unknown>;
          } catch {
            // Try fallback formats
          }
        }
      }
    }
  }

  // Mobile format: var ytInitialData = '\x7b...\x7d';</script>
  const mobileMarker = "ytInitialData = '";
  const mobileStart = html.indexOf(mobileMarker);
  if (mobileStart !== -1) {
    const payloadStart = mobileStart + mobileMarker.length;
    const payloadEnd = html.indexOf("';", payloadStart);
    if (payloadEnd !== -1) {
      try {
        const decoded = html
          .slice(payloadStart, payloadEnd)
          .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) =>
            String.fromCharCode(parseInt(hex, 16))
          )
          .replace(/\\\\/g, '\\');
        return JSON.parse(decoded) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
  }

  return null;
}

function extractYouTubeWebVideos(
  data: Record<string, unknown>,
  maxItems = 18
): YouTubeWebVideoItem[] {
  const contents = data.contents as Record<string, unknown> | undefined;
  const desktopRoot = contents?.twoColumnSearchResultsRenderer as
    | Record<string, unknown>
    | undefined;
  const primaryContents = desktopRoot?.primaryContents as
    | Record<string, unknown>
    | undefined;
  const sectionList =
    (primaryContents?.sectionListRenderer as Record<string, unknown> | undefined) ??
    (contents?.sectionListRenderer as Record<string, unknown> | undefined);
  const sections = Array.isArray(sectionList?.contents)
    ? (sectionList.contents as Array<Record<string, unknown>>)
    : [];

  const videos: YouTubeWebVideoItem[] = [];
  const seenIds = new Set<string>();

  for (const section of sections) {
    const itemSection = section?.itemSectionRenderer as
      | Record<string, unknown>
      | undefined;
    const items = Array.isArray(itemSection?.contents)
      ? (itemSection.contents as Array<Record<string, unknown>>)
      : [];

    for (const entry of items) {
      if (videos.length >= maxItems) break;
      const renderer = (entry?.videoRenderer ??
        entry?.videoWithContextRenderer ??
        entry?.compactVideoRenderer) as Record<string, unknown> | undefined;
      const videoId =
        typeof renderer?.videoId === 'string' ? renderer.videoId.trim() : '';
      if (!videoId || seenIds.has(videoId)) continue;

      const title =
        readYouTubeText(renderer?.title as YouTubeTextField | undefined) ||
        readYouTubeText(renderer?.headline as YouTubeTextField | undefined);
      if (!title) continue;

      const channelTitle =
        readYouTubeText(renderer?.ownerText as YouTubeTextField | undefined) ||
        readYouTubeText(renderer?.longBylineText as YouTubeTextField | undefined) ||
        readYouTubeText(renderer?.shortBylineText as YouTubeTextField | undefined);

      const snippetArr = Array.isArray(renderer?.detailedMetadataSnippets)
        ? (renderer.detailedMetadataSnippets as Array<Record<string, unknown>>)
        : [];
      const firstSnippet = snippetArr[0]?.snippetText as
        | YouTubeTextField
        | undefined;
      const description =
        readYouTubeText(firstSnippet) ||
        readYouTubeText(renderer?.descriptionSnippet as YouTubeTextField | undefined);

      const viewField =
        (renderer?.viewCountText as YouTubeTextField | undefined) ??
        (renderer?.shortViewCountText as YouTubeTextField | undefined);
      const viewLabel =
        readYouTubeText(viewField) ||
        viewField?.accessibility?.accessibilityData?.label ||
        '';
      const lengthLabel = readYouTubeText(
        renderer?.lengthText as YouTubeTextField | undefined
      );

      seenIds.add(videoId);
      videos.push({
        videoId,
        title,
        channelTitle,
        description,
        viewCount: parseHumanViewCount(viewLabel),
        durationSec: parseClockDurationToSeconds(lengthLabel),
      });
    }
  }

  return videos;
}

/**
 * Primary engine (tier 1): Official YouTube Data API v3 (`q + " karaoke"`),
 * enriched with real viewCount & duration statistics so the most popular,
 * genuine main songs always rank at the very top.
 */
async function searchYouTubeDataApiV3(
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
      category === 'foreign_vn' ? 'nhạc ngoại lời việt karaoke' : 'karaoke';
    const searchQuery = `${query} ${suffix}`.trim();
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      regionCode: 'VN',
      relevanceLanguage: 'vi',
      maxResults: '15',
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
    if (items.length === 0) return [];

    const videoIds = items
      .map((item) => item.id?.videoId)
      .filter((id): id is string => Boolean(id));

    const metricsMap = await fetchYouTubeVideoMetrics(videoIds, signal);
    if (signal?.aborted) return [];

    const candidates: ParsedYouTubeCandidate[] = [];
    for (let i = 0; i < items.length; i += 1) {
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
        item.snippet?.description,
        metricsMap.get(videoId)
      );
      if (parsed) {
        parsed.rankIndex = i;
        candidates.push(parsed);
      }
    }

    return groupAndRankYouTubeCandidates(candidates, limit);
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

/**
 * Seamless zero-key YouTube fallback for iOS/Codemagic/local builds where
 * EXPO_PUBLIC_YOUTUBE_API_KEY is not injected (or if Data API v3 quota is exhausted).
 * Feeds directly into the exact same cleaning, viewCount ranking, and artist parser.
 */
async function searchYouTubePublicFallback(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const { controller, cleanup } = createLinkedController(
    signal,
    REQUEST_TIMEOUT_MS + 1000
  );
  try {
    const suffix =
      category === 'foreign_vn' ? 'nhạc ngoại lời việt karaoke' : 'karaoke';
    const searchQuery = `${query} ${suffix}`.trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      searchQuery
    )}&hl=vi&gl=VN`;

    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.5',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const html = await resp.text();
    if (signal?.aborted) return [];

    const data = extractYtInitialDataJson(html);
    if (!data) return [];

    const webVideos = extractYouTubeWebVideos(data, 18);
    if (webVideos.length === 0) return [];

    const candidates: ParsedYouTubeCandidate[] = [];
    for (let i = 0; i < webVideos.length; i += 1) {
      const item = webVideos[i];
      const parsed = parseYouTubeApiItemToSong(
        item.title,
        item.channelTitle,
        query,
        category,
        item.videoId,
        undefined,
        item.description,
        {
          viewCount: item.viewCount,
          durationSec: item.durationSec,
        }
      );
      if (parsed) {
        parsed.rankIndex = i;
        candidates.push(parsed);
      }
    }

    return groupAndRankYouTubeCandidates(candidates, limit);
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

async function searchYouTubePrimary(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const apiHits = await searchYouTubeDataApiV3(query, category, limit, signal);
  if (apiHits.length > 0 || signal?.aborted) {
    return apiHits;
  }
  return searchYouTubePublicFallback(query, category, limit, signal);
}

/**
 * Looks up official main artist name on Apple iTunes Vietnam for top YouTube
 * songs whose karaoke video titles omitted the singer (e.g., "Cô Hàng Xóm" -> "Quang Lê").
 */
async function enrichMissingArtistFromITunes(
  song: SongSearchResult,
  signal?: AbortSignal
): Promise<SongSearchResult> {
  if (song.artists[0] && song.artists[0] !== 'Nhiều ca sĩ') {
    return song;
  }

  const { controller, cleanup } = createLinkedController(signal, 2200);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      song.title
    )}&country=vn&media=music&entity=song&limit=5`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return song;

    const data = (await resp.json()) as ITunesResponse;
    const normSongTitle = normalizeVietnamese(song.title);

    for (const track of data.results ?? []) {
      const trackTitle = normalizeVietnamese(
        truncateSongTitleAtMetadata(track.trackName ?? '')
      );
      const artistRaw = track.artistName?.trim() ?? '';
      if (!trackTitle || !artistRaw) continue;

      if (
        trackTitle === normSongTitle ||
        trackTitle.includes(normSongTitle) ||
        normSongTitle.includes(trackTitle)
      ) {
        const parsedArtists = parseArtistList(artistRaw);
        if (parsedArtists.length > 0) {
          return {
            ...song,
            artists: parsedArtists,
          };
        }
      }
    }
    return song;
  } catch {
    return song;
  } finally {
    cleanup();
  }
}

/**
 * Secondary source: Official LRCLIB public lyrics search API.
 * Ranked below YouTube primary hits unless YouTube has sparse results.
 */
async function searchLrcLibSecondary(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const { controller, cleanup } = createLinkedController(signal, 3200);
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

      if (!lyricMatch && titleScore < 70 && artistScore < 85) {
        continue;
      }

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

      const cleanTitle = toSmartTitleCase(
        truncateSongTitleAtMetadata(rawTitle) || rawTitle
      );
      if (cleanTitle.length < 2 || cleanTitle.length > 62) continue;

      const artists = parseArtistList(item.artistName ?? '');

      // Keep secondary scores below YouTube primary tier (which starts at >= 1.0)
      let score = 0.72;
      if (lyricMatch?.exactPhrase) {
        score = isVietnameseTrack ? 0.92 : 0.84;
      } else if (titleScore >= 100) {
        score = 0.88;
      } else if (lyricMatch) {
        score = 0.74 + lyricMatch.overlapRatio * 0.1;
      }

      results.push({
        id: `lrc-${item.id ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet:
          lyricMatch?.snippet ?? formatSingleLineSnippet(query, 90),
        matchSource: lyricMatch
          ? 'lyrics'
          : titleScore >= artistScore
          ? 'title'
          : 'artist',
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
 * Secondary source: Official Apple iTunes Vietnam music catalog (title/artist).
 */
async function searchITunesVietnamSecondary(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  if (tokenizeNormalized(query).length >= 6) return [];

  const { controller, cleanup } = createLinkedController(signal, 3000);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&country=vn&media=music&entity=song&limit=${Math.min(limit, 6)}`;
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

      const cleanTitle = toSmartTitleCase(
        truncateSongTitleAtMetadata(rawTitle) || rawTitle
      );
      if (cleanTitle.length < 2 || cleanTitle.length > 62) continue;

      const artistRaw = item.artistName ?? '';
      const titleScore = scoreTextMatch(cleanTitle, query);
      const artistScore = scoreTextMatch(artistRaw, query);

      if (titleScore < 65 && artistScore < 85) continue;

      const songCat = detectCategory(`${rawTitle} ${artistRaw}`, category);
      if (category !== 'all' && songCat !== category) continue;

      const artists = parseArtistList(artistRaw);
      const baseScore =
        titleScore >= 100 ? 0.89 : titleScore >= 70 ? 0.78 : 0.72;

      results.push({
        id: `itn-${item.trackId ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.55, baseScore - i * 0.02),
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

/**
 * Secondary source: Official Deezer public track search API (sorted by rank).
 */
async function searchDeezerSecondary(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  if (tokenizeNormalized(query).length >= 6) return [];

  const { controller, cleanup } = createLinkedController(signal, 3000);
  try {
    const url = `https://api.deezer.com/search/track?q=${encodeURIComponent(
      query
    )}&limit=${Math.min(limit, 6)}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const payload = (await resp.json()) as DeezerResponse;
    const rows = [...(payload.data ?? [])].sort(
      (a, b) => (b.rank ?? 0) - (a.rank ?? 0)
    );
    const results: SongSearchResult[] = [];

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = (item.title_short || item.title || '').trim();
      if (!rawTitle) continue;

      const cleanTitle = toSmartTitleCase(
        truncateSongTitleAtMetadata(rawTitle) || rawTitle
      );
      if (cleanTitle.length < 2 || cleanTitle.length > 62) continue;

      const artistName = item.artist?.name?.trim() || '';
      const titleScore = scoreTextMatch(cleanTitle, query);
      const artistScore = scoreTextMatch(artistName, query);

      if (titleScore < 65 && artistScore < 85) continue;

      const songCat = detectCategory(`${rawTitle} ${artistName}`, category);
      if (category !== 'all' && songCat !== category) continue;

      const artists = parseArtistList(artistName);
      const baseScore =
        titleScore >= 100 ? 0.87 : titleScore >= 70 ? 0.76 : 0.7;

      results.push({
        id: `dzr-${item.id ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: formatSingleLineSnippet(query, 90),
        matchSource: titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.55, baseScore - i * 0.02),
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

function mergeYouTubeFirst(
  youtubeHits: SongSearchResult[],
  secondaryHits: SongSearchResult[],
  limit: number
): SongSearchResult[] {
  const byTitleKey = new Map<string, SongSearchResult>();

  // 1. Place YouTube popularity-ranked hits first
  for (const yt of youtubeHits) {
    const key = normalizeVietnamese(yt.title);
    if (!key || key.length < 2) continue;
    if (!byTitleKey.has(key)) {
      byTitleKey.set(key, yt);
    }
  }

  // 2. Use secondary official music catalogs to confirm & enrich YouTube singers,
  //    or append strictly below YouTube hits when YouTube has sparse results
  for (const sec of secondaryHits) {
    const key = normalizeVietnamese(sec.title);
    if (!key || key.length < 2) continue;

    const existing = byTitleKey.get(key);
    if (existing) {
      // Cross-catalog confirmation boosts confidence & fills missing singer name
      const improvedArtists =
        existing.artists[0] === 'Nhiều ca sĩ' &&
        sec.artists[0] &&
        sec.artists[0] !== 'Nhiều ca sĩ'
          ? sec.artists
          : existing.artists;
      byTitleKey.set(key, {
        ...existing,
        artists: improvedArtists,
        score: existing.score + 0.14,
      });
    } else if (youtubeHits.length < 4) {
      byTitleKey.set(key, sec);
    }
  }

  return Array.from(byTitleKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * YouTube-first silent online search pipeline:
 * 1) Queries YouTube (`${query} karaoke`) + fetches real viewCount & duration
 *    to surface popular, genuine main songs first.
 * 2) Enriches missing official artist names (e.g., "Cô Hàng Xóm" -> "Quang Lê")
 *    and uses LRCLIB / iTunes Vietnam / Deezer strictly as secondary fallback.
 */
export async function searchSongsSilentlyOnline(
  rawQuery: string,
  category: FilterCategory = 'all',
  limit = 8,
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
    const [ytResults, lrcResults, itunesResults, deezerResults] =
      await Promise.all([
        searchYouTubePrimary(query, category, limit, signal),
        searchLrcLibSecondary(query, category, 5, signal),
        searchITunesVietnamSecondary(query, category, 5, signal),
        searchDeezerSecondary(query, category, 5, signal),
      ]);

    if (signal?.aborted) return [];

    // Enrich top 3 YouTube main songs if their karaoke titles omitted the singer
    const enrichedYt = await Promise.all(
      ytResults.map((song, idx) =>
        idx < 3 && song.artists[0] === 'Nhiều ca sĩ'
          ? enrichMissingArtistFromITunes(song, signal)
          : Promise.resolve(song)
      )
    );

    if (signal?.aborted) return [];

    const merged = mergeYouTubeFirst(
      enrichedYt,
      [...lrcResults, ...itunesResults, ...deezerResults],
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
