import { memo, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLibrary } from '../lib/library';
import { SOUNDS, useOnboarding } from '../lib/onboarding';
import { RemoteImage } from './RemoteImage';
import { useI18n } from '../lib/i18n';

// The same nine photos embedded in the approved HTML. Preference illustrations
// must not depend on catalog classification, network speed or selected artists.
const artwork: Record<string, ImageSource> = {
  guitar: require('../../assets/onboarding/guitar.jpg'),
  acoustic: require('../../assets/onboarding/acoustic.jpg'),
  remix: require('../../assets/onboarding/remix.jpg'),
  indie: require('../../assets/onboarding/indie.jpg'),
  pop: require('../../assets/onboarding/pop.jpg'),
  late: require('../../assets/onboarding/late.jpg'),
  rock: require('../../assets/onboarding/rock.jpg'),
  mashup: require('../../assets/onboarding/mashup.jpg'),
  chill: require('../../assets/onboarding/chill.jpg'),
};
type Toggle = (key: 'artists' | 'sounds', value: string) => void;
const Choice = memo(function Choice({ id, name, file, artist, selected, size, toggle }: { id: string; name: string; file?: string; artist: boolean; selected: boolean; size: number; toggle: Toggle }) {
  return <Pressable testID={`onboarding-choice-${id}`} accessibilityRole="checkbox" accessibilityLabel={name} accessibilityState={{ checked: selected }} aria-checked={selected}
    onPress={() => toggle(artist ? 'artists' : 'sounds', id)} style={{ width: size }}>
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: artist ? size / 2 : 6, overflow: 'hidden', backgroundColor: '#111' }}>
        {artist ? <RemoteImage file={file || ''} style={StyleSheet.absoluteFill} /> : <>
          <Image testID={`onboarding-art-${id}`} source={artwork[id]} contentFit="cover" transition={0} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#00000052' }]} />
          <LinearGradient pointerEvents="none" colors={['transparent', '#000000aa']} locations={[0.2, 1]} style={StyleSheet.absoluteFill} />
          <Text style={s.coverTitle}>{name}</Text>
        </>}
      </View>
      {selected && <View pointerEvents="none" style={s.badge}><Ionicons name="checkmark" size={21} color="#111" /></View>}
    </View>
    <Text numberOfLines={2} style={s.label}>{name}</Text>
  </Pressable>;
});

export function OnboardingDiscovery({ artists, busy, alerts, onContinue, onSkipCovers }: { artists: boolean; busy: boolean; alerts: ReactNode; onContinue: () => void; onSkipCovers: () => void }) {
  const { t, errorText } = useI18n();
  const { library, loading, error, refresh } = useLibrary();
  const { draft, toggle } = useOnboarding();
  const [query, setQuery] = useState('');
  const [scrollY] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets(), { width, fontScale } = useWindowDimensions();
  const cell = (Math.min(width, 540) - 64) / 3;
  const data = useMemo(() => library.playlists.filter(a => a.tracks.length > 0 && `${a.name} ${a.username}`.toLowerCase().includes(query.toLowerCase())), [library.playlists, query]);
  const sounds = useMemo(() => SOUNDS.filter(a => `${t(a.name)} ${a.name}`.toLowerCase().includes(query.toLowerCase())), [query, t]);
  const selectedArtists = useMemo(() => new Set(draft.artists), [draft.artists]);
  const selectedCovers = useMemo(() => new Set(draft.sounds), [draft.sounds]);
  const enough = selectedArtists.size >= 3;
  return <SafeAreaView style={s.root}><View style={s.content}>
    <Animated.View style={{ paddingTop: scrollY.interpolate({ inputRange: [0, 96], outputRange: [40, 12], extrapolate: 'clamp' }), paddingHorizontal: 16 }}>
      <Animated.View style={{ height: scrollY.interpolate({ inputRange: [0, 96], outputRange: [76 * fontScale, 23 * fontScale], extrapolate: 'clamp' }), marginBottom: 16, overflow: 'hidden' }}>
        <Animated.Text testID="onboarding-discovery-title" accessibilityRole="header" style={[s.title, { opacity: scrollY.interpolate({ inputRange: [0, 48], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>{t(artists ? 'Choose 3 or more\nartists you like.' : 'Now choose\nyour favorite covers.')}</Animated.Text>
        <Animated.Text accessible={false} style={[s.compactTitle, { opacity: scrollY.interpolate({ inputRange: [38, 96], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>{t(artists ? 'Choose 3 or more artists you like.' : 'Choose your favorite covers.')}</Animated.Text>
      </Animated.View>
      <View style={s.search}><Ionicons name="search-outline" size={20} color="#222" /><TextInput accessibilityLabel={t(artists ? 'Search artists' : 'Search music styles')} placeholder={t('Search')} placeholderTextColor="#222" value={query} onChangeText={setQuery} style={s.input} autoCorrect={false} />{!!query && <Pressable accessibilityLabel={t('Clear search')} onPress={() => setQuery('')}><Ionicons name="close" size={22} color="#111" /></Pressable>}</View>
    </Animated.View>
    <Animated.ScrollView testID="onboarding-choice-scroll" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 28, paddingBottom: 160 }}>
      {artists && loading && !data.length && <ActivityIndicator accessibilityLabel={t('Loading artists')} color="#90B8F0" />}
      {artists && error && !library.playlists.length && <><Text style={s.message}>{errorText(error)}</Text><Pressable accessibilityRole="button" onPress={() => void refresh()}><Text style={s.message}>{t('Try again')}</Text></Pressable></>}
      <View style={s.grid}>{artists ? data.map(a => <Choice key={a.username} id={a.username} name={a.name} file={a.avatar || a.tracks[0]?.artwork || ''} artist selected={selectedArtists.has(a.username)} size={cell} toggle={toggle} />) : sounds.map(a => <Choice key={a.id} id={a.id} name={t(a.name)} artist={false} selected={selectedCovers.has(a.id)} size={cell} toggle={toggle} />)}</View>
      {((artists && !data.length && !loading) || (!artists && !sounds.length)) && <Text style={s.message}>{t('No matches. Try another search.')}</Text>}
    </Animated.ScrollView>
    <View pointerEvents="box-none" style={[s.footer, { paddingBottom: Math.max(insets.bottom, 28) }]}>
      <LinearGradient pointerEvents="none" colors={['#11111100', '#111111', '#111111']} style={StyleSheet.absoluteFill} />
      {alerts}
      {artists && !enough && <Text pointerEvents="none" style={s.count}>{selectedArtists.size ? t('{count} of 3 selected', { count: selectedArtists.size }) : t('Choose at least 3 to continue')}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={t(artists ? 'Choose covers' : 'Done')} accessibilityState={{ disabled: busy || (artists && !enough), busy }} disabled={busy || (artists && !enough)} onPress={onContinue} style={({ pressed }) => [s.button, { opacity: busy || (artists && !enough) ? 0.45 : pressed ? 0.75 : 1 }]}><Text style={s.buttonText}>{t(artists ? 'Choose covers' : 'Done')}</Text></Pressable>
      {artists && enough && <Pressable accessibilityRole="button" disabled={busy} onPress={onSkipCovers} style={{ padding: 16 }}><Text style={{ color: '#fff', fontWeight: '700' }}>{t('Create playlist')}</Text></Pressable>}
    </View>
  </View></SafeAreaView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111' }, content: { flex: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  title: { color: '#fff', fontSize: 32, lineHeight: 38, letterSpacing: -1, fontWeight: '700' },
  compactTitle: { position: 'absolute', left: 0, right: 0, top: 0, color: '#fff', fontSize: 16, lineHeight: 23, fontWeight: '700', textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 44, backgroundColor: '#fff', borderRadius: 4 }, input: { flex: 1, color: '#111', fontSize: 16, height: 44, paddingVertical: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 28 },
  label: { color: '#fff', fontSize: 12, lineHeight: 15, fontWeight: '600', textAlign: 'center', marginTop: 9 },
  coverTitle: { position: 'absolute', left: 9, right: 9, bottom: 9, color: '#fff', fontWeight: '700', fontSize: 17, lineHeight: 20, letterSpacing: -0.6 },
  badge: { position: 'absolute', right: -1, top: 0, width: 31, height: 31, borderRadius: 16, backgroundColor: '#90B8F0', alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingTop: 30, paddingHorizontal: 16, minHeight: 116 },
  button: { minHeight: 48, minWidth: 88, borderRadius: 26, paddingHorizontal: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, buttonText: { color: '#111', fontSize: 15, fontWeight: '700' },
  message: { color: '#bbb', marginVertical: 16, textAlign: 'center' }, count: { color: '#aaa', fontSize: 12, marginBottom: 12 },
});
