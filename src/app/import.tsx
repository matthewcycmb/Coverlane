import { useI18n } from '../lib/i18n';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Button, IconButton, useTheme } from '../components/ui';
export default function ImportScreen() {
  const { t } = useI18n();
  const { s } = useTheme();
  return <SafeAreaView style={s.screen}><View style={[s.content, { gap: 24 }]}><IconButton name="chevron-back" label={t("Back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/library')} /><Text style={s.heading}>{t("Creator catalog")}</Text><Text style={s.body}>{t("Coverlane prepares and updates creator playlists. Your Library shows the songs available to listen to.")}</Text><Button title={t("Your Library")} onPress={() => router.dismissTo('/(tabs)/(library)/library')} /></View></SafeAreaView>;
}
