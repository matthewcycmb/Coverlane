import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// Model the SDK's native callback: every APNs registration emits a token event,
// including a registration that returns the same token as before.
function fixture({ granted = true, enabled = true, platform = 'ios' } = {}) {
  const listeners = new Set(), requests = [], bindings = [];
  let nativeRequests = 0;
  const notifications = {
    AndroidImportance: { DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
    setNotificationHandler() {},
    setNotificationChannelAsync: async (id, options) => { requests.push({ channel: id, importance: options.importance }); },
    getPermissionsAsync: async () => ({ granted, canAskAgain: false }),
    addPushTokenListener: listener => { listeners.add(listener); return { remove: () => listeners.delete(listener) }; },
    async getExpoPushTokenAsync(options) {
      requests.push(options);
      let native = options.devicePushToken;
      if (!native) {
        if (++nativeRequests > 5) throw new Error('Recursive APNs registration');
        native = { type: platform, data: 'initial-native-token' };
        listeners.forEach(listener => listener(native));
      }
      return { data: `ExpoPushToken[${native.data}]` };
    },
  };
  const modules = {
    'react-native': { Platform: { OS: platform }, AppState: { currentState: 'active' } },
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'test-project' } } } } },
    'expo-notifications': notifications,
    './auth-storage': { authStorage: { setItem: async () => {} } },
    './cover-upload-client': { coverUploadRequest: async (user, route, body) => {
      if (route === 'capabilities') return { push: enabled };
      bindings.push({ user, token: body.token });
    } },
  };
  const code = ts.transpileModule(readFileSync(new URL('../../src/lib/cover-notifications.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  runInNewContext('(function(require,module,exports){' + code + '\n})')(name => {
    assert.ok(name in modules, `Unexpected dependency ${name}`); return modules[name];
  }, module, module.exports);
  return { api: module.exports, requests, bindings, nativeRequests: () => nativeRequests, emit: token => listeners.forEach(listener => listener(token)) };
}
const settled = () => new Promise(resolve => setImmediate(resolve));
test('initial registration and APNs token rotation do not recursively register with APNs', async () => {
  const f = fixture(), sub = f.api.observeCoverNotificationToken('creator');
  assert.equal(await f.api.registerCoverNotifications('creator'), true); await settled();
  assert.equal(f.nativeRequests(), 1);
  assert.equal(f.requests.length, 2);
  f.emit({ type: 'ios', data: 'rotated-native-token' }); await settled();
  assert.equal(f.nativeRequests(), 1);
  assert.equal(f.requests.length, 3);
  assert.equal(f.bindings.at(-1).token, 'ExpoPushToken[rotated-native-token]');
  assert.equal(f.bindings.at(-1).user, 'creator');
  sub.remove(); f.emit({ type: 'ios', data: 'after-sign-out' }); await settled();
  assert.equal(f.requests.length, 3);
});
test('disabled push or denied permission never starts native registration', async () => {
  for (const options of [{ enabled: false }, { granted: false }]) {
    const f = fixture(options); await f.api.registerCoverNotifications('creator');
    assert.equal(f.nativeRequests(), 0); assert.equal(f.bindings.length, 0);
  }
});
test('Android creates the covers channel before FCM registration and reuses rotated tokens', async () => {
  const f = fixture({ platform: 'android' });
  const sub = f.api.observeCoverNotificationToken('creator');
  assert.equal(await f.api.registerCoverNotifications('creator'), true);
  await settled();
  assert.equal(f.requests[0].channel, 'covers');
  assert.equal(f.requests[0].importance, 3);
  assert.equal(f.nativeRequests(), 1);
  f.emit({ type: 'android', data: 'rotated-fcm-token' });
  await settled();
  assert.equal(f.nativeRequests(), 1);
  assert.equal(f.bindings.at(-1).token, 'ExpoPushToken[rotated-fcm-token]');
  sub.remove();
});
