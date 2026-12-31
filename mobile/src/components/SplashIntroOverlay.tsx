import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const APP_ICON = require('../../assets/icon.png');

const LOGO_SIZE = 112;
const RING_INNER_SIZE = 176;
const RING_OUTER_SIZE = 240;
const ORB_SIZE = 256;

interface SplashIntroOverlayProps {
  /** Controls visibility of the fullscreen intro modal */
  visible: boolean;
  /** Called once the exit fade finishes so this overlay unmounts cleanly */
  onFinish: () => void;
  /** Hold time before exiting into the home screen (ms) */
  durationMs?: number;
  /** true = Midnight Rose (dark), false = Pearl Studio (light) */
  isDark?: boolean;
  /** Matches selected app language for author credit */
  language?: 'vi' | 'en';
}

/**
 * Classic minimalist adaptive intro overlay (Midnight Rose / Pearl Studio):
 * - Center: soft radial Rose Pink (#EC4899) glow + 2 concentric circular Rose Pink
 *   pulsing rings mathematically dead-centered on the vKara app icon (no dots under icon)
 * - Footer: DEVELOPED BY HUY NGUYỄN / HUY NGUYEN with 3 bouncing Rose Pink dots below
 * - Rendered inside a native fullscreen Modal with 100% native-driver animations
 */
export function SplashIntroOverlay({
  visible,
  onFinish,
  durationMs = 950,
  isDark = true,
  language = 'vi',
}: SplashIntroOverlayProps) {
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  const orbScale = useRef(new Animated.Value(0.84)).current;
  const orbOpacity = useRef(new Animated.Value(0)).current;

  const ring1Scale = useRef(new Animated.Value(0.82)).current;
  const ring1Opacity = useRef(new Animated.Value(0)).current;

  const ring2Scale = useRef(new Animated.Value(0.76)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;

  const logoScale = useRef(new Animated.Value(0.82)).current;
  const logoOpacity = useRef(new Animated.Value(0.72)).current;

  const footerOpacity = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    let entranceAnim: Animated.CompositeAnimation | null = null;
    let ringLoops: Animated.CompositeAnimation[] = [];
    let dotLoops: Animated.CompositeAnimation[] = [];
    let exitAnim: Animated.CompositeAnimation | null = null;

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 300,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 340,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(200),
        ])
      );

    const makeRingLoop = (
      scaleVal: Animated.Value,
      opacityVal: Animated.Value,
      startScale: number,
      endScale: number,
      peakOpacity: number,
      delay: number
    ) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.parallel([
            Animated.timing(scaleVal, {
              toValue: endScale,
              duration: 1150,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.timing(opacityVal, {
                toValue: peakOpacity,
                duration: 220,
                useNativeDriver: true,
              }),
              Animated.timing(opacityVal, {
                toValue: 0,
                duration: 930,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
            ]),
          ]),
          Animated.parallel([
            Animated.timing(scaleVal, {
              toValue: startScale,
              duration: 0,
              useNativeDriver: true,
            }),
            Animated.timing(opacityVal, {
              toValue: 0,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
        ])
      );

    const raf = requestAnimationFrame(() => {
      if (cancelled) return;

      dotLoops = [
        makeDotLoop(dot1, 0),
        makeDotLoop(dot2, 140),
        makeDotLoop(dot3, 280),
      ];
      for (const loop of dotLoops) loop.start();

      ringLoops = [
        makeRingLoop(ring1Scale, ring1Opacity, 0.82, 1.15, isDark ? 0.72 : 0.56, 0),
        makeRingLoop(ring2Scale, ring2Opacity, 0.76, 1.18, isDark ? 0.46 : 0.36, 260),
      ];
      for (const loop of ringLoops) loop.start();

      entranceAnim = Animated.parallel([
        Animated.timing(orbOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(orbScale, {
          toValue: 1.05,
          duration: 780,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(140),
          Animated.timing(footerOpacity, {
            toValue: 1,
            duration: 260,
            useNativeDriver: true,
          }),
        ]),
      ]);

      entranceAnim.start();
    });

    const holdMs = Math.max(600, durationMs);
    const exitTimer = setTimeout(() => {
      if (cancelled) return;
      exitAnim = Animated.parallel([
        Animated.timing(logoScale, {
          toValue: 1.08,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      exitAnim.start(({ finished }) => {
        if (!cancelled && finished) {
          onFinishRef.current();
        }
      });
    }, holdMs);

    const failsafeTimer = setTimeout(() => {
      if (!cancelled) onFinishRef.current();
    }, holdMs + 700);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(exitTimer);
      clearTimeout(failsafeTimer);
      entranceAnim?.stop();
      exitAnim?.stop();
      for (const loop of ringLoops) loop.stop();
      for (const loop of dotLoops) loop.stop();
    };
  }, [
    visible,
    durationMs,
    isDark,
    overlayOpacity,
    orbScale,
    orbOpacity,
    ring1Scale,
    ring1Opacity,
    ring2Scale,
    ring2Opacity,
    logoScale,
    logoOpacity,
    footerOpacity,
    dot1,
    dot2,
    dot3,
  ]);

  if (!visible) return null;

  const dotStyle = (val: Animated.Value, color: string) => ({
    backgroundColor: color,
    opacity: val.interpolate({
      inputRange: [0, 1],
      outputRange: [0.42, 1],
    }),
    transform: [
      {
        translateY: val.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -4],
        }),
      },
      {
        scale: val.interpolate({
          inputRange: [0, 1],
          outputRange: [0.88, 1.18],
        }),
      },
    ],
  });

  // Unified Rose Pink (#EC4899) across both Midnight Rose & Pearl Studio themes
  const palette = isDark
    ? {
        bg: '#0B0712',
        orb: 'rgba(236, 72, 153, 0.22)',
        ringInner: 'rgba(236, 72, 153, 0.72)',
        ringOuter: 'rgba(236, 72, 153, 0.44)',
        logoBorder: 'rgba(236, 72, 153, 0.44)',
        creditLabel: '#B8A6C4',
        creditName: '#F9A8D4',
        dot: '#EC4899',
      }
    : {
        bg: '#FBF9FE',
        orb: 'rgba(236, 72, 153, 0.14)',
        ringInner: 'rgba(236, 72, 153, 0.56)',
        ringOuter: 'rgba(236, 72, 153, 0.34)',
        logoBorder: 'rgba(236, 72, 153, 0.28)',
        creditLabel: '#645A72',
        creditName: '#BE185D',
        dot: '#EC4899',
      };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      hardwareAccelerated
      presentationStyle="overFullScreen"
      onRequestClose={() => {}}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.overlay,
          {
            backgroundColor: palette.bg,
            opacity: overlayOpacity,
          },
        ]}
      >
        {/* Dead-centered stage: orb, both circular rings & icon share the exact same center */}
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.orb,
              {
                backgroundColor: palette.orb,
                opacity: orbOpacity,
                transform: [{ scale: orbScale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.ringOuter,
              {
                borderColor: palette.ringOuter,
                opacity: ring2Opacity,
                transform: [{ scale: ring2Scale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.ringInner,
              {
                borderColor: palette.ringInner,
                opacity: ring1Opacity,
                transform: [{ scale: ring1Scale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.logoShadowWrap,
              !isDark && styles.logoShadowLight,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <View
              style={[
                styles.logoClip,
                { borderColor: palette.logoBorder },
              ]}
            >
              <Image
                source={APP_ICON}
                resizeMode="cover"
                style={styles.logoImage}
              />
            </View>
          </Animated.View>
        </View>

        {/* Bottom author credit with 3 bouncing Rose Pink dots cleanly underneath the name */}
        <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
          <View style={styles.creditWrap}>
            <Text style={[styles.creditLabel, { color: palette.creditLabel }]}>
              DEVELOPED BY
            </Text>
            <Text style={[styles.creditName, { color: palette.creditName }]}>
              {language === 'en' ? 'HUY NGUYEN' : 'HUY NGUYỄN'}
            </Text>
          </View>
          <View style={styles.dotsRow}>
            <Animated.View style={[styles.dot, dotStyle(dot1, palette.dot)]} />
            <Animated.View style={[styles.dot, dotStyle(dot2, palette.dot)]} />
            <Animated.View style={[styles.dot, dotStyle(dot3, palette.dot)]} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoStage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateY: -22 }],
  },
  orb: {
    position: 'absolute',
    left: (LOGO_SIZE - ORB_SIZE) / 2,
    top: (LOGO_SIZE - ORB_SIZE) / 2,
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
  },
  ringOuter: {
    position: 'absolute',
    left: (LOGO_SIZE - RING_OUTER_SIZE) / 2,
    top: (LOGO_SIZE - RING_OUTER_SIZE) / 2,
    width: RING_OUTER_SIZE,
    height: RING_OUTER_SIZE,
    borderRadius: RING_OUTER_SIZE / 2,
    borderWidth: 1.5,
  },
  ringInner: {
    position: 'absolute',
    left: (LOGO_SIZE - RING_INNER_SIZE) / 2,
    top: (LOGO_SIZE - RING_INNER_SIZE) / 2,
    width: RING_INNER_SIZE,
    height: RING_INNER_SIZE,
    borderRadius: RING_INNER_SIZE / 2,
    borderWidth: 1.5,
  },
  logoShadowWrap: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 28,
    ...Platform.select({
      ios: {
        shadowColor: '#EC4899',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 22,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  logoShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#EC4899',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 20,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  logoClip: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.5,
    backgroundColor: '#0B0712',
  },
  logoImage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.OS === 'android' ? 68 : 48,
    alignItems: 'center',
    gap: 10,
  },
  creditWrap: {
    alignItems: 'center',
    gap: 2,
  },
  creditLabel: {
    fontSize: 9.5,
    fontWeight: '500',
    letterSpacing: 1.8,
    opacity: 0.58,
  },
  creditName: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 2.2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
