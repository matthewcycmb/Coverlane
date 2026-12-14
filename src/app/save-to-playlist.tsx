import { useI18n } from '../lib/i18n';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { useRef, useState } from 'react';
import { FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Button, Icon, useTheme } from '../components/ui';
import { GlassSurface } from '../components/Glass';
import { useCollections, trackKey } from '../lib/collections';

export default function SaveToPlaylist() {
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const { username, trackId, quick } = useLocalSearchParams<{ username: string; trackId: string; quick?: string }>();
  const collections = useCollections();
  const [query, setQuery] = useState('');
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const ref = { username, trackId };
  const selected = (id: string) => changes[id] ?? !!collections.playlists.find(p => p.id === id)?.tracks.some(t => trackKey(t) === trackKey(ref));
  const dismissed = useRef(false);
  const done = () => { if (dismissed.current) return; dismissed.current = true; for (const [id, checked] of Object.entries(changes)) { if (checked) collections.addTrack(id, ref); else collections.removeTrack(id, ref); } router.back(); };
  return <GlassSurface interactive={false} style={{ flex: 1 }}><SafeAreaView style={[s.screen, { backgroundColor: 'transparent' }]} edges={quick ? ['bottom'] : ['top', 'bottom']} onAccessibilityEscape={done}>
    <Stack.Screen options={{ sheetAllowedDetents: quick ? [0.34, 0.85] : [0.85, 1], sheetInitialDetentIndex: 0, contentStyle: { backgroundColor: 'transparent' } }} />
    {!quick && <View style={[s.row, s.content, { justifyContent: 'space-between', minHeight: 52 }]}><Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={{ color: colors.text }}>{t("Cancel")}</Text></Pressable><Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t("Save in")}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Save playlist selections")} onPress={done}><Text style={{ color: colors.text, fontWeight: '700' }}>{t("Done")}</Text></Pressable></View>}
    <View style={[s.content, { gap: 16, paddingTop: quick ? 30 : 16, paddingBottom: 16 }]}><View style={[s.row, { justifyContent: 'space-between' }]}><Text style={[s.heading, { fontSize: quick ? 16 : 24, letterSpacing: quick ? 0 : -1 }]}>{t(quick ? 'Saved in' : 'Add to playlist')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("New playlist")} onPress={() => router.push({ pathname: '/new-playlist', params: { username, trackId } })}><Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{t("New playlist")}</Text></Pressable></View>{!quick && <GlassSurface interactive={false} style={[s.row, { borderRadius: 24, paddingHorizontal: 14, gap: 8 }]}><Icon name="search" size={19} /><TextInput accessibilityLabel={t("Find playlist")} placeholder={t("Find playlist")} placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={{ flex: 1, color: colors.text, height: 44 }} /></GlassSurface>}</View>
    <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} data={collections.playlists.filter(p => (p.system === 'liked' ? t('Liked Songs') : p.name).toLowerCase().includes(query.toLowerCase()))} keyExtractor={p => p.id} contentContainerStyle={[s.content, { paddingBottom: 90 }]} renderItem={({ item }) => <Pressable accessibilityRole="checkbox" accessibilityLabel={t("Save in {name}", { name: item.system === 'liked' ? t('Liked Songs') : item.name })} aria-checked={selected(item.id)} onPress={() => { if (quick) { if (selected(item.id)) collections.removeTrack(item.id, ref); else collections.addTrack(item.id, ref); } else setChanges(c => ({ ...c, [item.id]: !selected(item.id) })); }} style={[s.row, { gap: 12, paddingVertical: 8 }]}><CollectionArtwork collection={item} fallback={collections.resolve(item).tracks[0]?.artwork} size={54} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 17 }}>{item.system === 'liked' ? t('Liked Songs') : item.name}</Text><Text style={s.body}>{item.tracks.length ? t(item.tracks.length === 1 ? '{count} song' : '{count} songs', { count: item.tracks.length }) : t('Empty')}</Text></View><Icon name={selected(item.id) ? 'checkmark-circle' : 'add-circle-outline'} color={selected(item.id) ? colors.accent : colors.muted} size={26} /></Pressable>} ListEmptyComponent={<Text style={[s.body, { paddingVertical: 24 }]}>{t(query ? 'No matching playlists.' : 'Create your first playlist to save this song.')}</Text>} />
    {!quick && <View style={{ alignItems: 'center', padding: 16 }}><Button title={t("Done")} onPress={done} /></View>}
    {quick && Platform.OS !== 'ios' && <Pressable accessibilityRole="button" accessibilityLabel={t("Save playlist selections")} onPress={done} style={{ alignSelf: 'center', padding: 16 }}><Text style={{ color: colors.text, fontWeight: '600' }}>{t("Done")}</Text></Pressable>}
  </SafeAreaView></GlassSurface>;
}
