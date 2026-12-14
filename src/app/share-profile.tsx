import { useI18n } from '../lib/i18n';
import { useLocalSearchParams, router } from 'expo-router';
import { Text, View } from 'react-native';
import { StoryShareSheet } from '../components/StoryShareSheet';
import { Button, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';

export default function ShareProfileScreen() {
  const { t } = useI18n();
  const { username } = useLocalSearchParams<{ username: string }>();
  const { library, loading } = useLibrary();
  const { account } = useCreator();
  const { s } = useTheme();
  const artist = account?.profile.username === username ? account.profile : library.playlists.find(p => p.username === username);
  if (!artist) return <View style={[s.screen, { justifyContent: 'center', padding: 24, gap: 20 }]}><Text style={s.body}>{t(loading ? 'Loading profile…' : 'This profile is no longer available to share.')}</Text><Button title={t("Go back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /></View>;
  return <StoryShareSheet key={artist.username} artist={artist} />;
}
