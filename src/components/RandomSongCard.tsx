import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { trendingTracks } from '../lib/home-feed';
import { useWarmAudio } from '../lib/audioWarmup';
import type { Playlist } from '../lib/types';
import { IconButton, Message } from './ui';
import { SongCover } from './SongCover';
import { SaveSongButton } from './SaveSongButton';
import { SeekBar } from './SeekBar';
import { usePersonalizedHome } from '../lib/usePersonalizedHome';
import { useTasteInput } from '../lib/taste';
import { regionalTracks } from '../../supabase/functions/_shared/region-preferences';
import { LoadingPlaceholder } from './LoadingPlaceholder';

export function RandomSongCard({ visible = true }: { visible?: boolean }) {
  const { library, homeSession, loading } = useLibrary(), player = usePlayer();
  const { width, height } = useWindowDimensions();
  const [offset, setOffset] = useState(0);
  const personal = usePersonalizedHome();
  const taste = useTasteInput();
  const { hidden, languages, scenes } = taste;
  const region = taste.deviceMarket?.region, language = taste.deviceMarket?.language;
  const fallback = useMemo(() => regionalTracks(trendingTracks(library.playlists, homeSession), { languages, scenes, deviceMarket: { region, language } }).filter(t => !(hidden || []).includes(`${t.creatorUsername}/${t.id}`)), [library.playlists, homeSession, hidden, languages, scenes, region, language]);
  const tracks = personal.discovery || fallback;
  const discovery = player.context?.username === 'discovery:mix';
  const track = discovery ? player.track : tracks[offset % Math.max(1, tracks.length)];
  const artist = library.playlists.find(a => a.username === track?.creatorUsername);
  const size = Math.min(Math.min(width, 740) - 64, Math.max(180, Math.min(300, Math.round(height * 0.32))));
  const mix = useMemo<Playlist>(() => ({ username: 'discovery:mix', name: 'Random songs', avatar: null, createdAt: '', updatedAt: '', tracks }), [tracks]);
  useWarmAudio(track?.audio, tracks[(offset + 1) % Math.max(1, tracks.length)]?.audio);
  if (!track || !artist) return loading ? <View style={{ marginTop: 24 }}><LoadingPlaceholder kind="home" coverSize={size} height={size + 259} /></View> : null;
  const start = () => player.play(mix, tracks.findIndex(t => t.id === track.id && t.creatorUsername === track.creatorUsername));
  const skip = (direction: number) => {
    if (discovery) { if (direction > 0) player.next(); else player.previous(); }
    else setOffset(value => (value + direction + tracks.length) % tracks.length);
  };
  return <LinearGradient testID="random-song-card" colors={['#324d74', '#141c28']} style={styles.card}>
    <View style={styles.header}><Text style={styles.eyebrow}>A new favorite is next</Text><SaveSongButton artist={artist} track={track} label="Save random song" /></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Open random song" onPress={() => { if (discovery) router.push('/player'); else start(); }} style={{ alignSelf: 'center' }}><SongCover track={track} size={size} preview={visible && !discovery} visible={visible} /></Pressable>
    <View style={styles.metadata}><Text testID="random-song-title" numberOfLines={1} style={styles.title}>{track.title}</Text><Text numberOfLines={1} style={styles.artist}>{artist.name}</Text></View>
    <SeekBar current={discovery ? player.status.currentTime : 0} duration={discovery ? player.status.duration || track.duration : track.duration} label="Random song position" onSeek={seconds => { if (discovery) player.seek(seconds); }} />
    <View style={styles.controls}>
      <IconButton glass={false} name="shuffle" label={`Shuffle random songs ${player.isShuffled(mix) ? 'on' : 'off'}`} color={player.isShuffled(mix) ? '#90B8F0' : '#fff'} onPress={() => player.toggleShuffle(mix)} />
      <IconButton name="play-skip-back" label="Previous random song" onPress={() => skip(-1)} />
      <IconButton name={discovery && player.playbackRequested ? 'pause' : 'play'} label={discovery && player.playbackRequested ? 'Pause random song' : 'Play random song'} tint="#90B8F0" color="#142033" size={28} style={{ width: 54, height: 54 }} onPress={() => discovery ? player.toggle() : start()} />
      <IconButton name="play-skip-forward" label="Next random song" onPress={() => skip(1)} />
      <IconButton glass={false} name="expand" label="Expand random song" onPress={() => { if (!discovery) start(); router.push('/player'); }} />
    </View>
    {player.error && <Message error>{player.error}</Message>}
  </LinearGradient>;
}
const styles = StyleSheet.create({
  card: { marginTop: 24, borderRadius: 24, padding: 16, gap: 12, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 32 },
  eyebrow: { color: '#d7e5fa', fontSize: 12, fontWeight: '600' },
  metadata: { height: 51, justifyContent: 'center', gap: 6 }, title: { color: '#fff', fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  artist: { color: '#c6d2df', fontSize: 12 }, controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 54 },
});
