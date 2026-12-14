import { useI18n } from '../lib/i18n';
import { NativeTabs } from 'expo-router/native-tabs';
import { usePathname } from 'expo-router';
import { MiniPlayer } from './MiniPlayer';
import { useTheme } from '../lib/theme';
import { usePlayer } from '../lib/player';

// UIKit owns the tab bar and its Liquid Glass material, selection, and touch effects.
export default function TabLayout() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { track } = usePlayer();
  const path = usePathname();
  return <NativeTabs tintColor={colors.text} iconColor={colors.muted} minimizeBehavior="never" hidden={path === '/import'}>
    {/* Reselecting Home pops its stack with the native slide animation. Merely
        switching tabs still preserves each tab's current screen. */}
    <NativeTabs.Trigger name="(home)" disableScrollToTop disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>{t("Home")}</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(search)" disablePopToTop disableScrollToTop disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>{t("Search")}</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf="magnifyingglass" />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(library)" disablePopToTop disableScrollToTop disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.bg }}>
      <NativeTabs.Trigger.Label>{t("Your Library")}</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }} />
    </NativeTabs.Trigger>
    <NativeTabs.Trigger name="(profile)" disablePopToTop disableScrollToTop>
      <NativeTabs.Trigger.Label>{t("Profile")}</NativeTabs.Trigger.Label>
      <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
    </NativeTabs.Trigger>
    {track && path !== '/import' && <NativeTabs.BottomAccessory><MiniPlayer embedded /></NativeTabs.BottomAccessory>}
  </NativeTabs>;
}
