// Shared by the mobile fallback, recommendation API and background workers.
// Tags describe the recording, never the creator's nationality or the listener.
import { repertoireLanguages } from './repertoire.ts';
import { meetsImportMinimum } from './catalog.mjs';
export type MusicTag = { key: string; confidence: number; source: 'metadata' | 'audio' | 'reviewed' };
export type MusicProfile = { version: string; tags: MusicTag[]; embedding?: { model: string; values: number[] }; analyzedAt?: string };
export type MusicTrack = { creatorUsername?: string; viewCount?: number | null; rankingMetric?: string; id: string; title?: string; caption?: string; audio?: string; likeCount?: number | null; publishedAt?: string | null; duration?: number; publication?: { status: string }; music?: MusicProfile };
export const MUSIC_VERSION = 'music-v1';
export const MUSIC_LANGUAGES = [
  ['hi', 'Hindi'], ['ta', 'Tamil'], ['te', 'Telugu'], ['pa', 'Punjabi'], ['bn', 'Bengali'], ['ml', 'Malayalam'], ['kn', 'Kannada'],
  ['ko', 'Korean'], ['en', 'English'], ['ja', 'Japanese'], ['zh', 'Chinese'], ['vi', 'Vietnamese'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['fr', 'French'], ['id', 'Indonesian'],
] as const;
export const MUSIC_SCENES = [['bollywood', 'Bollywood'], ['indian-indie', 'Indian indie'], ['k-pop', 'K-pop'], ['k-indie', 'Korean indie'], ['j-pop', 'J-pop']] as const;
export const STYLE_FEATURES: Record<string, string> = { guitar: 'instrument:guitar', electric: 'instrument:guitar', acoustic: 'style:acoustic', remix: 'format:remix', remixes: 'format:remix', indie: 'genre:indie', pop: 'genre:pop', late: 'mood:chill', rock: 'genre:rock', mashup: 'format:mashup', chill: 'mood:chill', piano: 'instrument:piano', rnb: 'genre:rnb' };
const patterns: [string, RegExp][] = [
  ['instrument:guitar', /guitar|guitarra|guitare|기타|일렉|吉他|🎸/iu],
  ['instrument:piano', /piano|keyboard|피아노|钢琴|鋼琴|🎹/iu],
  ['instrument:strings', /violin|cello|小提琴|바이올린/iu],
  ['instrument:drums', /drums|drummer|drumcover|🥁/iu],
  ['style:acoustic', /acoustic|unplugged|어쿠스틱/iu],
  ['style:electronic', /\bdj\b|\bedm\b|electronic|techno|housemusic|house mix|house dj|vinahouse|混音/iu],
  ['style:vocals', /singing|singer|vocal|acapella|a cappella/iu],
  ['format:instrumental', /instrumental|fingerstyle|solo guitar|guitar solo|piano solo/iu],
  ['format:remix', /remix|混音/iu], ['format:mashup', /mashup|mash up/iu],
  ['genre:rnb', /\brnb\b|r&b|rhythm and blues|neosoul/iu],
  ['genre:rock', /\brock\b|rockmusic|metal|punk|grunge/iu],
  ['genre:indie', /indie|alternative|bedroompop/iu],
  ['genre:jazz', /jazz|bossa/iu], ['genre:pop', /\bpop\b|popmusic|kpop|k-pop|jpop/iu],
  ['genre:hiphop', /hiphop|hip-hop|\brap\b|trapmusic/iu],
  ['mood:chill', /chill|lofi|lo-fi|relax|study|sleep|late night|night drive/iu],
  ['mood:romantic', /romantic|romance|love songs|lovesongs/iu],
  ['mood:sad', /\bsad\b|heartbreak|melanchol|sadsong/iu],
  ['mood:energy', /energetic|workout|party|clubmix|gym|upbeat/iu],
  ['scene:bollywood', /bollywood/iu], ['scene:indian-indie', /indian[ _-]?indie/iu],
  ['scene:k-pop', /k[ _-]?pop|케이팝/iu], ['scene:k-indie', /k[ _-]?indie|korean indie/iu], ['scene:j-pop', /j[ _-]?pop/iu],
];
const languageNames: Record<string, string> = { hi: 'hindi', ta: 'tamil', te: 'telugu', pa: 'punjabi', bn: 'bengali', ml: 'malayalam', kn: 'kannada', ko: 'korean', en: 'english', ja: 'japanese', zh: 'chinese|mandarin', vi: 'vietnamese', es: 'spanish', pt: 'portuguese', fr: 'french', id: 'indonesian' };
export function metadataProfile(track: Pick<MusicTrack, 'title' | 'caption'>): MusicProfile {
  const text = `${track.title || ''} ${track.caption || ''}`.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g, '');
  const tags: MusicTag[] = patterns.filter(([, p]) => p.test(text)).map(([key]) => ({ key, confidence: 0.75, source: 'metadata' }));
  // Captions in Korean/Hindi are not evidence of the singing language. Explicit
  // song/cover labels are a scene/original-language hint until vocals are verified.
  for (const [code, name] of Object.entries(languageNames)) {
    if (new RegExp(`(?:#|\\b)(?:${name})[ _-]?(?:song|cover|music|remix|vocals|singing)`, 'iu').test(text)) {
      tags.push({ key: `origin-language:${code}`, confidence: 0.8, source: 'metadata' });
    }
  }
  for (const language of repertoireLanguages(track.title || '')) tags.push({ key: `origin-language:${language}`, confidence: 0.8, source: 'metadata' });
  return { version: MUSIC_VERSION, tags };
}
const knownKeys = new Set([...patterns.map(([k]) => k), ...MUSIC_LANGUAGES.flatMap(([id]) => [`language:${id}`, `origin-language:${id}`]), 'language:instrumental', 'language:multilingual']);
export function validMusicProfile(value: unknown): value is MusicProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as MusicProfile;
  return typeof p.version === 'string' && p.version.length <= 80 && Array.isArray(p.tags) && p.tags.length <= 60 && p.tags.every(t => !!t && typeof t === 'object' && knownKeys.has(t.key) && Number.isFinite(t.confidence) && t.confidence >= 0 && t.confidence <= 1 && ['metadata', 'audio', 'reviewed'].includes(t.source))
    && (!p.embedding || (typeof p.embedding.model === 'string' && p.embedding.model.length <= 100 && Array.isArray(p.embedding.values) && p.embedding.values.length === 512 && p.embedding.values.every(v => Number.isFinite(v) && Math.abs(v) <= 1)));
}
export function musicFeatures(track: MusicTrack): Map<string, number> {
  const tags = metadataProfile(track).tags;
  // Only reviewed labels can replace a whole family. Model labels supplement
  // metadata; uncertain output cannot erase a known instrument/scene.
  if (validMusicProfile(track.music)) {
    const reviewed = new Set(track.music.tags.filter(t => t.source === 'reviewed').map(t => t.key.split(':')[0]));
    for (let i = tags.length - 1; i >= 0; i--) if (reviewed.has(tags[i].key.split(':')[0])) tags.splice(i, 1);
    // Metadata is recomputed from the current caption; an old analysis must not
    // preserve stale caption tags after the creator edits a song.
    tags.push(...track.music.tags.filter(t => t.source === 'reviewed' || (t.source === 'audio' && !reviewed.has(t.key.split(':')[0]))));
  }
  const features = new Map<string, number>();
  for (const t of tags) if (t.confidence >= (t.source === 'audio' ? 0.8 : 0.65)) features.set(t.key, Math.max(features.get(t.key) || 0, t.confidence));
  return features;
}
export const eligibleMusic = (track: MusicTrack) => !!track.audio && meetsImportMinimum(track) && (!track.publication || track.publication.status === 'published');
