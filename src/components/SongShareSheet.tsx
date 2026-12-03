import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Animated, AppState, BackHandler, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Playlist, Track } from '../lib/types';
import { mediaUrl } from '../lib/api';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';
import { sharePanelMetrics, sharingCancelled, songShareLink, storyColors, STORY_STYLES, type StoryStyle } from '../lib/story-share';
import { captureStoryView, prepareStoryVideo, releaseStoryCapture, releaseStoryVideo, shareSongMessage, shareStoryMore, shareStoryToInstagram } from '../lib/story-platform';
import { Icon, IconButton, type IconName } from './ui';
import { StoryBackground, StorySticker } from './StoryCard';
import MotionCover from './MotionCover';
import { RemoteImage } from './RemoteImage';

export function SongShareSheet({ track, artist }: { track: Track; artist: Playlist }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePreferences();
  const metrics = sharePanelMetrics(width, height, insets.top, insets.bottom);
  const [variant, setVariant] = useState<StoryStyle>(track.artwork ? 'artwork' : 'blue');
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [artworkReady, setArtworkReady] = useState(!track.artwork);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const progress = useMotionValue(0), drag = useMotionValue(0);
  const closing = useRef(false), working = useRef(false), alive = useRef(true);
  const systemSheetActive = useRef(false), systemSheetDismissedAt = useRef(0);
  const sticker = useRef<ComponentRef<typeof View>>(null), background = useRef<ComponentRef<typeof View>>(null), canvas = useRef<ComponentRef<typeof View>>(null);
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  const videoJob = useRef<Promise<string | undefined> | undefined>(undefined);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const url = songShareLink(track, artist);
  const previewHeight = expanded ? Math.min(height - insets.top - insets.bottom - 140, (width - 64) * 16 / 9) : metrics.previewHeight;
  const previewWidth = previewHeight * 9 / 16;

  useEffect(() => {
    const enter = Animated.timing(progress, { toValue: 1, duration: reduceMotion ? 0 : 380, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation });
    enter.start();
    return () => enter.stop();
  }, [progress, reduceMotion]);
  useEffect(() => {
    alive.current = true;
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { alive.current = false; subscription.remove(); clearTimeout(copiedTimer.current); };
  }, []);
  useEffect(() => {
    if (!track.video || reduceMotion) return;
    let disposed = false;
    let prepared: string | undefined;
    const job = prepareStoryVideo(mediaUrl(track.video)!, mediaUrl(track.audio)!).then(uri => {
      prepared = uri;
      if (disposed && uri) void releaseStoryVideo(uri);
      return uri;
    }).catch(() => undefined); // Static artwork remains a complete share option.
    videoJob.current = job;
    return () => { disposed = true; videoJob.current = undefined; if (prepared) void releaseStoryVideo(prepared); };
  }, [track.video, track.audio, reduceMotion]);

  const close = useCallback(() => {
    // UIKit's popover-dismiss tap can also reach the React backdrop. Consume
    // that gesture without closing this panel, while still allowing a user to
    // cancel video preparation before the system sheet has been presented.
    if (closing.current || systemSheetActive.current || Date.now() - systemSheetDismissedAt.current < 300) return;
    closing.current = true;
    Animated.timing(progress, { toValue: 0, duration: reduceMotion ? 0 : 280, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeAnimation }).start(({ finished }) => {
      if (finished) { if (router.canGoBack()) router.back(); else router.replace('/'); }
    });
  }, [progress, reduceMotion]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (expanded) setExpanded(false); else close(); return true; });
    return () => subscription.remove();
  }, [close, expanded]);
  /* eslint-disable react-hooks/refs -- PanResponder stores these handlers; refs are read when a gesture starts, never during render. */
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !closing.current && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 80 || g.vy > 0.8) close();
      else Animated.spring(drag, { toValue: 0, damping: 25, stiffness: 230, useNativeDriver: nativeAnimation }).start();
    },
    onPanResponderTerminate: () => drag.setValue(0),
  }), [close, drag]);
  /* eslint-enable react-hooks/refs */

  const choose = (style: StoryStyle) => {
    if (working.current) return;
    setVariant(style); setError('');
    // Keep scrollTo as the sole position owner. Updating contentOffset as well
    // can interrupt this native animation and land on the neighbouring theme.
    carousel.current?.scrollTo({ x: STORY_STYLES.indexOf(style) * (previewWidth + 20), animated: !reduceMotion });
  };
  const run = async (channel: 'copy' | 'stories' | 'messages' | 'whatsapp' | 'more') => {
    if (working.current || closing.current) return;
    working.current = true; setBusy(true); setError('');
    const captures: string[] = [];
    const capture = async (view: ComponentRef<typeof View> | null, pixels: number, pixelsHigh?: number) => {
      if (!view) throw new Error('The song card is still loading. Please try again.');
      const uri = await captureStoryView(view, pixels, pixelsHigh); if (uri) captures.push(uri); return uri;
    };
    try {
      if (channel === 'copy') {
        await Clipboard.setStringAsync(url); setCopied(true);
        clearTimeout(copiedTimer.current); copiedTimer.current = setTimeout(() => { if (alive.current) setCopied(false); }, 2500);
      } else if (channel === 'messages' || channel === 'whatsapp') await shareSongMessage(channel, url);
      else {
        if (!artworkReady) throw new Error('The cover is still loading. Please try again, or use Copy link.');
        // A quick share tap during a theme swipe must capture the whole chosen
        // card, rather than a still-moving or partly clipped neighbouring page.
        if (!expanded) carousel.current?.scrollTo({ x: STORY_STYLES.indexOf(variant) * (previewWidth + 20), animated: false });
        if (channel === 'more') setCapturing(true);
        // Allow native text/image layers to commit before taking either snapshot.
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (!alive.current || closing.current) return;
        if (channel === 'more') {
          const cardImage = await capture(canvas.current, 720, 1280);
          if (!alive.current || closing.current) return;
          systemSheetActive.current = true;
          try { await shareStoryMore(url, cardImage); }
          finally { systemSheetActive.current = false; systemSheetDismissedAt.current = Date.now(); }
        }
        else {
          // Wait for both snapshots even if one fails, so every temporary file
          // is accounted for and released when dismissing during preparation.
          const [stickerImage, backgroundImage] = await Promise.allSettled([capture(sticker.current, 640), capture(background.current, 720, 1280)]);
          if (stickerImage.status === 'rejected') throw stickerImage.reason;
          if (backgroundImage.status === 'rejected') throw backgroundImage.reason;
          const clip = variant === 'artwork' && !reduceMotion ? await videoJob.current : undefined;
          if (!alive.current || closing.current) return;
          await shareStoryToInstagram({ sticker: stickerImage.value, background: backgroundImage.value, video: clip, url, colors: storyColors(variant, track.color) });
        }
      }
    } catch (cause) {
      if (alive.current && !sharingCancelled(cause)) setError(cause instanceof Error ? cause.message : 'Unable to share this song. Please try again.');
    } finally {
      // Instagram copies the pasteboard assets before this resolves. System
      // sharing resolves on dismissal; keep files until the recipient has them.
      captures.forEach(releaseStoryCapture);
      working.current = false; if (alive.current) { setBusy(false); setCapturing(false); }
    }
  };

  const renderPreview = (style: StoryStyle) => <View key={style} style={{ width: previewWidth, height: previewHeight, marginRight: expanded ? 0 : 20 }}>
    <View ref={style === variant ? canvas : undefined} collapsable={false} testID={style === variant ? 'story-preview' : undefined} style={[styles.preview, { width: previewWidth, height: previewHeight }]}>
      <View ref={style === variant ? background : undefined} collapsable={false} style={StyleSheet.absoluteFill}><StoryBackground track={track} variant={style} /></View>
      {style === variant && style === 'artwork' && track.video && foreground && !reduceMotion && !capturing && <MotionCover source={mediaUrl(track.video)!} playing priority={1000} />}
      <View ref={style === variant ? sticker : undefined} collapsable={false} style={{ backgroundColor: 'transparent', padding: 3 }}>
        <StorySticker track={track} artist={artist} width={previewWidth * 0.84} onArtworkReady={() => setArtworkReady(true)} onArtworkError={() => setError('The cover could not load. You can still copy the song link.')} />
      </View>
    </View>
  </View>;

  return <View style={styles.root} accessibilityViewIsModal onAccessibilityEscape={() => expanded ? setExpanded(false) : close()}>
    <Animated.View testID="story-share-backdrop" style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: '#000b' }]}><Pressable accessibilityRole="button" accessibilityLabel="Dismiss song sharing" onPress={close} style={StyleSheet.absoluteFill} /></Animated.View>
    <Animated.View testID="story-share-panel" style={[styles.panel, { width: metrics.panelWidth, paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag) }] }]}>
      <View testID="story-share-handle" {...pan.panHandlers} style={styles.handleArea}><View style={styles.handle} /></View>
      <IconButton name={expanded && !busy ? 'contract-outline' : 'close'} label={expanded && !busy ? 'Collapse story preview' : 'Close song sharing'} color="#ddd" size={19} glass={false} style={styles.close} onPress={() => expanded && !busy ? setExpanded(false) : close()} />
      {expanded ? <View style={{ alignItems: 'center' }}>{renderPreview(variant)}</View> : <ScrollView ref={carousel} horizontal scrollEnabled={!busy} showsHorizontalScrollIndicator={false} snapToInterval={previewWidth + 20} decelerationRate="fast" onContentSizeChange={() => carousel.current?.scrollTo({ x: STORY_STYLES.indexOf(variant) * (previewWidth + 20), animated: false })} contentContainerStyle={{ paddingLeft: (metrics.panelWidth - previewWidth) / 2, paddingRight: (metrics.panelWidth - previewWidth) / 2 - 20 }} onMomentumScrollEnd={e => { const index = Math.round(e.nativeEvent.contentOffset.x / (previewWidth + 20)); setVariant(STORY_STYLES[Math.max(0, Math.min(2, index))]); setError(''); }}>
        {STORY_STYLES.map(renderPreview)}
      </ScrollView>}
      {!expanded && <>
        <View style={styles.songLabel}><Text style={styles.songText}>Song</Text></View>
        <View style={styles.choices}>{STORY_STYLES.map(style => <Pressable key={style} accessibilityRole="radio" accessibilityLabel={`${style === 'artwork' ? 'Reel' : style === 'blue' ? 'Coverlane blue' : 'Midnight'} story background`} accessibilityState={{ selected: variant === style, disabled: busy }} disabled={busy} onPress={() => choose(style)} style={[styles.choice, variant === style && styles.selected]}>
          <View style={styles.swatch}><LinearGradient colors={storyColors(style, track.color)} style={StyleSheet.absoluteFill} />{style === 'artwork' && track.artwork && <RemoteImage file={track.artwork} style={StyleSheet.absoluteFill} />}</View>
        </Pressable>)}<IconButton name="expand-outline" label="Expand story preview" color="#fff" size={20} glass={false} disabled={busy} onPress={() => setExpanded(true)} /></View>
      </>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {busy && <View style={styles.status} accessibilityRole="progressbar" accessibilityLabel="Preparing share"><ActivityIndicator size="small" color="#90B8F0" /></View>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.destinations} contentContainerStyle={{ paddingHorizontal: 8, gap: 4 }}>
        <Destination label={copied ? 'Copied!' : 'Copy link'} accessibilityLabel="Copy song link" icon={copied ? 'checkmark' : 'link'} color="#353535" disabled={busy} onPress={() => void run('copy')} />
        <Destination label="WhatsApp" icon="logo-whatsapp" color="#25d366" disabled={busy} onPress={() => void run('whatsapp')} />
        <Destination label="Stories" accessibilityLabel="Share to Instagram Stories" icon="logo-instagram" instagram disabled={busy} onPress={() => void run('stories')} />
        <Destination label="Messages" icon="chatbubble" color="#34c759" disabled={busy} onPress={() => void run('messages')} />
        <Destination label="More" accessibilityLabel="More sharing options" icon="ellipsis-horizontal" color="#353535" disabled={busy} onPress={() => void run('more')} />
      </ScrollView>
    </Animated.View>
  </View>;
}

function Destination({ label, accessibilityLabel, icon, color, instagram, disabled, onPress }: { label: string; accessibilityLabel?: string; icon: IconName; color?: string; instagram?: boolean; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.destination, { opacity: pressed || disabled ? 0.55 : 1 }]}>
    <View style={[styles.destinationIcon, { backgroundColor: color }]}>{instagram && <LinearGradient colors={['#7232bd', '#c32aa3', '#f46f30', '#ffdc80']} start={{ x: 0.7, y: 0 }} end={{ x: 0.2, y: 1 }} style={StyleSheet.absoluteFill} />}<Icon name={icon} size={29} color="#fff" /></View><Text style={styles.destinationText}>{label}</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8 },
  panel: { backgroundColor: '#202020', borderRadius: 32, overflow: 'hidden' },
  handleArea: { height: 22, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#ffffff40' },
  close: { position: 'absolute', top: 19, right: 8, width: 32, height: 32, zIndex: 4 },
  preview: { overflow: 'hidden', borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111' },
  songLabel: { alignSelf: 'center', backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 7, borderRadius: 22, marginTop: 16 },
  songText: { color: '#111', fontWeight: '700', fontSize: 12 },
  choices: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, marginVertical: 4 },
  choice: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  selected: { borderColor: '#fff', borderWidth: 2 },
  swatch: { width: 28, height: 28, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff44' },
  destinations: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff16', flexGrow: 0, marginTop: 4 },
  destination: { width: 66, paddingTop: 16, paddingBottom: 14, alignItems: 'center', gap: 8 },
  destinationIcon: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  destinationText: { color: '#fff', fontSize: 10, fontWeight: '500' },
  error: { fontSize: 12, lineHeight: 17, color: '#d3e4ff', paddingHorizontal: 20, paddingVertical: 8 },
  status: { alignItems: 'center', paddingVertical: 5 },
});
