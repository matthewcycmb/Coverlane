import { useMotionValue, nativeAnimation } from '../lib/motion';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, useWindowDimensions, View } from 'react-native';
import { router, useNavigation, type Href } from 'expo-router';
import { usePreferences } from '../lib/preferences';
import { PlayerPresentationContext } from '../lib/playerPresentation';

// One animation owns the whole sheet. The transparent native presentation leaves
// the tab screen stationary; responder capture lets a downward drag beat scrolling.
export function PlayerSheet({ children }: { children: (close: () => void, onScroll: (offset: number) => void, openAfterClose: (href: Href) => void) => ReactNode }) {
  const { height } = useWindowDimensions();
  const { reduceMotion } = usePreferences();
  const navigation = useNavigation();
  const y = useMotionValue(reduceMotion ? 0 : height);
  const closing = useRef(false);
  const exitAnimation = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => () => { exitAnimation.current?.stop(); }, []);
  const scrollOffset = useRef(0);
  const [laidOut, setLaidOut] = useState(false);
  const [entered, setEntered] = useState(reduceMotion);
  useEffect(() => {
    if (!laidOut) return;
    const animation = Animated.timing(y, { toValue: 0, duration: reduceMotion ? 0 : 480, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation });
    // onLayout already confirms a committed native surface. Deferring again
    // to a JS frame can strand this transparent modal off-screen during
    // playback, blocking every touch on the still-visible screen underneath.
    animation.start(({ finished }) => { if (finished) setEntered(true); });
    return () => animation.stop();
  }, [y, reduceMotion, laidOut]);
  const dismiss = useCallback((destination?: Href) => {
    if (closing.current) return;
    closing.current = true;
    const animation = Animated.timing(y, { toValue: height, duration: reduceMotion ? 0 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation });
    exitAnimation.current = animation;
    animation.start(({ finished }) => {
      // A newly received external link owns navigation immediately. An old
      // player's closing callback must never pop that newer destination.
      if (!finished || !navigation.isFocused()) { closing.current = false; return; }
      if (router.canGoBack()) {
        // Restore the originating tab before pushing the creator, so Back
        // returns to the playlist. Expo Router processes these in order.
        router.back();
        if (destination) router.push(destination);
      } else router.replace(destination || '/');
    });
  }, [height, reduceMotion, y, navigation]);
  const close = useCallback(() => dismiss(), [dismiss]);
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
  return <View style={{ flex: 1 }}><Animated.View onLayout={() => setLaidOut(true)} {...pan.panHandlers} style={{ flex: 1, transform: [{ translateY: y }], borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' }}><PlayerPresentationContext.Provider value={entered}>{children(close, offset => { scrollOffset.current = Math.max(0, offset); }, dismiss)}</PlayerPresentationContext.Provider></Animated.View></View>;
  /* eslint-enable react-hooks/refs */
}
