import test from 'node:test';
import assert from 'node:assert/strict';
import { songShareLink, sharePanelMetrics, storyColors, isMetaAppId, sharingCancelled } from '../../src/lib/story-share.ts';

test('song shares retain the actual creator across mixed queues and never expose private media URLs', () => {
  const url = songShareLink({ id: 'song & ? # /', creatorUsername: '_artist.1_' }, { username: 'my-private-mix' });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://coverlane.app');
  assert.equal(parsed.pathname, '/artist/_artist.1_/');
  assert.equal(parsed.searchParams.get('track'), 'song & ? # /');
  assert.deepEqual([...parsed.searchParams.keys()], ['track']);
  assert.equal(parsed.hash, '');
  assert.throws(() => songShareLink({ id: '' }, { username: 'artist' }));
});
test('story previews leave space for all sharing controls and the safe area on small and large phones', () => {
  for (const [w, h, top, bottom] of [[320,568,20,0],[375,667,20,0],[390,844,47,34],[430,932,59,34],[820,1180,24,20]]) {
    const m = sharePanelMetrics(w,h,top,bottom);
    assert.ok(m.panelWidth <= w - 16);
    assert.ok(m.panelHeight <= h - top - 16);
    assert.ok(m.previewHeight + 190 + bottom <= m.panelHeight);
    assert.ok(Math.abs(m.previewWidth / m.previewHeight - 9/16) < .001);
  }
});
test('only a real numeric Meta identifier can enable the Stories handoff', () => {
  for (const value of [undefined, '', 'com.songify.prototype', 'https://example.com', '1234', '1&source_application=other', 12345678]) assert.equal(isMetaAppId(value), false);
  assert.equal(isMetaAppId('123456789012345'), true);
});
test('invalid catalog colours cannot break exports and cancellation is not a share error', () => {
  assert.deepEqual(storyColors('midnight', 'not a color'), ['#41638e', '#101318']);
  assert.deepEqual(storyColors('blue', '#00ff00'), ['#90B8F0','#486d9d']);
  assert.equal(sharingCancelled(new Error('User did not share')), true);
  assert.equal(sharingCancelled(new Error('Failed to read video')), false);
});
