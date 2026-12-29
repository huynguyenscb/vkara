import { Platform } from 'react-native';

const PROBE_URLS = [
  'https://clients3.google.com/generate_204',
  'https://connectivitycheck.gstatic.com/generate_204',
  'https://www.apple.com/library/test/success.html',
];

async function probeUrl(url: string, timeoutMs: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${url}?t=${Date.now()}`, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    return resp.status >= 200 && resp.status < 400;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks real Internet connectivity cleanly on app startup & foreground resume.
 */
export async function checkInternetConnectivity(
  timeoutMs = 3000
): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }

  for (const url of PROBE_URLS) {
    const ok = await probeUrl(url, timeoutMs);
    if (ok) return true;
  }
  return false;
}
