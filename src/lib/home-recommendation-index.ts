import { trendingTracks } from './home-feed.ts';
import { RecommendationIndex } from './recommendation-index.ts';
import type { Playlist, Track } from './types';

// Home and its random-song card share one incremental analysis. Parsing all
// captions during either render used to block every press for several seconds.
const indexes = new WeakMap<Playlist[], RecommendationIndex>();
export function homeRecommendationIndex(creators: Playlist[]) {
  let index = indexes.get(creators);
  if (!index) {
    const byArtist = new Map<string, Track[]>();
    for (const track of trendingTracks(creators)) {
      const songs = byArtist.get(track.creatorUsername!) || [];
      songs.push(track); byArtist.set(track.creatorUsername!, songs);
    }
    index = new RecommendationIndex(creators.map(artist => ({ ...artist, tracks: byArtist.get(artist.username) || [] })));
    indexes.set(creators, index);
  }
  return index;
}
