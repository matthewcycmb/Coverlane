import { useEffect, useSyncExternalStore } from 'react';
import { router, usePathname, useRootNavigationState } from 'expo-router';
import { contentNativePath } from '../../website/shared/content-links';
import { contentIntent } from '../lib/content-intent-store';

export function ContentLinkCoordinator({ entered }: { entered: boolean }) {
  const pending = useSyncExternalStore(contentIntent.subscribe, contentIntent.getSnapshot, contentIntent.getSnapshot);
  const navigation = useRootNavigationState();
  const pathname = usePathname();
  useEffect(() => {
    if (!entered || !navigation?.key || !pending || pathname.startsWith('/onboarding/') || pathname === '/auth/callback') return;
    // An external link arrives on the root /open route, potentially above a
    // player or sharing modal. Remove those presentations before selecting a
    // tab destination, so an old transparent modal cannot cover the new page.
    if (router.canDismiss()) router.dismissAll();
    router.replace(contentNativePath(pending.destination, pending.id) as never);
    contentIntent.clear(pending.id);
  }, [entered, navigation?.key, pending, pathname]);
  return null;
}
