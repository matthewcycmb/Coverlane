import { musicFeatures, type MusicTrack } from './music-profile.ts';
export type DeviceMarket = { region?: string | null; language?: string | null };
export type RegionalPreference = { languages: string[]; scenes: string[] };
const indian = ['hi', 'ta', 'te', 'pa', 'bn', 'ml', 'kn'];
const english = new Set(['US','GB','CA','AU','NZ','IE','ZA','SG','JM','TT','BS','BB','BZ','GY']);
const languageByRegion: Record<string, string> = { KR:'ko',JP:'ja',CN:'zh',TW:'zh',HK:'zh',VN:'vi',ID:'id',FR:'fr',PT:'pt',BR:'pt',ES:'es',MX:'es',AR:'es',CL:'es',CO:'es',PE:'es',EC:'es',UY:'es' };
export function regionalPreference(market?: DeviceMarket): RegionalPreference | undefined {
  const region = market?.region?.toUpperCase(), language = market?.language?.toLowerCase().split('-')[0];
  if (region === 'IN') return { languages: language && indian.includes(language) ? [language, ...indian.filter(l => l !== language)] : indian, scenes: ['bollywood','indian-indie'] };
  if (region && english.has(region)) return { languages: ['en'], scenes: [] };
  const preferred = region && languageByRegion[region] || language;
  if (!preferred || !['en',...indian,'ko','ja','zh','vi','id','fr','pt','es'].includes(preferred)) return;
  return { languages: [preferred], scenes: preferred === 'ko' ? ['k-pop','k-indie'] : preferred === 'ja' ? ['j-pop'] : [] };
}
export function matchesRegionalMusic(features: Map<string,number>, preference: RegionalPreference) {
  // Verified vocal language wins over the original work (translated covers).
  // A caption's script, the creator's name/country and an English UI are not
  // evidence of the music's language. Unknown recordings remain browsable.
  const vocal = [...features.keys()].filter(k => k.startsWith('language:') && !['language:instrumental','language:multilingual'].includes(k));
  const origins = [...features.keys()].filter(k => k.startsWith('origin-language:'));
  const keys = vocal.length ? vocal : origins;
  if (keys.length) return keys.every(k => preference.languages.includes(k.split(':')[1]));
  return preference.scenes.some(s => features.has(`scene:${s}`));
}
export function regionalHomePool<T extends { features: Map<string,number> }>(songs: T[], input: { languages?: string[]; scenes?: string[]; deviceMarket?: DeviceMarket }) {
  if (input.languages?.length || input.scenes?.length) return songs;
  const preferred = regionalPreference(input.deviceMarket);
  return preferred ? songs.filter(s => matchesRegionalMusic(s.features, preferred)) : songs;
}
export function regionalTracks<T extends MusicTrack>(tracks: T[], input: { languages?: string[]; scenes?: string[]; deviceMarket?: DeviceMarket }) {
  // Explicit preferences bypass the regional fallback. Do not parse every
  // caption just to discard those features, especially on the playback screen.
  if (input.languages?.length || input.scenes?.length) return tracks;
  const preferred = regionalPreference(input.deviceMarket);
  return preferred ? tracks.filter(track => matchesRegionalMusic(musicFeatures(track), preferred)) : tracks;
}
