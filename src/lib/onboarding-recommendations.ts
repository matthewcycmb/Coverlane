import type { Playlist, Track } from './types';
import { buildRecommendationCatalog } from './playlist-recommendations.ts';
import { coverStyle } from './cover-styles.ts';
import { comparePopularity } from './ranking.ts';

type Choices = { artists: string[]; sounds: string[] };

// This first-playlist list follows the current draft, not the general Home
// discovery feed or a cloud profile that may still contain older choices.
export function onboardingRecommendations(creators: Playlist[], choices: Choices): Track[] {
  const selected = [...new Set(choices.artists)].flatMap(username => creators.find(a => a.username === username) || []);
  const catalog = buildRecommendationCatalog(selected);
  const styles = choices.sounds.flatMap(id => coverStyle(id)?.feature || []);
  const matches = (song: (typeof catalog.songs)[number]) => styles.some(style => song.features.has(style) || song.music.has(style));
  const groups = selected.map(artist => catalog.songs.filter(s => s.artist.username === artist.username)
    .sort((a, b) => Number(matches(b)) - Number(matches(a)) || comparePopularity(a.track, b.track))
    .slice(0, 3).map(s => ({ ...s.track, creatorUsername: artist.username })));
  // One pick from each artist before their second/third: no creator monopolizes
  // the first screen. Never truncate away an artist the listener selected.
  return [0, 1, 2].flatMap(round => groups.flatMap(tracks => tracks[round] || []));
}
