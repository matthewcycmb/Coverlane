import { useI18n } from '../lib/i18n';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Button, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useAuth } from '../lib/auth';

export default function CreatorAccess() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme(); const creator = useCreator();
  const auth = useAuth();
  const [code, setCode] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const claim = async () => {
    if (busy) return; setBusy(true); setError('');
    try {
      await creator.claim(code); setCode('');
      if (auth.progress?.completed_at) router.dismissTo('/(tabs)/(profile)/profile');
      else {
        const metadata = auth.user?.user_metadata || {};
        const hasDetails = (auth.progress?.birthday || metadata.birthday) && (auth.progress?.terms_version || metadata.terms_version);
        router.dismissTo(hasDetails ? '/onboarding/artists' : '/onboarding/birthday');
      }
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { gap: 24, paddingBottom: 32 }]}>
    <View style={s.navigationRow}><IconButton name="chevron-back" label={t("Back from creator access")} onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 24 }]}>{t("Creator Access Code")}</Text></View>
    <Text style={s.body}>{auth.user ? t('Enter the four-digit code issued for {email}. It unlocks the creator profile assigned to your account.', { email: auth.user.email || '' }) : t('Sign in with the email Coverlane issued your creator code to, then hold two fingers on the screen for three seconds.')}</Text>
    {auth.user ? <TextInput accessibilityLabel={t("Creator access code")} placeholder="• • • •" placeholderTextColor={colors.muted} value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 4))} autoCapitalize="none" autoCorrect={false} keyboardType="number-pad" maxLength={4} secureTextEntry style={[s.input, { textAlign: 'center', fontSize: 32, letterSpacing: 16, height: 72 }]} /> : <Button title={t("Sign in")} onPress={() => router.dismissTo('/onboarding/login')} />}
    {!!error && <Message error>{error}</Message>}
    {auth.user && <Button title={t(busy ? 'Connecting…' : 'Unlock creator profile')} disabled={busy || code.length !== 4} onPress={() => void claim()} />}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
