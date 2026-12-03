import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

// Keep launch independent of account, catalog and artwork requests. One native
// clock owns both the short hold and reveal: JS work cannot stretch a stage.
void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });
export function OpeningFade() {
  const [progress] = useState(() => new Animated.Value(0));
  const [gone, setGone] = useState(false);
  const started = useRef(false), reduceMotion = useRef(false);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (!alive) return;
      reduceMotion.current = reduce;
      if (reduce && started.current) {
        animation.current?.stop(); progress.setValue(1); setGone(true);
      }
    }).catch(() => { /* An unavailable preference must not freeze launch. */ });
    return () => { alive = false; animation.current?.stop(); };
  }, [progress]);
  const reveal = useCallback(() => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hide();
    if (reduceMotion.current) { progress.setValue(1); setGone(true); return; }
    animation.current = Animated.timing(progress, {
      toValue: 1, duration: 600, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    });
    animation.current.start(({ finished }) => { if (finished) setGone(true); });
  }, [progress]);
  if (gone) return null;
  return <Animated.View testID="opening-fade" accessibilityLabel="Opening Coverlane" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.screen, { opacity: progress.interpolate({ inputRange: [0, 2 / 3, 1], outputRange: [1, 1, 0], extrapolate: 'clamp' }) }]} onLayout={reveal}>
    <View style={styles.circle}><Image source={require('../../assets/icon.png')} style={styles.logo} accessibilityLabel="Coverlane" /></View>
  </Animated.View>;
}
const styles = StyleSheet.create({ screen: { backgroundColor: '#111111', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }, circle: { width: 132, height: 132, borderRadius: 66, overflow: 'hidden' }, logo: { width: 132, height: 132 } });
