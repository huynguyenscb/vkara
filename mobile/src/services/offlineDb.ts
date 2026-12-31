import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import offlineSeedData from '../data/offlineSeed.json';
import type {
  FilterCategory,
  OfflineCatalogStats,
  SongCategory,
  SongSearchResult,
  SongSeedRecord,
} from '../types/song';
import {
  buildFtsQuery,
  extractBestMatch,
  formatSingleLineSnippet,
  normalizeVietnamese,
} from '../utils/vietnameseSearch';

interface SqliteSongRow {
  id: string;
  title: string;
  original_title: string | null;
  artists_json: string;
  category: SongCategory;
  lyric_cues_json: string;
  updated_at: string;
}

const WEB_CATALOG_STORAGE_KEY = 'tim_karaoke_web_catalog_v1';
const UPSERT_CHUNK_SIZE = 40;

const VI_COLLATOR =
  typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
    ? new Intl.Collator('vi', { sensitivity: 'base', numeric: true })
    : null;

const VI_COLLATOR_EXACT =
  typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
    ? new Intl.Collator('vi')
    : null;

export function compareVietnameseFast(a: string, b: string): number {
  const ta = a.trim();
  const tb = b.trim();
  if (VI_COLLATOR) {
    const cmp = VI_COLLATOR.compare(ta, tb);
    if (cmp !== 0) return cmp;
    return VI_COLLATOR_EXACT ? VI_COLLATOR_EXACT.compare(ta, tb) : ta < tb ? -1 : ta > tb ? 1 : 0;
  }
  const na = normalizeVietnamese(ta);
  const nb = normalizeVietnamese(tb);
  return na < nb ? -1 : na > nb ? 1 : ta < tb ? -1 : ta > tb ? 1 : 0;
}

function yieldToUiFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 16));
}

class OfflineSongDatabase {
  private sqliteDb: SQLite.SQLiteDatabase | null = null;
  private webSongs: SongSeedRecord[] = [];
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private catalogCache: Partial<Record<FilterCategory, SongSearchResult[]>> = {};
  private statsCache: OfflineCatalogStats | null = null;

  private invalidateCaches(): void {
    this.catalogCache = {};
    this.statsCache = null;
  }

  private recordsToCatalogResults(records: SongSeedRecord[]): SongSearchResult[] {
    const sorted = [...records].sort((a, b) =>
      compareVietnameseFast(a.title, b.title)
    );

    return sorted.map((r) => ({
      id: r.id,
      title: r.title,
      originalTitle: r.originalTitle,
      artists: r.artists,
      category: r.category,
      matchedSnippet: formatSingleLineSnippet(r.lyricCues[0] ?? ''),
      matchSource: 'lyrics',
      score: 1,
      source: 'offline',
      updatedAt: r.updatedAt,
    }));
  }

  private initialSeedCache: Partial<Record<FilterCategory, SongSearchResult[]>> = {};

  /**
   * Synchronous bundled seed preview so the home screen renders familiar songs
   * on the very first frame while SQLite finishes loading in the background.
   */
  getInitialSeedSuggestions(
    category: FilterCategory = 'all',
    limit = 120
  ): SongSearchResult[] {
    const cached = this.initialSeedCache[category];
    if (cached) return cached.slice(0, limit);
    const seedRecords = offlineSeedData as SongSeedRecord[];
    const filtered =
      category === 'all'
        ? seedRecords
        : seedRecords.filter((s) => s.category === category);
    // Avoid sorting all 803 records synchronously during cold boot on lower-end Android CPUs
    const quick = filtered.slice(0, limit).map((r) => ({
      id: r.id,
      title: r.title,
      originalTitle: r.originalTitle,
      artists: r.artists,
      category: r.category,
      matchedSnippet: formatSingleLineSnippet(r.lyricCues[0] ?? ''),
      matchSource: 'lyrics' as const,
      score: 1,
      source: 'offline' as const,
      updatedAt: r.updatedAt,
    }));
    this.initialSeedCache[category] = quick;
    return quick;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.doInit();
    await this.initPromise;
  }

  private async doInit(): Promise<void> {
    const seedRecords = offlineSeedData as SongSeedRecord[];

    if (Platform.OS === 'web') {
      try {
        const stored = await AsyncStorage.getItem(WEB_CATALOG_STORAGE_KEY);
        if (stored) {
          this.webSongs = JSON.parse(stored) as SongSeedRecord[];
          // Backfill any newly bundled seed songs missing from older installs without overwriting user data
          if (this.webSongs.length < seedRecords.length) {
            const existingKeys = new Set(
              this.webSongs.map((s) => `${s.category}__${normalizeVietnamese(s.title)}`)
            );
            const missing = seedRecords.filter(
              (s) => !existingKeys.has(`${s.category}__${normalizeVietnamese(s.title)}`)
            );
            if (missing.length > 0) {
              this.webSongs = [...this.webSongs, ...missing];
              await AsyncStorage.setItem(
                WEB_CATALOG_STORAGE_KEY,
                JSON.stringify(this.webSongs)
              );
            }
          }
        } else {
          this.webSongs = [...seedRecords];
          await AsyncStorage.setItem(
            WEB_CATALOG_STORAGE_KEY,
            JSON.stringify(this.webSongs)
          );
        }
      } catch {
        this.webSongs = [...seedRecords];
      }
      this.initialized = true;
      return;
    }

    const db = await SQLite.openDatabaseAsync('tim_karaoke.db');
    this.sqliteDb = db;

    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_title TEXT,
        artists_json TEXT NOT NULL,
        category TEXT NOT NULL,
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

    const countRow = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) as total FROM songs'
    );
    if (!countRow || countRow.total === 0) {
      await this.upsertSongs(seedRecords);
    } else if (countRow.total < seedRecords.length) {
      // Seamlessly backfill newly bundled seed songs for existing users upgrading from an older 42-song seed
      const existingRows = await db.getAllAsync<{
        title: string;
        category: SongCategory;
      }>('SELECT title, category FROM songs');
      const existingKeys = new Set(
        existingRows.map((r) => `${r.category}__${normalizeVietnamese(r.title)}`)
      );
      const missingSeeds = seedRecords.filter(
        (s) => !existingKeys.has(`${s.category}__${normalizeVietnamese(s.title)}`)
      );
      if (missingSeeds.length > 0) {
        await this.upsertSongs(missingSeeds);
      }
    }

    this.initialized = true;
  }

  async upsertSongs(songs: SongSeedRecord[]): Promise<number> {
    if (songs.length === 0) return 0;

    if (Platform.OS === 'web') {
      const map = new Map<string, SongSeedRecord>();
      for (const s of this.webSongs) map.set(s.id, s);
      for (const s of songs) map.set(s.id, s);
      this.webSongs = Array.from(map.values());
      try {
        await AsyncStorage.setItem(
          WEB_CATALOG_STORAGE_KEY,
          JSON.stringify(this.webSongs)
        );
      } catch {
        // Ignore storage quota errors in web preview
      }
      this.invalidateCaches();
      return songs.length;
    }

    const db = this.sqliteDb;
    if (!db) throw new Error('SQLite database not initialized');

    const insertSongStmt = await db.prepareAsync(
      `INSERT INTO songs (id, title, original_title, artists_json, category, lyric_cues_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         original_title = excluded.original_title,
         artists_json = excluded.artists_json,
         category = excluded.category,
         lyric_cues_json = excluded.lyric_cues_json,
         updated_at = excluded.updated_at`
    );
    const deleteFtsStmt = await db.prepareAsync(
      'DELETE FROM songs_fts WHERE song_id = ?'
    );
    const insertFtsStmt = await db.prepareAsync(
      `INSERT INTO songs_fts (song_id, title_norm, original_title_norm, artists_norm, cues_norm)
       VALUES (?, ?, ?, ?, ?)`
    );

    try {
      for (let start = 0; start < songs.length; start += UPSERT_CHUNK_SIZE) {
        const chunk = songs.slice(start, start + UPSERT_CHUNK_SIZE);
        await db.withTransactionAsync(async () => {
          for (const song of chunk) {
            const sanitizedCues = song.lyricCues
              .map((c) => c.trim())
              .filter(Boolean)
              .slice(0, 8);
            const updatedAt = song.updatedAt || new Date().toISOString();

            await insertSongStmt.executeAsync([
              song.id,
              song.title.trim(),
              song.originalTitle?.trim() || null,
              JSON.stringify(song.artists),
              song.category,
              JSON.stringify(sanitizedCues),
              updatedAt,
            ]);

            await deleteFtsStmt.executeAsync([song.id]);
            await insertFtsStmt.executeAsync([
              song.id,
              normalizeVietnamese(song.title),
              normalizeVietnamese(song.originalTitle ?? ''),
              normalizeVietnamese(song.artists.join(' ')),
              normalizeVietnamese(sanitizedCues.join(' ')),
            ]);
          }
        });

        // Yield between chunks so Android UI touches & animations stay 60fps responsive
        if (start + UPSERT_CHUNK_SIZE < songs.length) {
          await yieldToUiFrame();
        }
      }
    } finally {
      await Promise.allSettled([
        insertSongStmt.finalizeAsync(),
        deleteFtsStmt.finalizeAsync(),
        insertFtsStmt.finalizeAsync(),
      ]);
    }

    this.invalidateCaches();
    return songs.length;
  }

  private rowToRecord(row: SqliteSongRow): SongSeedRecord {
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

  async searchOffline(
    rawQuery: string,
    category: FilterCategory = 'all',
    limit = 20
  ): Promise<SongSearchResult[]> {
    await this.init();
    const query = rawQuery.trim();
    if (!query) return [];

    let candidates: SongSeedRecord[] = [];

    if (Platform.OS === 'web') {
      candidates =
        category === 'all'
          ? this.webSongs
          : this.webSongs.filter((s) => s.category === category);
    } else {
      const db = this.sqliteDb;
      if (!db) return [];

      const categoryClause = category === 'all' ? '' : 'AND s.category = ?';

      const queryFts = async (
        ftsExpr: string,
        candidateLimit: number
      ): Promise<SqliteSongRow[]> => {
        if (!ftsExpr) return [];
        const sql = `
          SELECT s.*
          FROM songs_fts f
          JOIN songs s ON s.id = f.song_id
          WHERE songs_fts MATCH ?
          ${categoryClause}
          LIMIT ?
        `;
        const params =
          category === 'all'
            ? [ftsExpr, candidateLimit]
            : [ftsExpr, category, candidateLimit];
        return db.getAllAsync<SqliteSongRow>(sql, params);
      };

      let rows = await queryFts(buildFtsQuery(query, true), limit * 3);

      if (rows.length < 5) {
        const relaxed = await queryFts(buildFtsQuery(query, false), limit * 4);
        const seen = new Set(rows.map((r) => r.id));
        for (const r of relaxed) {
          if (!seen.has(r.id)) {
            seen.add(r.id);
            rows.push(r);
          }
        }
      }

      if (rows.length === 0) {
        rows =
          category === 'all'
            ? await db.getAllAsync<SqliteSongRow>('SELECT * FROM songs LIMIT 300')
            : await db.getAllAsync<SqliteSongRow>(
                'SELECT * FROM songs WHERE category = ? LIMIT 300',
                [category]
              );
      }

      candidates = rows.map((r) => this.rowToRecord(r));
    }

    const scored: SongSearchResult[] = [];
    for (const record of candidates) {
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
          source: 'offline',
          updatedAt: record.updatedAt,
        });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aHasLyrics = a.matchedSnippet ? 1 : 0;
      const bHasLyrics = b.matchedSnippet ? 1 : 0;
      if (bHasLyrics !== aHasLyrics) return bHasLyrics - aHasLyrics;
      return compareVietnameseFast(a.title, b.title);
    });
    return scored.slice(0, limit);
  }

  async getPopularSuggestions(
    category: FilterCategory = 'all',
    limit = 6
  ): Promise<SongSearchResult[]> {
    await this.init();

    let records: SongSeedRecord[] = [];
    if (Platform.OS === 'web') {
      records = (
        category === 'all'
          ? this.webSongs
          : this.webSongs.filter((s) => s.category === category)
      ).slice(0, limit);
    } else if (this.sqliteDb) {
      const rows =
        category === 'all'
          ? await this.sqliteDb.getAllAsync<SqliteSongRow>(
              'SELECT * FROM songs LIMIT ?',
              [limit]
            )
          : await this.sqliteDb.getAllAsync<SqliteSongRow>(
              'SELECT * FROM songs WHERE category = ? LIMIT ?',
              [category, limit]
            );
      records = rows.map((r) => this.rowToRecord(r));
    }

    return records.map((r) => ({
      id: r.id,
      title: r.title,
      originalTitle: r.originalTitle,
      artists: r.artists,
      category: r.category,
      matchedSnippet: formatSingleLineSnippet(r.lyricCues[0] ?? ''),
      matchSource: 'lyrics',
      score: 1,
      source: 'offline',
      updatedAt: r.updatedAt,
    }));
  }

  async getCatalogSongs(
    category: FilterCategory = 'all',
    limit?: number
  ): Promise<SongSearchResult[]> {
    await this.init();

    const cached = this.catalogCache[category];
    if (cached) {
      return typeof limit === 'number' ? cached.slice(0, limit) : cached;
    }

    let records: SongSeedRecord[] = [];
    if (Platform.OS === 'web') {
      records =
        category === 'all'
          ? [...this.webSongs]
          : this.webSongs.filter((s) => s.category === category);
    } else if (this.sqliteDb) {
      const rows =
        category === 'all'
          ? await this.sqliteDb.getAllAsync<SqliteSongRow>('SELECT * FROM songs')
          : await this.sqliteDb.getAllAsync<SqliteSongRow>(
              'SELECT * FROM songs WHERE category = ?',
              [category]
            );
      records = rows.map((r) => this.rowToRecord(r));
    }

    const mapped = this.recordsToCatalogResults(records);
    this.catalogCache[category] = mapped;
    return typeof limit === 'number' ? mapped.slice(0, limit) : mapped;
  }

  async getRandomCatalogSongs(
    category: FilterCategory = 'all',
    count = 5,
    excludeIds?: Set<string>
  ): Promise<SongSearchResult[]> {
    const fullCatalog = await this.getCatalogSongs(category);
    if (fullCatalog.length === 0) return [];

    const freshPool =
      excludeIds && excludeIds.size > 0
        ? fullCatalog.filter((song) => !excludeIds.has(song.id))
        : fullCatalog;

    const sourcePool =
      freshPool.length >= count ? [...freshPool] : [...fullCatalog];

    // Fisher-Yates partial shuffle for unbiased random picks across the entire catalog
    const targetCount = Math.min(count, sourcePool.length);
    for (let i = 0; i < targetCount; i += 1) {
      const randIdx = i + Math.floor(Math.random() * (sourcePool.length - i));
      const tmp = sourcePool[i];
      sourcePool[i] = sourcePool[randIdx];
      sourcePool[randIdx] = tmp;
    }

    return sourcePool.slice(0, targetCount);
  }

  async getStats(): Promise<OfflineCatalogStats> {
    await this.init();

    if (this.statsCache) {
      return this.statsCache;
    }

    if (Platform.OS === 'web') {
      const vn = this.webSongs.filter((s) => s.category === 'vn').length;
      const foreign_vn = this.webSongs.filter(
        (s) => s.category === 'foreign_vn'
      ).length;
      const latest = this.webSongs.reduce<string | null>((acc, s) => {
        if (!acc || s.updatedAt > acc) return s.updatedAt;
        return acc;
      }, null);
      const next = {
        total: this.webSongs.length,
        vn,
        foreign_vn,
        latestUpdatedAt: latest,
      };
      this.statsCache = next;
      return next;
    }

    const db = this.sqliteDb;
    if (!db) {
      return { total: 0, vn: 0, foreign_vn: 0, latestUpdatedAt: null };
    }

    const row = await db.getFirstAsync<{
      total: number;
      vn: number | null;
      foreign_vn: number | null;
      latest: string | null;
    }>(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN category = 'vn' THEN 1 ELSE 0 END) as vn,
        SUM(CASE WHEN category = 'foreign_vn' THEN 1 ELSE 0 END) as foreign_vn,
        MAX(updated_at) as latest
      FROM songs
    `);

    const next = {
      total: row?.total ?? 0,
      vn: row?.vn ?? 0,
      foreign_vn: row?.foreign_vn ?? 0,
      latestUpdatedAt: row?.latest ?? null,
    };
    this.statsCache = next;
    return next;
  }

  async getAllRecords(): Promise<SongSeedRecord[]> {
    await this.init();
    if (Platform.OS === 'web') {
      return [...this.webSongs];
    }
    const db = this.sqliteDb;
    if (!db) return [];
    const rows = await db.getAllAsync<SqliteSongRow>('SELECT * FROM songs');
    return rows.map((r) => this.rowToRecord(r));
  }

  /**
   * Silently persists a song the user viewed or sang into the offline library,
   * merging any newly discovered lyric cues so it is instantly searchable offline.
   * Returns true if a brand-new song record was added to the offline database.
   */
  async saveLearnedSongOffline(
    song: SongSearchResult,
    searchQuery?: string
  ): Promise<boolean> {
    await this.init();

    const cleanTitle = song.title.trim();
    if (cleanTitle.length < 2) return false;

    const targetKey = `${song.category}__${normalizeVietnamese(cleanTitle)}`;
    const existingRecords = await this.getAllRecords();
    const existing = existingRecords.find(
      (rec) => `${rec.category}__${normalizeVietnamese(rec.title)}` === targetKey
    );

    const candidateCues: string[] = [];
    const cleanSnippet = (song.matchedSnippet ?? '')
      .replace(/^\.{2,}\s*/, '')
      .replace(/\s*\.{2,}$/, '')
      .trim();
    if (cleanSnippet.length >= 4) {
      candidateCues.push(cleanSnippet);
    }

    const cleanQuery = (searchQuery ?? '').trim();
    if (cleanQuery.length >= 4) {
      const qNorm = normalizeVietnamese(cleanQuery);
      const titleNorm = normalizeVietnamese(cleanTitle);
      const artistNorm = normalizeVietnamese(song.artists.join(' '));
      if (qNorm && qNorm !== titleNorm && qNorm !== artistNorm) {
        candidateCues.push(cleanQuery);
      }
    }

    const mergeUniqueCues = (base: string[], additions: string[]): string[] => {
      const seen = new Set(base.map((c) => normalizeVietnamese(c)));
      const merged = [...base];
      for (const cue of additions) {
        const key = normalizeVietnamese(cue);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        merged.push(cue);
        if (merged.length >= 8) break;
      }
      return merged;
    };

    const now = new Date().toISOString();

    if (existing) {
      const mergedCues = mergeUniqueCues(existing.lyricCues, candidateCues);
      if (mergedCues.length === existing.lyricCues.length) {
        return false;
      }
      await this.upsertSongs([
        {
          ...existing,
          lyricCues: mergedCues,
          updatedAt: now,
        },
      ]);
      return false;
    }

    const learnedId =
      song.id && song.id.trim()
        ? song.id.trim()
        : `learned-${normalizeVietnamese(cleanTitle).replace(/\s+/g, '-')}`;

    await this.upsertSongs([
      {
        id: learnedId,
        title: cleanTitle,
        originalTitle: song.originalTitle,
        artists:
          song.artists.length > 0 ? song.artists : ['Nhiều ca sĩ'],
        category: song.category,
        lyricCues: mergeUniqueCues([], candidateCues),
        updatedAt: now,
      },
    ]);
    return true;
  }
}

export const offlineDb = new OfflineSongDatabase();
