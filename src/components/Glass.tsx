import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTheme } from '../lib/theme';
import type { ReactNode } from 'react';

export const nativeGlassAvailable = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

/** UIKit's UIGlassEffect. Unsupported systems get a plain surface, never imitation glass. */
export function Glass({ tint, radius = 30 }: { tint?: string; radius?: number; subtle?: boolean }) {
  const { colors, isDark } = useTheme();
  if (!nativeGlassAvailable) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: tint || colors.elevated }]} />;
  return <GlassView pointerEvents="none" colorScheme={isDark ? "dark" : "light"} glassEffectStyle="regular" tintColor={tint} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />;
}

export function GlassSurface({ children, style, tint, interactive = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string; interactive?: boolean }) {
  const { colors, isDark } = useTheme();
  if (!nativeGlassAvailable) return <View style={[{ backgroundColor: tint || colors.elevated }, style]}>{children}</View>;
  return <GlassView colorScheme={isDark ? "dark" : "light"} glassEffectStyle="regular" tintColor={tint} isInteractive={interactive} style={style}>{children}</GlassView>;
}
