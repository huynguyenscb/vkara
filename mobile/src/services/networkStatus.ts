import { Platform } from 'react-native';

const PROBE_URLS = [
  'https://clients3.google.com/generate_204',
  'https://connectivitycheck.gstatic.com/generate_204',
  'https://www.apple.com/library/test/success.html',
];

async function probeUrl(
  url: string,
  timeoutMs: number,
  controller: AbortController
): Promise<boolean> {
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
 * Probes all endpoints in parallel so online devices resolve on the fastest hit
 * and offline devices time out once instead of waiting sequentially.
 */
export async function checkInternetConnectivity(
  timeoutMs = 2000
): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }

  const controllers = PROBE_URLS.map(() => new AbortController());
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let remaining = PROBE_URLS.length;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      for (const c of controllers) {
        try {
          c.abort();
        } catch {
          // ignore abort errors
        }
      }
      resolve(ok);
    };

    PROBE_URLS.forEach((url, idx) => {
      void probeUrl(url, timeoutMs, controllers[idx]).then((ok) => {
        if (settled) return;
        if (ok) {
          finish(true);
          return;
        }
        remaining -= 1;
        if (remaining <= 0) {
          finish(false);
        }
      });
    });
  });
}
