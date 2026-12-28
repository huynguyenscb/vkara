import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
}

export function KaraokeDetailSheet({
  song,
  query,
  theme,
  isSaved,
  onClose,
  onToggleSave,
}: KaraokeDetailSheetProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [song?.id]);

  if (!song) return null;

  const triggerHaptic = () => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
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
    const primaryArtist = song.artists[0] ?? '';
    const searchQuery = encodeURIComponent(
      `${song.title} ${primaryArtist} karaoke`.trim()
    );
    const url = `https://www.youtube.com/results?search_query=${searchQuery}`;
    await Linking.openURL(url);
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
              {song.source === 'online' && (
                <View
                  style={[
                    styles.sourcePill,
                    { backgroundColor: theme.surfaceSecondary },
                  ]}
                >
                  <Text
                    style={[styles.sourceText, { color: theme.textSecondary }]}
                  >
                    Từ kho Online
                  </Text>
                </View>
              )}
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

          {/* Primary Action: Open YouTube Karaoke */}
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
            <Text style={styles.primaryButtonText}>
              Mở Karaoke trên YouTube
            </Text>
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
    marginTop: 20,
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '600',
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
