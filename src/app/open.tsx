import { useEffect, useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseContentLink } from '../../website/shared/content-links';
import { contentIntent } from '../lib/content-intent-store';
import { localStorage } from '../lib/storage';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { Button } from '../components/ui';
import { PasteSharedMusic } from '../components/PasteSharedMusic';

export default function OpenContent() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  const { t } = useI18n();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const remembered = useRef('');
  const valid = typeof link === 'string' && !!parseContentLink(link);
  useEffect(() => {
    if (!valid || !link || remembered.current === link || !auth.ready || auth.progressLoading) return;
    remembered.current = link;
    try { localStorage.set('coverlane.install-link-offered.v1', '1'); } catch {}
    contentIntent.remember(link);
    if (!auth.user || !auth.progress?.completed_at || auth.recovery) router.replace('/onboarding/welcome');
  }, [link, valid, auth.ready, auth.progressLoading, auth.user, auth.progress?.completed_at, auth.recovery]);
  return <View style={{ flex: 1, backgroundColor: '#111', padding: 28, paddingTop: insets.top + 30, justifyContent: 'center', gap: 24 }}>
    <Text accessibilityRole="header" style={{ color: '#fff', fontWeight: '700', fontSize: 28, textAlign: 'center' }}>{t(valid ? 'Opening your music…' : 'Open shared music')}</Text>
    {!valid && <><PasteSharedMusic />{link && <Text accessibilityRole="alert" style={{ color: '#b3b3b3', textAlign: 'center' }}>{t('This Coverlane link is incomplete. Try opening the original link again.')}</Text>}<Button title={t('Go back')} secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/')} /></>}
  </View>;
}
