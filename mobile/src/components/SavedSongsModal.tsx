import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { AppTheme } from '../theme/colors';
import type { SongSearchResult } from '../types/song';

interface SavedSongsModalProps {
  visible: boolean;
  songs: SongSearchResult[];
  theme: AppTheme;
  onClose: () => void;
  onSelectSong: (song: SongSearchResult) => void;
  onRemoveSong: (songId: string) => void;
}

export function SavedSongsModal({
  visible,
  songs,
  theme,
  onClose,
  onSelectSong,
  onRemoveSong,
}: SavedSongsModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View
          style={[styles.header, { borderBottomColor: theme.separator }]}
        >
          <View>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              Tủ bài vKara
            </Text>
            <Text
              style={[styles.headerSubtitle, { color: theme.textSecondary }]}
            >
              {songs.length} bài đã lưu offline
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[
              styles.doneBtn,
              { backgroundColor: theme.surfaceSecondary },
            ]}
          >
            <Text style={[styles.doneText, { color: theme.accent }]}>Xong</Text>
          </Pressable>
        </View>

        {songs.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons
              name="bookmark-outline"
              size={44}
              color={theme.textTertiary}
            />
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              Chưa có bài hát nào được lưu
            </Text>
            <Text
              style={[styles.emptySubtitle, { color: theme.textSecondary }]}
            >
              Khi tìm thấy bài muốn hát karaoke, bấm &ldquo;Lưu tủ bài&rdquo; để mở lại
              nhanh bất cứ lúc nào kể cả khi không có mạng.
            </Text>
          </View>
        ) : (
          <FlatList
            data={songs}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onClose();
                  onSelectSong(item);
                }}
                style={({ pressed }) => [
                  styles.itemRow,
                  {
                    backgroundColor: pressed
                      ? theme.surfaceSecondary
                      : theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.itemIconBubble,
                    { backgroundColor: theme.iconBubbleBg },
                  ]}
                >
                  <Ionicons
                    name="musical-notes"
                    size={16}
                    color={theme.iconBubbleIcon}
                  />
                </View>
                <View style={styles.itemTextWrap}>
                  <Text
                    style={[styles.itemTitle, { color: theme.textPrimary }]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.itemArtist, { color: theme.textSecondary }]}
                    numberOfLines={1}
                  >
                    {item.artists.join(' • ')}
                  </Text>
                </View>

                <Pressable
                  onPress={() => onRemoveSong(item.id)}
                  hitSlop={10}
                  style={styles.removeBtn}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={theme.textTertiary}
                  />
                </Pressable>
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'ios' ? 16 : 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13.5,
    marginTop: 2,
  },
  doneBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  doneText: {
    fontSize: 15,
    fontWeight: '600',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 14.5,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  itemIconBubble: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  itemTitle: {
    fontSize: 16.5,
    fontWeight: '600',
  },
  itemArtist: {
    fontSize: 14,
    marginTop: 2,
  },
  removeBtn: {
    padding: 4,
  },
});
