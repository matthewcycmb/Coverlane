import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, Platform, StyleSheet, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { usePreferences } from './preferences';
import { APP_THEMES, resolveAppTheme, type ThemeColors } from './app-themes';

export const darkColors = APP_THEMES[0].colors;
export type { ThemeColors } from './app-themes';
const sharedStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { width: '100%', maxWidth: 740, alignSelf: 'center', paddingHorizontal: 16 },
  heading: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: -1 },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  eyebrow: { color: colors.accent, fontSize: 10, letterSpacing: 2.2, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center' },
  // Give header buttons room for hitSlop inside padded screen content.
  navigationRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -8, paddingHorizontal: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  button: { minHeight: 46, paddingHorizontal: 20, borderRadius: 28, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: colors.card },
  buttonText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' },
  artwork: { backgroundColor: '#273448', borderRadius: 7, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  cover: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 14, overflow: 'hidden', backgroundColor: colors.card },
  coverBadge: { position: 'absolute', right: 10, bottom: 10, width: 25, height: 25, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  message: { backgroundColor: colors.card, padding: 16, borderRadius: 14, gap: 10, flexDirection: 'row', alignItems: 'flex-start' },
  messageText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 16, minHeight: 56, color: colors.text, fontSize: 15, backgroundColor: colors.card },
});
const dark = { colors: darkColors, s: sharedStyles(darkColors), isDark: true };
const ThemeContext = createContext(dark);
export function PaletteProvider({ children }: { children: ReactNode }) {
  const { preferences } = usePreferences();
  const system = useColorScheme();
  const { colors, isDark } = resolveAppTheme(preferences.appearance, system);
  const value = useMemo(() => ({ colors, isDark, s: sharedStyles(colors) }), [colors, isDark]);
  useEffect(() => { if (Platform.OS !== 'web') Appearance.setColorScheme(preferences.appearance === 'system' ? 'unspecified' : isDark ? 'dark' : 'light'); }, [preferences.appearance, isDark]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(colors.bg); }, [colors.bg]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export const useTheme = () => useContext(ThemeContext);
export function useThemeStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [factory, colors]);
}
