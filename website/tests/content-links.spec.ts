import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { renderPlayer } from '../lib/player.mjs';
import { mockPreviews } from './preview-fixture';

const token = 'b8427b3c-1e52-4a30-af3c-01b97a1c6806';
const artist = { username: 'alice', name: 'Alice', avatar: 'alice.jpg', creatorPlaylists: [{ id: 'highlights', name: 'Highlights', trackIds: ['one'] }], tracks: [{ id: 'one', title: 'Alice cover', artwork: 'one.jpg', duration: 30, likeCount: 2000 }] };
let server: Server, origin: string;
test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://local');
    if (/^\/(artist|playlist|shared)\//.test(url.pathname)) {
      res.setHeader('Content-Type', 'text/html');
      return res.end(await renderPlayer({ catalog: { playlists: [artist] }, pathname: url.pathname, search: url.search }));
    }
    if (!/^\/(player\.(js|css)|assets\/[\w./-]+)$/.test(url.pathname) || url.pathname.includes('..')) { res.writeHead(404); return res.end(); }
    try {
      res.setHeader('Content-Type', url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : 'application/octet-stream');
      res.end(await readFile(new URL(`../dist${url.pathname}`, import.meta.url)));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
test.beforeEach(async ({ page }) => {
  await mockPreviews(page);
  await page.route('**/analytics.js', route => route.abort());
  await page.route('**/api/catalog*', route => route.fulfill({ json: { playlists: [artist] } }));
  await page.route('**/rest/v1/rpc/cl_shared_playlist', route => route.fulfill({ json: { name: 'Shared favorites', owner: 'Matthew', track_ids: ['alice/one'] } }));
  await page.route('**/functions/v1/web-player/listeners', route => route.fulfill({ json: { monthlyListeners: 1, observedAt: new Date().toISOString() } }));
  await page.addInitScript(() => {
    document.addEventListener('click', event => {
      if ((event.target as Element)?.closest('a[href^="coverlane:"]')) event.preventDefault();
    }, true);
  });
});

test('every public share preserves its exact destination in the browser and native link', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  for (const path of ['/artist/alice/', '/artist/alice/?track=one', '/artist/alice/?view=songs', '/artist/alice/?playlist=highlights', '/playlist/artist/alice', `/shared/${token}`]) {
    await page.goto(origin + path);
    const canonical = `https://coverlane.app${path}`;
    const native = `coverlane://${path}`;
    const link = page.locator('.app-open-link:visible').first();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', native);
    await expect(page.locator('meta[property="al:ios:url"]')).toHaveAttribute('content', native);
    await expect(page.locator('meta[property="al:web:url"]')).toHaveAttribute('content', canonical);
    await link.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open installed app' })).toHaveAttribute('href', native);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('installation copies the exact song only after confirmation, before opening the beta', async ({ page }) => {
  const copied: string[] = [];
  await page.exposeFunction('recordCopiedLink', (value: string) => { copied.push(value); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { await (window as unknown as { recordCopiedLink: (value: string) => Promise<void> }).recordCopiedLink(text); } } });
  });
  await page.route('https://testflight.apple.com/**', async route => {
    expect(copied).toEqual(['https://coverlane.app/artist/alice/?track=one']);
    await route.fulfill({ contentType: 'text/html', body: '<h1>TestFlight fixture</h1>' });
  });
  await page.goto(origin + '/artist/alice/?track=one&igsh=tracking');
  await page.locator('.app-open-link:visible').first().click();
  expect(copied).toEqual([]);
  await page.getByRole('button', { name: 'Copy link & get the beta' }).click();
  await expect(page).toHaveURL('https://testflight.apple.com/join/dhdDe69J');
  expect(copied).toEqual(['https://coverlane.app/artist/alice/?track=one']);
});

test('clipboard rejection keeps the song visible and offers an explicit manual continuation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw Error('Permission denied'); } } }));
  await page.goto(origin + '/artist/alice/?view=songs');
  await page.locator('.app-open-link:visible').first().click();
  await page.getByRole('button', { name: 'Copy link & get the beta' }).click();
  await expect(page.getByRole('alert')).toContainText('couldn’t copy the link');
  await expect(page.getByRole('textbox', { name: 'Shared music link' })).toHaveValue('https://coverlane.app/artist/alice/?view=songs');
  await expect(page.getByRole('link', { name: 'Continue to TestFlight' })).toHaveAttribute('href', 'https://testflight.apple.com/join/dhdDe69J');
  await expect(page).toHaveURL(origin + '/artist/alice/?view=songs');
});

test('the domain association and web fallback are served without login or an unsafe redirect', async ({ request }) => {
  const association = await request.get('/.well-known/apple-app-site-association');
  expect(association.status()).toBe(200);
  expect(association.headers()['content-type']).toContain('application/json');
  expect((await association.json()).applinks.details[0].appIDs).toEqual(['JBTFJ7JD4R.com.songify.prototype']);
  const response = await request.get('/open?link=' + encodeURIComponent('https://coverlane.app/artist/alice/?track=one'), { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe('/artist/alice/?track=one');
  const unsafe = await request.get('/open?link=' + encodeURIComponent('https://evil.example/'), { maxRedirects: 0 });
  expect(unsafe.headers().location).toBe('/');
});
