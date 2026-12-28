import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { AppTheme } from '../theme/colors';
import type { OfflineCatalogStats } from '../types/song';

interface SyncSheetModalProps {
  visible: boolean;
  theme: AppTheme;
  stats: OfflineCatalogStats;
  apiBaseUrl: string;
  lastSyncedAt: string | null;
  syncing: boolean;
  syncMessage: string | null;
  onClose: () => void;
  onSaveApiUrl: (url: string) => void;
  onTriggerSync: () => void;
}

export function SyncSheetModal({
  visible,
  theme,
  stats,
  apiBaseUrl,
  lastSyncedAt,
  syncing,
  syncMessage,
  onClose,
  onSaveApiUrl,
  onTriggerSync,
}: SyncSheetModalProps) {
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);

  useEffect(() => {
    setUrlDraft(apiBaseUrl);
  }, [apiBaseUrl, visible]);

  const formatTime = (iso: string | null) => {
    if (!iso) return 'Chưa đồng bộ online';
    try {
      const date = new Date(iso);
      return date.toLocaleString('vi-VN', {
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
          style={[styles.sheet, { backgroundColor: theme.surfaceElevated }]}
        >
          <View style={styles.grabberWrap}>
            <View
              style={[styles.grabber, { backgroundColor: theme.textTertiary }]}
            />
          </View>

          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              Kho Offline & Đồng bộ
            </Text>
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

          <View
            style={[
              styles.statsCard,
              { backgroundColor: theme.isDark ? '#2C2C2E' : '#F2F2F7' },
            ]}
          >
            <View style={styles.statCol}>
              <Text style={[styles.statNumber, { color: theme.textPrimary }]}>
                {stats.total}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                Tổng bài offline
              </Text>
            </View>
            <View
              style={[styles.statDivider, { backgroundColor: theme.separator }]}
            />
            <View style={styles.statCol}>
              <Text style={[styles.statNumber, { color: theme.textPrimary }]}>
                {stats.vn}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                Nhạc Việt
              </Text>
            </View>
            <View
              style={[styles.statDivider, { backgroundColor: theme.separator }]}
            />
            <View style={styles.statCol}>
              <Text style={[styles.statNumber, { color: theme.textPrimary }]}>
                {stats.foreign_vn}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                Ngoại lời Việt
              </Text>
            </View>
          </View>

          <Text style={[styles.metaLine, { color: theme.textSecondary }]}>
            Cập nhật lần cuối: {formatTime(lastSyncedAt)}
          </Text>

          <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
            Địa chỉ Backend API (tìm mở rộng & đồng bộ)
          </Text>
          <View style={styles.urlRow}>
            <TextInput
              value={urlDraft}
              onChangeText={setUrlDraft}
              placeholder="http://192.168.1.x:8787"
              placeholderTextColor={theme.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[
                styles.urlInput,
                {
                  backgroundColor: theme.isDark ? '#2C2C2E' : '#F2F2F7',
                  color: theme.textPrimary,
                },
              ]}
            />
            <Pressable
              onPress={() => onSaveApiUrl(urlDraft.trim())}
              style={[
                styles.saveUrlBtn,
                { backgroundColor: theme.surfaceSecondary },
              ]}
            >
              <Text style={[styles.saveUrlText, { color: theme.accent }]}>
                Lưu
              </Text>
            </Pressable>
          </View>

          {!!syncMessage && (
            <Text style={[styles.syncMessage, { color: theme.textSecondary }]}>
              {syncMessage}
            </Text>
          )}

          <Pressable
            onPress={() => {
              onSaveApiUrl(urlDraft.trim());
              onTriggerSync();
            }}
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
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sync-outline" size={19} color="#FFFFFF" />
            )}
            <Text style={styles.syncButtonText}>
              {syncing ? 'Đang đồng bộ...' : 'Đồng bộ bài hát mới ngay'}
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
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
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 18,
    marginBottom: 6,
  },
  urlRow: {
    flexDirection: 'row',
    gap: 8,
  },
  urlInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  saveUrlBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveUrlText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  syncMessage: {
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },
  syncButton: {
    marginTop: 16,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  syncButtonText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '600',
  },
});
