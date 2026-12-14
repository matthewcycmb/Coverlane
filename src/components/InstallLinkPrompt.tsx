import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { router, usePathname } from 'expo-router';
import { localStorage } from '../lib/storage';
import { contentIntent } from '../lib/content-intent-store';
import { useI18n } from '../lib/i18n';
import { Button } from './ui';
import { PasteSharedMusic } from './PasteSharedMusic';

const key = 'coverlane.install-link-offered.v1';
export function InstallLinkPrompt({ entered }: { entered: boolean }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const pending = useSyncExternalStore(contentIntent.subscribe, contentIntent.getSnapshot, contentIntent.getSnapshot);
  const [visible, setVisible] = useState(false);
  const [offered, setOffered] = useState(() => { try { return localStorage.get(key) === '1'; } catch { return false; } });
  const close = () => { setVisible(false); setOffered(true); try { localStorage.set(key, '1'); } catch {} };
  useEffect(() => {
    if (!pending && pathname !== '/open') return;
    // A direct incoming link supersedes an unopened clipboard invitation.
    queueMicrotask(() => { setVisible(false); setOffered(true); });
  }, [pending, pathname]);
  useEffect(() => {
    if (Platform.OS === 'web' || offered || pending || (!entered && pathname !== '/onboarding/welcome') || pathname === '/open') return;
    try { if (localStorage.get(key) === '1') return; } catch {}
    let active = true;
    // Only test whether a URL exists. The native Paste control reads its value
    // after an explicit tap, without polling or a clipboard permission popup.
    void (Platform.OS === 'ios' ? Clipboard.hasUrlAsync() : Clipboard.hasStringAsync()).then(hasLink => {
      if (!active) return;
      if (hasLink) setVisible(true);
      else { setOffered(true); try { localStorage.set(key, '1'); } catch {} }
    }).catch(() => {});
    return () => { active = false; };
  }, [offered, pending, entered, pathname]);
  // This first-launch confirmation shares the navigator's surface. UIKit can
  // coalesce initial redirects with Modal presentation/dismissal callbacks;
  // an ordinary overlay needs neither callback before accepting the link.
  if (!visible || pending || pathname === '/open') return null;
  return <View testID="install-link-prompt" style={[StyleSheet.absoluteFill, { zIndex: 10000, justifyContent: 'center', paddingHorizontal: 20, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: '#0009' }]}>
      <View accessibilityViewIsModal onAccessibilityEscape={close} style={{ width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: '#202020', borderRadius: 24, padding: 24, gap: 20 }}>
        <Text accessibilityRole="header" style={{ color: '#fff', fontSize: 24, fontWeight: '700', textAlign: 'center' }}>{t('Open shared music')}</Text>
        <PasteSharedMusic onOpen={link => {
          close();
          router.push({ pathname: '/open', params: { link } } as never);
        }} />
        <Button title={t('Not now')} secondary onPress={close} />
      </View>
  </View>;
}
