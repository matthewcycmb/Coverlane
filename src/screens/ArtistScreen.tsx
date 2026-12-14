import { useI18n } from '../lib/i18n';
import { useWarmAudio } from '../lib/audioWarmup';
import { eligibleMusic } from '../../supabase/functions/_shared/music-profile';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { LoadingPlaceholder } from '../components/LoadingPlaceholder';
import { useCollections } from '../lib/collections';
import { SongCover } from '../components/SongCover';
import { useState } from 'react';
import { Animated, LayoutAnimation, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RemoteImage } from '../components/RemoteImage';
import { ArtworkScope } from '../components/ArtworkScope';
import { ScrollHeaderBackground, useScrollHeader } from '../components/ScrollHeader';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Artwork, Button, Icon, IconButton, Message, useTheme, useThemeStyles, type ThemeColors } from '../components/ui';
import { FollowButton } from '../components/AboutArtist';
import { Sheet, MenuRow, useMenuAction } from '../components/Sheet';
import { SongMenu } from '../components/SongMenu';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';
import { formatEngagement, usesViewRanking, engagementCount } from '../lib/ranking';
import { creatorSource } from '../lib/source';
import type { Track, Playlist } from '../lib/types';

export default function ArtistScreen({ ownedArtist }: { ownedArtist?: Playlist } = {}) {
  const { t, locale, errorText } = useI18n();
  const { colors, s } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ username: string }>();
  const username = ownedArtist?.username || params.username;
  const { library, loading, error } = useLibrary(); const player = usePlayer(); const { reduceMotion } = usePreferences();
  const [tab, setTab] = useState<'Music' | 'Playlists' | 'About'>('Music'); const [menu, setMenu] = useState(false); const [song, setSong] = useState<Track>();
  const profileMenu = useMenuAction(() => setMenu(false));
  const collections = useCollections();
  const insets = useSafeAreaInsets(); const { width } = useWindowDimensions();
  const headerEnd = Math.max(100, Math.min(width * 0.62, 290) - insets.top - 48 - ISLAND_DOCK_HEIGHT);
  const header = useScrollHeader(Math.max(0, headerEnd - 100), headerEnd);
  const artist = ownedArtist ? { ...ownedArtist, tracks: ownedArtist.tracks.filter(eligibleMusic) } : library.playlists.find(p => p.username === username);
  useWarmAudio(artist?.tracks[0]?.audio, artist?.tracks[1]?.audio, artist?.username);
  if (!artist) return <View style={[s.screen, s.content, { paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 20 }]}>{loading ? <LoadingPlaceholder kind="playlist" /> : <Message error>{error ? errorText(error) : t('Import this creator to see their profile.')}</Message>}</View>;
  const share = () => profileMenu.choose(() => router.push({ pathname: '/share-profile', params: { username: artist.username } }));
  const openPlaylist = () => router.push(`/playlist/${username}`);
  const banner = artist.banner || artist.tracks[0]?.artwork || artist.avatar;
  const source = creatorSource(artist);
  return <ArtworkScope><View style={s.screen}><Animated.FlatList testID="artist-tracks" initialNumToRender={6} windowSize={5} scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: header.scrollY } } }], { useNativeDriver: true })} data={tab === 'Music' ? artist.tracks.slice(0, 10) : []} keyExtractor={t => t.id} decelerationRate="normal" showsVerticalScrollIndicator={false} contentContainerStyle={{ maxWidth: 740, alignSelf: 'center', width: '100%', paddingBottom: 190 }} ListHeaderComponent={<>
    <View style={{ height: Math.min(width * 0.62, 290), backgroundColor: colors.card }}>{banner && <RemoteImage file={banner} priority="high" style={StyleSheet.absoluteFill} />}<LinearGradient colors={['#0004', '#0000', '#121212a0']} style={StyleSheet.absoluteFill} /></View>
    <View style={[s.content, { paddingTop: 60, gap: 14, backgroundColor: colors.bg }]}><View style={styles.avatar}><Artwork file={artist.avatar} priority="high" size={90} style={{ borderRadius: 45 }} /></View><View style={{ position: 'absolute', right: 16, top: 10 }}>{ownedArtist ? <Button title={t("Edit profile")} secondary onPress={() => router.push('/edit-profile')} /> : <FollowButton artist={artist} />}</View>
      <View style={{ gap: 5 }}><Text style={styles.name}>{artist.name}</Text><Text style={s.body}>@{username}</Text></View>
      {!!artist.biography && <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21 }} numberOfLines={3}>{artist.biography}</Text>}
      <View style={[s.row, styles.stats]}>{[{ number: String(artist.tracks.length), label: t('Tracks') }, { number: artist.followers || '—', label: t(source.followers) }, { number: artist.monthlyListeners?.toLocaleString(locale) ?? '—', label: t('Monthly listeners') }].map(stat => <View key={stat.label} style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontSize: 19, fontWeight: '700' }}>{stat.number}</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{stat.label}</Text></View>)}</View>
      <View style={[s.row, { gap: 10 }]}><Button title={t("Open playlist")} icon="play" onPress={openPlaylist} style={{ flex: 1, minHeight: 44 }} /><IconButton name="shuffle" label={t(player.isShuffled(artist) ? 'Shuffle artist on' : 'Shuffle artist off')} color={player.isShuffled(artist) ? colors.accent : colors.muted} onPress={() => player.toggleShuffle(artist)} /><IconButton name="ellipsis-horizontal" label={t("Profile options")} onPress={() => setMenu(true)} /></View>
      {ownedArtist && <><Button title={t("Manage my songs")} icon="options-outline" secondary onPress={() => router.push('/creator-studio')} /><Button title={t("Manage profile playlists")} icon="albums-outline" secondary onPress={() => router.push('/creator-playlists')} /></>}
      <View style={[s.row, { gap: 28, marginTop: 6 }]}>{(['Music', 'Playlists', 'About'] as const).map(item => <Pressable accessibilityRole="button" accessibilityLabel={t("Show {section}", { section: t(item) })} accessibilityState={{ selected: tab === item }} key={item} onPress={() => { if (item !== tab) { if (!reduceMotion) LayoutAnimation.configureNext({ duration: 340, update: { type: 'easeInEaseOut' }, create: { type: 'easeInEaseOut', property: 'opacity' }, delete: { type: 'easeInEaseOut', property: 'opacity' } }); setTab(item); } }} style={{ paddingVertical: 14, borderBottomWidth: 2, borderBottomColor: tab === item ? colors.accent : 'transparent' }}><Text style={{ color: tab === item ? colors.text : colors.muted, fontSize: 15, fontWeight: tab === item ? '700' : '400' }}>{t(item)}</Text></Pressable>)}</View>
      {tab === 'Music' && <Text style={styles.sectionTitle}>{t("Popular")}</Text>}
      {tab === 'Playlists' && <Pressable accessibilityRole="button" accessibilityLabel={t("View creator playlist")} onPress={openPlaylist} style={[s.row, { gap: 16, paddingVertical: 16 }]}><Artwork file={artist.tracks[0]?.artwork} size={80} /><View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{artist.playlistName || artist.name}</Text><Text style={s.body}>{t("{count} tracks", { count: artist.tracks.length })}</Text></View><Icon name="chevron-forward" /></Pressable>}
      {tab === 'Playlists' && (artist.creatorPlaylists || []).map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={t("Open creator playlist {name}", { name: p.name })} onPress={() => router.push(`/creator-playlist/${username}/${p.id}`)} style={[s.row, { gap: 16, paddingVertical: 12 }]}><Artwork file={artist.tracks.find(t => t.id === p.trackIds[0])?.artwork} size={64} /><View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{p.name}</Text><Text style={s.body}>{t("{count} songs", { count: p.trackIds.filter(id => artist.tracks.some(track => track.id === id)).length })}</Text></View><Icon name="chevron-forward" /></Pressable>)}
      {tab === 'Playlists' && ownedArtist && <View style={{ gap: 16, marginTop: 16 }}><Text style={styles.sectionTitle}>{t("Your private playlists")}</Text>{collections.playlists.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={t("Open private playlist {name}", { name: p.system === 'liked' ? t('Liked Songs') : p.name })} onPress={() => router.push(`/collection/${p.id}`)} style={[s.row, { gap: 12 }]}><CollectionArtwork collection={p} fallback={collections.resolve(p).tracks[0]?.artwork} size={48} /><Text style={{ color: colors.text, fontSize: 16 }}>{p.system === 'liked' ? t('Liked Songs') : p.name}</Text></Pressable>)}</View>}
      {tab === 'About' && <View style={{ paddingVertical: 18, gap: 20 }}><Text style={{ color: colors.text, fontSize: 16, lineHeight: 25 }}>{artist.biography || t("Music by @{username}.", { username })}</Text><Text style={s.body}>{t("Monthly listeners are people listening on Coverlane. {source} follower counts are updated when this creator is imported.", { source: source.name })}</Text><Button title={t("View on {source}", { source: source.name })} secondary icon={source.icon} onPress={() => void Linking.openURL(source.url)} />{!!artist.externalUrl && <Button title={t("Artist website")} icon="link-outline" secondary onPress={() => void Linking.openURL(artist.externalUrl!)} />}</View>}
    </View>
  </>} renderItem={({ item, index }) => <View style={[s.row, s.content, { gap: 12, backgroundColor: colors.bg }]}><Text style={{ color: colors.muted, width: 14, textAlign: 'center' }}>{index + 1}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Play artist song {title}", { title: item.title })} onPress={() => player.play(artist, index)} style={({ pressed }) => [s.row, { flex: 1, gap: 12, minHeight: 68, paddingVertical: 9, opacity: pressed ? 0.65 : 1 }]}><SongCover track={item} artworkPriority={index < 3 ? 'high' : 'normal'} size={50} style={{ borderRadius: 4 }} /><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ color: player.track?.id === item.id && player.artist?.username === username ? colors.accent : colors.text, fontSize: 16 }}>{item.title}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{engagementCount(item) < 0 ? formatEngagement(item, locale) : t(usesViewRanking(item) ? '{count} views' : '{count} likes', { count: formatEngagement(item, locale) })}</Text></View></Pressable><IconButton name="ellipsis-horizontal" label={t("Artist song options {title}", { title: item.title })} glass={false} onPress={() => setSong(item)} /></View>} ListFooterComponent={tab === 'Music' ? <View style={{ alignItems: 'center', paddingTop: 24 }}><Button title={t("See all {count} songs", { count: artist.tracks.length })} secondary onPress={openPlaylist} /></View> : undefined} />
    <View style={[styles.top, { top: 0, paddingTop: ISLAND_DOCK_HEIGHT + insets.top + 5, paddingHorizontal: 16, paddingBottom: 8, left: 0, right: 0 }]}><ScrollHeaderBackground opacity={header.opacity} />{ownedArtist ? <IconButton name="settings-outline" label={t("Profile settings")} onPress={() => router.push('/settings')} /> : <IconButton name="chevron-back" label={t("Back to library")} onPress={() => router.canGoBack() ? router.back() : router.replace('/library')} />}<IconButton name="search-outline" label={t("Search this creator")} onPress={() => router.navigate({ pathname: '/search', params: { creator: username } })} /></View>
    <SongMenu track={song} artist={artist} onClose={() => setSong(undefined)} />
    <Sheet visible={menu} title={artist.name} onClose={() => setMenu(false)} onDismiss={profileMenu.dismissed}><MenuRow title={t("Play all tracks")} icon="play-outline" onPress={() => { player.play(artist); setMenu(false); }} /><MenuRow title={t("Share profile")} icon="share-outline" onPress={share} /><MenuRow title={t("View on {source}", { source: source.name })} icon={source.icon} onPress={() => void Linking.openURL(source.url)} /></Sheet>
  </View></ArtworkScope>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({ top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }, avatar: { position: 'absolute', left: 12, top: -48, padding: 4, borderRadius: 50, backgroundColor: colors.bg }, name: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6 }, stats: { paddingVertical: 8 }, sectionTitle: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 10, marginBottom: 4 } });
