import { useI18n } from '../lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Artwork, Button, IconButton, Message, useTheme, useThemeStyles, type ThemeColors } from '../components/ui';
import { GlassSurface } from '../components/Glass';
import { ProfileButton } from '../components/ProfileMenu';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { LoadingPlaceholder } from '../components/LoadingPlaceholder';
import { useCreateMenu } from '../components/CreateMenu';
import { LIKED_SONGS_ID, useCollections } from '../lib/collections';
import { useLibrary } from '../lib/library';
import { usePersonalizedHome } from '../lib/usePersonalizedHome';
import { popularArtists } from '../lib/home-feed';
import type { PersonalMix } from '../lib/personalized-home';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { MixArtwork } from '../components/MixArtwork';
import { ArtworkScope } from '../components/ArtworkScope';
import { RandomSongCard } from '../components/RandomSongCard';
import { useAuth } from '../lib/auth';
import { useStartupReady } from '../lib/startup';

const filters = ['All', 'Covers', 'Your mixes'] as const;
export default function HomeScreen() {
  const { t, errorText } = useI18n();
  const onStartupReady = useStartupReady();
  const { colors, s } = useTheme(), styles = useThemeStyles(makeStyles);
  const { library, loading, error, refresh } = useLibrary();
  const { progress } = useAuth();
  const collections = useCollections(), openCreate = useCreateMenu();
  const feed = usePersonalizedHome();
  const [filter, setFilter] = useState<typeof filters[number]>('All');
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, 740) - 32, cardSize = Math.min(184, Math.round(contentWidth * 0.44));
  const artistWidth = (contentWidth - 32) / 3;
  const artists = useMemo(() => popularArtists(library.playlists), [library.playlists]);
  const randomFrame = useRef({ y: 0, height: 700 });
  const [randomVisible, setRandomVisible] = useState(true);
  const shortcuts = [...collections.playlists].sort((a, b) => a.id === LIKED_SONGS_ID ? -1 : b.id === LIKED_SONGS_ID ? 1 : b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const shelf = (mixes: PersonalMix[]) => <FlatList horizontal showsHorizontalScrollIndicator={false} data={mixes} keyExtractor={item => item.key} initialNumToRender={3} maxToRenderPerBatch={3} windowSize={3} contentContainerStyle={{ gap: 16 }} renderItem={({ item }) => <Pressable testID="personal-mix-card" accessibilityRole="button" accessibilityLabel={t("Open {name}", { name: item.name })} onPress={() => router.push({ pathname: '/mix/[id]', params: { id: item.key } })} style={({ pressed }) => ({ width: cardSize, opacity: pressed ? 0.7 : 1 })}>
    <MixArtwork file={item.avatar || item.tracks[0]?.artwork} title={item.name} size={cardSize} />
    <Text numberOfLines={3} style={styles.mixDescription}>{item.description}</Text>
  </Pressable>} />;
  return <ArtworkScope><SafeAreaView onLayout={onStartupReady} style={[s.screen, { paddingTop: ISLAND_DOCK_HEIGHT }]} edges={['top']} testID="home-screen">
    <ScrollView testID="home-scroll" scrollEventThrottle={100} onScroll={event => { const y = event.nativeEvent.contentOffset.y; const frame = randomFrame.current; setRandomVisible(y < frame.y + frame.height && y + event.nativeEvent.layoutMeasurement.height > frame.y); }} decelerationRate="normal" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, styles.content]}>
      <View style={styles.header}><ProfileButton /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }} style={{ flex: 1 }}>{filters.map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={t("Show {section} on Home", { section: t(value) })} accessibilityState={{ selected: filter === value }} onPress={() => setFilter(value)}><GlassSurface tint={filter === value ? colors.accent : undefined} style={styles.filter}><Text style={{ color: filter === value ? colors.onAccent : colors.text, fontSize: 14, fontWeight: '500' }}>{t(value)}</Text></GlassSurface></Pressable>)}</ScrollView><IconButton name="add" label={t("Create from Home")} size={24} onPress={openCreate} /></View>
      {filter === 'All' && <View testID="home-personal-playlists" style={styles.shortcuts}>{shortcuts.map(collection => <Pressable key={collection.id} accessibilityRole="button" accessibilityLabel={t("Open personal playlist {name}", { name: collection.system === 'liked' ? t('Liked Songs') : collection.name })} onPress={() => router.push(`/collection/${collection.id}`)} style={({ pressed }) => [styles.shortcut, { width: (contentWidth - 8) / 2, opacity: pressed ? 0.7 : 1 }]}><CollectionArtwork collection={collection} fallback={collections.resolve(collection).tracks[0]?.artwork} size={48} /><Text numberOfLines={2} style={styles.shortcutTitle}>{collection.system === 'liked' ? t('Liked Songs') : collection.name}</Text></Pressable>)}</View>}
      {filter === 'All' && <View testID="random-song-section" onLayout={event => { randomFrame.current = event.nativeEvent.layout; }}><RandomSongCard visible={randomVisible} /></View>}
      {error && <View style={{ gap: 12, marginTop: 20 }}><Message error>{errorText(error)}</Message><Button title={t("Retry library")} secondary onPress={refresh} /></View>}
      {loading && !feed.mixes.length && <>
        {filter !== 'Covers' && <View style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("To get you started")}</Text><LoadingPlaceholder kind="shelf" coverSize={cardSize} /></View>}
        {filter !== 'Your mixes' && !!progress?.sounds?.length && <View style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("Your favorite covers")}</Text><LoadingPlaceholder kind="shelf" coverSize={cardSize} /></View>}
        {filter === 'All' && <View style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("Popular artists")}</Text><LoadingPlaceholder kind="artists" coverSize={artistWidth} /></View>}
      </>}
      {filter !== 'Covers' && !!feed.mixes.length && <View testID="personal-mixes-section" style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("To get you started")}</Text>{shelf(feed.mixes)}</View>}
      {filter !== 'Your mixes' && !!feed.covers.length && <View testID="your-covers-section" style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("Your favorite covers")}</Text>{shelf(feed.covers)}</View>}
      {filter === 'All' && !!artists.length && <View testID="your-artists-section" style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{t("Popular artists")}</Text><View testID="home-artist-grid" style={styles.artists}>{artists.map(artist => <Pressable key={artist.username} accessibilityRole="button" accessibilityLabel={t("Discover artist {name}", { name: artist.username })} onPress={() => router.push(`/artist/${artist.username}`)} style={({ pressed }) => ({ width: artistWidth, alignItems: 'center', gap: 9, opacity: pressed ? 0.7 : 1 })}><Artwork file={artist.avatar} size={artistWidth} style={{ borderRadius: artistWidth / 2 }} /><Text numberOfLines={2} style={styles.artistName}>{artist.name}</Text></Pressable>)}</View></View>}
      {filter === 'Covers' && !feed.covers.length && !loading && <View style={styles.empty}><Text style={styles.heading}>{t("Find your next cover.")}</Text><Text style={s.body}>{t("Explore songs and save your favorites to shape your recommendations.")}</Text><Button title={t("Search covers")} onPress={() => router.navigate('/search')} /></View>}
      {!loading && !feed.mixes.length && !error && <View style={styles.empty}><Text style={styles.heading}>{t("Find your next favorite.")}</Text><Button title={t("Search music")} onPress={() => router.navigate('/search')} /></View>}
    </ScrollView>
  </SafeAreaView></ArtworkScope>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  content: { paddingBottom: 190, paddingTop: 8 }, header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 24 }, filter: { height: 36, borderRadius: 22, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, shortcut: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.card }, shortcutTitle: { color: colors.text, flex: 1, paddingRight: 8, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  section: { marginTop: 30, gap: 16 }, heading: { color: colors.text, fontSize: 24, lineHeight: 29, fontWeight: '700', letterSpacing: -0.6 }, mixTitle: { position: 'absolute', bottom: 10, left: 9, right: 8, color: '#fff', fontSize: 15, fontWeight: '700', letterSpacing: -0.3 }, mixDescription: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  artists: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 20 }, artistName: { color: colors.text, fontSize: 12, fontWeight: '600', lineHeight: 17, textAlign: 'center', minHeight: 34 }, empty: { alignItems: 'center', gap: 20, paddingVertical: 50 },
});
