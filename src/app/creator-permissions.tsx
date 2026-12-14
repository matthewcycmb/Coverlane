import { useI18n } from '../lib/i18n';
import { useCallback, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Button, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useAuth } from '../lib/auth';
import type { CreatorGrant } from '../lib/creator-accounts';
import { Sheet } from '../components/Sheet';

export default function CreatorPermissionsScreen() {
  const { user } = useAuth();
  // Account changes discard any recipient email and unfinished confirmation.
  return <PermissionsForm key={user?.id || 'signed-out'} />;
}
function PermissionsForm() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme();
  const { access, accessReady, accessError, refreshAccess, grants, changeGrant } = useCreator();
  const [rows, setRows] = useState<CreatorGrant[]>([]), [username, setUsername] = useState(''), [email, setEmail] = useState(''), [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<{ action: 'grant' | 'revoke'; username: string; email: string } | null>(null);
  const active = useRef(false);
  useFocusEffect(useCallback(() => {
    let live = true;
    void refreshAccess();
    if (access.isAdmin) void grants().then(result => { if (live) setRows(result); }).catch(e => { if (live) setError(errorText(e)); });
    return () => { live = false; };
  }, [refreshAccess, grants, access.isAdmin, errorText]));
  const selected = access.creators.find(c => c.username === username);
  const valid = !!selected && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const save = async () => {
    if (!confirm || active.current) return;
    active.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await changeGrant(confirm.action, confirm.username, confirm.email);
      setConfirm(null);
      if (confirm.action === 'grant') setEmail('');
      setNotice(t(confirm.action === 'grant' ? 'Creator access granted. They can choose this profile in Creator accounts or the website’s Creator studio.' : 'Creator access revoked. Their listener account and the public profile remain.'));
      setRows(await grants());
    } catch (e) { setError(errorText(e)); } finally { active.current = false; setBusy(false); }
  };
  const choose = access.creators.filter(c => `${c.name} ${c.username}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12);
  return <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { gap: 18, paddingBottom: 48 }]}>
    <View style={[s.navigationRow, { gap: 8 }]}><IconButton name="chevron-back" label={t("Back from creator permissions")} onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 23 }]}>{t("Manage creator access")}</Text></View>
    {!!(error || accessError) && <Message error>{error || errorText(accessError)}</Message>}
    {!accessReady ? <Text style={s.body}>{t("Checking administrator access…")}</Text> : !access.isAdmin ? <Message>{t("Only the Coverlane administrator can grant creator access.")}</Message> : <>
      <Text style={s.body}>{t("Assign a creator to the exact email they use for Coverlane. You can grant access before signup; they must verify that email before editing.")}</Text>
      <TextInput accessibilityLabel={t("Search creators to grant access")} placeholder={t("Search name or @username")} placeholderTextColor={colors.muted} value={query} onChangeText={value => { setQuery(value); setUsername(''); setConfirm(null); }} autoCapitalize="none" autoCorrect={false} editable={!busy} style={s.input} />
      {!selected ? choose.map(c => <Button key={c.username} title={`${c.name} (@${c.username})`} secondary disabled={busy} onPress={() => { setUsername(c.username); setConfirm(null); }} />) : <View style={{ gap: 8 }}><Text style={{ color: colors.text, fontWeight: '700', fontSize: 18 }}>{selected.name} (@{selected.username})</Text><Button title={t("Choose another creator")} secondary disabled={busy} onPress={() => { setUsername(''); setConfirm(null); }} /></View>}
      <TextInput accessibilityLabel={t("Account email for creator access")} placeholder="artist@gmail.com" placeholderTextColor={colors.muted} value={email} onChangeText={value => { setEmail(value); setConfirm(null); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} editable={!busy} style={s.input} />
      <Button title={t("Grant access")} disabled={busy || !valid} onPress={() => { Keyboard.dismiss(); setNotice(''); setError(''); setConfirm({ action: 'grant', username, email: email.trim().toLowerCase() }); }} />
      {!!notice && <Message>{notice}</Message>}
      <Text style={{ color: colors.text, fontSize: 21, fontWeight: '700' }}>{t("Assigned access")}</Text>
      {!rows.length && <Text style={s.body}>{t("No email grants yet.")}</Text>}
      {rows.map(g => <View key={`${g.username}:${g.email}`} style={{ gap: 8, padding: 16, borderRadius: 12, backgroundColor: colors.card }}><Text style={{ color: colors.text, fontWeight: '600' }}>{g.email}</Text><Text style={s.body}>@{g.username} · {t(g.claimed ? 'Active' : 'Awaiting verified signup')}</Text><Pressable accessibilityRole="button" accessibilityLabel={t('Revoke {email} access to {username}', { email: g.email, username: g.username })} disabled={busy} onPress={() => { setNotice(''); setConfirm({ action: 'revoke', username: g.username, email: g.email }); }} style={{ paddingVertical: 12 }}><Text style={{ color: colors.accent }}>{t("Revoke access")}</Text></Pressable></View>)}
    </>}
  </ScrollView></KeyboardAvoidingView><Sheet visible={!!confirm} title={t(confirm?.action === 'grant' ? 'Confirm creator access' : 'Revoke creator access?')} onClose={() => { if (!busy) setConfirm(null); }}><View style={{ gap: 16 }}>
    <Text style={s.body}>{t(confirm?.action === 'grant' ? '{email} will be able to edit @{username}’s profile, photos, songs and public playlists.' : '{email} will lose editing access to @{username}’s profile, photos, songs and public playlists.', { email: confirm?.email || '', username: confirm?.username || '' })}</Text>
    {!!error && <Message error>{error}</Message>}
    <Button title={t(busy ? 'Saving…' : confirm?.action === 'grant' ? 'Confirm grant access' : 'Confirm revoke access')} disabled={busy} onPress={() => void save()} />
  </View></Sheet></SafeAreaView>;
}
