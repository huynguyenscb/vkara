import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  formatArtistsDisplay,
  formatDisplayText,
  type Translations,
} from '../i18n/translations';
import {
  checkBraveInstalled,
  openBraveStorePage,
  openUrlInBrave,
} from '../services/braveBrowser';
import {
  buildMobileYouTubeSearchUrl,
  buildMobileYouTubeWatchUrl,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  searchKaraokeBeatVideos,
  type KaraokeVideoCandidate,
} from '../services/karaokeVideoSearch';
import {
  KARAOKE_TONE_OPTIONS,
  saveSongTone,
  type KaraokeToneId,
} from '../services/preferences';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';

export interface KaraokeQueueItem {
  queueId: string;
  song: SongSearchResult;
  tone: KaraokeToneId;
  prioritized?: boolean;
}

// Brave integration is Android-only; iOS builds use the official embedded YouTube player cleanly.
const IS_APP_STORE_BUILD = Platform.OS === 'ios';

const YOUTUBE_EMBED_ORIGIN = 'https://vkara.pages.dev';

function buildYouTubePlayerHtml(initialVideoId: string): string {
  const safeId = initialVideoId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #000000; overflow: hidden; }
    #player { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; }
  </style>
</head>
<body>
  <div id="player"></div>
  <script>
    var player = null;
    var playerReady = false;
    var pendingVideoId = "${safeId}";

    function postMsg(obj) {
      try {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(obj));
        }
      } catch (e) {}
    }

    function onYouTubeIframeAPIReady() {
      player = new YT.Player('player', {
        width: '100%',
        height: '100%',
        videoId: pendingVideoId,
        host: 'https://www.youtube.com',
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          fs: 1,
          modestbranding: 1,
          iv_load_policy: 3,
          origin: '${YOUTUBE_EMBED_ORIGIN}'
        },
        events: {
          onReady: function (e) {
            playerReady = true;
            postMsg({ type: 'ready' });
            try { e.target.playVideo(); } catch (err) {}
          },
          onStateChange: function (e) {
            postMsg({ type: 'state', state: e.data });
          },
          onError: function (e) {
            postMsg({ type: 'error', code: e.data });
          }
        }
      });
    }

    window.vkaraLoadVideo = function (vid) {
      var clean = String(vid || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!clean) return;
      pendingVideoId = clean;
      if (player && playerReady && typeof player.loadVideoById === 'function') {
        try {
          player.loadVideoById({ videoId: clean, startSeconds: 0 });
          if (typeof player.playVideo === 'function') {
            player.playVideo();
          }
        } catch (err) {
          try { player.loadVideoById(clean); } catch (e2) {}
        }
      }
    };

    window.vkaraPauseVideo = function () {
      if (player && playerReady && typeof player.pauseVideo === 'function') {
        try {
          player.pauseVideo();
        } catch (err) {}
      }
    };

    window.vkaraReplayVideo = function () {
      if (player && playerReady) {
        try {
          if (typeof player.seekTo === 'function') {
            player.seekTo(0, true);
          }
          if (typeof player.playVideo === 'function') {
            player.playVideo();
          }
        } catch (err) {
          try {
            if (pendingVideoId && typeof player.loadVideoById === 'function') {
              player.loadVideoById({ videoId: pendingVideoId, startSeconds: 0 });
            }
          } catch (e2) {}
        }
      }
    };

    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    var firstScriptTag = document.getElementsByTagName('script')[0];
    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
  </script>
</body>
</html>`;
}

interface KaraokePlayerModalProps {
  visible: boolean;
  song: SongSearchResult | null;
  initialTone: KaraokeToneId;
  theme: AppTheme;
  t: Translations;
  isOnline: boolean;
  isSaved: boolean;
  queue: KaraokeQueueItem[];
  onClose: () => void;
  onToggleSave: (song: SongSearchResult) => void;
  onToneChange?: (song: SongSearchResult, tone: KaraokeToneId) => void;
  onAddToQueue: (song: SongSearchResult, tone: KaraokeToneId) => void;
  onRemoveFromQueue: (queueId: string) => void;
  onMoveQueueItemToTop: (queueId: string) => void;
  onSelectQueueItem: (item: KaraokeQueueItem) => void;
  onPlayNextInQueue: () => void;
}

export function KaraokePlayerModal({
  visible,
  song,
  initialTone,
  theme,
  t,
  isOnline,
  isSaved,
  queue,
  onClose,
  onToggleSave,
  onToneChange,
  onAddToQueue,
  onRemoveFromQueue,
  onMoveQueueItemToTop,
  onSelectQueueItem,
  onPlayNextInQueue,
}: KaraokePlayerModalProps) {
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const playerHeight = Math.round(Math.min(screenWidth, 560) * (9 / 16));

  const [tone, setTone] = useState<KaraokeToneId>(initialTone);
  const [beats, setBeats] = useState<KaraokeVideoCandidate[]>([]);
  const [loadingBeats, setLoadingBeats] = useState(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState(0);
  const [activeSubTab, setActiveSubTab] = useState<'beats' | 'queue'>('beats');
  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);
  const [queueAddedFlash, setQueueAddedFlash] = useState(false);
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const repeatEnabledRef = useRef(false);
  repeatEnabledRef.current = repeatEnabled;

  // Anchor the initial videoId once per WebView mount so changing beats uses
  // player.loadVideoById() smoothly instead of reloading the entire WebView.
  const [mountedVideoId, setMountedVideoId] = useState<string | null>(null);
  const webViewRef = useRef<WebView<{}> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const activeBeat = beats[activeBeatIdx] ?? null;

  useEffect(() => {
    setTone(initialTone);
  }, [initialTone, song?.id]);

  // Reset single-track loop when closing player or switching to a different song
  useEffect(() => {
    setRepeatEnabled(false);
  }, [visible, song?.id]);

  // Strict Apple Guideline 5.2.3 & YouTube ToS compliance:
  // Always pause embedded YouTube playback immediately when app goes to background or screen locks.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        webViewRef.current?.injectJavaScript(
          'window.vkaraPauseVideo && window.vkaraPauseVideo(); true;'
        );
      }
    });
    return () => sub.remove();
  }, [visible]);

  // Fetch matching karaoke beat videos whenever song or tone changes
  useEffect(() => {
    if (!visible || !song) {
      searchAbortRef.current?.abort();
      setMountedVideoId(null);
      setBeats([]);
      setEmbedErrorCode(null);
      return;
    }

    if (!isOnline) {
      setLoadingBeats(false);
      setBeats([]);
      setMountedVideoId(null);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setLoadingBeats(true);
    setEmbedErrorCode(null);
    setActiveBeatIdx(0);

    void searchKaraokeBeatVideos(song, tone, controller.signal)
      .then((results) => {
        if (controller.signal.aborted) return;
        setBeats(results);
        setLoadingBeats(false);
        const firstId = results[0]?.videoId ?? null;
        if (firstId) {
          setMountedVideoId((prev) => {
            if (!prev) return firstId;
            webViewRef.current?.injectJavaScript(
              `window.vkaraLoadVideo && window.vkaraLoadVideo(${JSON.stringify(
                firstId
              )}); true;`
            );
            return prev;
          });
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setBeats([]);
        setLoadingBeats(false);
      });

    return () => {
      controller.abort();
    };
  }, [visible, song?.id, song, tone, isOnline]);

  const playerHtml = useMemo(() => {
    if (!mountedVideoId) return '';
    return buildYouTubePlayerHtml(mountedVideoId);
  }, [mountedVideoId]);

  const triggerHaptic = () => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleSelectTone = (nextTone: KaraokeToneId) => {
    if (!song || nextTone === tone) return;
    triggerHaptic();
    setTone(nextTone);
    void saveSongTone(song.title, nextTone);
    onToneChange?.(song, nextTone);
  };

  const handleSelectBeat = useCallback(
    (index: number) => {
      const target = beats[index];
      if (!target) return;
      triggerHaptic();
      setActiveBeatIdx(index);
      setEmbedErrorCode(null);
      if (mountedVideoId) {
        webViewRef.current?.injectJavaScript(
          `window.vkaraLoadVideo && window.vkaraLoadVideo(${JSON.stringify(
            target.videoId
          )}); true;`
        );
      } else {
        setMountedVideoId(target.videoId);
      }
    },
    [beats, mountedVideoId]
  );

  const handleSwitchNextBeat = useCallback(() => {
    if (beats.length <= 1) return;
    const nextIdx = (activeBeatIdx + 1) % beats.length;
    handleSelectBeat(nextIdx);
  }, [beats.length, activeBeatIdx, handleSelectBeat]);

  const handleOpenExternalYouTube = useCallback(async () => {
    if (!song) return;
    triggerHaptic();
    webViewRef.current?.injectJavaScript(
      'window.vkaraPauseVideo && window.vkaraPauseVideo(); true;'
    );
    const url = activeBeat
      ? buildYouTubeWatchUrl(activeBeat.videoId)
      : buildYouTubeSearchUrl(song, tone);
    await Linking.openURL(url);
  }, [song, activeBeat, tone]);

  const handleOpenInBrave = useCallback(async () => {
    if (!song || IS_APP_STORE_BUILD) return;
    triggerHaptic();
    webViewRef.current?.injectJavaScript(
      'window.vkaraPauseVideo && window.vkaraPauseVideo(); true;'
    );
    const targetUrl = activeBeat
      ? buildMobileYouTubeWatchUrl(activeBeat.videoId)
      : buildMobileYouTubeSearchUrl(song, tone);
    const installed = await checkBraveInstalled();
    if (installed) {
      await openUrlInBrave(targetUrl);
    } else {
      await openBraveStorePage();
    }
  }, [song, activeBeat, tone]);

  const handleShareSong = useCallback(async () => {
    if (!song) return;
    triggerHaptic();
    const url = activeBeat
      ? buildYouTubeWatchUrl(activeBeat.videoId)
      : buildYouTubeSearchUrl(song, tone);
    const titleLabel = formatDisplayText(song.title, t);
    try {
      await Share.share({
        message: `${titleLabel} — Karaoke (${t.toneLabels[tone]})\n${url}`,
        url,
      });
    } catch {
      // User dismissed share sheet
    }
  }, [song, activeBeat, tone, t]);

  const handleAddCurrentToQueue = useCallback(() => {
    if (!song) return;
    triggerHaptic();
    onAddToQueue(song, tone);
    setQueueAddedFlash(true);
    setTimeout(() => setQueueAddedFlash(false), 1400);
  }, [song, tone, onAddToQueue]);

  const handleToggleRepeat = useCallback(() => {
    triggerHaptic();
    setRepeatEnabled((prev) => !prev);
  }, []);

  const onPlayNextInQueueRef = useRef(onPlayNextInQueue);
  onPlayNextInQueueRef.current = onPlayNextInQueue;
  const didAutoAdvanceRef = useRef(false);

  useEffect(() => {
    didAutoAdvanceRef.current = false;
  }, [song?.id, activeBeat?.videoId]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        state?: number;
        code?: number;
      };
      if (msg.type === 'error' && typeof msg.code === 'number') {
        setEmbedErrorCode(msg.code);
      } else if (msg.type === 'state' && msg.state === 1) {
        // Playing cleanly — arm auto-advance for when this track finishes
        didAutoAdvanceRef.current = false;
        setEmbedErrorCode(null);
      } else if (msg.type === 'state' && msg.state === 0) {
        if (repeatEnabledRef.current) {
          // Single-song practice loop: replay the active beat immediately from 0:00
          didAutoAdvanceRef.current = false;
          webViewRef.current?.injectJavaScript(
            'window.vkaraReplayVideo && window.vkaraReplayVideo(); true;'
          );
        } else if (!didAutoAdvanceRef.current) {
          // Video ended: auto-advance ONCE to next song in karaoke queue if available
          didAutoAdvanceRef.current = true;
          onPlayNextInQueueRef.current();
        }
      }
    } catch {
      // Ignore malformed bridge messages
    }
  }, []);

  if (!visible || !song) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.background }]}
        edges={['bottom', 'left', 'right']}
      >
        {/* Top Bar — extends seamlessly behind status bar / Dynamic Island */}
        <View
          style={[
            styles.topBar,
            {
              backgroundColor: theme.surface,
              borderBottomColor: theme.cardBorder,
              paddingTop: Math.max(insets.top, Platform.OS === 'android' ? 28 : 12) + 6,
            },
          ]}
        >
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: theme.surfaceSecondary,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={theme.textPrimary}
            />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text
              style={[styles.headerTitle, { color: theme.textPrimary }]}
              numberOfLines={1}
            >
              {formatDisplayText(song.title, t)}
            </Text>
            <Text
              style={[styles.headerSub, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              {formatArtistsDisplay(song.artists, t)}
            </Text>
          </View>

          <Pressable
            onPress={() => void handleOpenExternalYouTube()}
            hitSlop={8}
            style={({ pressed }) => [
              styles.ytTopPill,
              {
                backgroundColor: theme.surfaceSecondary,
                borderColor: theme.cardBorder,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="open-outline" size={14} color={theme.youtubeRed} />
            <Text style={[styles.ytTopText, { color: theme.textPrimary }]}>
              YouTube
            </Text>
          </Pressable>
        </View>

        {/* Official Embedded YouTube 16:9 Player */}
        <View style={[styles.playerWrap, { height: playerHeight }]}>
          {!isOnline ? (
            <View style={styles.playerPlaceholder}>
              <Ionicons name="cloud-offline-outline" size={30} color="#F472B6" />
              <Text style={styles.placeholderTitle}>
                {t.playerOfflineTitle}
              </Text>
              <Text style={styles.placeholderSub}>{t.playerOfflineSub}</Text>
            </View>
          ) : loadingBeats && !mountedVideoId ? (
            <View style={styles.playerPlaceholder}>
              <ActivityIndicator size="large" color="#EC4899" />
              <Text style={styles.placeholderTitle}>
                {t.playerFindingBeats}
              </Text>
            </View>
          ) : mountedVideoId ? (
            <>
              <WebView<{}>
                ref={webViewRef}
                source={{ html: playerHtml, baseUrl: YOUTUBE_EMBED_ORIGIN }}
                style={styles.webView}
                javaScriptEnabled
                domStorageEnabled
                allowsInlineMediaPlayback
                allowsFullscreenVideo
                mediaPlaybackRequiresUserAction={false}
                setSupportMultipleWindows={false}
                originWhitelist={['https://*', 'http://*']}
                onMessage={handleWebViewMessage}
                bounces={false}
                scrollEnabled={false}
              />

              {embedErrorCode !== null && (
                <View style={styles.errorOverlay}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={28}
                    color="#F472B6"
                  />
                  <Text style={styles.errorTitle}>{t.playerEmbedBlockedTitle}</Text>
                  <Text style={styles.errorDesc}>{t.playerEmbedBlockedDesc}</Text>
                  <View style={styles.errorActions}>
                    {beats.length > 1 && (
                      <Pressable
                        onPress={handleSwitchNextBeat}
                        style={({ pressed }) => [
                          styles.errorBtnPrimary,
                          {
                            backgroundColor: theme.accent,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="refresh" size={15} color="#FFFFFF" />
                        <Text style={styles.errorBtnText}>
                          {t.playerSwitchBeat}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => void handleOpenExternalYouTube()}
                      style={({ pressed }) => [
                        styles.errorBtnSecondary,
                        { opacity: pressed ? 0.82 : 1 },
                      ]}
                    >
                      <Ionicons name="play" size={14} color="#FFFFFF" />
                      <Text style={styles.errorBtnText}>
                        {t.playerOpenYoutube}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </>
          ) : (
            <View style={styles.playerPlaceholder}>
              <Ionicons name="musical-notes-outline" size={28} color="#F472B6" />
              <Text style={styles.placeholderTitle}>
                {t.playerNoBeatFound}
              </Text>
              <Pressable
                onPress={() => void handleOpenExternalYouTube()}
                style={({ pressed }) => [
                  styles.errorBtnPrimary,
                  {
                    backgroundColor: theme.youtubeRed,
                    marginTop: 8,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons name="play" size={15} color="#FFFFFF" />
                <Text style={styles.errorBtnText}>{t.playerOpenYoutube}</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 1-Tap Tone Switcher (Updates beats live) */}
        <View
          style={[
            styles.toneStrip,
            {
              backgroundColor: theme.surface,
              borderBottomColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.toneHeaderRow}>
            <View style={styles.toneLabelRow}>
              <Ionicons
                name="options-outline"
                size={14}
                color={theme.textSecondary}
              />
              <Text style={[styles.toneLabel, { color: theme.textSecondary }]}>
                {t.playerToneHint}
              </Text>
            </View>
            {loadingBeats && mountedVideoId && (
              <ActivityIndicator size="small" color={theme.accent} />
            )}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.toneChipsRow}
          >
            {KARAOKE_TONE_OPTIONS.map((opt) => {
              const active = tone === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => handleSelectTone(opt.id)}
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
                    {t.toneLabels[opt.id]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Quick Actions Bar */}
        <View
          style={[
            styles.actionsBar,
            {
              backgroundColor: theme.surface,
              borderBottomColor: theme.cardBorder,
            },
          ]}
        >
          <Pressable
            onPress={() => {
              triggerHaptic();
              onToggleSave(song);
            }}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: isSaved
                  ? theme.accentSoft
                  : theme.surfaceSecondary,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={isSaved ? theme.accent : theme.textPrimary}
            />
            <Text
              style={[
                styles.actionLabel,
                { color: isSaved ? theme.accent : theme.textPrimary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.74}
              maxFontSizeMultiplier={1.15}
            >
              {isSaved ? t.detailSavedSong : t.detailSaveSong}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleAddCurrentToQueue}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: queueAddedFlash
                  ? theme.accentSoft
                  : theme.surfaceSecondary,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons
              name={queueAddedFlash ? 'checkmark-circle' : 'add-circle-outline'}
              size={18}
              color={queueAddedFlash ? theme.accent : theme.textPrimary}
            />
            <Text
              style={[
                styles.actionLabel,
                { color: queueAddedFlash ? theme.accent : theme.textPrimary },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.74}
              maxFontSizeMultiplier={1.15}
            >
              {queueAddedFlash ? t.playerQueueAdded : t.playerAddQueue}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleToggleRepeat}
            accessibilityRole="button"
            accessibilityState={{ selected: repeatEnabled }}
            accessibilityLabel={
              repeatEnabled ? t.playerRepeating : t.playerRepeat
            }
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: repeatEnabled
                  ? theme.accent
                  : theme.surfaceSecondary,
                borderWidth: 1,
                borderColor: repeatEnabled ? theme.accent : 'transparent',
                opacity: pressed ? 0.8 : 1,
              },
              repeatEnabled && styles.repeatActiveGlow,
            ]}
          >
            <Ionicons
              name="repeat"
              size={18}
              color={repeatEnabled ? theme.accentTextOnFill : theme.textPrimary}
            />
            <Text
              style={[
                styles.actionLabel,
                {
                  color: repeatEnabled
                    ? theme.accentTextOnFill
                    : theme.textPrimary,
                  fontWeight: repeatEnabled ? '700' : '600',
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.74}
              maxFontSizeMultiplier={1.15}
            >
              {repeatEnabled ? t.playerRepeating : t.playerRepeat}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleShareSong()}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.surfaceSecondary,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons
              name="share-social-outline"
              size={18}
              color={theme.textPrimary}
            />
            <Text
              style={[styles.actionLabel, { color: theme.textPrimary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.74}
              maxFontSizeMultiplier={1.15}
            >
              {t.playerShare}
            </Text>
          </Pressable>

          {/* Optional Brave launcher — strictly hidden on Apple App Store builds */}
          {!IS_APP_STORE_BUILD && (
            <Pressable
              onPress={() => void handleOpenInBrave()}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: '#F2542D',
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
              <Text
                style={[styles.actionLabel, { color: '#FFFFFF' }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.74}
                maxFontSizeMultiplier={1.15}
              >
                Brave
              </Text>
            </Pressable>
          )}
        </View>

        {/* Sub-Tabs: Other Beats vs Karaoke Queue */}
        <View style={styles.subTabsRow}>
          <Pressable
            onPress={() => setActiveSubTab('beats')}
            style={[
              styles.subTabBtn,
              {
                backgroundColor:
                  activeSubTab === 'beats'
                    ? theme.accentSoft
                    : theme.surfaceSecondary,
              },
            ]}
          >
            <Text
              style={[
                styles.subTabText,
                {
                  color:
                    activeSubTab === 'beats'
                      ? theme.accent
                      : theme.textSecondary,
                },
              ]}
            >
              {t.playerTabBeats(beats.length)}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setActiveSubTab('queue')}
            style={[
              styles.subTabBtn,
              {
                backgroundColor:
                  activeSubTab === 'queue'
                    ? theme.accentSoft
                    : theme.surfaceSecondary,
              },
            ]}
          >
            <Text
              style={[
                styles.subTabText,
                {
                  color:
                    activeSubTab === 'queue'
                      ? theme.accent
                      : theme.textSecondary,
                },
              ]}
            >
              {t.playerTabQueue(queue.length)}
            </Text>
          </Pressable>
        </View>

        {/* Scrollable Beat List or Queue List */}
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {activeSubTab === 'beats' ? (
            loadingBeats && beats.length === 0 ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="small" color={theme.accent} />
                <Text
                  style={[styles.emptySub, { color: theme.textSecondary }]}
                >
                  {t.playerFindingBeats}
                </Text>
              </View>
            ) : beats.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text
                  style={[styles.emptyTitle, { color: theme.textPrimary }]}
                >
                  {t.playerNoBeatFound}
                </Text>
              </View>
            ) : (
              beats.map((item, idx) => {
                const isActive = idx === activeBeatIdx;
                return (
                  <Pressable
                    key={item.videoId}
                    onPress={() => handleSelectBeat(idx)}
                    style={({ pressed }) => [
                      styles.beatRow,
                      {
                        backgroundColor: isActive
                          ? theme.accentSoft
                          : theme.surface,
                        borderColor: isActive
                          ? theme.accent
                          : theme.cardBorder,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View style={styles.thumbWrap}>
                      <Image
                        source={{ uri: item.thumbnailUrl }}
                        style={styles.thumbImg}
                        resizeMode="cover"
                      />
                      {!!item.durationText && (
                        <View style={styles.durationBadge}>
                          <Text style={styles.durationText}>
                            {item.durationText}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.beatInfo}>
                      <Text
                        style={[
                          styles.beatTitle,
                          {
                            color: isActive ? theme.accent : theme.textPrimary,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {formatDisplayText(item.title, t)}
                      </Text>
                      <Text
                        style={[
                          styles.beatChannel,
                          { color: theme.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {formatDisplayText(item.channelTitle, t)}
                        {item.viewLabel
                          ? ` • ${formatDisplayText(item.viewLabel, t)}`
                          : ''}
                      </Text>
                    </View>

                    {isActive && (
                      <View
                        style={[
                          styles.playingBadge,
                          { backgroundColor: theme.accent },
                        ]}
                      >
                        <Ionicons name="volume-high" size={12} color="#FFFFFF" />
                      </View>
                    )}
                  </Pressable>
                );
              })
            )
          ) : queue.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons
                name="list-outline"
                size={28}
                color={theme.textTertiary}
              />
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                {t.playerQueueEmptyTitle}
              </Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                {t.playerQueueEmptySub}
              </Text>
            </View>
          ) : (
            queue.map((qItem, idx) => {
              const isCurrent =
                qItem.song.id === song.id && qItem.tone === tone;
              return (
                  <Pressable
                    key={qItem.queueId}
                    onPress={() => {
                      triggerHaptic();
                      onSelectQueueItem(qItem);
                    }}
                    style={({ pressed }) => [
                      styles.queueRow,
                      {
                        backgroundColor: isCurrent
                          ? theme.accentSoft
                          : theme.surface,
                        borderColor: isCurrent ? theme.accent : theme.cardBorder,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.queueNum,
                        {
                          backgroundColor: isCurrent
                            ? theme.accent
                            : theme.surfaceSecondary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.queueNumText,
                          { color: isCurrent ? '#FFFFFF' : theme.textSecondary },
                        ]}
                      >
                        {idx + 1}
                      </Text>
                    </View>

                    <View style={styles.beatInfo}>
                      <Text
                        style={[
                          styles.beatTitle,
                          {
                            color: isCurrent ? theme.accent : theme.textPrimary,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {formatDisplayText(qItem.song.title, t)}
                      </Text>
                      <Text
                        style={[
                          styles.beatChannel,
                          { color: theme.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {formatArtistsDisplay(qItem.song.artists, t)} •{' '}
                        {t.toneLabels[qItem.tone]}
                      </Text>
                    </View>

                    <View style={styles.queueActions}>
                      {!isCurrent && idx > 0 && (
                        <Pressable
                          onPress={() => {
                            triggerHaptic();
                            onMoveQueueItemToTop(qItem.queueId);
                          }}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={t.playerQueueMoveTop}
                          style={({ pressed }) => [
                            styles.priorityPill,
                            {
                              backgroundColor: theme.accentSoft,
                              opacity: pressed ? 0.72 : 1,
                            },
                          ]}
                        >
                          <Ionicons
                            name="arrow-up"
                            size={12}
                            color={theme.accent}
                          />
                          <Text
                            style={[
                              styles.priorityPillText,
                              { color: theme.accent },
                            ]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.15}
                          >
                            {t.playerQueuePriorityLabel}
                          </Text>
                        </Pressable>
                      )}

                      <Pressable
                        onPress={() => {
                          triggerHaptic();
                          onRemoveFromQueue(qItem.queueId);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t.historyRemoveItemLabel}
                        style={({ pressed }) => [
                          styles.removeBtn,
                          { opacity: pressed ? 0.65 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="close"
                          size={17}
                          color={theme.textTertiary}
                        />
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 12,
    marginTop: 1,
  },
  ytTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
  },
  ytTopText: {
    fontSize: 12,
    fontWeight: '700',
  },
  playerWrap: {
    width: '100%',
    backgroundColor: '#000000',
    position: 'relative',
  },
  webView: {
    flex: 1,
    backgroundColor: '#000000',
  },
  playerPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
    backgroundColor: '#0D0816',
  },
  placeholderTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  placeholderSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12.5,
    textAlign: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(13, 8, 22, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 8,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorDesc: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  errorBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  errorBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  errorBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  toneStrip: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    fontSize: 12,
    fontWeight: '600',
  },
  toneChipsRow: {
    gap: 8,
    paddingRight: 8,
  },
  toneChip: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  toneChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionsBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  repeatActiveGlow: {
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 4,
  },
  subTabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 24,
    gap: 9,
  },
  beatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 15,
    borderWidth: 1,
  },
  thumbWrap: {
    width: 96,
    height: 54,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#161124',
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  durationBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    backgroundColor: 'rgba(0,0,0,0.78)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  beatInfo: {
    flex: 1,
    minWidth: 0,
  },
  beatTitle: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17.5,
  },
  beatChannel: {
    fontSize: 11.5,
    marginTop: 2,
  },
  playingBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 15,
    borderWidth: 1,
  },
  queueNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueNumText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  queueActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    justifyContent: 'center',
  },
  priorityPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  removeBtn: {
    padding: 4,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
});
