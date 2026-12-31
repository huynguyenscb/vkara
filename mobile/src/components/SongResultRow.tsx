import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatArtistsDisplay,
  formatDisplayText,
  type Translations,
} from '../i18n/translations';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';
import { HighlightedSnippet } from './HighlightedSnippet';

interface SongResultRowProps {
  song: SongSearchResult;
  query: string;
  theme: AppTheme;
  t?: Translations;
  isLast: boolean;
  isSaved: boolean;
  onPress: (song: SongSearchResult) => void;
}

export function SongResultRow({
  song,
  query,
  theme,
  t,
  isSaved,
  onPress,
}: SongResultRowProps) {
  return (
    <Pressable
      onPress={() => onPress(song)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? theme.surfaceSecondary : theme.surface,
          borderColor: theme.cardBorder,
          shadowColor: theme.shadowColor,
          shadowOpacity: theme.isDark ? 0.28 : 0.07,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.iconBubble,
          {
            backgroundColor: theme.iconBubbleBg,
          },
        ]}
      >
        <Ionicons
          name={song.category === 'foreign_vn' ? 'globe-outline' : 'musical-notes'}
          size={18}
          color={theme.iconBubbleIcon}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, { color: theme.textPrimary }]}
            numberOfLines={1}
          >
            {formatDisplayText(song.title, t)}
          </Text>

          {song.category === 'foreign_vn' && (
            <View style={[styles.tag, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.tagText, { color: theme.accent }]}>
                {t?.badgeForeignShort ?? 'Nhạc ngoại'}
              </Text>
            </View>
          )}
        </View>

        <Text
          style={[styles.artists, { color: theme.textSecondary }]}
          numberOfLines={1}
        >
          {formatArtistsDisplay(song.artists, t)}
        </Text>

        {!!song.matchedSnippet && (
          <View style={styles.snippetWrap}>
            <HighlightedSnippet
              snippet={formatDisplayText(song.matchedSnippet, t)}
              query={query}
              theme={theme}
              numberOfLines={1}
            />
          </View>
        )}
      </View>

      <View style={styles.trailing}>
        {isSaved && (
          <Ionicons
            name="bookmark"
            size={15}
            color={theme.accent}
            style={styles.savedIcon}
          />
        )}
        <View
          style={[
            styles.chevronWrap,
            { backgroundColor: theme.surfaceSecondary },
          ]}
        >
          <Ionicons
            name="chevron-forward"
            size={14}
            color={theme.isDark ? theme.accent : theme.textSecondary}
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 19,
    borderWidth: 1,
    gap: 12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  iconBubble: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.25,
    flexShrink: 1,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  tagText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  artists: {
    fontSize: 13.5,
    marginTop: 2,
    fontWeight: '500',
  },
  snippetWrap: {
    marginTop: 4,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savedIcon: {
    marginRight: 2,
  },
  chevronWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
