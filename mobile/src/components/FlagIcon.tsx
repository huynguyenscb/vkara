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

  // United Kingdom Union Jack
  const diagHWhite = Math.max(2.6, height * 0.22);
  const diagHRed = Math.max(1.2, height * 0.09);
  const diagW = width * 1.35;
  const crossVWhite = Math.max(4.5, width * 0.24);
  const crossHWhite = Math.max(4.5, height * 0.3);
  const crossVRed = Math.max(2.4, width * 0.13);
  const crossHRed = Math.max(2.4, height * 0.17);

  return (
    <View
      style={[
        styles.flagWrap,
        { width, height, borderRadius, backgroundColor: '#012169' },
      ]}
    >
      {/* White diagonals */}
      <View
        style={[
          styles.absCenter,
          {
            width: diagW,
            height: diagHWhite,
            backgroundColor: '#FFFFFF',
            transform: [{ rotate: '32deg' }],
          },
        ]}
      />
      <View
        style={[
          styles.absCenter,
          {
            width: diagW,
            height: diagHWhite,
            backgroundColor: '#FFFFFF',
            transform: [{ rotate: '-32deg' }],
          },
        ]}
      />
      {/* Red diagonals */}
      <View
        style={[
          styles.absCenter,
          {
            width: diagW,
            height: diagHRed,
            backgroundColor: '#C8102E',
            transform: [{ rotate: '32deg' }],
          },
        ]}
      />
      <View
        style={[
          styles.absCenter,
          {
            width: diagW,
            height: diagHRed,
            backgroundColor: '#C8102E',
            transform: [{ rotate: '-32deg' }],
          },
        ]}
      />
      {/* White center cross */}
      <View
        style={[
          styles.absCenter,
          { width: crossVWhite, height, backgroundColor: '#FFFFFF' },
        ]}
      />
      <View
        style={[
          styles.absCenter,
          { width, height: crossHWhite, backgroundColor: '#FFFFFF' },
        ]}
      />
      {/* Red center cross */}
      <View
        style={[
          styles.absCenter,
          { width: crossVRed, height, backgroundColor: '#C8102E' },
        ]}
      />
      <View
        style={[
          styles.absCenter,
          { width, height: crossHRed, backgroundColor: '#C8102E' },
        ]}
      />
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
  absCenter: {
    position: 'absolute',
  },
});
