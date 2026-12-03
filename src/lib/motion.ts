import { useState } from 'react';
import { Animated, Platform } from 'react-native';

// The RN useAnimatedValue export is not yet implemented by react-native-web.
export function useMotionValue(initial: number) {
  return useState(() => new Animated.Value(initial))[0];
}
export const nativeAnimation = Platform.OS !== 'web';
