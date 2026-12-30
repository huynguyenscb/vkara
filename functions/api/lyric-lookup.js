/**
 * Cloudflare Pages Function: GET/POST /api/lyric-lookup
 *
 * Uses Google.com.vn search via Serper.dev (recommended, 2,500 free queries/month)
 * OR Google Programmable Search (CSE) to identify the exact Vietnamese song title,
 * singer, and a single short matched cue snippet from any lyric phrase.
 *
 * Never stores or returns full copyrighted lyrics.
 * Aggressively caches results at Cloudflare Edge (14 days) to conserve API quota.
 *
 * Supported Cloudflare Pages secrets (Settings -> Environment variables):
 *   1) SERPER_API_KEY (recommended — https://serper.dev)
 *   2) GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX (alternative — Google Cloud CSE)
 */

const CACHE_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
const MAX_UNCACHED_PER_IP_PER_HOUR = 45;
const REQUEST_TIMEOUT_MS = 4800;

const TRUSTED_DOMAIN_WEIGHTS = new Map([
  ['tkaraoke.com', 1.4],
  ['lyric.tkaraoke.com', 1.4],
  ['hopamchuan.vn', 1.35],
  ['hopamviet.vn', 1.35],
  ['hopam.vn', 1.2],
  ['nhaccuatui.com', 1.25],
  ['zingmp3.vn', 1.25],
  ['loibaihat.mobi', 1.2],
  ['loibaihat.biz', 1.2],
  ['loibaihat.com', 1.2],
  ['loibaihat.co', 1.15],
  ['nhac.vn', 1.15],
  ['chiasenhac.vn', 1.1],
  ['keeng.vn', 1.1],
  ['ai-hay.vn', 1.05],
  ['genius.com', 1.05],
  ['youtube.com', 0.9],
  ['youtu.be', 0.9],
  ['music.apple.com', 0.95],
  ['open.spotify.com', 0.95],
]);

const FOREIGN_VN_PATTERN =
  /\b(nhac hoa loi viet|nhac ngoai loi viet|nhac trung loi viet|nhac han loi viet|nhac anh loi viet|nhac phap loi viet|nhac nhat loi viet|nhac thai loi viet|loi viet)\b/i;

const NON_SINGER_WORDS =
  /\b(tkaraoke|hop am chuan|hop am viet|hop am|loi bai hat|lyrics?|zing\s*mp3|nhaccuatui|nct|chiasenhac|karaoke|official|youtube|spotify|apple music|tone nam|tone nu|tong nam|tong nu|beat|video|audio|mp3|flac|hd|4k|nhac vang|bolero|tru tinh|nhac tre|nhac song|tuyen tap|lien khuc|playlist|album|ai-hay|hoan canh|chu de|y nghia|noi dung|phan tich|nhac si|sang tac|tac gia|pdf|not nhac|sheet)\b/i;

const JUNK_TITLE_PATTERN =
  /\b(tuyen tap|lien khuc|nonstop|medley|top\s*\d+|full album|playlist|nhac che|parody|tiktok|shorts|huong dan|tim kiem|cau hoi|pdf|not nhac|sheet|dan tranh|sao truc|dan bau|piano cover|guitar solo|nhac si)\b/i;

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-VKara-Client',
      ...extraHeaders,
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

function getHostname(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function getDomainWeight(urlStr) {
  const host = getHostname(urlStr);
  if (!host) return 0.7;
  if (TRUSTED_DOMAIN_WEIGHTS.has(host)) return TRUSTED_DOMAIN_WEIGHTS.get(host);
  for (const [domain, weight] of TRUSTED_DOMAIN_WEIGHTS.entries()) {
    if (host.endsWith(`.${domain}`)) return weight;
  }
  return 0.75;
}

function toSmartTitleCase(text) {
  const trimmed = String(text || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g, '');
  if (letters.length >= 4 && upperLetters.length / letters.length > 0.72) {
    return trimmed
      .toLocaleLowerCase('vi-VN')
      .replace(/(^|[\s([\-/])(\p{L})/gu, (_, sep, ch) => {
        return `${sep}${ch.toLocaleUpperCase('vi-VN')}`;
      });
  }
  return trimmed;
}

function cleanArtistCandidate(raw) {
  const cleaned = String(raw || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/^\s*(?:ca\s*s[ĩi]|cs\.?|tr[ìi]nh\s*b[àa]y|th[ểe]\s*hi[ệe]n|ft\.?|feat\.?)\s*[:.\-]?\s*/i, '')
    .replace(/\s*(?:mp3|flac|hd|4k|official|lyrics?|karaoke|tone\s*\w+|tông\s*\w+).*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (cleaned.length < 2 || cleaned.length > 36) return '';
  if (/[|<>@#{}]|https?:|\d{3,}/.test(cleaned)) return '';
  const norm = normalizeVietnamese(cleaned);
  if (!norm || NON_SINGER_WORDS.test(norm)) return '';
  if (norm.split(' ').filter(Boolean).length > 5) return '';
  return toSmartTitleCase(cleaned);
}

function splitArtists(raw) {
  const parts = String(raw || '')
    .split(/\s*(?:&|,|\/|\bv[àa]\b|\bft\.?|\bfeat\.?)\s*/i)
    .map((p) => cleanArtistCandidate(p))
    .filter(Boolean);
  return Array.from(new Set(parts)).slice(0, 3);
}

function cleanSongTitle(raw) {
  let out = String(raw || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:tone|tông|karaoke|beat|official|mv|lyric|sáng tác|st|nhạc|lời|full|cover|live|remix|audio|video|ft\.?|feat\.?)[^)]*\)/gi, ' ')
    .replace(/^\s*(?:l[ờo]i\s*b[àa]i\s*h[áa]t|h[ợo]p\s*[âa]m|karaoke|b[àa]i\s*h[áa]t|ca\s*kh[úu]c|nghe\s*b[àa]i\s*h[áa]t|t[ảa]i\s*nh[ạa]c|video|mv|official\s*(?:mv|audio|video)?)\s*[:\-–—]?\s*/i, '')
    .replace(/\s*(?:l[ờo]i\s*b[àa]i\s*h[áa]t|h[ợo]p\s*[âa]m|karaoke|official\s*(?:mv|audio|video)?|beat\s*(?:chu[ẩa]n|g[ốo]c)?|tone\s*(?:nam|n[ữư])|tông\s*(?:nam|n[ữư])|lyrics?|mp3|flac)\s*$/i, '')
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, '')
    .replace(/\s*[-–—|/:,.]+\s*$/g, '')
    .replace(/^\s*[-–—|/:,.]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (out.length < 2 || out.length > 58) return '';
  const norm = normalizeVietnamese(out);
  if (!norm || JUNK_TITLE_PATTERN.test(norm)) return '';
  if (NON_SINGER_WORDS.test(norm) && norm.split(' ').length <= 3) return '';
  return toSmartTitleCase(out);
}

function extractArtistFromSnippet(snippet) {
  const s = String(snippet || '');
  const m = s.match(
    /(?:ca\s*s[ĩi]|tr[ìi]nh\s*b[àa]y|th[ểe]\s*hi[ệe]n|b[ởo]i)\s*[:\-]\s*([^.|;\n\r,–—]{2,36})/i
  );
  if (m && m[1]) {
    return splitArtists(m[1]);
  }
  return [];
}

function extractShortLyricSnippet(snippet, query) {
  const clean = String(snippet || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';

  const qNorm = normalizeVietnamese(query);
  const qTokens = qNorm.split(' ').filter(Boolean);
  const fragments = clean
    .split(/(?:\.{2,}|…|\s+\|\s+|\s+[•·]\s+|\n)/)
    .map((f) => f.trim())
    .filter((f) => f.length >= 12 && f.length <= 130);

  let best = '';
  let bestHits = 0;
  for (const frag of fragments) {
    const fNorm = normalizeVietnamese(frag);
    if (!fNorm) continue;
    if (fNorm.includes(qNorm)) {
      best = frag;
      bestHits = 999;
      break;
    }
    const hits = qTokens.filter((t) => fNorm.includes(t)).length;
    if (hits > bestHits && hits >= Math.ceil(qTokens.length * 0.5)) {
      bestHits = hits;
      best = frag;
    }
  }

  const chosen = best || clean.slice(0, 96);
  const trimmed = chosen.length > 96 ? `${chosen.slice(0, 93).trimEnd()}...` : chosen;
  return `...${trimmed.replace(/^\.{2,}\s*/, '').replace(/\s*\.{2,}$/, '')}...`;
}

function parseGoogleResultToSong(item, query, requestedCategory) {
  const rawTitle = String(item?.title || '').trim();
  const link = String(item?.link || item?.url || '').trim();
  const snippet = String(item?.snippet || '').trim();
  if (!rawTitle) return null;

  // Drop site suffix after "|", e.g. "Gọi Đò - Dương Ngọc Thái | TKaraoke"
  const beforePipe = rawTitle.split(/\s+\|\s+/)[0].trim();

  // Strip leading "Lời bài hát" / "Hợp âm" / "Karaoke"
  let work = beforePipe
    .replace(
      /^\s*(?:l[ờo]i\s*b[àa]i\s*h[áa]t|h[ợo]p\s*[âa]m|nghe\s*b[àa]i\s*h[áa]t|karaoke|b[àa]i\s*h[áa]t|ca\s*kh[úu]c|t[ảa]i\s*nh[ạa]c)\s*[:\-–—]?\s*/i,
      ''
    )
    .trim();

  let titlePart = work;
  let artistPart = '';

  // Handle "Gọi Đò - Dương Ngọc Thái" or "Gọi Đò – Dương Ngọc Thái"
  const dashSplit = work.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    titlePart = dashSplit[0].trim();
    artistPart = dashSplit.slice(1).join(' - ').trim();
  }

  let title = cleanSongTitle(titlePart);
  let artists = splitArtists(artistPart);

  // Special case: "Dương Ngọc Thái - Gọi Đò" or missing artist -> check snippet
  if (!title && dashSplit.length >= 2) {
    title = cleanSongTitle(dashSplit[1]);
    artists = splitArtists(dashSplit[0]);
  }
  if (!title) return null;

  if (artists.length === 0) {
    artists = extractArtistFromSnippet(snippet);
  }

  // Handle AI Q&A / blog titles like `Lời bài hát "Gọi Đò" là gì?`
  if (/\b(?:la gi|cua ai|bai nao|o dau|nghia la)\b/i.test(normalizeVietnamese(title))) {
    const quoted = `${rawTitle} ${snippet}`.match(/["“]([^"”]{2,45})["”]/);
    if (quoted && quoted[1]) {
      const recovered = cleanSongTitle(quoted[1]);
      if (recovered) title = recovered;
    } else {
      return null;
    }
  }

  // Compute lyric overlap confidence from Google snippet
  const qNorm = normalizeVietnamese(query);
  const qTokens = qNorm.split(' ').filter(Boolean);
  const snipNorm = normalizeVietnamese(snippet);
  const titleNorm = normalizeVietnamese(title);
  const combinedNorm = `${titleNorm} ${snipNorm}`;

  const exactPhraseInSnippet = qNorm.length >= 8 && snipNorm.includes(qNorm);
  const matchedTokens = qTokens.filter((t) => combinedNorm.includes(t)).length;
  const overlapRatio = qTokens.length > 0 ? matchedTokens / qTokens.length : 0;

  if (!exactPhraseInSnippet && overlapRatio < 0.55) {
    return null;
  }

  // Drop echoes where the parsed "title" is literally just a fragment of the user's lyric query
  if (
    titleNorm.split(' ').length >= 4 &&
    qNorm.length >= 12 &&
    qNorm.includes(titleNorm) &&
    artists.length === 0
  ) {
    return null;
  }

  const domainWeight = getDomainWeight(link);
  const detectedCategory =
    requestedCategory === 'foreign_vn'
      ? 'foreign_vn'
      : FOREIGN_VN_PATTERN.test(normalizeVietnamese(`${rawTitle} ${snippet}`))
      ? 'foreign_vn'
      : 'vn';

  if (requestedCategory !== 'all' && detectedCategory !== requestedCategory) {
    return null;
  }

  const score =
    domainWeight * 1.4 +
    (exactPhraseInSnippet ? 1.5 : overlapRatio * 0.9) +
    (artists.length > 0 ? 0.25 : 0);

  return {
    title,
    titleKey: titleNorm,
    artists,
    category: detectedCategory,
    matchedSnippet: extractShortLyricSnippet(snippet, query),
    score,
    domain: getHostname(link),
  };
}

function aggregateCandidates(items, query, category, limit) {
  const groups = new Map();

  for (let i = 0; i < items.length; i += 1) {
    const parsed = parseGoogleResultToSong(items[i], query, category);
    if (!parsed) continue;
    // Slight rank bonus for Google's own top positions
    const rankBonus = Math.max(0, 0.45 - i * 0.05);
    const entryScore = parsed.score + rankBonus;

    const existing = groups.get(parsed.titleKey);
    if (!existing) {
      groups.set(parsed.titleKey, {
        title: parsed.title,
        titleKey: parsed.titleKey,
        category: parsed.category,
        artistCounts: new Map(parsed.artists.map((a) => [a, 1])),
        bestArtists: parsed.artists,
        bestSnippet: parsed.matchedSnippet,
        totalScore: entryScore,
        hits: 1,
      });
    } else {
      existing.hits += 1;
      existing.totalScore += entryScore * 0.72; // Consensus boost across multiple sites
      if (parsed.artists.length > 0) {
        for (const a of parsed.artists) {
          existing.artistCounts.set(a, (existing.artistCounts.get(a) || 0) + 1);
        }
        if (existing.bestArtists.length === 0) {
          existing.bestArtists = parsed.artists;
        }
      }
      if (!existing.bestSnippet && parsed.matchedSnippet) {
        existing.bestSnippet = parsed.matchedSnippet;
      }
    }
  }

  const sortedGroups = Array.from(groups.values()).sort((a, b) => {
    // Favor clean concise song titles when scores are close
    const scoreDiff = b.totalScore - a.totalScore;
    if (Math.abs(scoreDiff) > 0.3) return scoreDiff;
    return a.titleKey.length - b.titleKey.length;
  });

  // Fold bloated duplicate variants whose normalized title starts with an already-kept shorter song title
  const deduped = [];
  for (const g of sortedGroups) {
    const isVariantDup = deduped.some(
      (kept) =>
        kept.titleKey.length >= 4 &&
        g.titleKey.startsWith(`${kept.titleKey} `) &&
        g.titleKey.split(' ').length > kept.titleKey.split(' ').length + 1
    );
    if (isVariantDup) continue;
    deduped.push(g);
    if (deduped.length >= limit) break;
  }

  return deduped.map((g, idx) => {
      const topArtists = Array.from(g.artistCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name);

      return {
        id: `gg-${g.titleKey.replace(/\s+/g, '-').slice(0, 48)}`,
        title: g.title,
        artists:
          topArtists.length > 0
            ? topArtists
            : g.bestArtists.length > 0
            ? g.bestArtists
            : ['Nhiều ca sĩ'],
        category: g.category,
        matchedSnippet: g.bestSnippet,
        matchSource: 'lyrics',
        score: Number((3.4 + Math.min(1.2, g.hits * 0.25) - idx * 0.08).toFixed(2)),
        source: 'online',
        updatedAt: new Date().toISOString(),
      };
    });
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function querySerper(apiKey, searchQuery) {
  const resp = await fetchWithTimeout('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: searchQuery,
      gl: 'vn',
      hl: 'vi',
      num: 10,
    }),
  });
  if (!resp.ok) {
    throw new Error(`Serper HTTP ${resp.status}`);
  }
  const data = await resp.json();
  return Array.isArray(data?.organic) ? data.organic : [];
}

async function queryGoogleCse(apiKey, cx, searchQuery) {
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', searchQuery);
  url.searchParams.set('gl', 'vn');
  url.searchParams.set('hl', 'vi');
  url.searchParams.set('num', '10');

  const resp = await fetchWithTimeout(url.toString(), { method: 'GET' });
  if (!resp.ok) {
    throw new Error(`Google CSE HTTP ${resp.status}`);
  }
  const data = await resp.json();
  return Array.isArray(data?.items) ? data.items : [];
}

async function checkAndIncrementRateLimit(ip) {
  try {
    const cache = caches.default;
    const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
    const keyUrl = `https://vkara-ratelimit.internal/lyric-lookup/${encodeURIComponent(
      ip || 'unknown'
    )}/${hourBucket}`;
    const cacheKey = new Request(keyUrl, { method: 'GET' });
    const cached = await cache.match(cacheKey);
    const current = cached ? parseInt(await cached.text(), 10) || 0 : 0;
    if (current >= MAX_UNCACHED_PER_IP_PER_HOUR) {
      return false;
    }
    await cache.put(
      cacheKey,
      new Response(String(current + 1), {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      })
    );
    return true;
  } catch {
    return true;
  }
}

async function handleLookup(request, env, query, category, limit) {
  const cleanQuery = String(query || '').replace(/\s+/g, ' ').trim();
  const normQuery = normalizeVietnamese(cleanQuery);
  const words = normQuery.split(' ').filter(Boolean);

  if (cleanQuery.length < 4 || cleanQuery.length > 180 || words.length < 2) {
    return jsonResponse({ ok: true, status: 'query_too_short', results: [] }, 200);
  }

  const serperKey = String(env?.SERPER_API_KEY || '').trim();
  const cseKey = String(env?.GOOGLE_CSE_API_KEY || '').trim();
  const cseCx = String(env?.GOOGLE_CSE_CX || '').trim();
  const provider = serperKey
    ? 'serper'
    : cseKey && cseCx
    ? 'google_cse'
    : null;

  if (!provider) {
    return jsonResponse({
      ok: false,
      status: 'not_configured',
      results: [],
    }, 200);
  }

  const safeCategory =
    category === 'vn' || category === 'foreign_vn' ? category : 'all';
  const safeLimit = Math.max(1, Math.min(Number(limit) || 6, 8));

  // 1. Check Cloudflare Edge Cache first (0 API quota used!)
  const cacheUrl = `https://vkara-cache.internal/lyric-lookup/v2/${safeCategory}/${safeLimit}/${encodeURIComponent(
    normQuery
  )}`;
  const cacheKey = new Request(cacheUrl, { method: 'GET' });
  try {
    const cachedResp = await caches.default.match(cacheKey);
    if (cachedResp) {
      return cachedResp;
    }
  } catch {
    // ignore cache read errors
  }

  // 2. Rate-limit uncached upstream calls per IP
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown';
  const allowed = await checkAndIncrementRateLimit(ip);
  if (!allowed) {
    return jsonResponse({ ok: false, status: 'rate_limited', results: [] }, 429);
  }

  // 3. Query Google (quoted exact phrase first, then unquoted fallback for minor typos)
  const runSearch = (qStr) =>
    provider === 'serper'
      ? querySerper(serperKey, qStr)
      : queryGoogleCse(cseKey, cseCx, qStr);

  try {
    const exactQ = `"${cleanQuery}" lời bài hát`;
    const exactItems = await runSearch(exactQ);
    let results = aggregateCandidates(exactItems, cleanQuery, safeCategory, safeLimit);

    if (results.length === 0) {
      const relaxedQ = `${cleanQuery} lời bài hát`;
      const relaxedItems = await runSearch(relaxedQ);
      results = aggregateCandidates(
        relaxedItems,
        cleanQuery,
        safeCategory,
        safeLimit
      );
    }

    const body = {
      ok: true,
      provider,
      cached: false,
      results,
    };
    const resp = jsonResponse(body, 200, {
      'Cache-Control': `public, max-age=${results.length > 0 ? CACHE_TTL_SECONDS : 1800}`,
    });

    try {
      await caches.default.put(cacheKey, resp.clone());
    } catch {
      // ignore cache write errors
    }

    return resp;
  } catch {
    return jsonResponse({ ok: false, status: 'upstream_error', results: [] }, 502);
  }
}

export async function onRequestOptions() {
  return jsonResponse({ ok: true }, 200);
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  return handleLookup(
    context.request,
    context.env,
    url.searchParams.get('q') || '',
    url.searchParams.get('category') || 'all',
    url.searchParams.get('limit') || '6'
  );
}

export async function onRequestPost(context) {
  let body = {};
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ ok: false, status: 'invalid_json', results: [] }, 400);
  }
  return handleLookup(
    context.request,
    context.env,
    body.q || body.query || '',
    body.category || 'all',
    body.limit || 6
  );
}
