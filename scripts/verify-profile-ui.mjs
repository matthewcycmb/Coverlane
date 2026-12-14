// Runs the real profile controls/editor/cropper in React Native Web with local
// account and photo-picker fixtures. All external requests are rejected.
import { build } from '../website/node_modules/esbuild/lib/main.js';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const root = process.cwd(), output = path.join(root, '.data/creator-profile-dec8');
mkdirSync(output, { recursive: true });
const baseline = process.argv.includes('--baseline');
const service = path.join(root, 'tests/fixtures/profile-state.jsx');
const web = path.join(root, 'tests/fixtures/profile-services.web.jsx');
const fixture = await build({
  stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client'; import Fixture from './tests/fixtures/profile-ui'; import {controls} from './tests/fixtures/profile-state';
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=1200;const ctx=canvas.getContext('2d');
  for(const [i,color] of ['#ff0000','#00ff00','#0000ff'].entries()){ctx.fillStyle=color;ctx.fillRect(0,i*400,600,400);}
  window.profileTest=controls; window.testImage=canvas.toDataURL('image/png');
  createRoot(document.getElementById('root')).render(<Fixture image={window.testImage}/>);`, resolveDir: root, loader: 'jsx' },
  write: false, bundle: true, format: 'iife', jsx: 'automatic', minify: true,
  define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"', 'process.env.EXPO_OS': '"web"' },
  mainFields: ['browser', 'module', 'main'],
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
  plugins: [{ name: 'profile-fixtures', setup(b) {
    b.onResolve({ filter: /^react-native$/ }, () => ({ path: path.join(root, 'node_modules/react-native-web/dist/index.js') }));
    b.onResolve({ filter: /^(expo-router|expo-image-picker)$|\/lib\/(creator|preferences|auth|library|i18n)$|^\.\/(creator|preferences|i18n)$/ }, () => ({ path: service }));
    b.onResolve({ filter: /^(expo-glass-effect|expo-system-ui|expo-file-system|@expo\/vector-icons\/Ionicons)$|^\.\/RemoteImage$/ }, () => ({ path: web }));
    if (baseline) b.onLoad({ filter: /src\/(components\/ProfileMenu|app\/edit-profile)\.tsx$/ }, ({ path: filename }) => ({ contents: readFileSync(path.join(root, '.data/logo-crash-dec7/source', path.relative(root, filename)), 'utf8'), loader: 'tsx', resolveDir: path.dirname(filename) }));
  } }],
});
const script = fixture.outputFiles[0].contents;
const server = createServer((request, response) => {
  response.setHeader('Content-Type', request.url === '/app.js' ? 'text/javascript' : 'text/html');
  response.end(request.url === '/app.js' ? script : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="/app.js"></script>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage(), errors = [], checks = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', route => route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort());
const click = name => page.getByRole('button', { name, exact: true }).click();
const control = (method, value) => page.evaluate(({ method, value }) => window.profileTest[method](value), { method, value });
const inspect = () => page.evaluate(() => window.profileTest.inspect());
const record = text => { checks.push(text); console.log('PASS', text); };
const loadedCrop = async () => { await expect(page.getByText('Crop banner', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Use this crop', exact: true })).toBeEnabled(); };
const pixel = uri => page.evaluate(async uri => {
  const image = new Image(); image.src = uri; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
  return { width: canvas.width, height: canvas.height, rgb: [...ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data].slice(0, 3) };
}, uri);
try {
  await page.goto(origin); await click('Use alice');
  await click('Open profile menu');
  const menu = page.getByTestId('profile-menu');
  if (baseline) {
    await expect(menu.getByText('Matthew', { exact: true })).toBeVisible();
    record('Baseline reproduces wrong Matthew identity in Alice creator menu');
    await control('closeMenu'); await click('Edit active profile'); await click('Choose banner photo');
    await expect(page.getByRole('button', { name: 'Save profile', exact: true })).toBeEnabled();
    expect(await page.getByText('Crop banner', { exact: true }).count()).toBe(0);
    expect((await inspect()).events.filter(e => e.route.endsWith('/photo')).length).toBe(1);
    record('Baseline uploads entire banner immediately without crop editor');
  } else {
    await expect(menu.getByText('Alice Artist', { exact: true })).toBeVisible();
    await expect(menu.getByText('@alice', { exact: true })).toBeVisible();
    expect(await menu.getByText('Matthew', { exact: true }).count()).toBe(0);
    await control('setPhoto', await page.evaluate(() => window.testImage));
    await expect(page.getByTestId('profile-menu-avatar').locator('img')).toHaveAttribute('src', /^data:image\/png/);
    await control('select', 'bob'); await expect(menu.getByText('Bob Artist', { exact: true })).toBeVisible();
    await control('select', null); await expect(menu.getByText('Matthew', { exact: true })).toBeVisible();
    await page.evaluate(() => { void window.profileTest.startRestore(); });
    await expect(menu.getByText('Opening your profile…', { exact: true })).toBeVisible();
    expect(await menu.getByText('Matthew', { exact: true }).count()).toBe(0);
    await control('finishRestore'); await expect(menu.getByText('Alice Artist', { exact: true })).toBeVisible();
    await control('rename', 'Alice Updated'); await expect(menu.getByText('Alice Updated', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${output}/creator-menu.png` });
    record('Drawer follows creator selection, edits, avatars, restoration and listener mode');
    await control('closeMenu');
    await expect(page.getByTestId('active-profile-avatar').locator('img')).toHaveAttribute('src', /^data:image\/png/);
    await click('Edit active profile'); await click('Choose banner photo'); await loadedCrop();
    expect((await inspect()).events.filter(e => e.route.endsWith('/photo')).length).toBe(0);
    await page.screenshot({ path: `${output}/crop-preview.png` });
    const frame = await page.getByTestId('banner-crop-gesture').boundingBox();
    // Drag the portrait photo down until the red top third fills the banner.
    await page.mouse.move(frame.x + frame.width / 2, frame.y + 15); await page.mouse.down();
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height - 10, { steps: 20 }); await page.mouse.up();
    await click('Use this crop');
    await expect(page.getByText('Crop banner', { exact: true })).toHaveCount(0);
    let snapshot = await inspect();
    let uploads = snapshot.events.filter(e => e.route.endsWith('/photo'));
    expect(uploads.length).toBe(1);
    let result = await pixel(`data:image/jpeg;base64,${uploads[0].body.base64}`);
    expect(result.width).toBe(1200); expect(result.height).toBe(744);
    expect(result.rgb[0]).toBeGreaterThan(240); expect(result.rgb[1]).toBeLessThan(10); expect(result.rgb[2]).toBeLessThan(10);
    await click('Save profile');
    await expect(page.getByTestId('saved-banner')).toBeVisible();
    expect((await inspect()).account.profile.banner).toMatch(/^qa-alice/);
    record('Creator drag exports and saves actual red crop at 1200 × 744');
    await click('Edit active profile'); await click('Adjust banner crop'); await loadedCrop();
    await click('Cancel banner crop'); await click('Cancel profile edits');
    expect((await inspect()).events.filter(e => e.route.endsWith('/photo')).length).toBe(1);
    record('Existing banner can be recropped; cancel preserves saved banner');
    await click('Use listener'); await click('Edit active profile'); await click('Choose banner photo'); await loadedCrop();
    // Slider uses the real @react-native-community/slider web implementation.
    const slider = page.getByRole('slider'), sliderBox = await slider.boundingBox();
    await slider.click({ position: { x: sliderBox.width / 2, y: sliderBox.height / 2 } });
    await expect.poll(() => page.getByTestId('banner-crop-frame').locator('img').evaluate(el => el.parentElement.getBoundingClientRect().width)).toBeGreaterThan(500);
    await click('Reset crop');
    await click('Use this crop'); await click('Save profile');
    result = await pixel((await inspect()).preferences.banner);
    expect(result.width).toBe(1200); expect(result.height).toBe(Math.round(1200 * 198 / 390));
    expect(result.rgb[1]).toBeGreaterThan(240); expect(result.rgb[0]).toBeLessThan(10);
    record('Listener banner has matching aspect; zoom/reset exports centered green crop');
    // Slow picker must never import a previous account's photo into another.
    await click('Use alice'); await click('Edit active profile'); await control('configure', { holdPicker: true });
    await click('Choose banner photo'); await control('select', 'bob'); await control('finishPicker');
    expect(await page.getByText('Crop banner', { exact: true }).count()).toBe(0);
    expect((await inspect()).events.filter(e => e.route.endsWith('/photo')).length).toBe(1);
    record('Account change discards a pending photo selection');
    await control('configure', { route: '/' }); await click('Edit active profile'); await click('Choose banner photo'); await loadedCrop();
    await control('configure', { failUpload: true }); await click('Use this crop');
    await expect(page.getByText('Upload unavailable. Try again.', { exact: true })).toBeVisible();
    expect((await inspect()).account.profile.banner).toBe(null);
    await control('configure', { failUpload: false, holdUpload: true }); await click('Use this crop');
    await control('select', 'alice'); await control('finishUpload');
    expect((await inspect()).account.profile.banner).toMatch(/^qa-alice/);
    record('Upload failure is recoverable and an in-flight crop cannot change another creator');
  }
  expect(errors).toEqual([]);
} catch (error) {
  await page.screenshot({ path: `${output}/${baseline ? 'baseline' : 'ui'}-failure.png` });
  throw error;
} finally {
  writeFileSync(`${output}/${baseline ? 'baseline' : 'ui'}-results.json`, JSON.stringify({ checks, errors }, null, 2));
  await browser.close(); server.close();
}
