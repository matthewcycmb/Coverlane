import { useI18n } from '../lib/i18n';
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
import { APP_THEMES } from '../lib/app-themes';
import { useAppIcon } from '../lib/app-icon';
import { POLICY_URLS } from '../lib/legal';

export default function SettingsScreen() {
  const { t, errorText } = useI18n();
  const auth = useAuth();
  const { taste, configure, reset: resetTaste } = useTaste();
  const { colors, s } = useTheme();
  const { icon } = useAppIcon();
  const { preferences, setAppearance, setReducedMotion, clearSearches, clearHistory } = usePreferences();
  const creator = useCreator(); const [accountError, setAccountError] = useState('');
  const { refresh } = useLibrary(); const player = usePlayer();
  const [licenses, setLicenses] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false); const [deleting, setDeleting] = useState(false);
  const [deleteListener, setDeleteListener] = useState(false);
  const [marketingBusy, setMarketingBusy] = useState(false);
  const updateMarketing = async (marketing: boolean) => {
    if (marketingBusy) return;
    setMarketingBusy(true); setAccountError('');
    try { await auth.saveProgress({ marketing }); }
    catch (e) { setAccountError(errorText(e)); }
    finally { setMarketingBusy(false); }
  };
  const signOut = async () => {
    setAccountError('');
    try { if (creator.account) await creator.logout(); if (player.playbackRequested) player.toggle(); await auth.signOut(); }
    catch (e) { setAccountError(errorText(e)); }
  };
  const removeListener = async () => {
    if (deleting) return; setDeleting(true); setAccountError('');
    try {
      const uid = auth.user!.id;
      if (player.playbackRequested) player.toggle();
      await deleteListenerAccount();
      for (const key of [`songify.preferences.v1.${uid}`, `songify.collections.v1.${uid}`, `coverlane.onboarding.${uid}`, `coverlane.taste.v1.${uid}`]) localStorage.set(key, 'null');
      localStorage.set(`coverlane.collection-outbox.${uid}`, '[]');
    } catch (e) { setAccountError(errorText(e)); }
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
    } catch (e) { setAccountError(errorText(e)); }
    finally { setDeleting(false); }
  };
  return <SafeAreaView style={s.screen}><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 24, paddingBottom: 40 }]}>
    <View style={[s.navigationRow, { gap: 12 }]}><IconButton name="chevron-back" label={t("Back")} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /><Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{t("Settings and privacy")}</Text></View>
    <View style={{ gap: 12 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t("Appearance")}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Choose app theme")} onPress={() => router.push('/appearance')} style={[s.row, { padding: 14, backgroundColor: colors.card, borderRadius: 12, justifyContent: 'space-between', gap: 12 }]}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 16 }}>{t("App theme")}</Text><Text style={s.body}>{t(APP_THEMES.find(theme => theme.id === preferences.appearance)?.name || (preferences.appearance === 'system' ? 'Use device setting' : 'Light'))}</Text></View><Icon name="chevron-forward" color={colors.muted} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t("Choose app icon")} onPress={() => router.push('/app-icon')} style={[s.row, { padding: 14, backgroundColor: colors.card, borderRadius: 12, justifyContent: 'space-between', gap: 12 }]}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 16 }}>{t("App icon and logo")}</Text><Text style={s.body}>{t(icon.name)}</Text></View><Icon name="chevron-forward" color={colors.muted} /></Pressable>{(['light', 'system'] as const).map(mode => <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={t(mode === 'system' ? 'System mode' : 'Light mode')} aria-checked={preferences.appearance === mode} accessibilityState={{ checked: preferences.appearance === mode }} onPress={() => setAppearance(mode)} style={[s.row, { padding: 14, backgroundColor: colors.card, borderRadius: 12, justifyContent: 'space-between' }]}><Text style={{ color: colors.text, fontSize: 16 }}>{t(mode === 'system' ? 'Use device setting' : 'Light')}</Text>{preferences.appearance === mode && <Icon name="checkmark" color={colors.accent} />}</Pressable>)}</View>
    <View style={{ gap: 12 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t("Account")}</Text><Text style={s.body}>{auth.user?.email}</Text><Button title={t("Open shared music")} secondary onPress={() => router.push('/open' as never)} /><Button title={t("Creator accounts")} secondary onPress={() => router.push('/creator-accounts')} />{creator.access.isAdmin && <Button title={t("Manage creator access")} secondary onPress={() => router.push('/creator-permissions')} />}{creator.account && <><Text style={s.body}>{t('Managing @{username}', { username: creator.account.username })}</Text><Button title={t("Manage creator songs")} secondary onPress={() => router.push('/creator-studio')} /><Button title={t("Return to listener profile")} secondary onPress={() => void creator.logout().catch(e => setAccountError(errorText(e)))} />{creator.canDelete && <Button title={t("Delete creator account")} secondary onPress={() => { setAccountError(''); setDeleteOpen(true); }} />}</>}<Button title={t("Reset password")} secondary onPress={() => { auth.setRecovery(true); router.push('/onboarding/forgot'); }} /><Button title={t("Sign out")} secondary onPress={() => void signOut()} /><Button title={t("Delete my Coverlane account")} secondary onPress={() => setDeleteListener(true)} />{!!accountError && <Message error>{accountError}</Message>}</View>
    <View style={[s.row, { gap: 20 }]}><View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontSize: 18 }}>{t("Reduce motion")}</Text><Text style={s.body}>{t("Use simpler transitions. Your device’s accessibility setting is always respected.")}</Text></View><Switch accessibilityLabel={t("Reduce motion")} value={preferences.reducedMotion} onValueChange={setReducedMotion} trackColor={{ true: colors.accent }} /></View>
    <Text style={s.body}>{t(nativeGlassAvailable ? 'Apple Liquid Glass is enabled. Appearance and transparency follow your iPhone’s system settings.' : 'This device uses standard controls. Apple Liquid Glass is available on supported iPhones and iPads.')}</Text>
    <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t("Your music preferences")}</Text>
    <MusicPreferences />
    <View style={[s.row, { gap: 16 }]}><Text style={[s.body, { flex: 1 }]}>{t("Use listening history to improve recommendations")}</Text><Switch accessibilityLabel={t("Learn from listening history")} value={taste.learning} onValueChange={learning => configure({ learning })} trackColor={{ true: colors.accent }} /></View>
    <Button title={t("Reset recommendation history")} secondary onPress={() => void resetTaste().catch(() => setAccountError(t('Reset saved on this device. It will sync when your connection returns.')))} />
    <Text style={s.body}>{t("Listening signals are private to your account and retained for up to 90 days. Resetting clears learned listening and hidden songs; your likes and onboarding choices still shape recommendations.")}</Text>
    <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t("History on this device")}</Text>
    <Button title={t("Clear recent searches")} secondary onPress={clearSearches} disabled={!preferences.recentSearches.length} />
    <Button title={t("Clear listening history")} secondary onPress={clearHistory} disabled={!preferences.history.length} />
    <Text style={s.body}>{t("Your account profile, playlists, liked songs, and follows are saved securely to your Coverlane account. Searches, recent listening, and profile photos are cached separately for each account on this device. Monthly listeners count listeners who played at least five seconds in the past 30 days.")}</Text>
    <View style={{ gap: 4 }}>
      <View style={[s.row, { gap: 16 }]}><Text style={[s.body, { flex: 1 }]}>{t("Receive news and music updates")}</Text><Switch accessibilityLabel={t("Receive news and music updates")} value={auth.progress?.marketing === true} disabled={marketingBusy || !auth.progress} onValueChange={value => void updateMarketing(value)} trackColor={{ true: colors.accent }} /></View>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: 8 }}>{t("Coverlane policies")}</Text>
      <Link href={POLICY_URLS.privacy} style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>{t("Privacy Policy ↗")}</Link>
      <Link href={POLICY_URLS.terms} style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>{t("Terms of Service ↗")}</Link>
      <Link href={POLICY_URLS.copyright} style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>{t("Copyright & reporting ↗")}</Link>
      <Link href={POLICY_URLS.privacyRequest} style={{ color: colors.accent, fontSize: 16, paddingVertical: 12 }}>{t("Request a copy or deletion of my data ↗")}</Link>
    </View>
    <Button title={t("Open-source licenses")} secondary onPress={() => setLicenses(!licenses)} />
    {licenses && <Text selectable style={s.body}>{ISLANDCN_LICENSE}</Text>}
  </ScrollView><Sheet visible={deleteOpen} title={t("Delete creator account?")} onClose={() => !deleting && setDeleteOpen(false)}>
    <Text style={[s.body, { marginBottom: 20 }]}>{t("This permanently removes your Coverlane creator profile, songs, uploaded photos, listening-count records, and creator access. Your source account and videos are not changed. Your listener account and saved playlists remain available.")}</Text>
    {!!accountError && <Message error>{accountError}</Message>}
    <Button title={t(deleting ? 'Deleting account…' : 'Permanently delete my creator account')} disabled={deleting} onPress={() => void deleteAccount()} />
  </Sheet><Sheet visible={deleteListener} title={t("Delete your Coverlane account?")} onClose={() => !deleting && setDeleteListener(false)}><Text style={[s.body, { marginBottom: 20 }]}>{t("This permanently deletes your login, profile, saved playlists, likes, and follows. If you manage a creator profile, access is revoked; the public catalog remains until you delete the creator profile separately.")}</Text>{!!accountError && <Message error>{accountError}</Message>}<Button title={t(deleting ? 'Deleting…' : 'Permanently delete my account')} disabled={deleting} onPress={() => void removeListener()} /></Sheet></SafeAreaView>;
}
