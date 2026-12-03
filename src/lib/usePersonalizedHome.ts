import { useMemo } from 'react';
import { useAuth } from './auth';
import { useLibrary } from './library';
import { LIKED_SONGS_ID, useCollections } from './collections';
import { personalizedHome } from './personalized-home';
import { useTasteInput } from './taste';
import { useRankedHome } from './useRankedMusic';

export function usePersonalizedHome() {
  const { progress } = useAuth();
  const { library, homeSession } = useLibrary();
  const { follows, playlists } = useCollections();
  const liked = playlists.find(p => p.id === LIKED_SONGS_ID)?.tracks;
  const taste = useTasteInput();
  const discovery = useRankedHome(library.playlists, taste, homeSession);
  const feed = useMemo(() => personalizedHome(library.playlists, { artists: progress?.artists, sounds: progress?.sounds, follows, liked }, homeSession), [library.playlists, homeSession, progress?.artists, progress?.sounds, follows, liked]);
  return useMemo(() => {
    const order = new Map((discovery || []).map((t, i) => [`${t.creatorUsername}/${t.id}`, i]));
    const hidden = new Set(taste.hidden || []);
    const sort = (tracks: NonNullable<typeof discovery>) => tracks.filter(t => !hidden.has(`${t.creatorUsername}/${t.id}`)).sort((a, b) => (order.get(`${a.creatorUsername}/${a.id}`) ?? 1000) - (order.get(`${b.creatorUsername}/${b.id}`) ?? 1000));
    return { ...feed, mixes: feed.mixes.map(m => ({ ...m, tracks: sort([...m.tracks]) })).filter(m => m.tracks.length), covers: feed.covers.map(m => ({ ...m, tracks: sort([...m.tracks]) })).filter(m => m.tracks.length), discovery };
  }, [feed, discovery, taste.hidden]);
}
