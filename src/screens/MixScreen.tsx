import { useI18n } from '../lib/i18n';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ContentReveal } from '../components/ContentReveal';
import { ArtworkScope } from '../components/ArtworkScope';
import { Artwork, Button, IconButton, useTheme } from '../components/ui';
import { SongCover } from '../components/SongCover';
import { SongMenu } from '../components/SongMenu';
import { usePersonalizedHome } from '../lib/usePersonalizedHome';
import { usePlayer } from '../lib/player';
import { useLibrary } from '../lib/library';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import type { Playlist, Track } from '../lib/types';
export default function MixScreen() {
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const feed = usePersonalizedHome(), player = usePlayer(), { library } = useLibrary(), { colors, s } = useTheme();
  const mix = [...feed.mixes, ...feed.covers].find(m => m.key === id);
  const [menu, setMenu] = useState<{ artist: Playlist; track?: Track }>();
  return <ArtworkScope><ContentReveal playlist style={s.screen}><SafeAreaView style={{ flex: 1, paddingTop: ISLAND_DOCK_HEIGHT }} edges={['top']}><FlatList data={mix?.tracks || []} showsVerticalScrollIndicator={false} keyExtractor={t => `${t.creatorUsername}:${t.id}`} contentContainerStyle={[s.content, { paddingBottom: 190 }]} ListHeaderComponent={<View style={{ gap: 18, paddingBottom: 24, marginHorizontal: -8, paddingHorizontal: 8 }}><IconButton name="chevron-back" label={t("Back from mix")} onPress={() => router.back()} />{mix ? <><View style={{ alignItems: 'center' }}><Artwork file={mix.avatar || mix.tracks[0]?.artwork} priority="high" size={210} /></View><Text style={s.heading}>{mix.name}</Text><Text style={s.body}>{mix.description}</Text><Button title={t(player.context?.username === mix.username && player.playbackRequested ? 'Pause mix' : 'Play mix')} icon="play" onPress={() => player.context?.username === mix.username ? player.toggle() : player.play(mix)} /></> : <Text style={s.heading}>{t("This mix is no longer available.")}</Text>}</View>} renderItem={({ item, index }) => {
    const artist = library.playlists.find(a => a.username === item.creatorUsername);
    return <View style={[s.row, { gap: 10, paddingVertical: 8 }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Play mix song {title}", { title: item.title })} onPress={() => { if (mix) player.play(mix, index); }} style={[s.row, { flex: 1, gap: 12 }]}><SongCover track={item} size={48} /><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ color: player.track?.id === item.id && player.artist?.username === item.creatorUsername ? colors.accent : colors.text, fontSize: 16 }}>{item.title}</Text><Text numberOfLines={1} style={s.body}>{artist?.name}</Text></View></Pressable><IconButton glass={false} name="ellipsis-horizontal" label={t("Options for {title}", { title: item.title })} onPress={() => { if (artist) setMenu({ artist, track: item }); }} /></View>;
  }} />{menu && <SongMenu artist={menu.artist} track={menu.track} onClose={() => setMenu(value => value && { ...value, track: undefined })} />}</SafeAreaView></ContentReveal></ArtworkScope>;
}
