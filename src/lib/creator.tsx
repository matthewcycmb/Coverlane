import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { request, setCreatorSession, mediaUrl } from './api';
import type { Playlist } from './types';
import { useAuth } from './auth';
import { accountRequest } from './auth-client';
import { CreatorAccounts, emptyCreatorAccountState, isCreatorProfileReady, type CreatorGrant, type CreatorAccess } from './creator-accounts';
import { creatorConsoleRequest } from './creator-console';
import { localStorage } from './storage';
import { CreatorArtwork } from './creator-artwork';

// Native sessions live in Keychain/Keystore. Browser previews retain them only in
// memory; they are never stored alongside public listener preferences.
const key = 'songify.creator.session.v1';
type Session = { username: string; expiresAt: number; profile: Playlist; token?: string; userId?: string };
const Context = createContext<{ account: Session | null; ready: boolean; profileReady: boolean; canDelete: boolean; access: CreatorAccess; accessError: string; accessReady: boolean; refreshAccess: () => Promise<void>; selectAccount: (username: string | null) => Promise<void>; grants: () => Promise<CreatorGrant[]>; changeGrant: (action: 'grant' | 'revoke', username: string, email: string) => Promise<void>; uploadPhoto: (base64: string) => Promise<string>; photoUrl: (file: string) => string | undefined; claim: (code: string) => Promise<void>; logout: () => Promise<void>; deleteAccount: () => Promise<void>; refresh: () => Promise<void>; updateProfile: (profile: { name: string; biography: string; playlistName?: string; avatar?: string | null; banner?: string | null }) => Promise<void>; savePlaylist: (input: { id?: string; name?: string; trackIds?: string[]; remove?: boolean }) => Promise<void>; manageTrack: (trackId: string, status: 'published' | 'pending' | 'hidden' | 'deleted') => Promise<void> } | null>(null);
export function CreatorProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id;
  const scopedKey = `${key}.${uid || 'signed-out'}`;
  const [legacyAccount, setAccount] = useState<Session | null>(null); const [ready, setReady] = useState(false);
  const [accounts] = useState(() => new CreatorAccounts(creatorConsoleRequest, (id, username) => localStorage.set(`coverlane.creator-choice.${id}`, JSON.stringify(username))));
  const snapshot = useSyncExternalStore(accounts.subscribe, accounts.getSnapshot, accounts.getSnapshot);
  const emailAccount = snapshot.userId === (uid || null) ? snapshot : emptyCreatorAccountState;
  const usingEmail = emailAccount.selection !== undefined;
  const account: Session | null = usingEmail
    ? emailAccount.profile ? { username: emailAccount.profile.username, profile: emailAccount.profile, expiresAt: 0 } : null
    : legacyAccount?.userId === uid ? legacyAccount : null;
  const refreshLegacy = useCallback(async () => { const data = await request<Session>('/api/creator/me'); setAccount({ ...data, userId: uid }); }, [uid]);
  useEffect(() => {
    let selected: string | null | undefined;
    try { const raw = uid ? localStorage.get(`coverlane.creator-choice.${uid}`) : null; if (raw !== null) { const parsed = JSON.parse(raw); if (parsed === null || typeof parsed === 'string') selected = parsed; } } catch { /* Treat an invalid preference as no selection. */ }
    accounts.setUser(uid || null, selected);
    void accounts.refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void accounts.refresh(); });
    return () => { sub.remove(); accounts.setUser(null); };
  }, [uid, accounts]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (!uid) return;
        let token = Platform.OS === 'web' ? null : await SecureStore.getItemAsync(scopedKey);
        if (!alive) return;
        if (token) {
          setCreatorSession(token);
          try { const data = await request<Session>('/api/creator/me'); if (alive) setAccount({ ...data, userId: uid }); return; }
          catch { if (!alive) return; setCreatorSession(null); token = null; }
        }
        const session = await accountRequest<Session | null>('session');
        if (session?.token && alive) {
          setCreatorSession(session.token);
          if (Platform.OS !== 'web') await SecureStore.setItemAsync(scopedKey, session.token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
          if (!alive) return;
          const data = await request<Session>('/api/creator/me'); if (alive) setAccount({ ...data, userId: uid });
        }
      } catch { if (alive) setCreatorSession(null); }
      finally { if (alive) setReady(true); }
    })();
    return () => { alive = false; setCreatorSession(null); };
  }, [uid, scopedKey]);
  const claim = async (code: string) => {
    const session = await accountRequest<Session>('claim', { code: code.trim() });
    if (Platform.OS !== 'web') await SecureStore.setItemAsync(scopedKey, session.token!, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    setCreatorSession(session.token!); await refreshLegacy();
    await accounts.refresh(); await accounts.select(session.username);
  };
  const logout = async () => {
    // Capture the current credential for server revocation, then leave creator
    // mode immediately. Offline revocation must not block local sign-out.
    void request('/api/creator/logout', {}).catch(() => {});
    setCreatorSession(null); setAccount(null);
    await accounts.select(null);
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(scopedKey);
  };
  const deleteAccount = async () => {
    if (!account) throw new Error('Sign in to the creator account you want to delete.');
    if (usingEmail && legacyAccount?.username !== account.username) throw new Error('Contact Coverlane to remove this creator profile.');
    await request('/api/creator/delete', { confirmUsername: account.username });
    setCreatorSession(null); setAccount(null);
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(scopedKey);
    await accounts.select(null); await accounts.refresh();
  };
  const updateProfile = async (profile: { name: string; biography: string; playlistName?: string; avatar?: string | null; banner?: string | null }) => {
    if (usingEmail) { await accounts.edit('profile', profile); return; }
    const updated = await request<Playlist>('/api/creator/profile', profile);
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  const manageTrack = async (trackId: string, status: 'published' | 'pending' | 'hidden' | 'deleted') => {
    if (usingEmail) { await accounts.edit('tracks', { trackId, status }); return; }
    const updated = await request<Playlist>('/api/creator/tracks', { trackId, status });
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  const savePlaylist = async (input: { id?: string; name?: string; trackIds?: string[]; remove?: boolean }) => {
    if (usingEmail) { await accounts.edit('playlists', input); return; }
    const updated = await request<Playlist>('/api/creator/playlists', input);
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  const refresh = async () => { if (usingEmail) await accounts.refresh({ throwOnError: true }); else await refreshLegacy(); };
  const refreshAccess = useCallback(() => accounts.refresh(), [accounts]);
  const selectAccount = useCallback(async (username: string | null) => { await accounts.select(username); }, [accounts]);
  const grants = useCallback(async () => (await accounts.request<{ grants: CreatorGrant[] }>('grants')).grants, [accounts]);
  const changeGrant = useCallback(async (action: 'grant' | 'revoke', username: string, email: string) => {
    await accounts.request('grants', { action, username, email: email.trim().toLowerCase() });
    await accounts.refresh();
  }, [accounts]);
  const uploadPhoto = async (base64: string) => (usingEmail
    ? await accounts.edit<{ file: string }>('photo', { base64 })
    : await request<{ file: string }>('/api/creator/photo', { base64 })).file;
  const privateArtwork = { urls: emailAccount.artwork, expiresAt: emailAccount.artworkExpiresAt };
  const photoUrl = (file: string) => privateArtwork.expiresAt > Date.now() && privateArtwork.urls[file] || mediaUrl(file);
  return <Context.Provider value={{ account, ready, profileReady: isCreatorProfileReady(snapshot, uid || null, ready), canDelete: !!account && !!legacyAccount && legacyAccount.userId === uid && legacyAccount.username === account.username, access: emailAccount.access, accessError: emailAccount.error, accessReady: emailAccount.ready, refreshAccess, selectAccount, grants, changeGrant, uploadPhoto, photoUrl, claim, logout, deleteAccount, refresh, updateProfile, manageTrack, savePlaylist }}><CreatorArtwork.Provider value={privateArtwork}>{children}</CreatorArtwork.Provider></Context.Provider>;
}
export function useCreator() { const value = useContext(Context); if (!value) throw new Error('CreatorProvider missing'); return value; }
