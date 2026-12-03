import { ISLANDCN_LICENSE } from '../lib/islandcn';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, router } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { nativeGlassAvailable } from '../components/Glass';
import { useState } from 'react';
import { useCreator } from '../lib/creator';
import { usePreferences } from '../lib/preferences';
import { Sheet } from '../components/Sheet';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import { useAuth } from '../lib/auth';
import { deleteListenerAccount } from '../lib/auth-client';
import { localStorage } from '../lib/storage';
import { useTaste } from '../lib/taste';
import { MusicPreferences } from '../components/MusicPreferences';

export default function SettingsScreen() {
  const auth = useAuth();
  const { taste, configure, reset: resetTaste } = useTaste();
  const { colors, s } = useTheme();
  const { preferences, setAppearance, setReducedMotion, clearSearches, clearHistory } = usePreferences();
  const creator = useCreator(); const [accountError, setAccountError] = useState('');
  const { refresh } = useLibrary(); const player = usePlayer();
  const [licenses, setLicenses] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false); const [deleting, setDeleting] = useState(false);
  const [deleteListener, setDeleteListener] = useState(false);
  const signOut = async () => {
    setAccountError('');
    try { if (creator.account) await creator.logout(); if (player.playbackRequested) player.toggle(); await auth.signOut(); }
    catch (e) { setAccountError((e as Error).message); }
  };
  const removeListener = async () => {
    if (deleting) return; setDeleting(true); setAccountError('');
    try {
      const uid = auth.user!.id;
      if (player.playbackRequested) player.toggle();
      await deleteListenerAccount();
      for (const key of [`songify.preferences.v1.${uid}`, `songify.collections.v1.${uid}`, `coverlane.onboarding.${uid}`, `coverlane.taste.v1.${uid}`]) localStorage.set(key, 'null');
      localStorage.set(`coverlane.collection-outbox.${uid}`, '[]');
    } catch (e) { setAccountError((e as Error).message); }
    finally { setDeleting(false); }
  };
  const deleteAccount = async () => {
    if (deleting) return;
    setDeleting(true); setAccountError('');
    try {
      const username = creator.account?.username;
      await creator.deleteAccount();
      if (player.artist?.username === username && player.playbackRequested) player.toggle();
      await refresh();
      setDeleteOpen(false);
    } catch (e) { setAccountError((e as Error).message); }
    finally { setDeleting(false); }
  };
  return <SafeAreaView style={s.screen}><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 24, paddingBottom: 40 }]}>
    <View style={[s.row, { gap: 12 }]}><IconButton name="chevron-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /><Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>Settings and privacy</Text></View>
    <View style={{ gap: 12 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>Appearance</Text>{(['dark', 'light', 'system'] as const).map(mode => <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={`${mode[0].toUpperCase() + mode.slice(1)} mode`} aria-checked={preferences.appearance === mode} accessibilityState={{ checked: preferences.appearance === mode }} onPress={() => setAppearance(mode)} style={[s.row, { padding: 14, backgroundColor: colors.card, borderRadius: 12, justifyContent: 'space-between' }]}><Text style={{ color: colors.text, fontSize: 16 }}>{mode === 'system' ? 'Use device setting' : mode === 'dark' ? 'Dark' : 'Light'}</Text>{preferences.appearance === mode && <Icon name="checkmark" color={colors.accent} />}</Pressable>)}</View>
    <View style={{ gap: 12 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>Account</Text><Text style={s.body}>{auth.user?.email}</Text>{creator.account && <><Text style={s.body}>Managing @{creator.account.username}</Text><Button title="Manage creator songs" secondary onPress={() => router.push('/creator-studio')} /><Button title="Return to listener profile" secondary onPress={() => void creator.logout().catch(e => setAccountError(e.message))} /><Button title="Delete creator account" secondary onPress={() => { setAccountError(''); setDeleteOpen(true); }} /></>}<Button title="Reset password" secondary onPress={() => { auth.setRecovery(true); router.push('/onboarding/forgot'); }} /><Button title="Sign out" secondary onPress={() => void signOut()} /><Button title="Delete my Coverlane account" secondary onPress={() => setDeleteListener(true)} />{!!accountError && <Message error>{accountError}</Message>}</View>
    <View style={[s.row, { gap: 20 }]}><View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontSize: 18 }}>Reduce motion</Text><Text style={s.body}>Use simpler transitions. Your device’s accessibility setting is always respected.</Text></View><Switch accessibilityLabel="Reduce motion" value={preferences.reducedMotion} onValueChange={setReducedMotion} trackColor={{ true: colors.accent }} /></View>
    <Text style={s.body}>{nativeGlassAvailable ? 'Apple Liquid Glass is enabled. Appearance and transparency follow your iPhone’s system settings.' : 'This device uses standard controls. Apple Liquid Glass is available on supported iPhones and iPads.'}</Text>
    <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>Your music preferences</Text>
    <MusicPreferences />
    <View style={[s.row, { gap: 16 }]}><Text style={[s.body, { flex: 1 }]}>Use listening history to improve recommendations</Text><Switch accessibilityLabel="Learn from listening history" value={taste.learning} onValueChange={learning => configure({ learning })} trackColor={{ true: colors.accent }} /></View>
    <Button title="Reset recommendation history" secondary onPress={() => void resetTaste().catch(() => setAccountError('Reset saved on this device. It will sync when your connection returns.'))} />
    <Text style={s.body}>Listening signals are private to your account and retained for up to 90 days. Resetting clears learned listening and hidden songs; your likes and onboarding choices still shape recommendations.</Text>
    <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>History on this device</Text>
    <Button title="Clear recent searches" secondary onPress={clearSearches} disabled={!preferences.recentSearches.length} />
    <Button title="Clear listening history" secondary onPress={clearHistory} disabled={!preferences.history.length} />
    <Text style={s.body}>Your account profile, playlists, liked songs, and follows are saved securely to your Coverlane account. Searches, recent listening, and profile photos are cached separately for each account on this device. Monthly listeners count listeners who played at least five seconds in the past 30 days.</Text>
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: 8 }}>Coverlane policies</Text>
      <Link href="https://coverlane.vercel.app/privacy/" style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>Privacy Policy ↗</Link>
      <Link href="https://coverlane.vercel.app/terms/" style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>Terms of Service ↗</Link>
      <Link href="https://coverlane.vercel.app/copyright/" style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>Copyright &amp; reporting ↗</Link>
    </View>
    <Button title="Open-source licenses" secondary onPress={() => setLicenses(!licenses)} />
    {licenses && <Text selectable style={s.body}>{ISLANDCN_LICENSE}</Text>}
  </ScrollView><Sheet visible={deleteOpen} title="Delete creator account?" onClose={() => !deleting && setDeleteOpen(false)}>
    <Text style={[s.body, { marginBottom: 20 }]}>This permanently removes your Coverlane creator profile, songs, uploaded photos, listening-count records, and creator access. Your source account and videos are not changed. Your listener account and saved playlists remain available.</Text>
    {!!accountError && <Message error>{accountError}</Message>}
    <Button title={deleting ? 'Deleting account…' : 'Permanently delete my creator account'} disabled={deleting} onPress={() => void deleteAccount()} />
  </Sheet><Sheet visible={deleteListener} title="Delete your Coverlane account?" onClose={() => !deleting && setDeleteListener(false)}><Text style={[s.body, { marginBottom: 20 }]}>This permanently deletes your login, profile, saved playlists, likes, and follows. If you manage a creator profile, access is revoked; the public catalog remains until you delete the creator profile separately.</Text>{!!accountError && <Message error>{accountError}</Message>}<Button title={deleting ? 'Deleting…' : 'Permanently delete my account'} disabled={deleting} onPress={() => void removeListener()} /></Sheet></SafeAreaView>;
}
