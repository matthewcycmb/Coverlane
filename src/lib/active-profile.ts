import { useCreator } from './creator';
import { usePreferences } from './preferences';

// Creator mode changes the displayed identity, never the saved listener profile.
// During restoration, do not briefly present the listener as the active creator.
export function useActiveProfile() {
  const { account, profileReady, photoUrl } = useCreator();
  const { preferences } = usePreferences();
  if (!profileReady) return { ready: false, name: '', avatar: null, username: null };
  if (account) return {
    ready: true,
    name: account.profile.name || account.username,
    avatar: account.profile.avatar ? photoUrl(account.profile.avatar) || null : null,
    username: account.username,
  };
  return { ready: true, name: preferences.name, avatar: preferences.avatar, username: null };
}
