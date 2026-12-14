import { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_THEMES, LIGHT_THEME, type AppTheme } from '../lib/app-themes';
import { usePreferences } from '../lib/preferences';
import { useTheme } from '../lib/theme';
import { useOnboarding } from '../lib/onboarding';
import { useLibrary } from '../lib/library';
import { nativeAnimation, useMotionValue } from '../lib/motion';
import { Artwork, Icon } from './ui';
import type { Playlist, Track } from '../lib/types';
import { useI18n } from '../lib/i18n';

type PreviewContent = { name: string; artists: Playlist[]; playlistName: string; tracks: Track[] };
const Preview = memo(function Preview({ theme, content }: { theme: AppTheme; content: PreviewContent }) {
  const { t } = useI18n();
  const c = theme.colors, first = content.tracks[0] || content.artists[0]?.tracks[0];
  const label = (text: string, style: object = {}) => <Text allowFontScaling={false} numberOfLines={1} style={[p.copy, { color: c.text }, style]}>{text}</Text>;
  return <View style={[p.preview, { backgroundColor: c.bg }]}>
    <View style={p.top}><View style={[p.avatar, { backgroundColor: c.accent }]}>{label(content.name.charAt(0).toUpperCase(), { color: c.onAccent })}</View>{['All', 'Covers', 'Mixes'].map((name, i) => <View key={name} style={[p.chip, { backgroundColor: i ? c.card : c.accent }]}>{label(t(name), { color: i ? c.text : c.onAccent, fontSize: 9, fontWeight: '400' })}</View>)}</View>
    {label(t('To get you started'), p.heading)}
    <View style={p.mixes}>{content.artists.slice(0, 2).map(artist => <View key={artist.username} style={{ width: 102 }}><Artwork file={artist.avatar || artist.tracks[0]?.artwork} size={102} style={{ borderRadius: 3, borderBottomWidth: 3, borderColor: c.accent }} />{label(t('{name} Mix', { name: artist.name }), { marginTop: 6, fontSize: 9 })}</View>)}</View>
    {label(t('Your playlist'), p.heading)}
    <View style={[p.playlist, { backgroundColor: c.card }]}><Artwork file={first?.artwork} size={32} style={{ borderRadius: 3 }} /><View style={{ flex: 1, gap: 4 }}>{label(content.playlistName)}{label(t('{count} songs · Made by you', { count: content.tracks.length }), { color: c.muted, fontSize: 8, fontWeight: '400' })}</View></View>
    <View style={[p.player, { backgroundColor: c.player }]}><Artwork file={first?.artwork} size={24} style={{ borderRadius: 2 }} /><View style={{ flex: 1, gap: 3 }}>{label(first?.title || t('Your next favorite cover'), { color: c.playerText, fontSize: 9 })}{label(content.artists.find(artist => artist.username === first?.creatorUsername)?.name || content.artists[0]?.name || 'Coverlane', { color: c.playerMuted, fontSize: 7, fontWeight: '400' })}</View><Icon name="play" size={16} color={c.playerText} /></View>
    <View style={p.tabs}>{([{ icon: 'home-outline', text: 'Home' }, { icon: 'search-outline', text: 'Search' }, { icon: 'library-outline', text: 'Your Library' }] as const).map((item, i) => <View key={item.text} style={{ alignItems: 'center', gap: 3 }}><Icon name={item.icon} size={16} color={i ? c.muted : c.text} />{label(t(item.text), { color: i ? c.muted : c.text, fontSize: 7, fontWeight: '400' })}</View>)}</View>
  </View>;
});

function PreviewCard({ theme, content, offset, width, drag, reduceMotion, onPress }: { theme: AppTheme; content: PreviewContent; offset: number; width: number; drag: Animated.Value; reduceMotion: boolean; onPress: () => void }) {
  const position = useMotionValue(offset);
  useEffect(() => {
    const animation = Animated.timing(position, { toValue: offset, duration: reduceMotion ? 0 : 340, easing: Easing.bezier(.22, .8, .25, 1), useNativeDriver: nativeAnimation });
    animation.start(); return () => animation.stop();
  }, [offset, position, reduceMotion]);
  const scale = width / 240, height = width * 1.5;
  // iOS softens text while its scale animates. Keep each card at its target
  // scale and animate its position/opacity so the selected preview stays sharp.
  const cardScale = offset === 0 ? 1 : .82;
  return <Animated.View testID={`theme-preview-${theme.id}`} pointerEvents={Math.abs(offset) > 1 ? 'none' : 'auto'} style={[p.card, { width, height, marginLeft: -width / 2, zIndex: 10 - Math.abs(offset), backgroundColor: theme.colors.bg, opacity: position.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: [0, .55, 1, .55, 0], extrapolate: 'clamp' }), transform: [{ translateX: Animated.add(Animated.multiply(position, width * .82), drag) }, { scale: cardScale }] }]}>
    <Pressable accessible={false} onPress={onPress} style={{ flex: 1, overflow: 'hidden', borderRadius: 16 }}><View pointerEvents="none" style={{ position: 'absolute', width: 240, height: 360, left: (width - 240) / 2, top: (height - 360) / 2, transform: [{ scale }] }}><Preview theme={theme} content={content} /></View></Pressable>
  </Animated.View>;
}

export function ThemePicker({ onBack, onContinue, buttonTitle = 'Start listening', busy = false, error = '' }: { onBack: () => void; onContinue: () => void; buttonTitle?: string; busy?: boolean; error?: string }) {
  const { t, errorText } = useI18n();
  const { colors } = useTheme();
  const { preferences, setAppearance, reduceMotion } = usePreferences();
  const { draft } = useOnboarding();
  const { library } = useLibrary();
  const { height, fontScale } = useWindowDimensions();
  const compact = height < 740;
  // Keep the legacy Light choice visible if it was active when this picker opened.
  const [options] = useState(() => preferences.appearance === 'light' || preferences.appearance === 'system' ? [...APP_THEMES, LIGHT_THEME] : APP_THEMES);
  const active = Math.max(0, options.findIndex(theme => theme.colors === colors));
  const selected = options[active];
  const [stage, setStage] = useState({ width: 345, height: 400 });
  const drag = useMotionValue(0);
  const cardWidth = Math.min(240, stage.width * .7, Math.max(100, (stage.height - 66) / 1.5));
  const content = useMemo(() => {
    const artists = [...library.playlists].sort((a, b) => Number(draft.artists.includes(b.username)) - Number(draft.artists.includes(a.username))).slice(0, 2);
    const tracks = draft.playlistTracks.flatMap(key => {
      const [username, id] = key.split('/');
      const track = library.playlists.find(artist => artist.username === username)?.tracks.find(track => track.id === id);
      return track ? [{ ...track, creatorUsername: username }] : [];
    });
    return { name: draft.name || preferences.name, artists, tracks, playlistName: draft.playlistName || t('Your first playlist') };
  }, [library.playlists, draft.artists, draft.playlistTracks, draft.playlistName, draft.name, preferences.name, t]);
  const shift = (direction: number) => setAppearance(options[(active + direction + options.length) % options.length].id);
  const settle = () => Animated.timing(drag, { toValue: 0, duration: reduceMotion ? 0 : 220, useNativeDriver: nativeAnimation }).start();
  const gesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !busy && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderMove: (_, g) => drag.setValue(Math.max(-cardWidth, Math.min(cardWidth, g.dx))),
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 35) shift(g.dx < 0 ? 1 : -1); settle(); },
    onPanResponderTerminate: settle,
  });
  return <SafeAreaView testID="theme-screen" style={{ flex: 1, backgroundColor: colors.bg }}><ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}><View style={[p.page, { paddingHorizontal: compact ? 20 : 24, paddingTop: compact ? 6 : 12 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} disabled={busy} onPress={onBack} hitSlop={8} style={p.back}><Icon name="chevron-back" size={23} color={colors.text} /></Pressable>
    <View style={{ marginTop: compact ? 12 : 34 }}><Text accessibilityRole="header" style={{ color: colors.text, fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -.9 }}>{t('Pick your look')}</Text><Text style={{ color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 10 }}>{t('Choose a theme that feels like you.')}</Text></View>
    <View testID="theme-stage" onLayout={e => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={[p.stage, { backgroundColor: colors.stage, marginTop: compact ? 20 : 28, minHeight: fontScale > 1.3 ? 260 : 180 }]}>
      <Text testID="theme-name" accessibilityLiveRegion="polite" style={{ color: colors.muted, textAlign: 'center', fontSize: 13, fontWeight: '600', marginTop: 18 }}>{t(selected.name)}</Text>
      <View testID="theme-carousel" accessible accessibilityRole="adjustable" accessibilityLabel={t('App theme preview')} accessibilityValue={{ text: t(selected.name) }} accessibilityHint={t('Swipe up or down to change the theme')} accessibilityActions={[{ name: 'increment', label: t('Next theme') }, { name: 'decrement', label: t('Previous theme') }]} onAccessibilityAction={e => { if (!busy) shift(e.nativeEvent.actionName === 'increment' ? 1 : -1); }} style={{ position: 'absolute', top: 48, left: 0, right: 0, bottom: 18 }} {...gesture.panHandlers}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1 }}>{options.map((theme, index) => {
          let offset = (index - active + options.length) % options.length;
          if (offset > options.length / 2) offset -= options.length;
          return <PreviewCard key={theme.id} theme={theme} content={content} offset={offset} width={cardWidth} drag={drag} reduceMotion={reduceMotion} onPress={() => { if (!busy) setAppearance(theme.id); }} />;
        })}</View>
      </View>
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel={t('App theme')} style={[p.options, { marginTop: compact ? 10 : 18 }]}>{options.map(theme => <Pressable key={theme.id} testID={`theme-${theme.id}`} accessibilityRole="radio" accessibilityLabel={t(theme.name)} accessibilityState={{ checked: selected.id === theme.id, disabled: busy }} aria-checked={selected.id === theme.id} disabled={busy} onPress={() => setAppearance(theme.id)} style={p.option}><View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: selected.id === theme.id ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: theme.swatch, borderWidth: 1, borderColor: colors.text + '28' }} /></View></Pressable>)}</View>
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 14, lineHeight: 20, marginTop: 12 }}>{errorText(error)}</Text>}
    <Pressable testID="theme-continue" accessibilityRole="button" accessibilityLabel={t(buttonTitle)} accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onContinue} style={({ pressed }) => [p.continue, { marginTop: compact ? 14 : 22, backgroundColor: colors.accent, opacity: busy ? .5 : pressed ? .75 : 1 }]}><Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: '700' }}>{t(busy ? 'Saving…' : buttonTitle)}</Text></Pressable>
  </View></ScrollView></SafeAreaView>;
}

const p = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', paddingBottom: 12 },
  back: { width: 44, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, maxHeight: 430, borderRadius: 24, overflow: 'hidden' },
  card: { position: 'absolute', left: '50%', top: 0, borderRadius: 16, shadowColor: '#000', shadowOpacity: .16, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  options: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }, option: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  continue: { minHeight: 52, borderRadius: 28, alignItems: 'center', justifyContent: 'center', padding: 12 },
  preview: { width: 240, height: 360, paddingTop: 12, paddingHorizontal: 13, paddingBottom: 8 },
  copy: { fontSize: 10, lineHeight: 12, fontWeight: '600' }, heading: { fontSize: 14, lineHeight: 17, fontWeight: '800', marginBottom: 7 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12 }, avatar: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, chip: { paddingVertical: 6, paddingHorizontal: 9, borderRadius: 14 },
  mixes: { flexDirection: 'row', gap: 10, marginBottom: 12 }, playlist: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 7, borderRadius: 5 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6, borderRadius: 5, marginTop: 'auto' }, tabs: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 7 },
});
