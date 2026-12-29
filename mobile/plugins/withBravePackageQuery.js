const { withAndroidManifest } = require('expo/config-plugins');

const BRAVE_PACKAGE = 'com.brave.browser';

/**
 * Adds <package android:name="com.brave.browser" /> inside <queries>
 * so Android 11+ (API 30+) can reliably detect whether Brave Browser is installed.
 */
module.exports = function withBravePackageQuery(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.queries = manifest.queries || [];

    const alreadyDeclared = manifest.queries.some((query) =>
      Array.isArray(query.package) &&
      query.package.some((pkg) => pkg?.$?.['android:name'] === BRAVE_PACKAGE)
    );

    if (!alreadyDeclared) {
      manifest.queries.push({
        package: [{ $: { 'android:name': BRAVE_PACKAGE } }],
      });
    }

    return cfg;
  });
};
