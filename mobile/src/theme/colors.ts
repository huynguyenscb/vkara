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
 * Midnight Rose — sleek velvet obsidian-plum dark UI with classy rose-pink accents.
 */
export const DARK_THEME: AppTheme = {
  isDark: true,
  background: '#0B0712',
  backgroundGlow: 'rgba(236, 72, 153, 0.16)',
  backgroundGlowSecondary: 'rgba(192, 38, 211, 0.11)',
  surface: '#161020',
  surfaceElevated: '#1D152A',
  surfaceSecondary: '#261B36',
  cardBorder: 'rgba(249, 168, 212, 0.15)',
  glassBg: 'rgba(22, 16, 32, 0.92)',
  glassBorder: 'rgba(244, 114, 182, 0.28)',
  textPrimary: '#FDF2F8',
  textSecondary: '#C4B2CB',
  textTertiary: '#8D7A99',
  separator: 'rgba(249, 168, 212, 0.12)',
  accent: '#EC4899',
  accentAlt: '#D946EF',
  accentSoft: 'rgba(236, 72, 153, 0.2)',
  accentTextOnFill: '#FFFFFF',
  iconBubbleBg: 'rgba(244, 114, 182, 0.15)',
  iconBubbleIcon: '#F9A8D4',
  shadowColor: '#040208',
  youtubeRed: '#EF4444',
  success: '#34D399',
  warning: '#FBBF24',
  pillBackground: '#1C1428',
  pillText: '#F3DDF0',
  overlay: 'rgba(4, 2, 8, 0.72)',
  highlightBg: 'rgba(236, 72, 153, 0.24)',
  highlightText: '#F9A8D4',
};
