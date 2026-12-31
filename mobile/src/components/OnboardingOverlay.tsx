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

export function OnboardingOverlay({
  visible,
  theme,
  themePreference,
  t,
  onChangeTheme,
  onFinish,
}: OnboardingOverlayProps) {
  const { width: screenWidth } = useWindowDimensions();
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

  const isLast = activeIndex === totalSlides - 1;
  const isEn = t.lang === 'en';

  const renderSlideVisual = (idx: number) => {
    const stageBg = theme.isDark ? '#1B112E' : '#F4F7FC';
    const cardBg = theme.surface;

    if (idx === 0) {
      return (
        <View
          style={[
            styles.visualStage,
            { backgroundColor: stageBg, borderColor: theme.cardBorder },
          ]}
        >
          {/* Floating search bar mockup */}
          <View
            style={[
              styles.mockSearchBar,
              { backgroundColor: cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <Ionicons name="search" size={16} color={theme.textTertiary} />
            <Text
              style={[styles.mockSearchText, { color: theme.textPrimary }]}
              numberOfLines={1}
            >
              {isEn ? 'vung ngoai o toi co...' : 'vùng ngoại ô tôi có...'}
            </Text>
            <View
              style={[styles.mockMicBtn, { backgroundColor: theme.accent }]}
            >
              <Ionicons name="mic" size={15} color={theme.accentTextOnFill} />
            </View>
          </View>

          {/* Instant matched song card */}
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
              <Ionicons name="musical-notes" size={20} color={theme.accent} />
            </View>
            <View style={styles.mockSongMeta}>
              <Text
                style={[styles.mockSongTitle, { color: theme.textPrimary }]}
                numberOfLines={1}
              >
                {isEn ? 'Co Hang Xom' : 'Cô Hàng Xóm'}
              </Text>
              <Text
                style={[styles.mockSongArtist, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {isEn ? 'Quang Le' : 'Quang Lê'}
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
            <Ionicons name="chevron-forward" size={16} color={theme.accent} />
          </View>
        </View>
      );
    }

    if (idx === 1) {
      const tones = isEn
        ? ['Standard', 'Male Key', 'Female Key', 'Remix']
        : ['Chuẩn', 'Tone Nam', 'Tone Nữ', 'Remix'];
      return (
        <View
          style={[
            styles.visualStage,
            { backgroundColor: stageBg, borderColor: theme.cardBorder },
          ]}
        >
          {/* Mini 16:9 Stage Card */}
          <View
            style={[styles.mockPlayerBox, { borderColor: theme.cardBorder }]}
          >
            <View style={styles.mockPlayCircle}>
              <Ionicons name="play" size={22} color="#FFFFFF" />
            </View>
            <Text style={styles.mockPlayerCaption} numberOfLines={1}>
              {isEn
                ? 'Karaoke Co Hang Xom • Beat HD'
                : 'Karaoke Cô Hàng Xóm • Beat HD'}
            </Text>
            <View style={styles.eqRow}>
              <View style={[styles.eqBar, { height: 9 }]} />
              <View style={[styles.eqBar, { height: 18 }]} />
              <View style={[styles.eqBar, { height: 13 }]} />
              <View style={[styles.eqBar, { height: 20 }]} />
              <View style={[styles.eqBar, { height: 11 }]} />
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
        </View>
      );
    }

    if (idx === 2) {
      const queuePreview = isEn
        ? [
            { num: 1, title: 'Tau Dem Nam Cu', sub: 'Le Quyen • Playing', active: true },
            { num: 2, title: 'Co Hang Xom', sub: 'Quang Le • Male Key', active: false },
            { num: 3, title: 'Cat Doi Noi Sau', sub: 'Tang Duy Tan • Remix', active: false },
          ]
        : [
            { num: 1, title: 'Tàu Đêm Năm Cũ', sub: 'Lệ Quyên • Đang phát', active: true },
            { num: 2, title: 'Cô Hàng Xóm', sub: 'Quang Lê • Tone Nam', active: false },
            { num: 3, title: 'Cắt Đôi Nỗi Sầu', sub: 'Tăng Duy Tân • Remix', active: false },
          ];
      return (
        <View
          style={[
            styles.visualStage,
            { backgroundColor: stageBg, borderColor: theme.cardBorder },
          ]}
        >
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
                    style={[styles.mockQueueSub, { color: theme.textSecondary }]}
                    numberOfLines={1}
                  >
                    {row.sub}
                  </Text>
                </View>
                <Ionicons
                  name={row.active ? 'volume-high' : 'bookmark-outline'}
                  size={15}
                  color={row.active ? theme.accent : theme.textTertiary}
                />
              </View>
            ))}
          </View>
        </View>
      );
    }

    // Slide 4: Interactive live theme selector
    const themeChoices: Array<{
      id: ThemePreference;
      icon: keyof typeof Ionicons.glyphMap;
      label: string;
    }> = [
      { id: 'system', icon: 'phone-portrait-outline', label: t.themeSystem },
      { id: 'light', icon: 'sunny-outline', label: t.themeLight },
      { id: 'dark', icon: 'moon-outline', label: t.themeDark },
    ];

    return (
      <View
        style={[
          styles.visualStage,
          { backgroundColor: stageBg, borderColor: theme.cardBorder },
        ]}
      >
        <View
          style={[
            styles.finalIconHalo,
            { backgroundColor: theme.accentSoft, borderColor: theme.cardBorder },
          ]}
        >
          <Image source={APP_ICON} style={styles.finalAppIcon} />
        </View>
        <Text style={[styles.pickHint, { color: theme.textSecondary }]}>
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
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={choice.icon}
                  size={19}
                  color={active ? theme.accentTextOnFill : theme.textPrimary}
                />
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
      </View>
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
              <Text style={[styles.skipText, { color: theme.textSecondary }]}>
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
              style={[styles.slidePage, { width: screenWidth }]}
            >
              {renderSlideVisual(idx)}

              <View style={styles.copyBlock}>
                <View
                  style={[
                    styles.stepPill,
                    { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <Text style={[styles.stepPillText, { color: theme.accent }]}>
                    {t.onboardingStepLabel(idx + 1, totalSlides)}
                  </Text>
                </View>

                <Text style={[styles.slideTitle, { color: theme.textPrimary }]}>
                  {slide.title}
                </Text>

                <Text
                  style={[styles.slideDesc, { color: theme.textSecondary }]}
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
                      width: active ? 26 : 8,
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
                  size={20}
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
                size={18}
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
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  skipPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  skipPlaceholder: {
    width: 60,
    height: 30,
  },
  pager: {
    flex: 1,
  },
  slidePage: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    justifyContent: 'flex-start',
    gap: 24,
  },
  visualStage: {
    height: 256,
    borderRadius: 28,
    borderWidth: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 12,
  },
  mockSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 16,
    borderWidth: 1,
    paddingLeft: 13,
    paddingRight: 7,
    paddingVertical: 7,
  },
  mockSearchText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  mockMicBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockSongCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 12,
  },
  mockMusicBadge: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockSongMeta: {
    flex: 1,
    minWidth: 0,
  },
  mockSongTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  mockSongArtist: {
    fontSize: 12.5,
    marginTop: 1,
  },
  mockSongLyric: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  mockPlayerBox: {
    height: 142,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: '#190C28',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  mockPlayCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(236, 72, 153, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  mockPlayerCaption: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    height: 20,
  },
  eqBar: {
    width: 4,
    borderRadius: 2,
    backgroundColor: '#F472B6',
  },
  mockTonesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
  },
  mockToneChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  mockToneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  mockQueueWrap: {
    gap: 8,
  },
  mockQueueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  mockQueueNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mockQueueNumText: {
    fontSize: 12,
    fontWeight: '700',
  },
  mockQueueTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  mockQueueSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  finalIconHalo: {
    width: 74,
    height: 74,
    borderRadius: 22,
    borderWidth: 1,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  finalAppIcon: {
    width: 60,
    height: 60,
    borderRadius: 16,
  },
  pickHint: {
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  themeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  themeTile: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  themeTileLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  copyBlock: {
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 10,
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slideTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    lineHeight: 29,
  },
  slideDesc: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  bottomBar: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 16 : 20,
    gap: 16,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
  },
});
