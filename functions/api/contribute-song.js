/**
 * Cloudflare Pages Function: POST /api/contribute-song
 *
 * Securely receives newly discovered karaoke songs from the vKara mobile app,
 * runs 4-layer quality validation, rate-limiting, and 100% cross-catalog
 * Vietnamese deduplication, then commits clean entries directly to:
 *   huynguyenscb/kho-bai-hat-karaoke-cap-nhat (main)
 *
 * Required Cloudflare Pages secret (Settings -> Environment variables):
 *   CATALOG_GITHUB_TOKEN (Fine-Grained PAT scoped ONLY to
 *   huynguyenscb/kho-bai-hat-karaoke-cap-nhat with Contents: Read & Write)
 */

const CATALOG_OWNER = 'huynguyenscb';
const CATALOG_REPO = 'kho-bai-hat-karaoke-cap-nhat';
const CATALOG_BRANCH = 'main';
const VN_PATH = 'data/nhac-viet.json';
const FN_PATH = 'data/nhac-ngoai-loi-viet.json';
const VERSION_PATH = 'version.json';

const MAX_BODY_BYTES = 4096;
const MAX_WRITES_PER_IP_PER_HOUR = 12;
const MAX_CONFLICT_RETRIES = 3;

const JUNK_TITLE_PATTERN =
  /\b(karaoke|tone\s*(?:nam|nu)|tong\s*(?:nam|nu)|beat\s*(?:goc|chuan|moi|hay)|nhac\s*song|official\s*(?:mv|video|audio)?|mv\s*official|lyric\s*video|lyrics?|full\s*hd|4k|1080p|remix|nonstop|lien\s*khuc|tuyen\s*tap|medley|playlist|mashup|parody|nhac\s*che|tiktok|shorts|livestream|huong\s*dan|guitar\s*solo|piano\s*cover|http|www|\.com|\.vn)\b/i;

const PROMO_SNIPPET_PATTERN =
  /(https?:\/\/|www\.|\.com\b|\.vn\b|shopee|lazada|facebook|zalo|tiktok|instagram|subscribe|dang\s*ky|ban\s*quyen|karaoke|tone\s*(?:nam|nu)|beat\s*(?:goc|chuan)|produced\s*by|composer|tac\s*gia|sang\s*tac|#|►|▻|⏭|⏩|\|)/i;

const PLACEHOLDER_ARTISTS = new Set([
  '',
  'nhieu ca si',
  'chua ro ca si',
  'unknown',
  'various artists',
]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-VKara-Client',
    },
  });
}

function normalizeVietnamese(input) {
  return String(input || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function isDuplicateTitle(normA, normB) {
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 7 && Math.abs(normA.length - normB.length) <= 1) {
    return levenshtein(normA, normB) <= 1;
  }
  return false;
}

function cleanSnippet(raw) {
  const cleaned = String(raw || '')
    .replace(/^\.{2,}\s*/, '')
    .replace(/\s*\.{2,}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 10 || cleaned.length > 140) return '';
  if (PROMO_SNIPPET_PATTERN.test(normalizeVietnamese(cleaned))) return '';
  if (PROMO_SNIPPET_PATTERN.test(cleaned)) return '';
  return cleaned;
}

function validateSongPayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid payload' };
  }

  const rawTitle = String(body.title || '')
    .replace(/\s+/g, ' ')
    .trim();
  const normTitle = normalizeVietnamese(rawTitle);
  const titleWords = normTitle.split(' ').filter(Boolean);

  if (
    rawTitle.length < 2 ||
    rawTitle.length > 60 ||
    titleWords.length === 0 ||
    titleWords.length > 9 ||
    /^\d+$/.test(normTitle) ||
    /[<>@#{}|]/.test(rawTitle) ||
    JUNK_TITLE_PATTERN.test(normTitle)
  ) {
    return { error: 'Rejected title quality' };
  }

  const rawArtists = Array.isArray(body.artists)
    ? body.artists.map((a) => String(a || '').trim()).filter(Boolean)
    : typeof body.artists === 'string'
    ? [body.artists.trim()].filter(Boolean)
    : [];

  const cleanArtists = rawArtists
    .filter((a) => {
      const n = normalizeVietnamese(a);
      return (
        a.length >= 2 &&
        a.length <= 36 &&
        !PLACEHOLDER_ARTISTS.has(n) &&
        !JUNK_TITLE_PATTERN.test(n) &&
        !/[<>@#{}|]|https?:/.test(a)
      );
    })
    .slice(0, 3);

  const artistLabel =
    cleanArtists.length > 0 ? cleanArtists.join(' & ') : 'Nhiều ca sĩ';
  const hasRealArtist = cleanArtists.length > 0;

  const category = body.category === 'foreign_vn' ? 'foreign_vn' : 'vn';
  const originalTitle = String(body.originalTitle || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const lyricSnippet = cleanSnippet(body.lyricSnippet);

  return {
    song: {
      title: rawTitle,
      normTitle,
      artistLabel,
      hasRealArtist,
      category,
      originalTitle,
      lyricSnippet,
    },
  };
}

function getVietnamIsoNow() {
  const now = new Date();
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const vn = new Date(vnMs);
  const pad = (n) => String(n).padStart(2, '0');
  const y = vn.getUTCFullYear();
  const m = pad(vn.getUTCMonth() + 1);
  const d = pad(vn.getUTCDate());
  const hh = pad(vn.getUTCHours());
  const mm = pad(vn.getUTCMinutes());
  const ss = pad(vn.getUTCSeconds());
  return {
    iso: `${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`,
    datePrefix: `${y}.${m}.${d}`,
  };
}

function decodeBase64Utf8(base64Str) {
  const clean = String(base64Str || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchGitHubFile(token, filePath) {
  const url = `https://api.github.com/repos/${CATALOG_OWNER}/${CATALOG_REPO}/contents/${filePath}?ref=${CATALOG_BRANCH}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'vKara-Catalog-Sync',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!resp.ok) {
    throw new Error(`GitHub GET ${filePath} failed (${resp.status})`);
  }
  const data = await resp.json();
  let rawText = '';
  if (typeof data.content === 'string' && data.content.trim()) {
    rawText = decodeBase64Utf8(data.content);
  } else if (data.download_url) {
    const rawResp = await fetch(data.download_url, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': 'vKara-Catalog-Sync',
      },
    });
    if (!rawResp.ok) {
      throw new Error(`GitHub raw GET ${filePath} failed (${rawResp.status})`);
    }
    rawText = await rawResp.text();
  }
  return {
    sha: data.sha,
    json: JSON.parse(rawText),
  };
}

async function putGitHubFile(token, filePath, jsonObj, sha, message) {
  const url = `https://api.github.com/repos/${CATALOG_OWNER}/${CATALOG_REPO}/contents/${filePath}`;
  const content = `${JSON.stringify(jsonObj, null, 2)}\n`;
  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'vKara-Catalog-Sync',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({
      message,
      content: encodeBase64Utf8(content),
      sha,
      branch: CATALOG_BRANCH,
    }),
  });
  return resp;
}

async function checkAndIncrementRateLimit(ip) {
  try {
    const cache = caches.default;
    const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
    const keyUrl = `https://vkara-ratelimit.internal/contribute/${encodeURIComponent(
      ip || 'unknown'
    )}/${hourBucket}`;
    const cacheKey = new Request(keyUrl, { method: 'GET' });
    const cached = await cache.match(cacheKey);
    const currentCount = cached ? parseInt(await cached.text(), 10) || 0 : 0;
    if (currentCount >= MAX_WRITES_PER_IP_PER_HOUR) {
      return { allowed: false, count: currentCount };
    }
    const nextCount = currentCount + 1;
    await cache.put(
      cacheKey,
      new Response(String(nextCount), {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      })
    );
    return { allowed: true, count: nextCount };
  } catch {
    // Allow if Cache API unavailable in local preview
    return { allowed: true, count: 1 };
  }
}

function nextIdForRows(rows, prefix) {
  let maxNum = 0;
  let maxStt = 0;
  for (const row of rows) {
    if (typeof row.stt === 'number' && row.stt > maxStt) {
      maxStt = row.stt;
    }
    const m = String(row.id || '').match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const nextNum = Math.max(maxNum, rows.length) + 1;
  return {
    stt: Math.max(maxStt, rows.length) + 1,
    id: `${prefix}-${String(nextNum).padStart(4, '0')}`,
  };
}

function computeNextCatalogVersion(prevVersion, datePrefix) {
  const match = String(prevVersion || '').match(/^(\d{4}\.\d{2}\.\d{2})-(\d+)$/);
  if (match && match[1] === datePrefix) {
    return `${datePrefix}-${parseInt(match[2], 10) + 1}`;
  }
  return `${datePrefix}-1`;
}

async function bumpVersionManifest(token, vnCount, fnCount, titleAdded) {
  try {
    const versionFile = await fetchGitHubFile(token, VERSION_PATH);
    const manifest = versionFile.json;
    const { iso, datePrefix } = getVietnamIsoNow();
    manifest.catalog_version = computeNextCatalogVersion(
      manifest.catalog_version,
      datePrefix
    );
    manifest.updated_at = iso;
    manifest.release_notes = `Tự động đồng bộ kho bài hát (${vnCount} bài Nhạc Việt & ${fnCount} bài Nhạc ngoại lời Việt) — mới thêm: ${titleAdded}.`;
    await putGitHubFile(
      token,
      VERSION_PATH,
      manifest,
      versionFile.sha,
      `Auto-sync: Cập nhật version.json (${manifest.catalog_version})`
    );
  } catch {
    // Non-fatal: the song file itself was already committed cleanly
  }
}

export async function onRequestOptions() {
  return jsonResponse({ ok: true }, 200);
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const clientHeader = request.headers.get('X-VKara-Client');
  if (clientHeader !== 'vkara-mobile') {
    return jsonResponse({ ok: false, status: 'forbidden' }, 403);
  }

  const token = String(env?.CATALOG_GITHUB_TOKEN || '').trim();
  if (!token) {
    return jsonResponse({ ok: false, status: 'not_configured' }, 503);
  }

  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ ok: false, status: 'bad_request' }, 400);
  }

  if (!rawBody || rawBody.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, status: 'payload_too_large' }, 413);
  }

  let parsedBody;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, status: 'invalid_json' }, 400);
  }

  const validated = validateSongPayload(parsedBody);
  if (validated.error || !validated.song) {
    return jsonResponse(
      { ok: false, status: 'rejected', reason: validated.error },
      400
    );
  }

  const incoming = validated.song;
  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown';

  for (let attempt = 1; attempt <= MAX_CONFLICT_RETRIES; attempt += 1) {
    try {
      // Load BOTH catalog files to enforce 100% cross-category deduplication
      const [vnFile, fnFile] = await Promise.all([
        fetchGitHubFile(token, VN_PATH),
        fetchGitHubFile(token, FN_PATH),
      ]);

      const vnRows = Array.isArray(vnFile.json) ? vnFile.json : [];
      const fnRows = Array.isArray(fnFile.json) ? fnFile.json : [];

      const findExisting = (rows) =>
        rows.find((r) =>
          isDuplicateTitle(
            normalizeVietnamese(r?.ten_bai_hat || r?.title || ''),
            incoming.normTitle
          )
        );

      const existingVn = findExisting(vnRows);
      const existingFn = findExisting(fnRows);
      const existing = existingVn || existingFn;

      if (existing) {
        // Already exists in shared catalog — check if we can enrich missing lyric/artist
        const existingArtistNorm = normalizeVietnamese(existing.ca_si || '');
        const needsArtist =
          PLACEHOLDER_ARTISTS.has(existingArtistNorm) && incoming.hasRealArtist;
        const needsLyric =
          !String(existing.loi_bai_hat || '').trim() &&
          Boolean(incoming.lyricSnippet);

        if (!needsArtist && !needsLyric) {
          return jsonResponse({
            ok: true,
            status: 'duplicate',
            id: existing.id,
          });
        }

        const rate = await checkAndIncrementRateLimit(clientIp);
        if (!rate.allowed) {
          return jsonResponse({ ok: false, status: 'rate_limited' }, 429);
        }

        const { iso } = getVietnamIsoNow();
        if (needsArtist) existing.ca_si = incoming.artistLabel;
        if (needsLyric) existing.loi_bai_hat = incoming.lyricSnippet;
        existing.updated_at = iso;

        const targetPath = existingVn ? VN_PATH : FN_PATH;
        const targetRows = existingVn ? vnRows : fnRows;
        const targetSha = existingVn ? vnFile.sha : fnFile.sha;

        const putResp = await putGitHubFile(
          token,
          targetPath,
          targetRows,
          targetSha,
          `Auto-sync: Bổ sung lời/ca sĩ "${existing.ten_bai_hat}"`
        );

        if (putResp.status === 409 || putResp.status === 422) {
          await new Promise((r) => setTimeout(r, 250 * attempt));
          continue;
        }
        if (!putResp.ok) {
          return jsonResponse(
            { ok: false, status: 'github_write_error' },
            502
          );
        }

        return jsonResponse({
          ok: true,
          status: 'enriched',
          id: existing.id,
        });
      }

      // Genuinely new song — apply rate limit before committing
      const rate = await checkAndIncrementRateLimit(clientIp);
      if (!rate.allowed) {
        return jsonResponse({ ok: false, status: 'rate_limited' }, 429);
      }

      const isForeign = incoming.category === 'foreign_vn';
      const targetPath = isForeign ? FN_PATH : VN_PATH;
      const targetRows = isForeign ? fnRows : vnRows;
      const targetSha = isForeign ? fnFile.sha : vnFile.sha;
      const prefix = isForeign ? 'fn' : 'vn';
      const { stt, id } = nextIdForRows(targetRows, prefix);
      const { iso } = getVietnamIsoNow();

      const newRow = {
        stt,
        id,
        ten_bai_hat: incoming.title,
        ca_si: incoming.artistLabel,
        phan_loai: incoming.category,
        the_loai: isForeign ? 'Nhạc ngoại lời Việt' : 'Nhạc Việt',
        ten_goc: incoming.originalTitle,
        loi_bai_hat: incoming.lyricSnippet,
        updated_at: iso,
      };

      const nextRows = [...targetRows, newRow];
      const putResp = await putGitHubFile(
        token,
        targetPath,
        nextRows,
        targetSha,
        `Auto-sync: Thêm bài hát "${incoming.title}" (${incoming.artistLabel})`
      );

      if (putResp.status === 409 || putResp.status === 422) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
        continue;
      }

      if (!putResp.ok) {
        return jsonResponse({ ok: false, status: 'github_write_error' }, 502);
      }

      const nextVnCount = isForeign ? vnRows.length : nextRows.length;
      const nextFnCount = isForeign ? nextRows.length : fnRows.length;
      await bumpVersionManifest(token, nextVnCount, nextFnCount, incoming.title);

      return jsonResponse({
        ok: true,
        status: 'added',
        id,
      });
    } catch {
      if (attempt < MAX_CONFLICT_RETRIES) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
        continue;
      }
      return jsonResponse({ ok: false, status: 'internal_error' }, 500);
    }
  }

  return jsonResponse({ ok: false, status: 'conflict_retry_exhausted' }, 409);
}
