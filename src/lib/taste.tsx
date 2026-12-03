import { useLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './auth';
import { supabase } from './auth-client';
import config from './auth-config.json';
import { tasteTransport } from './taste-transport';
import { localStorage } from './storage';
import { useCollections, LIKED_SONGS_ID } from './collections';
import { validListeningEvent, type ListeningEvent, type TasteInput } from '../../supabase/functions/_shared/recommendation-engine';

type Settings = { languages: string[]; scenes: string[]; hidden: string[]; learning: boolean };
type SavedTaste = Settings & { events: ListeningEvent[]; pending: ListeningEvent[]; dirty: boolean; resetPending: boolean; resetAt: number };
const empty: SavedTaste = { languages: [], scenes: [], hidden: [], learning: true, events: [], pending: [], dirty: false, resetPending: false, resetAt: 0 };
const Context = createContext<{ taste: SavedTaste; record: (event: ListeningEvent) => void; configure: (settings: Partial<Settings>) => void; hide: (key: string) => void; reset: () => Promise<void> } | null>(null);
function read(key: string): SavedTaste {
  try {
    const data = JSON.parse(localStorage.get(key) || 'null');
    if (!data || !Array.isArray(data.events)) return empty;
    return { ...empty, ...data, languages: Array.isArray(data.languages) ? data.languages.slice(0, 20) : [], scenes: Array.isArray(data.scenes) ? data.scenes.slice(0, 10) : [], hidden: Array.isArray(data.hidden) ? data.hidden.slice(0, 500) : [], events: data.events.filter((e: ListeningEvent) => validListeningEvent(e)).slice(0, 400), pending: (data.pending || []).filter((e: ListeningEvent) => validListeningEvent(e)).slice(0, 400) };
  } catch { return empty; }
}
export function TasteProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth(), uid = user?.id;
  const key = `coverlane.taste.v1.${uid || 'signed-out'}`;
  const [taste, setTaste] = useState(() => read(key));
  const current = useRef(taste), alive = useRef(true), revision = useRef(0), running = useRef<Promise<void> | null>(null);
  const change = useCallback((fn: (previous: SavedTaste) => SavedTaste) => {
    if (!alive.current) return;
    revision.current++;
    current.current = fn(current.current); setTaste(current.current);
    try { localStorage.set(key, JSON.stringify(current.current)); } catch { /* Keep playback independent of storage failures. */ }
  }, [key]);
  const flush = useCallback(() => {
    if (running.current) return running.current;
    if (!uid) return Promise.resolve();
    running.current = (async () => {
      const session = await supabase.auth.getSession();
      if (!alive.current || session.data.session?.user.id !== uid) return;
      const rpc = tasteTransport(config.supabaseUrl, config.supabaseKey, session.data.session.access_token);
      const state = current.current;
      if (state.dirty || state.resetPending) {
        const sentSettings = JSON.stringify([state.languages, state.scenes, state.hidden, state.learning, state.resetAt]);
        const data = await rpc('cl_taste_update', { details: { languages: state.languages, scenes: state.scenes, hidden: state.hidden, learning: state.learning, ...(state.resetPending ? { reset: true } : {}) } });
        if (alive.current && sentSettings === JSON.stringify([current.current.languages, current.current.scenes, current.current.hidden, current.current.learning, current.current.resetAt])) change(p => ({ ...p, dirty: false, resetPending: false, resetAt: Math.max(p.resetAt, Date.parse(data.reset_at) || 0) }));
      }
      if (!current.current.learning || current.current.resetPending) return;
      for (let batch = 0; batch < 16 && alive.current; batch++) {
        const sent = current.current.pending.slice(0, 25); if (!sent.length) break;
        await rpc('cl_record_listens', { events: sent });
        change(p => ({ ...p, pending: p.pending.filter(e => !sent.some(s => s.id === e.id && s.heardMs === e.heardMs && s.reason === e.reason)) }));
      }
    })().finally(() => { running.current = null; });
    return running.current;
  }, [uid, change]);
  useEffect(() => {
    alive.current = true;
    const reload = async () => {
      if (!uid) return;
      try {
        await flush(); const version = revision.current;
        const [settings, plays] = await Promise.all([
          supabase.from('cl_taste').select('*').eq('user_id', uid).maybeSingle(),
          supabase.from('cl_listening_events').select('*').eq('user_id', uid).order('played_at', { ascending: false }).limit(400),
        ]);
        if (!alive.current || settings.error || plays.error || version !== revision.current || current.current.dirty || current.current.resetPending) return;
        const resetAt = Math.max(current.current.resetAt, Date.parse(settings.data?.reset_at || '') || 0);
        const remote: ListeningEvent[] = (plays.data || []).map(e => ({ id: e.id, username: e.username, trackId: e.track_id, at: Date.parse(e.played_at), heardMs: e.heard_ms, durationMs: e.duration_ms, coverage: e.coverage, reason: e.reason, manual: e.manual, context: e.context }));
        change(p => ({ ...p, ...(settings.data ? { languages: settings.data.languages, scenes: settings.data.scenes, hidden: settings.data.hidden, learning: settings.data.learning } : {}), resetAt, events: [...new Map([...remote, ...p.events].filter(e => e.at >= resetAt && validListeningEvent(e)).map(e => [e.id, e])).values()].sort((a, b) => b.at - a.at).slice(0, 400), pending: p.pending.filter(e => e.at >= resetAt) }));
      } catch { /* Account-scoped cached recommendations work offline. */ }
    };
    void reload();
    const timer = setInterval(() => { void flush().catch(() => {}); }, 15000);
    const app = AppState.addEventListener('change', state => { if (state === 'active') void reload(); else void flush().catch(() => {}); });
    return () => { alive.current = false; clearInterval(timer); app.remove(); };
  }, [uid, change, flush]);
  const record = useCallback((event: ListeningEvent) => {
    if (!uid || !current.current.learning || !validListeningEvent(event) || event.at < current.current.resetAt) return;
    change(p => ({ ...p, events: [event, ...p.events.filter(e => e.id !== event.id)].slice(0, 400), pending: [...p.pending.filter(e => e.id !== event.id), event].slice(-400) }));
  }, [uid, change]);
  const configure = useCallback((settings: Partial<Settings>) => { change(p => ({ ...p, ...settings, dirty: true, pending: settings.learning === false ? [] : p.pending })); }, [change]);
  const hide = useCallback((song: string) => { change(p => ({ ...p, hidden: [...new Set([...p.hidden, song])].slice(-500), dirty: true })); }, [change]);
  const reset = useCallback(async () => {
    // Persist reset intent first, so an offline restart cannot resurrect history.
    change(p => ({ ...p, events: [], pending: [], hidden: [], resetAt: Date.now(), resetPending: true, dirty: true }));
    await flush();
    if (current.current.resetPending) await flush();
  }, [change, flush]);
  return <Context.Provider value={{ taste, record, configure, hide, reset }}>{children}</Context.Provider>;
}
export function useTaste() { const value = useContext(Context); if (!value) throw new Error('TasteProvider missing'); return value; }
export function useTasteInput(): TasteInput {
  const { progress } = useAuth(), { taste } = useTaste(), collections = useCollections();
  const locales = useLocales();
  const region = locales[0]?.regionCode, language = locales[0]?.languageCode;
  const liked = collections.playlists.find(p => p.id === LIKED_SONGS_ID)?.tracks;
  return useMemo(() => ({ ...taste, deviceMarket: { region, language }, artists: progress?.artists, sounds: progress?.sounds, liked, saved: collections.playlists.filter(p => p.id !== LIKED_SONGS_ID).flatMap(p => p.tracks), follows: collections.follows }), [taste, region, language, progress?.artists, progress?.sounds, liked, collections.playlists, collections.follows]);
}
