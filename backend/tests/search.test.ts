import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { KaraokeDatabase } from '../src/db.js';
import { normalizeVietnamese } from '../src/textUtils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = fs.existsSync(path.resolve(__dirname, '../../data'))
  ? path.resolve(__dirname, '../..')
  : path.resolve(__dirname, '../../..');

describe('Vietnamese Karaoke FTS5 Search & Sync', () => {
  it('folds Vietnamese diacritics including đ/Đ accurately', () => {
    assert.equal(normalizeVietnamese('Đắp Mộ Cuộc Tình!'), 'dap mo cuoc tinh');
    assert.equal(
      normalizeVietnamese('Người ấy có tốt với em?'),
      'nguoi ay co tot voi em'
    );
    assert.equal(
      normalizeVietnamese('Độ Ta Không Độ Nàng'),
      'do ta khong do nang'
    );
  });

  it('finds songs by accentless lyric snippets and returns strictly 1-line snippet without full lyrics', () => {
    const db = new KaraokeDatabase(':memory:');
    const seeded = db.seedIfEmpty([
      path.join(rootDir, 'data/songs.seed.json'),
      path.join(rootDir, 'data/songs.online-extra.json'),
    ]);
    assert.ok(seeded >= 50, `Expected >= 50 seeded songs, got ${seeded}`);

    // Accentless lyric search for Nhạc Việt
    const hitVn = db.searchSongs('nguoi ay co tot voi em', 'all', 10);
    assert.ok(hitVn.length > 0);
    assert.equal(hitVn[0].title, 'Người Ấy');
    assert.ok(hitVn[0].matchedSnippet.includes('Người ấy có tốt với em'));
    assert.ok(!('lyricCues' in hitVn[0]), 'Search results must never expose full lyricCues');
    assert.ok(!('key' in hitVn[0]) && !('tone' in hitVn[0]), 'No musical key/tone field');

    // Accentless lyric search for Nhạc ngoại lời Việt
    const hitForeign = db.searchSongs('duong vao tim em oi bang gia', 'foreign_vn', 10);
    assert.ok(hitForeign.length > 0);
    assert.equal(hitForeign[0].title, 'Người Tình Mùa Đông');
    assert.equal(hitForeign[0].category, 'foreign_vn');
    assert.ok(hitForeign[0].originalTitle?.includes('Rouge'));

    // Online-only song search
    const hitExtra = db.searchSongs('phat o tren kia cao qua', 'all', 10);
    assert.ok(hitExtra.length > 0);
    assert.equal(hitExtra[0].title, 'Độ Ta Không Độ Nàng');

    // Typo-tolerant search (e.g., "cat doi noi sau" with typo "noi saau")
    const hitTypo = db.searchSongs('cat doi noi saau', 'vn', 10);
    assert.ok(hitTypo.length > 0);
    assert.equal(hitTypo[0].title, 'Cắt Đôi Nỗi Sầu');

    db.close();
  });

  it('returns only delta updates when syncing with since timestamp', () => {
    const db = new KaraokeDatabase(':memory:');
    db.seedIfEmpty([
      path.join(rootDir, 'data/songs.seed.json'),
      path.join(rootDir, 'data/songs.online-extra.json'),
    ]);

    const delta = db.getSongsSince('2026-01-01T00:00:00.000Z');
    assert.equal(delta.songs.length, 8);
    assert.ok(delta.songs.some((s) => s.title === 'Độ Ta Không Độ Nàng'));

    const emptyDelta = db.getSongsSince('2026-12-31T00:00:00.000Z');
    assert.equal(emptyDelta.songs.length, 0);

    db.close();
  });
});
