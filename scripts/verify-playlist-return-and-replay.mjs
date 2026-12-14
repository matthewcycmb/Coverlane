// Rendered app checks with local account/media fixtures; no cloud writes.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium, expect } from '@playwright/test';
import themeBackend from './fixtures/theme-backend.cjs';

const output = resolve('.data/dec4-playlist-fixes');
const web = resolve(process.env.COVERLANE_TEST_EXPORT || `${output}/web`);
const { supabaseUrl } = JSON.parse(readFileSync('src/lib/auth-config.json'));
const assets = JSON.parse(readFileSync('prototypes/coverlane-onboarding.html', 'utf8').match(/<script id="prototype-assets"[^>]*>([\s\S]*?)<\/script>/)[1]);
const fixture = themeBackend(assets);
const account = fixture.accounts[0];
const stamp = new Date().toISOString();
account.progress.completed_at = stamp;
account.progress.step = 'complete';
account.playlists = [{ id: 'retention-playlist', name: 'Retention playlist', track_ids: account.progress.playlist_draft.tracks, created_at: stamp }];
account.progress.first_playlist_id = account.playlists[0].id;
const checks = [], faults = [];
const pass = message => { checks.push(message); console.log('PASS', message); };
// Real four-second PCM media: the browser clock and ended event are not mocked.
const samples = 22050 * 4, wave = Buffer.alloc(44 + samples * 2);
wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8);
wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
wave.writeUInt32LE(22050, 24); wave.writeUInt32LE(44100, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34);
wave.write('data', 36); wave.writeUInt32LE(samples * 2, 40);
const server = createServer((req, res) => {
  let file = resolve(web, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(web + '/') || !existsSync(file) || !extname(file)) file = web + '/index.html';
  const type = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf' }[extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type }); res.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser, page;
mkdirSync(output, { recursive: true });
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === base || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.origin !== supabaseUrl) { faults.push(`External request ${url.origin}${url.pathname}`); return route.abort(); }
    if (/\/media\/silent-\d\.wav$/.test(url.pathname)) return route.fulfill({ status: 200, contentType: 'audio/wav', body: wave });
    if (url.pathname.endsWith('/api/listens')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    if (/\/media\/[^/]+\.jpg$/.test(url.pathname)) {
      const artwork = fixture.respond(supabaseUrl + '/api/library').body.artwork.urls[decodeURIComponent(url.pathname.split('/').at(-1))];
      const match = artwork?.match(/^data:([^;]+);base64,(.+)$/);
      if (match) return route.fulfill({ status: 200, contentType: match[1], body: Buffer.from(match[2], 'base64') });
    }
    const response = fixture.respond(req.url(), req.method(), req.headers(), req.postData() || '');
    if (url.pathname.endsWith('/api/library')) response.body.playlists.forEach((p, i) => {
      p.tracks[0].audio = `silent-${i}.wav`; p.tracks[0].duration = 4; p.tracks[0].title = `Queue song ${i + 1}`;
    });
    return route.fulfill({ status: response.status, contentType: 'application/json', body: response.status === 204 ? '' : JSON.stringify(response.body) });
  });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => faults.push(error.message));
  await page.goto(base + '/onboarding/login');
  await page.getByLabel('Email address').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await page.getByRole('button', { name: 'View playlist collection:retention-playlist', exact: true }).click();
  await expect(page.getByTestId('collection-name')).toHaveText('Retention playlist');
  const playlistPath = new URL(page.url()).pathname;
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(page.getByTestId('home-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Your Library', exact: true }).click();
    await expect(page.getByTestId('collection-name')).toBeVisible();
    // The old bug popped the saved stack on the next frame, after it appeared.
    await page.waitForTimeout(700);
    expect(new URL(page.url()).pathname).toBe(playlistPath);
    await expect(page.getByTestId('collection-name')).toHaveText('Retention playlist');
  }
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await page.waitForTimeout(700);
  await expect(page.getByTestId('collection-name')).toBeVisible();
  await page.screenshot({ path: `${output}/retained-playlist.png` });
  pass('Library preserves the open playlist across tab changes and reselection');
  await page.getByRole('button', { name: 'Play saved song Queue song 3', exact: true }).click();
  const mini = page.getByTestId('mini-player');
  await expect(mini.getByRole('button', { name: 'Next track', exact: true })).toBeEnabled();
  await mini.getByRole('button', { name: 'Open now playing', exact: true }).click();
  await expect(page.getByTestId('current-track-title')).toHaveText('Queue song 3');
  await expect(page.getByRole('button', { name: 'Play track', exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('elapsed-time')).toHaveText('0:04');
  await expect(page.getByTestId('now-playing-screen').getByRole('button', { name: 'Next track', exact: true })).toBeEnabled();
  await page.screenshot({ path: `${output}/finished-last-song.png` });
  pass('Last song finishes with a stable end time and an enabled Next control');
  await page.getByRole('button', { name: 'Play track', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause track', exact: true })).toBeVisible();
  await expect(page.getByTestId('elapsed-time')).toHaveText('0:01');
  await page.getByRole('button', { name: 'Pause track', exact: true }).click();
  await expect(page.getByTestId('current-track-title')).toHaveText('Queue song 3');
  pass('Play restarts the completed song and the real playback clock advances');
  await page.getByTestId('now-playing-screen').getByRole('button', { name: 'Next track', exact: true }).click();
  await expect(page.getByTestId('current-track-title')).toHaveText('Queue song 1');
  await expect(page.getByRole('button', { name: 'Play track', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Repeat: none. Change repeat mode', exact: true })).toBeVisible();
  await page.screenshot({ path: `${output}/wrapped-first-song.png` });
  pass('Next wraps to the original first song, preserving pause and Repeat Off');
  expect(faults).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
  pass('No JavaScript errors or unexpected backend calls');
} catch (error) {
  if (page) { await page.screenshot({ path: `${output}/ui-failure.png` }); writeFileSync(`${output}/ui-failure.txt`, await page.locator('body').innerText()); }
  throw error;
} finally {
  writeFileSync(`${output}/ui-verification.json`, JSON.stringify({ checks, faults, unhandledFixtureRequests: fixture.unexpected }, null, 2));
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
