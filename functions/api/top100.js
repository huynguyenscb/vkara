/**
 * Cloudflare Pages Function: GET /api/top100
 *
 * Refreshes vKara's Top 100 Vietnamese Music Charts (Nhạc trẻ & Nhạc trữ tình)
 * using real signals from:
 *   - Zing MP3 (/bai-hat) & NhacCuaTui (/bai-hat) & YouTube/Google (via SERPER_API_KEY)
 *   - Apple Music Vietnam Top Songs RSS (official real-time VN chart)
 *   - Apple iTunes Vietnam official catalog (Vietnamese V-Pop & Bolero/Trữ tình)
 *
 * Server-only edge function cached for 14 days (2 weeks). Never caches empty responses.
 */

const CACHE_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
const CACHE_KEY_VERSION = 'v3';

// Evergreen curated backfill so both columns always reach a full 100 songs
// even when live chart sources return fewer unique tracks.
const CURATED_YOUTH = [
  ['Nơi Này Có Anh','Sơn Tùng M-TP'],['Chạy Ngay Đi','Sơn Tùng M-TP'],['Hãy Trao Cho Anh','Sơn Tùng M-TP'],
  ['Muộn Rồi Mà Sao Còn','Sơn Tùng M-TP'],['Lạc Trôi','Sơn Tùng M-TP'],['Em Của Ngày Hôm Qua','Sơn Tùng M-TP'],
  ['Chúng Ta Của Hiện Tại','Sơn Tùng M-TP'],['Cơn Mưa Ngang Qua','Sơn Tùng M-TP'],['Chắc Ai Đó Sẽ Về','Sơn Tùng M-TP'],
  ['Chúng Ta Không Thuộc Về Nhau','Sơn Tùng M-TP'],['Đi Về Nhà','Đen, JustaTee'],['Bài Này Chill Phết','Đen, MIN'],
  ['Mang Tiền Về Cho Mẹ','Đen'],['Trốn Tìm','Đen'],['Hai Triệu Năm','Đen, Biên'],
  ['Bước Qua Nhau','Vũ.'],['Lạ Lùng','Vũ.'],['Đông Kiếm Em','Vũ.'],
  ['Bạc Phận','Jack, K-ICM'],['Sóng Gió','Jack, K-ICM'],['Hoa Hải Đường','Jack'],
  ['See Tình','Hoàng Thùy Linh'],['Để Mị Nói Cho Mà Nghe','Hoàng Thùy Linh'],['Bo Xì Bo','Hoàng Thùy Linh'],
  ['Tháng Tư Là Lời Nói Dối Của Em','Hà Anh Tuấn'],['Xuân Thì','Hà Anh Tuấn'],['Nàng Thơ','Hoàng Dũng'],
  ['Đoạn Kết Mới','Hoàng Dũng'],['Có Chàng Trai Viết Lên Cây','Phan Mạnh Quỳnh'],['Vợ Người Ta','Phan Mạnh Quỳnh'],
  ['Ngày Chưa Giông Bão','Bùi Lan Hương'],['Hơn Cả Yêu','Đức Phúc'],['Ánh Nắng Của Anh','Đức Phúc'],
  ['Ngày Đầu Tiên','Đức Phúc'],['Cắt Đôi Nỗi Sầu','Tăng Duy Tân'],['Bên Trên Tầng Lầu','Tăng Duy Tân'],
  ['Bật Tình Yêu Lên','Tăng Duy Tân, Hòa Minzy'],['Thị Mầu','Hòa Minzy'],['Rời Bỏ','Hòa Minzy'],
  ['Bắc Bling','Hòa Minzy'],['Anh Nhà Ở Đâu Thế','AMEE'],['Đen Đá Không Đường','AMEE'],
  ['Em Gái Mưa','Hương Tràm'],['Duyên Mình Lỡ','Hương Tràm'],['Phía Sau Một Cô Gái','Soobin Hoàng Sơn'],
  ['Anh Đã Quen Với Cô Đơn','Soobin Hoàng Sơn'],['Dịu Dàng Em Đến','Erik'],['Sau Tất Cả','Erik'],
  ['Ghen','Erik, Min'],['Waiting For You','MONO'],['Em Là','MONO'],
  ['Có Không Giữ Mất Đừng Tìm','Trúc Nhân'],['Sáng Mắt Chưa','Trúc Nhân'],['Người Lạ Ơi','Karik, Orange'],
  ['Bùa Yêu','Bích Phương'],['Đi Đu Đưa Đi','Bích Phương'],['Từ Chối Nhẹ Nhàng Thôi','Bích Phương'],
  ['Yêu 5','Rhymastic'],['Thích Em Hơi Nhiều','Wren Evans'],['Mình Cùng Nhau Đóng Băng','Thùy Chi'],
  ['Thu Cuối','Mr. T, Yanbi, Hằng BingBoong'],['Thằng Điên','JustaTee, Phương Ly'],['Từng Là','Vũ Cát Tường'],
  ['Em Là Con Thuyền Cô Đơn','Thái Học'],['Đế Vương','Đình Dũng'],['Ai Chung Tình Được Mãi','Đinh Tùng Huy'],
  ['Tái Sinh','Tùng Dương'],['3107','W/n, Duongg, Nâu'],['Ngày Mai Người Ta Lấy Chồng','Thành Đạt'],
  ['Sài Gòn Đau Lòng Quá','Hứa Kim Tuyền, Hoàng Duyên'],['Chìm Sâu','MCK, Trung Trần'],['Tại Vì Sao','MCK'],
  ['Nếu Lúc Đó','tlinh'],['Gái Độc Thân','tlinh'],['Không Thể Say','HIEUTHUHAI'],
  ['Ngủ Một Mình','HIEUTHUHAI, Negav'],['Lời Tạm Biệt Chưa Nói','GREY D, Orange'],['Vì Anh Đâu Có Biết','Madihu, Vũ.'],
  ['Kẹo Bông Gòn','H2K, Trunky'],['Ánh Sao Và Bầu Trời','T.R.I'],['Răng Khôn','Phí Phương Anh, RIN9'],
  ['Hoa Nở Không Màu','Hoài Lâm'],['Yêu Là Cưới','Phát Hồ, X2X'],['Mặt Mộc','Phạm Nguyên Ngọc, VAnh, Ân Nhi'],
  ['Thủy Triều','Quang Hùng MasterD'],['Mất Kết Nối','Dương Domic'],['Tràn Bộ Nhớ','Dương Domic'],
  ['Nỗi Đau Giữa Hòa Bình','Hòa Minzy'],['Chuyện Đôi Ta','Emcee L, Muộii'],['Tình Yêu Màu Nắng','Đoàn Thúy Trang, BigDaddy'],
];

const CURATED_BALLAD = [
  ['Cô Hàng Xóm','Quang Lê'],['Về Đâu Mái Tóc Người Thương','Quang Lê'],['Đập Vỡ Cây Đàn','Quang Lê'],
  ['Sầu Tím Thiệp Hồng','Quang Lê, Lệ Quyên'],['Hai Chuyến Tàu Đêm','Quang Lê'],['Xin Gọi Nhau Là Cố Nhân','Quang Lê'],
  ['Đôi Mắt Người Xưa','Quang Lê'],['Hoa Sứ Nhà Nàng','Quang Lê'],['Trộm Nhìn Nhau','Quang Lê'],
  ['Căn Nhà Ngoại Ô','Quang Lê'],['Duyên Phận','Như Quỳnh'],['Vùng Lá Me Bay','Như Quỳnh'],
  ['Chuyện Hoa Sim','Như Quỳnh'],['Người Tình Mùa Đông','Như Quỳnh'],['Ai Cho Tôi Tình Yêu','Như Quỳnh'],
  ['Tàu Đêm Năm Cũ','Lệ Quyên'],['Mưa Nửa Đêm','Lệ Quyên'],['Nỗi Buồn Hoa Phượng','Lệ Quyên'],
  ['Chuyến Tàu Hoàng Hôn','Lệ Quyên'],['Hạnh Phúc Lang Thang','Lệ Quyên'],['Gọi Đò','Dương Ngọc Thái'],
  ['Mưa Chiều Miền Trung','Dương Ngọc Thái'],['Đường Tím Bằng Lăng','Dương Ngọc Thái'],['Thành Phố Buồn','Chế Linh'],
  ['Đêm Buồn Tỉnh Lẻ','Chế Linh'],['Lại Nhớ Người Yêu','Chế Linh'],['Chuyện Tình Lan Và Điệp','Chế Linh'],
  ['Tình Bơ Vơ','Chế Linh'],['Áo Mới Cà Mau','Phi Nhung'],['Sương Trắng Miền Quê Ngoại','Phi Nhung'],
  ['Thương Về Miền Trung','Phi Nhung'],['Bông Điên Điển','Phi Nhung'],['Hoa Trinh Nữ','Phi Nhung'],
  ['Thành Phố Sau Lưng','Đan Nguyên'],['Rước Tình Về Với Quê Hương','Đan Nguyên'],['Hoa Tím Người Xưa','Đan Nguyên'],
  ['Đắp Mộ Cuộc Tình','Đan Nguyên'],['Phố Đêm','Đan Nguyên'],['Nối Lại Tình Xưa','Mạnh Quỳnh, Phi Nhung'],
  ['Con Đường Xưa Em Đi','Mạnh Quỳnh, Phi Nhung'],['Chiều Sân Ga','Mạnh Quỳnh'],['Đêm Lạnh Chùa Hoang','Mạnh Quỳnh'],
  ['Hoa Nở Về Đêm','Mạnh Đình'],['Chiều Cuối Tuần','Tuấn Vũ'],['Nửa Đêm Ngoài Phố','Tuấn Vũ'],
  ['Biển Tình','Đàm Vĩnh Hưng'],['Giã Từ','Đàm Vĩnh Hưng'],['Mùa Xuân Đầu Tiên','Lệ Quyên'],
  ['Em Về Kẻo Trời Mưa','Lệ Quyên'],['Sầu Lẻ Bóng','Lệ Quyên'],['Phượng Buồn','Quang Lê'],
  ['Nhẫn Cỏ Cho Em','Quang Lê'],['Thói Đời','Quang Lê'],['Lỡ Hẹn Với Dòng Lam','Quang Lê'],
  ['Hoa Cài Mái Tóc','Quang Lê'],['Chỉ Có Bạn Bè Thôi','Quang Lê'],['Người Tình Không Đến','Quang Lê'],
  ['Cánh Thiệp Đầu Xuân','Như Quỳnh'],['Tâm Sự Nàng Xuân','Như Quỳnh'],['Mộng Chiều Xuân','Như Quỳnh'],
  ['Nhớ Người Yêu','Như Quỳnh'],['Mai Lỡ Mình Xa','Phi Nhung'],['Đoản Xuân Ca','Phi Nhung'],
  ['Nỗi Buồn Mẹ Tôi','Phi Nhung'],['Tình Đẹp Mùa Chôm Chôm','Phi Nhung'],['Lá Thư Trần Thế','Mạnh Quỳnh'],
  ['Tình Lỡ','Chế Linh'],['Lời Tình Buồn','Chế Linh'],['Sa Mưa Giông','Lệ Quyên'],
  ['Kiếp Nghèo','Quang Lê'],['Đêm Nay Ai Đưa Em Về','Quang Lê'],['Sao Chưa Thấy Hồi Âm','Như Quỳnh'],
];

function curatedRows(rows) {
  return rows.map(([title, artist]) => ({ title, artist }));
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-VKara-Client',
};

const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const JUNK_TITLE_RE =
  /\b(bxh|top\s*\d+|tuyen\s*tap|lien\s*khuc|lk\b|nonstop|playlist|album|zingchart|nhaccuatui|zing\s*mp3|youtube|bang\s*xep\s*hang|tong\s*hop|hay\s*nhat|moi\s*nhat|nhat\s*nam|full\s*album|mashup|parody|medley|karaoke|instrumental|nhac\s*khong\s*loi)\b/i;

const JUNK_ARTIST_RE =
  /\b(ca\s*nhac|tru\s*tinh|bolero|nhac\s*vang|nhac\s*song|tuyen\s*tap|karaoke|various\s*artists|nhieu\s*ca\s*si|unknown|zing\s*mp3|nhaccuatui)\b/i;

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
    .replace(/\s*[\(\[【][^\]\)】]*(?:official|mv|video|audio|lyric|karaoke|beat|hd|4k|live|remix|lofi|feat\.?|ft\.?|zing|nct|mp3|ver\.?\s*\d|version|remake|prod\.?|ost|from\s+)[^\]\)】]*[\)\]】]/gi, '')
    .replace(/\s*(?:karaoke|official\s*mv|music\s*video|lyric\s*video|lyrics?|full\s*hd|4k|zing\s*mp3|nhaccuatui|tone\s*(?:nam|nu|nữ)|beat\s*chuẩn|beat\s*chuan).*$/i, '')
    .replace(/\s+feat\.?\s+.*$/i, '')
    .replace(/\s+ft\.?\s+.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|:]+|[\s\-–—|:]+$/g, '')
    .trim();
}

function cleanArtist(raw) {
  return String(raw || '')
    .replace(/\s*[\(\[【][^\]\)】]*[\)\]】]/g, '')
    .replace(/\s*(?:zing\s*mp3|nhaccuatui|official|vevo|topic|channel|music|karaoke|tv).*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|,]+|[\s\-–—|,]+$/g, '')
    .trim();
}

function isValidSong(title, artist, requireVietnamese = true) {
  if (!title || title.length < 2 || title.length > 52) return false;
  if (!artist || artist.length < 2 || artist.length > 48) return false;
  if (JUNK_TITLE_RE.test(norm(title))) return false;
  if (JUNK_ARTIST_RE.test(norm(artist))) return false;
  if (requireVietnamese && !VIETNAMESE_DIACRITIC_RE.test(`${title} ${artist}`)) {
    return false;
  }
  return true;
}

function parseSerperSongLine(rawTitle) {
  const withoutSite = String(rawTitle || '')
    .replace(/\s*\|\s*.*$/, '')
    .replace(/\s*-\s*(?:Zing\s*MP3|NhacCuaTui|NCT|YouTube|Spotify|Apple\s*Music|Lời\s*bài\s*hát|Hop\s*Am.*).*$/i, '')
    .trim();

  const cleaned = cleanTitle(withoutSite);
  const parts = cleaned.split(/\s+[-–—]\s+/);
  if (parts.length < 2) return null;

  const songTitle = cleanTitle(parts[0]);
  const artist = cleanArtist(parts[1]);
  if (!isValidSong(songTitle, artist, true)) return null;
  return { title: songTitle, artist };
}

async function fetchJsonSafe(url, options = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAppleItunesRss() {
  const data = await fetchJsonSafe(
    'https://itunes.apple.com/vn/rss/topsongs/limit=50/json',
    { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } }
  );
  const entries = data?.feed?.entry ?? [];
  const out = [];
  for (const e of entries) {
    const title = cleanTitle(e?.['im:name']?.label || '');
    const artist = cleanArtist(e?.['im:artist']?.label || '');
    if (isValidSong(title, artist, true)) {
      out.push({ title, artist });
    }
  }
  return out;
}

async function fetchAppleMarketingRss() {
  const data = await fetchJsonSafe(
    'https://rss.marketingtools.apple.com/api/v2/vn/music/most-played/50/songs.json',
    { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } }
  );
  const results = data?.feed?.results ?? [];
  const out = [];
  for (const item of results) {
    const title = cleanTitle(item?.name || '');
    const artist = cleanArtist(item?.artistName || '');
    const isVnGenre = (item?.genres ?? []).some((g) =>
      /v-?pop|vietnamese|vinahouse/i.test(String(g?.name || ''))
    );
    if (isValidSong(title, artist, !isVnGenre)) {
      out.push({ title, artist });
    }
  }
  return out;
}

async function fetchITunesTerm(term, limit = 30, requireVn = true) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    term
  )}&country=vn&media=music&entity=song&limit=${limit}`;
  const data = await fetchJsonSafe(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
  });
  const rows = data?.results ?? [];
  const out = [];
  for (const r of rows) {
    const title = cleanTitle(r?.trackName || '');
    const artist = cleanArtist(r?.artistName || '');
    if (isValidSong(title, artist, requireVn)) {
      out.push({ title, artist });
    }
  }
  return out;
}

async function fetchSerperSongs(serperKey, query) {
  if (!serperKey) return [];
  const data = await fetchJsonSafe(
    'https://google.serper.dev/search',
    {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: query, gl: 'vn', hl: 'vi', num: 20 }),
    },
    6000
  );
  const items = data?.organic ?? [];
  const found = [];
  for (const item of items) {
    const parsed = parseSerperSongLine(item?.title);
    if (parsed) found.push(parsed);
  }
  return found;
}

function dedupeList(lists, maxLen = 100) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const item of list) {
      const key = norm(item?.title);
      if (!key || key.length < 2 || seen.has(key)) continue;
      seen.add(key);
      out.push({
        rank: out.length + 1,
        title: String(item.title).trim(),
        artist: String(item.artist || 'Nhiều ca sĩ').trim(),
      });
      if (out.length >= maxLen) return out;
    }
  }
  return out;
}

function interleave(arrays) {
  const out = [];
  const maxLen = Math.max(0, ...arrays.map((a) => a.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const arr of arrays) {
      if (arr[i]) out.push(arr[i]);
    }
  }
  return out;
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet({ request, env }) {
  const cacheUrl = new URL(request.url);
  cacheUrl.search = `?v=${CACHE_KEY_VERSION}`;
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  const cache = typeof caches !== 'undefined' ? caches.default : null;

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  const serperKey = String(env?.SERPER_API_KEY || '').trim();

  // Pull real Vietnam chart signals in parallel (only ~4 Serper queries per 14 days!)
  const [
    itnRss,
    appleMktRss,
    zingYouth,
    nctYouth,
    serperBallad,
    ytBallad,
    vpopExtra1,
    vpopExtra2,
    vpopExtra3,
    vpopExtra4,
    bQuangLe,
    bLeQuyen,
    bNhuQuynh,
    bDanNguyen,
    bDuongNgocThai,
    bManhQuynh,
    bCheLinh,
    bPhiNhung,
    bHoaiLam,
  ] = await Promise.all([
    fetchAppleItunesRss(),
    fetchAppleMarketingRss(),
    fetchSerperSongs(serperKey, 'site:zingmp3.vn/bai-hat'),
    fetchSerperSongs(serperKey, 'site:nhaccuatui.com/bai-hat'),
    fetchSerperSongs(serperKey, 'site:zingmp3.vn/bai-hat bolero OR "trữ tình"'),
    fetchSerperSongs(serperKey, 'site:youtube.com karaoke bolero "Quang Lê" OR "Lệ Quyên" OR "Như Quỳnh"'),
    fetchITunesTerm('Sơn Tùng M-TP', 20, true),
    fetchITunesTerm('Tăng Duy Tân', 15, true),
    fetchITunesTerm('Đức Phúc Hòa Minzy', 25, true),
    fetchITunesTerm('Bích Phương Hoàng Thùy Linh', 20, true),
    fetchITunesTerm('Quang Lê', 25, true),
    fetchITunesTerm('Lệ Quyên', 20, true),
    fetchITunesTerm('Như Quỳnh', 18, true),
    fetchITunesTerm('Đan Nguyên', 15, true),
    fetchITunesTerm('Dương Ngọc Thái', 12, true),
    fetchITunesTerm('Mạnh Quỳnh', 12, true),
    fetchITunesTerm('Chế Linh', 12, true),
    fetchITunesTerm('Phi Nhung', 12, true),
    fetchITunesTerm('Hoài Lâm', 12, true),
  ]);

  const youth = dedupeList(
    [
      itnRss,
      appleMktRss,
      zingYouth,
      nctYouth,
      interleave([vpopExtra1, vpopExtra2, vpopExtra3, vpopExtra4]),
      curatedRows(CURATED_YOUTH),
    ],
    100
  );

  const ballad = dedupeList(
    [
      serperBallad,
      ytBallad,
      interleave([
        bQuangLe,
        bLeQuyen,
        bNhuQuynh,
        bDanNguyen,
        bDuongNgocThai,
        bManhQuynh,
        bCheLinh,
        bPhiNhung,
        bHoaiLam,
      ]),
      curatedRows(CURATED_BALLAD),
    ],
    100
  );

  const payload = {
    ok: true,
    cacheVersion: CACHE_KEY_VERSION,
    updatedAt: new Date().toISOString(),
    refreshIntervalDays: 14,
    sources: [
      'Apple Music VN',
      'Zing MP3',
      'NhacCuaTui',
      'YouTube',
      'Google',
    ],
    counts: {
      youth: youth.length,
      ballad: ballad.length,
    },
    youth,
    ballad,
  };

  const healthy = youth.length >= 20 && ballad.length >= 20;
  const response = jsonResp(payload, 200, {
    'Cache-Control': healthy
      ? `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`
      : 'no-store',
  });

  if (cache && healthy) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch {
      // ignore edge cache errors
    }
  }

  return response;
}
