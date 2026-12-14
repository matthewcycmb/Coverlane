export type ThemeColors = {
  bg: string; card: string; elevated: string; text: string; muted: string;
  accent: string; onAccent: string; line: string; danger: string; blue: string;
  player: string; playerText: string; playerMuted: string; stage: string;
};
export type AppThemeId = 'dark' | 'cream' | 'sky' | 'coral' | 'rose' | 'lavender';
export type AppearancePreference = AppThemeId | 'light' | 'system';
export type AppTheme = { id: AppThemeId | 'light'; name: string; swatch: string; isDark: boolean; colors: ThemeColors };

function palette(bg: string, text: string, muted: string, accent: string, onAccent: string, card: string, elevated: string, stage: string, player: string, playerMuted: string, isDark = false): ThemeColors {
  return { bg, text, muted, accent, onAccent, card, elevated, stage, player, playerMuted, playerText: text, blue: '#90B8F0', line: elevated, danger: isDark ? '#f4b9a9' : '#a13e32' };
}

// Keep the stored "dark" identifier so existing listeners retain their appearance.
export const APP_THEMES: readonly AppTheme[] = [
  { id: 'dark', name: 'Graphite', swatch: '#343436', isDark: true, colors: palette('#111111', '#ffffff', '#b3b3b3', '#90b8f0', '#07111e', '#202020', '#2b2b2b', '#252527', '#29292c', '#b3b3b3', true) },
  { id: 'cream', name: 'Cream', swatch: '#e8ddbc', isDark: false, colors: palette('#f2ecd9', '#29261e', '#635b4b', '#302c23', '#fffaf0', '#e6ddc5', '#ded4b9', '#ded4bc', '#ded2b4', '#605641') },
  { id: 'sky', name: 'Sky', swatch: '#62b4ef', isDark: false, colors: palette('#edf6ff', '#152c41', '#48647c', '#246da7', '#ffffff', '#dcecfb', '#cfe3f7', '#cbdff1', '#c5dff6', '#395d7c') },
  { id: 'coral', name: 'Coral', swatch: '#ee927c', isDark: false, colors: palette('#fff0e9', '#40271f', '#785244', '#b54c36', '#ffffff', '#f9ded2', '#f0cebf', '#f2d4c7', '#f2c8b8', '#724b3f') },
  { id: 'rose', name: 'Rose', swatch: '#df79ad', isDark: false, colors: palette('#fff0f6', '#3c2231', '#7b5066', '#ae386f', '#ffffff', '#f6dce8', '#edcddd', '#efd2e0', '#f0c6da', '#704a61') },
  { id: 'lavender', name: 'Lavender', swatch: '#a88bdc', isDark: false, colors: palette('#f4efff', '#302443', '#645478', '#7651b6', '#ffffff', '#e7def6', '#dbceee', '#dfd4ef', '#dacbed', '#614c77') },
];
export const LIGHT_THEME: AppTheme = { id: 'light', name: 'Light', swatch: '#ffffff', isDark: false, colors: palette('#ffffff', '#111820', '#596575', '#386da9', '#ffffff', '#f1f3f6', '#e3e7ed', '#e3e7ed', '#e3e7ed', '#596575') };
export function appearancePreference(value: unknown): AppearancePreference {
  return value === 'system' || value === 'light' || APP_THEMES.some(theme => theme.id === value) ? value as AppearancePreference : 'dark';
}
export function resolveAppTheme(appearance: AppearancePreference, system: 'dark' | 'light' | null | undefined): AppTheme {
  if (appearance === 'light' || (appearance === 'system' && system === 'light')) return LIGHT_THEME;
  return APP_THEMES.find(theme => theme.id === appearance) || APP_THEMES[0];
}
