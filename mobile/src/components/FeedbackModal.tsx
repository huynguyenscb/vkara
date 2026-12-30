import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Translations } from '../i18n/translations';
import {
  getRatingLabel,
  submitUserFeedback,
} from '../services/feedbackService';
import type { AppTheme } from '../theme/colors';

interface FeedbackModalProps {
  visible: boolean;
  theme: AppTheme;
  t?: Translations;
  isOnline: boolean;
  onClose: () => void;
}

const STARS = [1, 2, 3, 4, 5] as const;

export function FeedbackModal({
  visible,
  theme,
  t,
  isOnline,
  onClose,
}: FeedbackModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      const timer = setTimeout(() => {
        setRating(5);
        setMessage('');
        setSenderName('');
        setSubmitting(false);
        setSubmitted(false);
        setValidationError(null);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const handleSelectStar = (star: number) => {
    setRating(star);
    if (Platform.OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSubmit = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      setValidationError(
        t?.fbValidationEmpty ??
          'Vui lòng nhập nội dung đánh giá hoặc góp ý của bạn.'
      );
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    try {
      await submitUserFeedback(
        {
          rating,
          message: trimmed,
          senderName: senderName.trim() || undefined,
        },
        isOnline
      );
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      }
      setSubmitted(true);
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : t?.fbSubmitError ??
            'Không thể gửi đánh giá lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.glassBorder,
            },
          ]}
        >
          <View
            style={[
              styles.grabber,
              {
                backgroundColor: theme.isDark
                  ? 'rgba(255,255,255,0.22)'
                  : 'rgba(0,0,0,0.16)',
              },
            ]}
          />

          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={21}
                color={theme.accent}
              />
              <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                {t?.fbTitle ?? 'Đánh giá & Góp ý'}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [
                styles.closeBtn,
                {
                  backgroundColor: theme.surfaceSecondary,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          {submitted ? (
            <View style={styles.thankYouWrap}>
              <View
                style={[
                  styles.successBadge,
                  { backgroundColor: 'rgba(52, 199, 89, 0.16)' },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={48}
                  color={theme.success}
                />
              </View>
              <Text
                style={[styles.thankYouTitle, { color: theme.textPrimary }]}
              >
                {t?.fbThankYouTitle ?? 'Đã gửi đánh giá góp ý!'}
              </Text>
              <Text
                style={[styles.thankYouDesc, { color: theme.textSecondary }]}
              >
                {t?.fbThankYouDesc ??
                  'Cảm ơn bạn đã dành thời gian chia sẻ nhận xét về vKara. Mọi ý kiến đóng góp của bạn đều giúp ứng dụng ngày càng hoàn thiện và phục vụ tốt hơn!'}
              </Text>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.accent,
                    opacity: pressed ? 0.82 : 1,
                    width: '100%',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.primaryBtnText,
                    { color: theme.accentTextOnFill },
                  ]}
                >
                  {t?.fbDone ?? 'Hoàn tất'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.formScroll}
            >
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {t?.fbSubtitle ??
                  'Ý kiến nhận xét, báo lỗi hoặc đề xuất tính năng của bạn giúp vKara ngày càng tốt hơn.'}
              </Text>

              {/* Star Rating */}
              <View
                style={[
                  styles.ratingBox,
                  { backgroundColor: theme.surfaceSecondary },
                ]}
              >
                <Text
                  style={[styles.fieldLabel, { color: theme.textSecondary }]}
                >
                  {t?.fbRatingLabel ?? 'Mức độ hài lòng của bạn'}
                </Text>
                <View style={styles.starsRow}>
                  {STARS.map((star) => {
                    const active = star <= rating;
                    return (
                      <Pressable
                        key={star}
                        onPress={() => handleSelectStar(star)}
                        hitSlop={6}
                        style={({ pressed }) => ({
                          transform: [{ scale: pressed ? 0.9 : 1 }],
                        })}
                      >
                        <Ionicons
                          name={active ? 'star' : 'star-outline'}
                          size={34}
                          color={active ? '#FFB800' : theme.textTertiary}
                        />
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.ratingLabel, { color: theme.accent }]}>
                  {t ? t.fbRatingText(rating) : getRatingLabel(rating)} ({rating}/5)
                </Text>
              </View>

              {/* Feedback Message */}
              <View style={styles.fieldGroup}>
                <Text
                  style={[styles.fieldLabel, { color: theme.textSecondary }]}
                >
                  {t?.fbMessageLabel ?? 'Nội dung nhận xét, góp ý'}
                </Text>
                <TextInput
                  value={message}
                  onChangeText={(text) => {
                    setMessage(text);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={
                    t?.fbMessagePlaceholder ??
                    'Nhập cảm nhận, góp ý tính năng hoặc bài hát bạn muốn bổ sung...'
                  }
                  placeholderTextColor={theme.textTertiary}
                  multiline
                  numberOfLines={4}
                  maxLength={1200}
                  textAlignVertical="top"
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: theme.surfaceSecondary,
                      color: theme.textPrimary,
                      borderColor: validationError
                        ? theme.youtubeRed
                        : theme.separator,
                    },
                  ]}
                />
              </View>

              {/* Optional Name */}
              <View style={styles.fieldGroup}>
                <Text
                  style={[styles.fieldLabel, { color: theme.textSecondary }]}
                >
                  {t?.fbNameLabel ?? 'Tên của bạn (không bắt buộc)'}
                </Text>
                <TextInput
                  value={senderName}
                  onChangeText={setSenderName}
                  placeholder={
                    t?.fbNamePlaceholder ?? 'Ví dụ: Anh Minh, Chị Lan...'
                  }
                  placeholderTextColor={theme.textTertiary}
                  maxLength={80}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSecondary,
                      color: theme.textPrimary,
                      borderColor: theme.separator,
                    },
                  ]}
                />
              </View>

              {!!validationError && (
                <Text style={[styles.errorText, { color: theme.youtubeRed }]}>
                  {validationError}
                </Text>
              )}

              <Pressable
                onPress={() => void handleSubmit()}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: theme.accent,
                    opacity: submitting || pressed ? 0.82 : 1,
                  },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={theme.accentTextOnFill} />
                ) : (
                  <Ionicons name="send" size={17} color={theme.accentTextOnFill} />
                )}
                <Text
                  style={[
                    styles.primaryBtnText,
                    { color: theme.accentTextOnFill },
                  ]}
                >
                  {submitting
                    ? t?.fbSubmitting ?? 'Đang gửi đánh giá...'
                    : t?.fbSubmitBtn ?? 'Gửi đánh giá góp ý'}
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '88%',
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    gap: 14,
    paddingBottom: 6,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  ratingBox: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratingLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 108,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    lineHeight: 20,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 14.5,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  thankYouWrap: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 12,
  },
  successBadge: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  thankYouTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  thankYouDesc: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
});
