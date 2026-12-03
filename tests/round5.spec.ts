import { expect, test } from '@playwright/test';

test('Home leaves its nested playlist and repeated Home taps retain the root state', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Discover artist _aaibelll__' }).click();
  await page.getByRole('button', { name: 'Open playlist', exact: true }).click();
  await expect(page).toHaveURL(/\/playlist\//);
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  const title = await page.getByTestId('discovery-title').innerText();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('discovery-title')).toHaveText(title);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('discovery-title')).toHaveText(title);
});

test('a song row always plays on one tap, and shuffle preserves the current song and playing state', async ({ page }) => {
  await page.goto('/playlist/_aaibelll__');
  const row = page.getByRole('button', { name: /^Play track / }).first();
  const title = (await row.getAttribute('aria-label'))!.replace('Play track ', '');
  await row.click();
  await expect(page.getByTestId('mini-player')).toContainText(title);
  await expect(page.getByTestId('mini-player').getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await row.click();
  await expect(page.getByTestId('mini-player').getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Shuffle playlist/ }).click();
  await expect(page.getByTestId('mini-player')).toContainText(title);
  await expect(page.getByTestId('mini-player').getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
});

test('every discovery card has identical dimensions despite different title lengths', async ({ page }) => {
  await page.route('**/api/library', async route => {
    const response = await route.fetch(); const data = await response.json();
    data.playlists = [data.playlists[0]];
    data.playlists[0].tracks = data.playlists[0].tracks.slice(0, 2).map((t: object, i: number) => ({ ...t, title: i ? 'A much longer song title that certainly requires more than one line in the discovery card' : 'Short' }));
    await route.fulfill({ response, json: data });
  });
  await page.goto('/');
  const control = page.getByRole('button', { name: 'Start discovery', exact: true });
  const first = await control.boundingBox();
  await page.getByRole('button', { name: 'Next discovery song', exact: true }).click();
  const second = await control.boundingBox();
  expect(second!.y).toBeCloseTo(first!.y, 0);
});

test('search stays active after playing a result and Cancel returns to the empty unfocused screen', async ({ page }) => {
  await page.goto('/search');
  const search = page.getByRole('textbox', { name: 'Search your music' });
  await expect(search).not.toBeFocused();
  await expect(page.getByText('Recent searches', { exact: true })).not.toBeVisible();
  await search.click();
  await expect(page.getByText('Play what you love', { exact: true })).toBeVisible();
  await search.fill('sweater');
  await page.getByRole('button', { name: /Play search result/ }).first().click();
  await expect(page.getByTestId('mini-player')).toBeVisible();
  await expect(search).not.toBeFocused();
  await expect(page.getByRole('button', { name: 'Cancel search', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(page.getByText('Recent searches', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel search', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(search).not.toBeFocused();
  await expect(page.getByText('Recent searches', { exact: true })).not.toBeVisible();
});

test('Liked Songs is pinned for new users, quick save persists once, and the preset cannot be deleted', async ({ page }) => {
  await page.goto('/library');
  const playlists = page.getByRole('button', { name: /^View playlist / });
  await expect(playlists.first()).toHaveAttribute('aria-label', 'View playlist collection:liked-songs');
  await playlists.first().click();
  await expect(page.getByTestId('collection-name')).toHaveText('Liked Songs');
  await expect(page.getByRole('button', { name: 'Rename playlist', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Personal playlist options', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Delete playlist', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel menu', exact: true }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
  await page.getByRole('button', { name: 'Open now playing', exact: true }).click();
  const title = await page.getByTestId('current-track-title').innerText();
  await page.getByRole('button', { name: 'Save current song: add to Liked Songs', exact: true }).click();
  await expect(page.getByText('Saved in', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Save in Liked Songs', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Save playlist selections', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save current song: saved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save current song: saved', exact: true }).click();
  await page.getByRole('button', { name: 'Save playlist selections', exact: true }).click();
  await expect(page.getByText('Saved in', { exact: true })).not.toBeVisible();
  await page.goto('/collection/liked-songs');
  await expect(page.getByRole('button', { name: /^Play saved song / })).toHaveCount(1);
  await expect(page.getByRole('button', { name: `Play saved song ${title}`, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Play saved song / })).toHaveCount(1);
  await page.getByRole('button', { name: /^Save .* to another playlist$/ }).click();
  await page.getByRole('checkbox', { name: 'Save in Liked Songs', exact: true }).click();
  await page.getByRole('button', { name: 'Save playlist selections', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Play saved song / })).toHaveCount(0);
  await expect(page.getByTestId('collection-name')).toHaveText('Liked Songs');
});

test('existing personal playlists survive adding the pinned preset', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('legacy-seeded')) return;
    localStorage.setItem('legacy-seeded', '1');
    localStorage.setItem('songify.collections.v1', JSON.stringify({ listenerId: 'legacy-listener', follows: ['_aaibelll__'], playlists: [{ id: 'legacy', name: 'My old playlist', tracks: [], createdAt: '2026-11-28', updatedAt: '2026-11-28' }] }));
  });
  await page.goto('/library');
  const playlists = page.getByRole('button', { name: /^View playlist / });
  await expect(playlists.first()).toHaveAttribute('aria-label', 'View playlist collection:liked-songs');
  await expect(page.getByText('My old playlist', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Liked Songs', { exact: true })).toHaveCount(1);
  await expect(page.getByText('My old playlist', { exact: true })).toBeVisible();
});

test('playlist Find reveals a top search field and one tap plays its filtered result', async ({ page }) => {
  await page.goto('/playlist/_aaibelll__');
  await expect(page.getByRole('textbox', { name: 'Find a track' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByRole('textbox', { name: 'Find a track' }).fill('sweater');
  const row = page.getByRole('button', { name: /^Play track / }).first();
  const title = (await row.getAttribute('aria-label'))!.slice(11);
  await row.click();
  await expect(page.getByTestId('mini-player')).toContainText(title);
  await expect(page.getByTestId('mini-player').getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
});

test('a metadata refresh during a song change clears the outgoing mini-player title', async ({ page }) => {
  let requests = 0;
  let releaseRefresh!: () => void;
  let refreshReady!: () => void;
  const release = new Promise<void>(resolve => { releaseRefresh = resolve; });
  const ready = new Promise<void>(resolve => { refreshReady = resolve; });
  await page.route('**/api/library', async route => {
    const response = await route.fetch();
    const data = await response.json();
    if (++requests > 1) {
      refreshReady();
      await release;
      data.playlists[0].name = 'Updated artist name';
    }
    await route.fulfill({ response, json: data });
  });
  await page.goto('/playlist/_aaibelll__');
  const rows = page.getByRole('button', { name: /^Play track / });
  const oldTitle = (await rows.first().getAttribute('aria-label'))!.replace('Play track ', '');
  const nextTitle = (await rows.nth(1).getAttribute('aria-label'))!.replace('Play track ', '');
  await rows.first().click();
  const mini = page.getByTestId('mini-player');
  await expect(mini).toContainText(oldTitle);
  await ready;
  await mini.getByRole('button', { name: 'Next track', exact: true }).click();
  await expect(mini).toContainText(nextTitle);
  releaseRefresh();
  await expect(mini).toContainText('Updated artist name');
  await expect(mini.getByText(oldTitle, { exact: true })).toHaveCount(0);
});
