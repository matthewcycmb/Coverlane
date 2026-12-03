import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { LoadingPlaceholder } from '../components/LoadingPlaceholder';
import { ContentReveal } from '../components/ContentReveal';
import { ArtworkScope } from '../components/ArtworkScope';
import { SongCover } from '../components/SongCover';
import { useWarmAudio } from '../lib/audioWarmup';
import { useRef, useState, type ComponentRef } from 'react';
import { Animated, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { ScrollHeaderBackground, useScrollHeader } from '../components/ScrollHeader';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Artwork, Button, Icon, IconButton, Message, useTheme, useThemeStyles, type ThemeColors } from '../components/ui';
import { SongMenu } from '../components/SongMenu';
import { Sheet, MenuRow, useMenuAction } from '../components/Sheet';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { totalTime } from '../lib/api';
import { isImporting, type Track } from '../lib/types';
import { comparePopularity, formatEngagement, engagementCount, usesViewRanking } from '../lib/ranking';
import { shade } from '../lib/color';
import { PlaylistSearch } from '../components/PlaylistSearch';
import { creatorSource } from '../lib/source';

export default function PlaylistScreen() {
  const { colors, s, isDark } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const { username, id: curatedId } = useLocalSearchParams<{ username: string; id?: string }>();
  const { library, loading, error } = useLibrary();
  const player = usePlayer();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const list = useRef<FlatList<Track>>(null);
  const searchInput = useRef<ComponentRef<typeof TextInput>>(null);
  const header = useScrollHeader();
  const [sort, setSort] = useState<'custom' | 'likes' | 'latest' | 'oldest' | 'title'>(curatedId ? 'custom' : 'likes');
  const [sortMenu, setSortMenu] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [trackMenu, setTrackMenu] = useState<Track>();
  const [playlistMenu, setPlaylistMenu] = useState(false);
  const menuAction = useMenuAction(() => setPlaylistMenu(false));
  const artist = library.playlists.find(p => p.username === username);
  const curated = artist?.creatorPlaylists?.find(p => p.id === curatedId);
  const playlist = artist && (!curatedId || curated) ? { ...artist, name: curated?.name || artist.playlistName || artist.name, username: curated ? `curated:${username}:${curated.id}` : username, tracks: curated ? curated.trackIds.flatMap(id => { const t = artist.tracks.find(t => t.id === id); return t ? [{ ...t, creatorUsername: username }] : []; }) : artist.tracks } : undefined;
  const job = library.jobs.find(j => j.username === username);
  useWarmAudio(playlist?.tracks[0]?.audio, playlist?.tracks[1]?.audio, playlist?.username);
  if (!playlist) return <View style={[s.screen, s.content, { paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 20, gap: 24 }]}><IconButton name="chevron-back" label="Back to library" onPress={() => router.replace('/')} />{loading ? <LoadingPlaceholder kind="playlist" /> : <Message error>{error || 'This playlist has not been imported yet.'}</Message>}</View>;
  const tracks = playlist.tracks.filter(t => t.title.toLowerCase().includes(query.toLowerCase())).sort((a, b) => sort === 'custom' ? 0 : sort === 'likes' ? comparePopularity(a, b) : sort === 'title' ? a.title.localeCompare(b.title) : sort === 'oldest' ? (a.publishedAt ?? '').localeCompare(b.publishedAt ?? '') : (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  const isThisPlaying = player.context?.username === playlist.username && player.playbackRequested;
  const start = () => player.play({ ...playlist, tracks: selecting ? tracks.filter(t => selected.includes(t.id)) : tracks });
  const tone = !isDark ? '#dce8f8' : shade(playlist.tracks[0]?.color || '#785d65', 0.8);
    return <ArtworkScope><ContentReveal playlist style={s.screen}>
    <Animated.FlatList ref={list} testID="creator-playlist" initialNumToRender={8} maxToRenderPerBatch={6} windowSize={5} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" decelerationRate="normal" showsVerticalScrollIndicator={false} data={tracks} keyExtractor={t => t.id} contentContainerStyle={{ paddingBottom: 205, maxWidth: 740, width: '100%', alignSelf: 'center' }} scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: header.scrollY } } }], { useNativeDriver: true, listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (event.nativeEvent.contentOffset.y < -30 && !showSearch) setShowSearch(true);
    } })}
      ListHeaderComponent={<>
        <LinearGradient colors={[tone, shade(tone, 0.55), colors.bg]} locations={[0, 0.55, 1]} style={{ paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 60 }}><View pointerEvents="none" style={{ position: 'absolute', top: -500, left: 0, right: 0, height: 500, backgroundColor: tone }} />
          <View style={s.content}>
            <PlaylistSearch visible={showSearch} value={query} onChange={setQuery} inputRef={searchInput} />
            <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 24 }}><Artwork file={playlist.tracks[0]?.artwork || playlist.avatar} priority="high" size={210} style={{ borderRadius: 4 }} /></View>
            <Text style={styles.heading}>{playlist.name}</Text>
            <Pressable onPress={() => router.push(`/artist/${username}`)} style={[s.row, { gap: 8, marginTop: 13 }]}><Artwork file={playlist.avatar} size={24} style={{ borderRadius: 12 }} /><Text style={styles.creator}>@{username}</Text></Pressable>
            <View style={[s.row, { gap: 6, marginTop: 17 }]}><Icon name="musical-notes-outline" size={14} color={colors.muted} /><Text style={styles.meta}>{playlist.tracks.length} tracks · {totalTime(playlist.tracks.reduce((n, t) => n + t.duration, 0))}</Text></View>
            <View style={styles.actions}><Artwork file={playlist.tracks[0]?.artwork} size={34} style={{ height: 42, borderWidth: 1, borderColor: '#aaa' }} /><IconButton name="checkmark-circle" label="Saved in your local library" size={25} color={colors.accent} onPress={() => setPlaylistMenu(true)} style={styles.smallControl} /><IconButton name="ellipsis-horizontal" label="Playlist options" onPress={() => setPlaylistMenu(true)} style={styles.smallControl} /><View style={{ flex: 1 }} /><IconButton name="shuffle" label={`Shuffle playlist ${player.isShuffled(playlist) ? 'on' : 'off'}`} color={player.isShuffled(playlist) ? colors.accent : colors.muted} size={29} onPress={() => player.toggleShuffle(playlist)} disabled={!tracks.length} /><IconButton name={isThisPlaying ? 'pause' : 'play'} label={isThisPlaying ? 'Pause' : 'Play'} size={29} color="#121a27" tint="#90B8F0" style={styles.play} onPress={() => isThisPlaying ? player.toggle() : start()} disabled={!tracks.length || selecting && !selected.length} /></View>
          </View>
        </LinearGradient>
        <View style={[s.content, { gap: 14, paddingBottom: 14, backgroundColor: colors.bg }]}>
          {error && <Message error>{error}</Message>}{player.error && <Message error>{player.error}</Message>}
          {isImporting(job) && <Pressable onPress={() => router.push({ pathname: '/import', params: { username } })}><Message>{job?.message}</Message></Pressable>}
          <View style={[s.row, { gap: 8, marginVertical: 6 }]}><Button title="Find" icon="search-outline" secondary onPress={() => { setShowSearch(true); list.current?.scrollToOffset({ offset: 0, animated: true }); setTimeout(() => searchInput.current?.focus(), 340); }} style={styles.chip} /><Button title={sort === 'custom' ? 'Custom order' : sort === 'likes' ? (username === '_bloodydrums_' ? 'Most viewed' : 'Most liked') : sort === 'latest' ? 'Latest' : sort === 'oldest' ? 'Oldest' : 'A–Z'} icon="swap-vertical" secondary onPress={() => setSortMenu(true)} style={styles.chip} /><Button title={selecting ? `${selected.length} selected` : 'Select'} icon="list-outline" secondary onPress={() => { setSelecting(!selecting); setSelected([]); }} style={styles.chip} /></View>
          {selecting && !!selected.length && <Button title={`Play ${selected.length} selected tracks`} icon="play" onPress={() => start()} />}
        </View>
      </>}
      renderItem={({ item, index }) => {
        const current = player.track?.id === item.id && player.artist?.username === username;
        return <View style={[s.content, styles.track]}><Pressable accessibilityRole="button" accessibilityLabel={`${selecting ? 'Select' : 'Play track'} ${item.title}`} onPress={() => {
          if (selecting) setSelected(ids => ids.includes(item.id) ? ids.filter(id => id !== item.id) : [...ids, item.id]);
          else { searchInput.current?.blur(); Keyboard.dismiss(); player.play({ ...playlist, tracks }, index); }
        }} style={({ pressed }) => [s.row, { flex: 1, gap: 12, minHeight: 64, paddingVertical: 8, opacity: pressed ? 0.65 : 1 }]}>
          <SongCover track={item} artworkPriority={index < 3 ? 'high' : 'normal'} size={48} style={{ borderRadius: 3 }} /><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={[styles.title, current && { color: colors.accent }]}>{item.title}</Text><View style={[s.row, { gap: 4 }]}><Icon name="arrow-down-circle" color={colors.accent} size={14} /><Text numberOfLines={1} style={styles.subtitle}>{artist?.name}</Text></View></View>
          <Text accessibilityLabel={engagementCount(item) < 0 ? 'Count unavailable' : `${engagementCount(item).toLocaleString()} ${usesViewRanking(item) ? 'views' : 'likes'}`} style={{ color: colors.muted, fontSize: 12, minWidth: 42, textAlign: 'right', marginLeft: 8 }}>{formatEngagement(item)}</Text>
        </Pressable>{selecting ? <IconButton name={selected.includes(item.id) ? 'checkmark-circle' : 'ellipse-outline'} label={`Toggle selection ${item.title}`} color={selected.includes(item.id) ? colors.accent : colors.muted} size={22} onPress={() => setSelected(ids => ids.includes(item.id) ? ids.filter(id => id !== item.id) : [...ids, item.id])} style={styles.more} /> : <IconButton name="ellipsis-horizontal" label={`Options for ${item.title}`} color={colors.muted} size={20} onPress={() => setTrackMenu(item)} style={styles.more} />}</View>;
      }}
      ListEmptyComponent={<Text style={[s.content, s.body, { paddingVertical: 24 }]}>{query ? 'No tracks match your search.' : 'Imported tracks will appear here.'}</Text>}
    />
    <View pointerEvents="box-none" style={[styles.backbar, { paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 4 }]}><ScrollHeaderBackground opacity={header.opacity} /><IconButton name="chevron-back" label="Back to creator" size={29} onPress={() => router.canGoBack() ? router.back() : router.replace(`/artist/${username}`)} /><Animated.Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontWeight: '700', fontSize: 17, opacity: header.opacity }}>{playlist.name}</Animated.Text></View>
    <Sheet visible={sortMenu} title="Sort playlist" onClose={() => setSortMenu(false)}>
      {([{ value: 'custom', label: 'Custom order' }, { value: 'likes', label: username === '_bloodydrums_' ? 'Most viewed' : 'Most liked' }, { value: 'latest', label: 'Latest' }, { value: 'oldest', label: 'Oldest' }, { value: 'title', label: 'A–Z' }] as const).map(option => <MenuRow key={option.value} title={option.label} selected={sort === option.value} onPress={() => { setSort(option.value); setSortMenu(false); }} />)}
      <Text style={s.body}>{creatorSource(playlist).name} {username === '_bloodydrums_' ? 'views' : 'likes'} are refreshed on import. Hidden or unavailable counts appear last.</Text>
    </Sheet>
    <SongMenu track={trackMenu} artist={playlist} onClose={() => setTrackMenu(undefined)} />
    <Sheet visible={playlistMenu} title="Your creator playlist" onClose={() => setPlaylistMenu(false)} onDismiss={menuAction.dismissed}><Text style={[s.body, { marginBottom: 12 }]}>Listen to this creator’s published songs on Coverlane.</Text><MenuRow title="View artist profile" icon="person-outline" onPress={() => menuAction.choose(() => router.push(`/artist/${username}`))} /></Sheet>
  </ContentReveal></ArtworkScope>;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  heading: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 }, creator: { color: colors.text, fontSize: 12, fontWeight: '700' }, meta: { color: colors.muted, fontSize: 13 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, marginBottom: 12 }, smallControl: { width: 34, height: 34 }, play: { width: 48, height: 48, borderRadius: 25, backgroundColor: '#90B8F0' }, chip: { minHeight: 33, paddingHorizontal: 13 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: colors.bg }, title: { color: colors.text, fontSize: 16, fontWeight: '400', lineHeight: 21 }, subtitle: { color: colors.muted, fontSize: 14 }, more: { width: 30, height: 30 }, backbar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 14 },
});
