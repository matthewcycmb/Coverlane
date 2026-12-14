import { useI18n } from '../lib/i18n';
import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import { RemoteImage } from './RemoteImage';
import { Icon } from './ui';
import { AppLogo } from './AppLogo';
import type { Playlist, Track } from '../lib/types';
import { profileStoryArtwork, profileStoryColors, storyColors, type StoryStyle } from '../lib/story-share';

export function ProfileStoryBackground({ artist, variant, onArtworkReady, onArtworkError }: { artist: Playlist; variant: StoryStyle; onArtworkReady?: () => void; onArtworkError?: () => void }) {
  const { banner } = profileStoryArtwork(artist);
  useEffect(() => { if (variant !== 'artwork' || !banner) onArtworkReady?.(); }, [variant, banner, onArtworkReady]);
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
    <LinearGradient colors={profileStoryColors(variant, artist.tracks[0]?.color)} style={StyleSheet.absoluteFill} />
    {/* Reel posters can contain baked-in letterboxing. Crop the decorative
        backdrop into its centre; the sharp banner and avatar retain their framing. */}
    {variant === 'artwork' && banner && <><RemoteImage file={banner} blurRadius={40} style={[StyleSheet.absoluteFill, { transform: [{ scale: 2 }], opacity: .7 }]} transition={0} onLoad={onArtworkReady} onError={onArtworkError} /><LinearGradient colors={['#00000010', '#0b0b0be8']} style={StyleSheet.absoluteFill} /></>}
  </View>;
}

export function ProfileStorySticker({ artist, width, onArtworkReady, onArtworkError }: {
  artist: Playlist; width: number; onArtworkReady?: () => void; onArtworkError?: () => void;
}) {
  const { t, locale } = useI18n();
  const unit = width / 280;
  const { banner, avatar } = profileStoryArtwork(artist);
  const [loaded, setLoaded] = useState<string[]>([]);
  const ready = (!banner || loaded.includes(banner)) && (!avatar || loaded.includes(avatar));
  useEffect(() => { if (ready) onArtworkReady?.(); }, [ready, onArtworkReady]);
  const markLoaded = (file: string) => setLoaded(current => current.includes(file) ? current : [...current, file]);
  const stats = [
    { value: artist.tracks.length.toLocaleString(locale), label: t('Tracks') },
    { value: artist.followers || '—', label: t(artist.source === 'tiktok' ? 'TikTok followers' : 'IG followers') },
    { value: artist.monthlyListeners?.toLocaleString(locale) ?? '—', label: t('Monthly listeners') },
  ];
  return <View testID="story-profile-sticker" style={{ width, backgroundColor: '#101010f5', borderRadius: 18 * unit, borderWidth: .7 * unit, borderColor: '#ffffff42', overflow: 'hidden' }}>
    <View style={{ height: 165 * unit, backgroundColor: '#28384e' }}>
      {banner && <RemoteImage file={banner} allowDownscaling={false} transition={0} priority="high" style={StyleSheet.absoluteFill} onLoad={() => markLoaded(banner)} onError={onArtworkError} />}
    </View>
    <View style={{ paddingHorizontal: 16 * unit, paddingBottom: 10 * unit }}>
      <View style={{ width: 70 * unit, height: 70 * unit, borderRadius: 35 * unit, borderWidth: 3 * unit, borderColor: '#101010', marginTop: -37 * unit, backgroundColor: '#28384e', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {avatar ? <RemoteImage file={avatar} allowDownscaling={false} transition={0} priority="high" style={StyleSheet.absoluteFill} onLoad={() => markLoaded(avatar)} onError={onArtworkError} /> : <Icon name="person" size={36 * unit} color="#90B8F0" />}
      </View>
      <View style={{ paddingHorizontal: 5 * unit }}>
        <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontSize: 23 * unit, lineHeight: 28 * unit, fontWeight: '700', marginTop: 7 * unit }}>{artist.name}</Text>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#b7b7b7', fontSize: 11 * unit, lineHeight: 16 * unit, marginTop: 5 * unit }}>@{artist.username}</Text>
        {!!artist.biography && <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontSize: 12 * unit, lineHeight: 16 * unit, marginTop: 7 * unit }}>{artist.biography}</Text>}
        <View style={{ flexDirection: 'row', gap: 5 * unit, marginTop: 20 * unit, marginBottom: 20 * unit }}>{stats.map(stat => <View key={stat.label} style={{ flex: 1, gap: 3 * unit }}>
          <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={.7} numberOfLines={1} style={{ color: '#fff', fontSize: 18 * unit, lineHeight: 23 * unit, fontWeight: '700' }}>{stat.value}</Text>
          <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={.7} numberOfLines={1} style={{ color: '#b7b7b7', fontSize: 10 * unit, lineHeight: 13 * unit }}>{stat.label}</Text>
        </View>)}</View>
      </View>
      <LinearGradient colors={['#9dceff', '#79b4f8', '#9dceff']} style={{ height: 37 * unit, borderRadius: 22 * unit, borderWidth: .6 * unit, borderColor: '#cce9ff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 * unit }}>
        <Icon name="play" color="#07121f" size={16 * unit} /><Text allowFontScaling={false} style={{ color: '#07121f', fontSize: 14 * unit, fontWeight: '700' }}>{t('Open playlist')}</Text>
      </LinearGradient>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5 * unit, marginTop: 10 * unit }}>
        <AppLogo size={20 * unit} /><Text allowFontScaling={false} style={{ color: '#fff', fontSize: 14 * unit, fontWeight: '700' }}>Coverlane</Text>
      </View>
    </View>
  </View>;
}

export function StoryBackground({ track, variant }: { track: Track; variant: StoryStyle }) {
  if (variant === 'transparent') return null;
  return <View style={StyleSheet.absoluteFill}>
    <LinearGradient colors={storyColors(variant, track.color)} style={StyleSheet.absoluteFill} />
    {variant === 'artwork' && track.artwork && <><RemoteImage file={track.artwork} allowDownscaling={false} style={StyleSheet.absoluteFill} transition={0} /><LinearGradient colors={['#00000015', '#00000055']} style={StyleSheet.absoluteFill} /></>}
  </View>;
}

/** The same layout is previewed and exported, including its real transparency. */
export function StorySticker({ track, artist, width, onArtworkReady, onArtworkError, artworkRef, motion, solidFrame = false }: {
  track: Track; artist: Playlist; width: number; onArtworkReady?: () => void; onArtworkError?: () => void; artworkRef?: Ref<ComponentRef<typeof View>>; motion?: ReactNode; solidFrame?: boolean;
}) {
  const unit = width / 280;
  return <View testID="story-song-sticker" style={{ width, padding: 16 * unit, backgroundColor: solidFrame ? '#101010' : '#101010e8', borderRadius: 6 * unit }}>
    <View ref={artworkRef} collapsable={false} style={{ width: '100%', aspectRatio: 1, borderRadius: 4 * unit, overflow: 'hidden', backgroundColor: '#28384e', alignItems: 'center', justifyContent: 'center' }}>
      {track.artwork ? <RemoteImage file={track.artwork} allowDownscaling={false} transition={0} priority="high" style={StyleSheet.absoluteFill} onLoad={onArtworkReady} onError={onArtworkError} /> : <Icon name="musical-notes" size={66 * unit} color="#90B8F0" />}
      {motion}
    </View>
    <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#fff', fontSize: 20 * unit, lineHeight: 25 * unit, fontWeight: '700', marginTop: 14 * unit }}>{track.title}</Text>
    <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#ffffffb8', fontSize: 16 * unit, lineHeight: 22 * unit, marginTop: 3 * unit }}>{artist.name}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * unit, marginTop: 20 * unit }}>
      <AppLogo size={18 * unit} />
      <Text allowFontScaling={false} style={{ color: '#fff', fontSize: 13 * unit, fontWeight: '700' }}>Coverlane</Text>
    </View>
  </View>;
}
