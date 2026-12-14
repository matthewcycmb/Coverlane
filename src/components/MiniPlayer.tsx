import { useI18n } from '../lib/i18n';
import { useMotionValue, nativeAnimation } from '../lib/motion';
import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';
import { SongCover } from './SongCover';
import type { Track } from '../lib/types';
import { Artwork, IconButton, useTheme, useThemeStyles, type ThemeColors } from './ui';
import { BOTTOM_NAV_CONTENT_HEIGHT } from './BottomNav';

type TrackLabel = { id: string; title: string; artwork: string | null; artist?: string; track?: Track };
function CrossfadeLabel({ current }: { current: TrackLabel }) {
  const styles = useThemeStyles(makeStyles);
  const { reduceMotion } = usePreferences();
  const [previous, setPrevious] = useState<TrackLabel>();
  const latest = useRef(current);
  const { id, title, artwork, artist, track } = current;
  const fade = useMotionValue(1);
  useEffect(() => {
    if (latest.current.id === id) {
      // A metadata refresh cancels the preceding effect's animation. Settle it
      // before returning so the outgoing title cannot remain half-visible.
      latest.current = { id, title, artwork, artist, track };
      fade.setValue(1); setPrevious(undefined);
      return;
    }
    fade.stopAnimation();
    // The outgoing snapshot is intentionally retained only for the crossfade.
    setPrevious(latest.current);
    latest.current = { id, title, artwork, artist, track };
    fade.setValue(reduceMotion ? 1 : 0);
    const animation = Animated.timing(fade, { toValue: 1, duration: reduceMotion ? 0 : 340, useNativeDriver: nativeAnimation });
    animation.start(({ finished }) => { if (finished) setPrevious(undefined); });
    return () => animation.stop();
  }, [id, title, artwork, artist, track, fade, reduceMotion]);
  const label = (item: TrackLabel, current = false) => <>{current && item.track ? <SongCover track={item.track} size={40} style={{ borderRadius: 4 }} /> : <Artwork file={item.artwork} size={40} style={{ borderRadius: 4 }} />}<View style={{ flex: 1, gap: 2 }}><Text numberOfLines={1} style={styles.title}>{item.title}</Text><Text numberOfLines={1} style={styles.artist}>{item.artist}</Text></View></>;
  return <View style={{ flex: 1, height: 40 }}>
    {previous && <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.label, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>{label(previous)}</Animated.View>}
    <Animated.View style={[styles.label, { opacity: fade }]}>{label(current, true)}</Animated.View>
  </View>;
}
export function MiniPlayer({ embedded = false, bottom }: { embedded?: boolean; bottom?: number }) {
  const { t } = useI18n();
  const styles = useThemeStyles(makeStyles);
  const { colors } = useTheme();
  const { track, artist, status, playbackRequested, toggle, next } = usePlayer();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (!track || path === '/import') return null;
  const open = (queue = false) => { Keyboard.dismiss(); if (path !== '/player') router.push({ pathname: '/player', params: queue ? { queue: '1' } : {} }); };
  return <View style={embedded ? styles.embedded : [styles.wrap, { bottom: bottom ?? Math.max(insets.bottom, 12) + BOTTOM_NAV_CONTENT_HEIGHT }]} testID="mini-player">
    {/* The complete visible card is a target, including its padding/progress.
        Separate controls above it keep their own actions and never open twice. */}
    <Pressable accessibilityRole="button" accessibilityLabel={t('Open now playing')} onPress={() => open()} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={styles.body}>
      <View pointerEvents="none" style={styles.track}>
        <CrossfadeLabel current={{ id: `${artist?.username}:${track.id}`, title: track.title, artwork: track.artwork, artist: artist?.name, track }} />
      </View>
      <IconButton name="list-outline" label={t("Open queue")} onPress={() => open(true)} color={embedded ? colors.text : colors.playerText} glass={false} size={23} hitSlop={0} style={styles.control} />
      <IconButton name="play-skip-forward" label={t("Next track")} onPress={next} color={embedded ? colors.text : colors.playerText} glass={false} size={22} hitSlop={0} style={styles.control} />
      <IconButton name={playbackRequested ? 'pause' : 'play'} label={t(playbackRequested ? 'Pause' : 'Play')} onPress={toggle} color={embedded ? colors.text : colors.playerText} glass={false} size={28} hitSlop={0} style={styles.control} />
    </View>
    <View pointerEvents="none" style={styles.progress}><View style={{ height: 2, borderRadius: 1, backgroundColor: colors.accent, width: `${Math.min(100, status.currentTime / (status.duration || 1) * 100)}%` }} /></View>
  </View>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { position: 'absolute', left: 8, right: 8, maxWidth: 720, alignSelf: 'center', marginHorizontal: 'auto', backgroundColor: colors.player, borderRadius: 8, overflow: 'hidden' },
  embedded: { flex: 1, justifyContent: 'center', overflow: 'hidden' },
  body: { height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  track: { flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 5 },
  label: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: Platform.OS === 'ios' ? colors.text : colors.playerText, fontWeight: '500', fontSize: 14, lineHeight: 18 }, artist: { color: Platform.OS === 'ios' ? colors.muted : colors.playerMuted, fontSize: 13, lineHeight: 17 },
  control: { width: 44, height: 44 }, progress: { height: 2, backgroundColor: colors.playerText + '40', marginHorizontal: 8 },
});
