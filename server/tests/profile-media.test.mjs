import test from 'node:test';
import assert from 'node:assert/strict';
import { InstagramBrowser } from '../instagram.mjs';

const item = (code, extra = {}) => ({ code, user: { username: 'alice', full_name: 'Alice', is_private: false },
  video_versions: [{ width: 480, url: `https://video.cdninstagram.com/${code}.mp4` }], has_audio: true,
  caption: { text: 'An original song' }, like_count: 1200, ...extra });

test('listing media avoids repeated Reel pages without dropping Reels absent from the profile grid', async () => {
  const browser = new InstagramBrowser('test');
  browser.evaluate = async () => { throw new Error('No unnecessary listing request'); };
  await browser.cacheProfileMedia('alice', { media: [item('first01')], hasMore: false }, '1', ['first01', 'hidden01']);
  let fallback = 0;
  browser.pageMedia = async (username, code) => { fallback++; return { username, code }; };
  browser.mediaPages = true;
  const cached = await browser.media('alice', 'first01');
  assert.equal(cached.videoUrl, 'https://video.cdninstagram.com/first01.mp4');
  assert.equal(cached.likeCount, 1200);
  assert.equal(fallback, 0);
  assert.equal((await browser.media('alice', 'hidden01')).code, 'hidden01');
  assert.equal(fallback, 1);
  await assert.rejects(browser.media('alice', '../bad'), /Invalid Reel identifier/);
  assert.equal(fallback, 1);
});

test('listing cache excludes saved, below-minimum, private, and unrelated media', async () => {
  const browser = new InstagramBrowser('test');
  await browser.cacheProfileMedia('alice', { media: [item('saved01'), item('lower01'),
    item('other01', { user: { username: 'bob' } }), item('priva01', { user: { username: 'alice', is_private: true } }),
    item('audio01', { has_audio: false }), item('valid01')], hasMore: false }, '1',
  ['saved01', 'lower01', 'other01', 'priva01', 'audio01', 'valid01'],
  { savedCodes: ['saved01'], minimumLikes: 1000, likeCounts: { lower01: 999, valid01: 1000 } });
  assert.deepEqual([...browser.discoveredMedia.keys()], ['alice:valid01']);
  assert.equal(browser.discoveredMedia.has('bob:valid01'), false);
});

test('profile listing pagination retains access-limit stops', async () => {
  const browser = new InstagramBrowser('test');
  browser.evaluate = async () => ({ error: 'Instagram is limiting requests.', stop: true });
  await assert.rejects(browser.cacheProfileMedia('alice', { media: [], hasMore: true, next: 'next' }, '1', ['first01']),
    error => error.stopImport === true && /limiting requests/.test(error.message));
});

test('incremental listing cache stays bounded when a recent Reel is hidden from the grid', async () => {
  const browser = new InstagramBrowser('test'); let requests = 0;
  browser.evaluate = async () => { requests++; return { media: [], hasMore: true, next: 'more' }; };
  await browser.cacheProfileMedia('alice', { media: [], hasMore: true, next: 'next' }, '1', ['hidden01'], { maxPages: 2 });
  assert.equal(requests, 1);
});

test('Reels-only metadata is reused without traversing unrelated profile-grid pages', async () => {
  const browser = new InstagramBrowser('test');
  await browser.cacheProfileMedia('alice', { media: [item('hidden01')], hasMore: true, next: 'reels-next' },
    '1', ['hidden01'], { maxPages: 1 });
  browser.evaluate = async () => { throw new Error('Unexpected extra profile-grid request'); };
  await browser.cacheProfileMedia('alice', { media: [], hasMore: true, next: 'posts-next' }, '1', ['hidden01']);
  assert.equal((await browser.media('alice', 'hidden01')).likeCount, 1200);
});
