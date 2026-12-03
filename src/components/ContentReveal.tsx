import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { usePreferences } from '../lib/preferences';
import { useTheme } from '../lib/theme';

// Fade a covering layer, never the screen's alpha: UIKit glass can disappear
// permanently when an ancestor begins at zero opacity. Retained tabs do not rerun.
export function ContentReveal({ children, playlist = false, style }: { children: ReactNode; playlist?: boolean; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = usePreferences();
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 0 : playlist ? 0.35 : 1));
  const [finished, setFinished] = useState(reduceMotion);
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: 0, duration: reduceMotion ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start(result => { if (result.finished) setFinished(true); });
    return () => animation.stop();
  }, [opacity, playlist, reduceMotion]);
  return <View testID={playlist ? 'playlist-reveal' : 'content-reveal'} style={style}>{children}{!finished && <Animated.View testID={playlist ? 'playlist-fade' : 'content-fade'} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity }]} />}</View>;
}
