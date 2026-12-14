import { useI18n } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { Animated, AppState, BackHandler, Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork, Icon, IconButton } from './ui';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';
import { clockTime } from '../lib/api';
import { islandMetrics as metrics, islandSpring, showsIsland } from '../lib/islandcn';

/** One shared transport surface. It never creates an audio/video player. */
export function NowPlayingIsland() {
  const path = usePathname();
  const { drawerOpen } = usePreferences();
  // Keep one island across browsing routes. A pathname key remounted the
  // artwork and meter on every tab/stack change, restarting their animations.
  // Modal routes still unmount it so the player sheet travels as one surface.
  return showsIsland(path) && !drawerOpen ? <IslandActivity /> : null;
}

function IslandActivity() {
  const { t, errorText } = useI18n();
  const player = usePlayer();
  const { track, artist, status, playbackRequested } = player;
  const { reduceMotion } = usePreferences();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const open = expanded && !!track;
  const expandedWidth = Math.min(metrics.expandedWidth, width - metrics.sideInset * 2);
  // Preserve legibility for larger accessibility text without clipping controls.
  const expandedHeight = metrics.expandedHeight + Math.max(0, Math.min(fontScale, 2) - 1) * 44;
  const shapeWidth = useMotionValue(track ? metrics.compactWidth : metrics.idleWidth);
  const shapeHeight = useMotionValue(metrics.compactHeight);
  const corner = useMotionValue(metrics.compactHeight / 2);
  const reveal = useMotionValue(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state !== 'active') setExpanded(false);
    });
    const keyboard = Keyboard.addListener('keyboardDidShow', () => setExpanded(false));
    return () => { subscription.remove(); keyboard.remove(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setExpanded(false); return true; });
    return () => subscription.remove();
  }, [open]);

  const active = !!track;
  useEffect(() => {
    const values: [Animated.Value, number][] = [
      [shapeWidth, open ? expandedWidth : active ? metrics.compactWidth : metrics.idleWidth],
      [shapeHeight, open ? expandedHeight : metrics.compactHeight],
      [corner, open ? metrics.expandedRadius : metrics.compactHeight / 2],
    ];
    // Retarget directly; stopping the spring first would throw away its velocity.
    const animations = values.map(([value, toValue]) => reduceMotion
      ? Animated.timing(value, { toValue, duration: 0, useNativeDriver: false })
      : Animated.spring(value, { toValue, ...islandSpring(open ? 'expand' : 'collapse'), useNativeDriver: false, isInteraction: false }));
    const animation = Animated.parallel([...animations, Animated.timing(reveal, { toValue: open ? 1 : 0, duration: reduceMotion ? 0 : open ? 180 : 120, useNativeDriver: nativeAnimation, isInteraction: false })]);
    animation.start();
    // Subsequent springs retarget these values. Unmounting their views detaches
    // the animation; no render loop or per-frame React state is involved.
  }, [active, open, expandedWidth, expandedHeight, shapeWidth, shapeHeight, corner, reveal, reduceMotion]);
  useEffect(() => () => { shapeWidth.stopAnimation(); shapeHeight.stopAnimation(); corner.stopAnimation(); reveal.stopAnimation(); }, [shapeWidth, shapeHeight, corner, reveal]);

  const expand = () => { Keyboard.dismiss(); setExpanded(true); };
  const fullPlayer = () => { setExpanded(false); router.push('/player'); };
  const duration = status.duration || track?.duration || 0;
  const progress = duration > 0 ? Math.max(0, Math.min(1, status.currentTime / duration)) : 0;
  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
    {open && <Pressable accessibilityRole="button" accessibilityLabel={t("Dismiss now-playing island")} onPress={() => setExpanded(false)} style={StyleSheet.absoluteFill} />}
    <View pointerEvents="box-none" style={[styles.anchor, { top: insets.top + 4 }]}>
      <Animated.View testID="now-playing-island" onAccessibilityEscape={() => setExpanded(false)} accessibilityViewIsModal={open} style={[styles.shell, { width: shapeWidth, height: shapeHeight, borderRadius: corner }]}>
        <Animated.View pointerEvents={open ? 'none' : 'auto'} accessibilityElementsHidden={open || !track} importantForAccessibility={open || !track ? 'no-hide-descendants' : 'auto'} style={[styles.compact, { opacity: reveal.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 0, 0] }) }]}>
          {track && <Pressable testID="island-compact" accessibilityRole="button" accessibilityLabel={t("Expand now-playing island")} accessibilityHint={`${track.title}, ${artist?.name || ''}`} onPress={expand} onLongPress={expand} delayLongPress={260} hitSlop={{ top: 4, bottom: 4 }} style={styles.compactButton}>
            <Artwork file={track.artwork} priority="high" size={22} style={{ borderRadius: 6 }} />
            <PlaybackMeter playing={foreground && status.playing} reduced={reduceMotion} />
          </Pressable>}
        </Animated.View>
        {track && <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} testID="island-expanded" style={[styles.expanded, { width: expandedWidth, height: expandedHeight, opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }]}>
          <View style={styles.topRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Open full player from island")} accessibilityValue={{ text: `${track.title} · ${artist?.name || ''}` }} onPress={fullPlayer} style={styles.metadata}>
              <Artwork file={track.artwork} priority="high" size={metrics.artwork} style={{ borderRadius: metrics.artworkRadius }} />
              <TrackTitle key={`${artist?.username}:${track.id}`} title={track.title} artist={artist?.name || ''} reduced={reduceMotion} />
            </Pressable>
            <IconButton name="chevron-up" label={t("Collapse now-playing island")} glass={false} color="#aaa" size={20} onPress={() => setExpanded(false)} style={styles.collapse} />
          </View>
          <View style={styles.progressRow}>
            <Text testID="island-elapsed" style={styles.time}>{clockTime(status.currentTime)}</Text>
            <View testID="island-progress" accessibilityRole="progressbar" accessibilityLabel={t("Island song progress")} accessibilityValue={{ min: 0, max: Math.ceil(duration), now: Math.floor(status.currentTime) }} style={styles.rail}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
            <Text style={[styles.time, { textAlign: 'right' }]}>-{clockTime(Math.max(0, duration - status.currentTime))}</Text>
          </View>
          <View style={styles.transport}>
            <IconButton name="play-skip-back" label={t("Island previous track")} glass={false} color="#fff" size={29} onPress={player.previous} style={styles.transportButton} />
            <IconButton name={playbackRequested ? 'pause' : 'play'} label={t(playbackRequested ? 'Island pause' : 'Island play')} glass={false} color="#fff" size={30} onPress={player.toggle} style={styles.transportButton} />
            <IconButton name="play-skip-forward" label={t("Island next track")} glass={false} color="#fff" size={29} onPress={player.next} style={styles.transportButton} />
          </View>
          {!!player.error && <Text accessibilityRole="alert" style={styles.error} numberOfLines={1}>{errorText(player.error)}</Text>}
        </Animated.View>}
      </Animated.View>
    </View>
  </View>;
}

function TrackTitle({ title, artist, reduced }: { title: string; artist: string; reduced: boolean }) {
  const fade = useMotionValue(reduced ? 1 : 0);
  useEffect(() => {
    const animation = Animated.timing(fade, { toValue: 1, duration: reduced ? 0 : 220, useNativeDriver: nativeAnimation, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [fade, reduced]);
  return <Animated.View style={{ flex: 1, gap: 2, opacity: fade }}><Text testID="island-title" numberOfLines={1} maxFontSizeMultiplier={2} style={styles.title}>{title}</Text><Text numberOfLines={1} maxFontSizeMultiplier={2} style={styles.artist}>{artist}</Text></Animated.View>;
}

/** Playback activity indicator, not an audio-amplitude measurement. */
function PlaybackMeter({ playing, reduced }: { playing: boolean; reduced: boolean }) {
  const pulse = useMotionValue(0);
  useEffect(() => {
    pulse.setValue(0);
    if (!playing || reduced) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 430, useNativeDriver: nativeAnimation, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: 510, useNativeDriver: nativeAnimation, isInteraction: false }),
    ]));
    animation.start(); return () => animation.stop();
  }, [playing, reduced, pulse]);
  if (!playing) return <View style={styles.meter}><Icon name="pause" size={17} color="#90B8F0" /></View>;
  return <View accessible={false} style={styles.meter}>{[0.5, 1, 0.7, 0.4, 0.6, 0.35].map((height, index) => <Animated.View key={index} style={{ width: 2.4, height: 17 * height, borderRadius: 1.2, backgroundColor: '#90B8F0', transform: [{ scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: index % 2 ? [0.45, 1] : [1, 0.45] }) }] }} />)}</View>;
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  shell: { backgroundColor: '#000', borderWidth: 0.5, borderColor: '#ffffff25', overflow: 'hidden', borderCurve: 'continuous' },
  compact: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  compactButton: { width: metrics.compactWidth, height: metrics.compactHeight, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  expanded: { position: 'absolute', top: 0, left: 0, paddingHorizontal: metrics.padding, paddingTop: 18, paddingBottom: 12, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metadata: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: metrics.artwork },
  title: { color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: '600' },
  artist: { color: '#898989', fontSize: 16, lineHeight: 20 },
  collapse: { width: 44, height: 44, marginRight: -10 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 22 },
  time: { color: '#898989', fontSize: 11, fontVariant: ['tabular-nums'], width: 33 },
  rail: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#ffffff33', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
  transport: { flexDirection: 'row', justifyContent: 'center', gap: 27.5 },
  transportButton: { width: 46, height: 44 },
  meter: { width: 24, height: 20, flexDirection: 'row', gap: 1.9, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#ffb5b5', fontSize: 11, position: 'absolute', bottom: 2, left: 24, right: 24, textAlign: 'center' },
});
