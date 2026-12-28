import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  APP_AUTHOR,
  APP_CREATED_DATE,
  CURRENT_APP_VERSION,
  type GitHubUpdateResult,
} from '../services/githubUpdater';
import type { AppTheme } from '../theme/colors';
import type { OfflineCatalogStats } from '../types/song';

const APP_ICON = require('../../assets/icon.png');

interface AboutUpdateTabProps {
  theme: AppTheme;
  stats: OfflineCatalogStats;
  updating: boolean;
  lastResult: GitHubUpdateResult | null;
  lastSyncedAt: string | null;
  lastCatalogVersion: string | null;
  errorMessage: string | null;
  onPressUpdate: () => void;
}

export function AboutUpdateTab({
  theme,
  stats,
  updating,
  lastResult,
  lastSyncedAt,
  lastCatalogVersion,
  errorMessage,
  onPressUpdate,
}: AboutUpdateTabProps) {
  const formatTime = (iso: string | null) => {
    if (!iso) return 'Chưa cập nhật';
    try {
      return new Date(iso).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const openUrl = (url: string) => {
    void Linking.openURL(url);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Author Credit Card */}
      <View style={[styles.card, { backgroundColor: theme.surface }]}>
        <View style={styles.authorHeader}>
          <Image source={APP_ICON} style={styles.appIconImage} />
          <View style={styles.authorTextWrap}>
            <Text style={[styles.eyebrow, { color: theme.accent }]}>
              QUYỀN TÁC GIẢ
            </Text>
            <Text style={[styles.authorName, { color: theme.textPrimary }]}>
              {APP_AUTHOR}
            </Text>
            <Text style={[styles.authorDate, { color: theme.textSecondary }]}>
              Tạo vào {APP_CREATED_DATE} • vKara v{CURRENT_APP_VERSION}
            </Text>
          </View>
        </View>

        <Text style={[styles.descText, { color: theme.textSecondary }]}>
          Ứng dụng tìm tên bài hát karaoke nhanh theo lời bài hát, hỗ trợ tra
          cứu offline và đồng bộ trực tiếp trên ứng dụng.
        </Text>

        <View
          style={[
            styles.statsStrip,
            { backgroundColor: theme.isDark ? '#2C2C2E' : '#F2F2F7' },
          ]}
        >
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: theme.textPrimary }]}>
              {stats.total}
            </Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>
              Tổng bài
            </Text>
          </View>
          <View
            style={[styles.divider, { backgroundColor: theme.separator }]}
          />
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: theme.textPrimary }]}>
              {stats.vn}
            </Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>
              Nhạc Việt
            </Text>
          </View>
          <View
            style={[styles.divider, { backgroundColor: theme.separator }]}
          />
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: theme.textPrimary }]}>
              {stats.foreign_vn}
            </Text>
            <Text style={[styles.statLbl, { color: theme.textSecondary }]}>
              Ngoại lời Việt
            </Text>
          </View>
        </View>
      </View>

      {/* Update Card */}
      <View style={[styles.card, { backgroundColor: theme.surface }]}>
        <View style={styles.updateTitleRow}>
          <Ionicons
            name="cloud-download-outline"
            size={22}
            color={theme.accent}
          />
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Cập nhật ứng dụng
          </Text>
        </View>

        <Text style={[styles.descText, { color: theme.textSecondary }]}>
          Kiểm tra phiên bản mới và đồng bộ trực tiếp trên ứng dụng.{' '}
          <Text style={{ fontWeight: '600', color: theme.textPrimary }}>
            Yêu cầu thiết bị có kết nối Internet.
          </Text>
        </Text>

        <View
          style={[
            styles.metaBox,
            { backgroundColor: theme.isDark ? '#2C2C2E' : '#F2F2F7' },
          ]}
        >
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              Phiên bản hiện tại
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              v{CURRENT_APP_VERSION}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              Bản kho bài hát
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              {lastCatalogVersion || 'Mặc định'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={[styles.metaKey, { color: theme.textSecondary }]}>
              Lần cập nhật cuối
            </Text>
            <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
              {formatTime(lastSyncedAt)}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={onPressUpdate}
          disabled={updating}
          style={({ pressed }) => [
            styles.updateBtn,
            {
              backgroundColor: theme.accent,
              opacity: updating || pressed ? 0.82 : 1,
            },
          ]}
        >
          {updating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="refresh" size={19} color="#FFFFFF" />
          )}
          <Text style={styles.updateBtnText}>
            {updating ? 'Đang kiểm tra & đồng bộ...' : 'Cập nhật ứng dụng'}
          </Text>
        </Pressable>

        {!!errorMessage && (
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
              {errorMessage}
            </Text>
          </View>
        )}

        {!!lastResult && !errorMessage && (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: lastResult.hasNewAppRelease
                  ? 'rgba(255, 149, 0, 0.14)'
                  : 'rgba(52, 199, 89, 0.14)',
              },
            ]}
          >
            <Ionicons
              name={
                lastResult.hasNewAppRelease
                  ? 'arrow-up-circle-outline'
                  : 'checkmark-circle-outline'
              }
              size={18}
              color={
                lastResult.hasNewAppRelease ? theme.warning : theme.success
              }
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.statusText,
                  {
                    color: lastResult.hasNewAppRelease
                      ? theme.warning
                      : theme.success,
                  },
                ]}
              >
                {lastResult.hasNewAppRelease
                  ? `Có phiên bản ứng dụng mới v${lastResult.latestAppVersion}! Đã đồng bộ ${lastResult.syncedCount} bài (+${lastResult.addedCount} bài mới).`
                  : `Đang dùng phiên bản mới nhất v${CURRENT_APP_VERSION}. Đã đồng bộ ${lastResult.syncedCount} bài (+${lastResult.addedCount} bài mới, giữ nguyên ${lastResult.preservedCuesCount} câu gợi ý cũ).`}
              </Text>
              {!!lastResult.releaseNotes && (
                <Text
                  style={[styles.notesText, { color: theme.textSecondary }]}
                >
                  {lastResult.releaseNotes}
                </Text>
              )}
            </View>
          </View>
        )}

        {!!lastResult?.hasNewAppRelease && (
          <Pressable
            onPress={() => openUrl(lastResult.releaseUrl)}
            style={({ pressed }) => [
              styles.downloadBtn,
              {
                borderColor: theme.accent,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons
              name="download-outline"
              size={18}
              color={theme.accent}
            />
            <Text style={[styles.downloadBtnText, { color: theme.accent }]}>
              Tải phiên bản mới v{lastResult.latestAppVersion}
            </Text>
          </Pressable>
        )}
      </View>

      <Text style={[styles.copyrightFooter, { color: theme.textTertiary }]}>
        © {APP_CREATED_DATE} {APP_AUTHOR}. Bản quyền thuộc về tác giả.
      </Text>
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
    gap: 14,
  },
  card: {
    borderRadius: 18,
    padding: 18,
  },
  authorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  appIconImage: {
    width: 60,
    height: 60,
    borderRadius: 15,
  },
  authorTextWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  authorName: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 1,
  },
  authorDate: {
    fontSize: 13.5,
    marginTop: 2,
  },
  descText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  statsStrip: {
    flexDirection: 'row',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  statNum: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLbl: {
    fontSize: 11.5,
    marginTop: 2,
  },
  updateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metaBox: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaKey: {
    fontSize: 13,
  },
  metaVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  updateBtn: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  updateBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '600',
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
  notesText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  downloadBtn: {
    marginTop: 10,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  downloadBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  copyrightFooter: {
    textAlign: 'center',
    fontSize: 12.5,
    marginTop: 2,
  },
});
