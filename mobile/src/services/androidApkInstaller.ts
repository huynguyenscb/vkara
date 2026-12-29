import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

const APK_CACHE_DIR_NAME = 'apk-updates';
const APK_MIME_TYPE = 'application/vnd.android.package-archive';
// Intent.FLAG_GRANT_READ_URI_PERMISSION (0x1) | Intent.FLAG_ACTIVITY_NEW_TASK (0x10000000)
const ANDROID_INSTALL_INTENT_FLAGS = 0x10000001;

export interface ApkDownloadProgress {
  bytesWritten: number;
  totalBytes: number;
  percent: number | null;
}

export interface DownloadApkOptions {
  expectedSize?: number | null;
  onProgress?: (progress: ApkDownloadProgress) => void;
  signal?: AbortSignal;
}

function getApkCacheDirectory(): Directory {
  const dir = new Directory(Paths.cache, APK_CACHE_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function sanitizeVersion(version: string): string {
  const cleaned = version.replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned || 'latest';
}

export function cleanupCachedApks(keepFileName?: string): void {
  if (Platform.OS !== 'android') return;
  try {
    const dir = new Directory(Paths.cache, APK_CACHE_DIR_NAME);
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (entry instanceof File && entry.name.toLowerCase().endsWith('.apk')) {
        if (keepFileName && entry.name === keepFileName) continue;
        try {
          entry.delete();
        } catch {
          // Best-effort cleanup of stale APK files
        }
      }
    }
  } catch {
    // Ignore cache inspection errors
  }
}

export async function downloadAndroidApk(
  apkUrl: string,
  version: string,
  options?: DownloadApkOptions
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error('Tính năng cài đặt APK trực tiếp chỉ hỗ trợ trên Android.');
  }

  const cacheDir = getApkCacheDirectory();
  const fileName = `vKara-v${sanitizeVersion(version)}.apk`;
  cleanupCachedApks(fileName);

  const targetFile = new File(cacheDir, fileName);
  const expectedSize =
    options?.expectedSize && options.expectedSize > 0
      ? options.expectedSize
      : 0;

  try {
    const downloadedFile = await File.downloadFileAsync(apkUrl, targetFile, {
      idempotent: true,
      headers: {
        Accept: 'application/octet-stream',
      },
      signal: options?.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        const effectiveTotal = totalBytes > 0 ? totalBytes : expectedSize;
        const percent =
          effectiveTotal > 0
            ? Math.min(100, Math.max(0, Math.round((bytesWritten / effectiveTotal) * 100)))
            : null;
        options?.onProgress?.({
          bytesWritten,
          totalBytes: effectiveTotal,
          percent,
        });
      },
    });

    if (!downloadedFile.exists || (downloadedFile.size ?? 0) <= 0) {
      try {
        if (downloadedFile.exists) downloadedFile.delete();
      } catch {
        // Ignore cleanup failure
      }
      throw new Error('File cài đặt tải về không hợp lệ. Vui lòng thử lại.');
    }

    return downloadedFile.uri;
  } catch (err) {
    // On Android, a cancelled or failed download may leave a partial file behind
    try {
      if (targetFile.exists) {
        targetFile.delete();
      }
    } catch {
      // Ignore cleanup failure
    }

    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }

    throw new Error(
      'Không thể tải gói cập nhật APK. Vui lòng kiểm tra kết nối mạng và thử lại.'
    );
  }
}

export async function installLocalAndroidApk(
  localFileUri: string
): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('Tính năng cài đặt APK trực tiếp chỉ hỗ trợ trên Android.');
  }

  const apkFile = new File(localFileUri);
  if (!apkFile.exists || (apkFile.size ?? 0) <= 0) {
    throw new Error(
      'Không tìm thấy gói cập nhật đã tải. Vui lòng bấm tải lại.'
    );
  }

  const contentUri = apkFile.contentUri;
  if (!contentUri) {
    throw new Error('Không thể tạo đường dẫn cài đặt nội bộ cho gói APK.');
  }

  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: APK_MIME_TYPE,
      flags: ANDROID_INSTALL_INTENT_FLAGS,
    });
  } catch (primaryErr) {
    try {
      await apkFile.preview({ mimeType: APK_MIME_TYPE });
    } catch {
      const detail =
        primaryErr instanceof Error && primaryErr.message
          ? ` (${primaryErr.message})`
          : '';
      throw new Error(
        `Không thể mở trình cài đặt Android${detail}. Vui lòng kiểm tra quyền cài đặt ứng dụng không xác định.`
      );
    }
  }
}
