import { useI18n } from '../lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, AppState, BackHandler, Easing, PanResponder, PixelRatio, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Playlist, Track } from '../lib/types';
import { mediaUrl } from '../lib/api';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';
import { profileShareLink, profileStoryArtwork, profileStoryColors, PROFILE_STORY_STYLES, sharePanelMetrics, sharingCancelled, songShareLink, storyColors, storyCoverFrame, storyRenderWidth, STORY_STYLES, STORY_EXPORT, type StoryStyle, type SongStoryMedia } from '../lib/story-share';
import { captureStoryView, prepareStoryCard, releaseStoryCapture, releaseStoryVideo, shareSongMessage, shareStoryMore, shareStoryToInstagram, supportsStoryCardVideo, supportsTransparentStoryCard } from '../lib/story-platform';
import { Icon, IconButton, type IconName } from './ui';
import { ProfileStoryBackground, ProfileStorySticker, StoryBackground, StorySticker } from './StoryCard';
import MotionCover from './MotionCover';
import { RemoteImage } from './RemoteImage';
import { createStoryPreparation } from '../lib/story-preparation';

export function StoryShareSheet({ track, artist }: { track?: Track; artist: Playlist }) {
  const { t, errorText, locale } = useI18n();
  const artwork = track ? track.artwork : profileStoryArtwork(artist).banner;
  const tone = track?.color || artist.tracks[0]?.color;
  const variants = track ? STORY_STYLES.filter(style => style !== 'transparent' || supportsTransparentStoryCard) : PROFILE_STORY_STYLES;
  const colorsFor = (style: StoryStyle) => track ? storyColors(style, tone) : profileStoryColors(style, tone);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePreferences();
  const metrics = sharePanelMetrics(width, height, insets.top, insets.bottom, track && supportsStoryCardVideo ? 14 + (supportsTransparentStoryCard ? 44 : 0) : 0);
  const [variant, setVariant] = useState<StoryStyle>(artwork ? 'artwork' : 'blue');
  const [songMedia, setSongMedia] = useState<SongStoryMedia>(track?.video && !reduceMotion ? 'video' : 'cover');
  const [expanded, setExpanded] = useState(false);
  const [busyChannel, setBusyChannel] = useState<string | null>(null);
  const busy = busyChannel !== null;
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [artworkReady, setArtworkReady] = useState(!artwork);
  const [profileReady, setProfileReady] = useState<Record<string, boolean>>({});
  const markProfileReady = (part: string) => setProfileReady(current => current[part] ? current : { ...current, [part]: true });
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const progress = useMotionValue(0), drag = useMotionValue(0);
  const closing = useRef(false), working = useRef(false), alive = useRef(true);
  const systemSheetActive = useRef(false), systemSheetDismissedAt = useRef(0);
  const sticker = useRef<ComponentRef<typeof View>>(null), background = useRef<ComponentRef<typeof View>>(null), canvas = useRef<ComponentRef<typeof View>>(null);
  const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
  const cover = useRef<ComponentRef<typeof View>>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const url = track ? songShareLink(track, artist) : profileShareLink(artist);
  const previewHeight = expanded ? Math.min(height - insets.top - insets.bottom - 140, (width - 64) * 16 / 9) : metrics.previewHeight;
  const previewWidth = previewHeight * 9 / 16;
  const renderWidth = storyRenderWidth(PixelRatio.get()), renderHeight = renderWidth * 16 / 9;
  const preparation = useMemo(() => createStoryPreparation<{ movie: string; cardImage: string }>(assets => {
    releaseStoryCapture(assets.cardImage); void releaseStoryVideo(assets.movie);
  }), []);
  const exportKey = JSON.stringify([track?.id, track?.audio, track?.video, track?.title, artwork, artist.name, variant, songMedia, tone, locale, renderWidth, expanded]);
  const prepareMovie = useCallback(async () => {
    let cardImage: string | undefined;
    const valid = () => alive.current && !closing.current && preparation.isCurrent(exportKey);
    try {
      if (!track || !valid()) throw new Error('Story preparation cancelled');
      setCapturing(true);
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (!valid() || !cover.current || !canvas.current) throw new Error('Story preparation cancelled');
      cardImage = await captureStoryView(canvas.current, STORY_EXPORT.width, STORY_EXPORT.height);
      const frame = await new Promise<ReturnType<typeof storyCoverFrame>>((resolve, reject) => {
        if (!cover.current || !canvas.current) { reject(new Error('Story preparation cancelled')); return; }
        cover.current.measureLayout(canvas.current, (x, y, width, height) => {
          try { resolve(storyCoverFrame({ x, y, width, height }, renderWidth)); } catch (cause) { reject(cause); }
        }, () => reject(new Error('The sharing card is still loading. Please try again.')));
      });
      if (!valid()) throw new Error('Story preparation cancelled');
      // The native movie owns its captured canvas; resume the live preview now.
      if (alive.current) setCapturing(false);
      const audio = mediaUrl(track.audio);
      if (!audio) throw new Error('The song audio could not be prepared.');
      const movie = await prepareStoryCard(cardImage, audio, songMedia === 'video' ? mediaUrl(track.video) ?? null : null, frame, variant === 'transparent');
      return { movie, cardImage };
    } catch (cause) { if (cardImage) releaseStoryCapture(cardImage); throw cause; }
    finally { if (alive.current) setCapturing(false); }
  }, [exportKey, preparation, renderWidth, songMedia, track, variant]);

  useEffect(() => {
    // Debounce swipes until the chosen preview has settled. Link-only shares
    // never wait for this work; repeated shares reuse the same encoded movie.
    if (!preparation.isCurrent(exportKey)) preparation.clear();
    if (!track || !supportsStoryCardVideo || !artworkReady || !foreground) return;
    const timer = setTimeout(() => { if (!closing.current) void preparation.warm(exportKey, prepareMovie).catch(() => {}); }, 450);
    return () => clearTimeout(timer);
  }, [artworkReady, exportKey, foreground, preparation, prepareMovie, track]);
  useEffect(() => () => preparation.clear(), [preparation]);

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
    carousel.current?.scrollTo({ x: variants.indexOf(style) * (previewWidth + 20), animated: !reduceMotion });
  };
  const run = async (channel: 'copy' | 'stories' | 'messages' | 'whatsapp' | 'more') => {
    if (working.current || closing.current) return;
    working.current = true; setBusyChannel(channel); setError('');
    const captures: string[] = [];
    let releaseMovie: (() => void) | undefined;
    const capture = async (view: ComponentRef<typeof View> | null, pixels: number, pixelsHigh?: number) => {
      if (!view) throw new Error('The sharing card is still loading. Please try again.');
      const uri = await captureStoryView(view, pixels, pixelsHigh); if (uri) captures.push(uri); return uri;
    };
    try {
      if (channel === 'copy') {
        await Clipboard.setStringAsync(url); setCopied(true);
        clearTimeout(copiedTimer.current); copiedTimer.current = setTimeout(() => { if (alive.current) setCopied(false); }, 2500);
      } else if (channel === 'messages' || channel === 'whatsapp') await shareSongMessage(channel, url);
      else {
        if (track ? !artworkReady : !profileReady[`${variant}:card`] || !profileReady[`${variant}:background`]) throw new Error('The cover is still loading. Please try again, or use Copy link.');
        // A quick share tap during a theme swipe must capture the whole chosen
        // card, rather than a still-moving or partly clipped neighbouring page.
        if (!expanded) carousel.current?.scrollTo({ x: variants.indexOf(variant) * (previewWidth + 20), animated: false });
        if (track && supportsStoryCardVideo) {
          const lease = await preparation.acquire(exportKey, prepareMovie);
          releaseMovie = lease.release;
          const { movie, cardImage } = lease.value;
          if (!alive.current || closing.current) return;
          systemSheetActive.current = true;
          try {
            if (channel === 'more') await shareStoryMore(url, movie, t('Share song'), variant === 'transparent' ? 'video/quicktime' : 'video/mp4');
            // The card is already inside the movie. A still sticker here would
            // cover the moving Reel and make a successful export look frozen.
            else await shareStoryToInstagram({ background: cardImage, video: movie, url, colors: colorsFor(variant), transparent: variant === 'transparent' });
          } finally { systemSheetActive.current = false; systemSheetDismissedAt.current = Date.now(); }
        } else if (channel === 'more') {
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          const cardImage = await capture(canvas.current, STORY_EXPORT.width, STORY_EXPORT.height);
          if (!alive.current || closing.current) return;
          systemSheetActive.current = true;
          try { await shareStoryMore(url, cardImage, t(track ? 'Share song' : 'Share profile')); }
          finally { systemSheetActive.current = false; systemSheetDismissedAt.current = Date.now(); }
        }
        else {
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          // Wait for both snapshots even if one fails, so every temporary file
          // is accounted for and released when dismissing during preparation.
          const [stickerImage, backgroundImage] = await Promise.allSettled([capture(sticker.current, STORY_EXPORT.stickerWidth), capture(background.current, STORY_EXPORT.width, STORY_EXPORT.height)]);
          if (stickerImage.status === 'rejected') throw stickerImage.reason;
          if (backgroundImage.status === 'rejected') throw backgroundImage.reason;
          if (!alive.current || closing.current) return;
          await shareStoryToInstagram({ sticker: stickerImage.value, background: backgroundImage.value, url, colors: colorsFor(variant) });
        }
      }
    } catch (cause) {
      if (alive.current && !sharingCancelled(cause)) setError(errorText(cause, 'Unable to share. Please try again.'));
    } finally {
      // Instagram copies the pasteboard assets before this resolves. System
      // sharing resolves on dismissal; keep files until the recipient has them.
      captures.forEach(releaseStoryCapture);
      releaseMovie?.();
      working.current = false; if (alive.current) { setBusyChannel(null); setCapturing(false); }
    }
  };

  // Render at a stable full-size layout, then scale only the preview wrapper.
  // Snapshots capture the unscaled child, not a small carousel thumbnail.
  const renderPreview = (style: StoryStyle) => <View key={style} style={{ width: previewWidth, height: previewHeight, marginRight: expanded ? 0 : 20 }}>
    <View style={{ width: renderWidth, height: renderHeight, transformOrigin: 'top left', transform: [{ scale: previewWidth / renderWidth }] }}>
    {/* The checkerboard is outside the captured view. It must never appear in
        the exported movie; the file contains an actual alpha channel. */}
    {style === 'transparent' && <TransparencyGrid />}
    <View ref={style === variant ? canvas : undefined} collapsable={false} testID={style === variant ? 'story-preview' : undefined} style={[styles.preview, { width: renderWidth, height: renderHeight }, style === 'transparent' && { backgroundColor: 'transparent' }]}>
      <View ref={style === variant ? background : undefined} collapsable={false} style={StyleSheet.absoluteFill}>{track ? <StoryBackground track={track} variant={style} /> : <ProfileStoryBackground artist={artist} variant={style} onArtworkReady={() => markProfileReady(`${style}:background`)} onArtworkError={() => setError(t('The portrait could not load. You can still copy the profile link.'))} />}</View>
      <View ref={style === variant ? sticker : undefined} collapsable={false} style={{ backgroundColor: 'transparent', padding: 3 }}>
        {track ? <StorySticker track={track} artist={artist} width={renderWidth * 0.84} solidFrame={style === 'transparent'} artworkRef={style === variant ? cover : undefined} motion={supportsStoryCardVideo && songMedia === 'video' && style === variant && track.video && foreground && !reduceMotion && !capturing ? <MotionCover source={mediaUrl(track.video)!} playing priority={1000} /> : undefined} onArtworkReady={() => setArtworkReady(true)} onArtworkError={() => setError(t('The cover could not load. You can still copy the song link.'))} /> : <ProfileStorySticker artist={artist} width={renderWidth * 0.87} onArtworkReady={() => markProfileReady(`${style}:card`)} onArtworkError={() => setError(t('The portrait could not load. You can still copy the profile link.'))} />}
      </View>
    </View>
    </View>
  </View>;

  return <View style={styles.root} accessibilityViewIsModal onAccessibilityEscape={() => expanded ? setExpanded(false) : close()}>
    <Animated.View testID="story-share-backdrop" style={[StyleSheet.absoluteFill, { opacity: progress, backgroundColor: '#000b' }]}><Pressable accessibilityRole="button" accessibilityLabel={t(track ? 'Dismiss song sharing' : 'Dismiss profile sharing')} onPress={close} style={StyleSheet.absoluteFill} /></Animated.View>
    <Animated.View testID="story-share-panel" style={[styles.panel, { width: metrics.panelWidth, paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY: Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag) }] }]}>
      <View testID="story-share-handle" {...pan.panHandlers} style={styles.handleArea}><View style={styles.handle} /></View>
      <IconButton name={expanded && !busy ? 'contract-outline' : 'close'} label={t(expanded && !busy ? 'Collapse story preview' : track ? 'Close song sharing' : 'Close profile sharing')} color="#ddd" size={19} glass={false} style={styles.close} onPress={() => expanded && !busy ? setExpanded(false) : close()} />
      {expanded ? <View style={{ alignItems: 'center' }}>{renderPreview(variant)}</View> : <ScrollView testID="story-background-carousel" ref={carousel} horizontal scrollEnabled={!busy} showsHorizontalScrollIndicator={false} snapToInterval={previewWidth + 20} decelerationRate="fast" onContentSizeChange={() => carousel.current?.scrollTo({ x: variants.indexOf(variant) * (previewWidth + 20), animated: false })} contentContainerStyle={{ paddingLeft: (metrics.panelWidth - previewWidth) / 2, paddingRight: (metrics.panelWidth - previewWidth) / 2 - 20 }} onMomentumScrollEnd={e => { const index = Math.round(e.nativeEvent.contentOffset.x / (previewWidth + 20)); setVariant(variants[Math.max(0, Math.min(variants.length - 1, index))]); setError(''); }}>
        {variants.map(renderPreview)}
      </ScrollView>}
      {!expanded && <>
        {track && supportsStoryCardVideo ? <View style={styles.mediaChoices}>
          {(['cover', ...(track.video ? ['video'] : [])] as SongStoryMedia[]).map(mode => <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={t(mode === 'video' ? 'Video + music' : 'Cover + music')} accessibilityState={{ checked: songMedia === mode, disabled: busy }} disabled={busy} onPress={() => { setSongMedia(mode); setError(''); }} style={[styles.mediaChoice, songMedia === mode && { backgroundColor: '#fff' }]}>
            <Text style={[styles.songText, { color: songMedia === mode ? '#111' : '#fff' }]}>{t(mode === 'video' ? 'Video + music' : 'Cover + music')}</Text>
          </Pressable>)}
        </View> : <View style={styles.songLabel}><Text style={styles.songText}>{t(track ? 'Song' : 'Profile')}</Text></View>}
        <View style={styles.choices}>{variants.map(style => <Pressable key={style} accessibilityRole="radio" accessibilityLabel={t(style === 'transparent' ? 'Transparent story background' : style === 'artwork' ? (track ? 'Reel story background' : 'Portrait story background') : style === 'blue' ? (track ? 'Coverlane blue story background' : 'Colour story background') : 'Midnight story background')} aria-checked={variant === style} accessibilityState={{ checked: variant === style, disabled: busy }} disabled={busy} onPress={() => choose(style)} style={[styles.choice, variant === style && styles.selected]}>
          <View style={styles.swatch}>{style === 'transparent' ? <TransparencyGrid small /> : <LinearGradient colors={colorsFor(style)} style={StyleSheet.absoluteFill} />}{style === 'artwork' && artwork && <RemoteImage file={artwork} style={StyleSheet.absoluteFill} />}</View>
        </Pressable>)}<IconButton name="expand-outline" label={t("Expand story preview")} color="#fff" size={20} glass={false} disabled={busy} onPress={() => setExpanded(true)} /></View>
        {track && supportsTransparentStoryCard && <View style={{ minHeight: 44, paddingHorizontal: 18, justifyContent: 'center' }}>{variant === 'transparent' && <Text style={{ color: '#bbb', fontSize: 12, lineHeight: 16, textAlign: 'center' }}>{t('Transparent video with music. Instagram may add a background.')}</Text>}</View>}
      </>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.destinations} contentContainerStyle={{ paddingHorizontal: 8, gap: 4 }}>
        <Destination label={t(copied ? 'Copied!' : 'Copy link')} accessibilityLabel={t(copied ? track ? 'Song link copied' : 'Profile link copied' : track ? 'Copy song link' : 'Copy profile link')} icon={copied ? 'checkmark' : 'link'} color="#353535" disabled={busy} onPress={() => void run('copy')} />
        <Destination label="WhatsApp" icon="logo-whatsapp" color="#25d366" disabled={busy} onPress={() => void run('whatsapp')} />
        <Destination label={t(busyChannel === 'stories' ? 'Preparing…' : 'Stories')} accessibilityLabel={t("Share to Instagram Stories")} icon="logo-instagram" instagram disabled={busy} onPress={() => void run('stories')} />
        <Destination label={t("Messages")} icon="chatbubble" color="#34c759" disabled={busy} onPress={() => void run('messages')} />
        <Destination label={t(busyChannel === 'more' ? 'Preparing…' : 'More')} accessibilityLabel={t("More sharing options")} icon="ellipsis-horizontal" color="#353535" disabled={busy} onPress={() => void run('more')} />
      </ScrollView>
    </Animated.View>
  </View>;
}

function TransparencyGrid({ small = false }: { small?: boolean }) {
  const columns = small ? 4 : 8, rows = small ? 4 : 14;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { borderRadius: small ? 0 : 16, overflow: 'hidden' }]}>
    {Array.from({ length: rows }, (_, row) => <View key={row} style={{ flex: 1, flexDirection: 'row' }}>
      {Array.from({ length: columns }, (_, column) => <View key={column} style={{ flex: 1, backgroundColor: (row + column) % 2 ? '#363636' : '#292929' }} />)}
    </View>)}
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
  mediaChoices: { flexDirection: 'row', alignSelf: 'center', marginTop: 16, borderRadius: 22, backgroundColor: '#ffffff12' },
  mediaChoice: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 22, minHeight: 44, justifyContent: 'center' },
  choices: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, marginVertical: 4 },
  choice: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  selected: { borderColor: '#fff', borderWidth: 2 },
  swatch: { width: 28, height: 28, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff44' },
  destinations: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff16', flexGrow: 0, marginTop: 4 },
  destination: { width: 66, paddingTop: 16, paddingBottom: 14, alignItems: 'center', gap: 8 },
  destinationIcon: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  destinationText: { color: '#fff', fontSize: 10, fontWeight: '500' },
  error: { fontSize: 12, lineHeight: 17, color: '#d3e4ff', paddingHorizontal: 20, paddingVertical: 8 },
});
