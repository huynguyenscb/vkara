import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildFtsQuery, extractBestMatch, normalizeVietnamese } from './textUtils.js';
import type { SongCategory, SongSearchResult, SongSeedRecord, SyncResponse } from './types.js';

interface SongRow {
  id: string;
  title: string;
  original_title: string | null;
  artists_json: string;
  category: SongCategory;
  lyric_cues_json: string;
  updated_at: string;
}

export class KaraokeDatabase {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_title TEXT,
        artists_json TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('vn', 'foreign_vn')),
        lyric_cues_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_songs_category ON songs(category);
      CREATE INDEX IF NOT EXISTS idx_songs_updated_at ON songs(updated_at);

      CREATE VIRTUAL TABLE IF NOT EXISTS songs_fts USING fts5(
        song_id UNINDEXED,
        title_norm,
        original_title_norm,
        artists_norm,
        cues_norm,
        tokenize = 'unicode61'
      );
    `);
  }

  upsertSongs(songs: SongSeedRecord[]): number {
    if (songs.length === 0) return 0;

    const upsertSongStmt = this.db.prepare(`
      INSERT INTO songs (id, title, original_title, artists_json, category, lyric_cues_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        original_title = excluded.original_title,
        artists_json = excluded.artists_json,
        category = excluded.category,
        lyric_cues_json = excluded.lyric_cues_json,
        updated_at = excluded.updated_at
    `);

    const deleteFtsStmt = this.db.prepare(`DELETE FROM songs_fts WHERE song_id = ?`);
    const insertFtsStmt = this.db.prepare(`
      INSERT INTO songs_fts (song_id, title_norm, original_title_norm, artists_norm, cues_norm)
      VALUES (?, ?, ?, ?, ?)
    `);

    this.db.exec('BEGIN');
    try {
      let count = 0;
      for (const song of songs) {
        const sanitizedCues = song.lyricCues
          .map((c) => c.trim())
          .filter(Boolean)
          .slice(0, 8);
        const updatedAt = song.updatedAt || new Date().toISOString();

        upsertSongStmt.run(
          song.id,
          song.title.trim(),
          song.originalTitle?.trim() || null,
          JSON.stringify(song.artists),
          song.category,
          JSON.stringify(sanitizedCues),
          updatedAt
        );

        deleteFtsStmt.run(song.id);
        insertFtsStmt.run(
          song.id,
          normalizeVietnamese(song.title),
          normalizeVietnamese(song.originalTitle ?? ''),
          normalizeVietnamese(song.artists.join(' ')),
          normalizeVietnamese(sanitizedCues.join(' '))
        );
        count += 1;
      }
      this.db.exec('COMMIT');
      return count;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  seedIfEmpty(seedFiles: string[]): number {
    const row = this.db.prepare('SELECT COUNT(*) as total FROM songs').get() as { total: number };
    if (row.total > 0) return 0;

    let inserted = 0;
    for (const filePath of seedFiles) {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as SongSeedRecord[];
      inserted += this.upsertSongs(parsed);
    }
    return inserted;
  }

  private rowToRecord(row: SongRow): SongSeedRecord {
    return {
      id: row.id,
      title: row.title,
      originalTitle: row.original_title ?? undefined,
      artists: JSON.parse(row.artists_json) as string[],
      category: row.category,
      lyricCues: JSON.parse(row.lyric_cues_json) as string[],
      updatedAt: row.updated_at,
    };
  }

  searchSongs(
    rawQuery: string,
    category: 'all' | SongCategory = 'all',
    limit = 20
  ): SongSearchResult[] {
    const query = rawQuery.trim();
    if (!query) return [];

    const safeLimit = Math.max(1, Math.min(limit, 50));
    const categoryClause = category === 'all' ? '' : 'AND s.category = ?';

    const runFts = (ftsExpr: string, candidateLimit: number): SongRow[] => {
      if (!ftsExpr) return [];
      const sql = `
        SELECT s.*
        FROM songs_fts f
        JOIN songs s ON s.id = f.song_id
        WHERE songs_fts MATCH ?
        ${categoryClause}
        LIMIT ?
      `;
      const stmt = this.db.prepare(sql);
      const args = category === 'all' ? [ftsExpr, candidateLimit] : [ftsExpr, category, candidateLimit];
      return stmt.all(...args) as unknown as SongRow[];
    };

    const strictExpr = buildFtsQuery(query, true);
    let candidateRows = runFts(strictExpr, safeLimit * 3);

    if (candidateRows.length < 5) {
      const relaxedExpr = buildFtsQuery(query, false);
      const relaxedRows = runFts(relaxedExpr, safeLimit * 4);
      const seen = new Set(candidateRows.map((r) => r.id));
      for (const r of relaxedRows) {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          candidateRows.push(r);
        }
      }
    }

    // Typo-tolerant fallback when FTS5 finds nothing (e.g. mistyped character)
    if (candidateRows.length === 0) {
      const fallbackSql =
        category === 'all'
          ? 'SELECT * FROM songs LIMIT 300'
          : 'SELECT * FROM songs WHERE category = ? LIMIT 300';
      const stmt = this.db.prepare(fallbackSql);
      candidateRows = (
        category === 'all' ? stmt.all() : stmt.all(category)
      ) as unknown as SongRow[];
    }

    const scored: SongSearchResult[] = [];
    for (const row of candidateRows) {
      const record = this.rowToRecord(row);
      const match = extractBestMatch({
        title: record.title,
        originalTitle: record.originalTitle,
        artists: record.artists,
        lyricCues: record.lyricCues,
        query,
      });

      if (match.score > 0) {
        scored.push({
          id: record.id,
          title: record.title,
          originalTitle: record.originalTitle,
          artists: record.artists,
          category: record.category,
          matchedSnippet: match.matchedSnippet,
          matchSource: match.matchSource,
          score: match.score,
          source: 'online',
          updatedAt: record.updatedAt,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'vi'));
    return scored.slice(0, safeLimit);
  }

  getSongsSince(since?: string): SyncResponse {
    const totalRow = this.db.prepare('SELECT COUNT(*) as total FROM songs').get() as { total: number };
    const rows = since
      ? (this.db
          .prepare('SELECT * FROM songs WHERE updated_at > ? ORDER BY updated_at ASC')
          .all(since) as unknown as SongRow[])
      : (this.db.prepare('SELECT * FROM songs ORDER BY updated_at ASC').all() as unknown as SongRow[]);

    return {
      serverTime: new Date().toISOString(),
      totalOnlineSongs: totalRow.total,
      songs: rows.map((r) => this.rowToRecord(r)),
    };
  }

  getStats(): {
    total: number;
    vn: number;
    foreign_vn: number;
    latestUpdatedAt: string | null;
  } {
    const total = (this.db.prepare('SELECT COUNT(*) as c FROM songs').get() as { c: number }).c;
    const vn = (
      this.db.prepare("SELECT COUNT(*) as c FROM songs WHERE category = 'vn'").get() as { c: number }
    ).c;
    const foreign_vn = (
      this.db
        .prepare("SELECT COUNT(*) as c FROM songs WHERE category = 'foreign_vn'")
        .get() as { c: number }
    ).c;
    const latest = this.db
      .prepare('SELECT MAX(updated_at) as m FROM songs')
      .get() as { m: string | null };

    return {
      total,
      vn,
      foreign_vn,
      latestUpdatedAt: latest.m ?? null,
    };
  }

  close(): void {
    this.db.close();
  }
}
