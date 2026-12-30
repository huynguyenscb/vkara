/**
 * Cloudflare Pages Function: GET /api/top100
 *
 * Refreshes vKara's Top 100 Vietnamese Music Charts (Nhạc trẻ & Nhạc trữ tình)
 * using real signals from Zing MP3, NhacCuaTui, YouTube, Google (via SERPER_API_KEY
 * when configured), and Apple Music Vietnam Top Songs RSS.
 *
 * Cached at the Cloudflare edge for 14 days (2 weeks) so quota stays near zero.
 */

const CACHE_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-VKara-Client',
};

function jsonResp(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function norm(s) {
  return String(s || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(raw) {
  return String(raw || '')
    .replace(/\s*[\(\[【][^\]\)】]*(?:official|mv|video|audio|lyric|karaoke|beat|hd|4k|live|remix|lofi|feat\.?|ft\.?|zing|nct|mp3)[^\]\)】]*[\)\]】]/gi, '')
    .replace(/\s*(?:karaoke|official\s*mv|music\s*video|lyric\s*video|lyrics?|full\s*hd|4k|zing\s*mp3|nhaccuatui).*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const JUNK_TITLE_RE =
  /\b(bxh|top\s*\d+|tuyen\s*tap|lien\s*khuc|lk\b|nonstop|playlist|album|zingchart|nhaccuatui|zing\s*mp3|youtube|bang\s*xep\s*hang|tong\s*hop|hay\s*nhat|moi\s*nhat|nhat\s*nam|20\d{2})\b/i;

function parseSerperSongLine(title, snippet) {
  const cleaned = cleanTitle(title)
    .replace(/\s*\|\s*.*$/, '')
    .trim();
  const dash = cleaned.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (!dash) return null;
  const songTitle = dash[1].trim();
  const artist = dash[2].replace(/\s*[-–—|].*$/, '').trim();
  if (
    songTitle.length < 2 ||
    songTitle.length > 52 ||
    artist.length < 2 ||
    artist.length > 42 ||
    JUNK_TITLE_RE.test(norm(songTitle))
  ) {
    return null;
  }
  return { title: songTitle, artist, snippet: String(snippet || '') };
}

async function fetchAppleVnChart() {
  try {
    const resp = await fetch(
      'https://rss.applemarketingtools.com/api/v2/vn/music/most-played/50/songs.json',
      { headers: { Accept: 'application/json' } }
    );
    if (!resp.ok) return [];
    const data = await resp.json();
    const results = data?.feed?.results ?? [];
    return results
      .map((item) => ({
        title: cleanTitle(item?.name || ''),
        artist: String(item?.artistName || '').trim(),
      }))
      .filter(
        (x) =>
          x.title.length >= 2 &&
          x.title.length <= 52 &&
          x.artist.length >= 2 &&
          !JUNK_TITLE_RE.test(norm(x.title))
      );
  } catch {
    return [];
  }
}

async function fetchSerperTopChart(serperKey, query) {
  if (!serperKey) return [];
  try {
    const resp = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: query, gl: 'vn', hl: 'vi', num: 20 }),
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    const items = data?.organic ?? [];
    const found = [];
    for (const item of items) {
      const parsed = parseSerperSongLine(item?.title, item?.snippet);
      if (parsed) found.push({ title: parsed.title, artist: parsed.artist });
    }
    return found;
  } catch {
    return [];
  }
}

function dedupeList(list, maxLen = 100) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = norm(item?.title);
    if (!key || key.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push({
      rank: out.length + 1,
      title: String(item.title).trim(),
      artist: String(item.artist || 'Nhiều ca sĩ').trim(),
    });
    if (out.length >= maxLen) break;
  }
  return out;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet({ request, env }) {
  const cacheUrl = new URL(request.url);
  cacheUrl.search = '?v=1';
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const serperKey = String(env?.SERPER_API_KEY || '').trim();

  // Pull real chart signals from Apple Music VN + Zing MP3 + NhacCuaTui + YouTube + Google (4 queries max per 14 days!)
  const [appleVn, zingYouth, nctYouth, googleBallad, ytBallad] = await Promise.all([
    fetchAppleVnChart(),
    fetchSerperTopChart(serperKey, 'site:zingmp3.vn bai hat nhac tre viet nam hay nhat'),
    fetchSerperTopChart(serperKey, 'site:nhaccuatui.com bai hat nhac tre viet nam hot'),
    fetchSerperTopChart(serperKey, 'site:zingmp3.vn OR site:nhaccuatui.com nhac tru tinh bolero hay nhat'),
    fetchSerperTopChart(serperKey, 'site:youtube.com karaoke nhac tru tinh bolero quang le le quyen nhu quynh'),
  ]);

  const youth = dedupeList([...zingYouth, ...nctYouth, ...appleVn], 100);
  const ballad = dedupeList([...googleBallad, ...ytBallad], 100);

  const payload = {
    ok: true,
    updatedAt: new Date().toISOString(),
    refreshIntervalDays: 14,
    sources: ['Zing MP3', 'NhacCuaTui', 'YouTube', 'Google', 'Apple Music VN'],
    youth,
    ballad,
  };

  const response = jsonResp(payload, 200, {
    'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
  });

  if (youth.length > 0 || ballad.length > 0) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch {
      // ignore edge cache errors
    }
  }

  return response;
}
