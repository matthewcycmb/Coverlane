import { useI18n } from '../lib/i18n';
import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { BottomNav } from './BottomNav';
import { MiniPlayer } from './MiniPlayer';
import { useTheme } from './ui';

export default function TabLayout() {
  const { t } = useI18n();
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Tabs screenOptions={{ headerShown: false, animation: 'none', lazy: true, sceneStyle: { backgroundColor: colors.bg } }} tabBar={props => <BottomNav {...props} />}>
      <Tabs.Screen name="(home)" options={{ title: t('Home') }} />
      <Tabs.Screen name="(search)" options={{ title: t('Search') }} />
      <Tabs.Screen name="(library)" options={{ title: t('Your Library') }} />
      <Tabs.Screen name="(profile)" options={{ title: t('Profile') }} />
    </Tabs>
    <MiniPlayer />
  </View>;
}
