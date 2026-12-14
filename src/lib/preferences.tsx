import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { File, Paths } from 'expo-file-system';
import { AccessibilityInfo, Platform } from 'react-native';
import { localStorage } from './storage';
import type { Playlist, Track } from './types';
import { useAuth } from './auth';
import { supabase } from './auth-client';
import { appearancePreference, type AppearancePreference } from './app-themes';
import { useI18n } from './i18n';

export type SearchEntry = { key: string; kind: 'song' | 'artist' | 'query'; title: string; username?: string; trackId?: string; subtitle?: string; artwork?: string | null };
export type PlayedTrack = SearchEntry & { playedAt: string };
type Profile = { name: string; bio: string; avatar: string | null; banner: string | null };
type Preferences = Profile & { recentSearches: SearchEntry[]; history: PlayedTrack[]; totalPlays: number; reducedMotion: boolean; appearance: AppearancePreference };
const defaults: Preferences = { name: 'Listener', bio: '', avatar: null, banner: null, recentSearches: [], history: [], totalPlays: 0, reducedMotion: false, appearance: 'dark' };
const key = 'songify.preferences.v1';
function storedPhoto(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // The sandbox path can change after an OS restore or app upgrade.
  if (Platform.OS !== 'web' && value.startsWith('file:')) {
    const name = value.split('/').pop();
    if (name?.startsWith('profile-')) return new File(Paths.document, name).uri;
  }
  return value;
}
function readPreferences(storageKey: string, name: string): Preferences {
  try {
    const saved = JSON.parse(localStorage.get(storageKey) || 'null');
    if (!saved || typeof saved !== 'object') return { ...defaults, name };
    return { bio: typeof saved.bio === 'string' ? saved.bio.slice(0, 300) : '', avatar: storedPhoto(saved.avatar), banner: storedPhoto(saved.banner), name: typeof saved.name === 'string' ? saved.name : name, recentSearches: Array.isArray(saved.recentSearches) ? saved.recentSearches.slice(0, 20) : [], history: Array.isArray(saved.history) ? saved.history.slice(0, 100) : [], totalPlays: Number.isSafeInteger(saved.totalPlays) ? saved.totalPlays : 0, reducedMotion: saved.reducedMotion === true, appearance: appearancePreference(saved.appearance) };
  } catch { return { ...defaults, name }; }
}
export function songEntry(playlist: Playlist, track: Track): SearchEntry {
  return { key: `song:${playlist.username}:${track.id}`, kind: 'song', title: track.title, username: playlist.username, trackId: track.id, subtitle: playlist.name, artwork: track.artwork };
}
export function artistEntry(playlist: Playlist): SearchEntry {
  return { key: `artist:${playlist.username}`, kind: 'artist', title: playlist.name, username: playlist.username, subtitle: 'Artist', artwork: playlist.avatar };
}

type PreferencesContextType = {
  preferences: Preferences; reduceMotion: boolean; drawerOpen: boolean; setDrawerOpen: (open: boolean) => void;
  updateProfile: (profile: Profile) => Promise<void>; rename: (name: string) => void; setReducedMotion: (value: boolean) => void; setAppearance: (value: AppearancePreference) => void;
  rememberSearch: (entry: SearchEntry) => void; removeSearch: (key: string) => void; clearSearches: () => void;
  recordPlay: (playlist: Playlist, track: Track) => void; clearHistory: () => void;
};
const PreferencesContext = createContext<PreferencesContextType | null>(null);
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user, progress } = useAuth();
  const storageKey = `${key}.${user?.id || 'signed-out'}`;
  const [preferences, setPreferences] = useState(() => readPreferences(storageKey, String(user?.user_metadata?.display_name || user?.user_metadata?.full_name || t('Listener'))));
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystemReducedMotion);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReducedMotion);
    return () => listener.remove();
  }, []);
  useEffect(() => { try { localStorage.set(storageKey, JSON.stringify(preferences)); } catch { /* State remains usable if device storage is unavailable. */ } }, [preferences, storageKey]);
  useEffect(() => {
    if (!user || !progress?.completed_at) return;
    let alive = true;
    void supabase.from('cl_profiles').select('display_name,bio').eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (alive && data) setPreferences(p => ({ ...p, name: data.display_name, bio: data.bio }));
    });
    return () => { alive = false; };
  }, [user, progress?.completed_at]);
  const recordPlay = useCallback((playlist: Playlist, track: Track) => {
    const item = { ...songEntry(playlist, track), playedAt: new Date().toISOString() };
    setPreferences(p => ({ ...p, totalPlays: p.totalPlays + 1, history: [item, ...p.history.filter(h => h.key !== item.key)].slice(0, 100) }));
  }, []);
  return <PreferencesContext.Provider value={{ preferences, reduceMotion: systemReducedMotion || preferences.reducedMotion, drawerOpen, setDrawerOpen, recordPlay,
    updateProfile: async profile => {
      const name = profile.name.trim().slice(0, 60) || preferences.name, bio = profile.bio.trim().slice(0, 300);
      if (user) { const { error } = await supabase.from('cl_profiles').upsert({ user_id: user.id, display_name: name, bio }); if (error) throw error; }
      setPreferences(p => ({ ...p, ...profile, name, bio }));
    },
    rename: name => setPreferences(p => ({ ...p, name: name.trim().slice(0, 60) || p.name })),
    setAppearance: appearance => setPreferences(p => ({ ...p, appearance })),
    setReducedMotion: reducedMotion => setPreferences(p => ({ ...p, reducedMotion })),
    rememberSearch: entry => setPreferences(p => ({ ...p, recentSearches: [entry, ...p.recentSearches.filter(s => s.key !== entry.key)].slice(0, 20) })),
    removeSearch: entryKey => setPreferences(p => ({ ...p, recentSearches: p.recentSearches.filter(s => s.key !== entryKey) })),
    clearSearches: () => setPreferences(p => ({ ...p, recentSearches: [] })),
    clearHistory: () => setPreferences(p => ({ ...p, history: [] })),
  }}>{children}</PreferencesContext.Provider>;
}
export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('PreferencesProvider is missing.');
  return value;
}
