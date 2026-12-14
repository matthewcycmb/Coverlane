import { useI18n } from '../lib/i18n';
import { useLocalSearchParams, router } from 'expo-router';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { SongShareSheet } from '../components/SongShareSheet';
import { Button, useTheme } from '../components/ui';
import { Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Playlist } from '../lib/types';

export default function ShareSongScreen() {
  const { t } = useI18n();
  const { username, trackId } = useLocalSearchParams<{ username: string; trackId: string }>();
  const { library } = useLibrary();
  const player = usePlayer();
  const [outcome, setOutcome] = useState<{ key: string; artist?: Playlist; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${username}/${trackId}/${attempt}`;
  const cached = library.playlists.find(p => p.username === username && p.tracks.some(t => t.id === trackId)) ?? (player.artist?.username === username && player.artist.tracks.some(t => t.id === trackId) ? player.artist : undefined);
  useEffect(() => {
    if (cached || !username || !trackId) return;
    let alive = true;
    void api.playlist(username).then(result => { if (alive) setOutcome({ key, artist: result }); }).catch(() => { if (alive) setOutcome({ key, failed: true }); });
    return () => { alive = false; };
  }, [cached, username, trackId, key]);
  const current = outcome?.key === key ? outcome : undefined;
  const fetching = !!username && !!trackId && !current && !cached;
  const failed = current?.failed;
  const artist = cached ?? current?.artist;
  const track = artist?.tracks.find(t => t.id === trackId) ?? (player.track?.id === trackId && player.artist?.username === username ? player.track : undefined);
  const { s } = useTheme();
  if ((!artist || !track) && fetching) return <View style={[s.screen, { justifyContent: 'center', padding: 24 }]}><Text style={s.body}>Opening your cover…</Text></View>;
  if ((!artist || !track) && failed) return <View style={[s.screen, { justifyContent: 'center', padding: 24, gap: 20 }]}><Text style={s.body}>Could not load this cover. Check your connection and try again.</Text><Button title="Try again" onPress={() => setAttempt(n => n+1)} /><Button title="Go back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /></View>;
  if (!artist || !track) return <View style={[s.screen, { justifyContent: 'center', padding: 24, gap: 20 }]}><Text style={s.body}>{t("This song is no longer available to share.")}</Text><Button title={t("Go back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /></View>;
  return <SongShareSheet key={`${username}/${trackId}`} track={track} artist={artist} />;
}
