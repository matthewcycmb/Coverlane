import { LIKED_SONGS_ID } from '../lib/collections';
import { useI18n } from '../lib/i18n';
import { SongCover } from '../components/SongCover';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { SeekBar } from '../components/SeekBar';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Icon, IconButton, Message, useTheme, useThemeStyles, type ThemeColors } from '../components/ui';
import { usePlayer } from '../lib/player';
import { clockTime } from '../lib/api';
import { Glass } from '../components/Glass';
import { AboutArtist } from '../components/AboutArtist';
import { PlayerSheet } from '../components/PlayerSheet';
import { SaveSongButton } from '../components/SaveSongButton';
import { shade } from '../lib/color';

export default function PlayerScreen() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const { queue: queueView } = useLocalSearchParams<{ queue?: string }>();
  const { track, artist, queue, status, playbackRequested, error, toggle, previous, next, seek, toggleRepeat, select, context, shuffled, toggleShuffle } = usePlayer();
  const [showQueue, setShowQueue] = useState(queueView === '1');
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!track) return <SafeAreaView style={[s.screen, { padding: 24, gap: 24 }]}><Text style={s.heading}>{t("Pick your first track.")}</Text><Button title={t("Go to your library")} onPress={() => router.replace('/')} /></SafeAreaView>;
  const size = Math.min(width - 48, 400);
  const duration = status.duration || track.duration;
  const tone = track.color || '#875f5b';
  const spacious = height >= 800;
  return <PlayerSheet>{(close, onScroll, openAfterClose) => <LinearGradient colors={[tone, shade(tone, 0.65), shade(tone, 0.28)]} locations={[0, 0.64, 1]} style={{ flex: 1 }}><View style={{ flex: 1, paddingTop: insets.top }}>
    <FlatList contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingHorizontal: 24, width: '100%', maxWidth: 448, alignSelf: 'center', paddingBottom: insets.bottom + 24 }} testID="now-playing-screen" onScroll={event => onScroll(event.nativeEvent.contentOffset.y)} scrollEventThrottle={16} bounces={false} decelerationRate="normal" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
      data={showQueue ? queue : []} keyExtractor={item => `${item.creatorUsername}:${item.id}`} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={t("Play queued song {title}", { title: item.title })} onPress={() => select(index)} style={[s.row, { gap: 12, paddingVertical: 10 }]}><SongCover track={item} size={42} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: index === status.currentIndex ? colors.blue : '#fff', fontSize: 14, fontWeight: '500' }}>{item.title}</Text><Text style={[s.body, { fontSize: 12, color: '#ffffffba' }]}>{index === status.currentIndex ? t('Now playing') : t('Track {count}', { count: index + 1 })}</Text></View><Text style={[s.body, { color: '#ffffffba' }]}>{clockTime(item.duration)}</Text></Pressable>}
      ListHeaderComponent={<>
      <View style={[s.row, { justifyContent: 'space-between', marginTop: 8, marginHorizontal: -8 }]}><IconButton name="chevron-down" label={t("Close player")} color="#fff" glass={false} size={26} onPress={close} /><Text style={styles.origin} numberOfLines={1}>{context?.username === `collection:${LIKED_SONGS_ID}` ? t('Liked Songs') : context?.username === 'discovery:mix' ? t('Random songs') : context?.name}</Text><IconButton name={showQueue ? 'musical-note' : 'list'} label={t(showQueue ? 'Show artwork' : 'Show queue')} color="#fff" glass={false} onPress={() => setShowQueue(!showQueue)} /></View>
      {showQueue ? <Text style={[s.heading, { fontSize: 23, marginTop: 20, marginBottom: 20, color: '#fff' }]}>{t("Up next")}</Text> : <View style={[styles.art, { marginTop: spacious ? 48 : 24, marginBottom: spacious ? 62 : 30 }]}><SongCover track={track} size={size} style={{ borderRadius: 4 }} /></View>}
      </>} ListFooterComponent={<View style={{ marginTop: showQueue ? 24 : 0 }}>
      <View style={[s.row, { marginBottom: 14, gap: 8, height: 52 }]}><View style={{ flex: 1, gap: 4 }}><Text testID="current-track-title" numberOfLines={1} style={styles.title}>{track.title}</Text><Pressable accessibilityRole="link" accessibilityLabel={t("View artist {name}", { name: artist?.name || track.creatorUsername || '' })} disabled={!artist} hitSlop={8} onPress={() => { if (artist) openAfterClose({ pathname: '/artist/[username]', params: { username: track.creatorUsername || artist.username } }); }}><Text numberOfLines={1} style={styles.artist}>{artist?.name}</Text></Pressable></View>{artist && <SaveSongButton artist={artist} track={track} label={t("Save current song")} />}</View>
      {error && <View style={{ marginBottom: 16 }}><Message error>{errorText(error)}</Message></View>}
      <SeekBar current={status.currentTime} duration={duration} onSeek={seek} />
      <View style={[s.row, styles.controls]}>
        <View style={styles.sideControl}><IconButton name="shuffle" label={t(shuffled ? 'Turn shuffle off' : 'Turn shuffle on')} color={shuffled ? colors.blue : '#fff'} size={26} glass={false} onPress={() => toggleShuffle()} />{shuffled && <View style={styles.shuffleDot} />}</View>
        <IconButton name="play-skip-back" label={t("Previous track")} color="#fff" size={30} glass={false} onPress={previous} />
        <Pressable accessibilityRole="button" accessibilityLabel={t(playbackRequested ? 'Pause track' : 'Play track')} onPress={toggle} style={({ pressed }) => [styles.play, { opacity: pressed ? 0.8 : 1 }]}><Glass radius={40} tint="#ffffffe0" /><Icon name={playbackRequested ? 'pause' : 'play'} size={32} color="#121212" /></Pressable>
        <IconButton name="play-skip-forward" label={t("Next track")} color="#fff" size={30} glass={false} onPress={next} />
        <View style={styles.sideControl}><IconButton name="repeat" label={t(status.loop === 'none' ? 'Repeat: none. Change repeat mode' : status.loop === 'single' ? 'Repeat: single. Change repeat mode' : 'Repeat: all. Change repeat mode')} size={26} glass={false} color={status.loop === 'none' ? '#fff' : colors.blue} onPress={toggleRepeat} />{status.loop === 'single' && <Text style={styles.repeatOne}>1</Text>}</View>
      </View>
      <View style={[s.row, { justifyContent: 'flex-end', gap: 8, marginHorizontal: -8 }]}><IconButton name="share-outline" label={t("Share current song")} color="#fff" glass={false} onPress={() => { if (artist) router.push({ pathname: '/share-song', params: { username: track.creatorUsername || artist.username, trackId: track.id } }); }} /><IconButton name="list-outline" label={t("View play queue")} color="#fff" glass={false} onPress={() => setShowQueue(!showQueue)} /></View>
      {artist && <View style={{ marginHorizontal: -8 }}><AboutArtist artist={artist} onOpen={() => openAfterClose({ pathname: '/artist/[username]', params: { username: track.creatorUsername || artist.username } })} /></View>}

      </View>} />
  </View></LinearGradient>}</PlayerSheet>;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  origin: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 13, fontWeight: '600' },
  art: { alignItems: 'center', boxShadow: '0 12px 30px rgba(0,0,0,0.14)' },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: '#fff', lineHeight: 27 },
  artist: { color: '#ffffffba', fontSize: 16, lineHeight: 21 },
  time: { color: '#ffffffb8', fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] },
  controls: { justifyContent: 'space-between', marginTop: 16, marginBottom: 12, marginHorizontal: -8 },
  play: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  sideControl: { height: 44 }, shuffleDot: { position: 'absolute', bottom: -2, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.blue, alignSelf: 'center' },
  repeatOne: { color: colors.blue, position: 'absolute', right: 9, top: 3, fontSize: 10, fontWeight: '800' },
});
