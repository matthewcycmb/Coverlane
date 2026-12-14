import { useI18n } from '../lib/i18n';
import { SongCover } from '../components/SongCover';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, IconButton, useTheme } from '../components/ui';
import { GlassSurface } from '../components/Glass';
import { useCollections, trackKey } from '../lib/collections';
import { usePlaylistRecommendations } from '../lib/usePlaylistRecommendations';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';

export default function AddSongs() {
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const collections = useCollections(); const player = usePlayer();
  const { preferences } = usePreferences();
  const [query, setQuery] = useState(''); const [recent, setRecent] = useState(false);
  const collection = collections.playlists.find(p => p.id === id);
  const { recommendations, songs: catalog } = usePlaylistRecommendations(collection, 40);
  const search = query.trim().toLowerCase();
  const songs = !search && !recent ? recommendations : catalog.filter(({ artist, track }) => `${track.title} ${artist.name} ${artist.username}`.toLowerCase().includes(search) && (!recent || preferences.history.some(h => h.username === artist.username && h.trackId === track.id)));
  return <SafeAreaView style={s.screen} edges={['top', 'bottom']}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[s.row, s.content, { justifyContent: 'space-between', paddingVertical: 12 }]}><IconButton name="chevron-down" label={t("Close add songs")} onPress={() => router.back()} /><Text style={{ color: colors.text, fontWeight: '700' }}>{t("Add to Playlist")}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Done adding songs")} onPress={() => router.back()} style={{ padding: 10 }}><Text style={{ color: colors.text, fontWeight: '700' }}>{t("Done")}</Text></Pressable></View>
    <View style={[s.row, s.content, { gap: 8, paddingBottom: 16 }]}><Button title={t("Songs")} secondary={recent} onPress={() => setRecent(false)} style={{ minHeight: 32, paddingHorizontal: 16 }} /><Button title={t("Recently played")} secondary={!recent} onPress={() => setRecent(true)} style={{ minHeight: 32, paddingHorizontal: 16 }} /></View>
    <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} data={songs} keyExtractor={item => trackKey(item.ref)} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.content} renderItem={({ item }) => {
      const added = collection?.tracks.some(t => trackKey(t) === trackKey(item.ref));
      return <View testID="add-song-result" style={[s.row, { gap: 12, paddingVertical: 8 }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Preview {title}", { title: item.track.title })} onPress={() => player.play(item.artist, item.artist.tracks.findIndex(t => t.id === item.track.id))}><SongCover track={item.track} size={48} /></Pressable><View style={{ flex: 1, gap: 3 }}><Text numberOfLines={1} style={{ color: colors.text, fontSize: 16 }}>{item.track.title}</Text><Text testID="add-song-artist" numberOfLines={1} style={s.body}>{item.artist.name}</Text></View><IconButton name={added ? 'checkmark-circle' : 'add-circle-outline'} label={t(added ? 'Remove {title}' : 'Add {title}', { title: item.track.title })} color={added ? colors.accent : colors.muted} glass={false} onPress={() => { if (added) collections.removeTrack(id, item.ref); else collections.addTrack(id, item.ref); }} /></View>;
    }} ListHeaderComponent={!search && !recent ? <Text style={{ color: colors.text, fontWeight: '700', fontSize: 18, marginBottom: 12 }}>{t("Recommended songs")}</Text> : undefined} ListEmptyComponent={<Text style={[s.body, { padding: 20 }]}>{t(query ? 'No matching songs.' : recent ? 'Play a song to find it here.' : 'Search for more songs to add.')}</Text>} />
    <View style={{ padding: 16 }}><GlassSurface interactive={false} style={[s.row, { borderRadius: 26, paddingHorizontal: 14, gap: 8 }]}><Icon name="search" size={21} /><TextInput accessibilityLabel={t("Search songs to add")} placeholder={t("What would you like to add?")} placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoFocus={false} autoCorrect={false} style={{ flex: 1, height: 48, color: colors.text, fontSize: 15 }} /></GlassSurface></View>
  </KeyboardAvoidingView></SafeAreaView>;
}
