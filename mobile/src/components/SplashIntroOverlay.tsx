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
const RING_SIZE = 118;
const ORB_SIZE = 240;

interface SplashIntroOverlayProps {
  /** Controls visibility of the fullscreen intro modal */
  visible: boolean;
  /** Called once the exit fade finishes so this overlay unmounts cleanly */
  onFinish: () => void;
  /** Hold time before exiting into the home screen (ms) */
  durationMs?: number;
  /** true = Midnight Rose (dark, default on first install), false = Pearl Studio (light) */
  isDark?: boolean;
  /** Matches selected app language for the splash tagline */
  language?: 'vi' | 'en';
}

/**
 * Full-screen adaptive intro overlay (Midnight Rose / Pearl Studio):
 * - Soft radial rose bloom expanding outward from icon center
 * - Two staggered glowing ripple rings anchored dead-center to the logo
 * - Rounded vKara logo blooming from inside out (0.78 -> 1.0 -> 1.09)
 * - Smooth slide-up title & tagline + 3 bouncing dots + Signature Editorial credit
 * - Rendered inside a native fullscreen Modal with 100% native-driver animations
 */
export function SplashIntroOverlay({
  visible,
  onFinish,
  durationMs = 1500,
  isDark = true,
  language = 'vi',
}: SplashIntroOverlayProps) {
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  const orbScale = useRef(new Animated.Value(0.55)).current;
  const orbOpacity = useRef(new Animated.Value(0)).current;

  const ring1Scale = useRef(new Animated.Value(0.84)).current;
  const ring1Opacity = useRef(new Animated.Value(0)).current;

  const ring2Scale = useRef(new Animated.Value(0.84)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;

  const logoScale = useRef(new Animated.Value(0.78)).current;
  const logoOpacity = useRef(new Animated.Value(0.88)).current;
  const logoTranslateY = useRef(new Animated.Value(6)).current;

  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(12)).current;

  const tagOpacity = useRef(new Animated.Value(0)).current;
  const tagTranslateY = useRef(new Animated.Value(10)).current;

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
    let exitAnim: Animated.CompositeAnimation | null = null;
    let dotLoops: Animated.CompositeAnimation[] = [];

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 320,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 360,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(220),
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

      entranceAnim = Animated.parallel([
        // Ambient orb blooms smoothly outward
        Animated.timing(orbOpacity, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(orbScale, {
          toValue: 1.08,
          duration: 820,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        // Logo pops smoothly OUTWARD from center
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoTranslateY, {
          toValue: 0,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        // Ripple ring 1 expands outward from center
        Animated.sequence([
          Animated.delay(110),
          Animated.parallel([
            Animated.sequence([
              Animated.timing(ring1Opacity, {
                toValue: 0.72,
                duration: 120,
                useNativeDriver: true,
              }),
              Animated.timing(ring1Opacity, {
                toValue: 0,
                duration: 840,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
            ]),
            Animated.timing(ring1Scale, {
              toValue: 1.78,
              duration: 960,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),

        // Ripple ring 2 staggered outward pulse
        Animated.sequence([
          Animated.delay(280),
          Animated.parallel([
            Animated.sequence([
              Animated.timing(ring2Opacity, {
                toValue: 0.5,
                duration: 120,
                useNativeDriver: true,
              }),
              Animated.timing(ring2Opacity, {
                toValue: 0,
                duration: 880,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
            ]),
            Animated.timing(ring2Scale, {
              toValue: 1.94,
              duration: 1000,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),

        // Title slide-up
        Animated.sequence([
          Animated.delay(180),
          Animated.parallel([
            Animated.timing(titleOpacity, {
              toValue: 1,
              duration: 340,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(titleTranslateY, {
              toValue: 0,
              duration: 420,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),

        // Tagline slide-up
        Animated.sequence([
          Animated.delay(290),
          Animated.parallel([
            Animated.timing(tagOpacity, {
              toValue: 1,
              duration: 340,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(tagTranslateY, {
              toValue: 0,
              duration: 400,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),

        // Footer (bouncing dots + author) fade in
        Animated.sequence([
          Animated.delay(330),
          Animated.timing(footerOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]);

      entranceAnim.start();
    });

    const exitTimer = setTimeout(() => {
      if (cancelled) return;
      exitAnim = Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 420,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.09,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(orbScale, {
          toValue: 1.32,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      exitAnim.start(({ finished }) => {
        if (!cancelled && finished) {
          onFinishRef.current();
        }
      });
    }, durationMs);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(exitTimer);
      entranceAnim?.stop();
      exitAnim?.stop();
      for (const loop of dotLoops) loop.stop();
    };
  }, [
    visible,
    durationMs,
    overlayOpacity,
    orbScale,
    orbOpacity,
    ring1Scale,
    ring1Opacity,
    ring2Scale,
    ring2Opacity,
    logoScale,
    logoOpacity,
    logoTranslateY,
    titleOpacity,
    titleTranslateY,
    tagOpacity,
    tagTranslateY,
    footerOpacity,
    dot1,
    dot2,
    dot3,
  ]);

  if (!visible) return null;

  const dotStyle = (anim: Animated.Value, color: string) => ({
    backgroundColor: color,
    opacity: anim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.4, 1],
    }),
    transform: [
      {
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.7, 1.2],
        }),
      },
    ],
  });

  const palette = isDark
    ? {
        bg: '#0B0712',
        orb: 'rgba(236, 72, 153, 0.16)',
        ring1: 'rgba(244, 114, 182, 0.62)',
        ring2: 'rgba(217, 70, 239, 0.44)',
        logoBorder: 'rgba(244, 114, 182, 0.46)',
        title: '#FDF2F8',
        tagline: '#C4B2CB',
        dot1: '#F472B6',
        dot2: '#EC4899',
        dot3: '#D946EF',
        creditLabel: '#B8A6C4',
        creditName: '#F9A8D4',
      }
    : {
        bg: '#F8F6FB',
        orb: 'rgba(219, 39, 119, 0.12)',
        ring1: 'rgba(219, 39, 119, 0.42)',
        ring2: 'rgba(236, 72, 153, 0.28)',
        logoBorder: 'rgba(219, 39, 119, 0.24)',
        title: '#181024',
        tagline: '#645A72',
        dot1: '#EC4899',
        dot2: '#DB2777',
        dot3: '#BE185D',
        creditLabel: '#645A72',
        creditName: '#BE185D',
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
        <View style={styles.centerColumn}>
          <View style={styles.logoStage}>
            {/* Ambient radial glow orb expanding outward */}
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

            {/* Two staggered outward ripple rings */}
            <Animated.View
              style={[
                styles.ring,
                {
                  borderColor: palette.ring1,
                  opacity: ring1Opacity,
                  transform: [{ scale: ring1Scale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.ring,
                {
                  borderColor: palette.ring2,
                  opacity: ring2Opacity,
                  transform: [{ scale: ring2Scale }],
                },
              ]}
            />

            {/* Logo icon */}
            <Animated.View
              style={[
                styles.logoClip,
                {
                  borderColor: palette.logoBorder,
                  opacity: logoOpacity,
                  transform: [
                    { scale: logoScale },
                    { translateY: logoTranslateY },
                  ],
                },
              ]}
            >
              <Image
                source={APP_ICON}
                resizeMode="cover"
                style={styles.logoImage}
              />
            </Animated.View>
          </View>

          <Animated.Text
            style={[
              styles.title,
              {
                color: palette.title,
                opacity: titleOpacity,
                transform: [{ translateY: titleTranslateY }],
              },
            ]}
          >
            vKara
          </Animated.Text>

          <Animated.Text
            style={[
              styles.tagline,
              {
                color: palette.tagline,
                opacity: tagOpacity,
                transform: [{ translateY: tagTranslateY }],
              },
            ]}
          >
            {language === 'en'
              ? 'Find karaoke songs fast by lyrics & voice'
              : 'Tìm bài karaoke nhanh theo lời & giọng nói'}
          </Animated.Text>
        </View>

        {/* Bottom bouncing loading dots + Signature Editorial author credit */}
        <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
          <View style={styles.dotsRow}>
            <Animated.View style={[styles.dot, dotStyle(dot1, palette.dot1)]} />
            <Animated.View style={[styles.dot, dotStyle(dot2, palette.dot2)]} />
            <Animated.View style={[styles.dot, dotStyle(dot3, palette.dot3)]} />
          </View>
          <View style={styles.creditWrap}>
            <Text style={[styles.creditLabel, { color: palette.creditLabel }]}>
              Developed by
            </Text>
            <Text style={[styles.creditName, { color: palette.creditName }]}>
              Huy Nguyễn
            </Text>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#0B0712',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 28,
  },
  logoStage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {
    position: 'absolute',
    left: (LOGO_SIZE - ORB_SIZE) / 2,
    top: (LOGO_SIZE - ORB_SIZE) / 2,
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: 'rgba(236, 72, 153, 0.16)',
  },
  ring: {
    position: 'absolute',
    left: (LOGO_SIZE - RING_SIZE) / 2,
    top: (LOGO_SIZE - RING_SIZE) / 2,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: 34,
    borderWidth: 1.5,
  },
  ring1: {
    borderColor: 'rgba(244, 114, 182, 0.62)',
  },
  ring2: {
    borderColor: 'rgba(217, 70, 239, 0.44)',
  },
  logoClip: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(244, 114, 182, 0.46)',
    backgroundColor: '#0B0712',
  },
  logoImage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  title: {
    marginTop: 20,
    fontSize: 33,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: '#FDF2F8',
  },
  tagline: {
    marginTop: 6,
    fontSize: 13.5,
    fontWeight: '500',
    color: '#C4B2CB',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.OS === 'android' ? 68 : 48,
    alignItems: 'center',
    gap: 10,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  creditWrap: {
    alignItems: 'center',
    gap: 2,
  },
  creditLabel: {
    fontSize: 9,
    fontWeight: '400',
    letterSpacing: 1.4,
    opacity: 0.62,
  },
  creditName: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
});
