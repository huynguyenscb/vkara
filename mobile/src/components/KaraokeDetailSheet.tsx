import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  formatArtistsDisplay,
  formatDisplayText,
  type Translations,
} from '../i18n/translations';
import {
  checkBraveInstalled,
  openBraveAppOnly,
  openBraveStorePage,
  openUrlInBrave,
} from '../services/braveBrowser';
import {
  KARAOKE_TONE_OPTIONS,
  loadSongTone,
  saveSongTone,
  type KaraokeToneId,
} from '../services/preferences';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';
import { HighlightedSnippet } from './HighlightedSnippet';

const BRAVE_INSTALL_AUTO_OPEN_WINDOW_MS = 10 * 60 * 1000;
// Brave integration is Android-only; iOS builds use the official embedded YouTube player cleanly.
const IS_APP_STORE_BUILD = Platform.OS === 'ios';

function getToneQuerySuffix(tone: KaraokeToneId): string {
  return (
    KARAOKE_TONE_OPTIONS.find((opt) => opt.id === tone)?.querySuffix ?? ''
  );
}

function buildKaraokeQueryString(
  targetSong: SongSearchResult,
  tone: KaraokeToneId
): string {
  const primaryArtist =
    targetSong.artists[0] && targetSong.artists[0] !== 'Nhiều ca sĩ'
      ? targetSong.artists[0]
      : '';
  const toneSuffix = getToneQuerySuffix(tone);
  return encodeURIComponent(
    `${targetSong.title} ${primaryArtist} karaoke ${toneSuffix}`
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function buildMobileYouTubeKaraokeUrl(
  targetSong: SongSearchResult,
  tone: KaraokeToneId
): string {
  const searchQuery = buildKaraokeQueryString(targetSong, tone);
  return `https://m.youtube.com/results?search_query=${searchQuery}`;
}

interface KaraokeDetailSheetProps {
  song: SongSearchResult | null;
  query: string;
  theme: AppTheme;
  t?: Translations;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (song: SongSearchResult) => void;
  onSingSong?: (song: SongSearchResult) => void;
  onOpenInAppPlayer?: (song: SongSearchResult, tone: KaraokeToneId) => void;
  onAddToQueue?: (song: SongSearchResult, tone: KaraokeToneId) => void;
}

export function KaraokeDetailSheet({
  song,
  query,
  theme,
  t,
  isSaved,
  onClose,
  onToggleSave,
  onSingSong,
  onOpenInAppPlayer,
  onAddToQueue,
}: KaraokeDetailSheetProps) {
  const [copied, setCopied] = useState(false);
  const [queuedFlash, setQueuedFlash] = useState(false);
  const [braveInstalled, setBraveInstalled] = useState(false);
  const [selectedTone, setSelectedTone] = useState<KaraokeToneId>('standard');
  const selectedToneRef = useRef<KaraokeToneId>('standard');
  const pendingBraveInstallAtRef = useRef<number | null>(null);
  const autoOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLaunchingBraveRef = useRef(false);

  const clearAutoOpenTimer = useCallback(() => {
    if (autoOpenTimerRef.current) {
      clearTimeout(autoOpenTimerRef.current);
      autoOpenTimerRef.current = null;
    }
  }, []);

  const refreshBraveStatus = useCallback(async () => {
    if (IS_APP_STORE_BUILD) return false;
    const installed = await checkBraveInstalled();
    setBraveInstalled(installed);
    return installed;
  }, []);

  useEffect(() => {
    let active = true;
    setCopied(false);
    setQueuedFlash(false);
    setSelectedTone('standard');
    selectedToneRef.current = 'standard';
    pendingBraveInstallAtRef.current = null;
    isLaunchingBraveRef.current = false;
    clearAutoOpenTimer();
    if (song) {
      if (!IS_APP_STORE_BUILD) {
        void refreshBraveStatus();
      }
      void loadSongTone(song.title).then((savedTone) => {
        if (!active) return;
        setSelectedTone(savedTone);
        selectedToneRef.current = savedTone;
      });
    }
    return () => {
      active = false;
      clearAutoOpenTimer();
    };
  }, [song?.id, song, refreshBraveStatus, clearAutoOpenTimer]);

  // Automatically detect Brave right after the user returns from CH Play / App Store,
  // and immediately continue opening the current song in Brave if they just went to install it.
  useEffect(() => {
    if (!song || IS_APP_STORE_BUILD) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void (async () => {
        const installed = await refreshBraveStatus();
        const startedAt = pendingBraveInstallAtRef.current;
        if (!installed || !startedAt) return;

        pendingBraveInstallAtRef.current = null;
        if (Date.now() - startedAt > BRAVE_INSTALL_AUTO_OPEN_WINDOW_MS) {
          return;
        }

        clearAutoOpenTimer();
        autoOpenTimerRef.current = setTimeout(() => {
          const mobileYouTubeUrl = buildMobileYouTubeKaraokeUrl(
            song,
            selectedToneRef.current
          );
          void openUrlInBrave(mobileYouTubeUrl).then((opened) => {
            if (opened) {
              onSingSong?.(song);
            }
          });
        }, 350);
      })();
    });
    return () => {
      sub.remove();
      clearAutoOpenTimer();
    };
  }, [song, refreshBraveStatus, onSingSong, clearAutoOpenTimer]);

  if (!song) return null;

  const triggerHaptic = () => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleSelectTone = (tone: KaraokeToneId) => {
    triggerHaptic();
    setSelectedTone(tone);
    selectedToneRef.current = tone;
    void saveSongTone(song.title, tone);
  };

  const handleCopyTitle = async () => {
    triggerHaptic();
    const copyText = song.title;
    await Clipboard.setStringAsync(copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAddQueue = () => {
    if (!onAddToQueue) return;
    triggerHaptic();
    onAddToQueue(song, selectedTone);
    setQueuedFlash(true);
    setTimeout(() => setQueuedFlash(false), 1500);
  };

  const handleOpenYouTubeKaraoke = async () => {
    triggerHaptic();
    onSingSong?.(song);
    if (onOpenInAppPlayer) {
      onOpenInAppPlayer(song, selectedTone);
      return;
    }
    const searchQuery = buildKaraokeQueryString(song, selectedTone);
    const url = `https://www.youtube.com/results?search_query=${searchQuery}`;
    await Linking.openURL(url);
  };

  const storeName = Platform.OS === 'ios' ? 'App Store' : 'CH Play';

  const handleBraveAction = async () => {
    if (isLaunchingBraveRef.current) return;
    isLaunchingBraveRef.current = true;
    try {
      triggerHaptic();
      const mobileYouTubeUrl = buildMobileYouTubeKaraokeUrl(song, selectedTone);
      const installed = await checkBraveInstalled();

      if (installed) {
        setBraveInstalled(true);
        const openedInBrave = await openUrlInBrave(mobileYouTubeUrl);
        if (openedInBrave) {
          pendingBraveInstallAtRef.current = null;
          onSingSong?.(song);
          return;
        }

        // Brave IS installed — never bounce back to CH Play / App Store.
        // Fallback: copy link and launch Brave directly.
        await Clipboard.setStringAsync(mobileYouTubeUrl);
        const launchedApp = openBraveAppOnly();
        if (launchedApp) {
          onSingSong?.(song);
        }
        return;
      }

      // Not installed yet — show brief guidance alert before taking user directly to CH Play / App Store
      setBraveInstalled(false);
      Alert.alert(
        t?.detailBraveAlertTitle ?? 'Hướng dẫn cài đặt Brave',
        t
          ? t.detailBraveAlertBody(storeName)
          : `vKara sẽ mở ${storeName} để bạn tải ứng dụng Brave miễn phí.\n\nSau khi cài xong Brave, nhớ quay lại ứng dụng vKara để tiếp tục hát bài này không quảng cáo nhé!`,
        [
          { text: t?.detailBraveAlertLater ?? 'Để sau', style: 'cancel' },
          {
            text: t ? t.detailBraveAlertOpen(storeName) : `Mở ${storeName}`,
            onPress: () => {
              pendingBraveInstallAtRef.current = Date.now();
              void openBraveStorePage();
            },
          },
        ],
      );
    } finally {
      isLaunchingBraveRef.current = false;
    }
  };

  const handleToggleSave = () => {
    triggerHaptic();
    onToggleSave(song);
  };

  return (
    <Modal
      visible={!!song}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.glassBorder,
            },
          ]}
        >
          {/* Apple iOS sheet grabber */}
          <View style={styles.grabberWrap}>
            <View
              style={[styles.grabber, { backgroundColor: theme.textTertiary }]}
            />
          </View>

          {/* Header row: category pill + circular close button */}
          <View style={styles.headerRow}>
            <View style={styles.headerTags}>
              <View
                style={[styles.categoryPill, { backgroundColor: theme.accentSoft }]}
              >
                <Text style={[styles.categoryText, { color: theme.accent }]}>
                  {song.category === 'foreign_vn'
                    ? t?.badgeForeignFull ?? 'Nhạc ngoại lời Việt'
                    : t?.badgeVn ?? 'Nhạc Việt'}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[
                styles.closeButton,
                { backgroundColor: theme.surfaceSecondary },
              ]}
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          {/* Song Title, Optional Original Title & Famous Artists */}
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {formatDisplayText(song.title, t)}
          </Text>

          {!!song.originalTitle && (
            <Text style={[styles.originalTitle, { color: theme.textSecondary }]}>
              {t?.detailOriginalTitle ?? 'Tên gốc'}: {formatDisplayText(song.originalTitle, t)}
            </Text>
          )}

          <View style={styles.artistRow}>
            <Ionicons
              name="mic-outline"
              size={16}
              color={theme.textSecondary}
              style={styles.micIcon}
            />
            <Text style={[styles.artists, { color: theme.textSecondary }]}>
              {formatArtistsDisplay(song.artists, t)}
            </Text>
          </View>

          {/* Single-line lyric confirmation box (never full lyrics) */}
          {!!song.matchedSnippet && (
            <View
              style={[
                styles.snippetBox,
                {
                  backgroundColor: theme.surfaceSecondary,
                  borderColor: theme.cardBorder,
                  borderLeftColor: theme.accent,
                },
              ]}
            >
              <View style={styles.snippetLabelRow}>
                <Ionicons name="sparkles" size={12} color={theme.accent} />
                <Text style={[styles.snippetLabel, { color: theme.accent }]}>
                  {t?.detailLyricHint ?? 'Gợi ý lời bài hát'}
                </Text>
              </View>
              <HighlightedSnippet
                snippet={formatDisplayText(song.matchedSnippet, t)}
                query={query}
                theme={theme}
                numberOfLines={2}
              />
            </View>
          )}

          {/* 1-Tap Karaoke Tone Selector with per-song memory */}
          <View style={styles.toneSection}>
            <View style={styles.toneHeaderRow}>
              <View style={styles.toneLabelRow}>
                <Ionicons
                  name="options-outline"
                  size={14}
                  color={theme.textSecondary}
                />
                <Text
                  style={[styles.toneLabel, { color: theme.textSecondary }]}
                >
                  {t?.detailToneLabel ?? 'Chọn tông hát'}
                </Text>
              </View>
              {selectedTone !== 'standard' && (
                <View
                  style={[
                    styles.toneSavedBadge,
                    { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <Ionicons name="checkmark" size={12} color={theme.accent} />
                  <Text
                    style={[styles.toneSavedText, { color: theme.accent }]}
                  >
                    {t?.detailToneSaved ?? 'Đã nhớ tông'}
                  </Text>
                </View>
              )}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toneChipsRow}
            >
              {KARAOKE_TONE_OPTIONS.map((option) => {
                const active = selectedTone === option.id;
                return (
                  <Pressable
                    key={option.id}
                    onPress={() => handleSelectTone(option.id)}
                    style={({ pressed }) => [
                      styles.toneChip,
                      {
                        backgroundColor: active
                          ? theme.accent
                          : theme.surfaceSecondary,
                        borderColor: active ? theme.accent : theme.cardBorder,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.toneChipText,
                        {
                          color: active
                            ? theme.accentTextOnFill
                            : theme.textPrimary,
                        },
                      ]}
                    >
                      {t?.toneLabels[option.id] ?? option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Primary Action 1: Open Embedded YouTube Karaoke Player */}
          <Pressable
            onPress={handleOpenYouTubeKaraoke}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: theme.youtubeRed,
                opacity: pressed ? 0.86 : 1,
              },
            ]}
          >
            <Ionicons name="play" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText} numberOfLines={1}>
              {onOpenInAppPlayer
                ? t?.detailSingInApp ?? 'Hát Karaoke ngay'
                : IS_APP_STORE_BUILD
                ? t?.detailOpenYoutubeClean ?? 'Mở Karaoke trên YouTube'
                : t?.detailOpenYoutube ??
                  'Mở Karaoke trên YouTube (Có quảng cáo)'}
            </Text>
          </Pressable>

          {/* Primary Action 2: Smart Brave Ad-Free Button (shown on Android & sideloaded iOS IPA; hidden on Apple App Store build) */}
          {!IS_APP_STORE_BUILD && (
            <Pressable
              onPress={handleBraveAction}
              style={({ pressed }) => [
                styles.braveButton,
                {
                  backgroundColor: braveInstalled
                    ? '#F2542D'
                    : theme.isDark
                    ? 'rgba(242, 84, 45, 0.16)'
                    : '#FFF3EF',
                  borderColor: braveInstalled
                    ? '#F2542D'
                    : theme.isDark
                    ? 'rgba(242, 84, 45, 0.45)'
                    : '#FBC7B9',
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <Ionicons
                name={braveInstalled ? 'shield-checkmark' : 'download-outline'}
                size={18}
                color={braveInstalled ? '#FFFFFF' : '#E04822'}
              />
              <View style={styles.braveTextWrap}>
                <Text
                  style={[
                    styles.braveButtonTitle,
                    { color: braveInstalled ? '#FFFFFF' : '#D9411C' },
                  ]}
                  numberOfLines={1}
                >
                  {braveInstalled
                    ? t?.detailOpenBrave ??
                      'Mở Karaoke trên Brave (Không quảng cáo)'
                    : t?.detailInstallBrave ??
                      'Cài đặt ứng dụng Brave (Không quảng cáo)'}
                </Text>
                <Text
                  style={[
                    styles.braveButtonSub,
                    {
                      color: braveInstalled
                        ? 'rgba(255,255,255,0.86)'
                        : theme.textSecondary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {braveInstalled
                    ? t?.detailOpenBraveSub ??
                      'Đã cài trên máy • Bấm để hát ngay không quảng cáo'
                    : t
                    ? t.detailInstallBraveSub(storeName)
                    : `Tải miễn phí trên ${storeName} • Lần sau tự mở thẳng Brave`}
                </Text>
              </View>
            </Pressable>
          )}

          {/* Secondary Actions: Copy Title, Add to Queue & Save Karaoke Bookmark */}
          <View style={styles.secondaryRow}>
            <Pressable
              onPress={handleCopyTitle}
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  backgroundColor: theme.surfaceSecondary,
                  borderColor: theme.cardBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={19}
                color={copied ? theme.success : theme.textPrimary}
              />
              <Text
                style={[
                  styles.secondaryButtonText,
                  { color: copied ? theme.success : theme.textPrimary },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {copied
                  ? t?.detailCopied ?? 'Đã copy'
                  : t?.detailCopyTitle ?? 'Copy tên bài'}
              </Text>
            </Pressable>

            {!!onAddToQueue && (
              <Pressable
                onPress={handleAddQueue}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  {
                    backgroundColor: queuedFlash
                      ? theme.accentSoft
                      : theme.surfaceSecondary,
                    borderColor: queuedFlash ? theme.accent : theme.cardBorder,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={queuedFlash ? 'checkmark-circle' : 'list-outline'}
                  size={19}
                  color={queuedFlash ? theme.accent : theme.textPrimary}
                />
                <Text
                  style={[
                    styles.secondaryButtonText,
                    { color: queuedFlash ? theme.accent : theme.textPrimary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {queuedFlash
                    ? t?.detailAddedQueue ?? 'Đã thêm'
                    : t?.playerAddQueue ?? 'Vào hàng chờ'}
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={handleToggleSave}
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  backgroundColor: isSaved
                    ? theme.accentSoft
                    : theme.surfaceSecondary,
                  borderColor: isSaved ? theme.accent : theme.cardBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Ionicons
                name={isSaved ? 'bookmark' : 'bookmark-outline'}
                size={19}
                color={isSaved ? theme.accent : theme.textPrimary}
              />
              <Text
                style={[
                  styles.secondaryButtonText,
                  { color: isSaved ? theme.accent : theme.textPrimary },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {isSaved
                  ? t?.detailSavedSong ?? 'Đã lưu tủ bài'
                  : t?.detailSaveSong ?? 'Lưu tủ bài'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    paddingTop: 10,
  },
  grabberWrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  grabber: {
    width: 38,
    height: 5,
    borderRadius: 999,
    opacity: 0.45,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  categoryText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  sourcePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sourceText: {
    fontSize: 12,
    fontWeight: '500',
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  originalTitle: {
    fontSize: 14.5,
    marginTop: 5,
  },
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  micIcon: {
    marginRight: 6,
  },
  artists: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
  },
  snippetBox: {
    marginTop: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 3.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  snippetLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 5,
  },
  snippetLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  toneSection: {
    marginTop: 16,
  },
  toneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  toneLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  toneLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  toneSavedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  toneSavedText: {
    fontSize: 11,
    fontWeight: '700',
  },
  toneChipsRow: {
    gap: 8,
    paddingRight: 4,
  },
  toneChip: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  toneChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  primaryButton: {
    marginTop: 16,
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  braveButton: {
    marginTop: 10,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  braveTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  braveButtonTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  braveButtonSub: {
    fontSize: 12,
    marginTop: 2,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  secondaryButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
});
