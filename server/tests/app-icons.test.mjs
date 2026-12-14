import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { PNG } from 'pngjs';

const catalog = JSON.parse(fs.readFileSync('assets/app-icons/catalog.json'));
function harness({ saved, legacy, nativeName = null, supported = true, fail = false } = {}) {
  const storage = new Map(), calls = [], hooks = [], effects = [];
  if (saved) storage.set('coverlane.app-icon.v2', saved);
  if (legacy) storage.set('coverlane.app-icon.v1', legacy);
  let cursor = 0;
  const state = initial => {
    const i = cursor++;
    if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
    return [hooks[i], value => { hooks[i] = value; }];
  };
  const native = {
    async getState() { return { name: nativeName, supported }; },
    async setIcon(name) { calls.push(name); if (fail) throw new Error('Native change failed'); nativeName = name; return name; },
  };
  const react = {
    createContext: () => ({ Provider: 'Provider' }), useContext: () => null,
    useState: state, useRef: value => state(() => ({ current: value }))[0], useCallback: fn => fn,
    useEffect: fn => { const i = cursor++; if (!(i in hooks)) { hooks[i] = true; effects.push(fn); } },
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/lib/app-icon.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const imports = {
    react, 'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
    'react-native': { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } },
    'expo-modules-core': { requireOptionalNativeModule: () => native },
    './storage': { localStorage: { get: key => storage.get(key) ?? null, set: (key, value) => storage.set(key, value) } },
    './app-icons': { APP_ICONS: catalog, appIcon: id => catalog.find(icon => icon.id === id) || catalog[0] },
  };
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert(name in imports, name); return imports[name]; } });
  const render = () => { cursor = 0; const value = module.exports.AppIconProvider({ children: null }).props.value; while (effects.length) effects.shift()(); return value; };
  return { render, calls, storage, async restored() { render(); await new Promise(resolve => setImmediate(resolve)); return render(); } };
}

test('fresh installation uses the supplied black primary icon without a system icon change', async () => {
  const h = harness(), value = await h.restored();
  assert.equal(value.icon.id, 'dark'); assert.deepEqual(h.calls, []);
});
test('upgrade preserves the previous primary Sky choice as an actual native alternate', async () => {
  const h = harness({ legacy: 'sky' }), value = await h.restored();
  assert.equal(value.icon.id, 'sky'); assert.deepEqual(h.calls, ['CoverlaneSky']);
  assert.equal(h.storage.get('coverlane.app-icon.v2'), 'sky');
});
test('existing Graphite and other alternate selections retain their colors', async () => {
  for (const [name, id] of [['CoverlaneGraphite', 'dark'], ['CoverlaneRose', 'rose'], ['CoverlaneLavender', 'lavender']]) {
    const h = harness({ nativeName: name }); assert.equal((await h.restored()).icon.id, id); assert.deepEqual(h.calls, []);
  }
});
test('switching to black restores the primary icon and saves the matching in-app logo', async () => {
  const h = harness({ nativeName: 'CoverlaneCoral' }), value = await h.restored();
  await value.setIcon('dark'); assert.deepEqual(h.calls, [null]); assert.equal(h.render().icon.id, 'dark');
});
test('failed upgrade retains the old choice and remains retryable', async () => {
  const h = harness({ legacy: 'sky', fail: true }); assert.equal((await h.restored()).icon.id, 'sky');
  assert.equal(h.storage.has('coverlane.app-icon.v2'), false);
});
test('an already migrated primary icon never repeats the legacy migration', async () => {
  const h = harness({ saved: 'dark', legacy: 'sky' }); assert.equal((await h.restored()).icon.id, 'dark'); assert.deepEqual(h.calls, []);
});
test('all six icons are opaque store-size assets with the same source silhouette', () => {
  const master = PNG.sync.read(fs.readFileSync('assets/branding/coverlane-source.png'));
  const primary = PNG.sync.read(fs.readFileSync('assets/icon.png'));
  assert.deepEqual(primary.data, master.data, 'Primary artwork must preserve the supplied image');
  for (const icon of catalog) {
    const png = PNG.sync.read(fs.readFileSync(icon.file));
    assert.equal(png.width, 1024); assert.equal(png.height, 1024);
    const bg = icon.color.slice(1).match(/../g).map(x => parseInt(x, 16));
    const ink = icon.ink.slice(1).match(/../g).map(x => parseInt(x, 16));
    for (const [x, y, expected] of [[10, 10, bg], [320, 500, ink], [540, 500, bg]]) {
      const pixel = Array.from(png.data.subarray((y * 1024 + x) * 4, (y * 1024 + x) * 4 + 3));
      assert(pixel.every((channel, i) => Math.abs(channel - expected[i]) < 4), `${icon.id}: mark/play cutout colors`);
    }
    for (let i = 3; i < png.data.length; i += 4) assert.equal(png.data[i], 255);
  }
});
