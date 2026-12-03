import { expect, test, type Page } from '@playwright/test';
import type { Library, Playlist } from '../src/lib/types';

const artist: Playlist = { username: 'priority-artist', name: 'Priority Artist', avatar: 'priority-avatar.jpg', banner: 'priority-banner.jpg', createdAt: '', updatedAt: '2026-12-02', tracks: Array.from({ length: 80 }, (_, i) => ({ id: `priority-${i}`, title: `Priority song ${i}`, caption: '', duration: 60, sourceUrl: '', publishedAt: null, likeCount: 20000 - i, audio: `priority-${i}.m4a`, artwork: `priority-${i}.jpg`, bytes: 1 })) };
const files = [artist.avatar!, artist.banner!, ...artist.tracks.map(t => t.artwork!)];
const catalog: Library = { playlists: [artist], jobs: [], artwork: { expiresAt: Date.now() + 300000, urls: Object.fromEntries(files.map(file => [file, `https://artwork.example/${file}`])) } };

async function signedIn(page: Page) {
  const user = { id: '00000000-0000-4000-8000-000000000099', email: 'artwork-test@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
  const progress = { birthday: '2000-01-01', artists: [], sounds: [], step: 'complete', completed_at: '2026-12-02T00:00:00Z' };
  await page.addInitScript(({ user, progress }) => {
    localStorage.setItem('coverlane.auth.v1', JSON.stringify({ access_token: 'fixture-token', refresh_token: 'fixture-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user }));
    localStorage.setItem(`coverlane.onboarding.${user.id}`, JSON.stringify(progress));
  }, { user, progress });
  await page.route('https://*.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname;
    const json = path.includes('/auth/') ? { user } : path.endsWith('/cl_onboarding') ? progress : path.endsWith('/cl_profiles') ? { display_name: 'Artwork QA', bio: '' } : path.endsWith('/cl_taste') ? null : path.endsWith('/cl_listener_library') ? { likes: [], follows: [], playlists: [] } : [];
    return route.fulfill({ json });
  });
  await page.route('**/api/library', route => route.fulfill({ json: catalog }));
  await page.route('**/api/playback/**', route => route.fulfill({ json: { expiresAt: 0, urls: {} } }));
  // No real account changes, media playback, or production calls in these tests.
  await page.route('**/media/**', route => route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
}

test.beforeEach(async ({ page }) => { await signedIn(page); });

test('cold profile starts the banner and first covers without flooding the connection', async ({ page }) => {
  const started: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://artwork.example/**', async route => { started.push(new URL(route.request().url()).pathname.slice(1)); await pending; await route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }).catch(() => {}); });
  await page.goto('/artist/priority-artist');
  await expect(page.getByText('@priority-artist', { exact: true })).toBeVisible();
  try {
    await expect.poll(() => started.length).toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(400);
    expect(started.length, 'Only a bounded first batch may compete for cold bandwidth').toBeLessThanOrEqual(4);
    expect(started).toContain('priority-banner.jpg');
    expect(started).not.toContain('priority-9.jpg');
    console.log('COLD_PROFILE_FIRST_BATCH', JSON.stringify(started));
  } finally { release(); }
  await expect.poll(() => page.locator('img[src*="priority-banner.jpg"]').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await page.getByTestId('artist-tracks').evaluate(el => { el.scrollTop = 1000; el.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => started.includes('priority-9.jpg')).toBe(true);
});

test('each ready image is displayed while other covers are still pending', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://artwork.example/**', async route => {
    if (!route.request().url().includes('priority-banner')) await pending;
    await route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }).catch(() => {});
  });
  await page.goto('/artist/priority-artist');
  try {
    await expect.poll(() => page.locator('img[src*="priority-banner.jpg"]').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await expect(page.getByRole('button', { name: 'Open playlist', exact: true })).toBeEnabled();
  } finally { release(); }
});

test('leaving busy search results gives the new profile banner the next request', async ({ page }) => {
  const started: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://artwork.example/**', async route => {
    const file = new URL(route.request().url()).pathname.slice(1); started.push(file);
    if (file !== 'priority-banner.jpg' && file !== 'priority-avatar.jpg') await pending;
    await route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }).catch(() => {});
  });
  await page.goto('/search');
  await page.getByRole('textbox', { name: 'Search your music' }).fill('Priority');
  try {
    await expect(page.getByRole('button', { name: 'View artist priority-artist', exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    expect(started.length, 'Search must not request all 80 song images').toBeLessThanOrEqual(6);
    console.log('SEARCH_FIRST_BATCH', JSON.stringify(started));
    await page.getByRole('button', { name: 'View artist priority-artist', exact: true }).click();
    await expect.poll(() => page.locator('img[src*="priority-banner.jpg"]').first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  } finally { release(); }
});

test('rejected prepared links recover independently and release the queue', async ({ page }) => {
  const fallback: string[] = [];
  const downloaded: string[] = [];
  await page.route('**/media/**', route => { fallback.push(new URL(route.request().url()).pathname); return route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }); });
  await page.route('https://artwork.example/**', route => {
    const file = new URL(route.request().url()).pathname.slice(1); downloaded.push(file);
    return file === 'priority-banner.jpg' || file === 'priority-0.jpg' ? route.fulfill({ status: 403, body: 'Expired signature' }) : route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' });
  });
  await page.goto('/artist/priority-artist');
  await expect.poll(() => page.locator('img[src*="/media/priority-banner.jpg"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect.poll(() => fallback.some(url => url.endsWith('/priority-0.jpg'))).toBe(true);
  await expect.poll(() => downloaded.includes('priority-9.jpg')).toBe(true);
});

test('expired catalog links go directly to the media fallback on a first visit', async ({ page }) => {
  const expired: string[] = [];
  await page.route('**/api/library', route => route.fulfill({ json: { ...catalog, artwork: { ...catalog.artwork, expiresAt: 1 } } }));
  await page.route('https://artwork.example/**', route => { expired.push(route.request().url()); return route.fulfill({ status: 403 }); });
  await page.goto('/artist/priority-artist');
  await expect.poll(() => page.locator('img[src*="/media/priority-banner.jpg"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(expired).toEqual([]);
});

test('refreshing signed URLs does not blank or restart artwork already on screen', async ({ page }) => {
  let revision = 1, catalogs = 0;
  const downloaded: string[] = [];
  await page.route('**/api/library', route => {
    catalogs++;
    return route.fulfill({ json: { ...catalog, artwork: { expiresAt: Date.now() + 300000, urls: Object.fromEntries(files.map(file => [file, `https://artwork.example/${file}?revision=${revision}`])) } } });
  });
  await page.route('https://artwork.example/**', route => { downloaded.push(route.request().url()); return route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }); });
  await page.goto('/artist/priority-artist');
  const banner = page.locator('img[src*="priority-banner.jpg"]');
  await expect.poll(() => banner.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const before = await banner.getAttribute('src');
  const previousCatalogs = catalogs;
  revision++;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => catalogs).toBeGreaterThan(previousCatalogs);
  await page.waitForTimeout(250);
  expect(await banner.getAttribute('src')).toBe(before);
  expect(downloaded.filter(url => url.includes('priority-banner.jpg'))).toHaveLength(1);
});

test('failed artwork can retry after leaving and returning without blocking other covers', async ({ page }) => {
  let broken = true, bannerAttempts = 0;
  await page.route('https://artwork.example/**', route => {
    const banner = route.request().url().includes('priority-banner.jpg');
    if (banner) bannerAttempts++;
    return banner && broken ? route.fulfill({ status: 503 }) : route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' });
  });
  await page.route('**/media/**', route => broken && route.request().url().includes('priority-banner.jpg') ? route.fulfill({ status: 503 }) : route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }));
  await page.goto('/artist/priority-artist');
  await expect.poll(() => page.locator('img[src*="priority-9.jpg"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(bannerAttempts).toBe(1);
  await page.getByRole('button', { name: 'Open playlist', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Back to creator', exact: true })).toBeVisible();
  broken = false;
  await page.getByRole('button', { name: 'Back to creator', exact: true }).click();
  await expect.poll(() => page.locator('img[src*="priority-banner.jpg"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(bannerAttempts).toBe(2);
});

test('Search keeps its empty-state layout and lets results change while images are pending', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://artwork.example/**', async route => { await pending; await route.fulfill({ path: 'assets/icon.png', contentType: 'image/png' }).catch(() => {}); });
  await page.goto('/search');
  const input = page.getByRole('textbox', { name: 'Search your music' });
  await input.click();
  await expect(page.getByText('Play what you love', { exact: true })).toBeVisible();
  const message = await page.getByText('Play what you love', { exact: true }).boundingBox();
  expect(message!.y).toBeGreaterThan(220);
  try {
    await input.fill('Priority');
    await expect(page.getByRole('button', { name: 'Play search result Priority song 0', exact: true })).toBeVisible();
    await input.fill('Priority song 79');
    await expect(page.getByRole('button', { name: 'Play search result Priority song 79', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play search result Priority song 0', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel search', exact: true }).click();
    await expect(page.getByText('Play what you love', { exact: true })).toHaveCount(0);
  } finally { release(); }
});
