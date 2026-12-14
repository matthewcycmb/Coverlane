import test from 'node:test';
import assert from 'node:assert/strict';
import { profileShareLink, profileStoryArtwork, profileStoryColors, songShareLink, sharePanelMetrics, storyColors, storyCoverFrame, isMetaAppId, sharingCancelled, storyCaptureFileURL, storyCaptureSize, storyRenderWidth, STORY_EXPORT } from '../../src/lib/story-share.ts';

test('iOS capture paths become file URLs for the native movie exporter', () => {
  const path = '/private/var/mobile/Containers/Data/Application/fixture/tmp/ReactNative/card.png';
  const url = new URL(storyCaptureFileURL(path));
  assert.equal(url.protocol, 'file:');
  assert.equal(url.pathname, path);
  assert.equal(storyCaptureFileURL(url.href), url.href);
});

test('moving covers align to the captured card at all preview densities and reject invalid layouts', () => {
  for (const density of [1, 2, 3, 3.5]) {
    const width = storyRenderWidth(density), scale = width / 1080;
    const frame = storyCoverFrame({ x: 140 * scale, y: 450 * scale, width: 800 * scale, height: 800 * scale }, width);
    frame.slice(0,4).forEach((v,i) => assert.ok(Math.abs(v - [140,450,800,800][i]) < .0001));
    assert.ok(frame[4] > 0 && frame[4] < 20);
  }
  assert.throws(() => storyCoverFrame({ x: 0, y: 0, width: 0, height: 0 }, 360));
  assert.throws(() => storyCoverFrame({ x: 0, y: 600, width: 300, height: 300 }, 360));
});

test('song-media controls retain full touch targets without pushing destinations below the phone safe area', () => {
  for (const [width, height, top, bottom] of [[320,568,20,0],[390,844,47,34],[430,932,59,34]]) for (const extra of [14, 58]) {
    const metrics = sharePanelMetrics(width, height, top, bottom, extra);
    assert.ok(metrics.previewHeight + 190 + extra + bottom <= metrics.panelHeight);
  }
});

test('profile cards prefer the creator banner and keep the avatar distinct, with safe missing-image fallbacks', () => {
  const artist = { banner: 'custom-banner.jpg', avatar: 'portrait.jpg', tracks: [{ artwork: null }, { artwork: 'song.jpg' }] };
  assert.deepEqual(profileStoryArtwork(artist), { banner: 'custom-banner.jpg', avatar: 'portrait.jpg' });
  assert.deepEqual(profileStoryArtwork({ ...artist, banner: null }), { banner: 'song.jpg', avatar: 'portrait.jpg' });
  assert.deepEqual(profileStoryArtwork({ avatar: null, tracks: [] }), { banner: null, avatar: null });
  assert.deepEqual(profileStoryArtwork({ avatar: 'portrait.jpg', tracks: [] }), { banner: 'portrait.jpg', avatar: 'portrait.jpg' });
});

test('Instagram attribution and ordinary links retain the content destination', () => {
  assert.equal(new URL(profileShareLink({ username: 'artist' })).hostname, 'coverlane.app');
  assert.equal(new URL(songShareLink({ id: 'song', creatorUsername: 'artist' }, { username: 'mix' })).searchParams.get('track'), 'song');
});

test('profile Stories share the public creator page without a song, media URL or account credential', () => {
  const artist = { username: '_artist.1_', avatar: 'https://private.example/avatar?token=secret', token: 'secret' };
  assert.equal(profileShareLink(artist), 'https://coverlane.app/artist/_artist.1_/');
  assert.equal(new URL(profileShareLink({ username: 'artist & ? /' })).search, '');
  assert.throws(() => profileShareLink({ username: '   ' }));
  assert.deepEqual(profileStoryColors('blue', '#713c35'), ['#713c35', '#713c35']);
  assert.deepEqual(profileStoryColors('blue', 'invalid'), ['#486d9d', '#486d9d']);
  assert.deepEqual(profileStoryColors('midnight', '#713c35'), ['#24262b', '#101114']);
});

test('Story captures produce full HD pixels on iOS and Android at every device density', () => {
  for (const ratio of [1, 2, 3, 3.5]) for (const platform of ['ios', 'android']) {
    const scale = platform === 'ios' ? ratio : 1;
    const size = storyCaptureSize(STORY_EXPORT.width, STORY_EXPORT.height, ratio, platform);
    assert.equal(size.width * scale, 1080);
    assert.equal(size.height * scale, 1920);
    assert.ok(storyRenderWidth(ratio) * 0.84 * ratio >= STORY_EXPORT.stickerWidth, 'The sticker must have enough source pixels before capture');
  }
});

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
