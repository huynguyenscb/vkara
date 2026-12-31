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

  return {
    ...config,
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
