import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { musicKey, rankMusic, type TasteInput, type MusicRef } from '../../supabase/functions/_shared/recommendation-engine';
import type { Playlist, Track } from './types';
import { remoteRecommendations } from './remote-recommendations';
import { useAuth } from './auth';
import { recommendationIndex } from './recommendation-index';
import { trendingTracks } from './home-feed';

export function useRankedHome(artists: Playlist[], input: TasteInput, session: number) {
  const { user } = useAuth();
  const index = useMemo(() => recommendationIndex(artists), [artists]);
  const catalog = useSyncExternalStore(index.subscribe, index.getSnapshot, index.getSnapshot);
  // Listening progress is learned for the next visit, never used to reshuffle
  // the visible cards every ten seconds. Explicit taste changes apply at once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const snapshot = useMemo(() => input, [session, artists, input.languages, input.scenes, input.deviceMarket?.region, input.deviceMarket?.language, input.hidden, input.learning, input.liked, input.sounds, input.artists, input.follows]);
  const [result, setResult] = useState<{ artists: Playlist[]; snapshot: TasteInput; tracks: Track[] }>();
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      if (!catalog.songs.length) return;
      const all = catalog.songs.map(s => ({ key: `${s.ref.username}/${s.ref.trackId}`, username: s.ref.username, track: s.track, features: s.music }));
      const eligible = new Set(trendingTracks(artists, 0).map(t => `${t.creatorUsername}/${t.id}`));
      const candidates = all.filter(c => eligible.has(c.key));
      const ranked = rankMusic(candidates, snapshot, { home: true, limit: 60, session, evidence: all });
      const tracks = ranked.map(c => ({ ...c.track, creatorUsername: c.username } as Track));
      if (alive) setResult({ artists, snapshot, tracks });
      // An unacknowledged preference edit must not be replaced with old cloud
      // settings. The next visit retries after the outbox has synchronized.
      if ((snapshot as TasteInput & { dirty?: boolean }).dirty) return;
      void remoteRecommendations('home', session).then(refs => {
        if (!alive || !refs.length) return;
        const byKey = new Map(ranked.map(c => [c.key, c]));
        const hidden = new Set(snapshot.hidden || []);
        const remote = [...new Map(refs.filter(r => !hidden.has(musicKey(r))).map(ref => [musicKey(ref), byKey.get(musicKey(ref))])).values()].flatMap(c => c ? [{ ...c.track, creatorUsername: c.username } as Track] : []);
        if (remote.length) setResult({ artists, snapshot, tracks: remote });
      }).catch(() => {});
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [artists, catalog, snapshot, session, user?.id]);
  return result?.artists === artists && result.snapshot === snapshot ? result.tracks : undefined;
}

export function useRemotePlaylistOrder(seeds: MusicRef[], name: string, input: TasteInput) {
  const { user } = useAuth();
  const dirty = !!(input as TasteInput & { dirty?: boolean }).dirty;
  const fingerprint = JSON.stringify({ uid: user?.id, seeds, name, languages: input.languages, scenes: input.scenes, hidden: input.hidden, learning: input.learning, dirty });
  const [remote, setRemote] = useState<{ fingerprint: string; refs: MusicRef[] }>();
  useEffect(() => {
    let alive = true;
    if (dirty) return;
    const timer = setTimeout(() => { void remoteRecommendations('playlist', 0, seeds, name).then(refs => { if (alive) setRemote({ fingerprint, refs }); }).catch(() => {}); }, 250);
    return () => { alive = false; clearTimeout(timer); };
    // fingerprint includes the request body; unrelated collection renders do not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint]);
  return remote?.fingerprint === fingerprint ? remote.refs : undefined;
}
