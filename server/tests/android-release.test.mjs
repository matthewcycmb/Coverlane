import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { apiBaseURL, HOSTED_API_URL } from '../../src/lib/api-url.ts';

const require = createRequire(import.meta.url);
const { applyManifest } = require('../../plugins/withAndroidAppIcons.js');
test('standalone Android and iOS use hosted HTTPS even without build environment values', () => {
  for (const platform of ['android', 'ios']) {
    assert.equal(apiBaseURL({ platform, development: false, hostname: 'localhost' }), HOSTED_API_URL);
    for (const configured of ['http://localhost:8787', 'http://192.168.1.2:8787', 'https://10.0.2.2:8787', 'https://192.168.1.2', 'https://device.local', 'https://user:secret@example.com', 'https://[::1]']) {
      assert.throws(() => apiBaseURL({ platform, development: false, hostname: 'localhost', configured }));
    }
  }
});
test('Firebase configuration preserves the existing iOS production networking safeguards', () => {
  const keys = ['EAS_BUILD_PROFILE', 'SONGIFY_RELEASE_CHANNEL', 'EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_API_TOKEN', 'GOOGLE_SERVICES_JSON'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const configure = require('../../app.config.js');
  try {
    delete process.env.EAS_BUILD_PROFILE;
    process.env.SONGIFY_RELEASE_CHANNEL = 'production';
    process.env.EXPO_PUBLIC_API_URL = HOSTED_API_URL;
    process.env.GOOGLE_SERVICES_JSON = '/private/client-config.json';
    delete process.env.EXPO_PUBLIC_API_TOKEN;
    const config = configure();
    assert.equal(config.android.googleServicesFile, '/private/client-config.json');
    assert.equal(config.ios.buildNumber, '43');
    assert.equal(config.ios.infoPlist.NSAppTransportSecurity, undefined);
    assert.equal(config.ios.infoPlist.NSLocalNetworkUsageDescription, undefined);
    process.env.EXPO_PUBLIC_API_TOKEN = 'local-pairing-value';
    assert.throws(configure, /pairing token/);
    delete process.env.EXPO_PUBLIC_API_TOKEN;
    process.env.EXPO_PUBLIC_API_URL = 'https://192.168.1.2';
    assert.throws(configure, /public HTTPS/);
  } finally {
    for (const key of keys) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
  }
});
test('development and web retain the existing local service and explicit API setting', () => {
  assert.equal(apiBaseURL({ platform: 'android', development: true, hostname: '192.168.1.2' }), 'http://192.168.1.2:8787');
  assert.equal(apiBaseURL({ platform: 'web', development: false, hostname: 'localhost', port: '9876' }), 'http://localhost:9876');
});
test('launcher aliases preserve OAuth/App Links, enable exactly one entry, and stay idempotent', () => {
  const action = name => ({ $: { 'android:name': name } });
  const links = { action: [action('android.intent.action.VIEW')], category: [action('android.intent.category.BROWSABLE')], data: [{ $: { 'android:scheme': 'coverlane' } }] };
  const manifest = { manifest: { application: [{ $: { 'android:name': '.MainApplication' }, activity: [{ $: { 'android:name': '.MainActivity' }, 'intent-filter': [
    { action: [action('android.intent.action.MAIN')], category: [action('android.intent.category.LAUNCHER')] }, links,
  ] }] }] } };
  applyManifest(manifest, 'com.songify.prototype');
  const first = JSON.stringify(manifest);
  applyManifest(manifest, 'com.songify.prototype');
  assert.equal(JSON.stringify(manifest), first);
  const app = manifest.manifest.application[0];
  assert.deepEqual(app.activity[0]['intent-filter'], [links]);
  assert.equal(app['activity-alias'].length, 6);
  assert.equal(app['activity-alias'].filter(a => a.$['android:enabled'] === 'true').length, 1);
  assert.ok(app['activity-alias'].every(a => a.$['android:targetActivity'] === '.MainActivity'));
});
test('Android App Links claim only public Coverlane content, leaving website auth routes alone', () => {
  const config = JSON.parse(readFileSync('app.json')).expo;
  const filter = config.android.intentFilters[0];
  assert.equal(filter.autoVerify, true);
  assert.deepEqual(filter.data.map(d => d.pathPrefix || d.path), ['/artist/', '/playlist/artist/', '/shared/', '/open']);
  assert.ok(filter.data.every(d => d.scheme === 'https' && d.host === 'coverlane.app'));
});
