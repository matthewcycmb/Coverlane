import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { homeHandler } from '../api/home.js';
import { artistHandler } from '../api/artist.js';
import { catalogHandler } from '../api/catalog.js';
import { mockPreviews } from './preview-fixture';

const song = { id: 'one', title: 'Alice cover', artwork: '/assets/coverlane-mark-v2.png', duration: 30, likeCount: 2000 };
const alice = { username: 'alice', name: 'Alice', avatar: song.artwork, creatorPlaylists: [], tracks: [song, { ...song, id: 'deep', title: 'Deep catalog song', likeCount: 1000 }] };
const bob = { ...alice, username: 'bob', name: 'Bob', tracks: [{ ...song, title: 'Bob cover' }] };
const full = { playlists: [alice, bob] };
const home = { view: 'home', playlists: [{ ...alice, tracks: [song] }, bob] };
let server: Server, origin: string, release: () => void, ready: Promise<void>;
let fullReads: number, homeReads: number, creatorReads: string[], removed: boolean;

test.beforeAll(async () => {
  const load = async (route: string) => {
    const params = new URL(route, 'https://test').searchParams;
    if (params.has('username')) {
      const name = params.get('username')!;
      creatorReads.push(name);
      return { scope: name, playlists: full.playlists.filter(p => p.username === name).map(p => removed && name === 'alice' ? { ...p, tracks: [] } : p) };
    }
    if (params.get('view') === 'home') { homeReads++; return home; }
    fullReads++; await ready; return full;
  };
  const homePage = homeHandler(load), creatorPage = artistHandler(load), api = catalogHandler(load);
  server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'https://test').pathname;
    if (path === '/') return homePage(req, res);
    if (path.startsWith('/artist/')) return creatorPage(req, res);
    if (path === '/api/catalog') return api(req, res);
    if (!/^\/(player\.(js|css)|assets\/[\w./-]+)$/.test(path) || path.includes('..')) { res.writeHead(404); return res.end(); }
    try {
      res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'application/octet-stream');
      res.end(await readFile(new URL(`../dist${path}`, import.meta.url)));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.beforeEach(async ({ page }) => {
  fullReads = 0; homeReads = 0; creatorReads = []; removed = false;
  ready = new Promise(resolve => { release = resolve; });
  await page.route('**/analytics.js', route => route.abort());
  await page.route('**/functions/v1/web-player/listeners', route => route.fulfill({ json: { monthlyListeners: 1, observedAt: new Date().toISOString() } }));
});
test.afterEach(() => release());
test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

test('Home plays without the full catalog; profiles and Search still include deep songs', async ({ page, isMobile }) => {
  const previews = await mockPreviews(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await expect(page.getByRole('button', { name: 'Play random song', exact: true })).toBeVisible();
  expect(fullReads).toBe(0);
  expect(homeReads).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem('coverlane-public-catalog-v1'))).toBeNull();
  await page.getByRole('button', { name: 'Play random song', exact: true }).click();
  await expect.poll(() => previews.length).toBe(1);
  await page.getByRole('link', { name: 'Discover artist alice', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play Deep catalog song', exact: true })).toBeVisible();
  expect(creatorReads).toEqual(['alice']);
  expect(fullReads).toBe(0);
  await page.getByRole('button', { name: 'Play Deep catalog song', exact: true }).click();
  await expect(page.locator('.player-bar')).toContainText('Deep catalog song');
  await page.getByRole('button', { name: 'Home', exact: true }).first().click();
  await expect(page.getByRole('link', { name: 'Discover artist bob', exact: true })).toBeVisible();
  await expect(page.locator('.player-bar')).toContainText('Deep catalog song');
  expect(homeReads).toBe(2);
  expect(fullReads).toBe(0);
  await page.getByRole('link', { name: 'Discover artist bob', exact: true }).click();
  await expect(page.locator('#main h1')).toHaveText('Bob');
  await expect(page.locator('.player-bar')).toContainText('Deep catalog song');
  if (isMobile) await page.locator('.mobile-nav').getByRole('button', { name: 'Search', exact: true }).click();
  else await page.getByRole('textbox', { name: 'Search songs and creators' }).fill('Deep catalog');
  await expect.poll(() => fullReads).toBe(1);
  release();
  if (isMobile) await page.getByRole('textbox', { name: 'Search songs and creators' }).fill('Deep catalog');
  await expect(page.getByRole('button', { name: 'Play Deep catalog song', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a fresh complete profile still stops a song that has been removed', async ({ page }) => {
  await mockPreviews(page);
  await page.goto(origin);
  await page.getByRole('link', { name: 'Discover artist alice', exact: true }).click();
  await page.getByRole('button', { name: 'Play Deep catalog song', exact: true }).click();
  await expect(page.locator('.player-bar')).toContainText('Deep catalog song');
  removed = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.player-bar').filter({ hasText: 'Deep catalog song' })).toHaveCount(0);
  expect(fullReads).toBe(0);
});
