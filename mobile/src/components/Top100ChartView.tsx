import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  TOP_100_NHAC_TRE,
  TOP_100_TRU_TINH,
  type Top100Entry,
  top100EntryToSong,
} from '../data/top100Vn';
import { formatDisplayText, type Translations } from '../i18n/translations';
import {
  loadCachedTop100,
  refreshTop100IfStale,
} from '../services/top100Updater';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';

const PAGE_SIZE = 20;
const TOTAL_PAGES = 5; // 100 songs / 20 per page

interface Top100ChartViewProps {
  theme: AppTheme;
  t: Translations;
  onSelectSong: (song: SongSearchResult) => void;
  onChangePage?: () => void;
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
  onChangePage,
}: Top100ChartViewProps) {
  const [page, setPage] = useState(1);
  const [youthList, setYouthList] = useState<Top100Entry[]>(TOP_100_NHAC_TRE);
  const [balladList, setBalladList] =
    useState<Top100Entry[]>(TOP_100_TRU_TINH);

  // Load cached chart immediately & silently refresh every 14 days from Zing MP3 / NhacCuaTui / YouTube / Google
  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = await loadCachedTop100();
      if (!active) return;
      setYouthList(cached.youth);
      setBalladList(cached.ballad);

      const refreshed = await refreshTop100IfStale(cached.updatedAt);
      if (!active || !refreshed) return;
      setYouthList(refreshed.youth);
      setBalladList(refreshed.ballad);
    })();
    return () => {
      active = false;
    };
  }, []);

  const startIdx = (page - 1) * PAGE_SIZE;
  const pageYouth = youthList.slice(startIdx, startIdx + PAGE_SIZE);
  const pageBallad = balladList.slice(startIdx, startIdx + PAGE_SIZE);

  const handleSelectPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(TOTAL_PAGES, nextPage));
    setPage(clamped);
    onChangePage?.();
  };

  const renderColumn = (
    title: string,
    icon: 'flash-outline' | 'heart-outline',
    items: Top100Entry[],
    genre: 'youth' | 'ballad'
  ) => (
    <View
      style={[
        styles.columnCard,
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
        <Ionicons name={icon} size={14} color={theme.accent} />
        <Text
          style={[styles.columnTitle, { color: theme.textPrimary }]}
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>

      {items.map((item, idx) => {
        const rankColor = getRankColor(item.rank, theme);
        const isTop3 = item.rank <= 3;
        const isLast = idx === items.length - 1;

        return (
          <Pressable
            key={`${genre}-${item.rank}`}
            onPress={() => onSelectSong(top100EntryToSong(item, genre))}
            style={({ pressed }) => [
              styles.row,
              !isLast && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: theme.separator,
              },
              {
                backgroundColor: pressed
                  ? theme.surfaceSecondary
                  : 'transparent',
              },
            ]}
          >
            <View
              style={[
                styles.rankBadge,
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
                  styles.rankText,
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
                style={[styles.songTitle, { color: theme.textPrimary }]}
                numberOfLines={2}
              >
                {formatDisplayText(item.title, t)}
              </Text>
              <Text
                style={[styles.artistText, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {formatDisplayText(item.artist, t)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.splitColumnsRow}>
        {renderColumn(t.top100YouthTitle, 'flash-outline', pageYouth, 'youth')}
        {renderColumn(
          t.top100BalladTitle,
          'heart-outline',
          pageBallad,
          'ballad'
        )}
      </View>

      {/* Clean Pagination (1) (2) (3) (4) (5) */}
      <View style={styles.paginationBar}>
        <Pressable
          onPress={() => handleSelectPage(page - 1)}
          disabled={page <= 1}
          hitSlop={6}
          style={({ pressed }) => [
            styles.pageNavBtn,
            {
              backgroundColor: theme.surface,
              borderColor: theme.separator,
              opacity: page <= 1 ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="chevron-back" size={16} color={theme.textPrimary} />
        </Pressable>

        {[1, 2, 3, 4, 5].map((num) => {
          const active = num === page;
          return (
            <Pressable
              key={`top100-page-${num}`}
              onPress={() => handleSelectPage(num)}
              hitSlop={4}
              style={({ pressed }) => [
                styles.pageNumberBtn,
                {
                  backgroundColor: active ? theme.accent : theme.surface,
                  borderColor: active ? theme.accent : theme.cardBorder,
                  opacity: pressed && !active ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.pageNumberText,
                  {
                    color: active ? theme.accentTextOnFill : theme.textPrimary,
                  },
                ]}
              >
                {num}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => handleSelectPage(page + 1)}
          disabled={page >= TOTAL_PAGES}
          hitSlop={6}
          style={({ pressed }) => [
            styles.pageNavBtn,
            {
              backgroundColor: theme.surface,
              borderColor: theme.separator,
              opacity: page >= TOTAL_PAGES ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={theme.textPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 18,
  },
  splitColumnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  columnCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  columnTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  rankBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  rankText: {
    fontSize: 10.5,
  },
  rowTextWrap: {
    flex: 1,
    gap: 1,
  },
  songTitle: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 15.5,
  },
  artistText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingTop: 2,
  },
  pageNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
