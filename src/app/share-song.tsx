import { useLocalSearchParams, router } from 'expo-router';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { SongShareSheet } from '../components/SongShareSheet';
import { Button, useTheme } from '../components/ui';
import { Text, View } from 'react-native';

export default function ShareSongScreen() {
  const { username, trackId } = useLocalSearchParams<{ username: string; trackId: string }>();
  const { library } = useLibrary();
  const player = usePlayer();
  const artist = library.playlists.find(p => p.username === username) ?? (player.artist?.username === username ? player.artist : undefined);
  const track = artist?.tracks.find(t => t.id === trackId) ?? (player.track?.id === trackId && player.artist?.username === username ? player.track : undefined);
  const { s } = useTheme();
  if (!artist || !track) return <View style={[s.screen, { justifyContent: 'center', padding: 24, gap: 20 }]}><Text style={s.body}>This song is no longer available to share.</Text><Button title="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /></View>;
  return <SongShareSheet key={`${username}/${trackId}`} track={track} artist={artist} />;
}
