import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Translations } from '../i18n/translations';
import type { AppTheme } from '../theme/colors';
import type { OfflineCatalogStats } from '../types/song';

interface SyncSheetModalProps {
  visible: boolean;
  theme: AppTheme;
  t?: Translations;
  stats: OfflineCatalogStats;
  isOnline: boolean;
  lastSyncedAt: string | null;
  syncing: boolean;
  syncMessage: string | null;
  syncError: string | null;
  onClose: () => void;
  onTriggerSync: () => void;
}

export function SyncSheetModal({
  visible,
  theme,
  t,
  stats,
  isOnline,
  lastSyncedAt,
  syncing,
  syncMessage,
  syncError,
  onClose,
  onTriggerSync,
}: SyncSheetModalProps) {
  const formatTime = (iso: string | null) => {
    if (!iso) return t?.syncNever ?? 'Chưa cập nhật';
    try {
      const date = new Date(iso);
      return date.toLocaleString(t?.lang === 'en' ? 'en-US' : 'vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <Modal
      visible={visible}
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
              borderColor: theme.glassBorder,
            },
          ]}
        >
          <View style={styles.grabberWrap}>
            <View
              style={[styles.grabber, { backgroundColor: theme.textTertiary }]}
            />
          </View>

          <View style={styles.headerRow}>
            <View style={styles.titleWrap}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {t?.syncTitle ?? 'Kho bài hát'}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor: isOnline
                      ? 'rgba(52, 199, 89, 0.16)'
                      : 'rgba(255, 59, 48, 0.16)',
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: isOnline
                        ? theme.success
                        : theme.youtubeRed,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: isOnline ? theme.success : theme.youtubeRed },
                  ]}
                >
                  {isOnline ? 'Online' : 'Offline'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSecondary },
              ]}
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
            {t?.syncLastUpdated ?? 'Cập nhật lần cuối'}: {formatTime(lastSyncedAt)}
          </Text>

          {!!syncError && (
            <View
              style={[
                styles.statusBanner,
                { backgroundColor: 'rgba(255, 59, 48, 0.14)' },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={theme.youtubeRed}
              />
              <Text style={[styles.statusText, { color: theme.youtubeRed }]}>
                {syncError}
              </Text>
            </View>
          )}

          {!!syncMessage && !syncError && (
            <View
              style={[
                styles.statusBanner,
                { backgroundColor: 'rgba(52, 199, 89, 0.14)' },
              ]}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={theme.success}
              />
              <Text style={[styles.statusText, { color: theme.success }]}>
                {syncMessage}
              </Text>
            </View>
          )}

          <Pressable
            onPress={onTriggerSync}
            disabled={syncing}
            style={({ pressed }) => [
              styles.syncButton,
              {
                backgroundColor: theme.accent,
                opacity: syncing || pressed ? 0.8 : 1,
              },
            ]}
          >
            {syncing ? (
              <ActivityIndicator size="small" color={theme.accentTextOnFill} />
            ) : (
              <Ionicons
                name="musical-notes-outline"
                size={19}
                color={theme.accentTextOnFill}
              />
            )}
            <Text
              style={[
                styles.syncButtonText,
                { color: theme.accentTextOnFill },
              ]}
            >
              {syncing
                ? t?.syncUpdating ?? 'Đang cập nhật bài hát...'
                : t?.syncButton ?? 'Cập nhật bài hát mới'}
            </Text>
          </Pressable>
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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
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
    marginBottom: 16,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  metaLine: {
    fontSize: 13,
    marginTop: 12,
    textAlign: 'center',
  },
  statusBanner: {
    marginTop: 12,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  statusText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  syncButton: {
    marginTop: 16,
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  syncButtonText: {
    fontSize: 15.5,
    fontWeight: '700',
  },
});
