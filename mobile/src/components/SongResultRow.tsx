import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';
import { HighlightedSnippet } from './HighlightedSnippet';

interface SongResultRowProps {
  song: SongSearchResult;
  query: string;
  theme: AppTheme;
  isLast: boolean;
  isSaved: boolean;
  onPress: (song: SongSearchResult) => void;
}

export function SongResultRow({
  song,
  query,
  theme,
  isLast,
  isSaved,
  onPress,
}: SongResultRowProps) {
  return (
    <Pressable
      onPress={() => onPress(song)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? theme.surfaceSecondary : theme.surface,
          borderBottomColor: theme.separator,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, { color: theme.textPrimary }]}
            numberOfLines={1}
          >
            {song.title}
          </Text>

          {song.category === 'foreign_vn' && (
            <View style={[styles.tag, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.tagText, { color: theme.accent }]}>
                Nhạc ngoại lời Việt
              </Text>
            </View>
          )}

          {song.source === 'online' && (
            <View
              style={[styles.onlineTag, { backgroundColor: theme.pillBackground }]}
            >
              <Text style={[styles.onlineTagText, { color: theme.textSecondary }]}>
                Online
              </Text>
            </View>
          )}
        </View>

        <Text
          style={[styles.artists, { color: theme.textSecondary }]}
          numberOfLines={1}
        >
          {song.artists.join(' • ')}
        </Text>

        {!!song.matchedSnippet && (
          <View style={styles.snippetWrap}>
            <HighlightedSnippet
              snippet={song.matchedSnippet}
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
        <Ionicons
          name="chevron-forward"
          size={18}
          color={theme.textTertiary}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  content: {
    flex: 1,
    paddingRight: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.25,
    flexShrink: 1,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  onlineTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  onlineTagText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  artists: {
    fontSize: 14.5,
    marginTop: 2,
  },
  snippetWrap: {
    marginTop: 5,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  savedIcon: {
    marginRight: 6,
  },
});
