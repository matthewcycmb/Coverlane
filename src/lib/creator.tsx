import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { request, setCreatorSession } from './api';
import type { Playlist } from './types';
import { useAuth } from './auth';
import { accountRequest } from './auth-client';

// Native sessions live in Keychain/Keystore. Browser previews retain them only in
// memory; they are never stored alongside public listener preferences.
const key = 'songify.creator.session.v1';
type Session = { username: string; expiresAt: number; profile: Playlist; token?: string };
const Context = createContext<{ account: Session | null; ready: boolean; claim: (code: string) => Promise<void>; logout: () => Promise<void>; deleteAccount: () => Promise<void>; refresh: () => Promise<void>; updateProfile: (profile: { name: string; biography: string; playlistName?: string; avatar?: string | null; banner?: string | null }) => Promise<void>; savePlaylist: (input: { id?: string; name?: string; trackIds?: string[]; remove?: boolean }) => Promise<void>; manageTrack: (trackId: string, status: 'published' | 'pending' | 'hidden' | 'deleted') => Promise<void> } | null>(null);
export function CreatorProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id;
  const scopedKey = `${key}.${uid || 'signed-out'}`;
  const [account, setAccount] = useState<Session | null>(null); const [ready, setReady] = useState(false);
  const refresh = useCallback(async () => { const data = await request<Session>('/api/creator/me'); setAccount(data); }, []);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (!uid) return;
        let token = Platform.OS === 'web' ? null : await SecureStore.getItemAsync(scopedKey);
        if (!alive) return;
        if (token) {
          setCreatorSession(token);
          try { const data = await request<Session>('/api/creator/me'); if (alive) setAccount(data); return; }
          catch { if (!alive) return; setCreatorSession(null); token = null; }
        }
        const session = await accountRequest<Session | null>('session');
        if (session?.token && alive) {
          setCreatorSession(session.token);
          if (Platform.OS !== 'web') await SecureStore.setItemAsync(scopedKey, session.token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
          if (!alive) return;
          await refresh();
        }
      } catch { if (alive) setCreatorSession(null); }
      finally { if (alive) setReady(true); }
    })();
    return () => { alive = false; setCreatorSession(null); };
  }, [uid, scopedKey, refresh]);
  const claim = async (code: string) => {
    const session = await accountRequest<Session>('claim', { code: code.trim() });
    if (Platform.OS !== 'web') await SecureStore.setItemAsync(scopedKey, session.token!, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    setCreatorSession(session.token!); await refresh();
  };
  const logout = async () => {
    // Capture the current credential for server revocation, then leave creator
    // mode immediately. Offline revocation must not block local sign-out.
    void request('/api/creator/logout', {}).catch(() => {});
    setCreatorSession(null); setAccount(null);
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(scopedKey);
  };
  const deleteAccount = async () => {
    if (!account) throw new Error('Sign in to the creator account you want to delete.');
    await request('/api/creator/delete', { confirmUsername: account.username });
    setCreatorSession(null); setAccount(null);
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(scopedKey);
  };
  const updateProfile = async (profile: { name: string; biography: string; playlistName?: string; avatar?: string | null; banner?: string | null }) => {
    const updated = await request<Playlist>('/api/creator/profile', profile);
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  const manageTrack = async (trackId: string, status: 'published' | 'pending' | 'hidden' | 'deleted') => {
    const updated = await request<Playlist>('/api/creator/tracks', { trackId, status });
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  const savePlaylist = async (input: { id?: string; name?: string; trackIds?: string[]; remove?: boolean }) => {
    const updated = await request<Playlist>('/api/creator/playlists', input);
    setAccount(old => old ? { ...old, profile: updated } : old);
  };
  return <Context.Provider value={{ account, ready, claim, logout, deleteAccount, refresh, updateProfile, manageTrack, savePlaylist }}>{children}</Context.Provider>;
}
export function useCreator() { const value = useContext(Context); if (!value) throw new Error('CreatorProvider missing'); return value; }
