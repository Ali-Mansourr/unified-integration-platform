import { DefaultTheme } from '@react-navigation/native';

export const colors = {
  // Backgrounds
  bgPrimary: '#0a0e14',
  bgSecondary: '#12171f',
  bgTertiary: '#1a2029',
  bgCard: '#161c24',

  // Accents
  accentPrimary: '#00d9ff',
  accentSecondary: '#6366f1',
  accentSuccess: '#10b981',
  accentWarning: '#f59e0b',
  accentError: '#ef4444',

  // Text
  textPrimary: '#f1f5f9',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',

  // Borders
  border: '#2d3748',
};

export const theme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accentPrimary,
    background: colors.bgPrimary,
    card: colors.bgCard,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.accentError,
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 24,
  xxl: 32,
};
