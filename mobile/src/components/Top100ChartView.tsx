import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  TOP_100_NHAC_TRE,
  TOP_100_TRU_TINH,
  type Top100Entry,
  top100EntryToSong,
} from '../data/top100Vn';
import type { Translations } from '../i18n/translations';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';
import { normalizeVietnamese } from '../utils/vietnameseSearch';

type ChartViewMode = 'split' | 'youth' | 'ballad';

interface Top100ChartViewProps {
  theme: AppTheme;
  t: Translations;
  onSelectSong: (song: SongSearchResult) => void;
}

function getRankColor(rank: number, theme: AppTheme): string {
  if (rank === 1) return '#F59E0B';
  if (rank === 2) return '#94A3B8';
  if (rank === 3) return '#D97706';
  return theme.textTertiary;
}

export function Top100ChartView({
  theme,
  t,
  onSelectSong,
}: Top100ChartViewProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('split');
  const [filterText, setFilterText] = useState('');

  const normFilter = useMemo(
    () => normalizeVietnamese(filterText),
    [filterText]
  );

  const filteredYouth = useMemo(() => {
    if (!normFilter) return TOP_100_NHAC_TRE;
    return TOP_100_NHAC_TRE.filter((item) =>
      normalizeVietnamese(`${item.title} ${item.artist}`).includes(normFilter)
    );
  }, [normFilter]);

  const filteredBallad = useMemo(() => {
    if (!normFilter) return TOP_100_TRU_TINH;
    return TOP_100_TRU_TINH.filter((item) =>
      normalizeVietnamese(`${item.title} ${item.artist}`).includes(normFilter)
    );
  }, [normFilter]);

  const renderRow = (
    item: Top100Entry,
    genre: 'youth' | 'ballad',
    compact: boolean,
    isLast: boolean
  ) => {
    const rankColor = getRankColor(item.rank, theme);
    const isTop3 = item.rank <= 3;

    return (
      <Pressable
        key={`${genre}-${item.rank}`}
        onPress={() => onSelectSong(top100EntryToSong(item, genre))}
        style={({ pressed }) => [
          compact ? styles.rowCompact : styles.rowWide,
          !isLast && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.separator,
          },
          {
            backgroundColor: pressed ? theme.surfaceSecondary : 'transparent',
          },
        ]}
      >
        <View
          style={[
            compact ? styles.rankBadgeCompact : styles.rankBadgeWide,
            isTop3 && {
              backgroundColor:
                item.rank === 1
                  ? 'rgba(245,158,11,0.16)'
                  : item.rank === 2
                  ? 'rgba(148,163,184,0.16)'
                  : 'rgba(217,119,6,0.16)',
            },
          ]}
        >
          <Text
            style={[
              compact ? styles.rankTextCompact : styles.rankTextWide,
              {
                color: rankColor,
                fontWeight: isTop3 ? '800' : '700',
              },
            ]}
          >
            {item.rank}
          </Text>
        </View>

        <View style={styles.rowTextWrap}>
          <Text
            style={[
              compact ? styles.songTitleCompact : styles.songTitleWide,
              { color: theme.textPrimary },
            ]}
            numberOfLines={compact ? 2 : 1}
          >
            {item.title}
          </Text>
          <Text
            style={[
              compact ? styles.artistTextCompact : styles.artistTextWide,
              { color: theme.textSecondary },
            ]}
            numberOfLines={1}
          >
            {item.artist}
          </Text>
        </View>
      </Pressable>
    );
  };

  const renderColumnCard = (
    title: string,
    icon: 'flash-outline' | 'heart-outline',
    items: Top100Entry[],
    genre: 'youth' | 'ballad',
    compact: boolean
  ) => (
    <View
      style={[
        compact ? styles.columnCardSplit : styles.columnCardFull,
        {
          backgroundColor: theme.surface,
          borderColor: theme.cardBorder,
        },
      ]}
    >
      <View
        style={[
          styles.columnHeader,
          {
            borderBottomColor: theme.separator,
            backgroundColor: theme.accentSoft,
          },
        ]}
      >
        <Ionicons name={icon} size={compact ? 14 : 16} color={theme.accent} />
        <Text
          style={[
            compact ? styles.columnTitleCompact : styles.columnTitleWide,
            { color: theme.textPrimary },
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text style={[styles.columnCount, { color: theme.accent }]}>
          {items.length}
        </Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyCol}>
          <Text style={[styles.emptyColText, { color: theme.textTertiary }]}>
            {t.top100NoMatch}
          </Text>
        </View>
      ) : (
        items.map((item, idx) =>
          renderRow(item, genre, compact, idx === items.length - 1)
        )
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Title Banner */}
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Ionicons name="trophy" size={18} color="#F59E0B" />
          <Text style={[styles.heading, { color: theme.textPrimary }]}>
            {t.top100Heading}
          </Text>
        </View>
        <Text style={[styles.subHeading, { color: theme.textSecondary }]}>
          {t.top100Sub}
        </Text>
      </View>

      {/* Quick Filter inside Chart */}
      <View
        style={[
          styles.localFilterBar,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <Ionicons name="filter-outline" size={16} color={theme.textTertiary} />
        <TextInput
          value={filterText}
          onChangeText={setFilterText}
          placeholder={t.top100SearchPlaceholder}
          placeholderTextColor={theme.textTertiary}
          autoCorrect={false}
          style={[styles.localFilterInput, { color: theme.textPrimary }]}
        />
        {filterText.length > 0 && (
          <Pressable onPress={() => setFilterText('')} hitSlop={8}>
            <Ionicons
              name="close-circle"
              size={16}
              color={theme.textTertiary}
            />
          </Pressable>
        )}
      </View>

      {/* View Mode Switcher: Default 2-column side-by-side */}
      <View style={styles.modeRow}>
        {(
          [
            { key: 'split', label: t.top100ModeSplit, icon: 'albums-outline' },
            { key: 'youth', label: t.top100YouthTitle, icon: 'flash-outline' },
            { key: 'ballad', label: t.top100BalladTitle, icon: 'heart-outline' },
          ] as const
        ).map((opt) => {
          const active = viewMode === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => setViewMode(opt.key)}
              style={[
                styles.modePill,
                {
                  backgroundColor: active ? theme.accent : theme.pillBackground,
                  borderColor: active ? theme.accent : theme.cardBorder,
                },
              ]}
            >
              <Ionicons
                name={opt.icon}
                size={13}
                color={active ? theme.accentTextOnFill : theme.pillText}
              />
              <Text
                style={[
                  styles.modePillText,
                  { color: active ? theme.accentTextOnFill : theme.pillText },
                ]}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 2-Column Side-by-Side Layout (default) or Focused Single Column */}
      {viewMode === 'split' ? (
        <View style={styles.splitColumnsRow}>
          {renderColumnCard(
            t.top100YouthTitle,
            'flash-outline',
            filteredYouth,
            'youth',
            true
          )}
          {renderColumnCard(
            t.top100BalladTitle,
            'heart-outline',
            filteredBallad,
            'ballad',
            true
          )}
        </View>
      ) : viewMode === 'youth' ? (
        renderColumnCard(
          t.top100YouthTitle,
          'flash-outline',
          filteredYouth,
          'youth',
          false
        )
      ) : (
        renderColumnCard(
          t.top100BalladTitle,
          'heart-outline',
          filteredBallad,
          'ballad',
          false
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    paddingBottom: 18,
  },
  headerBlock: {
    paddingHorizontal: 2,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heading: {
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  subHeading: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  localFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  localFilterInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  splitColumnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  columnCardSplit: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  columnCardFull: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  columnTitleCompact: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
  },
  columnTitleWide: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  columnCount: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  rowCompact: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  rowWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rankBadgeCompact: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  rankBadgeWide: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankTextCompact: {
    fontSize: 10.5,
  },
  rankTextWide: {
    fontSize: 12,
  },
  rowTextWrap: {
    flex: 1,
    gap: 1,
  },
  songTitleCompact: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 15.5,
  },
  songTitleWide: {
    fontSize: 14,
    fontWeight: '700',
  },
  artistTextCompact: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  artistTextWide: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyCol: {
    padding: 16,
    alignItems: 'center',
  },
  emptyColText: {
    fontSize: 11.5,
    textAlign: 'center',
  },
});
