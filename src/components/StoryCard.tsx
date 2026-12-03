import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { RemoteImage } from './RemoteImage';
import { Icon } from './ui';
import type { Playlist, Track } from '../lib/types';
import { storyColors, type StoryStyle } from '../lib/story-share';

export function StoryBackground({ track, variant }: { track: Track; variant: StoryStyle }) {
  return <View style={StyleSheet.absoluteFill}>
    <LinearGradient colors={storyColors(variant, track.color)} style={StyleSheet.absoluteFill} />
    {variant === 'artwork' && track.artwork && <><RemoteImage file={track.artwork} style={StyleSheet.absoluteFill} transition={0} /><LinearGradient colors={['#00000015', '#00000055']} style={StyleSheet.absoluteFill} /></>}
  </View>;
}

/** The same layout is previewed and exported, including its real transparency. */
export function StorySticker({ track, artist, width, onArtworkReady, onArtworkError }: {
  track: Track; artist: Playlist; width: number; onArtworkReady?: () => void; onArtworkError?: () => void;
}) {
  const unit = width / 280;
  return <View testID="story-song-sticker" style={{ width, padding: 16 * unit, backgroundColor: '#101010e8', borderRadius: 6 * unit }}>
    <View style={{ width: '100%', aspectRatio: 1, borderRadius: 4 * unit, overflow: 'hidden', backgroundColor: '#28384e', alignItems: 'center', justifyContent: 'center' }}>
      {track.artwork ? <RemoteImage file={track.artwork} transition={0} priority="high" style={StyleSheet.absoluteFill} onLoad={onArtworkReady} onError={onArtworkError} /> : <Icon name="musical-notes" size={66 * unit} color="#90B8F0" />}
    </View>
    <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontSize: 20 * unit, lineHeight: 25 * unit, fontWeight: '700', marginTop: 14 * unit }}>{track.title}</Text>
    <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#ffffffb8', fontSize: 16 * unit, lineHeight: 22 * unit, marginTop: 3 * unit }}>{artist.name}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * unit, marginTop: 20 * unit }}>
      <Image source={require('../../assets/icon.png')} style={{ width: 18 * unit, height: 18 * unit, borderRadius: 9 * unit }} />
      <Text allowFontScaling={false} style={{ color: '#fff', fontSize: 13 * unit, fontWeight: '700' }}>Coverlane</Text>
    </View>
  </View>;
}
