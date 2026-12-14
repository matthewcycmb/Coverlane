import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { exchangeCallback, supabase } from '../../lib/auth-client';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
export default function Callback() {
  const { t, errorText } = useI18n();
  const params = useLocalSearchParams<{ code?: string; recovery?: string; error_description?: string }>(); const auth = useAuth(); const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    if (params.recovery === '1') auth.setRecovery(true);
    const work = async () => {
      if (params.error_description) throw new Error(params.error_description);
      if (params.code) await exchangeCallback(`coverlane://auth/callback?code=${encodeURIComponent(params.code)}`);
      else if (!(await supabase.auth.getSession()).data.session) throw new Error('This sign-in link is incomplete. Please request another email.');
      if (alive) router.replace(params.recovery === '1' ? '/onboarding/new-password' : '/');
    };
    void work().catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
    // Callback exchange is idempotent and must not restart on auth state updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code, params.recovery, params.error_description]);
  return <View style={{ flex: 1, backgroundColor: '#111', justifyContent: 'center', padding: 32 }}><Text style={{ color: '#fff', textAlign: 'center', fontSize: 20, marginBottom: 20 }}>{error ? errorText(error) : t('Signing you in…')}</Text>{error ? <Pressable accessibilityRole="button" onPress={() => router.replace('/onboarding/login')}><Text style={{ color: '#90B8F0', textAlign: 'center' }}>{t('Back to log in')}</Text></Pressable> : <ActivityIndicator color="#90B8F0" />}</View>;
}
