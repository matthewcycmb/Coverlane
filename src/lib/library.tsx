import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { api } from './api';
import type { Library } from './types';
import { readLibrarySnapshot, saveLibrarySnapshot } from './librarySnapshot';
import { LibrarySync } from './librarySync';
import { HomeFeedSession } from './home-session';
import { localStorage } from './storage';
import { recommendationIndex } from './recommendation-index';

const LibraryContext = createContext<{
  library: Library;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  homeSession: number;
}>({ library: { playlists: [], jobs: [] }, loading: true, error: null, refresh: async () => {}, homeSession: 0 });

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [session] = useState(() => new HomeFeedSession(localStorage, AppState.currentState));
  const [homeSession, setHomeSession] = useState(session.seed);
  const [snapshot] = useState(readLibrarySnapshot);
  const [library, setLibrary] = useState<Library>(snapshot || { playlists: [], jobs: [] });
  const [loading, setLoading] = useState(!snapshot);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(library);
  const sync = useRef<LibrarySync | null>(null);
  const refresh = useCallback(() => sync.current?.refresh() || Promise.resolve(), []);
  useEffect(() => { recommendationIndex(library.playlists).start(); }, [library.playlists]);
  useEffect(() => {
    const worker = new LibrarySync({
      load: api.library,
      onData: fresh => {
        if (fresh !== current.current) { current.current = fresh; setLibrary(fresh); saveLibrarySnapshot(fresh); }
        setError(null); setLoading(false);
      },
      onError: error => { setError(error.message); setLoading(false); },
    });
    sync.current = worker;
    worker.setActive(AppState.currentState == null || AppState.currentState === 'active');
    const listener = AppState.addEventListener('change', state => {
      setHomeSession(session.change(state));
      worker.setActive(state === 'active');
    });
    const online = () => { void worker.refresh(); };
    if (Platform.OS === 'web') window.addEventListener('online', online);
    return () => { worker.stop(); listener.remove(); if (Platform.OS === 'web') window.removeEventListener('online', online); sync.current = null; };
  }, [session]);
  return <LibraryContext.Provider value={{ library, loading, error, refresh, homeSession }}>{children}</LibraryContext.Provider>;
}

export const useLibrary = () => useContext(LibraryContext);
