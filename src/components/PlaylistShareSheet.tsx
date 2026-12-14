import { useI18n } from '../lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, BackHandler, Easing, PanResponder, PixelRatio, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';
import { sharingCancelled, storyRenderWidth, STORY_EXPORT } from '../lib/story-share';
import { captureStoryView, releaseStoryCapture, shareSongMessage, shareStoryMore, shareStoryToInstagram, shareStoryToWhatsApp } from '../lib/story-platform';
import { PLAYLIST_STORY_LAYOUTS, PLAYLIST_STORY_TONES, playlistArtworkFiles, playlistShareMetrics, playlistStoryColors, type PlaylistShareData, type PlaylistStoryLayout, type PlaylistStoryTone } from '../lib/playlist-share';
import { IconButton } from './ui';
import { PlaylistStorySticker } from './PlaylistStoryCard';
import { ShareDestination } from './ShareDestination';

type Channel = 'copy' | 'stories' | 'whatsapp' | 'messages' | 'status' | 'more';

async function waitForArtwork(files: string[], settled: Set<string>, active: () => boolean) {
  const started = Date.now();
  while (files.some(file => !settled.has(file))) {
    if (!active()) return;
    if (Date.now() - started > 8000) throw new Error('The artwork is still loading. Please try again, or use Copy link.');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

/** Previewing a private playlist does not publish it. Its link is made only
 * after the listener chooses a sharing destination. */
export function PlaylistShareSheet({ data, getUrl }: { data: PlaylistShareData; getUrl: () => Promise<string> }) {
  const { t, errorText } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePreferences();
  const [layout, setLayout] = useState<PlaylistStoryLayout>('tracks');
  const [tone, setTone] = useState<PlaylistStoryTone>('colour');
  const [expanded, setExpanded] = useState(false);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [copied, setCopied] = useState(false), [error, setError] = useState('');
  const metrics = playlistShareMetrics(width, height - (error ? 64 : 0), insets.top, insets.bottom);
  const busy = channel !== null;
  const progress = useMotionValue(0), drag = useMotionValue(0);
  const alive = useRef(true), closing = useRef(false), working = useRef(false);
  const systemSheet = useRef(false), systemDismissedAt = useRef(0);
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  const selectedLayout = useRef<PlaylistStoryLayout>('tracks');
  const canvas = useRef<ComponentRef<typeof View>>(null), background = useRef<ComponentRef<typeof View>>(null), sticker = useRef<ComponentRef<typeof View>>(null);
  const settledImages = useRef(new Set<string>());
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const colors = playlistStoryColors(tone, data.colour);
  const renderWidth = storyRenderWidth(PixelRatio.get()), renderHeight = renderWidth * 16 / 9;

  useEffect(() => {
    alive.current = true;
    const animation = Animated.timing(progress, { toValue: 1, duration: reduceMotion ? 0 : 360, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation });
    animation.start();
    return () => { alive.current = false; animation.stop(); clearTimeout(copiedTimer.current); };
  }, [progress, reduceMotion]);

  const close = useCallback(() => {
    if (closing.current || systemSheet.current || Date.now() - systemDismissedAt.current < 300) return;
    closing.current = true;
    Animated.timing(progress, { toValue: 0, duration: reduceMotion ? 0 : 260, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeAnimation }).start(({ finished }) => {
      if (finished) { if (router.canGoBack()) router.back(); else router.replace('/library'); }
    });
  }, [progress, reduceMotion]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (expanded) setExpanded(false); else close(); return true; });
    return () => subscription.remove();
  }, [close, expanded]);
  /* eslint-disable react-hooks/refs -- Gesture handlers read refs at gesture time, not during render. */
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !closing.current && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 80 || g.vy > .8) close();
      else Animated.spring(drag, { toValue: 0, damping: 25, stiffness: 230, useNativeDriver: nativeAnimation }).start();
    },
    onPanResponderTerminate: () => drag.setValue(0),
  }), [close, drag]);
  /* eslint-enable react-hooks/refs */

  useEffect(() => { carousel.current?.scrollTo({ x: selectedLayout.current === 'cover' ? metrics.coverOffset : 0, animated: false }); }, [metrics.coverOffset, expanded]);
  const chooseLayout = (next: PlaylistStoryLayout) => {
    if (working.current) return;
    selectedLayout.current = next;
    setLayout(next); setError('');
    carousel.current?.scrollTo({ x: next === 'cover' ? metrics.coverOffset : 0, animated: !reduceMotion });
  };

  const run = async (destination: Channel) => {
    if (working.current || closing.current) return;
    working.current = true; setChannel(destination); setError('');
    const captures: string[] = [];
    const active = () => alive.current && !closing.current;
    const capture = async (view: ComponentRef<typeof View> | null, w: number, h?: number) => {
      if (!view) throw new Error('The sharing card is still loading. Please try again.');
      const uri = await captureStoryView(view, w, h); captures.push(uri); return uri;
    };
    const withSystemSheet = async (action: () => Promise<unknown>) => {
      systemSheet.current = true;
      try { await action(); } finally { systemSheet.current = false; systemDismissedAt.current = Date.now(); }
    };
    try {
      const url = await getUrl();
      if (!active()) return;
      if (destination === 'copy') {
        await Clipboard.setStringAsync(url); setCopied(true);
        clearTimeout(copiedTimer.current); copiedTimer.current = setTimeout(() => { if (alive.current) setCopied(false); }, 2500);
      } else if (destination === 'messages' || destination === 'whatsapp') {
        await withSystemSheet(() => shareSongMessage(destination, url));
      } else {
        await waitForArtwork(playlistArtworkFiles(data, layout), settledImages.current, active);
        // Export the selected design from a stable native view, independent of
        // the carousel's current swipe position or the preview's small size.
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (!active()) return;
        if (destination === 'stories') {
          const images = await Promise.allSettled([capture(sticker.current, STORY_EXPORT.stickerWidth), capture(background.current, STORY_EXPORT.width, STORY_EXPORT.height)]);
          if (images[0].status === 'rejected') throw images[0].reason;
          if (images[1].status === 'rejected') throw images[1].reason;
          const assets = { sticker: images[0].value, background: images[1].value, url, colors };
          if (active()) await withSystemSheet(() => shareStoryToInstagram(assets));
        } else {
          const image = await capture(canvas.current, STORY_EXPORT.width, STORY_EXPORT.height);
          if (active()) await withSystemSheet(() => destination === 'status' ? shareStoryToWhatsApp(url, image) : shareStoryMore(url, image, data.title));
        }
      }
    } catch (cause) {
      if (active() && !sharingCancelled(cause)) setError(errorText(cause, 'Unable to share. Please try again.'));
    } finally {
      captures.forEach(releaseStoryCapture);
      working.current = false; if (alive.current) setChannel(null);
    }
  };

  const preview = (design: PlaylistStoryLayout, w: number, h: number) => <View style={{ width: w, height: h, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', backgroundColor: colors[0] }}>
    <LinearGradient colors={colors} style={StyleSheet.absoluteFill} />
    <PlaylistStorySticker data={data} layout={design} tone={tone} width={w * (design === 'cover' ? .89 : .94)} />
  </View>;
  const largeHeight = Math.max(110, Math.min(height - insets.top - Math.max(insets.bottom, 16) - 200 - (error ? 64 : 0), (width - 56) * 16 / 9));

  return <View style={styles.root} accessibilityViewIsModal onAccessibilityEscape={() => expanded ? setExpanded(false) : close()}>
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: '#000a' }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Dismiss playlist sharing")} onPress={close} style={StyleSheet.absoluteFill} /></Animated.View>
    <Animated.View testID="playlist-share-panel" style={[styles.panel, { width: metrics.panelWidth, paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag) }] }]}>
      <BlurView intensity={65} tint="dark" style={StyleSheet.absoluteFill} /><View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#202020dd' }]} />
      <View testID="playlist-share-handle" {...pan.panHandlers} style={styles.handleArea}><View style={styles.handle} /></View>
      <IconButton name={expanded ? 'contract-outline' : 'close'} label={t(expanded ? 'Collapse playlist preview' : 'Close playlist sharing')} color="#ddd" glass={false} size={18} style={styles.close} onPress={() => expanded ? setExpanded(false) : close()} />
      {expanded ? <View style={{ alignItems: 'center' }}>{preview(layout, largeHeight * 9 / 16, largeHeight)}</View> : <ScrollView ref={carousel} testID="playlist-card-carousel" horizontal scrollEnabled={!busy} showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToOffsets={[0, metrics.coverOffset]} disableIntervalMomentum
        contentContainerStyle={{ paddingLeft: (metrics.panelWidth - metrics.trackWidth) / 2, paddingRight: (metrics.panelWidth - metrics.coverWidth) / 2, alignItems: 'flex-end', gap: 20 }}
        scrollEventThrottle={32} onScroll={e => { if (!working.current) {
          const next = e.nativeEvent.contentOffset.x > metrics.coverOffset / 2 ? 'cover' : 'tracks';
          if (selectedLayout.current !== next) { selectedLayout.current = next; setLayout(next); setError(''); }
        } }}>
        {PLAYLIST_STORY_LAYOUTS.map(design => <Pressable key={design} accessibilityRole="button" accessibilityLabel={t(design === 'tracks' ? 'Preview track list card' : 'Preview cover card')} accessibilityState={{ selected: layout === design, disabled: busy }} disabled={busy} onPress={() => chooseLayout(design)} style={{ height: metrics.previewHeight, justifyContent: 'flex-end' }}>
          {preview(design, design === 'tracks' ? metrics.trackWidth : metrics.coverWidth, design === 'tracks' ? metrics.trackWidth : metrics.previewHeight)}
        </Pressable>)}
      </ScrollView>}
      <View style={styles.choices}>{PLAYLIST_STORY_TONES.map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={t(value === 'colour' ? 'Colour playlist background' : value === 'gradient' ? 'Gradient playlist background' : 'Dark playlist background')} aria-checked={tone === value} accessibilityState={{ checked: tone === value, disabled: busy }} disabled={busy} onPress={() => { setTone(value); setError(''); }} style={styles.choice}>
        <View style={[styles.swatch, { borderColor: tone === value ? '#fff' : '#ffffff44', borderWidth: tone === value ? 2 : 1.5 }]}><LinearGradient colors={playlistStoryColors(value, data.colour)} style={StyleSheet.absoluteFill} /></View>
      </Pressable>)}<IconButton name={expanded ? 'contract-outline' : 'expand-outline'} label={t(expanded ? 'Reduce playlist preview' : 'Expand playlist preview')} color="#eee" glass={false} size={20} disabled={busy} onPress={() => setExpanded(!expanded)} /></View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <ScrollView testID="playlist-share-destinations" horizontal showsHorizontalScrollIndicator={false} style={styles.destinations} contentContainerStyle={{ paddingHorizontal: 6, gap: 2 }}>
        <ShareDestination label={t(copied ? 'Copied!' : 'Copy link')} accessibilityLabel={t(copied ? 'Playlist link copied' : 'Copy playlist link')} icon={copied ? 'checkmark' : 'link'} disabled={busy} onPress={() => void run('copy')} />
        <ShareDestination label="WhatsApp" icon="logo-whatsapp" color="#25d366" disabled={busy} onPress={() => void run('whatsapp')} />
        <ShareDestination label={t(channel === 'stories' ? 'Preparing…' : 'Stories')} accessibilityLabel={t("Share to Instagram Stories")} icon="logo-instagram" instagram disabled={busy} onPress={() => void run('stories')} />
        <ShareDestination label={t("Messages")} icon="chatbubble" color="#34c759" disabled={busy} onPress={() => void run('messages')} />
        <ShareDestination label={t(channel === 'status' ? 'Preparing…' : 'Status')} accessibilityLabel={t("Share card to WhatsApp")} icon="add-circle-outline" color="#25d366" disabled={busy} onPress={() => void run('status')} />
        <ShareDestination label={t(channel === 'more' ? 'Preparing…' : 'More')} accessibilityLabel={t("More sharing options")} icon="ellipsis-horizontal" disabled={busy} onPress={() => void run('more')} />
      </ScrollView>
    </Animated.View>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: -renderWidth - 100, top: 0 }}>
      <View ref={canvas} collapsable={false} style={{ width: renderWidth, height: renderHeight, alignItems: 'center', justifyContent: 'center' }}>
        <View ref={background} collapsable={false} style={StyleSheet.absoluteFill}><LinearGradient colors={colors} style={StyleSheet.absoluteFill} /></View>
        <View ref={sticker} collapsable={false} style={{ padding: 3, backgroundColor: 'transparent' }}><PlaylistStorySticker data={data} layout={layout} tone={tone} width={renderWidth * .88} onArtworkSettled={file => settledImages.current.add(file)} /></View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8 },
  panel: { backgroundColor: '#242424', borderRadius: 34, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#ffffff26' },
  handleArea: { height: 22, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: '#ffffff40' },
  close: { position: 'absolute', right: 5, top: 18, width: 30, height: 30, zIndex: 1 },
  choices: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  choice: { width: 46, height: 48, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15, overflow: 'hidden' },
  destinations: { flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff18' },
  error: { color: '#d3e4ff', fontSize: 12, lineHeight: 16, paddingHorizontal: 18, paddingBottom: 10 },
});
