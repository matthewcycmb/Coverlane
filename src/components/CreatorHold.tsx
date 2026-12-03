import { useEffect, useMemo, type ReactNode } from 'react';
import { AppState, Keyboard, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { createCreatorHold } from '../lib/creator-hold';
export function CreatorHold({ children }: { children: ReactNode }) {
  const path = usePathname();
  const hold = useMemo(() => createCreatorHold(() => {
    if (path === '/creator-access') return;
    Keyboard.dismiss(); router.push('/creator-access');
  }), [path]);
  useEffect(() => {
    const app = AppState.addEventListener('change', state => { if (state !== 'active') hold.cancel(); });
    return () => { app.remove(); hold.cancel(); };
  }, [hold]);
  return <View style={{ flex: 1 }} onStartShouldSetResponderCapture={event => event.nativeEvent.touches.length >= 2} onResponderGrant={event => hold.begin(event.nativeEvent.touches)} onResponderMove={event => hold.update(event.nativeEvent.touches)} onResponderStart={event => hold.update(event.nativeEvent.touches)} onResponderEnd={event => hold.update(event.nativeEvent.touches)} onResponderRelease={() => hold.reset()} onResponderTerminate={() => hold.cancel()} onResponderTerminationRequest={() => true}>{children}</View>;
}
