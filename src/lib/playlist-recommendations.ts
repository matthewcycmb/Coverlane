import type { Playlist, Track } from './types';
import { musicFeatures, eligibleMusic } from '../../supabase/functions/_shared/music-profile.ts';
import { rankMusic, type TasteInput } from '../../supabase/functions/_shared/recommendation-engine.ts';

type Ref = { username: string; trackId: string };
type Vector = Map<string, number>;
export type RecommendedSong = { artist: Playlist; track: Track; ref: Ref };
type Candidate = RecommendedSong & { features: Vector; music: Vector };
export type RecommendationCatalog = { songs: Candidate[]; byKey: Map<string, Candidate>; frequencies: Map<string, number> };
type Context = { name: string; tracks: Ref[]; liked?: Ref[]; follows?: string[]; limit?: number; taste?: TasteInput };
const key = (ref: Ref) => `${ref.username}:${ref.trackId}`;

// These are transparent metadata signals, not claims that we analyzed audio.
// Include common multilingual instrument tags in this catalog.
const themes: [string, RegExp][] = [
  ['instrument:guitar', /guitar|guitarra|guitare|기타|일렉|吉他|🎸/iu],
  ['instrument:piano', /piano|keyboard|피아노|钢琴|鋼琴|🎹/iu],
  ['instrument:strings', /violin|cello|strings|小提琴|바이올린/iu],
  ['style:acoustic', /acoustic|unplugged|어쿠스틱/iu],
  ['style:electronic', /\bdj\b|\bedm\b|mashup|flstudio|electronic|techno|housemusic|house mix|house dj|vinahouse|混音/iu],
  ['format:remix', /remix|mashup|混音/iu],
  ['style:vocals', /singing|singer|vocal|acapella|a cappella/iu],
  ['genre:rnb', /\brnb\b|r&b|rhythm and blues|neosoul/iu],
  ['genre:rock', /\brock\b|rockmusic|metal|punk|grunge/iu],
  ['genre:indie', /indie|alternative|bedroompop/iu],
  ['format:mashup', /mashup|mash up/iu],
  ['genre:jazz', /jazz|bossa/iu],
  ['genre:pop', /\bpop\b|popmusic|kpop|k-pop|jpop/iu],
  ['genre:hiphop', /hiphop|hip-hop|\brap\b|trapmusic/iu],
  ['mood:chill', /chill|lofi|lo-fi|relax|study|sleep|late night|night drive/iu],
  ['mood:romantic', /romantic|romance|love songs|lovesongs/iu],
  ['mood:sad', /\bsad\b|heartbreak|melanchol|sadsong/iu],
  ['mood:energy', /energetic|workout|party|clubmix|gym|upbeat/iu],
];
const stop = new Set('the and for with this that from your you my our its are was have has into but not of to in on it is as at by be me all song songs music musician band cover covers reel reels video videos fyp fypp foryou foryoupage viral viralreels explore explorepage shorts instagram tiktok follow followers following goated collecting liked playlist playlists favorites favourite new official remix guitar electricguitar guitarcover guitartok guitarsolo'.split(' '));
const merge = (target: Vector, source: Vector, weight = 1) => { for (const [token, value] of source) target.set(token, (target.get(token) || 0) + value * weight); };
function features(text: string, words = true): Vector {
  const result: Vector = new Map();
  const normalized = text.normalize('NFKC').toLowerCase();
  for (const [theme, pattern] of themes) if (pattern.test(normalized)) result.set(theme, 4);
  if (words) for (const word of normalized.replace(/https?:\/\/\S+/g, '').match(/[\p{L}\p{N}]+/gu) || []) {
    if (word.length >= 3 && word.length <= 32 && !stop.has(word) && !/^\d+$/.test(word) && !/^fyp/.test(word)) result.set(`word:${word}`, 1);
  }
  return result;
}

export function buildRecommendationCatalog(creators: Playlist[]): RecommendationCatalog {
  const byKey = new Map<string, Candidate>();
  for (const artist of creators) {
    const bio = features(artist.biography || '', false);
    for (const track of artist.tracks) {
      if (!eligibleMusic(track)) continue;
      const vector = features(track.title || '');
      // Hashtags carry musical/artist signals without unrelated promotional prose.
      const tags = (track.caption || '').match(/#[\p{L}\p{N}_]+/gu)?.join(' ') || '';
      merge(vector, features(tags)); merge(vector, features(track.caption || '', false));
      // The song's own instrument/style wins over the creator's broad biography.
      for (const [feature, weight] of bio) if (!vector.has(feature) && ![...vector.keys()].some(k => k.split(':')[0] === feature.split(':')[0])) vector.set(feature, weight / 2);
      const ref = { username: artist.username, trackId: track.id };
      if (!byKey.has(key(ref))) byKey.set(key(ref), { artist, track, ref, features: vector, music: musicFeatures(track) });
    }
  }
  const songs = [...byKey.values()], frequencies = new Map<string, number>();
  for (const song of songs) for (const token of song.features.keys()) frequencies.set(token, (frequencies.get(token) || 0) + 1);
  return { songs, byKey, frequencies };
}

export function recommendPlaylistTracks(catalog: RecommendationCatalog, context: Context): RecommendedSong[] {
  if (context.taste) {
    const candidates = catalog.songs.map(s => ({ key: `${s.ref.username}/${s.ref.trackId}`, username: s.ref.username, track: s.track, features: s.music }));
    return rankMusic(candidates, { ...context.taste, liked: context.liked, follows: context.follows }, { seeds: context.tracks, name: context.name, limit: context.limit ?? 8 }).flatMap(c => catalog.byKey.get(`${c.username}:${c.track.id}`) || []);
  }
  const limit = Math.max(0, context.limit ?? 8);
  if (!limit) return [];
  const excluded = new Set(context.tracks.map(key));
  const name = /^my playlist\s*#?\d*$/i.test(context.name.trim()) || context.name === 'Liked Songs' ? '' : context.name;
  const named = features(name), target = new Map(named);
  const saved = context.tracks.flatMap(ref => catalog.byKey.get(key(ref)) || []);
  const seeds = saved.length ? saved : !target.size ? (context.liked || []).flatMap(ref => catalog.byKey.get(key(ref)) || []) : [];
  for (const seed of seeds) merge(target, seed.features, 1 / seeds.length);
  if (!target.size && context.follows?.length) {
    for (const username of context.follows) {
      const sample = catalog.songs.filter(s => s.artist.username === username).slice(0, 15);
      for (const song of sample) merge(target, song.features, 1 / sample.length);
    }
  }
  const idf = (token: string) => token.startsWith('word:') ? 1 + Math.log(1 + catalog.songs.length / (1 + (catalog.frequencies.get(token) || 0))) : 1;
  const similarity = (vector: Vector) => {
    let dot = 0, a = 0, b = 0;
    for (const [token, value] of target) { const weight = value * idf(token); a += weight * weight; dot += weight * (vector.get(token) || 0) * idf(token); }
    for (const [token, value] of vector) b += (value * idf(token)) ** 2;
    return a && b ? dot / Math.sqrt(a * b) : 0;
  };
  const explicit = [...named.keys()].filter(token => /^(instrument|genre|style):/.test(token));
  const musical = explicit.length ? explicit : [...target.keys()].filter(token => !token.startsWith('word:'));
  // Instrument/genre matches take precedence over broad moods and the word
  // "remix", which can describe a guitar cover as well as an electronic mix.
  const primary = ['instrument:', 'genre:', 'style:', 'mood:', 'format:'].map(prefix => musical.filter(token => token.startsWith(prefix))).find(group => group.length) || [];
  let ranked = catalog.songs.filter(song => !excluded.has(key(song.ref))).map(song => ({ song, score: similarity(song.features), related: primary.some(token => song.features.has(token)) }));
  // Do not pad a known guitar/DJ/etc. theme with unrelated artists merely to
  // fill eight rows. Unknown metadata falls back to a diverse popular mix.
  if (musical.length && ranked.some(item => item.related)) ranked = ranked.filter(item => item.related);
  ranked.sort((a, b) => b.score - a.score || (b.song.track.likeCount || 0) - (a.song.track.likeCount || 0) || key(a.song.ref).localeCompare(key(b.song.ref)));
  const groups = new Map<string, Candidate[]>();
  for (const { song } of ranked) { const list = groups.get(song.artist.username) || []; list.push(song); groups.set(song.artist.username, list); }
  const result: RecommendedSong[] = [];
  for (let round = 0; result.length < limit && [...groups.values()].some(items => items[round]); round++) {
    for (const items of groups.values()) { if (items[round]) result.push(items[round]); if (result.length >= limit) break; }
  }
  return result;
}
