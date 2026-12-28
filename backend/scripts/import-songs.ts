import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KaraokeDatabase } from '../src/db.js';
import type { SongCategory, SongSeedRecord } from '../src/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = fs.existsSync(path.resolve(__dirname, '../package.json'))
  ? path.resolve(__dirname, '..')
  : path.resolve(__dirname, '../..');
const defaultDbPath = path.join(backendDir, 'data/karaoke.sqlite');

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function loadSongsFromFile(filePath: string): SongSeedRecord[] {
  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf-8');

  if (ext === '.json') {
    const parsed = JSON.parse(content) as SongSeedRecord[];
    if (!Array.isArray(parsed)) {
      throw new Error('JSON file must contain an array of song objects.');
    }
    return parsed.map((item) => ({
      ...item,
      updatedAt: item.updatedAt || new Date().toISOString(),
    }));
  }

  if (ext === '.csv') {
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (name: string) => headers.indexOf(name.toLowerCase());

    const songs: SongSeedRecord[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const id = cols[idx('id')] || `custom-${Date.now()}-${i}`;
      const title = cols[idx('title')] || '';
      const originalTitle = cols[idx('originaltitle')] || undefined;
      const artistsRaw = cols[idx('artists')] || '';
      const catRaw = cols[idx('category')] || 'vn';
      const cuesRaw = cols[idx('lyriccues')] || '';

      if (!title || !cuesRaw) continue;
      const category: SongCategory = catRaw === 'foreign_vn' ? 'foreign_vn' : 'vn';

      songs.push({
        id,
        title,
        originalTitle: originalTitle || undefined,
        artists: artistsRaw.split('|').map((s) => s.trim()).filter(Boolean),
        category,
        lyricCues: cuesRaw.split('|').map((s) => s.trim()).filter(Boolean),
        updatedAt: new Date().toISOString(),
      });
    }
    return songs;
  }

  throw new Error(`Unsupported file format "${ext}". Use .json or .csv.`);
}

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('Usage: node --experimental-strip-types scripts/import-songs.ts <path-to-json-or-csv>');
  process.exit(1);
}

const resolvedInput = path.resolve(process.cwd(), inputPath);
const dbPath = process.env.KARAOKE_DB_PATH || defaultDbPath;

const songs = loadSongsFromFile(resolvedInput);
const db = new KaraokeDatabase(dbPath);
const imported = db.upsertSongs(songs);
const stats = db.getStats();
db.close();

console.log(`Imported ${imported} songs into ${dbPath}. Total catalog: ${stats.total} (${stats.vn} VN, ${stats.foreign_vn} Foreign-VN).`);
