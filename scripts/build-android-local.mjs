// Local Android build only. Never invokes EAS, submits a release, or purchases
// services. AAB is for Play Console; APK is for direct device verification.
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const signingPath = process.env.COVERLANE_ANDROID_SIGNING_FILE || resolve(root, '.data/android-signing/credentials.json');
if (!existsSync(signingPath)) throw new Error('Missing private Android signing configuration. See docs/android-release.md.');
const signing = JSON.parse(readFileSync(signingPath, 'utf8'));
for (const key of ['keystorePath', 'storePassword', 'keyAlias', 'keyPassword']) if (!signing[key]) throw new Error(`Missing signing field: ${key}`);
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('EXPO_PUBLIC_') && !key.startsWith('SONGIFY_')));
Object.assign(env, {
  EXPO_NO_DOTENV: '1', NODE_ENV: 'production',
  SONGIFY_RELEASE_CHANNEL: 'production',
  EXPO_PUBLIC_API_URL: 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify',
  COVERLANE_ANDROID_KEYSTORE: resolve(root, signing.keystorePath),
  COVERLANE_ANDROID_STORE_PASSWORD: signing.storePassword,
  COVERLANE_ANDROID_KEY_ALIAS: signing.keyAlias,
  COVERLANE_ANDROID_KEY_PASSWORD: signing.keyPassword,
});
if (!existsSync(env.COVERLANE_ANDROID_KEYSTORE)) throw new Error('Android keystore is missing. Do not generate a replacement for an already registered key.');
const google = env.GOOGLE_SERVICES_JSON || resolve(root, '.data/android-signing/google-services.json');
if (existsSync(google)) env.GOOGLE_SERVICES_JSON = google;
else throw new Error('Missing Firebase Android google-services.json; complete notification configuration before releasing.');
const run = (command, args, cwd = root) => {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
};
// A failed compiler invocation can reuse generated Android and its intermediates.
// Omit this flag after changing app config, config plugins, or native dependencies.
if (!process.argv.includes('--gradle-only')) run(resolve(root, 'node_modules/.bin/expo'), ['prebuild', '--platform', 'android', '--no-install', '--no-clean']);
else if (!existsSync(resolve(root, 'android/gradlew'))) throw new Error('Generate Android before using --gradle-only.');
const arch = process.env.COVERLANE_ANDROID_ARCHITECTURES || 'arm64-v8a';
run('./gradlew', ['--no-daemon', '--max-workers=1', '--init-script', resolve(root, 'scripts/android-low-memory.gradle'),
  '-Pkotlin.compiler.execution.strategy=in-process', `-PreactNativeArchitectures=${arch}`,
  ':app:assembleRelease', ':app:bundleRelease'], resolve(root, 'android'));
const out = resolve(root, '.data/android-release');
mkdirSync(out, { recursive: true });
copyFileSync(resolve(root, 'android/app/build/outputs/apk/release/app-release.apk'), resolve(out, 'Coverlane.apk'));
copyFileSync(resolve(root, 'android/app/build/outputs/bundle/release/app-release.aab'), resolve(out, 'Coverlane.aab'));
console.log(`Local Android artifacts: ${out}`);
