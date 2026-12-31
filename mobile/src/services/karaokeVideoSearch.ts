import { KARAOKE_TONE_OPTIONS, type KaraokeToneId } from './preferences';
import type { SongSearchResult } from '../types/song';

export interface KaraokeVideoCandidate {
  videoId: string;
  title: string;
  channelTitle: string;
  durationText: string;
  viewLabel: string;
  thumbnailUrl: string;
}

interface YouTubeTextField {
  simpleText?: string;
  runs?: Array<{ text?: string }>;
  accessibility?: {
    accessibilityData?: {
      label?: string;
    };
  };
}

const YOUTUBE_API_KEY = (process.env.EXPO_PUBLIC_YOUTUBE_API_KEY || '').trim();
const REQUEST_TIMEOUT_MS = 9000;
const MAX_CACHE_ENTRIES = 45;
const beatCache = new Map<string, KaraokeVideoCandidate[]>();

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
  if (
    parts.length < 2 ||
    parts.length > 3 ||
    parts.some((n) => !Number.isFinite(n))
  ) {
    return null;
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function normalizeForScore(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractYtInitialDataJson(html: string): Record<string, unknown> | null {
  const desktopMarkers = [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
  ];
  for (const marker of desktopMarkers) {
    const start = html.indexOf(marker);
    if (start !== -1) {
      const jsonStart = start + marker.length;
      const scriptEnd = html.indexOf('</script>', jsonStart);
      if (scriptEnd !== -1) {
        const raw = html
          .slice(jsonStart, scriptEnd)
          .trim()
          .replace(/;+\s*$/, '');
        if (raw.startsWith('{')) {
          try {
            return JSON.parse(raw) as Record<string, unknown>;
          } catch {
            // Try next format
          }
        }
      }
    }
  }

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

export function getToneQuerySuffix(tone: KaraokeToneId): string {
  return (
    KARAOKE_TONE_OPTIONS.find((opt) => opt.id === tone)?.querySuffix ?? ''
  );
}

export function buildKaraokeRawQuery(
  song: SongSearchResult,
  tone: KaraokeToneId
): string {
  const primaryArtist =
    song.artists[0] &&
    song.artists[0] !== 'Nhiều ca sĩ' &&
    song.artists[0] !== 'Chưa rõ ca sĩ'
      ? song.artists[0]
      : '';
  const toneSuffix = getToneQuerySuffix(tone);
  return `${song.title} ${primaryArtist} karaoke ${toneSuffix}`
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildYouTubeSearchUrl(
  song: SongSearchResult,
  tone: KaraokeToneId
): string {
  const q = encodeURIComponent(buildKaraokeRawQuery(song, tone));
  return `https://www.youtube.com/results?search_query=${q}`;
}

export function buildMobileYouTubeSearchUrl(
  song: SongSearchResult,
  tone: KaraokeToneId
): string {
  const q = encodeURIComponent(buildKaraokeRawQuery(song, tone));
  return `https://m.youtube.com/results?search_query=${q}`;
}

export function buildYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function buildMobileYouTubeWatchUrl(videoId: string): string {
  return `https://m.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

function scoreBeatCandidate(
  item: KaraokeVideoCandidate,
  durationSec: number | null,
  normSongTitle: string,
  tone: KaraokeToneId,
  rankIndex: number
): number {
  const normTitle = normalizeForScore(item.title);
  const normChannel = normalizeForScore(item.channelTitle);
  let score = Math.max(0, 40 - rankIndex * 2);

  if (normTitle.includes('karaoke')) score += 45;
  if (normTitle.includes('beat') || normTitle.includes('nhac song')) score += 16;
  if (normChannel.includes('karaoke') || normChannel.includes('beat')) score += 14;
  if (normTitle.includes(normSongTitle)) score += 25;

  // Prefer single-song karaoke duration (2:00 - 8:30); penalize shorts and long medleys
  if (durationSec !== null) {
    if (durationSec >= 120 && durationSec <= 510) {
      score += 20;
    } else if (durationSec < 75) {
      score -= 80;
    } else if (durationSec > 900) {
      score -= 60;
    }
  }

  // Penalize non-karaoke videos (official MV / reaction / medley)
  if (/\b(shorts?|tiktok|lien khuc|nonstop|top \d+|tuyen tap)\b/.test(normTitle)) {
    score -= 45;
  }

  // Tone alignment boost
  if (tone === 'male' && /\b(tone nam|tong nam|nam)\b/.test(normTitle)) score += 22;
  if (tone === 'female' && /\b(tone nu|tong nu|nu)\b/.test(normTitle)) score += 22;
  if (tone === 'duet' && /\b(song ca|duet|nam nu)\b/.test(normTitle)) score += 24;
  if (tone === 'remix' && /\b(remix|dj|chachacha|disco|vinahouse)\b/.test(normTitle)) score += 24;

  return score;
}

function createTimedSignal(
  externalSignal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onAbort);
    },
  };
}

async function fetchViaYouTubeDataApi(
  rawQuery: string,
  signal: AbortSignal
): Promise<Array<{ item: KaraokeVideoCandidate; durationSec: number | null }>> {
  if (!YOUTUBE_API_KEY) return [];
  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoEmbeddable: 'true',
      regionCode: 'VN',
      relevanceLanguage: 'vi',
      maxResults: '12',
      q: rawQuery,
      key: YOUTUBE_API_KEY,
    });
    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      { method: 'GET', headers: { Accept: 'application/json' }, signal }
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string } };
        };
      }>;
    };
    const items = json.items ?? [];
    const out: Array<{ item: KaraokeVideoCandidate; durationSec: number | null }> = [];
    for (const entry of items) {
      const videoId = entry.id?.videoId?.trim();
      const title = entry.snippet?.title?.trim();
      if (!videoId || !title) continue;
      out.push({
        item: {
          videoId,
          title,
          channelTitle: entry.snippet?.channelTitle?.trim() || 'YouTube',
          durationText: '',
          viewLabel: '',
          thumbnailUrl:
            entry.snippet?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        },
        durationSec: null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchViaYouTubePublicSearch(
  rawQuery: string,
  signal: AbortSignal
): Promise<Array<{ item: KaraokeVideoCandidate; durationSec: number | null }>> {
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      rawQuery
    )}&hl=vi&gl=VN`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.5',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      signal,
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const data = extractYtInitialDataJson(html);
    if (!data) return [];

    const contents = data.contents as Record<string, unknown> | undefined;
    const desktopRoot = contents?.twoColumnSearchResultsRenderer as
      | Record<string, unknown>
      | undefined;
    const primaryContents = desktopRoot?.primaryContents as
      | Record<string, unknown>
      | undefined;
    const sectionList =
      (primaryContents?.sectionListRenderer as
        | Record<string, unknown>
        | undefined) ??
      (contents?.sectionListRenderer as Record<string, unknown> | undefined);
    const sections = Array.isArray(sectionList?.contents)
      ? (sectionList.contents as Array<Record<string, unknown>>)
      : [];

    const out: Array<{ item: KaraokeVideoCandidate; durationSec: number | null }> = [];
    const seen = new Set<string>();

    for (const section of sections) {
      const itemSection = section?.itemSectionRenderer as
        | Record<string, unknown>
        | undefined;
      const entries = Array.isArray(itemSection?.contents)
        ? (itemSection.contents as Array<Record<string, unknown>>)
        : [];
      for (const entry of entries) {
        if (out.length >= 20) break;
        const renderer = (entry?.videoRenderer ??
          entry?.videoWithContextRenderer ??
          entry?.compactVideoRenderer) as Record<string, unknown> | undefined;
        const videoId =
          typeof renderer?.videoId === 'string' ? renderer.videoId.trim() : '';
        if (!videoId || seen.has(videoId)) continue;

        const title =
          readYouTubeText(renderer?.title as YouTubeTextField | undefined) ||
          readYouTubeText(renderer?.headline as YouTubeTextField | undefined);
        if (!title) continue;

        const lengthLabel = readYouTubeText(
          renderer?.lengthText as YouTubeTextField | undefined
        );
        // Skip active livestreams (no duration label)
        if (!lengthLabel) continue;

        const durationSec = parseClockDurationToSeconds(lengthLabel);
        const channelTitle =
          readYouTubeText(renderer?.ownerText as YouTubeTextField | undefined) ||
          readYouTubeText(
            renderer?.longBylineText as YouTubeTextField | undefined
          ) ||
          readYouTubeText(
            renderer?.shortBylineText as YouTubeTextField | undefined
          ) ||
          'YouTube';

        const viewField =
          (renderer?.shortViewCountText as YouTubeTextField | undefined) ??
          (renderer?.viewCountText as YouTubeTextField | undefined);
        const viewLabel = readYouTubeText(viewField);

        seen.add(videoId);
        out.push({
          item: {
            videoId,
            title,
            channelTitle,
            durationText: lengthLabel,
            viewLabel,
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          },
          durationSec,
        });
      }
    }

    return out;
  } catch {
    return [];
  }
}

export async function searchKaraokeBeatVideos(
  song: SongSearchResult,
  tone: KaraokeToneId,
  externalSignal?: AbortSignal
): Promise<KaraokeVideoCandidate[]> {
  const rawQuery = buildKaraokeRawQuery(song, tone);
  const cacheKey = normalizeForScore(rawQuery);
  const cached = beatCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  const { signal, cleanup } = createTimedSignal(externalSignal);
  try {
    let rawResults = await fetchViaYouTubeDataApi(rawQuery, signal);
    if (rawResults.length === 0 && !signal.aborted) {
      rawResults = await fetchViaYouTubePublicSearch(rawQuery, signal);
    }

    if (rawResults.length === 0) return [];

    const normSongTitle = normalizeForScore(song.title);
    const ranked = rawResults
      .map((entry, idx) => ({
        item: entry.item,
        score: scoreBeatCandidate(
          entry.item,
          entry.durationSec,
          normSongTitle,
          tone,
          idx
        ),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((x) => x.item);

    if (ranked.length > 0) {
      if (beatCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = beatCache.keys().next().value;
        if (oldestKey) beatCache.delete(oldestKey);
      }
      beatCache.set(cacheKey, ranked);
    }

    return ranked;
  } finally {
    cleanup();
  }
}
