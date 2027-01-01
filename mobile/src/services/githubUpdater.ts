import { Platform } from 'react-native';
import type { SongCategory, SongSeedRecord } from '../types/song';
import { normalizeVietnamese } from '../utils/vietnameseSearch';
import { offlineDb } from './offlineDb';

export const APP_AUTHOR = 'Huy Nguyễn';
export const APP_CREATED_DATE = 'Tháng 12/2026';
export const CURRENT_APP_VERSION = '1.1.44';

export const BUNDLED_CATALOG_VERSION = '2026.12.30-7';

export const CURRENT_VERSION_HIGHLIGHTS_IOS: string[] = [
  'Tự động chọn Tiếng Việt tại Việt Nam và Tiếng Anh ở quốc tế ngay lần đầu mở app.',
  'Đánh giá vKara trực tiếp trên App Store và gửi góp ý riêng qua email ngay trong tab Tác giả.',
  'BXH Top 100 VN đủ 100/100 bài mỗi cột, nút "Phát lại" và "↑ Ưu tiên" trong Hàng chờ.',
];

export const CURRENT_VERSION_HIGHLIGHTS_IOS_EN: string[] = [
  'Automatically defaults to Vietnamese in Vietnam and English internationally on first launch.',
  'Rate vKara on the App Store and send private feedback by email from the About tab.',
  'Full 100/100 Top 100 VN charts, "Repeat" practice loop, and "↑ Top" queue priority.',
];

export const CURRENT_VERSION_HIGHLIGHTS_ANDROID: string[] = [
  'Đánh giá vKara trực tiếp trên CH Play và gửi góp ý riêng qua email ngay trong tab Tác giả.',
  'Kho bài hát tự động đồng bộ nền — giao diện Thông tin phiên bản gọn gàng giống iOS.',
  'BXH Top 100 VN đủ 100/100 bài, nút "Phát lại" và "↑ Ưu tiên" trong Hàng chờ hát.',
];

export const CURRENT_VERSION_HIGHLIGHTS_ANDROID_EN: string[] = [
  'Rate vKara on Google Play and send private feedback by email right from the About tab.',
  'Song library syncs automatically in the background with a clean Version Info card matching iOS.',
  'Full 100/100 Top 100 VN charts, "Repeat" loop, and "↑ Top" queue priority.',
];

export const CURRENT_VERSION_HIGHLIGHTS: string[] =
  Platform.OS === 'ios'
    ? CURRENT_VERSION_HIGHLIGHTS_IOS
    : CURRENT_VERSION_HIGHLIGHTS_ANDROID;

export const CURRENT_VERSION_HIGHLIGHTS_EN: string[] =
  Platform.OS === 'ios'
    ? CURRENT_VERSION_HIGHLIGHTS_IOS_EN
    : CURRENT_VERSION_HIGHLIGHTS_ANDROID_EN;

export function getCurrentVersionHighlights(lang: 'vi' | 'en' = 'vi'): string[] {
  if (Platform.OS === 'ios') {
    return lang === 'en'
      ? CURRENT_VERSION_HIGHLIGHTS_IOS_EN
      : CURRENT_VERSION_HIGHLIGHTS_IOS;
  }
  return lang === 'en'
    ? CURRENT_VERSION_HIGHLIGHTS_ANDROID_EN
    : CURRENT_VERSION_HIGHLIGHTS_ANDROID;
}

export const VKARA_GITHUB_REPO = 'https://github.com/huynguyenscb/vkara';
export const VKARA_RELEASES_URL =
  'https://github.com/huynguyenscb/vkara/releases';
export const CATALOG_GITHUB_REPO =
  'https://github.com/huynguyenscb/kho-bai-hat-karaoke-cap-nhat';

const IOS_BUNDLE_ID = 'com.vkara.app';
const IOS_APP_STORE_ID_ENV = (
  process.env.EXPO_PUBLIC_IOS_APP_STORE_ID || ''
).replace(/\D+/g, '');
const IOS_APP_STORE_LOOKUP_VN = `https://itunes.apple.com/lookup?bundleId=${IOS_BUNDLE_ID}&country=vn`;
const IOS_APP_STORE_LOOKUP_GLOBAL = `https://itunes.apple.com/lookup?bundleId=${IOS_BUNDLE_ID}`;

/**
 * Resolves the direct Apple App Store "Write a Review" URL for vKara.
 * Checks EXPO_PUBLIC_IOS_APP_STORE_ID first, then falls back to iTunes Lookup API by bundleId.
 * Returns null if the app is not yet live on the App Store (e.g., during TestFlight / Review).
 */
export async function resolveIosAppStoreReviewUrl(): Promise<string | null> {
  if (IOS_APP_STORE_ID_ENV) {
    return `https://apps.apple.com/app/id${IOS_APP_STORE_ID_ENV}?action=write-review`;
  }
  try {
    let payload = await fetchJsonWithTimeout<ItunesLookupResponse>(
      IOS_APP_STORE_LOOKUP_VN,
      6000
    );
    if (!payload?.results?.length) {
      payload = await fetchJsonWithTimeout<ItunesLookupResponse>(
        IOS_APP_STORE_LOOKUP_GLOBAL,
        6000
      );
    }
    const trackId = payload?.results?.[0]?.trackId;
    if (trackId && Number.isFinite(trackId)) {
      return `https://apps.apple.com/app/id${trackId}?action=write-review`;
    }
  } catch {
    // App not yet indexed on App Store or offline
  }
  return null;
}

const CATALOG_VERSION_URL =
  'https://raw.githubusercontent.com/huynguyenscb/kho-bai-hat-karaoke-cap-nhat/main/version.json';
const DEFAULT_NHAC_VIET_URL =
  'https://raw.githubusercontent.com/huynguyenscb/kho-bai-hat-karaoke-cap-nhat/main/data/nhac-viet.json';
const DEFAULT_NHAC_NGOAI_URL =
  'https://raw.githubusercontent.com/huynguyenscb/kho-bai-hat-karaoke-cap-nhat/main/data/nhac-ngoai-loi-viet.json';
const VKARA_LATEST_RELEASE_API =
  'https://api.github.com/repos/huynguyenscb/vkara/releases/latest';

interface RemoteCatalogManifest {
  version?: string;
  catalog_version?: string;
  release_notes?: string;
  data_urls?: {
    nhac_viet?: string;
    nhac_ngoai?: string;
  };
}

interface RemoteCatalogRow {
  id?: string;
  stt?: number;
  ten_bai_hat?: string;
  title?: string;
  ca_si?: string;
  artists?: string[];
  phan_loai?: SongCategory;
  category?: SongCategory;
  ten_goc?: string;
  originalTitle?: string;
  loi_bai_hat?: string;
  lyricCues?: string[];
  updated_at?: string;
  updatedAt?: string;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
  content_type?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  name?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

export interface CatalogSyncResult {
  syncedAt: string;
  catalogVersion: string | null;
  syncedCount: number;
  addedCount: number;
  preservedCuesCount: number;
}

export interface AppReleaseCheckResult {
  checkedAt: string;
  latestAppVersion: string | null;
  hasNewAppRelease: boolean;
  releaseUrl: string;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseHighlights?: string[];
  apkDownloadUrl: string | null;
  apkAssetName: string | null;
  apkAssetSize: number | null;
}

export interface GitHubUpdateResult
  extends AppReleaseCheckResult,
    Omit<CatalogSyncResult, 'syncedAt'> {}

function compareVersions(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const resp = await fetch(`${url}${sep}t=${Date.now()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return (await resp.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Hết thời gian kết nối. Vui lòng kiểm tra Internet.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function parseArtists(row: RemoteCatalogRow): string[] {
  if (Array.isArray(row.artists) && row.artists.length > 0) {
    return row.artists.map((a) => a.trim()).filter(Boolean);
  }
  const raw = String(row.ca_si ?? '').trim();
  if (!raw) return ['Chưa rõ ca sĩ'];
  const parts = raw
    .split(/\s*(?:&|,|\/|\bft\.?|\bfeat\.?)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [raw];
}

function parseCues(row: RemoteCatalogRow): string[] {
  if (Array.isArray(row.lyricCues)) {
    return row.lyricCues.map((c) => c.trim()).filter(Boolean).slice(0, 8);
  }
  const raw = String(row.loi_bai_hat ?? '').trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function rowToSeed(
  row: RemoteCatalogRow,
  fallbackCategory: SongCategory,
  fallbackIdx: number
): SongSeedRecord | null {
  const title = String(row.ten_bai_hat ?? row.title ?? '').trim();
  if (!title) return null;
  const category: SongCategory =
    row.phan_loai === 'foreign_vn' || row.category === 'foreign_vn'
      ? 'foreign_vn'
      : row.phan_loai === 'vn' || row.category === 'vn'
      ? 'vn'
      : fallbackCategory;
  const prefix = category === 'foreign_vn' ? 'fn' : 'vn';
  const id =
    row.id?.trim() || `${prefix}-${String(row.stt ?? fallbackIdx).padStart(4, '0')}`;
  const originalTitle = String(row.ten_goc ?? row.originalTitle ?? '').trim();

  return {
    id,
    title,
    originalTitle: originalTitle || undefined,
    artists: parseArtists(row),
    category,
    lyricCues: parseCues(row),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
  };
}

function makeTitleKey(title: string, category: SongCategory): string {
  return `${category}__${normalizeVietnamese(title)}`;
}

function pickAndroidApkAsset(
  assets?: GitHubReleaseAsset[]
): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const apkAssets = assets.filter((asset) => {
    if (!asset?.browser_download_url) return false;
    const name = (asset.name ?? '').toLowerCase();
    const contentType = (asset.content_type ?? '').toLowerCase();
    return (
      name.endsWith('.apk') ||
      contentType === 'application/vnd.android.package-archive'
    );
  });
  if (apkAssets.length === 0) return null;

  return (
    apkAssets.find((asset) => {
      const name = (asset.name ?? '').toLowerCase();
      return name.includes('android') || name.includes('vkara');
    }) ?? apkAssets[0]
  );
}

function parseReleaseHighlights(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^[-*•\s]+/, '')
        .replace(/[*_`]/g, '')
        .replace(/\([^)]*github[^)]*\)/gi, '')
        .replace(/\s*(?:từ|trên|qua|bởi)?\s*github(?:\s+(?:actions|releases?))?/gi, '')
        .replace(/\s*từ\s+kho-bai-hat-karaoke-cap-nhat/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter(
      (line) =>
        line.length > 0 &&
        !/^bản phát hành\b/i.test(line) &&
        !/tự động đính kèm file/i.test(line)
    )
    .slice(0, 6);
}

function sanitizeUpdateSummary(raw?: string | null): string | null {
  const lines = parseReleaseHighlights(raw);
  if (lines.length === 0) return null;
  const summary = lines.slice(0, 2).join(' • ');
  return summary.length > 150 ? `${summary.slice(0, 147).trimEnd()}...` : summary;
}

interface ItunesLookupResponse {
  resultCount?: number;
  results?: {
    version?: string;
    trackViewUrl?: string;
    trackId?: number;
    trackName?: string;
    releaseNotes?: string;
  }[];
}

async function checkIosAppStoreRelease(
  checkedAt: string
): Promise<AppReleaseCheckResult> {
  const emptyResult: AppReleaseCheckResult = {
    checkedAt,
    latestAppVersion: null,
    hasNewAppRelease: false,
    releaseUrl: '',
    releaseName: null,
    releaseNotes: null,
    apkDownloadUrl: null,
    apkAssetName: null,
    apkAssetSize: null,
  };

  try {
    let payload = await fetchJsonWithTimeout<ItunesLookupResponse>(
      IOS_APP_STORE_LOOKUP_VN,
      8000
    );
    if (!payload?.results?.length) {
      payload = await fetchJsonWithTimeout<ItunesLookupResponse>(
        IOS_APP_STORE_LOOKUP_GLOBAL,
        8000
      );
    }

    const app = payload?.results?.[0];
    if (!app?.version) return emptyResult;

    const latestAppVersion = String(app.version).replace(/^v/i, '').trim();
    const hasNewAppRelease =
      compareVersions(latestAppVersion, CURRENT_APP_VERSION) > 0;
    const storeUrl =
      app.trackViewUrl ||
      (app.trackId ? `https://apps.apple.com/app/id${app.trackId}` : '');

    if (!storeUrl) return emptyResult;

    return {
      checkedAt,
      latestAppVersion,
      hasNewAppRelease,
      releaseUrl: storeUrl,
      releaseName: app.trackName ?? 'vKara',
      releaseNotes: sanitizeUpdateSummary(app.releaseNotes),
      releaseHighlights: parseReleaseHighlights(app.releaseNotes),
      apkDownloadUrl: null,
      apkAssetName: null,
      apkAssetSize: null,
    };
  } catch {
    return emptyResult;
  }
}

export async function checkAppReleaseUpdate(): Promise<AppReleaseCheckResult> {
  const checkedAt = new Date().toISOString();

  // On iOS, check Apple App Store silently — never point iOS users to external APK/GitHub releases
  if (Platform.OS === 'ios') {
    return checkIosAppStoreRelease(checkedAt);
  }

  let release: GitHubReleaseResponse;
  try {
    release = await fetchJsonWithTimeout<GitHubReleaseResponse>(
      VKARA_LATEST_RELEASE_API,
      9000
    );
  } catch {
    throw new Error(
      'Không thể kiểm tra phiên bản mới. Vui lòng kiểm tra kết nối Internet và thử lại.'
    );
  }

  let latestAppVersion: string | null = null;
  let hasNewAppRelease = false;
  if (release.tag_name) {
    latestAppVersion = release.tag_name.replace(/^v/i, '');
    hasNewAppRelease =
      compareVersions(latestAppVersion, CURRENT_APP_VERSION) > 0;
  }

  const apkAsset = pickAndroidApkAsset(release.assets);

  return {
    checkedAt,
    latestAppVersion,
    hasNewAppRelease,
    releaseUrl: release.html_url || VKARA_RELEASES_URL,
    releaseName: release.name ?? null,
    releaseNotes: sanitizeUpdateSummary(release.body),
    releaseHighlights: parseReleaseHighlights(release.body),
    apkDownloadUrl: apkAsset?.browser_download_url ?? null,
    apkAssetName: apkAsset?.name ?? null,
    apkAssetSize:
      typeof apkAsset?.size === 'number' && apkAsset.size > 0
        ? apkAsset.size
        : null,
  };
}

export async function syncSongCatalog(): Promise<CatalogSyncResult> {
  const syncedAt = new Date().toISOString();

  // Fetch catalog manifest
  let manifest: RemoteCatalogManifest;
  try {
    manifest = await fetchJsonWithTimeout<RemoteCatalogManifest>(
      CATALOG_VERSION_URL,
      12000
    );
  } catch {
    throw new Error(
      'Không thể kết nối máy chủ cập nhật bài hát. Vui lòng kiểm tra kết nối Internet và thử lại.'
    );
  }

  const vnUrl = manifest.data_urls?.nhac_viet || DEFAULT_NHAC_VIET_URL;
  const fnUrl = manifest.data_urls?.nhac_ngoai || DEFAULT_NHAC_NGOAI_URL;

  const [vnRows, fnRows] = await Promise.all([
    fetchJsonWithTimeout<RemoteCatalogRow[]>(vnUrl, 15000),
    fetchJsonWithTimeout<RemoteCatalogRow[]>(fnUrl, 15000),
  ]);

  if (!Array.isArray(vnRows) || !Array.isArray(fnRows)) {
    throw new Error('Dữ liệu danh mục bài hát từ máy chủ không hợp lệ.');
  }

  // Merge into offline DB while keeping existing IDs & lyricCues for matching titles
  const existingRecords = await offlineDb.getAllRecords();
  const existingByKey = new Map<string, SongSeedRecord>();
  for (const rec of existingRecords) {
    existingByKey.set(makeTitleKey(rec.title, rec.category), rec);
  }

  const incoming: SongSeedRecord[] = [];
  vnRows.forEach((r, idx) => {
    const parsed = rowToSeed(r, 'vn', idx + 1);
    if (parsed) incoming.push(parsed);
  });
  fnRows.forEach((r, idx) => {
    const parsed = rowToSeed(r, 'foreign_vn', idx + 1);
    if (parsed) incoming.push(parsed);
  });

  let addedCount = 0;
  let preservedCuesCount = 0;
  const toUpsert: SongSeedRecord[] = [];

  for (const song of incoming) {
    const existing = existingByKey.get(makeTitleKey(song.title, song.category));
    if (existing) {
      const mergedCues =
        song.lyricCues.length > 0 ? song.lyricCues : existing.lyricCues;
      if (song.lyricCues.length === 0 && existing.lyricCues.length > 0) {
        preservedCuesCount += 1;
      }

      const unchanged =
        existing.title.trim() === song.title.trim() &&
        (existing.originalTitle?.trim() || '') ===
          (song.originalTitle?.trim() || '') &&
        existing.artists.join('|') === song.artists.join('|') &&
        existing.lyricCues.join('\n') === mergedCues.join('\n');

      if (!unchanged) {
        toUpsert.push({
          ...song,
          id: existing.id, // Reuse existing ID so we don't duplicate saved songs
          lyricCues: mergedCues,
        });
      }
    } else {
      addedCount += 1;
      toUpsert.push(song);
    }
  }

  if (toUpsert.length > 0) {
    await offlineDb.upsertSongs(toUpsert);
  }

  return {
    syncedAt,
    catalogVersion: manifest.catalog_version ?? null,
    syncedCount: toUpsert.length,
    addedCount,
    preservedCuesCount,
  };
}

/**
 * Lightweight background check: fetches only `version.json` first and skips
 * downloading song JSON files when the local catalog is already up to date.
 */
export async function syncSongCatalogIfNewer(
  currentCatalogVersion: string | null
): Promise<{
  checkedAt: string;
  updated: boolean;
  catalogVersion: string | null;
  addedCount: number;
  syncedCount: number;
}> {
  const checkedAt = new Date().toISOString();
  const manifest = await fetchJsonWithTimeout<RemoteCatalogManifest>(
    CATALOG_VERSION_URL,
    9000
  );
  const remoteVersion = manifest.catalog_version ?? null;
  const localRef = currentCatalogVersion || BUNDLED_CATALOG_VERSION;

  if (remoteVersion && remoteVersion === localRef) {
    return {
      checkedAt,
      updated: false,
      catalogVersion: remoteVersion,
      addedCount: 0,
      syncedCount: 0,
    };
  }

  const synced = await syncSongCatalog();
  return {
    checkedAt: synced.syncedAt,
    updated: true,
    catalogVersion: synced.catalogVersion,
    addedCount: synced.addedCount,
    syncedCount: synced.syncedCount,
  };
}

export async function updateAppAndCatalogFromGitHub(): Promise<GitHubUpdateResult> {
  let appResult: AppReleaseCheckResult = {
    checkedAt: new Date().toISOString(),
    latestAppVersion: CURRENT_APP_VERSION,
    hasNewAppRelease: false,
    releaseUrl: Platform.OS === 'ios' ? '' : VKARA_RELEASES_URL,
    releaseName: null,
    releaseNotes: null,
    apkDownloadUrl: null,
    apkAssetName: null,
    apkAssetSize: null,
  };

  if (Platform.OS !== 'ios') {
    try {
      appResult = await checkAppReleaseUpdate();
    } catch {
      // Non-fatal when combined; syncSongCatalog below will surface connectivity issues
    }
  }

  const catalogResult = await syncSongCatalog();

  return {
    ...appResult,
    checkedAt: catalogResult.syncedAt,
    catalogVersion: catalogResult.catalogVersion,
    syncedCount: catalogResult.syncedCount,
    addedCount: catalogResult.addedCount,
    preservedCuesCount: catalogResult.preservedCuesCount,
  };
}
