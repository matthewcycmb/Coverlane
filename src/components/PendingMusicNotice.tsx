import { useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { contentIntent } from '../lib/content-intent-store';
import { useI18n } from '../lib/i18n';

export function PendingMusicNotice() {
  const { t } = useI18n();
  const pending = useSyncExternalStore(contentIntent.subscribe, contentIntent.getSnapshot, contentIntent.getSnapshot);
  return pending ? <View style={{ padding: 14, backgroundColor: '#1d2838', borderRadius: 16, gap: 8 }}><Text style={{ color: '#fff', lineHeight: 21, textAlign: 'center' }}>{t('Your shared music is saved. Finish setting up your account to open it.')}</Text><Pressable accessibilityRole="button" onPress={() => contentIntent.clear(pending.id)} style={{ alignSelf: 'center', padding: 8 }}><Text style={{ color: '#90B8F0' }}>{t('Not now')}</Text></Pressable></View> : <Pressable accessibilityRole="button" onPress={() => router.push('/open' as never)} style={{ padding: 12, alignSelf: 'center' }}><Text style={{ color: '#90B8F0', fontWeight: '600' }}>{t('Open shared music')}</Text></Pressable>;
}
