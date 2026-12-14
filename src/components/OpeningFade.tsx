import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { AppLogo } from './AppLogo';
import { useI18n } from '../lib/i18n';

// Catalog and artwork load behind the opening. Account restoration must finish
// before revealing a destination; otherwise a cold launch exposes a placeholder.
void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });
export function OpeningFade({ ready = true }: { ready?: boolean }) {
  const { t } = useI18n();
  const [opacity] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  const started = useRef(false), reduceMotion = useRef(false), released = useRef(false);
  const readyRef = useRef(ready);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const revealReadyScreen = useCallback(() => {
    if (!started.current || !readyRef.current || released.current) return;
    released.current = true;
    if (reduceMotion.current) { opacity.setValue(0); setGone(true); return; }
    // No minimum logo hold: the destination is already laid out and the
    // account is restored. Native timing also finishes while JS is busy.
    animation.current = Animated.timing(opacity, { toValue: 0, duration: 160, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    animation.current.start(({ finished }) => { if (finished) setGone(true); });
  }, [opacity]);
  useEffect(() => { readyRef.current = ready; revealReadyScreen(); }, [ready, revealReadyScreen]);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (!alive) return;
      reduceMotion.current = reduce;
      if (reduce && started.current && readyRef.current) {
        animation.current?.stop(); opacity.setValue(0); released.current = true; setGone(true);
      }
    }).catch(() => { /* An unavailable preference must not freeze launch. */ });
    return () => { alive = false; animation.current?.stop(); };
  }, [opacity]);
  const reveal = useCallback(() => {
    if (started.current) return;
    started.current = true;
    SplashScreen.hide();
    revealReadyScreen();
  }, [revealReadyScreen]);
  if (gone) return null;
  return <Animated.View testID="opening-fade" accessibilityLabel={t('Opening Coverlane')} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.screen, { opacity }]} onLayout={reveal}>
    <View style={styles.circle}><AppLogo size={132} /></View>
  </Animated.View>;
}
const styles = StyleSheet.create({ screen: { backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }, circle: { width: 132, height: 132, borderRadius: 66, overflow: 'hidden' } });
