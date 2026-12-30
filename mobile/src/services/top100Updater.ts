import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  TOP_100_NHAC_TRE,
  TOP_100_TRU_TINH,
  type Top100Entry,
} from '../data/top100Vn';
import { normalizeVietnamese } from '../utils/vietnameseSearch';

const TOP100_CACHE_KEY = 'vkara_top100_chart_cache_v1';
const TOP100_REFRESH_INTERVAL_MS = 14 * 24 * 60 * 60 * 1000; // 2 weeks
const TOP100_ENDPOINT = 'https://vkara.pages.dev/api/top100';

export interface Top100ChartData {
  youth: Top100Entry[];
  ballad: Top100Entry[];
  updatedAt: string | null;
}

interface RemoteTop100Response {
  ok?: boolean;
  updatedAt?: string;
  youth?: Array<{ title?: string; artist?: string }>;
  ballad?: Array<{ title?: string; artist?: string }>;
}

function mergeTop100Lists(
  incoming: Array<{ title?: string; artist?: string }>,
  fallback: Top100Entry[]
): Top100Entry[] {
  const seen = new Set<string>();
  const merged: Top100Entry[] = [];

  const pushUnique = (titleRaw?: string, artistRaw?: string) => {
    const title = String(titleRaw ?? '').trim();
    const key = normalizeVietnamese(title);
    if (!key || key.length < 2 || seen.has(key)) return;
    seen.add(key);
    merged.push({
      rank: merged.length + 1,
      title,
      artist: String(artistRaw ?? '').trim() || 'Nhiều ca sĩ',
    });
  };

  for (const item of incoming) {
    if (merged.length >= 100) break;
    pushUnique(item.title, item.artist);
  }
  for (const base of fallback) {
    if (merged.length >= 100) break;
    pushUnique(base.title, base.artist);
  }
  return merged.slice(0, 100);
}

export async function loadCachedTop100(): Promise<Top100ChartData> {
  try {
    const raw = await AsyncStorage.getItem(TOP100_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Top100ChartData;
      if (
        Array.isArray(parsed?.youth) &&
        parsed.youth.length >= 20 &&
        Array.isArray(parsed?.ballad) &&
        parsed.ballad.length >= 20
      ) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    youth: TOP_100_NHAC_TRE,
    ballad: TOP_100_TRU_TINH,
    updatedAt: null,
  };
}

/**
 * Checks if the cached Top 100 VN chart is older than 14 days (2 weeks).
 * If stale, silently fetches fresh signals from Zing MP3 / NhacCuaTui / YouTube / Google
 * via our Cloudflare edge endpoint and merges cleanly up to 100 songs per column.
 */
export async function refreshTop100IfStale(
  currentUpdatedAt: string | null
): Promise<Top100ChartData | null> {
  const lastMs = currentUpdatedAt ? Date.parse(currentUpdatedAt) : NaN;
  if (Number.isFinite(lastMs) && Date.now() - lastMs < TOP100_REFRESH_INTERVAL_MS) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const resp = await fetch(TOP100_ENDPOINT, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-VKara-Client': 'vkara-mobile',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return null;

    const data = (await resp.json()) as RemoteTop100Response;
    if (!data?.ok) return null;

    const next: Top100ChartData = {
      youth: mergeTop100Lists(data.youth ?? [], TOP_100_NHAC_TRE),
      ballad: mergeTop100Lists(data.ballad ?? [], TOP_100_TRU_TINH),
      updatedAt: data.updatedAt || new Date().toISOString(),
    };

    await AsyncStorage.setItem(TOP100_CACHE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
