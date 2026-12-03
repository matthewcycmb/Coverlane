import { useMotionValue, nativeAnimation } from '../lib/motion';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { usePreferences } from '../lib/preferences';
import { PlayerPresentationContext } from '../lib/playerPresentation';

// One animation owns the whole sheet. The transparent native presentation leaves
// the tab screen stationary; responder capture lets a downward drag beat scrolling.
export function PlayerSheet({ children }: { children: (close: () => void, onScroll: (offset: number) => void) => ReactNode }) {
  const { height } = useWindowDimensions();
  const { reduceMotion } = usePreferences();
  const y = useMotionValue(reduceMotion ? 0 : height);
  const closing = useRef(false);
  const scrollOffset = useRef(0);
  const [laidOut, setLaidOut] = useState(false);
  const [entered, setEntered] = useState(reduceMotion);
  useEffect(() => {
    if (!laidOut) return;
    const animation = Animated.timing(y, { toValue: 0, duration: reduceMotion ? 0 : 480, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation });
    // Submit the complete, laid-out content before moving its native layer.
    const frame = requestAnimationFrame(() => animation.start(({ finished }) => { if (finished) setEntered(true); }));
    return () => { cancelAnimationFrame(frame); animation.stop(); };
  }, [y, reduceMotion, laidOut]);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(y, { toValue: height, duration: reduceMotion ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation }).start(({ finished }) => {
      if (finished) { if (router.canGoBack()) router.back(); else router.replace('/'); }
    });
  }, [height, reduceMotion, y]);
  /* eslint-disable react-hooks/refs -- PanResponder and the render prop only receive callbacks; these refs are read later by gesture/scroll events. */
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => !closing.current && scrollOffset.current <= 1 && gesture.dy > 9 && gesture.dy > Math.abs(gesture.dx) * 1.5,
    onPanResponderGrant: () => y.stopAnimation(),
    onPanResponderMove: (_, gesture) => y.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > height * 0.16 || gesture.dy > 35 && gesture.vy > 0.8) close();
      else Animated.spring(y, { toValue: 0, damping: 30, stiffness: 220, mass: 1, useNativeDriver: nativeAnimation }).start();
    },
    onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, damping: 30, stiffness: 220, mass: 1, useNativeDriver: nativeAnimation }).start(),
  }), [y, height, close]);
  return <View style={{ flex: 1 }}><Animated.View onLayout={() => setLaidOut(true)} {...pan.panHandlers} style={{ flex: 1, transform: [{ translateY: y }], borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' }}><PlayerPresentationContext.Provider value={entered}>{children(close, offset => { scrollOffset.current = Math.max(0, offset); })}</PlayerPresentationContext.Provider></Animated.View></View>;
  /* eslint-enable react-hooks/refs */
}
