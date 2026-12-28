import cors from 'cors';
import express from 'express';
import type { KaraokeDatabase } from './db.js';
import type { SongCategory, SongSeedRecord } from './types.js';

export function createApp(db: KaraokeDatabase) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'tim-karaoke-api',
      serverTime: new Date().toISOString(),
      stats: db.getStats(),
    });
  });

  app.get('/api/songs/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rawCat = typeof req.query.category === 'string' ? req.query.category : 'all';
    const category: 'all' | SongCategory =
      rawCat === 'vn' || rawCat === 'foreign_vn' ? rawCat : 'all';
    const parsedLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 20;

    if (!q.trim()) {
      res.json({ query: '', category, count: 0, results: [] });
      return;
    }

    const results = db.searchSongs(q, category, limit);
    res.json({
      query: q.trim(),
      category,
      count: results.length,
      results,
    });
  });

  app.get('/api/songs/sync', (req, res) => {
    const since = typeof req.query.since === 'string' && req.query.since.trim()
      ? req.query.since.trim()
      : undefined;
    const payload = db.getSongsSince(since);
    res.json(payload);
  });

  app.post('/api/songs/bulk', (req, res) => {
    const body = req.body as { songs?: SongSeedRecord[] };
    if (!Array.isArray(body?.songs)) {
      res.status(400).json({ error: 'Expected JSON body: { "songs": [...] }' });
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
          originalTitle: typeof item.originalTitle === 'string' ? item.originalTitle.trim() : undefined,
          artists: item.artists.map((a) => String(a).trim()).filter(Boolean),
          category: item.category,
          lyricCues: item.lyricCues.map((c) => String(c).trim()).filter(Boolean),
          updatedAt: item.updatedAt || new Date().toISOString(),
        });
      }
    }

    if (valid.length === 0) {
      res.status(400).json({ error: 'No valid song records found in payload.' });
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
