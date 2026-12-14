import { useI18n } from '../lib/i18n';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Artwork, Button, Icon, IconButton, Message, useTheme, useThemeStyles, type ThemeColors } from './ui';
import { Glass } from './Glass';
import { useCreateMenu } from './CreateMenu';
import { CollectionArtwork } from './CollectionArtwork';
import { LIKED_SONGS_ID, useCollections } from '../lib/collections';
import { usePreferences } from '../lib/preferences';
import { Sheet } from './Sheet';
import { ProfileButton } from './ProfileMenu';
import { useLibrary } from '../lib/library';
import type { Playlist } from '../lib/types';
import { LoadingPlaceholder } from './LoadingPlaceholder';
import { ArtworkScope } from './ArtworkScope';

type LibraryMode = 'playlists' | 'artists';
type SortOrder = 'recent' | 'name' | 'added';
type LibraryRow = { kind: 'playlists'; key: string; playlists: Playlist[] } | { kind: 'divider'; key: string };
const sortOptions: { value: SortOrder; label: string }[] = [
  { value: 'recent', label: 'Recents' },
  { value: 'name', label: 'Alphabetical' },
  { value: 'added', label: 'Recently added' },
];

export default function LibraryScreen() {
  const { t, locale, errorText } = useI18n();
  const { colors, s } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const { library, loading, error, refresh } = useLibrary();
  const [mode, setMode] = useState<LibraryMode>('playlists');
  const [sort, setSort] = useState<SortOrder>('recent');
  const [grid, setGrid] = useState(false);
  const [sortMenu, setSortMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const collections = useCollections();
  const { preferences } = usePreferences();
  const openCreate = useCreateMenu();
  const compare = (a: Playlist, b: Playlist) => {
    if (a.username === `collection:${LIKED_SONGS_ID}`) return -1;
    if (b.username === `collection:${LIKED_SONGS_ID}`) return 1;
    if (sort === 'name') return (a.username === `collection:${LIKED_SONGS_ID}` ? t('Liked Songs') : a.name).localeCompare(b.username === `collection:${LIKED_SONGS_ID}` ? t('Liked Songs') : b.name, locale);
    if (sort === 'added') return b.createdAt.localeCompare(a.createdAt);
    return b.updatedAt.localeCompare(a.updatedAt);
  };
  // Keep personal collections independent from the live catalog. Imported
  // playlists appear below a full-width divider, in both list and grid views.
  const playlistRows = (playlists: Playlist[]): LibraryRow[] => {
    const rows: LibraryRow[] = [], columns = grid ? 2 : 1;
    for (let i = 0; i < playlists.length; i += columns) rows.push({ kind: 'playlists', key: playlists[i].username, playlists: playlists.slice(i, i + columns) });
    return rows;
  };
  const personal = collections.playlists.map(collections.resolve).sort(compare);
  const catalog = [...library.playlists].sort(compare);
  const rows: LibraryRow[] = mode === 'artists'
    ? playlistRows(catalog.filter(artist => collections.follows.includes(artist.username)))
    : [...playlistRows(personal), ...(catalog.length ? [{ kind: 'divider' as const, key: 'catalog-divider' }, ...playlistRows(catalog)] : [])];
  const open = (playlist: Playlist) => router.push(
    playlist.username.startsWith('collection:') ? `/(tabs)/(library)/collection/${playlist.username.slice(11)}` :
    mode === 'artists' ? `/(tabs)/(library)/artist/${playlist.username}` : `/(tabs)/(library)/playlist/${playlist.username}`,
  );

  return <ArtworkScope><SafeAreaView style={[s.screen, { paddingTop: ISLAND_DOCK_HEIGHT }]} edges={['top']} testID="library-screen">
    <View style={[s.content, styles.header]}>
      <ProfileButton />
      <Text style={styles.heading} testID="library-title">{t("Your Library")}</Text>
      <View style={styles.headerActions}>
        <IconButton name="search-outline" label={t("Search library")} size={28} glass={false} onPress={() => router.navigate('/search')} />
        <IconButton name="add" label={t("Create from Library")} size={32} glass={false} onPress={openCreate} />
      </View>
    </View>

    <View style={[s.content, styles.filters]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {([{ value: 'playlists', label: 'Playlists' }, { value: 'artists', label: 'Artists' }] as const).map(item =>
          <Pressable key={item.value} accessibilityRole="button" accessibilityLabel={t("Show {section}", { section: t(item.label) })} accessibilityState={{ selected: mode === item.value }} onPress={() => setMode(item.value)} style={styles.filter}>
            <Glass radius={20} subtle tint={mode === item.value ? '#ffffff16' : undefined} />
            <Text style={styles.filterText}>{t(item.label)}</Text>
          </Pressable>,
        )}
      </ScrollView>
    </View>

    <FlatList key={grid ? 'grid' : 'list'} data={rows} keyExtractor={item => item.key} testID="library-playlists-list"
      showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, styles.list]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); }} tintColor={colors.accent} />}
      ListHeaderComponent={<>
        <View style={styles.sortbar}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Sort library")} onPress={() => setSortMenu(true)} style={styles.sortButton}>
            <Icon name="swap-vertical" size={20} /><Text style={styles.sortLabel}>{t(sortOptions.find(option => option.value === sort)?.label || 'Recents')}</Text>
          </Pressable>
          <IconButton name={grid ? 'list-outline' : 'grid-outline'} label={grid ? t("Show list") : t("Show grid")} size={23} glass={false} onPress={() => setGrid(!grid)} />
        </View>
        {error && <View style={styles.notice}><Message error>{errorText(error)}</Message><Button title={t("Try again")} secondary onPress={refresh} /></View>}
      </>}
      renderItem={({ item: row }) => row.kind === 'divider' ? <View style={styles.catalogDivider} testID="library-catalog-divider">
        <View style={styles.dividerLine} />
        <Text style={styles.catalogHeading} accessibilityRole="header">{t("More playlists")}</Text>
      </View> : <View style={grid ? styles.gridRow : undefined}>{row.playlists.map(item => <Pressable key={item.username} accessibilityRole="button" accessibilityLabel={t(mode === 'artists' ? 'View artist {name}' : 'View playlist {name}', { name: item.username === `collection:${LIKED_SONGS_ID}` ? t('Liked Songs') : item.name })} onPress={() => open(item)}
        style={({ pressed }) => [grid ? styles.gridItem : styles.playlist, { opacity: pressed ? 0.65 : 1 }]}>
        <View>{item.username.startsWith('collection:') ? <CollectionArtwork collection={collections.playlists.find(p => `collection:${p.id}` === item.username)!} fallback={item.tracks[0]?.artwork} size={grid ? 128 : 64} /> : <Artwork file={item.avatar || item.tracks[0]?.artwork} size={grid ? 128 : 64} style={{ borderRadius: 4 }} />}</View>
        <View style={[styles.rowText, grid && styles.gridText]}>
          <Text style={styles.title} numberOfLines={1}>{item.username === `collection:${LIKED_SONGS_ID}` ? t('Liked Songs') : item.name}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{mode === 'artists' ? t('Artist') : item.username === `collection:${LIKED_SONGS_ID}` ? t('Pinned · {count} songs', { count: item.tracks.length }) : item.username.startsWith('collection:') ? t('Playlist · {name}', { name: preferences.name }) : t('Playlist · {count} tracks', { count: item.tracks.length })}</Text>
        </View>
      </Pressable>)}</View>}
      ListEmptyComponent={loading && mode === 'artists' ? <LoadingPlaceholder /> : <View style={styles.empty}><Text style={styles.title}>{t(mode === 'artists' ? 'Artists you follow will appear here' : 'Your library is empty')}</Text><Button title={t(mode === 'artists' ? 'Find artists' : 'Create playlist')} icon={mode === 'artists' ? 'search' : 'add'} onPress={mode === 'artists' ? () => router.navigate('/search') : openCreate} /></View>}
    />

    <Sheet visible={sortMenu} title={t("Sort by")} onClose={() => setSortMenu(false)}>
      {sortOptions.map(option => <Pressable accessibilityRole="button" accessibilityLabel={t(option.label)} accessibilityState={{ selected: sort === option.value }} key={option.value} onPress={() => { setSort(option.value); setSortMenu(false); }} style={styles.sortOption}>
        <Text style={[styles.sortLabel, sort === option.value && { color: colors.accent }]}>{t(option.label)}</Text>
        {sort === option.value && <Icon name="checkmark" color={colors.accent} size={21} />}
      </Pressable>)}
    </Sheet>
  </SafeAreaView></ArtworkScope>;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, paddingTop: 4 },
  brand: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  heading: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.6, flex: 1 },
  headerActions: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  filters: { paddingTop: 12, paddingBottom: 8 },
  filter: { height: 32, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#ffffff05' },
  filterText: { color: colors.text, fontSize: 14, fontWeight: '400' },
  list: { paddingBottom: 185 },
  sortbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 44 },
  sortButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  sortLabel: { color: colors.text, fontSize: 14 },
  catalogDivider: { paddingTop: 18, paddingBottom: 10, gap: 20 },
  dividerLine: { height: 1, backgroundColor: colors.line },
  catalogHeading: { color: colors.text, fontSize: 19, fontWeight: '700' },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  playlist: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowText: { flex: 1, gap: 4 },
  title: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '400' },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  gridItem: { width: '47%', alignItems: 'center', paddingVertical: 12, gap: 12 },
  gridText: { width: '100%', alignItems: 'center' },
  notice: { marginBottom: 16, gap: 10 },
  importBanner: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 10, backgroundColor: colors.card, marginBottom: 16, alignItems: 'center' },
  importTitle: { color: colors.text, fontWeight: '600', fontSize: 14 },
  empty: { paddingTop: 40, gap: 20, alignItems: 'center' },
  sortOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
