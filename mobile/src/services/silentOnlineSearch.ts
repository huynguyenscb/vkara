import type {
  FilterCategory,
  SongCategory,
  SongSearchResult,
} from '../types/song';
import {
  formatSingleLineSnippet,
  levenshtein,
  normalizeVietnamese,
  scoreTextMatch,
  tokenizeNormalized,
} from '../utils/vietnameseSearch';

const GOOGLE_LYRIC_LOOKUP_ENDPOINT = 'https://vkara.pages.dev/api/lyric-lookup';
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

export type ArtistConfidence = 'official' | 'title' | 'channel' | 'none';

export interface ParsedYouTubeCandidate {
  song: SongSearchResult;
  viewCount: number;
  rankIndex: number;
  hasRealArtist: boolean;
  artistConfidence: ArtistConfidence;
  artistMatchesQuery: boolean;
  exactLyricOrTitle: boolean;
  hasPartialEvidence: boolean;
  queryWordCoverage: number;
}

const searchCache = new Map<string, CacheEntry>();

// Filter out non-main-song uploads: compilations, instrumental covers, shorts, vlogs, spam
const EXCLUDED_VIDEO_PATTERN =
  /\b(tuyen tap|lien khuc|nonstop|medley|top\s*\d+|nhac hay nhat|nhac che|parody|mix\s*\d+|full album|playlist|reaction|review|huong dan|podcast|livestream|1 gio|2 gio|3 gio|\d+\s*tieng|shorts|mashup|guitar solo|piano cover|sao truc|dan tranh|dan bau|violin cover|beatbox|vlog|tiktok|lofi|speed up|slowed|nightcore|8d audio|nhac khong loi|instrumental only|thieu giong|doc tau)\b/i;

const FOREIGN_VN_PATTERN =
  /\b(nhac hoa loi viet|nhac ngoai loi viet|nhac trung loi viet|nhac han loi viet|nhac anh loi viet|nhac phap loi viet|nhac nhat loi viet|nhac thai loi viet|nhac hoa|nhac ngoai|loi viet)\b/i;

// Channel or uploader words that should NEVER be displayed as the singer name
const NON_SINGER_CHANNEL_PATTERN =
  /\b(karaoke|beat|nhac song|nhac cong|organ|official|music|channel|tv|media|entertainment|records|studio|lyrics?|vietnam|bolero|am nhac|giai tri|top\s*hits|guitar|piano|acoustic|solo|band|group|production|audio|video|hd|4k|remix|dj|tiktok|hot|ban goc|ban chuan|phoi moi|de hat|tone nam|tone nu|tong nam|tong nu|song ca|cover|livetour|liveshow|remake|co be|khong be|tim kiem|nhieu nhat|hay nhat|moi nhat|pho bien|ca khuc|nhac tre|nhac vang|tru tinh|loi bai hat|trieu view|chinh thuc|youtube|album|visualizer|composer|tac gia|sang tac|trinh bay)\b/i;

// Promo / spam lines in YouTube descriptions that must never appear as lyric snippets
const PROMO_LINE_PATTERN =
  /(https?:\/\/|www\.|\.com\b|\.vn\b|\.ee\b|shope\.ee|shopee|lazada|facebook|fb\.com|zalo|tiktok|instagram|dang ky|subscribe|ung ho|ban quyen|lien he|booking|email|gmail|donate|momo|stk\b|so tai khoan|#|➡️|➥|►|▻|⏭|⏩|★|☆)/i;

// YouTube description lines that are video title headers or credits, NOT actual song lyrics
const METADATA_SNIPPET_LINE_PATTERN =
  /\b(karaoke|tone\s*(?:nam|nu)|tong\s*(?:nam|nu)|beat\s*(?:goc|chuan|moi|hay)|nhac\s*song|produced\s*by|composer|visualizer|official\s*(?:mv|video|audio)|video\s*goc|tac\s*gia|sang\s*tac|trinh\s*bay|bai\s*hat\s*:|ca\s*si\s*:|album\s+\w|nhac\s*tre|nhac\s*tru\s*tinh|remake|livetour|liveshow)\b/i;

// Trailing metadata markers that commonly follow the real Vietnamese song title on YouTube
const TRAILING_TITLE_CUT_REGEX =
  /(?:^|\s+)(?:karaoke|full\s*tone\s*(?:nam|nu|nữ)|full\b|tone\s*(?:nam|nu|nữ)|tong\s*(?:nam|nu|nữ)|tông\s*(?:nam|nu|nữ)|beat\s*(?:chuan|chuẩn|goc|gốc|hay|chat|chất|moi|mới)?|nhac\s*song|nhạc\s*sống|song\s*ca|remix|lofi|cha\s*cha|bolero|official\s*(?:mv|music\s*video|audio|lyric)?|mv\s*official|lyric\s*video|lyrics?|video\s*4k|full\s*hd|4k|1080p|ban\s*(?:goc|gốc|chuan|chuẩn|hot|ai)|bản\s*(?:gốc|chuẩn|hot|ai)|chat\s*luong\s*(?:goc|cao)|chất\s*lượng\s*(?:gốc|cao)|phoi\s*moi|phối\s*mới|de\s*hat|dễ\s*hát|de\s*hát|dể\s*hát|co\s*loi|có\s*lời|khong\s*loi|không\s*lời|co\s*be|có\s*bè|cover|guitar|organ|nhac\s*tre|nhạc\s*trẻ|nhac\s*tru\s*tinh|nhạc\s*trữ\s*tình|live|livetour|liveshow|remake|(?:piano|author|acoustic|lofi|remix|karaoke|instrumental|ballad)\s*version|feat\.?\s+|ft\.?\s+)(?![\p{L}\p{N}])/iu;

const BRACKET_METADATA_PATTERN =
  /\b(karaoke|tone|tong|beat|official|mv|hd|4k|1080p|lyric|lyrics|remix|remake|cover|live|livetour|liveshow|pop|bolero|ballad|acoustic|nhac\s*song|song\s*ca|ban\s*goc|ban\s*chuan|co\s*be|co\s*loi|khong\s*loi|full|de\s*hat|audio|video|visualizer|prod|st|sang\s*tac|20\d{2}|19\d{2}|rebirth|feat|ft)\b/i;

// Exclude medleys/compilations/instrumentals from official catalog sources (iTunes/Deezer)
const CATALOG_EXCLUDED_TITLE_PATTERN =
  /(?:^|\s)(?:lk|lien khuc|medley|nonstop|tuyen tap|nhac che|mashup|full album|nhac khong loi|instrumental|karaoke|parody|top\s*\d+|mix\s*\d+)(?:\s|$|:|-)/i;

function isExactNormalizedPhraseMatch(haystack: string, needle: string): boolean {
  const h = normalizeVietnamese(haystack);
  const n = normalizeVietnamese(needle);
  if (!h || !n) return false;
  return (` ${h} `).includes(` ${n} `);
}

function isArtistStyleQuery(query: string): boolean {
  const tokens = tokenizeNormalized(query);
  return tokens.length >= 1 && tokens.length <= 4;
}

const PURE_METADATA_WORDS = new Set([
  'karaoke',
  'full',
  'tone',
  'tong',
  'nam',
  'nu',
  'beat',
  'goc',
  'chuan',
  'official',
  'mv',
  'music',
  'video',
  'audio',
  'lyric',
  'lyrics',
  'hd',
  '4k',
  '1080p',
  'remix',
  'remake',
  'cover',
  'live',
  'livetour',
  'liveshow',
  'nhac',
  'song',
  'ca',
  'co',
  'loi',
  'khong',
  'be',
  'pop',
  'bolero',
  'ballad',
  'acoustic',
]);

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const OFFICIAL_CHANNEL_HINT_REGEX = /\b(official|vevo|topic)\b/i;

function isPureMetadataText(text: string): boolean {
  const tokens = normalizeVietnamese(text).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((token) => PURE_METADATA_WORDS.has(token));
}

function isMetadataBracketContent(inner: string): boolean {
  const norm = normalizeVietnamese(inner);
  if (!norm) return true;
  if (isPureMetadataText(norm)) return true;
  return BRACKET_METADATA_PATTERN.test(norm);
}

/**
 * Strips bracketed metadata tags like "[KARAOKE]", "(Tone Nữ)", "[Official MV]"
 * while UNWRAPPING bracketed real song titles like "[Chuyện tình không dĩ vãng]".
 */
function stripMetadataBracketsOnly(text: string): string {
  return text
    .replace(/\[([^\]]*)\]/g, (_, inner: string) =>
      isMetadataBracketContent(inner) ? ' ' : ` ${inner} `
    )
    .replace(/\(([^)]*)\)/g, (_, inner: string) =>
      isMetadataBracketContent(inner) ? ' ' : ` ${inner} `
    )
    .replace(/【([^】]*)】/g, (_, inner: string) =>
      isMetadataBracketContent(inner) ? ' ' : ` ${inner} `
    )
    .replace(/《([^》]*)》/g, (_, inner: string) =>
      isMetadataBracketContent(inner) ? ' ' : ` ${inner} `
    )
    .replace(/\([^)]*$/g, ' ')
    .replace(/\[[^\]]*$/g, ' ');
}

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
      .replace(
        /^\s*(?:\[([^\]]*)\]|【([^】]*)】|\(([^)]*)\))\s*/,
        (full, a?: string, b?: string, c?: string) => {
          const inner = a ?? b ?? c ?? '';
          return isMetadataBracketContent(inner) ? '' : full;
        }
      )
      .replace(
        /^\s*(?:karaoke(?:\s+nh[ạa]c\s+s[ốo]ng)?(?:\s+full)?(?:\s+(?:tone|t[ôo]ng)\s*(?:nam|n[ữư]))?|full\s+(?:tone|t[ôo]ng)\s*(?:nam|n[ữư])|(?:tone|t[ôo]ng)\s*(?:nam|n[ữư])|nh[ạa]c\s+s[ốo]ng|beat(?:\s+(?:chu[ẩa]n|g[ốo]c))?|lyrics?(?:\s+video)?|official\s*(?:mv|music\s*video|audio|lyric\s*video)?|mv\s*official|mv|b[àa]i\s+h[áa]t|ca\s+kh[úu]c)\s*[:|\-–—]?\s*/i,
        ''
      )
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

function cleanNoiseSegment(segment: string): string {
  return stripMetadataBracketsOnly(stripLeadingPrefixes(segment))
    .replace(
      /\b(?:karaoke|full\s*tone\s*(?:nam|nu|nữ)|tone\s*(?:nam|nu|nữ)|tong\s*(?:nam|nu|nữ)|tông\s*(?:nam|nu|nữ)|beat\s*(?:chuan|chuẩn|goc|gốc|hay|chat|chất|moi|mới)?|official\s*(?:mv|music\s*video|lyric\s*video|lyrics?|audio|visualizer)?|mv\s*official|lyric\s*video|lyrics?|co\s*loi|có\s*lời|khong\s*loi|không\s*lời|chat\s*luong\s*(?:goc|cao)|chất\s*lượng\s*(?:gốc|cao)|nhac\s*song|nhạc\s*sống|song\s*ca|remix|remake|cover|live|livetour|liveshow|full\s*hd|full|4k|hd|1080p|hq|audio|video|prod\.?\s*[\w\s]+)(?![\p{L}\p{N}])/giu,
      ' '
    )
    .replace(/[#🎵🎶🎤❤️🔥✨★☆•➡️➥►▻⏭⏩]+/g, ' ')
    .replace(/\s*[-–—|/:,]+\s*$/g, '')
    .replace(/^\s*[-–—|/:,]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function truncateSongTitleAtMetadata(segment: string): string {
  let out = stripMetadataBracketsOnly(stripLeadingPrefixes(segment))
    .replace(/[#🎵🎶🎤❤️🔥✨★☆•➡️➥►▻⏭⏩]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const cutMatch = out.match(TRAILING_TITLE_CUT_REGEX);
  if (cutMatch && typeof cutMatch.index === 'number') {
    if (cutMatch.index === 0) {
      out = '';
    } else if (cutMatch.index >= 2) {
      out = out.slice(0, cutMatch.index).trim();
    }
  }

  out = out
    .replace(/\s*[-–—|/:,.]+\s*$/g, '')
    .replace(/\s+I$/g, '')
    .replace(/^\s*[-–—|/:,]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return isPureMetadataText(out) ? '' : out;
}

function isLikelyRealArtist(raw: string): boolean {
  const cleaned = raw.trim();
  if (cleaned.length < 2 || cleaned.length > 34) return false;
  if (/[_@#()[\]|–—]|https?:|\d{2,}/.test(cleaned)) return false;
  // Reject lowercase descriptive sentence fragments (e.g., "được tìm kiếm nhiều nhất")
  const rawWords = cleaned.split(/\s+/).filter(Boolean);
  if (
    rawWords.length >= 3 &&
    rawWords.every((w) => w === w.toLocaleLowerCase('vi-VN'))
  ) {
    return false;
  }
  const norm = normalizeVietnamese(cleaned);
  if (!norm || norm.length < 2) return false;
  if (NON_SINGER_CHANNEL_PATTERN.test(norm)) return false;
  const words = norm.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 4) return false;
  return true;
}

function parseArtistList(raw: string): string[] {
  const stripped = raw
    .replace(
      /^\s*(?:ca\s*s[ĩi]|cs\.?|tr[ìi]nh\s*b[àa]y|st|s[áa]ng\s*t[áa]c|t[áa]c\s*gi[ảa])\s*[:.\-]?\s*/i,
      ''
    )
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\([^)]*$/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\[[^\]]*$/g, ' ')
    .trim();
  const cut = stripped.match(TRAILING_TITLE_CUT_REGEX);
  const candidate =
    cut && typeof cut.index === 'number' && cut.index >= 2
      ? stripped.slice(0, cut.index).trim()
      : stripped;

  return candidate
    .split(/\s*(?:&|,|\/|\bv[àa]\b|\bft\.?|\bfeat\.?|\bx\b)\s*/i)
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

function extractSnippetWindow(line: string, query: string): string {
  const clean = line.replace(/\s+/g, ' ').trim();
  if (clean.length <= 92) {
    return formatSingleLineSnippet(clean, 92);
  }
  const qNorm = normalizeVietnamese(query);
  const words = clean.split(' ');
  const normWords = words.map((w) => normalizeVietnamese(w));
  const qFirst = qNorm.split(' ')[0] ?? '';

  let anchorIdx = 0;
  for (let i = 0; i < normWords.length; i += 1) {
    if (qFirst && normWords[i].startsWith(qFirst)) {
      anchorIdx = Math.max(0, i - 2);
      break;
    }
  }

  const windowSlice = words.slice(anchorIdx, anchorIdx + 16).join(' ');
  return formatSingleLineSnippet(windowSlice, 92);
}

function extractMatchingLyricLine(
  text: string | undefined,
  query: string,
  ignoreTitle?: string
): { snippet: string; exactPhrase: boolean; overlapRatio: number } | null {
  if (!text) return null;
  const qNorm = normalizeVietnamese(query);
  const qTokens = tokenizeNormalized(query).filter((t) => t.length >= 2);
  if (!qNorm || qTokens.length === 0) return null;

  const ignoreTitleNorm = ignoreTitle ? normalizeVietnamese(ignoreTitle) : '';

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\[[\d:.]+\]\s*/, '').replace(/^\[ĐK:?\]\s*/i, '').trim())
    .filter((line) => {
      if (line.length < 6) return false;
      if (PROMO_LINE_PATTERN.test(line)) return false;
      if (line.includes('|')) return false;
      const normLine = normalizeVietnamese(line);
      if (METADATA_SNIPPET_LINE_PATTERN.test(normLine)) return false;
      if (ignoreTitleNorm && normLine === ignoreTitleNorm) return false;
      return true;
    });

  let bestLine: string | null = null;
  let bestRatio = 0;

  for (const line of lines) {
    const lineNorm = normalizeVietnamese(line);
    if (lineNorm.includes(qNorm)) {
      return {
        snippet: extractSnippetWindow(line, query),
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

  const minRequired = qTokens.length <= 2 ? 0.99 : 0.72;
  if (bestLine && bestRatio >= minRequired) {
    return {
      snippet: extractSnippetWindow(bestLine, query),
      exactPhrase: false,
      overlapRatio: bestRatio,
    };
  }

  return null;
}

function computeQueryWordCoverage(corpus: string, query: string): number {
  const qTokens = tokenizeNormalized(query).filter((t) => t.length >= 2);
  if (qTokens.length === 0) return 0;
  const corpusNorm = normalizeVietnamese(corpus);
  if (!corpusNorm) return 0;
  if (corpusNorm.includes(normalizeVietnamese(query))) return 1;
  let hits = 0;
  for (const t of qTokens) {
    if (corpusNorm.includes(t)) hits += 1;
  }
  return hits / qTokens.length;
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

  // Detect if the first pipe segment is actually the artist/channel/composer name
  // (e.g., "THE MEN | CHỈ VÌ ANH QUÁ YÊU EM Karaoke" or "Tăng Duy Tân | Tùng Dương - TÁI SINH")
  const cleanedChannelNorm = normalizeVietnamese(
    cleanNoiseSegment(decodedChannel)
  );
  let primaryIndex = 0;
  let leadingArtistPart: string | null = null;

  if (rawPipeParts.length > 1) {
    const firstPart = rawPipeParts[0];
    const firstCleanedTitle = truncateSongTitleAtMetadata(firstPart);
    const firstNorm = normalizeVietnamese(cleanNoiseSegment(firstPart));
    const firstMatchesChannel =
      Boolean(firstNorm) &&
      Boolean(cleanedChannelNorm) &&
      (cleanedChannelNorm === firstNorm ||
        cleanedChannelNorm.startsWith(`${firstNorm} `) ||
        firstNorm.startsWith(`${cleanedChannelNorm} `));

    const firstQueryScore = scoreTextMatch(firstCleanedTitle || firstPart, query);
    const betterQueryIdx =
      firstQueryScore < 60
        ? rawPipeParts.findIndex((part, idx) => {
            if (idx === 0) return false;
            const cleaned = truncateSongTitleAtMetadata(part);
            return cleaned.length >= 2 && scoreTextMatch(cleaned, query) >= 80;
          })
        : -1;

    if (betterQueryIdx > 0) {
      leadingArtistPart = firstPart;
      primaryIndex = betterQueryIdx;
    } else if (firstCleanedTitle.length < 2 || firstMatchesChannel) {
      const nextIdx = rawPipeParts.findIndex(
        (part, idx) => idx > 0 && truncateSongTitleAtMetadata(part).length >= 2
      );
      if (nextIdx > 0) {
        if (firstMatchesChannel) {
          leadingArtistPart = firstPart;
        }
        primaryIndex = nextIdx;
      }
    }
  }

  let primaryRaw = rawPipeParts[primaryIndex] ?? decodedTitle;
  let extraTitleLyricText = '';

  // Split lyric teaser after ellipsis in YouTube titles:
  // e.g., "(KARAOKE TONE NỮ) CHỈ VÌ ANH QUÁ YÊU EM... Tìm ai đó khác đi không phải là anh"
  const ellipsisIdx = primaryRaw.search(/\s*(?:\.\.\.|…)\s*/);
  if (ellipsisIdx >= 3) {
    const beforeEllipsis = primaryRaw.slice(0, ellipsisIdx).trim();
    const afterEllipsis = primaryRaw
      .slice(ellipsisIdx)
      .replace(/^\s*(?:\.\.\.|…)\s*/, '')
      .trim();
    if (truncateSongTitleAtMetadata(beforeEllipsis).length >= 2) {
      primaryRaw = beforeEllipsis;
      extraTitleLyricText = afterEllipsis;
    }
  }

  let title = '';
  let artists: string[] = leadingArtistPart
    ? parseArtistList(leadingArtistPart)
    : [];
  let artistConfidence: ArtistConfidence =
    artists.length > 0 ? 'title' : 'none';

  // Pattern A: "Song Title - Artist" OR swapped "Artist - Song Title" OR "Lyric Phrase - Song Title"
  const strippedPrimary = stripLeadingPrefixes(primaryRaw);
  const dashMatch = strippedPrimary.match(/^(.+?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.+)$/);

  if (dashMatch) {
    const leftClean = truncateSongTitleAtMetadata(dashMatch[1]);
    const rightClean = truncateSongTitleAtMetadata(dashMatch[2]);
    const leftQueryScore = scoreTextMatch(leftClean, query);
    const rightQueryScore = scoreTextMatch(rightClean, query);
    const leftAsArtists = parseArtistList(dashMatch[1]);
    const rightAsArtists = parseArtistList(dashMatch[2]);
    const queryWordCount = tokenizeNormalized(query).length;
    const leftWordCount = tokenizeNormalized(leftClean).length;
    const rightWordCount = tokenizeNormalized(rightClean).length;

    if (
      queryWordCount >= 7 &&
      leftWordCount >= 7 &&
      leftQueryScore >= 95 &&
      rightWordCount >= 2 &&
      rightWordCount <= 5
    ) {
      // e.g. "Em ơi đừng khóc bóng tối trước mắt - Bên Trên Tầng Lầu"
      title = rightClean;
      extraTitleLyricText = extraTitleLyricText
        ? `${leftClean}\n${extraTitleLyricText}`
        : leftClean;
    } else if (
      leftQueryScore < 60 &&
      rightQueryScore >= 80 &&
      rightClean.length >= 2 &&
      leftAsArtists.length > 0
    ) {
      title = rightClean;
      artists = [...leftAsArtists, ...artists];
      artistConfidence = 'title';
    } else if (leftClean.length >= 2) {
      title = leftClean;
      if (rightAsArtists.length > 0) {
        artists = [...artists, ...rightAsArtists];
        artistConfidence = 'title';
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
          artists = [...artists, ...rightArtists];
          artistConfidence = 'title';
        }
      }
    }
  }

  // Pattern C: Clean truncated title directly
  if (!title) {
    title = truncateSongTitleAtMetadata(strippedPrimary);
  }

  // Separate trailing "ft. / feat. / x Singer" stuck onto the song title
  const featMatch = title.match(/^(.+?)\s+(?:ft\.?|feat\.?|x)\s+(.+)$/i);
  if (featMatch && featMatch[1].trim().length >= 2) {
    title = featMatch[1].trim();
    const featArtists = parseArtistList(featMatch[2]);
    if (featArtists.length > 0) {
      artists = [...artists, ...featArtists];
      artistConfidence = 'title';
    }
  }

  // Fallback to other pipe segments for artist (e.g., "| st: Nguyễn Vĩ" or "| THE MEN x THIỀU BẢO TRÂM")
  if (artists.length === 0 && rawPipeParts.length > 1) {
    for (let i = 0; i < rawPipeParts.length; i += 1) {
      if (i === primaryIndex) continue;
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
        artistConfidence = 'title';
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
    artistConfidence = 'title';
  }

  title = toSmartTitleCase(title);
  const titleWords = normalizeVietnamese(title).split(' ').filter(Boolean);
  // Reject junk titles: too short, pure numbers, pure metadata, or long clickbait sentences (> 9 words)
  if (
    title.length < 2 ||
    title.length > 62 ||
    titleWords.length === 0 ||
    titleWords.length > 9 ||
    /^\d+$/.test(title) ||
    isPureMetadataText(title)
  ) {
    return null;
  }

  // Channel fallback: on karaoke/beat uploads, ordinary channel names are karaoke beat makers
  // (e.g. "Bến Tình", "Hoàng Luân", "Đức Hải"), NOT the real singer. Only trust channel names
  // when the channel is clearly an Official/VEVO/Topic artist channel or the video is not a karaoke upload.
  const isKaraokeUpload = /\b(karaoke|beat|nhac\s*song|tone\s*(?:nam|nu)|tong\s*(?:nam|nu))\b/i.test(
    normalizeVietnamese(decodedTitle)
  );
  const isOfficialChannel = OFFICIAL_CHANNEL_HINT_REGEX.test(decodedChannel);

  if (artists.length === 0 && (isOfficialChannel || !isKaraokeUpload)) {
    const channelArtists = parseArtistList(decodedChannel);
    if (channelArtists.length > 0) {
      artists = channelArtists;
      artistConfidence = isOfficialChannel ? 'official' : 'channel';
    }
  } else if (artists.length > 0 && isOfficialChannel) {
    artistConfidence = 'official';
  }

  // Deduplicate artist list cleanly (also drop any artist string identical to the song title)
  const normTitle = normalizeVietnamese(title);
  const dedupedArtists: string[] = [];
  const seenArtists = new Set<string>();
  for (const a of artists) {
    const k = normalizeVietnamese(a);
    if (!k || k === normTitle || seenArtists.has(k)) continue;
    seenArtists.add(k);
    dedupedArtists.push(a);
    if (dedupedArtists.length >= 3) break;
  }

  const hasRealArtist = dedupedArtists.length > 0;
  if (!hasRealArtist) {
    artistConfidence = 'none';
  }
  const finalArtists = hasRealArtist ? dedupedArtists : ['Nhiều ca sĩ'];

  const fullText = `${decodedTitle} ${decodedChannel} ${decodedDesc}`;
  const category = detectCategory(fullText, requestedCategory);
  if (requestedCategory !== 'all' && category !== requestedCategory) {
    return null;
  }

  const lyricSearchCorpus = extraTitleLyricText
    ? `${extraTitleLyricText}\n${decodedDesc}`
    : decodedDesc;
  const descLyricMatch = extractMatchingLyricLine(
    lyricSearchCorpus,
    query,
    title
  );
  const titleScore = scoreTextMatch(title, query);
  const artistQueryMatch =
    isArtistStyleQuery(query) &&
    (dedupedArtists.some((a) => isExactNormalizedPhraseMatch(a, query)) ||
      isExactNormalizedPhraseMatch(decodedTitle, query));
  const exactLyricOrTitle = Boolean(
    descLyricMatch?.exactPhrase || titleScore >= 100
  );
  const hasPartialEvidence = Boolean(
    descLyricMatch || titleScore >= 65 || artistQueryMatch
  );
  const queryWordCoverage = computeQueryWordCoverage(
    `${title} ${finalArtists.join(' ')} ${extraTitleLyricText} ${decodedDesc}`,
    query
  );

  const song: SongSearchResult = {
    id: `yt-${videoId}`,
    title,
    artists: finalArtists,
    category,
    // NEVER fabricate a fake lyric snippet from the user's query when the video has no verified match
    matchedSnippet: descLyricMatch?.snippet ?? '',
    matchSource:
      artistQueryMatch && titleScore < 80 && !descLyricMatch
        ? 'artist'
        : titleScore >= 100 && !descLyricMatch
        ? 'title'
        : 'lyrics',
    score: 1.0,
    source: 'online',
    updatedAt: publishedAt || new Date().toISOString(),
  };

  return {
    song,
    viewCount: metrics?.viewCount ?? 0,
    rankIndex: 0,
    hasRealArtist,
    artistConfidence,
    artistMatchesQuery: artistQueryMatch,
    exactLyricOrTitle,
    hasPartialEvidence,
    queryWordCoverage,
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
      id: videoIds.slice(0, 40).join(','),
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
  hasArtistMatch: boolean;
  hasPartialEvidence: boolean;
  maxQueryCoverage: number;
  compositeScore: number;
}

const ARTIST_CONFIDENCE_RANK: Record<ArtistConfidence, number> = {
  official: 3,
  title: 2,
  channel: 1,
  none: 0,
};

/**
 * Groups multiple YouTube results for the same main song, folds "Song + Artist"
 * duplicate titles into the canonical song, ranks by relevance + consensus + real views,
 * and drops unrelated recommendations.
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
        hasArtistMatch: cand.artistMatchesQuery,
        hasPartialEvidence: cand.hasPartialEvidence,
        maxQueryCoverage: cand.queryWordCoverage,
        compositeScore: 0,
      });
    } else {
      existing.candidates.push(cand);
      existing.maxViews = Math.max(existing.maxViews, cand.viewCount);
      existing.totalViews += cand.viewCount;
      existing.bestRank = Math.min(existing.bestRank, cand.rankIndex);
      existing.hasExactMatch = existing.hasExactMatch || cand.exactLyricOrTitle;
      existing.hasArtistMatch =
        existing.hasArtistMatch || cand.artistMatchesQuery;
      existing.hasPartialEvidence =
        existing.hasPartialEvidence || cand.hasPartialEvidence;
      existing.maxQueryCoverage = Math.max(
        existing.maxQueryCoverage,
        cand.queryWordCoverage
      );
    }
  }

  // Fold "Song Title + Singer Name" duplicate variants (e.g. "Cô Hàng Xóm Quang Lê")
  // into the stronger base song ("Cô Hàng Xóm") while preserving the singer clue.
  const keysByLength = Array.from(groups.keys()).sort(
    (a, b) => a.length - b.length
  );
  for (const longKey of keysByLength) {
    const longGroup = groups.get(longKey);
    if (!longGroup) continue;

    for (const shortKey of keysByLength) {
      if (shortKey.length >= longKey.length) break;
      if (!longKey.startsWith(`${shortKey} `)) continue;
      const baseGroup = groups.get(shortKey);
      if (!baseGroup) continue;
      // Only fold into a clearly established base song
      if (baseGroup.candidates.length < 2 && !baseGroup.hasExactMatch) continue;

      const rawLongTitle = longGroup.candidates[0]?.song.title ?? '';
      const shortWordsCount = shortKey.split(' ').length;
      const rawSuffix = rawLongTitle
        .trim()
        .split(/\s+/)
        .slice(shortWordsCount)
        .join(' ');
      const suffixArtists = parseArtistList(rawSuffix);
      const suffixNorm = normalizeVietnamese(rawSuffix);
      const suffixLooksLikePersonOrVariant =
        suffixArtists.length > 0 &&
        suffixNorm.split(' ').length <= 3 &&
        !/\b(lay|khoc|buon|yeu|thuong|nho|ve|di|em|anh|dem|mua|xuan|tinh|doi)\b/.test(
          suffixNorm
        );

      if (suffixLooksLikePersonOrVariant || isPureMetadataText(rawSuffix)) {
        for (const c of longGroup.candidates) {
          baseGroup.candidates.push({
            ...c,
            song: {
              ...c.song,
              title: baseGroup.candidates[0].song.title,
              artists:
                suffixArtists.length > 0 ? suffixArtists : c.song.artists,
            },
            hasRealArtist:
              suffixArtists.length > 0 ? true : c.hasRealArtist,
            artistConfidence:
              suffixArtists.length > 0 ? 'title' : c.artistConfidence,
          });
          baseGroup.maxViews = Math.max(baseGroup.maxViews, c.viewCount);
          baseGroup.totalViews += c.viewCount;
          baseGroup.bestRank = Math.min(baseGroup.bestRank, c.rankIndex);
          baseGroup.hasExactMatch =
            baseGroup.hasExactMatch || c.exactLyricOrTitle;
          baseGroup.hasArtistMatch =
            baseGroup.hasArtistMatch || c.artistMatchesQuery;
          baseGroup.hasPartialEvidence =
            baseGroup.hasPartialEvidence || c.hasPartialEvidence;
          baseGroup.maxQueryCoverage = Math.max(
            baseGroup.maxQueryCoverage,
            c.queryWordCoverage
          );
        }
        groups.delete(longKey);
        break;
      }
    }
  }

  // Fold 1-edit typo title variants (e.g., "Bên Trên Tần Lầu" -> "Bên Trên Tầng Lầu")
  // into the stronger established song group.
  const groupsByStrength = Array.from(groups.values()).sort(
    (a, b) => b.candidates.length - a.candidates.length || b.maxViews - a.maxViews
  );
  for (let i = 0; i < groupsByStrength.length; i += 1) {
    const strong = groupsByStrength[i];
    if (!groups.has(strong.key) || strong.key.length < 7) continue;
    for (let j = i + 1; j < groupsByStrength.length; j += 1) {
      const weak = groupsByStrength[j];
      if (!groups.has(weak.key)) continue;
      if (weak.candidates.length > 1) continue;
      if (Math.abs(strong.key.length - weak.key.length) > 1) continue;
      if (levenshtein(strong.key, weak.key) <= 1) {
        for (const c of weak.candidates) {
          strong.candidates.push({
            ...c,
            song: { ...c.song, title: strong.candidates[0].song.title },
          });
          strong.maxViews = Math.max(strong.maxViews, c.viewCount);
          strong.totalViews += c.viewCount;
          strong.bestRank = Math.min(strong.bestRank, c.rankIndex);
          strong.hasExactMatch = strong.hasExactMatch || c.exactLyricOrTitle;
          strong.hasArtistMatch =
            strong.hasArtistMatch || c.artistMatchesQuery;
          strong.hasPartialEvidence =
            strong.hasPartialEvidence || c.hasPartialEvidence;
          strong.maxQueryCoverage = Math.max(
            strong.maxQueryCoverage,
            c.queryWordCoverage
          );
        }
        groups.delete(weak.key);
      }
    }
  }

  const artistMatchedGroupCount = Array.from(groups.values()).filter(
    (g) => g.hasArtistMatch
  ).length;
  const isArtistCatalogSearch = artistMatchedGroupCount >= 2;

  const rankedGroups: CanonicalSongGroup[] = [];
  for (const group of groups.values()) {
    const consensusCount = group.candidates.length;
    const rankScore = Math.max(0, (30 - group.bestRank) / 30) * 0.24;
    const consensusBonus = Math.min(consensusCount - 1, 5) * 0.24;

    // Never let an unrelated high-view recommendation piggyback on raw views alone
    const isUnverifiedSingle =
      consensusCount === 1 &&
      !group.hasExactMatch &&
      !group.hasArtistMatch &&
      !group.hasPartialEvidence;
    const rawPopularity =
      group.maxViews > 0
        ? Math.min(Math.log10(group.maxViews + 10), 8.2) * 0.085
        : 0.12;
    const popularityBonus = isUnverifiedSingle
      ? Math.min(rawPopularity, 0.18)
      : rawPopularity;

    const exactBonus = group.hasExactMatch
      ? 0.45
      : group.hasArtistMatch
      ? 0.28
      : group.hasPartialEvidence
      ? 0.18
      : 0;
    const coverageBonus = group.maxQueryCoverage * 0.2;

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
      coverageBonus +
      lowViewPenalty;

    rankedGroups.push(group);
  }

  rankedGroups.sort((a, b) => b.compositeScore - a.compositeScore);
  if (rankedGroups.length === 0) return [];

  const topGroup = rankedGroups[0];
  const topScore = topGroup.compositeScore;
  const topKey = topGroup.key;
  const hasStrongWinner = rankedGroups.some(
    (g) => g.candidates.length >= 2 || g.hasExactMatch
  );
  const results: SongSearchResult[] = [];

  for (const group of rankedGroups) {
    if (results.length >= limit) break;

    // Drop inverted duplicates where a weaker candidate's artist field actually contains
    // the #1 winning song's title (e.g., "BAE Tăng Duy Tân | Bên Trên Tầng Lầu" or "Tăng Duy Tân | Tùng Dương - TÁI SINH").
    if (
      !isArtistCatalogSearch &&
      results.length >= 1 &&
      group.candidates.length <= 2 &&
      topKey.length >= 5
    ) {
      const artistMentionsTopSong = group.candidates.some((c) =>
        c.song.artists.some((a) => normalizeVietnamese(a).includes(topKey))
      );
      if (artistMentionsTopSong) {
        continue;
      }
    }

    // In artist catalog mode (e.g. "Quang Lê"), KEEP every song whose artist genuinely matches the query!
    if (!isArtistCatalogSearch || !group.hasArtistMatch) {
      // Drop unrelated single-video YouTube recommendations whenever a verified or multi-video winner exists.
      if (
        results.length >= 1 &&
        hasStrongWinner &&
        group.candidates.length === 1 &&
        !group.hasExactMatch &&
        (!group.hasPartialEvidence || group.maxQueryCoverage < 0.65)
      ) {
        continue;
      }

      // Even without a consensus winner, drop weak single-video stragglers with low query word coverage
      if (
        results.length >= 1 &&
        group.candidates.length === 1 &&
        !group.hasExactMatch &&
        group.maxQueryCoverage < 0.5
      ) {
        continue;
      }

      // Drop noisy low-view stragglers far below a strong mainstream winner
      if (
        results.length >= 1 &&
        group.candidates.length === 1 &&
        !group.hasExactMatch &&
        group.maxViews > 0 &&
        group.maxViews < 10000 &&
        topScore - group.compositeScore > 0.5
      ) {
        continue;
      }
    }

    // Pick best representative video: prefer higher artistConfidence ('official' > 'title' > 'channel' > 'none'), then viewCount
    const sortedCands = [...group.candidates].sort((a, b) => {
      const confDiff =
        ARTIST_CONFIDENCE_RANK[b.artistConfidence] -
        ARTIST_CONFIDENCE_RANK[a.artistConfidence];
      if (confDiff !== 0) return confDiff;
      if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount;
      return a.rankIndex - b.rankIndex;
    });

    const best = sortedCands[0];
    const bestDiacriticTitle =
      group.candidates.find((c) => VIETNAMESE_DIACRITIC_REGEX.test(c.song.title))
        ?.song.title ?? best.song.title;
    const bestLyricCand =
      group.candidates.find(
        (c) => c.exactLyricOrTitle && Boolean(c.song.matchedSnippet)
      ) ?? group.candidates.find((c) => Boolean(c.song.matchedSnippet));

    results.push({
      ...best.song,
      title: bestDiacriticTitle,
      matchedSnippet: bestLyricCand?.song.matchedSnippet ?? '',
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
  maxItems = 35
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
    const apiMaxResults = Math.min(Math.max(limit, 25), 40);
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      regionCode: 'VN',
      relevanceLanguage: 'vi',
      maxResults: String(apiMaxResults),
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

    const webVideos = extractYouTubeWebVideos(data, 40);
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
 * Verifies & enriches top YouTube song artists against official Apple iTunes Vietnam
 * so missing or amateur karaoke beat-maker names (e.g. "Hùng Nguyên", "Nhật Minh")
 * are upgraded to the real official singer (e.g., "Quang Lê", "Tùng Dương").
 */
async function enrichOfficialArtistFromITunes(
  song: SongSearchResult,
  signal?: AbortSignal
): Promise<SongSearchResult> {
  const { controller, cleanup } = createLinkedController(signal, 2200);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      song.title
    )}&country=vn&media=music&entity=song&limit=8`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return song;

    const data = (await resp.json()) as ITunesResponse;
    const normSongTitle = normalizeVietnamese(song.title);
    const tracks = data.results ?? [];

    const exactMatches: string[][] = [];
    for (const track of tracks) {
      const trackTitle = normalizeVietnamese(
        truncateSongTitleAtMetadata(track.trackName ?? '')
      );
      const artistRaw = track.artistName?.trim() ?? '';
      if (!trackTitle || !artistRaw || trackTitle !== normSongTitle) continue;
      const parsedArtists = parseArtistList(artistRaw);
      if (parsedArtists.length > 0) {
        exactMatches.push(parsedArtists);
      }
    }

    if (exactMatches.length > 0) {
      const currentNormSet = new Set(
        song.artists
          .filter((a) => a !== 'Nhiều ca sĩ')
          .map((a) => normalizeVietnamese(a))
      );
      // If YouTube's singer already matches an official iTunes artist for this song, keep it!
      const alreadyConfirmed = exactMatches.some((artistList) =>
        artistList.some((a) => currentNormSet.has(normalizeVietnamese(a)))
      );
      if (alreadyConfirmed) {
        return song;
      }
      // Otherwise upgrade to the official #1 iTunes Vietnam singer for this exact song
      return { ...song, artists: exactMatches[0] };
    }

    // Relaxed fallback ONLY when YouTube had no singer at all
    if (song.artists[0] && song.artists[0] !== 'Nhiều ca sĩ') {
      return song;
    }

    for (const track of tracks) {
      const trackTitle = normalizeVietnamese(
        truncateSongTitleAtMetadata(track.trackName ?? '')
      );
      const artistRaw = track.artistName?.trim() ?? '';
      if (!trackTitle || !artistRaw) continue;

      if (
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
 * Verified exact full-lyric phrase matches are promoted to top-tier confidence.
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
      const lyricMatch = extractMatchingLyricLine(
        lyricsSource,
        query,
        rawTitle
      );
      const titleScore = scoreTextMatch(rawTitle, query);
      const artistScore = scoreTextMatch(item.artistName ?? '', query);

      if (!lyricMatch && titleScore < 75 && artistScore < 85) {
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

      // Verified exact full-lyric phrase matches deserve top-tier score;
      // partial/title-only LRCLIB hits stay below YouTube primary tier.
      let score = 0.72;
      if (lyricMatch?.exactPhrase) {
        score = isVietnameseTrack ? 2.65 : 2.1;
      } else if (titleScore >= 100) {
        score = 0.9;
      } else if (lyricMatch) {
        score = 0.78 + lyricMatch.overlapRatio * 0.12;
      }

      results.push({
        id: `lrc-${item.id ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: lyricMatch?.snippet ?? '',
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

  const artistStyle = isArtistStyleQuery(query);
  const fetchLimit = artistStyle ? 100 : Math.min(Math.max(limit, 15), 25);
  const { controller, cleanup } = createLinkedController(signal, 3800);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      query
    )}&country=vn&media=music&entity=song&limit=${fetchLimit}`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const data = (await resp.json()) as ITunesResponse;
    const rows = data.results ?? [];
    const results: SongSearchResult[] = [];
    const seenTitles = new Set<string>();

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = item.trackName?.trim();
      if (!rawTitle) continue;

      const normRawTitle = normalizeVietnamese(rawTitle);
      if (CATALOG_EXCLUDED_TITLE_PATTERN.test(normRawTitle)) continue;

      const cleanTitle = toSmartTitleCase(
        truncateSongTitleAtMetadata(rawTitle) || rawTitle
      );
      if (cleanTitle.length < 2 || cleanTitle.length > 62) continue;

      const titleKey = normalizeVietnamese(cleanTitle);
      if (!titleKey || seenTitles.has(titleKey)) continue;

      const artistRaw = item.artistName ?? '';
      const titleScore = scoreTextMatch(cleanTitle, query);
      const exactArtistMatch =
        artistStyle && isExactNormalizedPhraseMatch(artistRaw, query);
      const artistScore = exactArtistMatch
        ? Math.max(scoreTextMatch(artistRaw, query), 95)
        : scoreTextMatch(artistRaw, query);

      if (titleScore < 70 && !exactArtistMatch) continue;

      const songCat = detectCategory(`${rawTitle} ${artistRaw}`, category);
      if (category !== 'all' && songCat !== category) continue;

      seenTitles.add(titleKey);
      const artists = parseArtistList(artistRaw);
      const baseScore =
        titleScore >= 100
          ? 0.92
          : titleScore >= 70
          ? 0.82
          : exactArtistMatch
          ? 0.86
          : 0.72;

      results.push({
        id: `itn-${item.trackId ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: '',
        matchSource: exactArtistMatch && titleScore < 80 ? 'artist' : titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.55, baseScore - i * 0.004),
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

  const artistStyle = isArtistStyleQuery(query);
  const fetchLimit = artistStyle ? 45 : Math.min(Math.max(limit, 15), 25);
  const { controller, cleanup } = createLinkedController(signal, 3500);
  try {
    const url = `https://api.deezer.com/search/track?q=${encodeURIComponent(
      query
    )}&limit=${fetchLimit}`;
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
    const seenTitles = new Set<string>();

    for (let i = 0; i < rows.length && results.length < limit; i += 1) {
      const item = rows[i];
      const rawTitle = (item.title_short || item.title || '').trim();
      if (!rawTitle) continue;

      const normRawTitle = normalizeVietnamese(rawTitle);
      if (CATALOG_EXCLUDED_TITLE_PATTERN.test(normRawTitle)) continue;

      const cleanTitle = toSmartTitleCase(
        truncateSongTitleAtMetadata(rawTitle) || rawTitle
      );
      if (cleanTitle.length < 2 || cleanTitle.length > 62) continue;

      const titleKey = normalizeVietnamese(cleanTitle);
      if (!titleKey || seenTitles.has(titleKey)) continue;

      const artistName = item.artist?.name?.trim() || '';
      const titleScore = scoreTextMatch(cleanTitle, query);
      const exactArtistMatch =
        artistStyle && isExactNormalizedPhraseMatch(artistName, query);
      const artistScore = exactArtistMatch
        ? Math.max(scoreTextMatch(artistName, query), 95)
        : scoreTextMatch(artistName, query);

      if (titleScore < 70 && !exactArtistMatch) continue;

      const songCat = detectCategory(`${rawTitle} ${artistName}`, category);
      if (category !== 'all' && songCat !== category) continue;

      seenTitles.add(titleKey);
      const artists = parseArtistList(artistName);
      const baseScore =
        titleScore >= 100
          ? 0.9
          : titleScore >= 70
          ? 0.8
          : exactArtistMatch
          ? 0.83
          : 0.7;

      results.push({
        id: `dzr-${item.id ?? i}`,
        title: cleanTitle,
        artists: artists.length > 0 ? artists : ['Nhiều ca sĩ'],
        category: songCat,
        matchedSnippet: '',
        matchSource: exactArtistMatch && titleScore < 80 ? 'artist' : titleScore >= artistScore ? 'title' : 'artist',
        score: Math.max(0.55, baseScore - i * 0.004),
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
 * Primary lyric-matching source: Google.com.vn search via our Cloudflare Pages Function.
 * Only called for lyric-like queries (>= 4 words) to identify exact Vietnamese songs
 * (e.g., Bolero verses like "Em quên câu yêu thương bao năm xa quê hương" -> "Gọi Đò").
 * Fails silently when the server secret is not yet configured.
 */
async function searchGoogleLyricsViaEdge(
  query: string,
  category: FilterCategory,
  limit: number,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const wordCount = normalizeVietnamese(query).split(' ').filter(Boolean).length;
  if (wordCount < 4) return [];

  const { controller, cleanup } = createLinkedController(signal, 4200);
  try {
    const resp = await fetch(GOOGLE_LYRIC_LOOKUP_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-VKara-Client': 'vkara-mobile',
      },
      body: JSON.stringify({
        q: query,
        category,
        limit: Math.max(1, Math.min(limit, 6)),
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return [];

    const data = (await resp.json()) as {
      ok?: boolean;
      results?: SongSearchResult[];
    };
    if (!data?.ok || !Array.isArray(data.results)) return [];

    return data.results
      .filter((item) => Boolean(item && item.title && item.title.trim()))
      .map((item) => ({
        ...item,
        source: 'online' as const,
      }));
  } catch {
    return [];
  } finally {
    cleanup();
  }
}

function stripArtistNameFromSongTitle(rawTitle: string, artistQuery: string): string {
  const words = rawTitle.trim().split(/\s+/).filter(Boolean);
  const qNorm = normalizeVietnamese(artistQuery);
  const qTokens = tokenizeNormalized(artistQuery);
  if (!qNorm || qTokens.length === 0 || words.length <= qTokens.length) {
    return rawTitle.trim();
  }
  const qLen = qTokens.length;
  const tailNorm = normalizeVietnamese(words.slice(-qLen).join(' '));
  if (tailNorm === qNorm) {
    const cleaned = words
      .slice(0, -qLen)
      .join(' ')
      .replace(/[\s\-–—|/:,.]+$/g, '')
      .trim();
    if (cleaned.length >= 2 && !isPureMetadataText(cleaned)) return cleaned;
  }
  const headNorm = normalizeVietnamese(words.slice(0, qLen).join(' '));
  if (headNorm === qNorm) {
    const cleaned = words
      .slice(qLen)
      .join(' ')
      .replace(/^[\s\-–—|/:,.]+/g, '')
      .trim();
    if (cleaned.length >= 2 && !isPureMetadataText(cleaned)) return cleaned;
  }
  return rawTitle.trim();
}

function upgradeArtistDiacritics(artists: string[], query: string): string[] {
  if (!query || !VIETNAMESE_DIACRITIC_REGEX.test(query)) return artists;
  const qNorm = normalizeVietnamese(query);
  const qDisplay = toSmartTitleCase(query.trim());
  return artists.map((a) =>
    !VIETNAMESE_DIACRITIC_REGEX.test(a) && normalizeVietnamese(a) === qNorm
      ? qDisplay
      : a
  );
}

function mergeYouTubeFirst(
  youtubeHits: SongSearchResult[],
  secondaryHits: SongSearchResult[],
  limit: number,
  query = ''
): SongSearchResult[] {
  const byTitleKey = new Map<string, SongSearchResult>();

  // Detect artist/singer search (e.g. "Quang Lê") strictly:
  // requires official catalog OR YouTube artist hits (NOT song-title matches like "Đập Vỡ Cây Đàn")
  const normQuery = normalizeVietnamese(query);
  const catalogArtistHits = secondaryHits.filter(
    (s) =>
      (s.id.startsWith('itn-') || s.id.startsWith('dzr-')) &&
      s.matchSource === 'artist' &&
      s.artists.some((a) => isExactNormalizedPhraseMatch(a, query))
  ).length;
  const ytArtistHits = youtubeHits.filter(
    (s) =>
      s.matchSource === 'artist' &&
      s.artists.some((a) => isExactNormalizedPhraseMatch(a, query))
  ).length;
  const isArtistCatalogMode =
    Boolean(query) &&
    isArtistStyleQuery(query) &&
    (catalogArtistHits >= 2 || ytArtistHits >= 3);

  const normalizeArtistModeSong = (song: SongSearchResult): SongSearchResult | null => {
    if (!isArtistCatalogMode) return song;
    let nextTitle = stripArtistNameFromSongTitle(song.title, query);
    let nextArtists = upgradeArtistDiacritics(song.artists, query);
    if (normalizeVietnamese(nextTitle) === normQuery) {
      return null;
    }
    if (nextTitle !== song.title) {
      nextArtists = nextArtists.filter((a) => a !== 'Nhiều ca sĩ');
      if (!nextArtists.some((a) => isExactNormalizedPhraseMatch(a, query))) {
        nextArtists = [toSmartTitleCase(query.trim()), ...nextArtists];
      }
    }
    return {
      ...song,
      title: nextTitle,
      artists: nextArtists.length > 0 ? nextArtists : ['Nhiều ca sĩ'],
    };
  };

  // 1. Place Google-verified exact lyric hits FIRST (highest accuracy for mid-verse lyric searches)
  const googleHits = secondaryHits.filter((s) => s.id.startsWith('gg-'));
  for (const gg of googleHits) {
    const key = normalizeVietnamese(gg.title);
    if (!key || key.length < 2) continue;
    if (!byTitleKey.has(key)) {
      byTitleKey.set(key, gg);
    }
  }

  // 2. Place YouTube popularity-ranked hits (or enrich Google hits if same title)
  for (const rawYt of youtubeHits) {
    const yt = normalizeArtistModeSong(rawYt);
    if (!yt) continue;
    const key = normalizeVietnamese(yt.title);
    if (!key || key.length < 2) continue;
    const existing = byTitleKey.get(key);
    if (!existing) {
      byTitleKey.set(key, yt);
    } else {
      const existingHasDia = VIETNAMESE_DIACRITIC_REGEX.test(existing.title);
      const ytHasDia = VIETNAMESE_DIACRITIC_REGEX.test(yt.title);
      const improvedArtists =
        existing.artists[0] === 'Nhiều ca sĩ' &&
        yt.artists[0] &&
        yt.artists[0] !== 'Nhiều ca sĩ'
          ? yt.artists
          : existing.artists;
      byTitleKey.set(key, {
        ...existing,
        title: !existingHasDia && ytHasDia ? yt.title : existing.title,
        artists: improvedArtists,
        matchedSnippet: existing.matchedSnippet || yt.matchedSnippet,
        score: Math.max(existing.score, yt.score) + (existing.id.startsWith('gg-') ? 0 : 0.08),
      });
    }
  }

  // 3. Use secondary official music catalogs to confirm & enrich singers,
  //    promote verified exact full-lyric LRCLIB hits, merge full artist discographies
  //    for singer queries (e.g. "Quang Lê"), or append when sparse.
  for (const sec of secondaryHits) {
    if (sec.id.startsWith('gg-')) continue;
    const key = normalizeVietnamese(sec.title);
    if (!key || key.length < 2) continue;

    const existing = byTitleKey.get(key);
    const isVerifiedExactLyric =
      sec.id.startsWith('lrc-') && sec.score >= 2.0 && Boolean(sec.matchedSnippet);
    const isOfficialArtistTrack =
      isArtistCatalogMode &&
      (sec.id.startsWith('itn-') || sec.id.startsWith('dzr-')) &&
      (sec.matchSource === 'artist' ||
        sec.artists.some((a) => isExactNormalizedPhraseMatch(a, query)));

    if (existing) {
      const improvedArtists =
        existing.artists[0] === 'Nhiều ca sĩ' &&
        sec.artists[0] &&
        sec.artists[0] !== 'Nhiều ca sĩ'
          ? sec.artists
          : existing.artists;
      // Prefer properly accented Vietnamese title (e.g. from iTunes Vietnam) when YouTube title lacked diacritics
      const existingHasDiacritics = VIETNAMESE_DIACRITIC_REGEX.test(existing.title);
      const secHasDiacritics = VIETNAMESE_DIACRITIC_REGEX.test(sec.title);
      const improvedTitle =
        !existingHasDiacritics && secHasDiacritics ? sec.title : existing.title;
      const finalArtists = upgradeArtistDiacritics(improvedArtists, query);
      const improvedSnippet = existing.matchedSnippet || sec.matchedSnippet;
      const boost = isVerifiedExactLyric ? 0.6 : 0.16;
      byTitleKey.set(key, {
        ...existing,
        title: improvedTitle,
        artists: finalArtists,
        matchedSnippet: improvedSnippet,
        score: existing.score + boost,
      });
    } else if (
      isVerifiedExactLyric ||
      isOfficialArtistTrack ||
      (googleHits.length === 0 && youtubeHits.length < 3)
    ) {
      byTitleKey.set(key, {
        ...sec,
        artists: upgradeArtistDiacritics(sec.artists, query),
      });
    }
  }

  return Array.from(byTitleKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Precision online search pipeline:
 * 1) For lyric phrases (>= 4 words), queries Google.com.vn via Cloudflare edge cache
 *    to accurately identify songs from any verse (e.g. Bolero / V-Pop / translated hits).
 * 2) Queries YouTube (`${query} karaoke`) + fetches real viewCount & duration
 *    to surface popular, genuine main songs and enrich singers.
 * 3) Cross-verifies & expands artist discographies via Apple iTunes Vietnam / Deezer / LRCLIB.
 */
export async function searchSongsSilentlyOnline(
  rawQuery: string,
  category: FilterCategory = 'all',
  limit = 40,
  signal?: AbortSignal
): Promise<SongSearchResult[]> {
  const query = rawQuery.trim();
  if (query.length < 3) return [];

  const cacheKey = `${category}__${normalizeVietnamese(query)}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results.slice(0, limit);
  }

  const catalogLimit = isArtistStyleQuery(query)
    ? Math.max(limit, 30)
    : Math.min(limit, 10);

  try {
    const [googleResults, ytResults, lrcResults, itunesResults, deezerResults] =
      await Promise.all([
        searchGoogleLyricsViaEdge(query, category, 5, signal),
        searchYouTubePrimary(query, category, limit, signal),
        searchLrcLibSecondary(query, category, 8, signal),
        searchITunesVietnamSecondary(query, category, catalogLimit, signal),
        searchDeezerSecondary(query, category, catalogLimit, signal),
      ]);

    if (signal?.aborted) return [];

    // Verify & upgrade official singer names for top 3 YouTube main songs via Apple iTunes Vietnam
    const enrichedYt = await Promise.all(
      ytResults.map((song, idx) =>
        idx < 3
          ? enrichOfficialArtistFromITunes(song, signal)
          : Promise.resolve(song)
      )
    );

    if (signal?.aborted) return [];

    const merged = mergeYouTubeFirst(
      enrichedYt,
      [...googleResults, ...lrcResults, ...itunesResults, ...deezerResults],
      limit,
      query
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
