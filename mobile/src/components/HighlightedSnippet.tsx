import React from 'react';
import { StyleSheet, Text } from 'react-native';
import type { AppTheme } from '../theme/colors';
import { buildHighlightSegments } from '../utils/vietnameseSearch';

interface HighlightedSnippetProps {
  snippet: string;
  query: string;
  theme: AppTheme;
  numberOfLines?: number;
}

export function HighlightedSnippet({
  snippet,
  query,
  theme,
  numberOfLines = 1,
}: HighlightedSnippetProps) {
  const segments = buildHighlightSegments(snippet, query);

  return (
    <Text
      style={[styles.base, { color: theme.textSecondary }]}
      numberOfLines={numberOfLines}
      ellipsizeMode="tail"
    >
      {segments.map((segment, index) =>
        segment.highlight ? (
          <Text
            key={index}
            style={[
              styles.highlight,
              {
                color: theme.highlightText,
                backgroundColor: theme.highlightBg,
              },
            ]}
          >
            {segment.text}
          </Text>
        ) : (
          <Text key={index}>{segment.text}</Text>
        )
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontSize: 13.5,
    lineHeight: 19,
    fontStyle: 'italic',
  },
  highlight: {
    fontStyle: 'normal',
    fontWeight: '600',
  },
});
