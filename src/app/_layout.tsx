import { NowPlayingIsland } from '../components/NowPlayingIsland';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { PaletteProvider } from '../lib/theme';
import { CreatorProvider } from '../lib/creator';
import { CoverUploadsProvider } from '../lib/cover-uploads';
import { CoverReadyNotice } from '../components/CoverReadyNotice';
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
import { AppIconProvider } from '../lib/app-icon';
import { StartupReadyContext } from '../lib/startup';
import { CreatorHold } from '../components/CreatorHold';
import { ContentLinkCoordinator } from '../components/ContentLinkCoordinator';
import { InstallLinkPrompt } from '../components/InstallLinkPrompt';
import { I18nProvider, useI18n } from '../lib/i18n';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const unstable_settings = { anchor: '(tabs)' };
export default function RootLayout() {
  return <I18nProvider><SafeAreaProvider><AppIconProvider><AuthProvider><OnboardingProvider><RootAccount /></OnboardingProvider></AuthProvider></AppIconProvider></SafeAreaProvider></I18nProvider>;
}
function RootAccount() {
  const auth = useAuth();
  const [bootstrapped, setBootstrapped] = useState(false);
  const [contentReady, setContentReady] = useState(false);
  const onContentReady = useCallback(() => setContentReady(true), []);
  const ready = auth.ready && !auth.progressLoading;
  useEffect(() => { if (ready) void Promise.resolve().then(() => setBootstrapped(true)); }, [ready]);
  // Wait once on a cold launch, then keep the navigator mounted during auth
  // transitions. Removing it mid-callback can discard the destination or cause
  // a browser reload that loses the recovery state.
  return <StartupReadyContext.Provider value={onContentReady}><View style={{ flex: 1, backgroundColor: '#111111' }}>{(bootstrapped || ready) && <AccountProviders key={auth.user?.id || 'signed-out'} onReady={onContentReady} />}<OpeningFade ready={(bootstrapped || ready) && contentReady} /></View></StartupReadyContext.Provider>;
}
function AccountProviders({ onReady }: { onReady: () => void }) {
  return <PreferencesProvider><PaletteProvider><CreatorProvider><LibraryProvider><CollectionsProvider><TasteProvider><PlayerProvider><CoverUploadsProvider><CreateProvider>
    <VideoWarmup /><Navigation onReady={onReady} />
  </CreateProvider></CoverUploadsProvider></PlayerProvider></TasteProvider></CollectionsProvider></LibraryProvider></CreatorProvider></PaletteProvider></PreferencesProvider>;
}

function Navigation({ onReady }: { onReady: () => void }) {
  const { t, errorText } = useI18n();
  const { colors, isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg, border: colors.bg, text: colors.text, primary: colors.accent } };
  const { reduceMotion } = usePreferences();
  const auth = useAuth();
  const entered = !!auth.user && !!auth.progress?.completed_at && !auth.recovery;
  const pathname = usePathname();
  const themed = entered || pathname === '/onboarding/theme' || pathname === '/onboarding/app-icon';
  const lightStatus = !themed || isDark || ['/player', '/share-song', '/share-profile', '/share-playlist', '/auth/callback'].includes(pathname);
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
  return <ThemeProvider value={theme}><CreatorHold><Animated.View testID="account-content" onLayout={pathname === '/' || pathname.startsWith('/onboarding/') ? undefined : onReady} style={{ flex: 1, opacity: entryOpacity, backgroundColor: themed ? colors.bg : '#111' }}>
    <StatusBar style={lightStatus ? "light" : "dark"} />
    <Stack screenOptions={{ statusBarStyle: lightStatus ? 'light' : 'dark', headerShown: false, animation: reduceMotion ? 'none' : 'simple_push', animationDuration: 420, gestureEnabled: true, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={entered} redirectTo="/onboarding/welcome">
      <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
      <Stack.Screen name="player" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="share-song" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="share-profile" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="share-playlist" options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: 'transparent' } }} />
      <Stack.Screen name="new-playlist" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="playlist-cover" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="add-songs" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="save-to-playlist" options={{ presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal', sheetAllowedDetents: [0.85, 1], sheetGrabberVisible: true, sheetCornerRadius: 32, animation: 'slide_from_bottom', gestureEnabled: true }} />
      <Stack.Screen name="import" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="edit-profile" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="recents" />
      <Stack.Screen name="shared/[token]" />
      <Stack.Screen name="settings" /><Stack.Screen name="creator-studio" /><Stack.Screen name="creator-playlists" />
      <Stack.Screen name="upload-cover" /><Stack.Screen name="cover-uploads" />
      <Stack.Screen name="creator-accounts" /><Stack.Screen name="creator-permissions" />
      <Stack.Screen name="appearance" options={{ gestureEnabled: false }} />
      <Stack.Screen name="app-icon" />
      </Stack.Protected>
      <Stack.Protected guard={!entered} redirectTo="/">
        <Stack.Screen name="onboarding/index" options={{ animation: 'none' }} />
        <Stack.Screen name="onboarding/[step]" options={{ animation: reduceMotion ? 'none' : 'fade', animationDuration: ONBOARDING_FADE_MS, gestureEnabled: false, contentStyle: { backgroundColor: themed ? colors.bg : '#111' } }} />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" options={{ animation: reduceMotion ? 'none' : 'fade', animationDuration: ONBOARDING_FADE_MS, contentStyle: { backgroundColor: '#111' } }} />
      <Stack.Screen name="open" options={{ animation: 'none', contentStyle: { backgroundColor: '#111' } }} />
      <Stack.Screen name="creator-access" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
    <ContentLinkCoordinator entered={entered} />
    <InstallLinkPrompt entered={entered} />
    {entered && <><NowPlayingIsland /><ProfileMenu /><CoverReadyNotice /></>}
    {!!(auth.error && !auth.progress?.completed_at) && <View style={{ position: 'absolute', inset: 0, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', padding: 32 }}><Text accessibilityRole="alert" style={{ color: '#fff', fontSize: 18, textAlign: 'center', marginBottom: 20 }}>{errorText(auth.error)}</Text><Pressable onPress={() => void auth.reloadProgress()} accessibilityRole="button"><Text style={{ color: '#90B8F0', padding: 15 }}>{t('Try again')}</Text></Pressable><Pressable onPress={() => void auth.signOut()} accessibilityRole="button"><Text style={{ color: '#fff', padding: 15 }}>{t('Back to sign in')}</Text></Pressable></View>}
  </Animated.View></CreatorHold></ThemeProvider>;
}
