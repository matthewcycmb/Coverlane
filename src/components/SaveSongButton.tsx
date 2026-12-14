import { useI18n } from '../lib/i18n';
import { memo, useEffect, useRef } from 'react';
import { Animated, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useCollections, LIKED_SONGS_ID, trackKey, trackRef } from '../lib/collections';
import { usePreferences } from '../lib/preferences';
import { useMotionValue, nativeAnimation } from '../lib/motion';
import { Icon, useTheme } from './ui';
import type { Playlist, Track } from '../lib/types';

export const SaveSongButton = memo(function SaveSongButton({ artist, track, label = 'Save song', color = '#fff', selectedColor }: { artist: Playlist; track: Track; label?: string; color?: string; selectedColor?: string }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const collections = useCollections(); const { reduceMotion } = usePreferences();
  const ref = trackRef(artist, track);
  const liked = !!collections.playlists.find(p => p.id === LIKED_SONGS_ID)?.tracks.some(t => trackKey(t) === trackKey(ref));
  const scale = useMotionValue(1); const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const save = () => {
    if (timer.current) return;
    if (!liked) collections.addTrack(LIKED_SONGS_ID, ref);
    if (!reduceMotion) Animated.sequence([Animated.timing(scale, { toValue: 1.18, duration: 110, useNativeDriver: nativeAnimation }), Animated.spring(scale, { toValue: 1, damping: 12, stiffness: 220, useNativeDriver: nativeAnimation })]).start();
    timer.current = setTimeout(() => {
      timer.current = null;
      router.push({ pathname: '/save-to-playlist', params: { username: ref.username, trackId: ref.trackId, quick: '1' } });
    }, reduceMotion ? 0 : 180);
  };
  return <Pressable pointerEvents="box-only" accessibilityRole="button" accessibilityLabel={t(liked ? '{label}: saved' : '{label}: add to Liked Songs', { label: t(label) })} onPress={save} hitSlop={6} style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}><Animated.View pointerEvents="none" style={{ transform: [{ scale }] }}><Icon name={liked ? 'checkmark-circle' : 'add-circle-outline'} size={30} color={liked ? selectedColor ?? colors.blue : color} /></Animated.View></Pressable>;
});
