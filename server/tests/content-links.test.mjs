import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContentLink, contentWebURL, contentNativePath, contentAppURL, incomingSystemPath } from '../../website/shared/content-links.ts';
import { ContentIntentStore, CONTENT_INTENT_KEY } from '../../src/lib/content-intent.ts';
import { contentFallback } from '../../website/api/open.js';

const token = 'b8427b3c-1e52-4a30-af3c-01b97a1c6806';
const cases = [
  ['/artist/tkwngroove/', { kind: 'creator', username: 'tkwngroove' }, '/(tabs)/(home)/playlist/tkwngroove'],
  ['/artist/tkwngroove/?track=Super_ShY-1', { kind: 'song', username: 'tkwngroove', trackId: 'Super_ShY-1' }, '/(tabs)/(home)/playlist/tkwngroove?track=Super_ShY-1&linkIntent=event'],
  ['/artist/tkwngroove/?view=songs', { kind: 'playlist', username: 'tkwngroove' }, '/(tabs)/(home)/playlist/tkwngroove'],
  ['/artist/tkwngroove/?playlist=highlights', { kind: 'playlist', username: 'tkwngroove', playlistId: 'highlights' }, '/(tabs)/(home)/creator-playlist/tkwngroove/highlights'],
  ['/playlist/artist/tkwngroove', { kind: 'playlist', username: 'tkwngroove', bestOf: true }, '/(tabs)/(home)/playlist/tkwngroove?bestOf=1'],
  [`/shared/${token}`, { kind: 'shared', token }, `/shared/${token}`],
];
for (const [path, destination, native] of cases) test(`shared destination survives web, app, and install handoffs: ${path}`, () => {
  const url = `https://coverlane.app${path}`;
  assert.deepEqual(parseContentLink(url), destination);
  assert.equal(contentWebURL(destination), url);
  assert.equal(contentNativePath(destination, 'event'), native);
  assert.deepEqual(parseContentLink(contentAppURL(destination)), destination);
  assert.equal(incomingSystemPath(url), `/open?link=${encodeURIComponent(url)}`);
  assert.equal(contentFallback(url), path);
});

test('tracking parameters and legacy domains do not change the shared content or enter the saved intent', () => {
  const value = parseContentLink('https://coverlane.vercel.app/artist/Tony_1/?track=reel&igsh=secret&access_token=private');
  assert.equal(contentWebURL(value), 'https://coverlane.app/artist/tony_1/?track=reel');
  assert.deepEqual(parseContentLink('coverlane://artist/tony_1/?track=reel'), value);
  assert.deepEqual(parseContentLink('songify:///playlist/tony_1'), { kind: 'playlist', username: 'tony_1' });
  assert.equal(incomingSystemPath('coverlane://auth/callback?code=oauth'), 'coverlane://auth/callback?code=oauth');
});

test('external URLs cannot redirect to accounts, private playlists, another domain, or scripts', () => {
  for (const url of ['https://evil.example/artist/tony/', 'https://coverlane.app.evil.example/artist/tony/', 'https://coverlane.app@evil.example/artist/tony/', 'http://coverlane.app/artist/tony/', 'https://coverlane.app:9443/artist/tony/', '//evil.example/artist/tony/', 'javascript:alert(1)', 'https://coverlane.app/auth/callback?code=x', 'https://coverlane.app/creator/access', `https://coverlane.app/playlist/${token}`, 'https://coverlane.app/artist/%2fadmin/', 'https://coverlane.app/artist/../auth/callback', 'https://coverlane.app/artist/alice/?track=a&track=b', 'https://coverlane.app/artist/alice/?track=%00', 'https://coverlane.app/shared/not-a-token', '\\evil.example/artist/alice']) assert.equal(parseContentLink(url), null, url);
  for (const url of ['https://evil.example/path', 'javascript:alert(1)', 'https://coverlane.app/auth/callback?code=x', '//evil.example/path']) assert.equal(contentFallback(url), '/');
  assert.equal(incomingSystemPath('https://evil.example/settings'), '/open');
  assert.equal(incomingSystemPath('/settings'), '/settings');
});

test('a pending shared song survives sign-in, onboarding, a process restart, and clears only after delivery', () => {
  const rows = new Map();
  const storage = { get: key => rows.get(key) || null, set: (key, value) => rows.set(key, value) };
  const before = new ContentIntentStore(storage, () => 1000);
  const intent = before.remember('https://coverlane.app/artist/tony/?track=one&fbclid=secret');
  const after = new ContentIntentStore(storage, () => 2000);
  assert.deepEqual(after.getSnapshot(), intent);
  assert.equal(rows.get(CONTENT_INTENT_KEY).includes('secret'), false);
  assert.match(contentNativePath(after.getSnapshot().destination, intent.id), /track=one/);
  const newer = after.remember('https://coverlane.app/artist/tony/?track=two');
  after.clear(intent.id);
  assert.equal(after.getSnapshot().id, newer.id, 'an old navigation completion cannot erase a newer link');
  after.clear(newer.id);
  assert.equal(new ContentIntentStore(storage).getSnapshot(), null);
});

test('invalid, expired and corrupt handoffs do not block startup or replace a valid new link', () => {
  const memory = { value: '', get() { return this.value; }, set(_key, value) { this.value = value; } };
  new ContentIntentStore(memory, () => 1000).remember('https://coverlane.app/artist/alice/');
  assert.equal(new ContentIntentStore(memory, () => 1000 + 8 * 86400000).getSnapshot(), null);
  memory.value = '{broken';
  assert.equal(new ContentIntentStore(memory).getSnapshot(), null);
  const broken = new ContentIntentStore({ get() { throw Error('storage'); }, set() { throw Error('disk'); } });
  assert.equal(broken.getSnapshot(), null);
  const valid = broken.remember('https://coverlane.app/artist/alice/');
  assert.equal(broken.remember('https://evil.example/'), null);
  assert.equal(broken.getSnapshot(), valid);
});

test('domain association covers public content, excludes account routes, and matches the signed application', () => {
  const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url))).expo;
  const association = JSON.parse(readFileSync(new URL('../../website/public/.well-known/apple-app-site-association', import.meta.url)));
  const entry = association.applinks.details[0];
  assert.deepEqual(entry.appIDs, [`${app.ios.appleTeamId}.${app.ios.bundleIdentifier}`]);
  assert.ok(app.ios.associatedDomains.includes('applinks:coverlane.app'));
  assert.deepEqual(entry.components.filter(value => !value.exclude).map(value => value['/']), ['/artist/*', '/playlist/artist/*', '/shared/*', '/open', '/open/']);
});
