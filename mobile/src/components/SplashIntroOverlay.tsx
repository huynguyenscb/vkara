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
const RING_SIZE = 122;
const HALO_SIZE = 220;

interface SplashIntroOverlayProps {
  /** Controls visibility of the fullscreen intro modal */
  visible: boolean;
  /** Called once the exit fade finishes so this overlay unmounts cleanly */
  onFinish: () => void;
  /** Hold time before exiting into the home screen (ms) */
  durationMs?: number;
}

/**
 * Full-screen Midnight Rose intro overlay rendered inside a native fullscreen Modal
 * so Yoga / SafeAreaView can never squeeze or push it underneath the Home screen.
 * Uses only lightweight native-driver animations for silky 60fps transitions.
 */
export function SplashIntroOverlay({
  visible,
  onFinish,
  durationMs = 1350,
}: SplashIntroOverlayProps) {
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.9)).current;
  const ringOpacity = useRef(new Animated.Value(0.55)).current;
  const ringScale = useRef(new Animated.Value(0.95)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(10)).current;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    let exitAnim: Animated.CompositeAnimation | null = null;
    let entranceAnim: Animated.CompositeAnimation | null = null;

    const raf = requestAnimationFrame(() => {
      if (cancelled) return;

      entranceAnim = Animated.parallel([
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 1.68,
          duration: 760,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 760,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(120),
          Animated.parallel([
            Animated.timing(textOpacity, {
              toValue: 1,
              duration: 360,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(textTranslateY, {
              toValue: 0,
              duration: 380,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]);

      entranceAnim.start();
    });

    const exitTimer = setTimeout(() => {
      if (cancelled) return;
      exitAnim = Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1.06,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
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
    };
  }, [
    visible,
    durationMs,
    overlayOpacity,
    logoScale,
    ringOpacity,
    ringScale,
    textOpacity,
    textTranslateY,
  ]);

  if (!visible) return null;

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
            opacity: overlayOpacity,
          },
        ]}
      >
        <View style={styles.centerColumn}>
          <View style={styles.logoStage}>
            <View style={styles.haloStatic} />

            <Animated.View
              style={[
                styles.ring,
                {
                  opacity: ringOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            />

            <Animated.View
              style={[
                styles.logoClip,
                {
                  transform: [{ scale: logoScale }],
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

          <Animated.View
            style={[
              styles.textBlock,
              {
                opacity: textOpacity,
                transform: [{ translateY: textTranslateY }],
              },
            ]}
          >
            <Text style={styles.title}>vKara</Text>
            <Text style={styles.tagline}>
              Tìm bài karaoke nhanh theo lời &amp; giọng nói
            </Text>
          </Animated.View>
        </View>

        <Text style={styles.author}>HUY NGUYỄN</Text>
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
    paddingBottom: 24,
  },
  logoStage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloStatic: {
    position: 'absolute',
    left: (LOGO_SIZE - HALO_SIZE) / 2,
    top: (LOGO_SIZE - HALO_SIZE) / 2,
    width: HALO_SIZE,
    height: HALO_SIZE,
    borderRadius: HALO_SIZE / 2,
    backgroundColor: 'rgba(236, 72, 153, 0.14)',
  },
  ring: {
    position: 'absolute',
    left: (LOGO_SIZE - RING_SIZE) / 2,
    top: (LOGO_SIZE - RING_SIZE) / 2,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(244, 114, 182, 0.65)',
  },
  logoClip: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(244, 114, 182, 0.48)',
    backgroundColor: '#0B0712',
  },
  logoImage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  textBlock: {
    alignItems: 'center',
    marginTop: 20,
  },
  title: {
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
  author: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.OS === 'android' ? 68 : 48,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: '#8D7A99',
  },
});
