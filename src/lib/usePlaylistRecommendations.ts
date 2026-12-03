import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLibrary } from './library';
import { useCollections, type Collection } from './collections';
import { recommendPlaylistTracks } from './playlist-recommendations';
import { recommendationIndex } from './recommendation-index';
import { useTasteInput } from './taste';
import { useRemotePlaylistOrder } from './useRankedMusic';

export function usePlaylistRecommendations(collection: Collection | undefined, limit = 8) {
  const { library } = useLibrary();
  const { playlists, follows } = useCollections();
  const liked = playlists.find(p => p.system === 'liked')?.tracks;
  const index = useMemo(() => recommendationIndex(library.playlists), [library.playlists]);
  const catalog = useSyncExternalStore(index.subscribe, index.getSnapshot, index.getSnapshot);
  const taste = useTasteInput();
  const remote = useRemotePlaylistOrder(collection?.tracks || [], collection?.name || '', taste);
  const request = useMemo(() => ({ name: collection?.name || '', tracks: collection?.tracks || [], liked, follows, limit, taste }), [collection?.name, collection?.tracks, liked, follows, limit, taste]);
  const [local, setLocal] = useState<{ catalog: typeof catalog; request: typeof request; songs: ReturnType<typeof recommendPlaylistTracks> }>();
  useEffect(() => { const timer = setTimeout(() => setLocal({ catalog, request, songs: recommendPlaylistTracks(catalog, request) }), 0); return () => clearTimeout(timer); }, [catalog, request]);
  const recommendations = useMemo(() => local?.catalog === catalog && local.request.name === request.name && local.request.tracks === request.tracks ? local.songs : [], [local, catalog, request]);
  const ordered = useMemo(() => {
    const excluded = new Set([...(taste.hidden || []), ...(collection?.tracks || []).map(r => `${r.username}/${r.trackId}`)]);
    const visible = recommendations.filter(r => !excluded.has(`${r.ref.username}/${r.ref.trackId}`));
    if (!remote?.length) return visible;
    const preferred = remote.filter(r => !excluded.has(`${r.username}/${r.trackId}`)).flatMap(r => catalog.byKey.get(`${r.username}:${r.trackId}`) || []);
    return preferred.length ? [...new Map([...preferred, ...visible].map(r => [`${r.ref.username}/${r.ref.trackId}`, r])).values()].slice(0, limit) : visible;
  }, [remote, recommendations, catalog, taste.hidden, collection?.tracks, limit]);
  return { recommendations: ordered, songs: catalog.songs };
}
