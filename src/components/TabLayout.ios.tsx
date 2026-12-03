import { NativeTabs } from 'expo-router/native-tabs';
import { router, usePathname } from 'expo-router';
import { MiniPlayer } from './MiniPlayer';
import { useTheme } from '../lib/theme';
import { usePlayer } from '../lib/player';

// UIKit owns the tab bar and its Liquid Glass material, selection, and touch effects.
export default function TabLayout() {
  const { colors } = useTheme();
  const { track } = usePlayer();
  const path = usePathname();
  return <NativeTabs tintColor={colors.text} iconColor={colors.muted} minimizeBehavior="never" hidden={path === '/import'}>
    <NativeTabs.Trigger name="(home)" disablePopToTop disableScrollToTop listeners={{ tabPress: () => { if (path !== '/') requestAnimationFrame(() => router.dismissTo('/(tabs)/(home)')); } }} disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(search)" disablePopToTop disableScrollToTop disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf="magnifyingglass" />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(library)" disablePopToTop disableScrollToTop listeners={{ tabPress: () => { if (path !== '/library') requestAnimationFrame(() => router.dismissTo('/(tabs)/(library)/library')); } }} disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>Your Library</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }} />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(profile)" disablePopToTop disableScrollToTop>
      <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
    </NativeTabs.Trigger>
    {track && path !== '/import' && <NativeTabs.BottomAccessory><MiniPlayer embedded /></NativeTabs.BottomAccessory>}
  </NativeTabs>;
}
