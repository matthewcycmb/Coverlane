import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { localStorage } from './storage';
import { useLibrary } from './library';
import type { Playlist, Track } from './types';
import { useAuth } from './auth';
import { supabase } from './auth-client';
import { collectionSync, type CollectionChange } from './collection-sync';
import { photoBytes, validCoverArt, type CoverArt } from './playlist-cover';
import { useI18n } from './i18n';

export type TrackRef = { username: string; trackId: string };
export const LIKED_SONGS_ID = 'liked-songs';
export type Collection = { coverPath?: string | null; coverImage?: string | null; coverArt?: CoverArt | null; shareToken?: string | null; system?: 'liked'; id: string; name: string; tracks: TrackRef[]; createdAt: string; updatedAt: string };
type Saved = { playlists: Collection[]; follows: string[]; listenerId: string };
const storageKey = 'songify.collections.v1';
const id = () => Crypto.randomUUID();
export const trackKey = (ref: TrackRef) => `${ref.username}:${ref.trackId}`;
export const trackRef = (artist: Playlist, track: Track): TrackRef => ({ username: track.creatorUsername || artist.username, trackId: track.id });
function withLiked(saved: Saved): Saved {
  const existing = saved.playlists.find(p => p.id === LIKED_SONGS_ID);
  const liked: Collection = { id: LIKED_SONGS_ID, name: 'Liked Songs', tracks: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...existing, system: 'liked' };
  return { ...saved, playlists: [liked, ...saved.playlists.filter(p => p.id !== LIKED_SONGS_ID)] };
}
function read(key: string, listenerId: string): Saved {
  try {
    const saved = JSON.parse(localStorage.get(key) || 'null');
    if (saved && Array.isArray(saved.playlists) && Array.isArray(saved.follows)) return withLiked({ ...saved, listenerId: saved.listenerId || id() });
  } catch { /* Start with an empty collection if the saved value is invalid. */ }
  return withLiked({ playlists: [], follows: [], listenerId });
}
type Context = Saved & {
  saveCover: (id: string, value: { photo?: { base64: string; mime: string }; art?: CoverArt } | null) => Promise<void>;
  share: (id: string, enabled?: boolean) => Promise<string | null>;
  create: (name: string, tracks?: TrackRef[]) => string;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  setTracks: (id: string, tracks: TrackRef[]) => void;
  addTrack: (id: string, track: TrackRef) => void;
  removeTrack: (id: string, track: TrackRef) => void;
  toggleFollow: (username: string) => void;
  resolve: (collection: Collection) => Playlist;
};
const CollectionContext = createContext<Context | null>(null);
const unique = (tracks: TrackRef[]) => [...new Map(tracks.map(t => [trackKey(t), t])).values()];
export function CollectionsProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user, progress } = useAuth();
  const key = `${storageKey}.${user?.id || 'signed-out'}`;
  const [saved, setSaved] = useState(() => read(key, user?.id || id()));
  const current = useRef(saved);
  useEffect(() => { current.current = saved; }, [saved]);
  const worker = useRef<ReturnType<typeof collectionSync> | null>(null);
  const revision = useRef(0);
  const enqueue = (change: CollectionChange) => { revision.current++; worker.current?.enqueue(change); };
  const cloudKey = (t: TrackRef) => `${t.username}/${t.trackId}`;
  const { library } = useLibrary();
  useEffect(() => { localStorage.set(key, JSON.stringify(saved)); }, [saved, key]);
  useEffect(() => {
    if (!user || !progress?.completed_at) return;
    const sync = collectionSync(user.id); worker.current = sync; let active = true;
    const reload = async () => {
      try {
        await sync.flush(); const version = revision.current;
        const { data, error } = await supabase.rpc('cl_listener_library');
        if (!active || error || sync.pending() || version !== revision.current) return;
        const refs = (items: string[]): TrackRef[] => items.flatMap(item => { const [username, trackId] = item.split('/'); return username && trackId ? [{ username, trackId }] : []; });
        const stamp = new Date().toISOString();
        const playlists = await Promise.all(data.playlists.map(async (p: { id: string; name: string; track_ids: string[]; created_at: string; cover_path?: string; cover_art?: CoverArt; share_token?: string }) => {
          const cached = current.current.playlists.find(item => item.id === p.id);
          let coverImage = p.cover_path === cached?.coverPath ? cached?.coverImage : null;
          if (p.cover_path) {
            const signed = await supabase.storage.from('coverlane-listeners').createSignedUrl(p.cover_path, 604800);
            coverImage = signed.data?.signedUrl || coverImage;
          }
          return { id: p.id, name: p.name, tracks: refs(p.track_ids), createdAt: p.created_at, updatedAt: cached?.updatedAt || p.created_at, coverPath: p.cover_path, coverImage, coverArt: p.cover_art, shareToken: p.share_token };
        }));
        if (!active || sync.pending() || version !== revision.current) return;
        setSaved(withLiked({ listenerId: user.id, follows: data.follows, playlists: [{ id: LIKED_SONGS_ID, name: 'Liked Songs', tracks: refs(data.likes), createdAt: stamp, updatedAt: stamp, system: 'liked' }, ...playlists] }));
      } catch { /* Keep the account's cached library; pending writes retry later. */ }
    };
    void reload(); const timer = setInterval(() => { void sync.flush().catch(() => {}); }, 15000);
    const app = AppState.addEventListener('change', state => { if (state === 'active') void reload(); });
    return () => { active = false; sync.stop(); worker.current = null; clearInterval(timer); app.remove(); };
  }, [user, progress?.completed_at]);
  const create = useCallback((name: string, tracks: TrackRef[] = []) => {
    const collection: Collection = { id: id(), name: name.trim().slice(0, 100) || t('My playlist'), tracks: unique(tracks), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setSaved(s => ({ ...s, playlists: [...s.playlists.filter(p => p.id === LIKED_SONGS_ID), collection, ...s.playlists.filter(p => p.id !== LIKED_SONGS_ID)] }));
    revision.current++; worker.current?.enqueue({ kind: 'create', id: collection.id, name: collection.name, tracks: collection.tracks.map(t => `${t.username}/${t.trackId}`) });
    return collection.id;
  }, [t]);
  const update = (id: string, change: (collection: Collection) => Partial<Collection>) => setSaved(s => ({ ...s, playlists: s.playlists.map(p => p.id === id ? { ...p, ...change(p), updatedAt: new Date().toISOString() } : p) }));
  const owned = async (playlistId: string) => {
    if (!user || playlistId === LIKED_SONGS_ID || !current.current.playlists.some(p => p.id === playlistId)) throw new Error('This playlist cannot be edited.');
    await worker.current?.flush();
    const session = await supabase.auth.getSession();
    if (session.data.session?.user.id !== user.id) throw new Error('Sign in again to save your playlist.');
    return user.id;
  };
  return <CollectionContext.Provider value={{ ...saved, create,
    saveCover: async (playlistId, value) => {
      const ownerId = await owned(playlistId);
      if (value?.art && !validCoverArt(value.art)) throw new Error('Choose a valid cover design.');
      const previous = current.current.playlists.find(p => p.id === playlistId)?.coverPath;
      let coverPath: string | null = null, coverImage: string | null = null;
      revision.current++;
      try {
        if (value?.photo) {
          const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(value.photo.mime) ? value.photo.mime : 'image/jpeg';
          const ext = mime.split('/')[1];
          coverPath = `${ownerId}/playlist-${playlistId}-${id()}.${ext}`;
          const uploaded = await supabase.storage.from('coverlane-listeners').upload(coverPath, photoBytes(value.photo.base64), { contentType: mime, upsert: false });
          if (uploaded.error) throw uploaded.error;
          const signed = await supabase.storage.from('coverlane-listeners').createSignedUrl(coverPath, 604800);
          if (signed.error) throw signed.error;
          coverImage = signed.data.signedUrl;
        }
        const result = await supabase.from('cl_playlists').update({ cover_path: coverPath, cover_art: value?.art || null }).eq('id', playlistId).eq('user_id', ownerId).select('id').single();
        if (result.error) throw result.error;
        update(playlistId, () => ({ coverPath, coverImage, coverArt: value?.art || null }));
      } catch (error) {
        if (coverPath) void supabase.storage.from('coverlane-listeners').remove([coverPath]);
        throw error;
      } finally { revision.current++; }
      if (previous && previous !== coverPath) void supabase.storage.from('coverlane-listeners').remove([previous]);
    },
    share: async (playlistId, enabled = true) => {
      await owned(playlistId); revision.current++;
      const { data, error } = await supabase.rpc('cl_share_playlist', { playlist: playlistId, enabled });
      if (error) throw error;
      update(playlistId, () => ({ shareToken: data }));
      return data ? `https://coverlane.app/shared/${data}` : null;
    },
    rename: (id, name) => { if (id !== LIKED_SONGS_ID && name.trim()) { const trimmed = name.trim().slice(0, 100); update(id, () => ({ name: trimmed })); enqueue({ kind: 'rename', id, name: trimmed }); } },
    remove: id => { if (id === LIKED_SONGS_ID) return; setSaved(s => ({ ...s, playlists: s.playlists.filter(p => p.id !== id) })); enqueue({ kind: 'delete', id }); },
    setTracks: (id, tracks) => { update(id, () => ({ tracks: unique(tracks) })); if (id !== LIKED_SONGS_ID) enqueue({ kind: 'tracks', id, tracks: unique(tracks).map(cloudKey) }); },
    addTrack: (id, track) => { update(id, p => ({ tracks: unique([...p.tracks, track]) })); enqueue({ kind: 'track', id, track: cloudKey(track), adding: true }); },
    removeTrack: (id, track) => { update(id, p => ({ tracks: p.tracks.filter(t => trackKey(t) !== trackKey(track)) })); enqueue({ kind: 'track', id, track: cloudKey(track), adding: false }); },
    toggleFollow: username => { const following = !current.current.follows.includes(username); setSaved(s => ({ ...s, follows: following ? [...s.follows, username] : s.follows.filter(u => u !== username) })); enqueue({ kind: 'follow', username, following }); },
    resolve: p => ({ username: `collection:${p.id}`, name: p.name, avatar: null, createdAt: p.createdAt, updatedAt: p.updatedAt, tracks: p.tracks.flatMap(ref => {
      const track = library.playlists.find(a => a.username === ref.username)?.tracks.find(t => t.id === ref.trackId);
      return track ? [{ ...track, creatorUsername: ref.username }] : [];
    }) }),
  }}>{children}</CollectionContext.Provider>;
}
export function useCollections() {
  const value = useContext(CollectionContext);
  if (!value) throw new Error('CollectionsProvider is missing.');
  return value;
}
