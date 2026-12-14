import { useMemo, useSyncExternalStore } from 'react';
import { useAuth } from './auth';
import { useLibrary } from './library';
import { LIKED_SONGS_ID, useCollections } from './collections';
import { personalizedHome } from './personalized-home';
import { useTasteInput } from './taste';
import { useRankedHome } from './useRankedMusic';
import { useI18n } from './i18n';
import { coverStyle } from './cover-styles';
import type { PersonalMix } from './personalized-home';
import { homeRecommendationIndex } from './home-recommendation-index';

export function usePersonalizedHome() {
  const { t, language } = useI18n();
  const { progress } = useAuth();
  const { library, homeSession } = useLibrary();
  const { follows, playlists } = useCollections();
  const liked = playlists.find(p => p.id === LIKED_SONGS_ID)?.tracks;
  const taste = useTasteInput();
  const homeIndex = useMemo(() => homeRecommendationIndex(library.playlists), [library.playlists]);
  const homeCatalog = useSyncExternalStore(homeIndex.subscribe, homeIndex.getSnapshot, homeIndex.getSnapshot);
  const discovery = useRankedHome(library.playlists, taste, homeSession);
  const feed = useMemo(() => personalizedHome(library.playlists, { artists: progress?.artists, sounds: progress?.sounds, follows, liked }, homeSession, homeCatalog), [library.playlists, homeSession, progress?.artists, progress?.sounds, follows, liked, homeCatalog]);
  return useMemo(() => {
    const order = new Map((discovery || []).map((t, i) => [`${t.creatorUsername}/${t.id}`, i]));
    const hidden = new Set(taste.hidden || []);
    const sort = (tracks: NonNullable<typeof discovery>) => tracks.filter(t => !hidden.has(`${t.creatorUsername}/${t.id}`)).sort((a, b) => (order.get(`${a.creatorUsername}/${a.id}`) ?? 1000) - (order.get(`${b.creatorUsername}/${b.id}`) ?? 1000));
    const displayMix = (mix: PersonalMix): PersonalMix => {
      if (mix.key.startsWith('artist:')) {
        const artist = library.playlists.find(a => a.username === mix.key.slice(7));
        if (artist) return { ...mix, name: t('{name} Mix', { name: artist.name }), description: t('Covers from {name}.\nPicked for your first listen.', { name: artist.name }) };
      }
      if (mix.key.startsWith('style:')) {
        const style = coverStyle(mix.key.slice(6));
        if (style) return { ...mix, name: t(style.name), description: t('Your {style} selection', { style: language === 'ko' ? t(style.name) : style.name.toLowerCase() }) };
      }
      return mix;
    };
    const prepare = (mix: PersonalMix) => ({ ...displayMix(mix), tracks: sort([...mix.tracks]) });
    return { ...feed, mixes: feed.mixes.map(prepare).filter(m => m.tracks.length), covers: feed.covers.map(prepare).filter(m => m.tracks.length), discovery };
  }, [feed, discovery, taste.hidden, library.playlists, t, language]);
}
