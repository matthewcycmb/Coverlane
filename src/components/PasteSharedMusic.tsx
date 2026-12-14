import { useState } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { contentWebURL, parseContentLink } from '../../website/shared/content-links';
import { useI18n } from '../lib/i18n';
import { Button } from './ui';

export function PasteSharedMusic({ onOpen }: { onOpen?: (url: string) => void }) {
  const { t } = useI18n();
  const [error, setError] = useState(false);
  const accept = (text: string) => {
    const destination = parseContentLink(text);
    if (!destination) { setError(true); return; }
    const url = contentWebURL(destination);
    if (onOpen) onOpen(url);
    else router.push({ pathname: '/open', params: { link: url } } as never);
  };
  return <View style={{ gap: 14, alignItems: 'center' }}>
    <Text style={{ color: '#b3b3b3', fontSize: 16, lineHeight: 23, textAlign: 'center' }}>{t('Paste the Coverlane link you saved before installing. We’ll open that music after you finish setting up your account.')}</Text>
    {Clipboard.isPasteButtonAvailable ? <Clipboard.ClipboardPasteButton testID="paste-shared-music" accessibilityLabel={t('Open shared music')} acceptedContentTypes={['url', 'plain-text']} displayMode="iconAndLabel" backgroundColor="#90B8F0" foregroundColor="#10233b" style={{ width: 160, height: 48 }} onPress={data => { if (data.type === 'text') accept(data.text); }} /> : <Button title={t('Open shared music')} onPress={() => { void Clipboard.getStringAsync().then(accept).catch(() => setError(true)); }} />}
    {error && <Text accessibilityRole="alert" style={{ color: '#ffb6b6', textAlign: 'center' }}>{t('Copy a Coverlane song, playlist, or profile link and try again.')}</Text>}
  </View>;
}
