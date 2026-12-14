import { useI18n } from '../lib/i18n';
import { useMotionValue, nativeAnimation } from '../lib/motion';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Keyboard, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreferences } from '../lib/preferences';
import { useActiveProfile } from '../lib/active-profile';
import { GlassSurface } from './Glass';
import { Icon, type IconName, useTheme, useThemeStyles, type ThemeColors } from './ui';

export function ProfileButton() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const { setDrawerOpen } = usePreferences();
  const profile = useActiveProfile();
  return <Pressable accessibilityRole="button" accessibilityLabel={t("Open profile menu")} accessibilityValue={{ text: profile.ready ? profile.name : t("Opening your profile…") }} onPress={() => { Keyboard.dismiss(); setDrawerOpen(true); }} pointerEvents="box-only" hitSlop={4} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><GlassSurface tint={colors.accent} style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{profile.avatar ? <Image testID="active-profile-avatar" source={{ uri: profile.avatar }} style={{ width: 36, height: 36 }} /> : <Text style={styles.initial}>{profile.ready ? profile.name.charAt(0).toUpperCase() : '…'}</Text>}</GlassSurface></Pressable>;
}
const items: { label: string; icon: IconName; route: Href }[] = [
  { label: 'Listening stats', icon: 'stats-chart-outline', route: '/profile' },
  { label: 'Recents', icon: 'time-outline', route: '/recents' },
  { label: 'Creator accounts', icon: 'people-outline', route: '/creator-accounts' },
  { label: 'Import a creator', icon: 'add-circle-outline', route: '/import' },
  { label: 'Settings and privacy', icon: 'settings-outline', route: '/settings' },
];
export function ProfileMenu() {
  const { t } = useI18n();
  const styles = useThemeStyles(makeStyles);
  const { drawerOpen, setDrawerOpen, reduceMotion } = usePreferences();
  const profile = useActiveProfile();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pending = useRef<Href | null>(null);
  const dismissed = () => { const route = pending.current; pending.current = null; if (route) router.navigate(route); };
  const panelWidth = Math.min(width * 0.9, 420);
  const progress = useMotionValue(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (drawerOpen) {
      // Keep the modal mounted through its closing animation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisible(true);
    }
    Animated.timing(progress, { toValue: drawerOpen ? 1 : 0, duration: reduceMotion ? 0 : 240, useNativeDriver: nativeAnimation }).start(({ finished }) => { if (finished && !drawerOpen) { setVisible(false); if (Platform.OS === 'android') { const route = pending.current; pending.current = null; if (route) router.navigate(route); } } });
  }, [drawerOpen, progress, reduceMotion]);
  const go = (route: Href) => { pending.current = route; setDrawerOpen(false); };
  return <Modal visible={visible} transparent animationType="none" onDismiss={dismissed} onRequestClose={() => setDrawerOpen(false)}>
    <View style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0009', opacity: progress }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Close profile menu")} onPress={() => setDrawerOpen(false)} style={{ flex: 1 }} /></Animated.View>
      <Animated.View testID="profile-menu" accessibilityViewIsModal style={[styles.drawer, { width: panelWidth, paddingTop: insets.top + 20, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-panelWidth, 0] }) }] }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("View profile")} accessibilityValue={{ text: profile.ready ? [profile.name, profile.username && `@${profile.username}`].filter(Boolean).join(", ") : t("Opening your profile…") }} onPress={() => go('/profile')} style={styles.profile}>
          <View style={[styles.avatar, { width: 52, height: 52, borderRadius: 26, overflow: 'hidden' }]}>{profile.avatar ? <Image testID="profile-menu-avatar" source={{ uri: profile.avatar }} style={{ width: 52, height: 52 }} /> : <Text style={[styles.initial, { fontSize: 32, fontWeight: '600' }]}>{profile.ready ? profile.name.charAt(0).toUpperCase() : '…'}</Text>}</View>
          <View style={{ flex: 1, gap: 5 }}><Text numberOfLines={1} style={styles.name}>{profile.ready ? profile.name : t('Opening your profile…')}</Text>{profile.username && <Text numberOfLines={1} style={styles.secondary}>@{profile.username}</Text>}<Text style={styles.secondary}>{t("View profile")}</Text></View>
        </Pressable>
        {items.map(item => <Pressable accessibilityRole="button" accessibilityLabel={t(item.label)} key={item.label} onPress={() => go(item.route)} style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}><Icon name={item.icon} size={28} /><Text style={styles.label}>{t(item.label)}</Text></Pressable>)}
      </Animated.View>
    </View>
  </Modal>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  initial: { color: colors.onAccent, fontSize: 20 }, drawer: { height: '100%', backgroundColor: colors.bg, paddingHorizontal: 8 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.card, borderRadius: 12, marginBottom: 16 },
  name: { color: colors.text, fontSize: 21, fontWeight: '700' }, secondary: { color: colors.muted, fontSize: 15 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingHorizontal: 12, minHeight: 66 }, label: { fontSize: 18, color: colors.text },
});
