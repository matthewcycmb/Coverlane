import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Store } from '../store.mjs';
import { Importer } from '../importer.mjs';

test('bulk imports overlap bounded downloads, serialize metadata, and retain every successful track in rank order', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-bulk-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const store = new Store(directory);
  const codes = ['a', 'b', 'unavailable', 'c', 'd'];
  let active = 0, maximum = 0, metadata = 0, maxMetadata = 0;
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, concurrency: 2, requestIntervalMs: 0,
    browserFactory: () => ({
      discover: async () => ({ codes, complete: true, likeCounts: Object.fromEntries(codes.map((id, i) => [id, 1000 + i])) }),
      media: async (username, code) => {
        metadata++; maxMetadata = Math.max(maxMetadata, metadata); await delay(5); metadata--;
        if (code === 'unavailable') throw new Error('Reel unavailable');
        return { code, title: code, artist: { username, name: username } };
      }, close: async () => { assert.equal(active, 0); },
    }),
    extract: async media => {
      active++; maximum = Math.max(maximum, active); await delay(40);
      const audio = `${media.code}.m4a`; writeFileSync(path.join(store.mediaDirectory, audio), 'saved audio'); active--;
      return { id: media.code, title: media.title, duration:30, audio };
    },
  });
  const job = importer.start('artist'); await importer.completion;
  assert.equal(maximum, 2); assert.equal(maxMetadata, 1);
  assert.equal(job.status, 'partial'); assert.equal(job.processed, 5); assert.equal(job.imported, 4);
  assert.equal(job.failed[0].code, 'unavailable');
  assert.deepEqual(new Store(directory).playlist('artist').tracks.map(t => t.id), ['d', 'c', 'b', 'a']);
});

test('a request-limit response stops new work, waits for in-flight media, and keeps completed songs', async t => {
  const directory = mkdtempSync(path.join(tmpdir(), 'songify-bulk-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const store = new Store(directory); const requested = []; let finished = false;
  const importer = new Importer(store, { availableBytes: () => 2 * 1024 ** 3, concurrency: 2, requestIntervalMs: 0,
    browserFactory: () => ({
      discover: async () => ({ codes: ['first', 'limited', 'never'], complete: true, likeCounts: { first: 1000, limited: 1000, never: 1000 } }),
      media: async (username, code) => {
        requested.push(code);
        if (code === 'limited') throw Object.assign(new Error('Instagram is limiting requests'), { stopImport: true });
        return { code, title: code, artist: { username, name: username } };
      }, close: async () => { assert.ok(finished); },
    }),
    extract: async media => { await delay(25); finished = true; return { id: media.code, title: media.title, duration:30, audio: 'first.m4a' }; },
  });
  const job = importer.start('artist'); await importer.completion;
  assert.deepEqual(requested, ['first', 'limited']);
  assert.equal(job.status, 'partial'); assert.equal(job.imported, 1);
  assert.deepEqual(store.playlist('artist').tracks.map(t => t.id), ['first']);
});
