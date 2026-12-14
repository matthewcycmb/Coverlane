import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { supabase } from './auth-client';
import { localStorage } from './storage';
import { authStorage } from './auth-storage';
import { unregisterCoverNotifications } from './cover-notifications';

export type OnboardingProgress = { playlist_draft?: { name?: string; tracks?: string[] }; first_playlist_id?: string | null; birthday: string | null; gender: string | null; marketing: boolean; terms_version: string | null; artists: string[]; sounds: string[]; notification_status: string; step: string; completed_at: string | null };
type AuthState = { session: Session | null; user: User | null; ready: boolean; progress: OnboardingProgress | null; progressLoading: boolean; error: string; recovery: boolean; setRecovery: (value: boolean) => void; reloadProgress: () => Promise<void>; saveProgress: (fields: Partial<OnboardingProgress>) => Promise<void>; finish: (details: object) => Promise<string | null>; signOut: () => Promise<void> };
const Context = createContext<AuthState | null>(null);
const cacheKey = (uid: string) => `coverlane.onboarding.${uid}`;
function cachedProgress(uid: string): OnboardingProgress | null {
  try {
    const data = JSON.parse(localStorage.get(cacheKey(uid)) || 'null');
    return data && typeof data.step === 'string' && Array.isArray(data.artists) && Array.isArray(data.sounds) ? data : null;
  } catch { return null; }
}
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(false);
  const [progress, setProgress] = useState<OnboardingProgress | null>(null), [progressLoading, setLoading] = useState(true), [error, setError] = useState('');
  const [recovery, setRecovery] = useState(false);
  const current = useRef<string | undefined>(undefined);
  const reloadProgress = useCallback(async () => {
    const uid = current.current;
    if (!uid) { setProgress(null); setLoading(false); setError(''); return; }
    const cached = cachedProgress(uid);
    // Restore this account's UI before refreshing. A slow network must not hold
    // the opening animation or discard a library that is already on-device.
    if (cached) setProgress(cached);
    setLoading(!cached); setError('');
    try {
      const { data, error } = await supabase.from('cl_onboarding').select('*').eq('user_id', uid).maybeSingle();
      if (error) throw error;
      if (current.current !== uid) return;
      setProgress(data); localStorage.set(cacheKey(uid), JSON.stringify(data));
    } catch (e) {
      if (current.current !== uid) return;
      if (cached) setProgress(cached);
      else setError(e instanceof Error ? e.message : 'Your account could not load. Please try again.');
    } finally { if (current.current === uid) setLoading(false); }
  }, []);
  useEffect(() => {
    let alive = true;
    let authoritative = false;
    let generation = 0;
    const storedSession = (raw: string | null): Session | null => {
      try {
        const saved = raw ? JSON.parse(raw) : null;
        return typeof saved?.user?.id === 'string' && typeof saved.access_token === 'string' && typeof saved.refresh_token === 'string' ? saved : null;
      } catch { return null; }
    };
    const accept = (next: Session | null) => {
      const uid = next?.user.id;
      if (current.current !== uid) {
        current.current = uid;
        const cached = uid ? cachedProgress(uid) : null;
        setProgress(cached); setLoading(!!uid && !cached);
      }
      setSession(next); setReady(true);
    };
    const subscription = supabase.auth.onAuthStateChange((event, next) => {
      if (!alive) return;
      authoritative = true;
      const at = ++generation;
      // Supabase also emits INITIAL_SESSION(null) after a transient refresh
      // failure. It retains Keychain in that case; a real sign-out removes it.
      // Do not turn a brief outage into a logout after showing the cached Home.
      if (event === 'INITIAL_SESSION' && !next) {
        void authStorage.getItem('coverlane.auth.v1').then(raw => {
          if (alive && at === generation) accept(storedSession(raw));
        }).catch(() => { if (alive && at === generation) { setReady(true); setLoading(false); setError('Secure sign-in storage is unavailable. Restart Coverlane and try again.'); } });
        return;
      }
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setRecovery(false); setError(''); }
      accept(next);
    }).data.subscription;
    // Supabase getSession may await refresh of an expired token. Keychain can
    // restore the UI independently; every server operation still validates JWTs.
    // An authoritative SIGNED_OUT/sign-in event always beats this disk read.
    void authStorage.getItem('coverlane.auth.v1').then(raw => {
      if (!alive || authoritative) return;
      accept(storedSession(raw));
    }).catch(() => { /* The auth client reports secure-storage errors below. */ });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!alive || authoritative) return;
      authoritative = true; accept(data.session);
      if (error) setError(error.message);
    }).catch(() => {
      if (alive && !authoritative) { setReady(true); setLoading(false); setError('Secure sign-in storage is unavailable. Restart Coverlane and try again.'); }
    });
    if (Platform.OS !== 'web') supabase.auth.startAutoRefresh();
    const app = AppState.addEventListener('change', state => { if (state === 'active') supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh(); });
    return () => { alive = false; subscription.unsubscribe(); app.remove(); supabase.auth.stopAutoRefresh(); };
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    current.current = uid;
    void Promise.resolve().then(reloadProgress);
  }, [uid, reloadProgress]);
  const saveProgress = async (fields: Partial<OnboardingProgress>) => {
    if (!uid) throw new Error('Sign in first.');
    const { completed_at: _completed, first_playlist_id: _playlistId, ...draft } = fields;
    const { data, error } = await supabase.from('cl_onboarding').upsert({ user_id: uid, ...draft }).select().single();
    if (error) throw error;
    if (current.current === uid) { setProgress(data); localStorage.set(cacheKey(uid), JSON.stringify(data)); }
  };
  const finish = async (details: object) => {
    const { data, error } = await supabase.rpc('cl_complete_onboarding', { details });
    if (error) throw error;
    await reloadProgress(); return (data?.playlistId || null) as string | null;
  };
  const signOut = async () => {
    if (session?.user.id) await Promise.race([unregisterCoverNotifications(session.user.id).catch(() => {}), new Promise(resolve => setTimeout(resolve, 2000))]);
    // Never let a network outage prevent a local logout. A successful online
    // sign-out also revokes this device's refresh token on the auth server.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    // SIGNED_OUT updates state before the server revocation finishes. Do not
    // clear it again here: a user may already have started a new sign-in.
  };
  return <Context.Provider value={{ session, user: session?.user || null, ready, progress, progressLoading, error, recovery, setRecovery, reloadProgress, saveProgress, finish, signOut }}>{children}</Context.Provider>;
}
export function useAuth() { const value = useContext(Context); if (!value) throw new Error('AuthProvider missing'); return value; }
