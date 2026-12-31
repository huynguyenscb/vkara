module.exports = ({ config }) => {
  const distributionEnv = (process.env.EXPO_PUBLIC_DISTRIBUTION || '').trim().toLowerCase();
  const isPlayStore = distributionEnv === 'play';
  const isAppStore = distributionEnv === 'appstore';

  const basePermissions = Array.isArray(config.android?.permissions)
    ? config.android.permissions
    : [];
  const baseBlocked = Array.isArray(config.android?.blockedPermissions)
    ? config.android.blockedPermissions
    : [];

  // Google Play Store forbids REQUEST_INSTALL_PACKAGES and in-app APK self-updating.
  // Strip it automatically when building for Play Store (EXPO_PUBLIC_DISTRIBUTION=play).
  const androidPermissions = isPlayStore
    ? basePermissions.filter(
        (perm) => perm !== 'android.permission.REQUEST_INSTALL_PACKAGES'
      )
    : basePermissions;

  const blockedPermissions = isPlayStore
    ? Array.from(
        new Set([
          ...baseBlocked,
          'android.permission.REQUEST_INSTALL_PACKAGES',
        ])
      )
    : baseBlocked;

  // For Apple App Store builds (EXPO_PUBLIC_DISTRIBUTION=appstore), remove third-party
  // ad-blocking browser URL schemes from Info.plist so the binary stays strictly compliant.
  const baseInfoPlist = { ...(config.ios?.infoPlist || {}) };
  if (isAppStore && Array.isArray(baseInfoPlist.LSApplicationQueriesSchemes)) {
    const filteredSchemes = baseInfoPlist.LSApplicationQueriesSchemes.filter(
      (scheme) => String(scheme).toLowerCase() !== 'brave'
    );
    if (filteredSchemes.length > 0) {
      baseInfoPlist.LSApplicationQueriesSchemes = filteredSchemes;
    } else {
      delete baseInfoPlist.LSApplicationQueriesSchemes;
    }
  }

  return {
    ...config,
    ios: {
      ...config.ios,
      infoPlist: baseInfoPlist,
    },
    android: {
      ...config.android,
      permissions: androidPermissions,
      ...(blockedPermissions.length > 0 ? { blockedPermissions } : {}),
    },
    extra: {
      ...config.extra,
      distribution: isAppStore ? 'appstore' : isPlayStore ? 'play' : 'apk',
    },
  };
};
