import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName, useTheme, useThemeStyles, type ThemeColors } from './ui';
import type { ComponentProps } from 'react';

export const BOTTOM_NAV_CONTENT_HEIGHT = 56;
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
const icons: Record<string, [IconName, IconName]> = { '(home)': ['home-outline', 'home'], '(search)': ['search-outline', 'search'], '(library)': ['library-outline', 'library'], '(profile)': ['person-circle-outline', 'person-circle'] };

export function BottomNav({ state, descriptors, navigateToTab }: TabBarProps) {
  const { colors } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (path === '/import') return null;
  return <View style={[styles.wrap, { paddingBottom: Math.max(12, insets.bottom) }]}>
    <View style={styles.tabs}>{state.routes.map((route, index) => {
      const active = state.index === index;
      const label = descriptors[route.key].options.title || route.name;
      return <Pressable key={route.key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={() => {
        Keyboard.dismiss();
        if (route.name === '(home)' || route.name === '(library)') {
          const destination = route.name === '(home)' ? '/(tabs)/(home)' : '/(tabs)/(library)/library';
          const root = route.name === '(home)' ? '/' : '/library';
          if (!active) { navigateToTab(route.key); requestAnimationFrame(() => router.dismissTo(destination)); }
          else if (path !== root) router.dismissTo(destination);
          return;
        }
        if (!active) navigateToTab(route.key);
      }} style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}>
        <Icon name={icons[route.name]?.[active ? 1 : 0] || 'ellipse'} size={27} color={active ? colors.text : colors.muted} />
        <Text style={[styles.label, active && { color: colors.text }]}>{label}</Text>
      </Pressable>;
    })}</View>
  </View>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingTop: 8, backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', maxWidth: 740, alignSelf: 'center', width: '100%' },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 4, flex: 1, height: 48 },
  label: { color: colors.muted, fontSize: 11, lineHeight: 14 },
});
