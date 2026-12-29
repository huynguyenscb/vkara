import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  checkBraveInstalled,
  openBraveStorePage,
  openUrlInBrave,
} from '../services/braveBrowser';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';
import { HighlightedSnippet } from './HighlightedSnippet';

interface KaraokeDetailSheetProps {
  song: SongSearchResult | null;
  query: string;
  theme: AppTheme;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (song: SongSearchResult) => void;
  onSingSong?: (song: SongSearchResult) => void;
}

export function KaraokeDetailSheet({
  song,
  query,
  theme,
  isSaved,
  onClose,
  onToggleSave,
  onSingSong,
}: KaraokeDetailSheetProps) {
  const [copied, setCopied] = useState(false);
  const [braveInstalled, setBraveInstalled] = useState(false);

  const refreshBraveStatus = useCallback(async () => {
    const installed = await checkBraveInstalled();
    setBraveInstalled(installed);
  }, []);

  useEffect(() => {
    setCopied(false);
    if (song) {
      void refreshBraveStatus();
    }
  }, [song?.id, song, refreshBraveStatus]);

  // Automatically detect Brave right after the user returns from CH Play / App Store
  useEffect(() => {
    if (!song) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshBraveStatus();
      }
    });
    return () => sub.remove();
  }, [song, refreshBraveStatus]);

  if (!song) return null;

  const triggerHaptic = () => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const buildKaraokeSearchQuery = () => {
    const primaryArtist =
      song.artists[0] && song.artists[0] !== 'Nhiều ca sĩ'
        ? song.artists[0]
        : '';
    return encodeURIComponent(`${song.title} ${primaryArtist} karaoke`.trim());
  };

  const handleCopyTitle = async () => {
    triggerHaptic();
    const copyText = song.title;
    await Clipboard.setStringAsync(copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenYouTubeKaraoke = async () => {
    triggerHaptic();
    onSingSong?.(song);
    const searchQuery = buildKaraokeSearchQuery();
    const url = `https://www.youtube.com/results?search_query=${searchQuery}`;
    await Linking.openURL(url);
  };

  const handleBraveAction = async () => {
    triggerHaptic();
    const searchQuery = buildKaraokeSearchQuery();
    const mobileYouTubeUrl = `https://m.youtube.com/results?search_query=${searchQuery}`;

    // Always try launching Brave directly first if installed — never send to store once installed
    const openedInBrave = await openUrlInBrave(mobileYouTubeUrl);
    if (openedInBrave) {
      setBraveInstalled(true);
      onSingSong?.(song);
      return;
    }

    // Not installed yet — take user directly to Brave on CH Play / App Store
    setBraveInstalled(false);
    await openBraveStorePage();
  };

  const handleToggleSave = () => {
    triggerHaptic();
    onToggleSave(song);
  };

  const storeName = Platform.OS === 'ios' ? 'App Store' : 'CH Play';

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
                    ? 'Nhạc ngoại lời Việt'
                    : 'Nhạc Việt'}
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
            {song.title}
          </Text>

          {!!song.originalTitle && (
            <Text style={[styles.originalTitle, { color: theme.textSecondary }]}>
              Tên gốc: {song.originalTitle}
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
              {song.artists.join(' • ')}
            </Text>
          </View>

          {/* Single-line lyric confirmation box (never full lyrics) */}
          {!!song.matchedSnippet && (
            <View
              style={[
                styles.snippetBox,
                {
                  backgroundColor: theme.isDark ? '#2C2C2E' : '#F2F2F7',
                  borderColor: theme.separator,
                },
              ]}
            >
              <Text style={[styles.snippetLabel, { color: theme.textTertiary }]}>
                ĐOẠN LỜI GỢI Ý
              </Text>
              <HighlightedSnippet
                snippet={song.matchedSnippet}
                query={query}
                theme={theme}
                numberOfLines={2}
              />
            </View>
          )}

          {/* Primary Action 1: Open YouTube Karaoke (with ads) */}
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
              Mở Karaoke trên YouTube (Có quảng cáo)
            </Text>
          </Pressable>

          {/* Primary Action 2: Smart Brave Ad-Free Button (Store install if missing -> Direct Brave launch once installed) */}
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
              name={
                braveInstalled
                  ? 'shield-checkmark'
                  : 'download-outline'
              }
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
                  ? 'Mở Karaoke trên Brave (Không quảng cáo)'
                  : 'Cài đặt ứng dụng Brave (Không quảng cáo)'}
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
                  ? 'Đã cài trên máy • Bấm để hát ngay không quảng cáo'
                  : `Tải miễn phí trên ${storeName} • Lần sau tự mở thẳng Brave`}
              </Text>
            </View>
          </Pressable>

          {/* Secondary Actions: Copy Title & Save Karaoke Bookmark */}
          <View style={styles.secondaryRow}>
            <Pressable
              onPress={handleCopyTitle}
              style={({ pressed }) => [
                styles.secondaryButton,
                {
                  backgroundColor: theme.surfaceSecondary,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={18}
                color={copied ? theme.success : theme.textPrimary}
              />
              <Text
                style={[
                  styles.secondaryButtonText,
                  { color: copied ? theme.success : theme.textPrimary },
                ]}
              >
                {copied ? 'Đã copy tên bài' : 'Copy tên bài'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleToggleSave}
              style={({ pressed }) => [
                styles.secondaryButton,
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
                  styles.secondaryButtonText,
                  { color: isSaved ? theme.accent : theme.textPrimary },
                ]}
              >
                {isSaved ? 'Đã lưu tủ bài' : 'Lưu tủ bài'}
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  snippetLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 5,
  },
  primaryButton: {
    marginTop: 18,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  braveButton: {
    marginTop: 10,
    minHeight: 54,
    borderRadius: 14,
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
    gap: 10,
    marginTop: 10,
  },
  secondaryButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  secondaryButtonText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
});
