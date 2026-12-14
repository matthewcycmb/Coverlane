// Isolated account/service fixture. UI, account selection and crop code are real.
// No credentials or network calls; never bundled by the production entry point.
import { useSyncExternalStore } from 'react';
import { CreatorAccounts, isCreatorProfileReady } from '../../src/lib/creator-accounts';

const subscribers = new Set();
export const events = [];
export const photos = {};
let state = { preferences: { name: 'Matthew', bio: '', avatar: null, banner: null, appearance: 'dark' }, drawerOpen: false, route: '/', image: '', holdPicker: false, holdUpload: false, failUpload: false };
const emit = patch => { state = { ...state, ...patch }; for (const notify of subscribers) notify(); };
const profiles = Object.fromEntries(['alice', 'bob'].map(username => [username, { username, name: username === 'alice' ? 'Alice Artist' : 'Bob Artist', biography: '', avatar: null, banner: null, tracks: [], creatorPlaylists: [] }]));
let finishPicker, finishUpload, finishRestore;
export const accounts = new CreatorAccounts(async (_uid, route, body) => {
  events.push({ route, body });
  if (route === 'me') return { isAdmin: false, creators: Object.values(profiles) };
  const username = route.split('/')[1];
  if (route.endsWith('/me')) {
    if (state.holdRestore) await new Promise(resolve => { finishRestore = resolve; });
    return { profile: { ...profiles[username] }, artwork: {} };
  }
  if (route.endsWith('/photo')) {
    if (state.failUpload) throw new Error('Upload unavailable. Try again.');
    if (state.holdUpload) await new Promise(resolve => { finishUpload = resolve; });
    const file = `qa-${username}-${events.length}.jpg`;
    photos[file] = `data:image/jpeg;base64,${body.base64}`;
    return { file };
  }
  if (route.endsWith('/profile')) return (profiles[username] = { ...profiles[username], ...body });
  throw new Error(`Unexpected fixture request: ${route}`);
});
accounts.setUser('qa-owner');
void accounts.refresh();

const subscribe = fn => { subscribers.add(fn); return () => subscribers.delete(fn); };
export function useFixture() { return useSyncExternalStore(subscribe, () => state, () => state); }
export function usePreferences() {
  const current = useFixture();
  return { ...current, reduceMotion: true, setDrawerOpen: drawerOpen => emit({ drawerOpen }), updateProfile: async update => { events.push({ route: 'listener/profile', body: update }); emit({ preferences: { ...state.preferences, ...update } }); } };
}
export function useCreator() {
  const snapshot = useSyncExternalStore(accounts.subscribe, accounts.getSnapshot, accounts.getSnapshot);
  return { account: snapshot.profile ? { username: snapshot.profile.username, profile: snapshot.profile } : null,
    profileReady: isCreatorProfileReady(snapshot, 'qa-owner', true),
    photoUrl: file => photos[file] || file,
    uploadPhoto: async base64 => (await accounts.edit('photo', { base64 })).file,
    updateProfile: body => accounts.edit('profile', body),
  };
}
export const useAuth = () => ({ user: { id: 'qa-owner' } });
export const useLibrary = () => ({ refresh: async () => {} });
export const useI18n = () => ({ t: text => text, errorText: (e, fallback) => e?.message || fallback || String(e) });
export const router = { back: () => emit({ route: '/' }), navigate: route => emit({ route }) };
export async function launchImageLibraryAsync(options) {
  events.push({ route: 'picker', options });
  if (state.holdPicker) await new Promise(resolve => { finishPicker = resolve; });
  return { canceled: false, assets: [{ uri: state.image, base64: state.image.split(',')[1], mimeType: 'image/png' }] };
}
export const controls = {
  configure: emit,
  select: username => accounts.select(username),
  openEditor: () => emit({ route: '/edit-profile' }),
  openMenu: () => emit({ drawerOpen: true }),
  closeMenu: () => emit({ drawerOpen: false }),
  rename: name => accounts.edit('profile', { name }),
  setPhoto: async uri => { photos['avatar.jpg'] = uri; await accounts.edit('profile', { avatar: 'avatar.jpg' }); },
  startRestore: () => { emit({ holdRestore: true }); accounts.setUser('qa-owner', 'alice'); return accounts.refresh(); },
  finishRestore: () => { emit({ holdRestore: false }); finishRestore?.(); },
  finishPicker: () => { emit({ holdPicker: false }); finishPicker?.(); },
  finishUpload: () => { emit({ holdUpload: false }); finishUpload?.(); },
  inspect: () => ({ ...state, account: accounts.getSnapshot(), events, photos }),
};
