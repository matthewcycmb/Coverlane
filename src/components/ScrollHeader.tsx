import { useMemo, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useTheme } from '../lib/theme';

export function useScrollHeader(start = 180, end = 340) {
  const [scrollY] = useState(() => new Animated.Value(0));
  const opacity = useMemo(() => scrollY.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: 'clamp' }), [scrollY, start, end]);
  return { scrollY, opacity };
}

export function ScrollHeaderBackground({ opacity }: { opacity: Animated.AnimatedInterpolation<number> }) {
  const { colors } = useTheme();
  // Fade only the background. Fading an ancestor of UIKit glass controls can
  // make their surfaces disappear, and must never move the back button.
  return <Animated.View testID="scroll-header-background" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity }]} />;
}
