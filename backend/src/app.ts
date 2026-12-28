import cors from 'cors';
import express from 'express';
import type { KaraokeDatabase } from './db.js';
import { MusixmatchLyricsProvider } from './lyricsProvider.js';
import { normalizeVietnamese } from './textUtils.js';
import type { SongCategory, SongSearchResult, SongSeedRecord } from './types.js';

export function createApp(
  db: KaraokeDatabase,
  lyricsProvider = new MusixmatchLyricsProvider()
) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'vkara-api',
      serverTime: new Date().toISOString(),
      stats: db.getStats(),
      onlineLyricsProvider: lyricsProvider.isConfigured()
        ? 'musixmatch'
        : 'disabled',
    });
  });

  app.get('/api/songs/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rawCat =
      typeof req.query.category === 'string' ? req.query.category : 'all';
    const category: 'all' | SongCategory =
      rawCat === 'vn' || rawCat === 'foreign_vn' ? rawCat : 'all';
    const parsedLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(parsedLimit, 50))
      : 20;

    const cleanQuery = q.trim();
    if (!cleanQuery) {
      res.json({ query: '', category, count: 0, results: [] });
      return;
    }

    const localResults = db.searchSongs(cleanQuery, category, limit);
    let results: SongSearchResult[] = localResults;

    // When local DB hits are sparse and a licensed lyrics API key is configured,
    // extend results automatically with Musixmatch lyric-phrase search.
    if (localResults.length < 5 && lyricsProvider.isConfigured()) {
      const externalHits = await lyricsProvider.searchByLyrics(
        cleanQuery,
        category,
        Math.min(10, limit)
      );
      if (externalHits.length > 0) {
        const seen = new Set(
          localResults.map(
            (r) =>
              `${normalizeVietnamese(r.title)}__${normalizeVietnamese(r.artists[0] ?? '')}`
          )
        );
        const merged = [...localResults];
        for (const hit of externalHits) {
          const key = `${normalizeVietnamese(hit.title)}__${normalizeVietnamese(hit.artists[0] ?? '')}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(hit);
          }
          if (merged.length >= limit) break;
        }
        results = merged;
      }
    }

    res.json({
      query: cleanQuery,
      category,
      count: results.length,
      onlineLyricsActive: lyricsProvider.isConfigured(),
      results,
    });
  });

  app.get('/api/songs/sync', (req, res) => {
    const since =
      typeof req.query.since === 'string' && req.query.since.trim()
        ? req.query.since.trim()
        : undefined;
    const payload = db.getSongsSince(since);
    res.json(payload);
  });

  app.post('/api/songs/bulk', (req, res) => {
    const body = req.body as { songs?: SongSeedRecord[] };
    if (!Array.isArray(body?.songs)) {
      res
        .status(400)
        .json({ error: 'Expected JSON body: { "songs": [...] }' });
      return;
    }

    const valid: SongSeedRecord[] = [];
    for (const item of body.songs) {
      if (
        typeof item?.id === 'string' &&
        typeof item?.title === 'string' &&
        Array.isArray(item?.artists) &&
        (item?.category === 'vn' || item?.category === 'foreign_vn') &&
        Array.isArray(item?.lyricCues)
      ) {
        valid.push({
          id: item.id.trim(),
          title: item.title.trim(),
          originalTitle:
            typeof item.originalTitle === 'string'
              ? item.originalTitle.trim()
              : undefined,
          artists: item.artists.map((a) => String(a).trim()).filter(Boolean),
          category: item.category,
          lyricCues: item.lyricCues.map((c) => String(c).trim()).filter(Boolean),
          updatedAt: item.updatedAt || new Date().toISOString(),
        });
      }
    }

    if (valid.length === 0) {
      res
        .status(400)
        .json({ error: 'No valid song records found in payload.' });
      return;
    }

    const imported = db.upsertSongs(valid);
    res.status(201).json({
      imported,
      stats: db.getStats(),
    });
  });

  return app;
}
