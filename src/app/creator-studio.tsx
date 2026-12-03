import { meetsImportMinimum, withCreatorPolicy } from '../../supabase/functions/_shared/catalog.mjs';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { SongCover } from '../components/SongCover';
import { Sheet, MenuRow } from '../components/Sheet';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import type { Track } from '../lib/types';

export default function CreatorStudio() {
  const { colors, s } = useTheme(); const creator = useCreator(); const { refresh } = useLibrary(); const player = usePlayer();
  const { trackId } = useLocalSearchParams<{ trackId?: string }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [filter, setFilter] = useState<'pending' | 'published' | 'hidden'>('pending'); const [selected, setSelected] = useState<Track | undefined>(() => creator.account?.profile.tracks.find(t => t.id === trackId)); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const artist = creator.account?.profile;
  const change = async (status: 'published' | 'hidden' | 'pending' | 'deleted') => {
    if (!selected || busy) return; setBusy(true); setError('');
    try { await creator.manageTrack(selected.id, status); await refresh(); setSelected(undefined); setConfirmDelete(false); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const section = (t: Track) => t.publication?.status === 'published' && !meetsImportMinimum(withCreatorPolicy(t, artist?.username)) ? 'pending' : t.publication?.status || 'published';
  return <SafeAreaView style={s.screen}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 20, paddingBottom: 48 }]}>
    <View style={[s.row, { gap: 8 }]}><IconButton name="chevron-back" label="Back from creator studio" onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 24 }]}>Manage songs</Text></View>
    {!artist ? <Message>Sign in with a creator access code to manage your songs.</Message> : <>
      <Text style={s.body}>{artist.sync?.enabled ? `Automatic checks are on. ${artist.sync.mode === 'auto_songs' ? 'Eligible Reels of at least 20 seconds publish automatically.' : 'New Reels wait for approval.'}` : 'Automatic checks are off.'}</Text>
      {!!artist.sync?.lastCheckedAt && <Text style={s.body}>Last checked {new Date(artist.sync.lastCheckedAt).toLocaleString()}</Text>}
      {artist.sync?.state === 'needs_attention' && <Message error>{artist.sync.message || 'The import service needs attention.'}</Message>}
      <View style={[s.row, { gap: 8 }]}>{(['pending', 'published', 'hidden'] as const).map(key => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Show ${key} songs`} onPress={() => setFilter(key)} style={{ padding: 12, borderRadius: 20, backgroundColor: key === filter ? colors.elevated : colors.card }}><Text style={{ color: colors.text }}>{key === 'pending' ? 'Review' : key === 'published' ? 'Published' : 'Hidden'}</Text></Pressable>)}</View>
      {!!error && <Message error>{error}</Message>}
      {!artist.tracks.some(t => section(t) === filter) && <Text style={s.body}>No songs in this section.</Text>}
      {artist.tracks.filter(t => section(t) === filter).map(track => <View key={track.id} style={[s.row, { gap: 12 }]}><Pressable accessibilityRole="button" accessibilityLabel={`Preview ${track.title}`} onPress={() => { const preview = artist.tracks.filter(t => t.publication?.status !== 'deleted'); player.play({ ...artist, tracks: preview }, preview.findIndex(t => t.id === track.id)); }} style={[s.row, { gap: 12, flex: 1 }]}><SongCover track={track} size={48} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: player.track?.id === track.id ? colors.accent : colors.text, fontSize: 16 }}>{track.title}</Text><Text numberOfLines={2} style={[s.body, { fontSize: 12 }]}>{!meetsImportMinimum(withCreatorPolicy(track, artist.username)) ? 'Does not meet this profile’s duration or engagement requirements' : track.publication?.reason || 'Published song'}</Text></View><Icon name="play" size={16} /></Pressable><IconButton name="ellipsis-horizontal" label={`Manage ${track.title}`} onPress={() => { setConfirmDelete(false); setSelected(track); }} /></View>)}
      <Button title="Refresh status" secondary onPress={() => void creator.refresh().catch(e => setError(e.message))} />
    </>}
  </ScrollView><Sheet visible={!!selected} title={selected?.title || 'Song'} onClose={() => { if (!busy) { setSelected(undefined); setConfirmDelete(false); } }}><Text style={[s.body, { marginBottom: 12 }]}>{confirmDelete ? 'Delete this song from Coverlane and your public playlists? Automatic imports will not bring it back. Your original video stays unchanged.' : (artist?.username === '_bloodydrums_' ? 'Publish videos with at least 20 seconds of audio.' : 'Publish videos with at least 1,000 verified likes and 20 seconds of audio.')}</Text>{busy ? <Text style={s.body}>Saving…</Text> : confirmDelete ? <MenuRow title="Delete from Coverlane" icon="trash-outline" onPress={() => void change('deleted')} /> : <>{selected && meetsImportMinimum(withCreatorPolicy(selected, artist?.username)) && <MenuRow title="Approve and publish song" icon="checkmark-circle-outline" onPress={() => void change('published')} />}<MenuRow title="Hide from my profile" icon="eye-off-outline" onPress={() => void change('hidden')} /><MenuRow title="Delete song" icon="trash-outline" onPress={() => setConfirmDelete(true)} /></>}{!!error && <Message error>{error}</Message>}</Sheet></SafeAreaView>;
}
