import { useI18n } from '../lib/i18n';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useAuth } from '../lib/auth';

export default function CreatorAccountsScreen() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme(); const { user } = useAuth();
  const { account, access, accessReady, accessError, refreshAccess, selectAccount } = useCreator();
  const [query, setQuery] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useFocusEffect(useCallback(() => { void refreshAccess(); }, [refreshAccess]));
  const choose = async (username: string | null) => {
    if (busy) return; setBusy(true); setError('');
    try { await selectAccount(username); router.dismissTo('/(tabs)/(profile)/profile'); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const matches = access.creators.filter(c => `${c.name} ${c.username}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <SafeAreaView style={s.screen}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { gap: 20, paddingBottom: 48 }]}>
    <View style={[s.navigationRow, { gap: 8 }]}><IconButton name="chevron-back" label={t("Back from creator accounts")} onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 24 }]}>{t("Creator accounts")}</Text></View>
    <Text style={s.body}>{user?.email}</Text>
    <Text style={s.body}>{t("Choose a creator to manage their profile, photos, songs and public playlists. Your personal library stays with your Coverlane account.")}</Text>
    {access.isAdmin && <Button title={t("Manage creator access")} icon="key-outline" secondary onPress={() => router.push('/creator-permissions')} />}
    {!!(error || accessError) && <Message error>{error || errorText(accessError)}</Message>}
    {!accessReady ? <Text style={s.body}>{t("Checking your creator access…")}</Text> : <>
      <Button title={t("Use my listener profile")} secondary disabled={busy} onPress={() => void choose(null)} />
      <TextInput accessibilityLabel={t("Find creator account")} placeholder={t("Find a creator by name or @username")} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} value={query} onChangeText={setQuery} style={s.input} />
      {!access.creators.length && <Text style={s.body}>{t("No creator profiles are assigned to this email yet. Ask Coverlane to grant access, then tap Refresh access.")}</Text>}
      {!!access.creators.length && !matches.length && <Text style={s.body}>{t("No matching creators.")}</Text>}
      {matches.map(c => <Pressable key={c.username} accessibilityRole="button" accessibilityLabel={t('Manage creator {name}', { name: c.name })} disabled={busy} onPress={() => void choose(c.username)} style={({ pressed }) => [s.row, { gap: 12, padding: 16, borderRadius: 12, backgroundColor: colors.card, opacity: pressed || busy ? 0.6 : 1 }]}>
        <View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.text, fontWeight: '700', fontSize: 17 }}>{c.name}</Text><Text style={s.body}>{account?.username === c.username ? t('@{username} · Managing', { username: c.username }) : `@${c.username}`}</Text></View><Icon name={account?.username === c.username ? 'checkmark' : 'chevron-forward'} />
      </Pressable>)}
    </>}
    <Button title={t(busy ? 'Opening creator…' : 'Refresh access')} secondary disabled={busy} onPress={() => void refreshAccess()} />
    <Button title={t("Use a creator access code")} secondary onPress={() => router.push('/creator-access')} />
  </ScrollView></SafeAreaView>;
}
