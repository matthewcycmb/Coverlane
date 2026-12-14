import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { supabase } from '../../lib/auth-client';
import { useLibrary } from '../../lib/library';
import { usePlayer } from '../../lib/player';
import { useI18n } from '../../lib/i18n';
import { Artwork, Button, IconButton, useTheme } from '../../components/ui';
import { SongCover } from '../../components/SongCover';
import { parseContentLink } from '../../../website/shared/content-links';
import type { Playlist } from '../../lib/types';

type Snapshot = { name: string; owner: string; track_ids: string[]; cover_path?: string | null; cover_art?: { color: string; symbol: string; title: string } | null };
export default function SharedPlaylist() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const { library, loading: catalogLoading } = useLibrary();
  const player = usePlayer();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true); setFailed(false); setSnapshot(null); setCover(null);
      try {
        if (!parseContentLink(`https://coverlane.app/shared/${token}`)) return;
        const { data, error } = await supabase.rpc('cl_shared_playlist', { token });
        if (error) throw error;
        if (!active || !data || typeof data.name !== 'string' || !Array.isArray(data.track_ids)) return;
        setSnapshot(data);
        if (data.cover_path) {
          const result = await supabase.storage.from('coverlane-listeners').createSignedUrl(data.cover_path, 3600);
          if (active) setCover(result.data?.signedUrl || null);
        }
      } catch { if (active) setFailed(true); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [token, attempt]);
  const playlist = useMemo<Playlist | null>(() => snapshot ? ({
    username: `shared:${token}`, name: snapshot.name, avatar: cover, createdAt: '', updatedAt: '',
    tracks: snapshot.track_ids.flatMap(key => {
      if (typeof key !== 'string') return [];
      const split = key.indexOf('/');
      const username = key.slice(0, split), id = key.slice(split + 1);
      const track = library.playlists.find(artist => artist.username === username)?.tracks.find(song => song.id === id);
      return track && (!track.publication || track.publication.status === 'published') ? [{ ...track, creatorUsername: username }] : [];
    }),
  }) : null, [snapshot, token, cover, library.playlists]);
  const waiting = loading || catalogLoading;
  const art = snapshot?.cover_art;
  const symbols: Record<string, string> = { 'musical-notes': '♫', heart: '♥', moon: '☾', sparkles: '✦', headset: '♫' };
  return <SafeAreaView style={s.screen}><FlatList testID="shared-playlist" data={playlist?.tracks || []} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5} keyExtractor={track => `${track.creatorUsername}/${track.id}`} contentContainerStyle={[s.content, { paddingBottom: 100 }]} ListHeaderComponent={<View style={{ gap: 18, paddingBottom: 24 }}>
    <IconButton name="chevron-back" label={t('Back from playlist')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
    {playlist ? <>
      <View style={{ alignItems: 'center' }}>{art && /^#[\da-f]{6}$/i.test(art.color) ? <View style={{ width: 210, height: 210, backgroundColor: art.color, borderRadius: 10, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 20 }}><Text style={{ fontSize: 66, color: '#fff' }}>{symbols[art.symbol] || '♫'}</Text><Text numberOfLines={2} style={{ color: '#fff', fontWeight: '700', fontSize: 22 }}>{art.title}</Text></View> : cover ? <Image source={{ uri: cover }} style={{ width: 210, height: 210, borderRadius: 10 }} contentFit="cover" cachePolicy="memory-disk" /> : <Artwork file={playlist.tracks[0]?.artwork} size={210} />}</View>
      <Text style={s.heading}>{playlist.name}</Text><Text style={s.body}>{snapshot?.owner} · {t('{count} songs', { count: playlist.tracks.length })}</Text>
      <Button title={t(player.context?.username === playlist.username && player.playbackRequested ? 'Pause' : 'Play')} icon="play" disabled={!playlist.tracks.length} onPress={() => player.context?.username === playlist.username ? player.toggle() : player.play(playlist)} />
    </> : <Text accessibilityRole={failed ? 'alert' : undefined} style={s.body}>{t(waiting ? 'Loading playlist…' : failed ? 'Could not load this playlist. Please try again.' : 'This playlist is no longer shared.')}</Text>}
    {failed && <Button title={t('Try again')} onPress={() => setAttempt(value => value + 1)} />}
    {playlist && !playlist.tracks.length && !waiting && <Text style={s.body}>{t('No available songs yet')}</Text>}
  </View>} renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={t('Play {title}', { title: item.title })} onPress={() => { if (playlist) player.play(playlist, index); }} style={[s.row, { gap: 12, paddingVertical: 10 }]}><SongCover track={item} size={48} /><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ fontSize: 16, color: colors.text }}>{item.title}</Text><Text numberOfLines={1} style={s.body}>{library.playlists.find(artist => artist.username === item.creatorUsername)?.name}</Text></View></Pressable>} /></SafeAreaView>;
}
