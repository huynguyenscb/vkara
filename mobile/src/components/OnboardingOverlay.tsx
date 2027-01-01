import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Translations } from '../i18n/translations';
import type { ThemePreference } from '../services/preferences';
import type { AppTheme } from '../theme/colors';

const APP_ICON = require('../../assets/icon.png');

interface OnboardingOverlayProps {
  visible: boolean;
  theme: AppTheme;
  themePreference: ThemePreference;
  t: Translations;
  onChangeTheme: (mode: ThemePreference) => void;
  onFinish: () => void;
}

const SLIDE_KICKERS_VI = [
  'TÌM BÀI TỨC THÌ',
  'PHÁT BEAT TRỰC TIẾP',
  'HÀNG CHỜ THÔNG MINH',
  'CÁ NHÂN HÓA GIAO DIỆN',
];

const SLIDE_KICKERS_EN = [
  'INSTANT LYRIC SEARCH',
  'IN-APP KARAOKE STAGE',
  'SMART KTV QUEUE',
  'PERSONALIZE YOUR LOOK',
];

export function OnboardingOverlay({
  visible,
  theme,
  themePreference,
  t,
  onChangeTheme,
  onFinish,
}: OnboardingOverlayProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const totalSlides = t.onboardingSlides.length;

  useEffect(() => {
    if (visible) {
      setActiveIndex(0);
      scrollRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [visible]);

  if (!visible) return null;

  const isCompact = screenHeight < 710;
  const isLast = activeIndex === totalSlides - 1;
  const isEn = t.lang === 'en';
  const kickers = isEn ? SLIDE_KICKERS_EN : SLIDE_KICKERS_VI;

  const stageBg = theme.isDark ? '#1B112E' : '#EDF4FF';
  const stageBorder = theme.isDark
    ? 'rgba(244, 114, 182, 0.24)'
    : 'rgba(10, 110, 255, 0.14)';
  const accentBorder = theme.isDark
    ? 'rgba(244, 114, 182, 0.44)'
    : 'rgba(10, 110, 255, 0.28)';
  const glowA = theme.isDark
    ? 'rgba(236, 72, 153, 0.18)'
    : 'rgba(10, 110, 255, 0.11)';
  const glowB = theme.isDark
    ? 'rgba(168, 85, 247, 0.16)'
    : 'rgba(6, 182, 212, 0.12)';
  const readableDescColor = theme.isDark ? '#D8C7E2' : '#475569';
  const cardBg = theme.surface;

  const triggerHaptic = () => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const goToSlide = (index: number) => {
    const clamped = Math.max(0, Math.min(totalSlides - 1, index));
    triggerHaptic();
    setActiveIndex(clamped);
    scrollRef.current?.scrollTo({ x: clamped * screenWidth, animated: true });
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextIdx = Math.round(offsetX / Math.max(1, screenWidth));
    if (nextIdx >= 0 && nextIdx < totalSlides && nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  };

  const renderKicker = (idx: number) => (
    <View
      style={[
        styles.kickerPill,
        {
          backgroundColor: theme.accentSoft,
          borderColor: accentBorder,
        },
      ]}
    >
      <View style={[styles.kickerDot, { backgroundColor: theme.accent }]} />
      <Text style={[styles.kickerText, { color: theme.accent }]}>
        {kickers[idx] ?? kickers[0]}
      </Text>
    </View>
  );

  const renderStageShell = (
    idx: number,
    content: React.ReactNode,
    footer: React.ReactNode
  ) => (
    <View
      style={[
        styles.visualStage,
        {
          backgroundColor: stageBg,
          borderColor: stageBorder,
          minHeight: isCompact ? 300 : 368,
          maxHeight: isCompact ? 356 : 448,
        },
      ]}
    >
      {/* Subtle studio ambient glow orbs */}
      <View
        pointerEvents="none"
        style={[styles.stageGlowTopRight, { backgroundColor: glowA }]}
      />
      <View
        pointerEvents="none"
        style={[styles.stageGlowBottomLeft, { backgroundColor: glowB }]}
      />

      <View style={styles.stageInner}>
        {renderKicker(idx)}
        <View style={styles.stageBody}>{content}</View>
        <View style={styles.stageFooter}>{footer}</View>
      </View>
    </View>
  );

  const renderSlideVisual = (idx: number) => {
    if (idx === 0) {
      return renderStageShell(
        0,
        <View style={styles.slide1Stack}>
          {/* Prominent Search Bar */}
          <View
            style={[
              styles.mockSearchBar,
              { backgroundColor: cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <Ionicons name="search" size={18} color={theme.textTertiary} />
            <Text
              style={[styles.mockSearchText, { color: theme.textPrimary }]}
              numberOfLines={1}
            >
              {isEn ? 'vung ngoai o toi co...' : 'vùng ngoại ô tôi có...'}
            </Text>
            <View
              style={[styles.mockMicBtn, { backgroundColor: theme.accent }]}
            >
              <Ionicons name="mic" size={17} color={theme.accentTextOnFill} />
            </View>
          </View>

          {/* Highlighted Top Match Card */}
          <View
            style={[
              styles.mockSongCard,
              { backgroundColor: cardBg, borderColor: theme.accent },
            ]}
          >
            <View
              style={[
                styles.mockMusicBadge,
                { backgroundColor: theme.accentSoft },
              ]}
            >
              <Ionicons name="musical-notes" size={23} color={theme.accent} />
            </View>
            <View style={styles.mockSongMeta}>
              <View style={styles.mockSongTitleRow}>
                <Text
                  style={[styles.mockSongTitle, { color: theme.textPrimary }]}
                  numberOfLines={1}
                >
                  {isEn ? 'Co Hang Xom' : 'Cô Hàng Xóm'}
                </Text>
                <View
                  style={[
                    styles.matchBadge,
                    { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <Text style={[styles.matchBadgeText, { color: theme.accent }]}>
                    {isEn ? 'Exact' : 'Khớp lời'}
                  </Text>
                </View>
              </View>
              <Text
                style={[styles.mockSongArtist, { color: readableDescColor }]}
                numberOfLines={1}
              >
                {isEn ? 'Quang Le • Bolero' : 'Quang Lê • Nhạc trữ tình'}
              </Text>
              <Text
                style={[styles.mockSongLyric, { color: theme.accent }]}
                numberOfLines={1}
              >
                {isEn
                  ? '“Vung ngoai o toi co can nha tranh...”'
                  : '“Vùng ngoại ô tôi có căn nhà tranh...”'}
              </Text>
            </View>
          </View>

          {/* Secondary Match Card */}
          <View
            style={[
              styles.mockSongCardSecondary,
              { backgroundColor: cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <View
              style={[
                styles.mockMusicBadgeSmall,
                { backgroundColor: theme.surfaceSecondary },
              ]}
            >
              <Ionicons
                name="musical-notes"
                size={18}
                color={theme.textSecondary}
              />
            </View>
            <View style={styles.mockSongMeta}>
              <Text
                style={[styles.mockSongTitleSmall, { color: theme.textPrimary }]}
                numberOfLines={1}
              >
                {isEn ? 'Duyen Phan' : 'Duyên Phận'}
              </Text>
              <Text
                style={[styles.mockSongArtistSmall, { color: readableDescColor }]}
                numberOfLines={1}
              >
                {isEn
                  ? 'Nhu Quynh • Karaoke Beat HD'
                  : 'Như Quỳnh • Beat Karaoke HD'}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={theme.textTertiary}
            />
          </View>
        </View>,
        <Text
          style={[styles.stageHintText, { color: readableDescColor }]}
          numberOfLines={1}
        >
          {isEn
            ? 'Voice search • Accent-free typing • Instant match'
            : 'Gõ không dấu • Đọc giọng nói • Hiện tên bài tức thì'}
        </Text>
      );
    }

    if (idx === 1) {
      const tones = isEn
        ? ['Standard', 'Male Key', 'Female Key', 'Remix']
        : ['Chuẩn', 'Tone Nam', 'Tone Nữ', 'Remix'];
      return renderStageShell(
        1,
        <View style={styles.slide2Stack}>
          {/* Glossy 16:9 Stage Card */}
          <View
            style={[
              styles.mockPlayerBox,
              {
                height: isCompact ? 148 : 176,
                borderColor: 'rgba(244, 114, 182, 0.34)',
              },
            ]}
          >
            <View style={styles.mockPlayerTopRow}>
              <View style={styles.mockHdBadge}>
                <Text style={styles.mockHdText}>Beat HD</Text>
              </View>
              <Text style={styles.mockDurationText}>04:52</Text>
            </View>

            <View style={styles.mockPlayCircle}>
              <Ionicons name="play" size={26} color="#FFFFFF" />
            </View>

            <Text style={styles.mockPlayerCaption} numberOfLines={1}>
              {isEn
                ? 'Karaoke Co Hang Xom • Male Key'
                : 'Karaoke Cô Hàng Xóm • Tone Nam'}
            </Text>

            <View style={styles.eqRow}>
              <View style={[styles.eqBar, { height: 11 }]} />
              <View style={[styles.eqBar, { height: 21 }]} />
              <View style={[styles.eqBar, { height: 15 }]} />
              <View style={[styles.eqBar, { height: 22 }]} />
              <View style={[styles.eqBar, { height: 12 }]} />
            </View>
          </View>

          {/* 1-Tap Tone Pills */}
          <View style={styles.mockTonesRow}>
            {tones.map((lbl, i) => {
              const active = i === 1;
              return (
                <View
                  key={lbl}
                  style={[
                    styles.mockToneChip,
                    {
                      backgroundColor: active ? theme.accent : cardBg,
                      borderColor: active ? theme.accent : theme.cardBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.mockToneText,
                      {
                        color: active
                          ? theme.accentTextOnFill
                          : theme.textPrimary,
                      },
                    ]}
                  >
                    {lbl}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>,
        <Text
          style={[styles.stageHintText, { color: readableDescColor }]}
          numberOfLines={1}
        >
          {isEn
            ? 'Switch beat versions & tone keys without leaving vKara'
            : 'Đổi bản beat & tông hát mượt mà ngay trong ứng dụng'}
        </Text>
      );
    }

    if (idx === 2) {
      const queuePreview = isEn
        ? [
            { num: 1, title: 'Tau Dem Nam Cu', sub: 'Le Quyen • Now Playing', active: true },
            { num: 2, title: 'Co Hang Xom', sub: 'Quang Le • Next Up (Auto)', active: false },
            { num: 3, title: 'Cat Doi Noi Sau', sub: 'Tang Duy Tan • Remix', active: false },
          ]
        : [
            { num: 1, title: 'Tàu Đêm Năm Cũ', sub: 'Lệ Quyên • Đang phát', active: true },
            { num: 2, title: 'Cô Hàng Xóm', sub: 'Quang Lê • Tự chuyển tiếp theo', active: false },
            { num: 3, title: 'Cắt Đôi Nỗi Sầu', sub: 'Tăng Duy Tân • Remix', active: false },
          ];
      return renderStageShell(
        2,
        <View style={styles.mockQueueWrap}>
          {queuePreview.map((row) => (
            <View
              key={row.num}
              style={[
                styles.mockQueueRow,
                {
                  backgroundColor: row.active ? theme.accentSoft : cardBg,
                  borderColor: row.active ? theme.accent : theme.cardBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.mockQueueNum,
                  {
                    backgroundColor: row.active
                      ? theme.accent
                      : theme.surfaceSecondary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.mockQueueNumText,
                    {
                      color: row.active
                        ? theme.accentTextOnFill
                        : theme.textSecondary,
                    },
                  ]}
                >
                  {row.num}
                </Text>
              </View>
              <View style={styles.mockSongMeta}>
                <Text
                  style={[
                    styles.mockQueueTitle,
                    { color: row.active ? theme.accent : theme.textPrimary },
                  ]}
                  numberOfLines={1}
                >
                  {row.title}
                </Text>
                <Text
                  style={[styles.mockQueueSub, { color: readableDescColor }]}
                  numberOfLines={1}
                >
                  {row.sub}
                </Text>
              </View>
              <Ionicons
                name={row.active ? 'volume-high' : 'bookmark-outline'}
                size={18}
                color={row.active ? theme.accent : theme.textTertiary}
              />
            </View>
          ))}
        </View>,
        <View style={styles.footerBadgesRow}>
          <View
            style={[
              styles.footerBadgeChip,
              { backgroundColor: cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <Text style={[styles.footerBadgeText, { color: readableDescColor }]}>
              {isEn ? 'Auto-remove finished tracks' : 'Tự xóa bài đã hát'}
            </Text>
          </View>
          <View
            style={[
              styles.footerBadgeChip,
              { backgroundColor: cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <Text style={[styles.footerBadgeText, { color: readableDescColor }]}>
              {isEn ? 'Offline My Songs' : 'Tủ bài Offline'}
            </Text>
          </View>
        </View>
      );
    }

    // Slide 4: Interactive live theme selector with mini dual-tone swatches
    const themeChoices: Array<{
      id: ThemePreference;
      label: string;
      leftColor: string;
      rightColor: string;
    }> = [
      {
        id: 'system',
        label: t.themeSystem,
        leftColor: '#FFFFFF',
        rightColor: '#161020',
      },
      {
        id: 'light',
        label: t.themeLight,
        leftColor: '#FFFFFF',
        rightColor: '#CFE2FF',
      },
      {
        id: 'dark',
        label: t.themeDark,
        leftColor: '#161020',
        rightColor: '#EC4899',
      },
    ];

    return renderStageShell(
      3,
      <View style={styles.slide4Stack}>
        <View
          style={[
            styles.finalIconHalo,
            { backgroundColor: theme.accentSoft, borderColor: accentBorder },
          ]}
        >
          <Image source={APP_ICON} style={styles.finalAppIcon} />
        </View>

        <Text style={[styles.pickHint, { color: readableDescColor }]}>
          {t.onboardingPickThemeHint}
        </Text>

        <View style={styles.themeGrid}>
          {themeChoices.map((choice) => {
            const active = themePreference === choice.id;
            return (
              <Pressable
                key={choice.id}
                onPress={() => {
                  triggerHaptic();
                  onChangeTheme(choice.id);
                }}
                style={({ pressed }) => [
                  styles.themeTile,
                  {
                    backgroundColor: active ? theme.accent : cardBg,
                    borderColor: active ? theme.accent : theme.cardBorder,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.swatchBox,
                    {
                      borderColor: active
                        ? 'rgba(255,255,255,0.72)'
                        : theme.cardBorder,
                    },
                  ]}
                >
                  <View
                    style={[styles.swatchHalf, { backgroundColor: choice.leftColor }]}
                  />
                  <View
                    style={[styles.swatchHalf, { backgroundColor: choice.rightColor }]}
                  />
                </View>

                <Text
                  style={[
                    styles.themeTileLabel,
                    {
                      color: active
                        ? theme.accentTextOnFill
                        : theme.textPrimary,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {choice.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>,
      <Text
        style={[styles.stageHintText, { color: readableDescColor }]}
        numberOfLines={1}
      >
        {isEn
          ? 'Can be changed anytime in the top bar'
          : 'Đổi lại bất cứ lúc nào trên thanh đầu trang'}
      </Text>
    );
  };

  return (
    <View
      style={[
        styles.rootOverlay,
        { backgroundColor: theme.background },
      ]}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        {/* Top Brand + Skip Row */}
        <View style={styles.topRow}>
          <View style={styles.brandGroup}>
            <Image source={APP_ICON} style={styles.brandIcon} />
            <Text style={[styles.brandName, { color: theme.textPrimary }]}>
              vKara
            </Text>
          </View>

          {!isLast ? (
            <Pressable
              onPress={() => {
                triggerHaptic();
                onFinish();
              }}
              hitSlop={10}
              style={({ pressed }) => [
                styles.skipPill,
                {
                  backgroundColor: theme.surfaceSecondary,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Text style={[styles.skipText, { color: readableDescColor }]}>
                {t.onboardingSkip}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.skipPlaceholder} />
          )}
        </View>

        {/* Horizontal Swipeable Pager */}
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          onMomentumScrollEnd={handleMomentumEnd}
          scrollEventThrottle={16}
          style={styles.pager}
        >
          {t.onboardingSlides.map((slide, idx) => (
            <View
              key={`onboarding-slide-${idx}`}
              style={[
                styles.slidePage,
                {
                  width: screenWidth,
                  gap: isCompact ? 18 : 24,
                },
              ]}
            >
              {renderSlideVisual(idx)}

              <View style={styles.copyBlock}>
                <View
                  style={[
                    styles.stepPill,
                    {
                      backgroundColor: theme.accentSoft,
                      borderColor: accentBorder,
                    },
                  ]}
                >
                  <Text style={[styles.stepPillText, { color: theme.accent }]}>
                    {t.onboardingStepLabel(idx + 1, totalSlides)}
                  </Text>
                </View>

                {slide.title.includes('\n') ? (
                  <View style={styles.slideTitleLinesWrap}>
                    {slide.title.split('\n').map((line, lineIdx) => (
                      <Text
                        key={`title-line-${idx}-${lineIdx}`}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        style={[
                          styles.slideTitle,
                          {
                            color: theme.textPrimary,
                            fontSize: isCompact || screenWidth < 375 ? 22 : 25,
                            lineHeight: isCompact || screenWidth < 375 ? 30 : 33,
                          },
                        ]}
                      >
                        {line}
                      </Text>
                    ))}
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.slideTitle,
                      {
                        color: theme.textPrimary,
                        fontSize: isCompact ? 23.5 : 26.5,
                        lineHeight: isCompact ? 31 : 35,
                      },
                    ]}
                  >
                    {slide.title}
                  </Text>
                )}

                <Text
                  style={[
                    styles.slideDesc,
                    {
                      color: readableDescColor,
                      fontSize: isCompact ? 15.5 : 16.5,
                      lineHeight: isCompact ? 23 : 25.5,
                    },
                  ]}
                >
                  {slide.desc}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Bottom Pagination Dots + Prev / Continue / Start CTA */}
        <View style={styles.bottomBar}>
          <View style={styles.dotsRow}>
            {t.onboardingSlides.map((_, idx) => {
              const active = idx === activeIndex;
              return (
                <Pressable
                  key={`dot-${idx}`}
                  onPress={() => goToSlide(idx)}
                  hitSlop={8}
                  style={[
                    styles.dot,
                    {
                      width: active ? 30 : 9,
                      backgroundColor: active
                        ? theme.accent
                        : theme.isDark
                        ? 'rgba(255,255,255,0.22)'
                        : 'rgba(15,23,42,0.16)',
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.ctaRow}>
            {activeIndex > 0 && (
              <Pressable
                onPress={() => goToSlide(activeIndex - 1)}
                style={({ pressed }) => [
                  styles.backBtn,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    borderColor: theme.cardBorder,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="chevron-back"
                  size={22}
                  color={theme.textPrimary}
                />
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                if (isLast) {
                  triggerHaptic();
                  onFinish();
                } else {
                  goToSlide(activeIndex + 1);
                }
              }}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: theme.accent,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  { color: theme.accentTextOnFill },
                ]}
              >
                {isLast ? t.onboardingStart : t.onboardingNext}
              </Text>
              <Ionicons
                name={isLast ? 'musical-notes' : 'arrow-forward'}
                size={20}
                color={theme.accentTextOnFill}
              />
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  rootOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9000,
    elevation: 9000,
  },
  safeArea: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 6,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
  },
  brandName: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  skipPill: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  skipPlaceholder: {
    width: 64,
    height: 32,
  },
  pager: {
    flex: 1,
  },
  slidePage: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 8,
    justifyContent: 'space-between',
  },
  visualStage: {
    flex: 1,
    borderRadius: 30,
    borderWidth: 1.25,
    overflow: 'hidden',
    position: 'relative',
  },
  stageGlowTopRight: {
    position: 'absolute',
    top: -46,
    right: -38,
    width: 170,
    height: 170,
    borderRadius: 85,
  },
  stageGlowBottomLeft: {
    position: 'absolute',
    bottom: -52,
    left: -38,
    width: 170,
    height: 170,
    borderRadius: 85,
  },
  stageInner: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    justifyContent: 'space-between',
    gap: 12,
  },
  kickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  kickerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kickerText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  stageBody: {
    flex: 1,
    justifyContent: 'center',
  },
  stageFooter: {
    alignItems: 'center',
  },
  stageHintText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  slide1Stack: {
    gap: 12,
  },
  mockSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1.2,
    paddingLeft: 14,
    paddingRight: 7,
    paddingVertical: 8,
  },
  mockSearchText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
  },
  mockMicBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockSongCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 19,
    borderWidth: 1.5,
    padding: 13,
  },
  mockSongCardSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    opacity: 0.88,
  },
  mockMusicBadge: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockMusicBadgeSmall: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockSongMeta: {
    flex: 1,
    minWidth: 0,
  },
  mockSongTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mockSongTitle: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: '800',
  },
  mockSongTitleSmall: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  matchBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  matchBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  mockSongArtist: {
    fontSize: 13.5,
    marginTop: 2,
  },
  mockSongArtistSmall: {
    fontSize: 13,
    marginTop: 1,
  },
  mockSongLyric: {
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 4,
  },
  slide2Stack: {
    gap: 14,
  },
  mockPlayerBox: {
    borderRadius: 20,
    borderWidth: 1.25,
    backgroundColor: '#190C2B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 9,
    position: 'relative',
  },
  mockPlayerTopRow: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mockHdBadge: {
    backgroundColor: 'rgba(236, 72, 153, 0.28)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  mockHdText: {
    color: '#FBCFE8',
    fontSize: 11.5,
    fontWeight: '800',
  },
  mockDurationText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    fontWeight: '700',
  },
  mockPlayCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
    marginTop: 12,
  },
  mockPlayerCaption: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 22,
  },
  eqBar: {
    width: 5,
    borderRadius: 3,
    backgroundColor: '#F472B6',
  },
  mockTonesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  mockToneChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.2,
  },
  mockToneText: {
    fontSize: 13,
    fontWeight: '800',
  },
  mockQueueWrap: {
    gap: 10,
  },
  mockQueueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 17,
    borderWidth: 1.25,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  mockQueueNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockQueueNumText: {
    fontSize: 13,
    fontWeight: '800',
  },
  mockQueueTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  mockQueueSub: {
    fontSize: 13.5,
    marginTop: 2,
  },
  footerBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  footerBadgeChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  footerBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slide4Stack: {
    alignItems: 'center',
    gap: 16,
  },
  finalIconHalo: {
    width: 92,
    height: 92,
    borderRadius: 28,
    borderWidth: 1.5,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  finalAppIcon: {
    width: 68,
    height: 68,
    borderRadius: 18,
  },
  pickHint: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  themeGrid: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  themeTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  swatchBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1.25,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  swatchHalf: {
    flex: 1,
    height: '100%',
  },
  themeTileLabel: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  copyBlock: {
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 4,
    gap: 12,
  },
  stepPill: {
    paddingHorizontal: 15,
    paddingVertical: 5.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepPillText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  slideTitleLinesWrap: {
    width: '100%',
    alignItems: 'center',
  },
  slideTitle: {
    fontWeight: '800',
    letterSpacing: -0.45,
    textAlign: 'center',
  },
  slideDesc: {
    fontWeight: '500',
    textAlign: 'center',
  },
  bottomBar: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 16 : 20,
    gap: 16,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 9,
    borderRadius: 5,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 56,
    height: 56,
    borderRadius: 17,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 56,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 17,
    fontWeight: '800',
  },
});
