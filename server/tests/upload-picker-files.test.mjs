import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// Run the real draft lifecycle against disk, with only the native filesystem
// boundary replaced. Native emulator verification also purges ImagePicker cache.
async function fixture(t, platform = 'android') {
  const root = await mkdtemp(path.join(tmpdir(), 'coverlane-picker-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const document = path.join(root, 'documents'); mkdirSync(document);
  const location = parts => path.join(...parts.map(part => typeof part === 'string'
    ? part.startsWith('file:') ? fileURLToPath(part) : part : fileURLToPath(part.uri)));
  class File {
    constructor(...parts) { this.path = location(parts); this.uri = pathToFileURL(this.path).href; this.name = path.basename(this.path); }
    get size() { return statSync(this.path).size; }
    get exists() { return existsSync(this.path); }
    async copy(destination) { await copyFile(this.path, destination.path); }
    delete() { unlinkSync(this.path); }
  }
  class Directory extends File {
    create() { mkdirSync(this.path, { recursive: true }); }
    list() { return readdirSync(this.path).map(name => new File(this.path, name)); }
  }
  const modules = {
    'expo-file-system': { File, Directory, Paths: { document: { uri: pathToFileURL(document).href } } },
    'expo-crypto': { randomUUID },
    'react-native': { Platform: { OS: platform } },
  };
  const code = ts.transpileModule(readFileSync(new URL('../../src/lib/upload-picker-files.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  runInNewContext('(function(require,module,exports){' + code + '\n})')(name => {
    assert.ok(name in modules, `Unexpected dependency ${name}`); return modules[name];
  }, module, module.exports);
  const source = path.join(root, 'picker-video.mp4'); writeFileSync(source, 'synthetic video bytes');
  const file = { uri: pathToFileURL(source).href, size: statSync(source).size, type: 'video/mp4', name: 'video.mp4' };
  return { ...module.exports, source, file, document };
}

test('Android selection survives picker-cache eviction until the upload is staged', async t => {
  const f = await fixture(t);
  const preserved = await f.preservePickedUpload(f.file);
  unlinkSync(f.source);
  assert.equal(readFileSync(fileURLToPath(preserved.uri), 'utf8'), 'synthetic video bytes');
  assert.equal(preserved.size, f.file.size);
  await f.releasePickedUpload(preserved);
  assert.equal(existsSync(fileURLToPath(preserved.uri)), false);
});

test('draft cleanup preserves original media and expires only owned abandoned copies', async t => {
  const f = await fixture(t);
  await f.releasePickedUpload(f.file); assert.ok(existsSync(f.source));
  const current = await f.preservePickedUpload(f.file);
  const directory = path.dirname(fileURLToPath(current.uri));
  const old = path.join(directory, `${Date.now() - 2 * 86400000}-${randomUUID()}.mp4`);
  const unrelated = path.join(directory, 'keep-original.mp4');
  writeFileSync(old, 'old'); writeFileSync(unrelated, 'original');
  await f.expirePickedUploads();
  assert.equal(existsSync(old), false);
  assert.ok(existsSync(fileURLToPath(current.uri)) && existsSync(unrelated) && existsSync(f.source));
});

test('iOS retains its existing picker-file lifecycle', async t => {
  const f = await fixture(t, 'ios');
  assert.equal(await f.preservePickedUpload(f.file), f.file);
  await f.releasePickedUpload(f.file); await f.expirePickedUploads();
  assert.ok(existsSync(f.source)); assert.deepEqual(readdirSync(f.document), []);
});
