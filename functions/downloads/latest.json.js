const LATEST_RELEASE_API =
  'https://api.github.com/repos/huynguyenscb/vkara/releases/latest';
const FALLBACK_META_URL =
  'https://huynguyenscb.github.io/vkara/downloads/latest.json';

async function resolveLatestApkMeta() {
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

      if (apk?.name && release?.tag_name) {
        return {
          version: String(release.tag_name),
          fileName: String(apk.name),
          url: './downloads/vKara-latest.apk',
          size: typeof apk.size === 'number' ? apk.size : 0,
        };
      }
    }
  } catch {
    // Fall through to secondary mirror metadata
  }

  const fallback = await fetch(FALLBACK_META_URL, {
    headers: { Accept: 'application/json' },
    cf: { cacheTtl: 180, cacheEverything: true },
  });
  if (!fallback.ok) {
    throw new Error('Unable to load latest release metadata');
  }
  const data = await fallback.json();
  return {
    version: String(data?.version || 'v1.1.10'),
    fileName: String(data?.fileName || 'vKara-v1.1.10-android.apk'),
    url: './downloads/vKara-latest.apk',
    size: typeof data?.size === 'number' ? data.size : 0,
  };
}

export async function onRequestGet() {
  try {
    const meta = await resolveLatestApkMeta();
    return new Response(JSON.stringify(meta), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=180',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(
      JSON.stringify({
        version: 'v1.1.10',
        fileName: 'vKara-v1.1.10-android.apk',
        url: './downloads/vKara-latest.apk',
        size: 0,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }
}
