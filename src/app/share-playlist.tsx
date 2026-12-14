import { useI18n } from '../lib/i18n';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { PlaylistShareSheet } from '../components/PlaylistShareSheet';
import { Button, useTheme } from '../components/ui';
import { useLibrary } from '../lib/library';
import { useCollections } from '../lib/collections';
import { usePreferences } from '../lib/preferences';
import { collectionPlaylistShareData, creatorPlaylistShareData, creatorPlaylistShareLink } from '../lib/playlist-share';

export default function SharePlaylistScreen() {
  const { t } = useI18n();
  const { username, curatedId, collectionId } = useLocalSearchParams<{ username?: string; curatedId?: string; collectionId?: string }>();
  const { library, loading } = useLibrary();
  const collections = useCollections();
  const { preferences } = usePreferences();
  const { s } = useTheme();
  const collection = collections.playlists.find(p => p.id === collectionId && p.system !== 'liked');
  // Share the same published catalog as the playlist screen. An owner's
  // editing profile can also contain hidden and pending songs.
  const artist = library.playlists.find(p => p.username === username);
  const data = collectionId
    ? collection && collectionPlaylistShareData(collection, collections.resolve(collection), library.playlists, preferences.name)
    : artist && creatorPlaylistShareData(artist, curatedId);
  if (!data) return <View style={[s.screen, { justifyContent: 'center', padding: 24, gap: 20 }]}><Text style={s.body}>{t(loading ? 'Loading playlist…' : 'This playlist is no longer available to share.')}</Text><Button title={t("Go back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/library')} /></View>;
  return <PlaylistShareSheet key={collectionId || `${username}/${curatedId || ''}`} data={data} getUrl={async () => {
    // The server verifies ownership and issues/reuses a revocable public link.
    // Merely opening the preview never enables sharing for a private playlist.
    if (collection) {
      const url = await collections.share(collection.id);
      if (!url) throw new Error('Unable to create a playlist link. Please try again.');
      return url;
    }
    return creatorPlaylistShareLink(artist!.username, curatedId);
  }} />;
}
