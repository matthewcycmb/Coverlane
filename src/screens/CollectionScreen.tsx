import { useI18n } from '../lib/i18n';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { ContentReveal } from '../components/ContentReveal';
import { ArtworkScope } from '../components/ArtworkScope';
import { SongCover } from '../components/SongCover';
import { useWarmAudio } from '../lib/audioWarmup';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { PlaylistSearch } from '../components/PlaylistSearch';
import { Sheet, MenuRow, useMenuAction } from '../components/Sheet';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { SongMenu } from '../components/SongMenu';
import type { Playlist, Track } from '../lib/types';
import { useCollections, trackKey } from '../lib/collections';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';
import { totalTime } from '../lib/api';
import { shade } from '../lib/color';
import { usePlaylistRecommendations } from '../lib/usePlaylistRecommendations';

export default function CollectionScreen() {
  const { t, errorText } = useI18n();
  const { colors, s, isDark } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const collections = useCollections(); const { library } = useLibrary(); const player = usePlayer(); const { preferences } = usePreferences();
  const [shareError, setShareError] = useState('');
  const [songMenu, setSongMenu] = useState<{ artist: Playlist; track?: Track }>();
  const [menu, setMenu] = useState(false); const [editing, setEditing] = useState(false); const [deleteMenu, setDeleteMenu] = useState(false);
  const menuAction = useMenuAction(() => setMenu(false));
  const deleteAction = useMenuAction(() => setDeleteMenu(false));
  const [query, setQuery] = useState(''); const [showSearch, setShowSearch] = useState(false);
  const insets = useSafeAreaInsets();
  const collection = collections.playlists.find(p => p.id === id);
  const { recommendations } = usePlaylistRecommendations(collection);
  const playlist = collection ? collections.resolve(collection) : undefined;
  useWarmAudio(playlist?.tracks[0]?.audio, playlist?.tracks[1]?.audio, playlist?.tracks.slice(0, 2).map(track => track.creatorUsername || ''));
  if (!collection || !playlist) return <View style={[s.screen, s.content, { paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 30, gap: 24 }]}><Text style={s.heading}>{t("Playlist not found")}</Text><Button title={t("Your Library")} onPress={() => router.replace('/library')} /></View>;
  const isLiked = collection.system === 'liked';
  const displayName = isLiked ? t('Liked Songs') : collection.name;
  const tone = !isDark ? '#dce8f8' : isLiked ? '#324d74' : shade(playlist.tracks[0]?.color || '#6a6175', 0.8);
  const visibleTracks = playlist.tracks.filter(t => t.title.toLowerCase().includes(query.trim().toLowerCase()));
  const playing = player.context?.username === playlist.username && player.playbackRequested;
  const share = () => router.push({ pathname: '/share-playlist', params: { collectionId: id } });
  const move = (index: number, direction: number) => {
    const refs = [...collection.tracks]; const other = index + direction;
    if (other < 0 || other >= refs.length) return;
    [refs[index], refs[other]] = [refs[other], refs[index]]; collections.setTracks(id, refs);
  };
  return <ArtworkScope><ContentReveal playlist style={s.screen}><FlatList data={visibleTracks} keyExtractor={t => `${t.creatorUsername}:${t.id}`} showsVerticalScrollIndicator={false} decelerationRate="normal" contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" scrollEventThrottle={32} onScroll={event => { if (event.nativeEvent.contentOffset.y < -30 && !showSearch) setShowSearch(true); }} contentContainerStyle={{ paddingBottom: 185 }} ListHeaderComponent={<>
    <LinearGradient colors={[tone, colors.bg]} style={{ paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 8, paddingBottom: 24 }}><View style={[s.content, { gap: 20 }]}>
      <View style={[s.navigationRow, { justifyContent: 'space-between' }]}><IconButton name="chevron-back" label={t("Back from playlist")} onPress={() => router.canGoBack() ? router.back() : router.replace('/library')} />{editing && <Button title={t("Done editing")} secondary onPress={() => setEditing(false)} />}</View>
      <PlaylistSearch visible={showSearch} value={query} onChange={setQuery} label={t("Find a saved track")} />
      <View style={[s.row, { gap: 16, paddingTop: 12 }]}><Pressable disabled={isLiked} accessibilityRole="button" accessibilityLabel={t("Edit playlist cover")} onPress={() => router.push({ pathname: '/playlist-cover', params: { id } })}><CollectionArtwork collection={collection} fallback={playlist.tracks[0]?.artwork} size={112} />{!isLiked && <View pointerEvents="none" style={{ position: 'absolute', right: 6, bottom: 6, padding: 6, borderRadius: 16, backgroundColor: '#0008' }}><Icon name="pencil-outline" size={20} color="#fff" /></View>}</Pressable><View style={{ flex: 1, gap: 12 }}><Text testID="collection-name" style={[s.heading, { fontSize: 25 }]}>{displayName}</Text><Text style={{ color: colors.text, fontSize: 13 }}>{preferences.name}</Text>{!isLiked && <Button title={t("Change")} secondary onPress={() => router.push({ pathname: '/new-playlist', params: { id } })} style={{ alignSelf: 'flex-start', minHeight: 34, paddingVertical: 6 }} />}</View></View>
      <Text style={s.body}>{t("{count} songs · {duration}", { count: playlist.tracks.length, duration: totalTime(playlist.tracks.reduce((sum, track) => sum + track.duration, 0)) })}</Text>
      <View style={[s.row, { gap: 12 }]}>{!isLiked && <IconButton name="share-outline" label={t("Share playlist")} onPress={share} />}<IconButton name="ellipsis-horizontal" label={t("Personal playlist options")} onPress={() => setMenu(true)} /><View style={{ flex: 1 }} /><IconButton name="shuffle" label={t(player.isShuffled(playlist) ? 'Shuffle personal playlist on' : 'Shuffle personal playlist off')} color={player.isShuffled(playlist) ? colors.accent : colors.muted} disabled={!playlist.tracks.length} onPress={() => player.toggleShuffle(playlist)} /><IconButton name={playing ? 'pause' : 'play'} label={t(playing ? 'Pause playlist' : 'Play playlist')} tint="#90B8F0" color="#000" size={28} style={{ width: 54, height: 54 }} disabled={!playlist.tracks.length} onPress={() => playing ? player.toggle() : player.play(playlist)} /></View>
      {!!shareError && <Message error>{shareError}</Message>}
      {!playlist.tracks.length && <View style={{ alignItems: 'center' }}><Button title={t("Add to this playlist")} icon="add" secondary onPress={() => router.push({ pathname: '/add-songs', params: { id } })} /></View>}
    </View></LinearGradient>
  </>} renderItem={({ item }) => {
    const artist = library.playlists.find(p => p.username === item.creatorUsername);
    const ref = { username: item.creatorUsername!, trackId: item.id };
    const originalIndex = collection.tracks.findIndex(t => trackKey(t) === trackKey(ref));
    const playIndex = playlist.tracks.findIndex(t => t.id === item.id && t.creatorUsername === item.creatorUsername);
    return <View style={[s.row, s.content, { gap: 12, backgroundColor: colors.bg }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Play saved song {title}", { title: item.title })} onPress={() => player.play(playlist, playIndex)} style={({ pressed }) => [s.row, { gap: 12, flex: 1, minHeight: 64, paddingVertical: 8, opacity: pressed ? 0.65 : 1 }]}><SongCover track={item} size={48} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: player.track?.id === item.id && player.artist?.username === item.creatorUsername ? colors.accent : colors.text, fontSize: 16 }} numberOfLines={1}>{item.title}</Text><Text style={s.body} numberOfLines={1}>{artist?.name}</Text></View></Pressable>{editing ? <><IconButton name="arrow-up" label={t("Move {title} up", { title: item.title })} size={18} glass={false} disabled={originalIndex === 0} onPress={() => move(originalIndex, -1)} /><IconButton name="arrow-down" label={t("Move {title} down", { title: item.title })} size={18} glass={false} disabled={originalIndex === collection.tracks.length - 1} onPress={() => move(originalIndex, 1)} /><IconButton name="remove-circle-outline" label={t("Remove saved song {title}", { title: item.title })} color={colors.danger} glass={false} onPress={() => collections.removeTrack(id, ref)} /></> : <IconButton name="ellipsis-horizontal" label={t("Options for saved song {title}", { title: item.title })} glass={false} onPress={() => { if (artist) setSongMenu({ artist, track: item }); }} />}</View>;
  }} ListFooterComponent={<View testID="playlist-recommendations" style={[s.content, { paddingTop: 26, backgroundColor: colors.bg }]}><Text style={{ color: colors.text, fontSize: 21, fontWeight: '700', marginBottom: 14 }}>{t("Recommended songs")}</Text>{recommendations.map(({ artist, track, ref }) => <View key={trackKey(ref)} testID="recommended-song" style={[s.row, { gap: 12, paddingVertical: 8 }]}><SongCover track={track} size={46} /><Pressable accessibilityRole="button" accessibilityLabel={t("Preview recommended {title}", { title: track.title })} onPress={() => player.play(artist, artist.tracks.findIndex(t => t.id === track.id))} style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: player.track?.id === track.id && player.artist?.username === artist.username ? colors.accent : colors.text, fontSize: 15 }}>{track.title}</Text><Text testID="recommended-artist" style={s.body} numberOfLines={1}>{artist.name}</Text></Pressable><IconButton name="add-circle-outline" label={t("Add recommended {title}", { title: track.title })} glass={false} onPress={() => collections.addTrack(id, ref)} /></View>)}</View>} />
    <Sheet visible={menu} title={displayName} onClose={() => setMenu(false)} onDismiss={menuAction.dismissed}>{!isLiked && <><MenuRow title={t("Change cover image")} icon="image-outline" onPress={() => menuAction.choose(() => router.push({ pathname: '/playlist-cover', params: { id } }))} /><MenuRow title={t("Rename playlist")} icon="pencil-outline" onPress={() => menuAction.choose(() => router.push({ pathname: '/new-playlist', params: { id } }))} /><MenuRow title={t("Share playlist")} subtitle={t("Anyone with the link can view this playlist.")} icon="share-outline" onPress={() => menuAction.choose(share)} />{collection.shareToken && <MenuRow title={t("Stop sharing")} icon="lock-closed-outline" onPress={() => menuAction.choose(() => { void collections.share(id, false).catch(e => setShareError(errorText(e))); })} />}</>}<MenuRow title={t("Add songs")} icon="add" onPress={() => menuAction.choose(() => router.push({ pathname: '/add-songs', params: { id } }))} /><MenuRow title={t("Edit songs")} icon="reorder-three-outline" onPress={() => { setMenu(false); setEditing(true); }} />{!isLiked && <MenuRow title={t("Delete playlist")} icon="trash-outline" destructive onPress={() => menuAction.choose(() => setDeleteMenu(true))} />}</Sheet>
    <Sheet visible={deleteMenu} title={t("Delete “{name}”?", { name: displayName })} onClose={() => setDeleteMenu(false)} onDismiss={deleteAction.dismissed}><MenuRow title={t("Delete this playlist")} subtitle={t("The songs will stay in your creator library.")} icon="trash-outline" destructive onPress={() => deleteAction.choose(() => { collections.remove(id); router.back(); })} /></Sheet>
    {songMenu && <SongMenu track={songMenu.track} artist={songMenu.artist} onClose={() => setSongMenu(value => value && { ...value, track: undefined })} />}
  </ContentReveal></ArtworkScope>;
}
