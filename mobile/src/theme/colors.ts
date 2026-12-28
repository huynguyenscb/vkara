export interface AppTheme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSecondary: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  accent: string;
  accentSoft: string;
  youtubeRed: string;
  success: string;
  warning: string;
  pillBackground: string;
  pillText: string;
  overlay: string;
  highlightBg: string;
  highlightText: string;
}

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  background: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSecondary: '#E5E5EA',
  textPrimary: '#000000',
  textSecondary: '#6C6C70',
  textTertiary: '#8E8E93',
  separator: '#E5E5EA',
  accent: '#007AFF',
  accentSoft: 'rgba(0, 122, 255, 0.12)',
  youtubeRed: '#FF3B30',
  success: '#34C759',
  warning: '#FF9500',
  pillBackground: '#E5E5EA',
  pillText: '#3A3A3C',
  overlay: 'rgba(0, 0, 0, 0.36)',
  highlightBg: 'rgba(0, 122, 255, 0.14)',
  highlightText: '#0056CC',
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  background: '#000000',
  surface: '#1C1C1E',
  surfaceElevated: '#1C1C1E',
  surfaceSecondary: '#2C2C2E',
  textPrimary: '#FFFFFF',
  textSecondary: '#98989D',
  textTertiary: '#636366',
  separator: '#2C2C2E',
  accent: '#0A84FF',
  accentSoft: 'rgba(10, 132, 255, 0.2)',
  youtubeRed: '#FF453A',
  success: '#30D158',
  warning: '#FF9F0A',
  pillBackground: '#2C2C2E',
  pillText: '#EBEBF5',
  overlay: 'rgba(0, 0, 0, 0.68)',
  highlightBg: 'rgba(10, 132, 255, 0.28)',
  highlightText: '#64D2FF',
};
