import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store } from '../store.mjs';
import { Importer } from '../importer.mjs';
import { publicProfile, mayReadMedia } from '../../supabase/functions/songify/handler.mjs';
import { meetsLikeMinimum, prepareCreatorPlaylist, applyCreatorPlaylist } from '../../supabase/functions/_shared/catalog.mjs';

test('1K import rule skips ineligible Reels before media extraction, including hidden counts', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-policy-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const store = new Store(directory), fetched = [], extracted = [];
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, browserFactory: () => ({
    discover: async () => ({ codes: ['low', 'edge', 'hidden', 'unknown'], likeCounts: { low: 999, edge: 1000, hidden: null }, complete: true }),
    media: async (username, code) => { fetched.push(code); return { code, title: 'Guitar cover', likeCount: null, artist: { username, name: username } }; }, close: async () => {},
  }), extract: async media => { extracted.push(media.code); return { id: media.code, title: media.title, duration: 30 }; } });
  const job = importer.start('artist'); await importer.completion;
  assert.deepEqual(extracted, ['edge']); assert.deepEqual(fetched, ['edge', 'unknown']);
  assert.equal(job.skipped, 3); assert.equal(job.status, 'complete');
  assert.equal(store.playlist('artist').tracks[0].likeCount, 1000);
});

test('public catalog and media enforce the threshold even for manually approved old tracks', () => {
  const tracks = [999, 1000, null].map((likeCount, i) => ({ id: String(i), duration: 30, likeCount, audio: `song${i}.m4a`, publication: { status: 'published', reviewedAt: '2026-01-01' } }));
  const p = { username: 'artist', tracks, creatorPlaylists: [{ id: 'mix', trackIds: ['0','1','2'] }] };
  assert.deepEqual(publicProfile(p).tracks.map(t => t.id), ['1']);
  assert.deepEqual(publicProfile(p).creatorPlaylists[0].trackIds, ['1']);
  assert.equal(mayReadMedia([p], 'song0.m4a'), false);
  assert.equal(mayReadMedia([p], 'song1.m4a'), true);
  assert.equal(mayReadMedia([p], 'song0.m4a', 'artist'), true);
  for (const likeCount of [undefined, null, '1000', Infinity, 1000.5, -1]) assert.equal(meetsLikeMinimum({ likeCount }), false);
});

test('creator playlists retain order, reject other creators/unpublished songs, and support rename/removal', () => {
  const profile = { tracks: [{ id: 'one', duration: 30, likeCount: 1000, publication: { status: 'published' } }, { id: 'two', duration: 30, likeCount: 12000, publication: { status: 'published' } }, { id: 'private', duration: 30, likeCount: 20000, publication: { status: 'hidden' } }] };
  const entry = prepareCreatorPlaylist(profile, { name: 'Acoustic', trackIds: ['two','one','two'] }, 'mix-one');
  assert.deepEqual(entry.trackIds, ['two','one']); profile.creatorPlaylists = applyCreatorPlaylist(profile, entry);
  assert.throws(() => prepareCreatorPlaylist(profile, { name: 'Bad', trackIds: ['someone-elses-song'] }, 'other'));
  assert.throws(() => prepareCreatorPlaylist(profile, { name: 'Bad', trackIds: ['private'] }, 'other'));
  profile.creatorPlaylists = applyCreatorPlaylist(profile, prepareCreatorPlaylist(profile, { id: 'mix-one', name: 'Covers', trackIds: ['one'] }));
  assert.equal(profile.creatorPlaylists[0].name, 'Covers');
  profile.creatorPlaylists = applyCreatorPlaylist(profile, prepareCreatorPlaylist(profile, { id: 'mix-one', remove: true }));
  assert.deepEqual(profile.creatorPlaylists, []);
});
