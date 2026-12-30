import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatArtistsDisplay, type Translations } from '../i18n/translations';
import { MAX_RECENT_HISTORY_ITEMS } from '../services/preferences';
import type { AppTheme } from '../theme/colors';
import type { SongHistoryItem, SongSearchResult } from '../types/song';

export type HistoryMode = 'recent' | 'frequent';

interface HistoryTabProps {
  theme: AppTheme;
  t?: Translations;
  history: SongHistoryItem[];
  savedIds: Set<string>;
  onSelectSong: (song: SongSearchResult) => void;
  onToggleFavorite: (id: string) => void;
  onRemoveItem: (id: string, mode: HistoryMode) => void;
  onClearMode: (mode: HistoryMode) => void;
}

function formatRelativeTime(iso: string, t?: Translations): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return t?.justNow ?? 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t ? t.minsAgo(diffMin) : `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t ? t.hrsAgo(diffHr) : `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return t?.yesterday ?? 'Hôm qua';
  if (diffDay < 7) return t ? t.daysAgo(diffDay) : `${diffDay} ngày trước`;
  try {
    return new Date(ts).toLocaleDateString(t?.lang === 'en' ? 'en-US' : 'vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

export function HistoryTab({
  theme,
  t,
  history,
  savedIds,
  onSelectSong,
  onToggleFavorite,
  onRemoveItem,
  onClearMode,
}: HistoryTabProps) {
  const [mode, setMode] = useState<HistoryMode>('recent');

  const recentItems = useMemo(
    () =>
      history
        .filter((item) => item.inRecent !== false)
        .sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt)),
    [history]
  );

  const favoriteItems = useMemo(
    () =>
      history
        .filter((item) => Boolean(item.isFavorite))
        .sort((a, b) =>
          (b.favoritedAt || b.lastViewedAt).localeCompare(
            a.favoritedAt || a.lastViewedAt
          )
        ),
    [history]
  );

  const visibleItems = mode === 'recent' ? recentItems : favoriteItems;

  const handleHeartPress = (id: string) => {
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    onToggleFavorite(id);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Mode Switcher + Clear Action */}
      <View style={styles.toolbarRow}>
        <View
          style={[
            styles.segmentWrap,
            {
              backgroundColor: theme.surfaceSecondary,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <Pressable
            onPress={() => setMode('recent')}
            style={[
              styles.segmentBtn,
              mode === 'recent' && {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
                borderWidth: 1,
                shadowColor: theme.shadowColor,
                shadowOpacity: theme.isDark ? 0.25 : 0.08,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    mode === 'recent'
                      ? theme.textPrimary
                      : theme.textSecondary,
                },
              ]}
            >
              {t?.historyRecent ?? 'Gần đây'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('frequent')}
            style={[
              styles.segmentBtn,
              mode === 'frequent' && {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
                borderWidth: 1,
                shadowColor: theme.shadowColor,
                shadowOpacity: theme.isDark ? 0.25 : 0.08,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color:
                    mode === 'frequent'
                      ? theme.textPrimary
                      : theme.textSecondary,
                },
              ]}
            >
              {favoriteItems.length > 0
                ? `${t?.historyFavorites ?? 'Hay hát'} (${favoriteItems.length})`
                : t?.historyFavorites ?? 'Hay hát'}
            </Text>
          </Pressable>
        </View>

        {visibleItems.length > 0 && (
          <Pressable
            onPress={() => onClearMode(mode)}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
          >
            <Text style={[styles.clearText, { color: theme.accent }]}>
              {t?.historyClear ?? 'Xóa tất cả'}
            </Text>
          </Pressable>
        )}
      </View>

      <Text style={[styles.helperText, { color: theme.textSecondary }]}>
        {mode === 'recent'
          ? t
            ? t.historyRecentHint(MAX_RECENT_HISTORY_ITEMS)
            : `Bấm biểu tượng trái tim để lưu bài vào mục Hay hát. Danh sách gần đây tự động giữ tối đa ${MAX_RECENT_HISTORY_ITEMS} bài mới nhất để tiết kiệm bộ nhớ.`
          : t
          ? t.historyFavHint
          : 'Các bài hát bạn đã thả tim hay hát sẽ luôn được lưu sẵn trên máy để mở nhanh kể cả khi mất mạng.'}
      </Text>

      {visibleItems.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View
            style={[
              styles.emptyIconBubble,
              { backgroundColor: theme.iconBubbleBg },
            ]}
          >
            <Ionicons
              name={mode === 'recent' ? 'time-outline' : 'heart-outline'}
              size={28}
              color={theme.iconBubbleIcon}
            />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
            {mode === 'recent'
              ? t?.historyEmptyRecentTitle ?? 'Chưa có lịch sử gần đây'
              : t?.historyEmptyFavTitle ?? 'Chưa có bài hát hay hát'}
          </Text>
          <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
            {mode === 'recent'
              ? t?.historyEmptyRecentSub ??
                'Khi bạn chọn xem hoặc mở hát bất kỳ bài nào ở mục Tìm kiếm, bài hát sẽ xuất hiện tại đây để mở lại nhanh.'
              : t?.historyEmptyFavSub ??
                'Bấm biểu tượng trái tim bên cạnh bài hát ở mục Gần đây để thêm những bài tủ của bạn vào danh sách này.'}
          </Text>
        </View>
      ) : (
        <View style={styles.listStack}>
          {visibleItems.map((item) => {
            const isSaved = savedIds.has(item.song.id);
            const isFavorite = Boolean(item.isFavorite);
            const subtitleCue =
              item.song.matchedSnippet ||
              (item.lastQuery
                ? `${t?.historySearchPrefix ?? 'Tìm'}: "${item.lastQuery}"`
                : '');
            const freqLabel =
              item.singCount > 0
                ? t
                  ? t.historyPlays(item.singCount)
                  : `${item.singCount} lần hát`
                : t
                ? t.historyViews(item.viewCount)
                : `${item.viewCount} lượt xem`;

            return (
              <Pressable
                key={item.id}
                onPress={() => onSelectSong(item.song)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed
                      ? theme.surfaceSecondary
                      : theme.surface,
                    borderColor: theme.cardBorder,
                    shadowColor: theme.shadowColor,
                    shadowOpacity: theme.isDark ? 0.25 : 0.06,
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                ]}
              >
                <View
                  style={[
                    styles.iconBubble,
                    { backgroundColor: theme.iconBubbleBg },
                  ]}
                >
                  <Ionicons
                    name={item.singCount > 0 ? 'mic' : 'musical-notes'}
                    size={18}
                    color={theme.iconBubbleIcon}
                  />
                </View>

                <View style={styles.rowMain}>
                  <View style={styles.titleRow}>
                    <Text
                      style={[styles.songTitle, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.song.title}
                    </Text>
                    {item.song.category === 'foreign_vn' && (
                      <View
                        style={[
                          styles.catPill,
                          { backgroundColor: theme.accentSoft },
                        ]}
                      >
                        <Text
                          style={[styles.catPillText, { color: theme.accent }]}
                        >
                          {t?.badgeForeignFull ?? 'Nhạc ngoại lời Việt'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text
                    style={[styles.artists, { color: theme.textSecondary }]}
                    numberOfLines={1}
                  >
                    {formatArtistsDisplay(item.song.artists, t)}
                  </Text>

                  {!!subtitleCue && (
                    <Text
                      style={[styles.cueText, { color: theme.textTertiary }]}
                      numberOfLines={1}
                    >
                      {subtitleCue}
                    </Text>
                  )}

                  <View style={styles.metaRow}>
                    <View
                      style={[
                        styles.freqPill,
                        {
                          backgroundColor:
                            item.singCount > 0
                              ? theme.accentSoft
                              : theme.surfaceSecondary,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          item.singCount > 0 ? 'mic-outline' : 'eye-outline'
                        }
                        size={11.5}
                        color={
                          item.singCount > 0
                            ? theme.accent
                            : theme.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.freqText,
                          {
                            color:
                              item.singCount > 0
                                ? theme.accent
                                : theme.textSecondary,
                          },
                        ]}
                      >
                        {freqLabel}
                      </Text>
                    </View>
                    <Text
                      style={[styles.timeText, { color: theme.textTertiary }]}
                    >
                      {formatRelativeTime(item.lastViewedAt, t)}
                    </Text>
                  </View>
                </View>

                <View style={styles.rowTrailing}>
                  {isSaved && (
                    <Ionicons
                      name="bookmark"
                      size={15}
                      color={theme.accent}
                      style={styles.savedIcon}
                    />
                  )}
                  <Pressable
                    onPress={() => handleHeartPress(item.id)}
                    hitSlop={10}
                    accessibilityLabel={
                      isFavorite
                        ? t?.historyRemoveFavLabel ?? 'Bỏ khỏi danh sách hay hát'
                        : t?.historyAddFavLabel ?? 'Thêm vào danh sách hay hát'
                    }
                    style={({ pressed }) => [
                      styles.actionIconBtn,
                      { opacity: pressed ? 0.55 : 1 },
                    ]}
                  >
                    <Ionicons
                      name={isFavorite ? 'heart' : 'heart-outline'}
                      size={20}
                      color={isFavorite ? theme.youtubeRed : theme.textTertiary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => onRemoveItem(item.id, mode)}
                    hitSlop={10}
                    accessibilityLabel={
                      t?.historyRemoveItemLabel ?? 'Xóa khỏi danh sách'
                    }
                    style={({ pressed }) => [
                      styles.actionIconBtn,
                      { opacity: pressed ? 0.5 : 0.85 },
                    ]}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={20}
                      color={theme.textTertiary}
                    />
                  </Pressable>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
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
    gap: 12,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: 15,
    borderWidth: 1,
    padding: 4,
    flex: 1,
    maxWidth: 256,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  clearText: {
    fontSize: 14,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconBubble: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  emptyDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  listStack: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 13,
    borderRadius: 19,
    borderWidth: 1,
    gap: 11,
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
  rowMain: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  songTitle: {
    fontSize: 16.5,
    fontWeight: '600',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  catPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  catPillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  artists: {
    fontSize: 14,
    marginTop: 2,
  },
  cueText: {
    fontSize: 12.5,
    marginTop: 3,
    fontStyle: 'italic',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  freqPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  freqText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 11.5,
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savedIcon: {
    marginRight: 2,
  },
  actionIconBtn: {
    padding: 5,
  },
});
