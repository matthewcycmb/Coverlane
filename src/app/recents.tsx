import { useI18n } from '../lib/i18n';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Artwork, IconButton, useTheme } from '../components/ui';
import { MiniPlayer } from '../components/MiniPlayer';
import { usePreferences } from '../lib/preferences';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { currentEntryArtwork } from '../lib/catalog';

export default function RecentsScreen() {
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const { preferences } = usePreferences();
  const { library } = useLibrary();
  const player = usePlayer();
  const insets = useSafeAreaInsets();
  return <SafeAreaView style={[s.screen, { paddingTop: ISLAND_DOCK_HEIGHT }]} edges={['top']}>
    <View style={[s.content, s.row, { gap: 14, paddingBottom: 16 }]}><IconButton name="chevron-back" label={t("Back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /><Text style={{ color: colors.text, fontSize: 24, fontWeight: '700' }}>{t("Recents")}</Text></View>
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.content, { paddingBottom: 160 }]}>
      {!preferences.history.length && <Text style={s.body}>{t("Play a song and it will appear here.")}</Text>}
      {preferences.history.map(entry => <Pressable accessibilityRole="button" accessibilityLabel={t("Play recent {title}", { title: entry.title })} key={entry.key} onPress={() => { const p = library.playlists.find(p => p.username === entry.username); const index = p?.tracks.findIndex(t => t.id === entry.trackId) ?? -1; if (p && index >= 0) player.play(p, index); }} style={[s.row, { gap: 12, paddingVertical: 9 }]}><Artwork file={currentEntryArtwork(library.playlists, entry)} size={52} /><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ color: player.track?.id === entry.trackId ? colors.accent : colors.text, fontSize: 16 }}>{entry.title}</Text><Text numberOfLines={1} style={s.body}>{entry.subtitle}</Text></View></Pressable>)}
    </ScrollView>
    <MiniPlayer bottom={insets.bottom + 8} />
  </SafeAreaView>;
}
