import { test, expect } from '@playwright/test';
import { gzipSync, gunzipSync, strToU8, strFromU8 } from 'fflate';
import { replayArtwork } from '../src/analytics-replay';

test('full snapshots and image mutations retain replay metadata and unrelated private media URLs', () => {
  const api = 'https://images.example.test/functions/v1/songify';
  const signed = 'https://images.example.test/storage/v1/object/sign/songify-media/cover.jpg?token=old';
  const stable = api + '/media/cover.jpg';
  const foreign = signed.replace('images.example.test', 'another.example.test');
  const audio = signed.replace('cover.jpg', 'song.m4a');
  const snapshot = { node: { id: 1, childNodes: [
    { id: 2, tagName: 'img', attributes: { src: signed, alt: 'Cover', width: '50' } },
    { id: 3, tagName: 'img', attributes: { src: foreign } },
    { id: 4, tagName: 'audio', attributes: { src: audio } },
  ] } };
  const mutation = { source: 0, attributes: [{ id: 2, attributes: { src: signed } }], adds: [], removes: [], texts: [] };
  for (const [type, data] of [[2, snapshot], [3, mutation]] as const) {
    for (const compressed of [false, true]) {
      const packet = { type, timestamp: 1234, cv: '2024-10', data: compressed ? strFromU8(gzipSync(strToU8(JSON.stringify(data))), true) : data };
      const original = JSON.stringify(packet);
      const result = replayArtwork([packet], api)[0] as typeof packet;
      expect(result.timestamp).toBe(1234);
      expect(result.cv).toBe(packet.cv);
      const decoded = compressed ? JSON.parse(strFromU8(gunzipSync(strToU8(result.data as string, true)))) : result.data;
      expect(JSON.stringify(decoded)).toBe(JSON.stringify(data).replace(signed, stable));
      expect(JSON.stringify(packet)).toBe(original);
    }
  }
  const unknown = { type: 2, data: '\x1f\x8bmalformed' };
  expect(replayArtwork([unknown], api)[0]).toBe(unknown);
});
