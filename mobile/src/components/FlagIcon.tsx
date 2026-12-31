import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AppLanguage } from '../i18n/translations';

interface FlagIconProps {
  language: AppLanguage;
  width?: number;
}

/**
 * Pure React Native cross-platform flag icon (no Unicode emoji fallback issues
 * like "VN VN" on Windows or older Android ROMs).
 */
export function FlagIcon({ language, width = 24 }: FlagIconProps) {
  const height = Math.round(width * 0.68);
  const borderRadius = Math.max(3, Math.round(height * 0.2));

  if (language === 'vi') {
    const starSize = Math.round(height * 0.56);
    return (
      <View
        style={[
          styles.flagWrap,
          { width, height, borderRadius, backgroundColor: '#DA251D' },
        ]}
      >
        <Ionicons name="star" size={starSize} color="#FFCD00" />
      </View>
    );
  }

  // United States Stars & Stripes (crisp 7-stripe mobile-optimized proportions)
  const stripeCount = 7;
  const stripeH = height / stripeCount;
  const cantonW = Math.round(width * 0.46);
  const cantonH = Math.ceil(stripeH * 4);
  const dotSize = Math.max(1.4, Math.round(width * 0.075 * 10) / 10);

  return (
    <View
      style={[
        styles.flagWrap,
        { width, height, borderRadius, backgroundColor: '#FFFFFF' },
      ]}
    >
      {/* Alternating red & white stripes */}
      <View style={styles.stripesCol}>
        {Array.from({ length: stripeCount }).map((_, idx) => (
          <View
            key={`us-stripe-${idx}`}
            style={{
              flex: 1,
              width: '100%',
              backgroundColor: idx % 2 === 0 ? '#B22234' : '#FFFFFF',
            }}
          />
        ))}
      </View>

      {/* Navy blue canton with crisp white stars */}
      <View
        style={[
          styles.usCanton,
          {
            width: cantonW,
            height: cantonH,
            backgroundColor: '#3C3B6E',
          },
        ]}
      >
        <View style={styles.starRow}>
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
        </View>
        <View style={[styles.starRow, styles.starRowMid]}>
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
        </View>
        <View style={styles.starRow}>
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
          <View style={[styles.starDot, { width: dotSize, height: dotSize, borderRadius: dotSize }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flagWrap: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stripesCol: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'column',
  },
  usCanton: {
    position: 'absolute',
    top: 0,
    left: 0,
    paddingHorizontal: 1.5,
    paddingVertical: 1.2,
    justifyContent: 'space-between',
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  starRowMid: {
    justifyContent: 'space-evenly',
  },
  starDot: {
    backgroundColor: '#FFFFFF',
  },
});
