import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

const APP_ICON = require('../../assets/icon.png');

const LOGO_SIZE = 116;
const ORB_OUTER_SIZE = 320;
const ORB_INNER_SIZE = 210;
const RING_SIZE = 126;

interface SplashIntroOverlayProps {
  /** Called right as the exit fade begins so the screen underneath can glide in */
  onExitStart?: () => void;
  /** Called once the exit animation finishes so this overlay unmounts cleanly */
  onFinish: () => void;
  /** Hold time before exiting into the home screen (ms) */
  durationMs?: number;
}

/**
 * Full-screen Midnight Rose intro transition shown smoothly on app launch.
 * Uses explicit window dimensions + mathematically centered logo rings and
 * separate shadow/clip layers so iOS & Android (Fabric) render identically.
 */
export function SplashIntroOverlay({
  onExitStart,
  onFinish,
  durationMs = 1550,
}: SplashIntroOverlayProps) {
  const { width, height } = useWindowDimensions();
  const [readyToAnimate, setReadyToAnimate] = useState(false);

  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const orbOpacity = useRef(new Animated.Value(0)).current;
  const orbScale = useRef(new Animated.Value(0.65)).current;

  const ring1Opacity = useRef(new Animated.Value(0)).current;
  const ring1Scale = useRef(new Animated.Value(0.92)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;
  const ring2Scale = useRef(new Animated.Value(0.92)).current;

  const logoOpacity = useRef(new Animated.Value(0.01)).current;
  const logoScale = useRef(new Animated.Value(0.84)).current;
  const logoTranslateY = useRef(new Animated.Value(10)).current;

  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(12)).current;

  const tagOpacity = useRef(new Animated.Value(0)).current;
  const tagTranslateY = useRef(new Animated.Value(10)).current;

  const footerOpacity = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.4)).current;
  const dot2 = useRef(new Animated.Value(0.4)).current;
  const dot3 = useRef(new Animated.Value(0.4)).current;

  const startedRef = useRef(false);
  const onExitStartRef = useRef(onExitStart);
  const onFinishRef = useRef(onFinish);
  onExitStartRef.current = onExitStart;
  onFinishRef.current = onFinish;

  // Fallback trigger in case onLayout fires early or is delayed on cold boot
  useEffect(() => {
    const t = setTimeout(() => {
      setReadyToAnimate(true);
    }, 120);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!readyToAnimate || startedRef.current) return;
    startedRef.current = true;

    const pulseDot = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 360,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0.35,
            duration: 420,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );

    const dotLoop1 = pulseDot(dot1, 0);
    const dotLoop2 = pulseDot(dot2, 130);
    const dotLoop3 = pulseDot(dot3, 260);
    dotLoop1.start();
    dotLoop2.start();
    dotLoop3.start();

    const entrance = Animated.parallel([
      // Ambient rose orb bloom
      Animated.timing(orbOpacity, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(orbScale, {
        toValue: 1.08,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      // Ripple ring 1 (radiating straight from the logo center)
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(ring1Opacity, {
              toValue: 0.68,
              duration: 140,
              useNativeDriver: true,
            }),
            Animated.timing(ring1Opacity, {
              toValue: 0,
              duration: 820,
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

      // Ripple ring 2
      Animated.sequence([
        Animated.delay(300),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(ring2Opacity, {
              toValue: 0.48,
              duration: 140,
              useNativeDriver: true,
            }),
            Animated.timing(ring2Opacity, {
              toValue: 0,
              duration: 860,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(ring2Scale, {
            toValue: 1.92,
            duration: 1000,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Logo reveal
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.back(1.12)),
        useNativeDriver: true,
      }),
      Animated.timing(logoTranslateY, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      // Title reveal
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

      // Tagline reveal
      Animated.sequence([
        Animated.delay(290),
        Animated.parallel([
          Animated.timing(tagOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(tagTranslateY, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Footer reveal
      Animated.sequence([
        Animated.delay(340),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    entrance.start();

    const exitTimer = setTimeout(() => {
      onExitStartRef.current?.();
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 460,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.09,
          duration: 460,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoTranslateY, {
          toValue: -10,
          duration: 460,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(orbScale, {
          toValue: 1.32,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          onFinishRef.current();
        }
      });
    }, durationMs);

    return () => {
      clearTimeout(exitTimer);
      entrance.stop();
      dotLoop1.stop();
      dotLoop2.stop();
      dotLoop3.stop();
    };
  }, [
    readyToAnimate,
    durationMs,
    overlayOpacity,
    orbOpacity,
    orbScale,
    ring1Opacity,
    ring1Scale,
    ring2Opacity,
    ring2Scale,
    logoOpacity,
    logoScale,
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

  return (
    <Animated.View
      pointerEvents="none"
      collapsable={false}
      onLayout={() => {
        if (!readyToAnimate) setReadyToAnimate(true);
      }}
      style={[
        styles.overlay,
        {
          width: width > 0 ? width : '100%',
          height: height > 0 ? height : '100%',
          opacity: overlayOpacity,
        },
      ]}
    >
      {/* Full-bleed dark vignette center layer */}
      <View style={styles.centerColumn}>
        {/* Dedicated stage so glow orbs & ripple rings stay dead-center on the logo */}
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.orbOuter,
              {
                opacity: orbOpacity,
                transform: [{ scale: orbScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.orbInner,
              {
                opacity: orbOpacity,
                transform: [{ scale: orbScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.ring,
              styles.ringPrimary,
              {
                opacity: ring1Opacity,
                transform: [{ scale: ring1Scale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.ring,
              styles.ringSecondary,
              {
                opacity: ring2Opacity,
                transform: [{ scale: ring2Scale }],
              },
            ]}
          />

          {/* Separate outer shadow wrapper and inner clipped image for Fabric stability */}
          <Animated.View
            style={[
              styles.logoShadowWrap,
              {
                opacity: logoOpacity,
                transform: [
                  { scale: logoScale },
                  { translateY: logoTranslateY },
                ],
              },
            ]}
          >
            <View style={styles.logoClip}>
              <Image
                source={APP_ICON}
                resizeMode="cover"
                style={styles.logoImage}
              />
            </View>
          </Animated.View>
        </View>

        <Animated.Text
          style={[
            styles.title,
            {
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
              opacity: tagOpacity,
              transform: [{ translateY: tagTranslateY }],
            },
          ]}
        >
          Tìm bài karaoke nhanh theo lời &amp; giọng nói
        </Animated.Text>
      </View>

      {/* Bottom loading dots + author */}
      <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
        <View style={styles.dotsRow}>
          <Animated.View
            style={[styles.dot, { backgroundColor: '#F472B6', opacity: dot1 }]}
          />
          <Animated.View
            style={[styles.dot, { backgroundColor: '#EC4899', opacity: dot2 }]}
          />
          <Animated.View
            style={[styles.dot, { backgroundColor: '#D946EF', opacity: dot3 }]}
          />
        </View>
        <Text style={styles.author}>HUY NGUYỄN</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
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
  orbOuter: {
    position: 'absolute',
    left: (LOGO_SIZE - ORB_OUTER_SIZE) / 2,
    top: (LOGO_SIZE - ORB_OUTER_SIZE) / 2,
    width: ORB_OUTER_SIZE,
    height: ORB_OUTER_SIZE,
    borderRadius: ORB_OUTER_SIZE / 2,
    backgroundColor: 'rgba(192, 38, 211, 0.14)',
  },
  orbInner: {
    position: 'absolute',
    left: (LOGO_SIZE - ORB_INNER_SIZE) / 2,
    top: (LOGO_SIZE - ORB_INNER_SIZE) / 2,
    width: ORB_INNER_SIZE,
    height: ORB_INNER_SIZE,
    borderRadius: ORB_INNER_SIZE / 2,
    backgroundColor: 'rgba(236, 72, 153, 0.2)',
  },
  ring: {
    position: 'absolute',
    left: (LOGO_SIZE - RING_SIZE) / 2,
    top: (LOGO_SIZE - RING_SIZE) / 2,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: 36,
    borderWidth: 1.5,
  },
  ringPrimary: {
    borderColor: 'rgba(244, 114, 182, 0.65)',
  },
  ringSecondary: {
    borderColor: 'rgba(217, 70, 239, 0.45)',
  },
  logoShadowWrap: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 30,
    shadowColor: '#EC4899',
    shadowOpacity: 0.42,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  logoClip: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 30,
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
    marginTop: 22,
    fontSize: 34,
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
    bottom: 48,
    alignItems: 'center',
    gap: 10,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  author: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: '#8D7A99',
  },
});
