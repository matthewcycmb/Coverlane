import { useI18n } from '../lib/i18n';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { SongCover } from '../components/SongCover';
import { ArtworkScope } from '../components/ArtworkScope';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Artwork, Icon, IconButton, useTheme, useThemeStyles, type ThemeColors } from '../components/ui';
import { ProfileButton } from '../components/ProfileMenu';
import { GlassSurface } from '../components/Glass';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { artistEntry, songEntry, usePreferences, type SearchEntry } from '../lib/preferences';
import type { Playlist, Track } from '../lib/types';
import { useMotionValue } from '../lib/motion';
import { currentEntryArtwork } from '../lib/catalog';

export default function SearchScreen() {
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const { creator } = useLocalSearchParams<{ creator?: string }>();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const activation = useMotionValue(0);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { library } = useLibrary();
  const player = usePlayer();
  const { preferences, reduceMotion, rememberSearch, removeSearch, clearSearches } = usePreferences();
  useFocusEffect(useCallback(() => () => { input.current?.blur(); Keyboard.dismiss(); }, []));
  useEffect(() => {
    const animation = Animated.timing(activation, { toValue: active ? 1 : 0, duration: reduceMotion ? 0 : 260, useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [active, activation, reduceMotion]);
  const needle = query.trim().toLowerCase();
  const lists = library.playlists.filter(p => !creator || p.username === creator);
  const creators = needle ? lists.filter(p => `${p.name} ${p.username}`.toLowerCase().includes(needle)) : [];
  const songs = needle ? lists.flatMap(playlist => playlist.tracks.map((track, index) => ({ track, playlist, index }))).filter(({ track, playlist }) => `${track.title} ${playlist.name}`.toLowerCase().includes(needle)) : [];
  const playSong = (playlist: Playlist, track: Track) => {
    const index = playlist.tracks.findIndex(t => t.id === track.id);
    if (index < 0) return;
    input.current?.blur(); Keyboard.dismiss();
    rememberSearch(songEntry(playlist, track));
    player.play(playlist, index);
  };
  const openArtist = (playlist: Playlist) => {
    input.current?.blur(); Keyboard.dismiss();
    rememberSearch(artistEntry(playlist)); router.push(`/artist/${playlist.username}`);
  };
  const chooseRecent = (entry: SearchEntry) => {
    if (entry.kind === 'query') { setQuery(entry.title); rememberSearch(entry); return; }
    const playlist = library.playlists.find(p => p.username === entry.username);
    if (!playlist) return;
    if (entry.kind === 'artist') openArtist(playlist);
    else { const track = playlist.tracks.find(t => t.id === entry.trackId); if (track) playSong(playlist, track); }
  };
  const recent = preferences.recentSearches.filter(entry => entry.kind === 'query' || library.playlists.some(p => p.username === entry.username && (entry.kind === 'artist' || p.tracks.some(t => t.id === entry.trackId))));
  return <ArtworkScope><SafeAreaView style={[s.screen, { paddingTop: ISLAND_DOCK_HEIGHT }]} edges={['top']} testID="search-screen"><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <View style={[s.content, styles.header]}>
      <Animated.View pointerEvents={active ? 'none' : 'auto'} accessibilityElementsHidden={active} importantForAccessibility={active ? 'no-hide-descendants' : 'auto'} style={{ width: activation.interpolate({ inputRange: [0, 1], outputRange: [42, 0] }), opacity: activation.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), overflow: 'hidden' }}><ProfileButton /></Animated.View>
      <GlassSurface interactive={false} style={styles.field}>
        <Animated.View style={{ width: activation.interpolate({ inputRange: [0, 1], outputRange: [31, 0] }), opacity: activation.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), overflow: 'hidden' }}><Icon name="search-outline" size={22} /></Animated.View>
        <TextInput ref={input} accessibilityLabel={t("Search your music")} placeholder={creator ? t('Search @{username}', { username: creator }) : t('What do you want to listen to?')} placeholderTextColor="#b3b3b3" value={query} onChangeText={setQuery} onFocus={() => setActive(true)} autoFocus={false} autoCorrect={false} autoCapitalize="none" returnKeyType="search" clearButtonMode="never" onSubmitEditing={() => {
          if (needle) rememberSearch({ key: `query:${needle}`, kind: 'query', title: query.trim() });
          input.current?.blur(); Keyboard.dismiss();
        }} style={styles.input} />
        {!!query && <IconButton name="close-circle" label={t("Clear search")} size={18} glass={false} onPress={() => setQuery('')} style={{ width: 30, height: 36 }} />}
      </GlassSurface>
      <Animated.View pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} style={{ width: activation.interpolate({ inputRange: [0, 1], outputRange: [0, 70] }), opacity: activation, overflow: 'hidden' }}><Pressable accessibilityRole="button" accessibilityLabel={t("Cancel search")} onPress={() => { Keyboard.dismiss(); input.current?.blur(); setActive(false); setQuery(''); }} style={{ paddingLeft: 8, width: 70 }}><GlassSurface style={{ height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.text, fontSize: 14 }}>{t("Cancel")}</Text></GlassSurface></Pressable></Animated.View>
    </View>
    {!!creator && <Pressable accessibilityRole="button" accessibilityLabel={t("Search all creators")} onPress={() => router.setParams({ creator: '' })} style={[s.row, { gap: 8, paddingHorizontal: 16, paddingVertical: 8 }]}><Text style={s.body}>@{creator}</Text><Icon name="close" size={18} /></Pressable>}
    <FlatList testID="search-results" data={needle ? songs.slice(0, 100) : []} keyExtractor={({ track, playlist }) => `${playlist.username}-${track.id}`} initialNumToRender={4} maxToRenderPerBatch={4} windowSize={3} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }} contentContainerStyle={[s.content, { paddingBottom: 180, flexGrow: 1 }]} ListHeaderComponentStyle={!needle && active && !recent.length ? { flex: 1 } : undefined} ListHeaderComponent={<>
      {!needle ? !active ? null : !recent.length ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: 30, gap: 12 }}><Text style={{ color: colors.text, fontSize: 25, fontWeight: '700', textAlign: 'center' }}>{t("Play what you love")}</Text><Text style={{ color: colors.text, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 300 }}>{t("Search for artists, songs, and playlists.")}</Text></View> : <>
        <Text style={styles.heading}>{t("Recent searches")}</Text>
        {recent.map(entry => <View key={entry.key} style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Recent {title}", { title: entry.title })} onPress={() => chooseRecent(entry)} style={styles.result}>
            {entry.kind === 'query' ? <View style={styles.queryIcon}><Icon name="time-outline" size={23} /></View> : <Artwork file={currentEntryArtwork(library.playlists, entry)} size={48} style={{ borderRadius: entry.kind === 'artist' ? 24 : 4 }} />}
            <View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={styles.title}>{entry.title}</Text>{entry.kind !== 'query' && <Text numberOfLines={1} style={styles.subtitle}>{entry.kind === 'song' ? t('Song · {name}', { name: entry.subtitle || '' }) : t('Artist')}</Text>}</View>
          </Pressable>
          <IconButton name="close" label={t("Remove recent {title}", { title: entry.title })} glass={false} size={20} color={colors.muted} onPress={() => removeSearch(entry.key)} />
        </View>)}
        {recent.length ? <Pressable accessibilityRole="button" accessibilityLabel={t("Clear recent searches")} onPress={clearSearches} style={styles.clear}><Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{t("Clear recent searches")}</Text></Pressable> : <Text style={[s.body, { marginTop: 8 }]}>{t("The songs and creators you search for will appear here.")}</Text>}
      </> : <>
        {!!creators.length && <Text style={styles.heading}>{t("Artists")}</Text>}
        {creators.map(p => <Pressable accessibilityRole="button" accessibilityLabel={t("View artist {name}", { name: p.username })} key={p.username} onPress={() => openArtist(p)} style={[styles.result, { paddingVertical: 8 }]}><Artwork file={p.avatar} size={48} style={{ borderRadius: 24 }} /><View style={{ flex: 1, gap: 4 }}><Text style={styles.title}>{p.name}</Text><Text style={styles.subtitle}>{t("Artist · @{username}", { username: p.username })}</Text></View></Pressable>)}
        {!!songs.length && <Text style={styles.heading}>{t("Songs")}</Text>}
        {!songs.length && !creators.length && <Text style={[s.body, { marginTop: 24 }]}>{t("No matches for “{query}”.", { query })}</Text>}
      </>}
    </>} renderItem={({ item: { track, playlist }, index }) => <Pressable accessibilityRole="button" accessibilityLabel={t("Play search result {title}", { title: track.title })} onPress={() => playSong(playlist, track)} style={[styles.result, { flex: undefined, paddingVertical: 8 }]}><SongCover track={track} artworkPriority={index < 3 ? 'high' : 'normal'} size={48} style={{ borderRadius: 4 }} /><View style={{ flex: 1, gap: 4 }}><Text style={[styles.title, player.track?.id === track.id && { color: colors.accent }]} numberOfLines={1}>{track.title}</Text><Text numberOfLines={1} style={styles.subtitle}>{t("Song · {name}", { name: playlist.name })}</Text></View></Pressable>} />
  </KeyboardAvoidingView></SafeAreaView></ArtworkScope>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 4, paddingBottom: 12 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 24, paddingLeft: 12, paddingRight: 6 },
  input: { flex: 1, height: 44, color: colors.text, fontSize: 16, paddingVertical: 0 },
  heading: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 10, marginBottom: 12 },
  result: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }, row: { flexDirection: 'row', alignItems: 'center', minHeight: 64 },
  title: { color: colors.text, fontSize: 16, lineHeight: 21 }, subtitle: { color: colors.muted, fontSize: 13, lineHeight: 17 },
  queryIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  clear: { alignSelf: 'center', marginTop: 24, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24, borderWidth: 1, borderColor: '#666' },
});
