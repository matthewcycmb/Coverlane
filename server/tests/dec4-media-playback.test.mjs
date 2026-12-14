import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMedia } from '../domain.mjs';
import { rankMusic } from '../../supabase/functions/_shared/recommendation-engine.ts';

test('Reel imports choose the highest available resolution instead of the smallest preview', () => {
  const versions = [360, 1080, 720].map(width => ({ width, height: width * 16 / 9, url: `https://video.cdninstagram.com/${width}.mp4` }));
  const media = normalizeMedia({ code: 'song01', user: { username: 'alice' }, video_versions: versions, has_audio: true }, 'alice', 'song01');
  assert.equal(media.videoUrl, 'https://video.cdninstagram.com/1080.mp4');
  assert.deepEqual(versions.map(v => v.width), [360, 1080, 720], 'Do not mutate provider metadata');
});

test('faster recommendation selection preserves ranking, diversity and exploration', () => {
  const songs = Array.from({ length: 4000 }, (_, i) => ({
    key: `artist${i % 40}/song${i}`,
    username: `artist${i % 40}`,
    track: { id: `song${i}`, title: 'Guitar cover', duration: 40, audio: `${i}.m4a`, likeCount: (i * 313) % 30000 },
    features: new Map([['instrument:guitar', 1]]),
  }));
  const result = rankMusic(songs, {}, { limit: 8, now: 1796400000000, session: 12 });
  // Captured from the original sorting algorithm before the performance fix.
  assert.deepEqual(result.map(s => s.key), ['artist18/song2778', 'artist21/song1821', 'artist5/song285', 'artist9/song3449', 'artist27/song1147', 'artist3/song2203', 'artist6/song2006', 'artist24/song3064']);
});
