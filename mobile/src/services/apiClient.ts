import type {
  FilterCategory,
  SongSearchResult,
  SongSeedRecord,
} from '../types/song';

export interface OnlineSyncPayload {
  serverTime: string;
  totalOnlineSongs: number;
  songs: SongSeedRecord[];
}

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOnlineSongs(
  baseUrl: string,
  query: string,
  category: FilterCategory = 'all',
  limit = 15
): Promise<SongSearchResult[]> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  if (!cleanBase || !query.trim()) return [];

  const params = new URLSearchParams({
    q: query.trim(),
    category,
    limit: String(limit),
  });

  const res = await fetchWithTimeout(`${cleanBase}/api/songs/search?${params}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = (await res.json()) as { results?: SongSearchResult[] };
  return (data.results ?? []).map((item) => ({
    ...item,
    source: 'online',
  }));
}

export async function syncSongsFromBackend(
  baseUrl: string,
  since?: string | null
): Promise<OnlineSyncPayload> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  if (!cleanBase) {
    throw new Error('Chưa cấu hình địa chỉ Backend API');
  }

  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const res = await fetchWithTimeout(`${cleanBase}/api/songs/sync${query}`, 8000);
  if (!res.ok) {
    throw new Error(`Không thể kết nối máy chủ (HTTP ${res.status})`);
  }

  return (await res.json()) as OnlineSyncPayload;
}
