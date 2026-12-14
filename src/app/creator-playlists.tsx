import { useI18n } from '../lib/i18n';
import { publicTrack, withCreatorPolicy } from '../../supabase/functions/_shared/catalog.mjs';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Artwork, Button, IconButton, Message, useTheme } from '../components/ui';
import { Sheet, MenuRow } from '../components/Sheet';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';
import type { CreatorPlaylist } from '../lib/types';

export default function CreatorPlaylists() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme(); const creator = useCreator(); const { refresh } = useLibrary();
  const [editing, setEditing] = useState<CreatorPlaylist | 'new'>();
  const [name, setName] = useState(''); const [ids, setIds] = useState<string[]>([]);
  const [query, setQuery] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<CreatorPlaylist>();
  const artist = creator.account?.profile;
  const tracks = artist?.tracks.filter(t => publicTrack(withCreatorPolicy(t, artist.username))) || [];
  const edit = (playlist?: CreatorPlaylist) => {
    setName(playlist?.name || ''); setIds(playlist?.trackIds.filter(id => tracks.some(t => t.id === id)) || []);
    setQuery(''); setError(''); setEditing(playlist || 'new');
  };
  const save = async (remove = false) => {
    if (busy) return; setBusy(true); setError('');
    try {
      await creator.savePlaylist(remove ? { id: deleting!.id, remove: true } : { id: editing && editing !== 'new' ? editing.id : undefined, name, trackIds: ids });
      await refresh(); setEditing(undefined); setDeleting(undefined);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const move = (index: number, direction: number) => setIds(current => {
    const result = [...current]; const next = index + direction;
    if (next >= 0 && next < result.length) [result[index], result[next]] = [result[next], result[index]];
    return result;
  });
  return <SafeAreaView style={s.screen}><ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { gap: 18, paddingBottom: 50 }]}>
    <View style={[s.navigationRow, { gap: 10 }]}><IconButton name="chevron-back" label={t("Back from creator playlists")} disabled={busy} onPress={() => editing ? setEditing(undefined) : router.back()} /><Text style={[s.heading, { fontSize: 24 }]}>{t(editing ? 'Edit playlist' : 'Profile playlists')}</Text></View>
    {!artist ? <Message>{t("Sign in to your creator account to manage profile playlists.")}</Message> : editing ? <>
      <Text style={s.body}>{t("This playlist appears publicly on your creator profile.")}</Text>
      <TextInput accessibilityLabel={t("Creator playlist name")} placeholder={t("Playlist name")} placeholderTextColor={colors.muted} value={name} onChangeText={setName} maxLength={100} style={s.input} />
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{t('Songs · {count}', { count: ids.length })}</Text>
      {ids.map((id, index) => { const track = tracks.find(t => t.id === id); return track && <View key={id} style={[s.row, { gap: 8 }]}><Artwork file={track.artwork} size={42} /><Text style={{ flex: 1, color: colors.text }} numberOfLines={1}>{track.title}</Text><IconButton name="arrow-up" size={18} glass={false} label={t('Move {title} up', { title: track.title })} disabled={index === 0 || busy} onPress={() => move(index, -1)} /><IconButton name="arrow-down" size={18} glass={false} label={t('Move {title} down', { title: track.title })} disabled={index === ids.length - 1 || busy} onPress={() => move(index, 1)} /><IconButton name="remove-circle-outline" glass={false} label={t('Remove {title} from profile playlist', { title: track.title })} disabled={busy} onPress={() => setIds(all => all.filter(value => value !== id))} /></View>; })}
      <TextInput accessibilityLabel={t("Find songs for creator playlist")} placeholder={t("Find your songs")} placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={s.input} />
      {tracks.filter(t => !ids.includes(t.id) && t.title.toLowerCase().includes(query.toLowerCase())).map(track => <Pressable key={track.id} accessibilityRole="button" accessibilityLabel={t('Add {title} to profile playlist', { title: track.title })} disabled={busy} onPress={() => setIds(all => [...all, track.id])} style={[s.row, { gap: 12, paddingVertical: 6 }]}><Artwork file={track.artwork} size={44} /><Text style={{ flex: 1, color: colors.text }} numberOfLines={2}>{track.title}</Text><Text style={{ color: colors.accent, fontSize: 26 }}>+</Text></Pressable>)}
      {!tracks.length && <Text style={s.body}>{t("Published songs meeting your profile’s import rules will be available here.")}</Text>}
      {!!error && <Message error>{error}</Message>}
      <Button title={t(busy ? 'Saving…' : 'Save profile playlist')} onPress={() => void save()} disabled={busy || !name.trim()} />
    </> : <>
      <Text style={s.body}>{t("Group your songs by style, mood, or release. Everyone can find these playlists on your profile.")}</Text>
      <Button title={t("Create profile playlist")} icon="add" onPress={() => edit()} />
      {(artist.creatorPlaylists || []).map(playlist => <View key={playlist.id} style={[s.row, { gap: 12 }]}><Pressable accessibilityRole="button" accessibilityLabel={t('Edit profile playlist {name}', { name: playlist.name })} onPress={() => edit(playlist)} style={[s.row, { gap: 12, flex: 1 }]}><Artwork file={tracks.find(t => t.id === playlist.trackIds[0])?.artwork} size={54} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 17 }}>{playlist.name}</Text><Text style={s.body}>{t('{count} songs', { count: playlist.trackIds.filter(id => tracks.some(t => t.id === id)).length })}</Text></View></Pressable><IconButton name="trash-outline" label={t('Delete profile playlist {name}', { name: playlist.name })} glass={false} onPress={() => { setError(''); setDeleting(playlist); }} /></View>)}
    </>}
  </ScrollView><Sheet visible={!!deleting} title={t("Delete playlist?")} onClose={() => !busy && setDeleting(undefined)}><Text style={[s.body, { marginBottom: 18 }]}>{t('Remove “{name}” from your profile? The songs will stay in your catalog.', { name: deleting?.name || '' })}</Text><MenuRow title={t(busy ? 'Deleting…' : 'Delete profile playlist')} icon="trash-outline" onPress={() => !busy && void save(true)} />{!!error && <Message error>{error}</Message>}</Sheet></SafeAreaView>;
}
