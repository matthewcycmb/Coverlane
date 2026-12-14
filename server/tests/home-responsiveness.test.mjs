import test from 'node:test';
import assert from 'node:assert/strict';
import { homeRecommendationIndex } from '../../src/lib/home-recommendation-index.ts';
import { personalizedHome } from '../../src/lib/personalized-home.ts';
import { trendingTracks } from '../../src/lib/home-feed.ts';

function fixture() {
  let reads = 0;
  const creators = ['one', 'two'].map(username => ({ username, name: username, tracks: Array.from({ length: 30 }, (_, i) => ({
    id: String(i), title: `Guitar ${i}`, get caption() { reads++; return '#acoustic #guitar'; },
    duration: 30, audio: `${i}.m4a`, likeCount: 1000 + i,
  })) }));
  return { creators, reads: () => reads };
}

test('Home renders playable artist mixes without parsing all captions during render', async () => {
  const { creators, reads } = fixture();
  const index = homeRecommendationIndex(creators);
  assert.equal(homeRecommendationIndex(creators), index, 'Home and its player share the work');
  const before = reads();
  const first = personalizedHome(creators, { artists: ['one'], sounds: ['guitar'] }, 1, index.getSnapshot());
  assert.equal(reads(), before, 'Rendering cannot perform synchronous feature analysis');
  assert.equal(first.mixes[0].tracks.length, 15);
  let stop;
  const finished = new Promise(resolve => { stop = index.subscribe(resolve); });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(index.getSnapshot().songs.length, 0, 'Touch callbacks get an event-loop turn before analysis');
  await finished;
  const ready = personalizedHome(creators, { artists: ['one'], sounds: ['guitar'] }, 1, index.getSnapshot());
  assert.equal(index.getSnapshot().songs.length, 30, 'Only each creator’s top fifteen are analyzed for Home');
  assert.ok(ready.covers.length);
  assert.deepEqual(ready, personalizedHome(creators, { artists: ['one'], sounds: ['guitar'] }, 1));
  stop();
});

test('unchanged Home renders reuse order while new sessions and removed creators are respected', () => {
  const { creators } = fixture();
  const first = trendingTracks(creators, 1);
  assert.equal(trendingTracks(creators, 1), first);
  assert.notDeepEqual(trendingTracks(creators, 2), first);
  const remaining = creators.slice(1);
  assert.ok(trendingTracks(remaining, 1).every(track => track.creatorUsername === 'two'));
  assert.notEqual(homeRecommendationIndex(remaining), homeRecommendationIndex(creators));
});
