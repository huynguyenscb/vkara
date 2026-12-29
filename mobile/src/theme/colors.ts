export interface AppTheme {
  isDark: boolean;
  background: string;
  backgroundGlow: string;
  backgroundGlowSecondary: string;
  surface: string;
  surfaceElevated: string;
  surfaceSecondary: string;
  cardBorder: string;
  glassBg: string;
  glassBorder: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  accent: string;
  accentAlt: string;
  accentSoft: string;
  accentTextOnFill: string;
  iconBubbleBg: string;
  iconBubbleIcon: string;
  shadowColor: string;
  youtubeRed: string;
  success: string;
  warning: string;
  pillBackground: string;
  pillText: string;
  overlay: string;
  highlightBg: string;
  highlightText: string;
}

/**
 * Pearl Studio — airy, soft, luminous light mode inspired by the vKara cyan/navy brand.
 */
export const LIGHT_THEME: AppTheme = {
  isDark: false,
  background: '#F3F6FB',
  backgroundGlow: 'rgba(6, 182, 212, 0.12)',
  backgroundGlowSecondary: 'rgba(10, 110, 255, 0.08)',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSecondary: '#EAF0F8',
  cardBorder: 'rgba(15, 23, 42, 0.06)',
  glassBg: 'rgba(255, 255, 255, 0.92)',
  glassBorder: 'rgba(15, 23, 42, 0.08)',
  textPrimary: '#0F172A',
  textSecondary: '#52627A',
  textTertiary: '#8594AB',
  separator: 'rgba(15, 23, 42, 0.08)',
  accent: '#0A6EFF',
  accentAlt: '#06B6D4',
  accentSoft: 'rgba(6, 182, 212, 0.14)',
  accentTextOnFill: '#FFFFFF',
  iconBubbleBg: 'rgba(6, 182, 212, 0.13)',
  iconBubbleIcon: '#0891B2',
  shadowColor: '#0B2B5C',
  youtubeRed: '#EF4444',
  success: '#16A34A',
  warning: '#F59E0B',
  pillBackground: '#E8EFF8',
  pillText: '#334155',
  overlay: 'rgba(6, 14, 33, 0.42)',
  highlightBg: 'rgba(6, 182, 212, 0.16)',
  highlightText: '#0369A1',
};

/**
 * Midnight Studio — signature deep midnight navy glass UI matching the VKARA logo (#060E21).
 */
export const DARK_THEME: AppTheme = {
  isDark: true,
  background: '#060E21',
  backgroundGlow: 'rgba(34, 211, 238, 0.13)',
  backgroundGlowSecondary: 'rgba(99, 102, 241, 0.12)',
  surface: '#0F1C36',
  surfaceElevated: '#122140',
  surfaceSecondary: '#182A4D',
  cardBorder: 'rgba(148, 197, 255, 0.14)',
  glassBg: 'rgba(15, 28, 54, 0.92)',
  glassBorder: 'rgba(56, 189, 248, 0.2)',
  textPrimary: '#F1F6FF',
  textSecondary: '#A3B4CE',
  textTertiary: '#6B80A1',
  separator: 'rgba(148, 197, 255, 0.12)',
  accent: '#22D3EE',
  accentAlt: '#6366F1',
  accentSoft: 'rgba(34, 211, 238, 0.16)',
  accentTextOnFill: '#041224',
  iconBubbleBg: 'rgba(34, 211, 238, 0.14)',
  iconBubbleIcon: '#38BDF8',
  shadowColor: '#020612',
  youtubeRed: '#FB7185',
  success: '#34D399',
  warning: '#FBBF24',
  pillBackground: '#132342',
  pillText: '#D7E4F8',
  overlay: 'rgba(2, 6, 18, 0.72)',
  highlightBg: 'rgba(34, 211, 238, 0.22)',
  highlightText: '#67E8F9',
};
