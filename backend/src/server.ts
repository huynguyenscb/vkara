import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { KaraokeDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = fs.existsSync(path.resolve(__dirname, '../../data'))
  ? path.resolve(__dirname, '../..')
  : path.resolve(__dirname, '../../..');
const backendDir = fs.existsSync(path.resolve(__dirname, '../package.json'))
  ? path.resolve(__dirname, '..')
  : path.resolve(__dirname, '../..');
const dbPath = process.env.KARAOKE_DB_PATH || path.join(backendDir, 'data/karaoke.sqlite');
const port = Number.parseInt(process.env.PORT || '8787', 10);

const db = new KaraokeDatabase(dbPath);
const seeded = db.seedIfEmpty([
  path.join(rootDir, 'data/songs.seed.json'),
  path.join(rootDir, 'data/songs.online-extra.json'),
]);

if (seeded > 0) {
  console.log(`[tim-karaoke-api] Seeded ${seeded} songs into ${dbPath}`);
}

const app = createApp(db);

app.listen(port, '0.0.0.0', () => {
  const stats = db.getStats();
  console.log(
    `[tim-karaoke-api] Listening on http://0.0.0.0:${port} (${stats.total} songs: ${stats.vn} VN, ${stats.foreign_vn} Foreign-VN)`
  );
});
