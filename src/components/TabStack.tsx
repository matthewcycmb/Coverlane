import { Stack } from 'expo-router';
import { useTheme } from './ui';
import { usePreferences } from '../lib/preferences';

export function TabStack() {
  const { colors } = useTheme();
  const { reduceMotion } = usePreferences();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: reduceMotion ? 'none' : 'simple_push', animationDuration: 460, gestureEnabled: true }} />;
}
