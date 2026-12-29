const LATEST_RELEASE_API =
  'https://api.github.com/repos/huynguyenscb/vkara/releases/latest';
const FALLBACK_APK_URL =
  'https://huynguyenscb.github.io/vkara/downloads/vKara-latest.apk';

async function resolveApkTarget() {
  try {
    const resp = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'vKara-Pages-Edge',
      },
      cf: { cacheTtl: 180, cacheEverything: true },
    });

    if (resp.ok) {
      const release = await resp.json();
      const assets = Array.isArray(release?.assets) ? release.assets : [];
      const apk =
        assets.find(
          (a) =>
            typeof a?.name === 'string' &&
            a.name.toLowerCase().endsWith('.apk') &&
            a.name.toLowerCase().includes('vkara')
        ) ||
        assets.find(
          (a) =>
            typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')
        );

      if (apk?.browser_download_url && apk?.name) {
        return {
          downloadUrl: String(apk.browser_download_url),
          fileName: String(apk.name),
        };
      }
    }
  } catch {
    // Fall back to direct static mirror
  }

  return {
    downloadUrl: FALLBACK_APK_URL,
    fileName: 'vKara-latest-android.apk',
  };
}

async function handleApkRequest(request, method) {
  const { downloadUrl, fileName } = await resolveApkTarget();

  const upstreamHeaders = new Headers({
    'User-Agent': 'vKara-Pages-Edge',
  });
  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    upstreamHeaders.set('Range', rangeHeader);
  }

  let upstream = await fetch(downloadUrl, {
    method,
    headers: upstreamHeaders,
    redirect: 'follow',
  });

  if (!upstream.ok && downloadUrl !== FALLBACK_APK_URL) {
    upstream = await fetch(FALLBACK_APK_URL, {
      method,
      headers: upstreamHeaders,
      redirect: 'follow',
    });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return new Response('APK package is temporarily unavailable.', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const headers = new Headers({
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${safeFileName}"`,
    'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
  });

  const passthroughHeaders = [
    'Content-Length',
    'Content-Range',
    'Accept-Ranges',
    'ETag',
    'Last-Modified',
  ];
  for (const name of passthroughHeaders) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export async function onRequestGet({ request }) {
  return handleApkRequest(request, 'GET');
}

export async function onRequestHead({ request }) {
  return handleApkRequest(request, 'HEAD');
}
