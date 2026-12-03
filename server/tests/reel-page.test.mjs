import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { InstagramBrowser } from '../instagram.mjs';

const item = code => ({ code, user: { username: 'artist', full_name: 'Artist', is_private: false },
  video_versions: [{ width: 480, url: 'https://video.cdninstagram.com/reel.mp4' }],
  video_duration: 30, has_audio: true, like_count: 1500, caption: { text: 'A song' } });

test('a homepage redirect uses the normal Reel page and verifies the requested author and Reel', async () => {
  const browser = new InstagramBrowser('test'); browser.mediaPages = false;
  const navigated = []; let infoCalls = 0, current = null;
  browser.command = async (action, args) => { assert.equal(action, 'navigate'); navigated.push(args.url); current = args.url.split('/').at(-2); };
  browser.evaluate = async (fn, ...args) => {
    if (fn.name === 'readReelInfo') { infoCalls++; return { usePage: true }; }
    return current === args[0] ? { item: item(args[0]) } : { waiting: true };
  };
  assert.equal((await browser.media('artist', 'ABCDEF')).likeCount, 1500);
  assert.equal((await browser.media('artist', 'GHIJKL')).title, 'A song');
  assert.equal(infoCalls, 1); assert.equal(navigated.length, 2);
  await assert.rejects(browser.media('someone_else', 'MNOPQR'), /does not belong/);
});

test('explicit login and rate-limit errors stop instead of navigating to another surface', async () => {
  const browser = new InstagramBrowser('test'); browser.mediaPages = false;
  browser.command = async () => { throw new Error('Must not navigate after an access restriction.'); };
  browser.evaluate = async () => ({ error: 'Instagram is limiting requests', stop: true });
  await assert.rejects(browser.media('artist', 'ABCDEF'), error => error.stopImport === true && /limiting/.test(error.message));
});

function browserErrorPage(fn, args, status) {
  const text = `This page isn’t working\nHTTP ERROR ${status}\nReload`;
  return vm.runInNewContext(`(${fn.toString()})(...args)`, {
    args,
    location: { protocol: 'chrome-error:', href: 'chrome-error://chromewebdata/', hostname: 'chromewebdata', pathname: '/' },
    document: { body: { innerText: text }, querySelector: selector => selector === '#main-frame-error' ? { innerText: text } : null },
  });
}

test('browser-rendered HTTP errors stop Reel loading before another navigation', async () => {
  for (const status of [429, 403]) {
    const browser = new InstagramBrowser('test'); browser.mediaPages = true;
    browser.evaluate = async (fn, ...args) => browserErrorPage(fn, args, status);
    browser.command = async () => { throw new Error('Must not navigate after a browser HTTP restriction.'); };
    await assert.rejects(browser.media('artist', 'ABCDEF'), error => error.stopImport === true);
  }
});

test('browser-rendered rate limiting stops profile discovery without a fallback request', async () => {
  const browser = new InstagramBrowser('test'); let navigations = 0, reads = 0;
  browser.command = async action => { assert.equal(action, 'navigate'); navigations++; assert.equal(navigations, 1, 'No fallback after a rate limit'); };
  browser.evaluate = async (fn, ...args) => { reads++; return browserErrorPage(fn, args, 429); };
  await assert.rejects(browser.discover('artist', () => {}), error => error.stopImport === true);
  assert.equal(navigations, 1); assert.equal(reads, 1);
});
