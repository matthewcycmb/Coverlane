import { useI18n } from '../lib/i18n';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { RemoteImage } from './RemoteImage';
import { Icon } from './ui';
import { AppLogo } from './AppLogo';
import { CollectionArtwork } from './CollectionArtwork';
import { playlistStoryColors, type PlaylistShareData, type PlaylistStoryLayout, type PlaylistStoryTone } from '../lib/playlist-share';

function CardImage({ file, size, onSettled }: { file?: string | null; size: number; onSettled?: (file: string) => void }) {
  const [failed, setFailed] = useState(false);
  const callbacks = { onLoad: () => { if (file) onSettled?.(file); }, onError: () => { setFailed(true); if (file) onSettled?.(file); } };
  return <View style={{ width: size, height: size, borderRadius: size * .035, overflow: 'hidden', backgroundColor: '#252a31', alignItems: 'center', justifyContent: 'center' }}>
    {file && !failed ? /^(https?:|file:|data:)/i.test(file)
      ? <Image source={{ uri: file }} contentFit="cover" cachePolicy="memory-disk" priority="high" allowDownscaling={false} transition={0} style={StyleSheet.absoluteFill} {...callbacks} />
      : <RemoteImage file={file} priority="high" allowDownscaling={false} transition={0} style={StyleSheet.absoluteFill} {...callbacks} />
      : <Icon name="musical-notes" size={size * .35} color="#90b8f0" />}
  </View>;
}

export function PlaylistStorySticker({ data, layout, tone, width, onArtworkSettled }: {
  data: PlaylistShareData; layout: PlaylistStoryLayout; tone: PlaylistStoryTone; width: number; onArtworkSettled?: (file: string) => void;
}) {
  const { t } = useI18n();
  const u = width / 280;
  const cover = (size: number) => data.coverArt ? <CollectionArtwork collection={{ coverArt: data.coverArt }} size={size} /> : <CardImage key={data.cover} file={data.cover} size={size} onSettled={onArtworkSettled} />;
  const brand = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 * u }}><AppLogo size={15 * u} /><Text allowFontScaling={false} style={{ color: '#fff', fontSize: 10 * u, fontWeight: '700' }}>Coverlane</Text></View>;
  if (layout === 'cover') return <View testID="playlist-cover-sticker" style={{ width, padding: 16 * u, borderRadius: 7 * u, backgroundColor: '#171717' }}>
    {cover(248 * u)}
    <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontSize: 21 * u, lineHeight: 25 * u, fontWeight: '700', marginTop: 16 * u }}>{data.title}</Text>
    <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#ddd', fontSize: 16 * u, marginTop: 5 * u }}>{t('Playlist by {name}', { name: data.owner })}</Text>
    <View style={{ marginTop: 22 * u }}>{brand}</View>
  </View>;
  return <View testID="playlist-tracks-sticker" style={{ width, minHeight: width, borderRadius: 9 * u, overflow: 'hidden', padding: 10 * u }}>
    <LinearGradient colors={tone === 'dark' ? ['#181818', '#101010'] : [playlistStoryColors(tone, data.colour)[0], '#101010']} style={StyleSheet.absoluteFill} />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 * u, marginBottom: 12 * u }}>{cover(78 * u)}<View style={{ flex: 1, gap: 4 * u }}>
      <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontWeight: '700', fontSize: 15 * u, lineHeight: 19 * u }}>{data.title}</Text>
      <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#eee', fontSize: 10 * u, lineHeight: 14 * u }}>{t('Playlist by {name}', { name: data.owner })}</Text>
    </View></View>
    {data.tracks.map(track => <View key={track.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 * u, marginBottom: 7 * u }}>
      <CardImage key={track.artwork} file={track.artwork} size={34 * u} onSettled={onArtworkSettled} /><View style={{ flex: 1, gap: 2 * u }}>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#fff', fontSize: 13 * u, lineHeight: 17 * u }}>{track.title}</Text>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#aaa', fontSize: 11 * u, lineHeight: 14 * u }}>{track.artist}</Text>
      </View>
    </View>)}
    {!data.tracks.length && <Text allowFontScaling={false} style={{ color: '#ddd', fontSize: 14 * u, marginVertical: 25 * u }}>{t("A new playlist, ready for discoveries.")}</Text>}
    <View style={{ marginTop: 'auto', paddingTop: 4 * u, alignItems: 'flex-end' }}>{brand}</View>
  </View>;
}
