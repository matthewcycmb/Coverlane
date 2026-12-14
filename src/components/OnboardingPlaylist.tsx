import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { Artwork, Icon, IconButton } from './ui';
import { useAuth } from '../lib/auth';
import { useOnboarding } from '../lib/onboarding';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { usePreferences } from '../lib/preferences';
import { personalizedHome } from '../lib/personalized-home';
import { onboardingRecommendations } from '../lib/onboarding-recommendations';
import { supabase } from '../lib/auth-client';
import { remainingPicksTime } from '../lib/onboarding-state';
import type { Track, Playlist } from '../lib/types';
import { useI18n } from '../lib/i18n';

const blue = '#90B8F0';
const songKey = (track: Track) => `${track.creatorUsername}/${track.id}`;
const go = (step: string) => router.push(`/onboarding/${step}` as never);
function Pill({ title, onPress, disabled, primary }: { title: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  const { t } = useI18n();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(title)} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.pill, primary && { backgroundColor: blue }, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}><Text style={{ color: '#111', fontSize: 15, fontWeight: '700' }}>{t(title)}</Text></Pressable>;
}
function Mosaic({ tracks, size }: { tracks: Track[]; size: number }) {
  const images = tracks.length > 1 ? Array.from({ length: 4 }, (_, i) => tracks[i % tracks.length]) : tracks;
  return <View testID="first-playlist-artwork" style={{ width: size, height: size, borderRadius: 4, overflow: 'hidden', backgroundColor: '#243b56', flexDirection: 'row', flexWrap: 'wrap' }}>{images.map((t, i) => <Artwork key={i} file={t.artwork} size={images.length === 1 ? size : size / 2} style={{ borderRadius: 0 }} />)}</View>;
}
function LoadingDots() {
  const { t } = useI18n();
  const { reduceMotion } = usePreferences();
  const [values] = useState(() => [new Animated.Value(0.4), new Animated.Value(0.4), new Animated.Value(0.4)]);
  useEffect(() => {
    if (reduceMotion) return;
    const loops = values.map((value, i) => Animated.loop(Animated.sequence([Animated.delay(i * 150), Animated.timing(value, { toValue: 1, duration: 350, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }), Animated.timing(value, { toValue: 0.4, duration: 350, useNativeDriver: true }), Animated.delay(300 - i * 150)])));
    loops.forEach(a => a.start()); return () => loops.forEach(a => a.stop());
  }, [reduceMotion, values]);
  return <View accessibilityRole="progressbar" accessibilityLabel={t('Creating your playlist')} style={{ flexDirection: 'row', gap: 12, marginTop: 70 }}>{values.map((opacity, i) => <Animated.View key={i} style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: '#fff', opacity }} />)}</View>;
}
export function OnboardingPlaylist({ step }: { step: string }) {
  const { t, errorText } = useI18n();
  const auth = useAuth(), { draft, update } = useOnboarding(), { library } = useLibrary(), player = usePlayer(), pathname = usePathname();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const running = useRef(false);
  const feed = useMemo(() => personalizedHome(library.playlists, { artists: draft.artists, sounds: draft.sounds }), [library.playlists, draft.artists, draft.sounds]);
  const recommended = useMemo(() => onboardingRecommendations(library.playlists, { artists: draft.artists, sounds: draft.sounds }), [library.playlists, draft.artists, draft.sounds]);
  const tracks = useMemo(() => draft.playlistTracks.flatMap(key => {
    const [username, id] = key.split('/'); const track = library.playlists.find(a => a.username === username)?.tracks.find(t => t.id === id);
    return track ? [{ ...track, creatorUsername: username }] : [];
  }), [draft.playlistTracks, library.playlists]);
  const queue: Playlist = { username: 'onboarding:first-playlist', name: draft.playlistName, avatar: null, createdAt: '', updatedAt: '', tracks: recommended };
  const run = async (action: () => Promise<void>) => {
    if (running.current) return; running.current = true; setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { running.current = false; setBusy(false); }
  };
  const advance = (next: string) => run(async () => {
    await auth.saveProgress({ step: next, playlist_draft: { name: draft.playlistName.trim(), tracks: draft.playlistTracks } });
    go(next);
  });
  useEffect(() => {
    if (step !== 'loading' || pathname !== '/onboarding/loading') return;
    let active = true;
    const startedAt = performance.now();
    let hold: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      setError('');
      try {
        const { data, error } = await supabase.rpc('cl_prepare_first_playlist', { details: { name: draft.playlistName, tracks: draft.playlistTracks } });
        if (error) throw error;
        if (!active) return;
        update({ playlistId: data }); await auth.reloadProgress();
        // Keep the confirmation readable, matching the prototype's 1.8 seconds.
        // Saving runs immediately; a slow network never incurs another full hold.
        if (!active) return;
        const remaining = remainingPicksTime(startedAt, performance.now());
        if (remaining) await new Promise<void>(resolve => { hold = setTimeout(resolve, remaining); });
        if (active) router.replace('/onboarding/ready');
      } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Your playlist could not be saved. Try again.'); }
    })();
    return () => { active = false; clearTimeout(hold); };
    // One idempotent server save per entry/retry. Draft is fixed before this route opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, pathname, retry]);
  // Persist song choices while staying on this screen, so interrupted onboarding resumes.
  useEffect(() => {
    if (step !== 'playlist-songs' || pathname !== '/onboarding/playlist-songs') return;
    const timer = setTimeout(() => { void auth.saveProgress({ playlist_draft: { name: draft.playlistName, tracks: draft.playlistTracks } }).catch(() => {}); }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.playlistTracks, draft.playlistName, step, pathname]);
  const header = (title: string) => <View style={s.header}><IconButton name="chevron-back" label={t('Back')} glass={false} onPress={() => router.back()} /><Text numberOfLines={1} style={s.headerTitle}>{title}</Text><View style={{ width: 44 }} /></View>;
  const alerts = !!error && <Text accessibilityRole="alert" style={s.error}>{errorText(error)}</Text>;
  const selectedPreview = player.context?.username === queue.username && !!player.track;
  const preview = (track: Track, list = recommended) => {
    if (player.track?.id === track.id && player.artist?.username === track.creatorUsername) player.toggle();
    else player.play({ ...queue, tracks: list }, list.findIndex(t => songKey(t) === songKey(track)));
  };
  if (step === 'playlist') return <SafeAreaView style={s.root}>{header(t('Your first playlist'))}<ScrollView contentContainerStyle={s.intro} showsVerticalScrollIndicator={false}><View style={s.collage}>{[1, 2, 0].map((n, i) => <View key={n} style={{ position: 'absolute', left: 58 + (i === 0 ? -58 : i === 1 ? 58 : 0), top: i < 2 ? 26 : 18, transform: [{ rotate: i === 0 ? '-13deg' : i === 1 ? '13deg' : '0deg' }], opacity: i < 2 ? 0.72 : 1 }}><Artwork file={feed.mixes[n]?.tracks[0]?.artwork || recommended[n]?.artwork} size={i < 2 ? 148 : 164} /></View>)}</View><Text style={s.introTitle}>{t('Let’s create your\nfirst playlist.')}</Text><View style={{ marginTop: 32, width: 260 }}><Pill title="Create playlist" primary disabled={busy} onPress={() => void advance('playlist-name')} /></View>{alerts}</ScrollView></SafeAreaView>;
  if (step === 'playlist-name') return <SafeAreaView style={s.root}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><LinearGradient colors={['#252525', '#141414']} style={{ flex: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}><View style={{ position: 'absolute', top: 10, left: 10 }}><IconButton glass={false} name="chevron-back" label={t('Back')} onPress={() => router.back()} /></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.naming}><Text style={s.headerTitle}>{t('Give your playlist a name')}</Text><TextInput accessibilityLabel={t('Playlist name')} value={draft.playlistName} onChangeText={playlistName => update({ playlistName })} maxLength={60} selectTextOnFocus autoFocus style={s.nameInput} selectionColor={blue} returnKeyType="done" onSubmitEditing={() => { if (draft.playlistName.trim()) void advance('playlist-songs'); }} /><Pill title="Create playlist" primary disabled={busy || !draft.playlistName.trim()} onPress={() => void advance('playlist-songs')} />{alerts}</ScrollView></LinearGradient></KeyboardAvoidingView></SafeAreaView>;
  if (step === 'loading') return <SafeAreaView style={s.root}><View style={[s.completion, { paddingTop: '38%', justifyContent: 'flex-start' }]}><View style={{ flexDirection: 'row', marginBottom: 32 }}>{tracks.slice(0, 4).map((t, i) => <Artwork key={songKey(t)} file={library.playlists.find(a => a.username === t.creatorUsername)?.avatar || t.artwork} size={i === 1 ? 66 : 58} style={{ borderRadius: 33, marginLeft: i ? -16 : 0, borderWidth: 3, borderColor: '#111' }} />)}</View><Text style={s.congratulations}>{t('Great picks!')}</Text>{error ? <>{alerts}<Pill title="Try again" onPress={() => setRetry(n => n + 1)} /><Pressable accessibilityRole="button" style={{ padding: 16 }} onPress={() => router.replace('/onboarding/playlist-songs')}><Text style={{ color: blue }}>{t('Choose different songs')}</Text></Pressable></> : <LoadingDots />}</View></SafeAreaView>;
  if (step === 'ready') return <SafeAreaView style={s.root}><View style={s.completion}><Mosaic tracks={tracks.length ? tracks : recommended.slice(0, 4)} size={144} /><Text style={[s.congratulations, { marginTop: 30 }]}>{t('Congratulations!\nYour playlist is Ready')}</Text><View style={{ marginTop: 23 }}><Pill title="Done" disabled={busy} onPress={() => void advance('theme')} /></View><Pressable accessibilityRole="button" disabled={busy} style={{ padding: 18 }} onPress={() => go('playlist-view')}><Text style={{ color: blue, fontSize: 16, fontWeight: '600' }}>{t('View playlist')}</Text></Pressable>{alerts}</View></SafeAreaView>;
  const detail = step === 'playlist-view';
  const songs = detail ? tracks : recommended;
  return <SafeAreaView style={s.root}>{header(detail ? t('Your playlist') : draft.playlistName)}<FlatList data={songs} keyExtractor={songKey} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: detail ? 44 : 245 }} ListHeaderComponent={detail ? <View style={{ gap: 22, paddingBottom: 20 }}><View style={{ alignItems: 'center' }}><Mosaic tracks={tracks} size={168} /></View><Text style={s.title}>{draft.playlistName}</Text><Text style={s.description}>{t('{count} songs · Made by you', { count: tracks.length })}</Text></View> : <View style={{ marginBottom: 20 }}><Text style={s.title}>{t('Now choose\nYour favourite songs')}</Text><Text style={s.description}>{t('Add 3 or more songs to make it yours.')}</Text></View>} renderItem={({ item }) => {
    const added = draft.playlistTracks.includes(songKey(item));
    const playing = player.track?.id === item.id && player.artist?.username === item.creatorUsername && player.playbackRequested;
    return <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel={t('Preview {title}', { title: item.title })} onPress={() => preview(item, songs)} style={s.song}><View><Artwork file={item.artwork} size={48} />{playing && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' }]}><Icon name="pause" color="#fff" size={20} /></View>}</View><View style={{ flex: 1, gap: 4 }}><Text numberOfLines={1} style={{ color: playing ? blue : '#fff', fontSize: 15 }}>{item.title}</Text><Text numberOfLines={1} style={{ color: '#aaa', fontSize: 12 }}>{library.playlists.find(a => a.username === item.creatorUsername)?.name}</Text></View></Pressable>{!detail && <IconButton glass={false} name={added ? 'checkmark-circle' : 'add-circle-outline'} color={added ? blue : '#aaa'} label={t(added ? 'Remove first playlist song {title}' : 'Add first playlist song {title}', { title: item.title })} onPress={() => update({ playlistTracks: added ? draft.playlistTracks.filter(k => k !== songKey(item)) : [...draft.playlistTracks, songKey(item)] })} />}</View>;
  }} />{!detail && <LinearGradient colors={['#1110', '#111', '#111']} style={s.footer}>{selectedPreview && <View style={s.preview}><Artwork file={player.track?.artwork} size={32} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: '#fff', fontSize: 12 }}>{player.track?.title}</Text><Text style={{ color: '#c6d2df', fontSize: 10, marginTop: 4 }}>{t('{status} · {seconds}s', { status: t(player.playbackRequested ? 'Playing' : 'Paused'), seconds: Math.floor(player.status.currentTime || 0) })}</Text></View><IconButton glass={false} name={player.playbackRequested ? 'pause' : 'play'} label={t('Toggle song preview')} onPress={player.toggle} /></View>}{alerts}<View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flexDirection: 'row', gap: 4 }}>{[0, 1, 2].map(i => <View key={i} style={{ width: 18, height: 4, borderRadius: 3, backgroundColor: draft.playlistTracks.length > i ? blue : '#454545' }} />)}</View><Text style={{ color: '#aaa', fontSize: 12 }}>{t(draft.playlistTracks.length < 3 ? '{count} of 3 songs added' : '{count} songs added · Ready when you are', { count: draft.playlistTracks.length })}</Text></View><Pill title="Continue" disabled={busy || tracks.length < 3} onPress={() => { if (selectedPreview && player.playbackRequested) player.toggle(); void advance('loading'); }} /></LinearGradient>}</SafeAreaView>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111' }, header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, headerTitle: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  pill: { backgroundColor: '#fff', minHeight: 48, paddingHorizontal: 30, borderRadius: 26, alignItems: 'center', justifyContent: 'center', minWidth: 110 }, intro: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingBottom: 42 }, collage: { width: 280, height: 216, marginBottom: 24 }, introTitle: { color: '#fff', fontSize: 34, lineHeight: 38, fontWeight: '800', textAlign: 'center', letterSpacing: -1.1 },
  naming: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingTop: 70, paddingBottom: 42 }, nameInput: { color: '#fff', fontSize: 32, lineHeight: 39, fontWeight: '700', textAlign: 'center', width: '100%', height: 64, marginTop: 32, marginBottom: 26, borderBottomWidth: 1, borderBottomColor: '#ffffff08', paddingBottom: 14 },
  title: { color: '#fff', fontSize: 32, lineHeight: 38, letterSpacing: -1, fontWeight: '700' }, description: { color: '#aaa', fontSize: 14, lineHeight: 20, marginTop: 12 }, song: { flexDirection: 'row', flex: 1, gap: 12, alignItems: 'center', paddingVertical: 9 }, footer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 28, paddingBottom: 32, alignItems: 'center', gap: 16 }, preview: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#243b56', padding: 6, borderRadius: 7 }, completion: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 88 }, congratulations: { color: '#fff', fontSize: 24, lineHeight: 29, letterSpacing: -0.5, fontWeight: '700', textAlign: 'center' }, error: { color: '#ffabab', fontSize: 14, lineHeight: 20, textAlign: 'center', marginVertical: 12 },
});
