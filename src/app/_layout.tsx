import { NowPlayingIsland } from '../components/NowPlayingIsland';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { PaletteProvider } from '../lib/theme';
import { CreatorProvider } from '../lib/creator';
import { CollectionsProvider } from '../lib/collections';
import { TasteProvider } from '../lib/taste';
import { CreateProvider } from '../components/CreateMenu';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LibraryProvider } from '../lib/library';
import { PlayerProvider } from '../lib/player';
import { PreferencesProvider, usePreferences } from '../lib/preferences';
import { ProfileMenu } from '../components/ProfileMenu';
import { useTheme } from '../components/ui';
import VideoWarmup from '../components/VideoWarmup';
import { AuthProvider, useAuth } from '../lib/auth';
import { OnboardingProvider } from '../lib/onboarding';
import { ONBOARDING_FADE_MS } from '../lib/onboarding-state';
import { OpeningFade } from '../components/OpeningFade';
import { CreatorHold } from '../components/CreatorHold';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const unstable_settings = { anchor: '(tabs)' };
export default function RootLayout() {
  return <SafeAreaProvider><AuthProvider><OnboardingProvider><RootAccount /></OnboardingProvider></AuthProvider></SafeAreaProvider>;
}
function RootAccount() {
  const auth = useAuth();
  const [bootstrapped, setBootstrapped] = useState(false);
  const ready = auth.ready && !auth.progressLoading;
  useEffect(() => { if (ready) void Promise.resolve().then(() => setBootstrapped(true)); }, [ready]);
  // Wait once on a cold launch, then keep the navigator mounted during auth
  // transitions. Removing it mid-callback can discard the destination or cause
  // a browser reload that loses the recovery state.
  return <View style={{ flex: 1, backgroundColor: '#111111' }}>{(bootstrapped || ready) ? <AccountProviders key={auth.user?.id || 'signed-out'} /> : <View testID="account-connecting" style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 16 }}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '700' }}>Your library</Text><Text style={{ color: '#aaa', fontSize: 16 }}>Connecting to your account…</Text><Pressable accessibilityRole="button" onPress={() => void auth.reloadProgress()}><Text style={{ color: '#90B8F0', paddingVertical: 16 }}>Try again</Text></Pressable></View>}<OpeningFade /></View>;
}
function AccountProviders() {
  return <PreferencesProvider><PaletteProvider><CreatorProvider><LibraryProvider><CollectionsProvider><TasteProvider><PlayerProvider><CreateProvider>
    <VideoWarmup /><Navigation />
  </CreateProvider></PlayerProvider></TasteProvider></CollectionsProvider></LibraryProvider></CreatorProvider></PaletteProvider></PreferencesProvider>;
}

function Navigation() {
  const { colors, isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg, border: colors.bg, text: colors.text, primary: colors.accent } };
  const { reduceMotion } = usePreferences();
  const auth = useAuth();
  const entered = !!auth.user && !!auth.progress?.completed_at && !auth.recovery;
  const wasEntered = useRef(entered);
  const [entryOpacity] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    const entering = entered && !wasEntered.current;
    wasEntered.current = entered;
    if (!entering || reduceMotion) { entryOpacity.setValue(1); return; }
    // Protected routes deliberately switch without a native push animation.
    // Fade the whole destination together after the account is ready, once.
    entryOpacity.setValue(0);
    const animation = Animated.timing(entryOpacity, { toValue: 1, duration: ONBOARDING_FADE_MS, easing: Easing.bezier(0.22, 0.68, 0, 1), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [entered, reduceMotion, entryOpacity]);
  return <ThemeProvider value={theme}><CreatorHold><Animated.View testID="account-content" style={{ flex: 1, opacity: entryOpacity, backgroundColor: entered ? colors.bg : '#111' }}>
    <StatusBar style={!entered || isDark ? "light" : "dark"} />
    <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? 'none' : 'simple_push', animationDuration: 420, gestureEnabled: true, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={entered} redirectTo="/onboarding/welcome">
      <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
      <Stack.Screen name="player" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="share-song" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="new-playlist" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="playlist-cover" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="add-songs" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="save-to-playlist" options={{ presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal', sheetAllowedDetents: [0.85, 1], sheetGrabberVisible: true, sheetCornerRadius: 32, animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="import" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="edit-profile" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="recents" />
      <Stack.Screen name="settings" /><Stack.Screen name="creator-studio" /><Stack.Screen name="creator-playlists" />
      </Stack.Protected>
      <Stack.Protected guard={!entered} redirectTo="/">
        <Stack.Screen name="onboarding/index" options={{ animation: 'none' }} />
        <Stack.Screen name="onboarding/[step]" options={{ animation: reduceMotion ? 'none' : 'fade', animationDuration: ONBOARDING_FADE_MS, gestureEnabled: false, contentStyle: { backgroundColor: '#111' } }} />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" options={{ animation: reduceMotion ? 'none' : 'fade', animationDuration: ONBOARDING_FADE_MS, contentStyle: { backgroundColor: '#111' } }} />
      <Stack.Screen name="creator-access" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
    {entered && <><NowPlayingIsland /><ProfileMenu /></>}
    {!!(auth.error && !auth.progress?.completed_at) && <View style={{ position: 'absolute', inset: 0, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', padding: 32 }}><Text accessibilityRole="alert" style={{ color: '#fff', fontSize: 18, textAlign: 'center', marginBottom: 20 }}>{auth.error}</Text><Pressable onPress={() => void auth.reloadProgress()} accessibilityRole="button"><Text style={{ color: '#90B8F0', padding: 15 }}>Try again</Text></Pressable><Pressable onPress={() => void auth.signOut()} accessibilityRole="button"><Text style={{ color: '#fff', padding: 15 }}>Back to sign in</Text></Pressable></View>}
  </Animated.View></CreatorHold></ThemeProvider>;
}
