import { normalizeVietnamese } from './textUtils.js';
import type { SongCategory, SongSearchResult } from './types.js';

interface MusixmatchTrack {
  track_id?: number;
  track_name?: string;
  artist_name?: string;
  updated_time?: string;
}

interface MusixmatchResponse {
  message?: {
    header?: {
      status_code?: number;
    };
    body?: {
      track_list?: Array<{ track?: MusixmatchTrack }>;
    };
  };
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;

export class MusixmatchLyricsProvider {
  private readonly apiKey: string;
  private readonly cache = new Map<
    string,
    { expiresAt: number; results: SongSearchResult[] }
  >();

  constructor(apiKey = process.env.MUSIXMATCH_API_KEY || '') {
    this.apiKey = apiKey.trim();
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async searchByLyrics(
    rawQuery: string,
    category: 'all' | SongCategory,
    limit = 10
  ): Promise<SongSearchResult[]> {
    if (!this.isConfigured()) return [];

    const query = rawQuery.trim();
    if (query.length < 3) return [];

    const safeLimit = Math.max(1, Math.min(limit, 25));
    const cacheKey = `${category}__${safeLimit}__${normalizeVietnamese(query)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.results;
    }

    const url = new URL('https://api.musixmatch.com/ws/1.1/track.search');
    url.searchParams.set('apikey', this.apiKey);
    url.searchParams.set('q_lyrics', query);
    url.searchParams.set('page_size', String(safeLimit));
    url.searchParams.set('page', '1');
    url.searchParams.set('s_track_rating', 'desc');
    url.searchParams.set('f_has_lyrics', '1');
    if (category === 'vn') {
      url.searchParams.set('f_lyrics_language', 'vi');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const resp = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!resp.ok) return [];

      const json = (await resp.json()) as MusixmatchResponse;
      const statusCode = json.message?.header?.status_code;
      if (statusCode !== 200) return [];

      const list = json.message?.body?.track_list ?? [];
      const results: SongSearchResult[] = [];
      for (let i = 0; i < list.length; i += 1) {
        const track = list[i]?.track;
        if (!track?.track_id || !track.track_name) continue;
        results.push({
          id: `mxm-${track.track_id}`,
          title: track.track_name.trim(),
          artists: track.artist_name
            ? [track.artist_name.trim()]
            : ['Chưa rõ ca sĩ'],
          category: category === 'foreign_vn' ? 'foreign_vn' : 'vn',
          matchedSnippet: `Khớp câu hát: "${query}"`,
          matchSource: 'lyrics',
          score: Math.max(0.1, 0.9 - i * 0.03),
          source: 'online',
          updatedAt: track.updated_time || new Date().toISOString(),
        });
      }

      if (this.cache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = this.cache.keys().next().value;
        if (firstKey) this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        results,
      });

      return results;
    } catch {
      // Non-fatal: caller seamlessly falls back to local DB hits
      return [];
    } finally {
      clearTimeout(timer);
    }
  }
}
