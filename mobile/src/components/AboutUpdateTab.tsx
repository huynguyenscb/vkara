import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatDisplayText, type Translations } from '../i18n/translations';
import {
  type ApkDownloadProgress,
  downloadAndroidApk,
  installLocalAndroidApk,
} from '../services/androidApkInstaller';
import {
  APP_AUTHOR,
  APP_CREATED_DATE,
  CURRENT_APP_VERSION,
  getCurrentVersionHighlights,
  resolveIosAppStoreReviewUrl,
  type GitHubUpdateResult,
} from '../services/githubUpdater';
import type { AppTheme } from '../theme/colors';
import type { OfflineCatalogStats } from '../types/song';

const APP_ICON = require('../../assets/icon.png');
const IS_PLAY_STORE_BUILD = process.env.EXPO_PUBLIC_DISTRIBUTION === 'play';
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.vkara.app';

interface AboutUpdateTabProps {
  theme: AppTheme;
  t?: Translations;
  stats: OfflineCatalogStats;
  updating: boolean;
  lastResult: GitHubUpdateResult | null;
  lastSyncedAt: string | null;
  lastCatalogVersion: string | null;
  errorMessage: string | null;
  onPressUpdate: () => void;
  onSilentSyncCatalog?: () => void;
  onOpenFeedback: () => void;
  onReplayOnboarding?: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

export function AboutUpdateTab({
  theme,
  t,
  stats,
  updating,
  lastResult,
  lastSyncedAt,
  lastCatalogVersion,
  errorMessage,
  onPressUpdate,
  onSilentSyncCatalog,
  onOpenFeedback,
  onReplayOnboarding,
}: AboutUpdateTabProps) {
  const [downloadingApk, setDownloadingApk] = useState(false);
  const [downloadProgress, setDownloadProgress] =
    useState<ApkDownloadProgress | null>(null);
  const [downloadedApk, setDownloadedApk] = useState<{
    version: string;
    uri: string;
  } | null>(null);
  const [installerLaunched, setInstallerLaunched] = useState(false);
  const [apkInstallError, setApkInstallError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const targetVersion = lastResult?.latestAppVersion ?? null;
    if (!targetVersion || downloadedApk?.version !== targetVersion) {
      setDownloadedApk(null);
      setInstallerLaunched(false);
    }
    setApkInstallError(null);
  }, [lastResult?.latestAppVersion, downloadedApk?.version]);

  const formatTime = (iso: string | null) => {
    if (!iso) return t?.syncNever ?? 'Chưa cập nhật';
    try {
      return new Date(iso).toLocaleString(t?.lang === 'en' ? 'en-US' : 'vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const [openingStoreReview, setOpeningStoreReview] = useState(false);

  const isStoreStyle = Platform.OS === 'ios' || Platform.OS === 'android';

  const openSupportEmail = async () => {
    const platformLabel = Platform.OS === 'ios' ? 'iOS' : 'Android';
    const subject = encodeURIComponent(
      t?.lang === 'en'
        ? `vKara ${platformLabel} v${CURRENT_APP_VERSION} Feedback`
        : `Góp ý ứng dụng vKara ${platformLabel} v${CURRENT_APP_VERSION}`
    );
    const mailUrl = `mailto:vkara.support@gmail.com?subject=${subject}`;
    try {
      const canOpen = await Linking.canOpenURL(mailUrl);
      if (canOpen) {
        await Linking.openURL(mailUrl);
        return;
      }
    } catch {
      // Fallback to web support page below
    }
    void Linking.openURL('https://vkara.pages.dev/support/');
  };

  const handleRateOnStore = async () => {
    if (openingStoreReview) return;
    setOpeningStoreReview(true);
    try {
      if (Platform.OS === 'ios') {
        const reviewUrl = await resolveIosAppStoreReviewUrl();
        if (reviewUrl) {
          await Linking.openURL(reviewUrl);
          return;
        }
        Alert.alert(
          t?.rateAppStorePendingTitle ?? 'Sắp mở đánh giá trên App Store',
          t?.rateAppStorePendingMsg ??
            'Nút này sẽ mở thẳng ô đánh giá công khai ngay khi vKara chính thức lên App Store. Hiện tại bạn có thể gửi góp ý riêng cho tác giả qua email nhé!',
          [
            {
              text: t?.rateAppStorePendingOk ?? 'Đã hiểu',
              style: 'cancel',
            },
            {
              text: t?.rateAppStoreSendEmail ?? 'Gửi email',
              onPress: () => void openSupportEmail(),
            },
          ]
        );
        return;
      }

      // Android: try native CH Play listing first, then web Play Store URL, else friendly alert
      const marketUrl = 'market://details?id=com.vkara.app';
      try {
        const canOpenMarket = await Linking.canOpenURL(marketUrl);
        if (canOpenMarket) {
          await Linking.openURL(marketUrl);
          return;
        }
      } catch {
        // Fallback below
      }
      Alert.alert(
        t?.ratePlayStorePendingTitle ?? 'Sắp mở đánh giá trên CH Play',
        t?.ratePlayStorePendingMsg ??
          'Nút này sẽ mở thẳng trang đánh giá ngay khi vKara chính thức lên CH Play. Hiện tại bạn có thể gửi góp ý riêng cho tác giả qua email nhé!',
        [
          {
            text: t?.rateAppStorePendingOk ?? 'Đã hiểu',
            style: 'cancel',
          },
          {
            text: t?.rateAppStoreSendEmail ?? 'Gửi email',
            onPress: () => void openSupportEmail(),
          },
        ]
      );
    } finally {
      setOpeningStoreReview(false);
    }
  };

  const openUrl = (url: string) => {
    void Linking.openURL(url);
  };

  const canDirectInstallAndroid =
    Platform.OS === 'android' &&
    !IS_PLAY_STORE_BUILD &&
    Boolean(lastResult?.apkDownloadUrl);

  const handleCancelApkDownload = () => {
    abortControllerRef.current?.abort();
  };

  const handleDirectApkUpdate = async () => {
    if (!lastResult?.apkDownloadUrl || downloadingApk) return;

    const targetVersion = lastResult.latestAppVersion ?? 'latest';
    setApkInstallError(null);
    onSilentSyncCatalog?.();

    // If this version was already downloaded, reopen the system installer immediately
    if (downloadedApk && downloadedApk.version === targetVersion) {
      try {
        await installLocalAndroidApk(downloadedApk.uri);
        setInstallerLaunched(true);
        return;
      } catch {
        // Cached APK might have been cleared by the OS; re-download cleanly below
        setDownloadedApk(null);
      }
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setDownloadingApk(true);
    setInstallerLaunched(false);
    setDownloadProgress({
      bytesWritten: 0,
      totalBytes: lastResult.apkAssetSize ?? 0,
      percent: 0,
    });

    try {
      const localUri = await downloadAndroidApk(
        lastResult.apkDownloadUrl,
        targetVersion,
        {
          expectedSize: lastResult.apkAssetSize,
          signal: controller.signal,
          onProgress: (progress) => setDownloadProgress(progress),
        }
      );

      setDownloadedApk({ version: targetVersion, uri: localUri });
      setDownloadingApk(false);

      await installLocalAndroidApk(localUri);
      setInstallerLaunched(true);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setDownloadProgress(null);
      } else {
        setApkInstallError(
          err instanceof Error
            ? err.message
            : t?.aboutApkDownloadFailed ??
            'Không thể tải và cài đặt gói cập nhật APK.'
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setDownloadingApk(false);
    }
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Author Hero Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
            shadowColor: theme.shadowColor,
            shadowOpacity: theme.isDark ? 0.35 : 0.08,
          },
        ]}
      >
        <View
          style={[
            styles.iconHalo,
            {
              backgroundColor: theme.accentSoft,
              borderColor: theme.glassBorder,
            },
          ]}
        >
          <Image source={APP_ICON} style={styles.appIconImage} />
        </View>

        <Text style={[styles.heroBrand, { color: theme.textPrimary }]}>
          vKara
        </Text>

        <View
          style={[
            styles.versionPill,
            { backgroundColor: theme.surfaceSecondary, borderColor: theme.cardBorder },
          ]}
        >
          <Text style={[styles.versionPillText, { color: theme.accent }]}>
            {t ? t.aboutVersion(CURRENT_APP_VERSION) : `Phiên bản ${CURRENT_APP_VERSION}`}
          </Text>
        </View>

        <Text
          style={[styles.heroAuthor, { color: theme.textSecondary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {formatDisplayText(APP_AUTHOR, t)} • {t?.lang === 'en' ? 'Dec 2026' : APP_CREATED_DATE}
        </Text>

        <Text style={[styles.heroDesc, { color: theme.textSecondary }]}>
          {t?.aboutDesc ??
            'Ứng dụng tìm tên bài hát karaoke nhanh theo lời bài hát, hỗ trợ tra cứu thông minh và đồng bộ trực tiếp trên ứng dụng.'}
        </Text>
      </View>

      {/* Update / Song Library Card (iOS: Library sync only — app updates handled silently via App Store banner) */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
            shadowColor: theme.shadowColor,
            shadowOpacity: theme.isDark ? 0.3 : 0.07,
          },
        ]}
      >
        <View style={styles.updateTitleRow}>
          <View
            style={[
              styles.updateIconBubble,
              { backgroundColor: theme.iconBubbleBg },
            ]}
          >
            <Ionicons
              name={isStoreStyle ? 'information-circle-outline' : 'cloud-download-outline'}
              size={18}
              color={theme.iconBubbleIcon}
            />
          </View>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            {isStoreStyle
              ? t?.lang === 'en'
                ? 'Version Info'
                : 'Thông tin phiên bản'
              : t?.aboutUpdateSectionTitle ?? 'Cập nhật ứng dụng'}
          </Text>
        </View>

        {!isStoreStyle && (
          <Text style={[styles.descText, { color: theme.textSecondary }]}>
            {t ? (
              t.aboutUpdateSectionSub
            ) : (
              <>
                Kiểm tra phiên bản mới và đồng bộ kho bài hát trực tiếp trên ứng dụng.{' '}
                <Text style={{ fontWeight: '600', color: theme.textPrimary }}>
                  Yêu cầu thiết bị có kết nối Internet.
                </Text>
              </>
            )}
          </Text>
        )}

        <View
          style={[
            styles.metaBox,
            {
              backgroundColor: theme.surfaceSecondary,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              {t?.aboutCurrentVersion ?? 'Phiên bản hiện tại'}
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              v{CURRENT_APP_VERSION}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              {t?.aboutCatalogVersion ?? 'Bản kho bài hát'}
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              {lastCatalogVersion || (t?.aboutCatalogDefault ?? 'Mặc định')}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              {t?.aboutLastUpdated ?? 'Lần cập nhật cuối'}
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              {formatTime(lastSyncedAt)}
            </Text>
          </View>
        </View>

        {isStoreStyle ? (
          (() => {
            const highlights = getCurrentVersionHighlights(
              t?.lang === 'en' ? 'en' : 'vi'
            );
            return (
              <>
                <View
                  style={[
                    styles.statusBanner,
                    {
                      marginTop: 0,
                      backgroundColor: 'rgba(52, 199, 89, 0.14)',
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={18}
                    color={theme.success}
                  />
                  <Text style={[styles.statusText, { color: theme.success }]}>
                    {Platform.OS === 'ios'
                      ? t?.lang === 'en'
                        ? 'Song library syncs automatically in the background and new app versions are notified via the App Store.'
                        : 'Kho bài hát tự động đồng bộ nền và ứng dụng sẽ tự thông báo khi có phiên bản mới trên App Store.'
                      : t?.lang === 'en'
                      ? 'Song library syncs automatically in the background and new app versions are notified via Google Play.'
                      : 'Kho bài hát tự động đồng bộ nền và ứng dụng sẽ tự thông báo khi có phiên bản mới trên CH Play.'}
                  </Text>
                </View>

                {highlights.length > 0 && (
                  <View
                    style={[
                      styles.whatsNewCard,
                      {
                        backgroundColor: theme.surfaceSecondary,
                        borderColor: theme.cardBorder,
                      },
                    ]}
                  >
                    <View style={styles.whatsNewHeader}>
                      <Ionicons
                        name="sparkles-outline"
                        size={15}
                        color={theme.accent}
                      />
                      <Text
                        style={[
                          styles.whatsNewTitle,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {t
                          ? t.aboutWhatsNewTitle(CURRENT_APP_VERSION)
                          : `Tính năng mới trong v${CURRENT_APP_VERSION}`}
                      </Text>
                    </View>
                    <View style={styles.whatsNewList}>
                      {highlights.map((item, idx) => (
                        <View
                          key={`ios-highlight-${idx}`}
                          style={[
                            styles.whatsNewRow,
                            idx < highlights.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: theme.separator,
                              paddingBottom: 8,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.whatsNewBullet,
                              { backgroundColor: theme.accent },
                            ]}
                          />
                          <Text
                            style={[
                              styles.whatsNewItemText,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {formatDisplayText(item, t)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </>
            );
          })()
        ) : Platform.OS !== 'ios' &&
          !!lastResult?.hasNewAppRelease &&
          !errorMessage ? (
          <View
            style={[
              styles.unifiedUpdateBox,
              {
                backgroundColor: theme.surfaceSecondary,
                borderColor: theme.glassBorder,
              },
            ]}
          >
            <View style={styles.unifiedHeaderRow}>
              <View style={styles.unifiedTitleGroup}>
                <Ionicons
                  name="arrow-up-circle"
                  size={20}
                  color={theme.accent}
                />
                <Text
                  style={[styles.unifiedTitle, { color: theme.textPrimary }]}
                >
                  {t
                    ? t.aboutNewVersion(lastResult.latestAppVersion ?? '')
                    : `Có phiên bản mới v${lastResult.latestAppVersion}`}
                </Text>
              </View>
              {!!lastResult.apkAssetSize && lastResult.apkAssetSize > 0 && (
                <View
                  style={[
                    styles.sizePill,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(0,0,0,0.06)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.sizePillText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {formatBytes(lastResult.apkAssetSize)}
                  </Text>
                </View>
              )}
            </View>

            {lastResult.addedCount > 0 && (
              <Text style={[styles.syncedInlineNote, { color: theme.success }]}>
                {t?.aboutCatalogUpToDate ?? 'Đã cập nhật kho bài hát mới nhất.'}
              </Text>
            )}

            {!!lastResult.releaseNotes && (
              <Text
                style={[styles.notesText, { color: theme.textSecondary }]}
                numberOfLines={4}
              >
                {formatDisplayText(lastResult.releaseNotes, t)}
              </Text>
            )}

            <View
              style={[
                styles.unifiedDivider,
                { backgroundColor: theme.separator },
              ]}
            />

            {canDirectInstallAndroid ? (
              <>
                {downloadingApk ? (
                  <View style={styles.progressInlineWrap}>
                    <View style={styles.progressHeader}>
                      <View style={styles.progressTitleRow}>
                        <ActivityIndicator size="small" color={theme.accent} />
                        <Text
                          style={[
                            styles.progressTitle,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {t
                            ? t.aboutDownloading(lastResult.latestAppVersion ?? '')
                            : `Đang tải v${lastResult.latestAppVersion}...`}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.progressPercent,
                          { color: theme.accent },
                        ]}
                      >
                        {downloadProgress?.percent !== null &&
                        downloadProgress?.percent !== undefined
                          ? `${downloadProgress.percent}%`
                          : '...'}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.progressTrack,
                        {
                          backgroundColor: theme.isDark
                            ? 'rgba(255,255,255,0.12)'
                            : 'rgba(0,0,0,0.08)',
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: theme.accent,
                            width: `${downloadProgress?.percent ?? 8}%`,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.progressFooter}>
                      <Text
                        style={[
                          styles.progressBytes,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {downloadProgress && downloadProgress.totalBytes > 0
                          ? `${formatBytes(downloadProgress.bytesWritten)} / ${formatBytes(downloadProgress.totalBytes)}`
                          : downloadProgress && downloadProgress.bytesWritten > 0
                          ? t
                            ? t.aboutDownloaded(formatBytes(downloadProgress.bytesWritten))
                            : `Đã tải ${formatBytes(downloadProgress.bytesWritten)}`
                          : t?.aboutConnecting ?? 'Đang kết nối máy chủ tải gói cài đặt...'}
                      </Text>
                      <Pressable
                        onPress={handleCancelApkDownload}
                        hitSlop={8}
                        style={({ pressed }) => ({
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <Text
                          style={[
                            styles.cancelText,
                            { color: theme.youtubeRed },
                          ]}
                        >
                          {t?.aboutCancel ?? 'Hủy'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => void handleDirectApkUpdate()}
                    style={({ pressed }) => [
                      styles.updateBtn,
                      {
                        backgroundColor: theme.accent,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        downloadedApk?.version === lastResult.latestAppVersion
                          ? 'arrow-down-circle-outline'
                          : 'cloud-download-outline'
                      }
                      size={19}
                      color={theme.accentTextOnFill}
                    />
                    <Text
                      style={[
                        styles.updateBtnText,
                        { color: theme.accentTextOnFill },
                      ]}
                    >
                      {downloadedApk?.version === lastResult.latestAppVersion
                        ? t
                          ? t.aboutOpenInstaller(lastResult.latestAppVersion ?? '')
                          : `Mở trình cài đặt v${lastResult.latestAppVersion}`
                        : t
                        ? t.aboutUpdateNowTo(lastResult.latestAppVersion ?? '')
                        : `Cập nhật ngay lên v${lastResult.latestAppVersion}`}
                    </Text>
                  </Pressable>
                )}

                {installerLaunched && !downloadingApk && !apkInstallError && (
                  <View style={styles.inlineNoticeRow}>
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={theme.accent}
                    />
                    <Text
                      style={[
                        styles.inlineNoticeText,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {t
                        ? t.aboutInstallerLaunched(lastResult.latestAppVersion ?? '')
                        : `Đã mở trình cài đặt Android cho v${lastResult.latestAppVersion}. Nếu máy yêu cầu, hãy bật "Cho phép từ nguồn này" cho vKara rồi bấm cài đặt lại.`}
                    </Text>
                  </View>
                )}

                {!!apkInstallError && (
                  <View style={styles.errorWrap}>
                    <View style={styles.inlineNoticeRow}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={16}
                        color={theme.youtubeRed}
                      />
                      <Text
                        style={[
                          styles.inlineNoticeText,
                          { color: theme.youtubeRed },
                        ]}
                      >
                        {apkInstallError}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => openUrl(lastResult.releaseUrl)}
                      style={({ pressed }) => [
                        styles.fallbackLinkBtn,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <Ionicons
                        name="open-outline"
                        size={15}
                        color={theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.fallbackLinkText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {t?.aboutManualBrowser ?? 'Hoặc mở trình duyệt để tải thủ công'}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            ) : (
              <Pressable
                onPress={() => {
                  onSilentSyncCatalog?.();
                  openUrl(
                    IS_PLAY_STORE_BUILD ? PLAY_STORE_URL : lastResult.releaseUrl
                  );
                }}
                style={({ pressed }) => [
                  styles.updateBtn,
                  {
                    backgroundColor: theme.accent,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="download-outline"
                  size={19}
                  color={theme.accentTextOnFill}
                />
                <Text
                  style={[
                    styles.updateBtnText,
                    { color: theme.accentTextOnFill },
                  ]}
                >
                  {IS_PLAY_STORE_BUILD
                    ? t
                      ? t.aboutUpdateOnPlay(lastResult.latestAppVersion ?? '')
                      : `Cập nhật v${lastResult.latestAppVersion} trên Google Play`
                    : t
                    ? t.aboutUpdateNowTo(lastResult.latestAppVersion ?? '')
                    : `Cập nhật ngay lên v${lastResult.latestAppVersion}`}
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <Pressable
              onPress={onPressUpdate}
              disabled={updating || downloadingApk}
              style={({ pressed }) => [
                styles.updateBtn,
                {
                  backgroundColor: theme.accent,
                  opacity: updating || downloadingApk || pressed ? 0.82 : 1,
                },
              ]}
            >
              {updating ? (
                <ActivityIndicator size="small" color={theme.accentTextOnFill} />
              ) : (
                <Ionicons
                  name="refresh"
                  size={19}
                  color={theme.accentTextOnFill}
                />
              )}
              <Text
                style={[
                  styles.updateBtnText,
                  { color: theme.accentTextOnFill },
                ]}
              >
                {updating
                  ? t?.aboutCheckUpdating ?? 'Đang kiểm tra & cập nhật...'
                  : t?.aboutCheckUpdateBtn ?? 'Cập nhật ứng dụng và kho bài hát mới'}
              </Text>
            </Pressable>

            {!!errorMessage && (
              <View
                style={[
                  styles.statusBanner,
                  { backgroundColor: 'rgba(255, 59, 48, 0.14)' },
                ]}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={theme.youtubeRed}
                />
                <Text style={[styles.statusText, { color: theme.youtubeRed }]}>
                  {formatDisplayText(errorMessage, t)}
                </Text>
              </View>
            )}

            {!!lastResult && !lastResult.hasNewAppRelease && !errorMessage && (() => {
              const highlights = getCurrentVersionHighlights(
                t?.lang === 'en' ? 'en' : 'vi'
              );

              return (
                <>
                  <View
                    style={[
                      styles.statusBanner,
                      { backgroundColor: 'rgba(52, 199, 89, 0.14)' },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color={theme.success}
                    />
                    <Text style={[styles.statusText, { color: theme.success }]}>
                      {t
                        ? t.aboutAllUpToDate(CURRENT_APP_VERSION)
                        : `Phiên bản hiện tại v${CURRENT_APP_VERSION} và kho bài hát trên ứng dụng này đã được cập nhật lên phiên bản mới nhất!`}
                    </Text>
                  </View>

                  {highlights.length > 0 && (
                    <View
                      style={[
                        styles.whatsNewCard,
                        {
                          backgroundColor: theme.surfaceSecondary,
                          borderColor: theme.cardBorder,
                        },
                      ]}
                    >
                      <View style={styles.whatsNewHeader}>
                        <Ionicons
                          name="sparkles-outline"
                          size={15}
                          color={theme.accent}
                        />
                        <Text
                          style={[
                            styles.whatsNewTitle,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {t
                            ? t.aboutWhatsNewTitle(CURRENT_APP_VERSION)
                            : `Tính năng mới trong v${CURRENT_APP_VERSION}`}
                        </Text>
                      </View>
                      <View style={styles.whatsNewList}>
                        {highlights.map((item, idx) => (
                          <View
                            key={`highlight-${idx}`}
                            style={[
                              styles.whatsNewRow,
                              idx < highlights.length - 1 && {
                                borderBottomWidth: StyleSheet.hairlineWidth,
                                borderBottomColor: theme.separator,
                                paddingBottom: 8,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.whatsNewBullet,
                                { backgroundColor: theme.accent },
                              ]}
                            />
                            <Text
                              style={[
                                styles.whatsNewItemText,
                                { color: theme.textSecondary },
                              ]}
                            >
                              {formatDisplayText(item, t)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </>
              );
            })()}
          </>
        )}
      </View>

      {/* Feedback & Review Actions (iOS & Android: native Store review + direct email, zero third-party relay) */}
      {isStoreStyle ? (
        <>
          <Pressable
            onPress={() => void handleRateOnStore()}
            disabled={openingStoreReview}
            style={({ pressed }) => [
              styles.feedbackCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
                opacity: pressed || openingStoreReview ? 0.78 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.feedbackIconBubble,
                { backgroundColor: 'rgba(251, 191, 36, 0.16)' },
              ]}
            >
              {openingStoreReview ? (
                <ActivityIndicator size="small" color="#F59E0B" />
              ) : (
                <Ionicons name="star" size={17} color="#F59E0B" />
              )}
            </View>
            <Text style={[styles.feedbackTitle, { color: theme.textPrimary }]}>
              {Platform.OS === 'ios'
                ? t?.rateOnAppStoreBtn ?? 'Đánh giá vKara trên App Store'
                : t?.rateOnPlayStoreBtn ?? 'Đánh giá vKara trên CH Play'}
            </Text>
            <Ionicons
              name="open-outline"
              size={15}
              color={theme.textTertiary}
            />
          </Pressable>

          <Pressable
            onPress={() => void openSupportEmail()}
            style={({ pressed }) => [
              styles.feedbackCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.feedbackIconBubble,
                { backgroundColor: theme.iconBubbleBg },
              ]}
            >
              <Ionicons
                name="mail-outline"
                size={17}
                color={theme.iconBubbleIcon}
              />
            </View>
            <Text style={[styles.feedbackTitle, { color: theme.textPrimary }]}>
              {t?.iosFeedbackEmailBtn ?? 'Gửi góp ý / Báo lỗi riêng'}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={theme.textTertiary}
            />
          </Pressable>
        </>
      ) : (
        <Pressable
          onPress={onOpenFeedback}
          style={({ pressed }) => [
            styles.feedbackCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.feedbackIconBubble,
              { backgroundColor: 'rgba(251, 191, 36, 0.16)' },
            ]}
          >
            <Ionicons name="chatbubble-ellipses" size={17} color="#F59E0B" />
          </View>
          <Text style={[styles.feedbackTitle, { color: theme.textPrimary }]}>
            {t?.feedbackBtn ?? 'Gửi đánh giá & góp ý'}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={theme.textTertiary}
          />
        </Pressable>
      )}

      {/* Replay 4-Step Walkthrough Guide */}
      {!!onReplayOnboarding && (
        <Pressable
          onPress={onReplayOnboarding}
          style={({ pressed }) => [
            styles.feedbackCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.feedbackIconBubble,
              { backgroundColor: theme.accentSoft },
            ]}
          >
            <Ionicons name="sparkles" size={16} color={theme.accent} />
          </View>
          <Text style={[styles.feedbackTitle, { color: theme.textPrimary }]}>
            {t?.aboutReplayGuide ?? 'Xem lại hướng dẫn sử dụng'}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={theme.textTertiary}
          />
        </Pressable>
      )}

      {/* Legal & Support Links (Required for App Store & Play Store compliance) */}
      <View style={styles.legalLinksRow}>
        <Pressable
          onPress={() => openUrl('https://vkara.pages.dev/privacy/')}
          hitSlop={8}
          style={({ pressed }) => [
            styles.legalLinkBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={14}
            color={theme.textSecondary}
          />
          <Text style={[styles.legalLinkText, { color: theme.textSecondary }]}>
            {t?.aboutPrivacyPolicy ?? 'Chính sách bảo mật'}
          </Text>
        </Pressable>

        <Text style={[styles.legalDot, { color: theme.textTertiary }]}>•</Text>

        <Pressable
          onPress={() => openUrl('https://vkara.pages.dev/support/')}
          hitSlop={8}
          style={({ pressed }) => [
            styles.legalLinkBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Ionicons
            name="help-circle-outline"
            size={14}
            color={theme.textSecondary}
          />
          <Text style={[styles.legalLinkText, { color: theme.textSecondary }]}>
            {t?.aboutSupport ?? 'Hỗ trợ'}
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.copyrightFooter, { color: theme.textTertiary }]}>
        {t?.lang === 'en'
          ? `© 2026–2027 ${formatDisplayText(APP_AUTHOR, t)}. All rights reserved.`
          : `© 2026–2027 ${APP_AUTHOR}. Bản quyền thuộc về tác giả.`}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 32,
    gap: 14,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingVertical: 24,
    alignItems: 'center',
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  iconHalo: {
    width: 96,
    height: 96,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  appIconImage: {
    width: 82,
    height: 82,
    borderRadius: 22,
  },
  heroBrand: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  versionPill: {
    marginTop: 8,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  versionPillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  heroAuthor: {
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 10,
  },
  heroDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 10,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  updateIconBubble: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  descText: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 14,
  },
  statsStrip: {
    flexDirection: 'row',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  statNum: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLbl: {
    fontSize: 11.5,
    marginTop: 2,
  },
  updateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  updateTitleRowNoMargin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  themeModeTag: {
    fontSize: 12,
    fontWeight: '600',
  },
  themeSegmentTrack: {
    flexDirection: 'row',
    borderRadius: 15,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  themeSegmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  themeSegmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metaBox: {
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 7,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaKey: {
    fontSize: 13,
  },
  metaVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  updateBtn: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  updateBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  statusBanner: {
    marginTop: 12,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  statusText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  whatsNewCard: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  whatsNewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  whatsNewTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  whatsNewList: {
    gap: 8,
  },
  whatsNewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  whatsNewBullet: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    marginTop: 6.5,
    flexShrink: 0,
  },
  whatsNewItemText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  unifiedUpdateBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  unifiedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  unifiedTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  unifiedTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  sizePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  sizePillText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  syncedInlineNote: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 6,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  unifiedDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  progressInlineWrap: {
    gap: 10,
    paddingVertical: 2,
  },
  inlineNoticeRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  inlineNoticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  progressPercent: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressBytes: {
    fontSize: 12.5,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorWrap: {
    gap: 6,
  },
  fallbackLinkBtn: {
    marginTop: 4,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  fallbackLinkText: {
    fontSize: 13,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  feedbackCard: {
    height: 58,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  feedbackIconBubble: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  legalLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  legalLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  legalDot: {
    fontSize: 12.5,
  },
  copyrightFooter: {
    textAlign: 'center',
    fontSize: 12.5,
    marginTop: 0,
  },
});
