import test from 'node:test';
import assert from 'node:assert/strict';
import { publicTrack, withCreatorPolicy, meetsDurationMinimum, prepareCreatorPlaylist } from '../../supabase/functions/_shared/catalog.mjs';
import { publicProfile } from '../../supabase/functions/songify/handler.mjs';
import { createSyncHandler } from '../../supabase/functions/creator-sync/handler.mjs';

const song = (id, likeCount, duration = 30) => ({ id, likeCount, duration, audio: `${id}.m4a`, publication: { status: 'published' } });
for (const username of ['loo_pp10', 'jaydenspiano', 'wyattsvay']) {
test(`${username}: all requested Reels remain visible, with unknown likes last and short audio included`, () => {
  const tracks = [song('hidden-likes', null), song('short', 2950, 18.737), song('popular', 76020), song('low', 12)];
  const result = publicProfile({ username, tracks });
  assert.deepEqual(result.tracks.map(t => t.id), ['popular', 'short', 'low', 'hidden-likes']);
  assert.equal(result.tracks.at(-1).likeCount, null);
  assert.equal(prepareCreatorPlaylist({ username, tracks }, { name: 'All covers', trackIds: ['short', 'hidden-likes'] }, 'list').trackIds.length, 2);
});
test(`${username}: the exception cannot reveal moderated songs or leak to a different creator`, () => {
  for (const status of ['hidden', 'deleted', 'withdrawn']) assert.equal(publicTrack(withCreatorPolicy({ ...song('hidden', null), publication: { status } }, username)), false);
  const forged = { ...song('forged', null, 18.737), creatorUsername: username, importPolicy: 'all-reels' };
  assert.equal(publicTrack(withCreatorPolicy(forged, 'other')), false);
  assert.equal(publicTrack(withCreatorPolicy(song('ordinary', 1000, 19.9), 'other')), false);
  assert.equal(publicTrack(withCreatorPolicy(song('drums', null, 19.9), '_bloodydrums_')), false);
  for (const duration of [0, -1, NaN, Infinity, undefined, '19', 14401]) assert.equal(meetsDurationMinimum(withCreatorPolicy({ duration }, username)), false);
});
test(`${username}: sync gateway permits real short audio only for the authorized creator`, async () => {
  const token = 'x'.repeat(48), calls = [];
  const handler = createSyncHandler({ token, rpc: async (action, payload) => { calls.push({ action, payload }); return true; } });
  const publish = (username, duration) => handler(new Request('https://test.invalid', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ action: 'publish', username, lease: '11111111-1111-4111-8111-111111111111', code: 'short', track: { duration, bytes: 1024, creatorUsername: username, importPolicy: 'all-reels' } }) }));
  assert.equal((await publish(username, 18.737)).status, 200);
  assert.equal((await publish('other', 18.737)).status, 400);
  assert.equal((await publish(username, 0)).status, 400);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].payload.track.importPolicy, undefined);
});
}
