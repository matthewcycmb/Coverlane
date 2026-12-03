import { expect, test } from '@playwright/test';

test('menu backdrop fills the screen independently of the panel and the panel sits at the bottom', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create from Home', exact: true }).click();
  const backdrop = page.getByTestId('menu-backdrop');
  await expect(backdrop).toBeVisible();
  await expect(backdrop).toHaveCSS('transform', 'none');
  const bounds = await backdrop.boundingBox();
  expect(bounds?.y).toBe(0);
  expect(bounds?.height).toBe(844);
  await expect.poll(async () => {
    const panel = await page.getByTestId('menu-panel').boundingBox();
    return Math.round((panel?.y || 0) + (panel?.height || 0));
  }).toBe(836);
  await page.getByRole('button', { name: 'Cancel menu', exact: true }).click();
  await expect(backdrop).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Create from Home', exact: true })).toBeVisible();
});

test('discovery card and seek controls fit above the mini-player for short and long titles', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start discovery', exact: true }).click();
  await expect(page.getByTestId('mini-player')).toBeVisible();
  const original = await page.getByTestId('discovery-card').boundingBox();
  for (let i = 0; i < 4; i++) {
    const card = await page.getByTestId('discovery-card').boundingBox();
    const mini = await page.getByTestId('mini-player').boundingBox();
    const slider = await page.getByRole('slider', { name: 'Discovery track position' }).boundingBox();
    expect(Math.round(card!.height)).toBe(Math.round(original!.height));
    expect(card!.y + card!.height).toBeLessThanOrEqual(mini!.y - 4);
    expect(slider!.y + slider!.height).toBeLessThan(mini!.y);
    await page.getByRole('button', { name: 'Next discovery song', exact: true }).click();
  }
});

test('listener profile is an editable persistent tab and creation remains available in Library', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('textbox', { name: 'Profile name' }).fill('Matthew');
  await page.getByRole('textbox', { name: 'Profile bio' }).fill('Guitar covers on repeat.');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.getByText('Guitar covers on repeat.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Guitar covers on repeat.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Remove creator song/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await page.getByRole('button', { name: 'Create from Library', exact: true }).click();
  await page.getByRole('button', { name: 'Playlist', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Playlist name' });
  await expect(name).toBeFocused();
  await expect.poll(() => name.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe('My playlist #1'.length);
  await name.fill('Blue hour');
  await page.getByRole('button', { name: 'Create playlist', exact: true }).dblclick();
  await expect(page.getByTestId('collection-name')).toHaveText('Blue hour');
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
  expect(errors).toEqual([]);
});

test('square Reel video follows audio seeking and leaves Now Playing metadata with the music', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/playlist/_aaibelll__');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Open now playing', exact: true }).click();
  const video = page.getByTestId('now-playing-screen').locator('video');
  await expect(video).toHaveCount(1);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.5);
  expect(await video.evaluate((el: HTMLVideoElement) => el.muted)).toBe(true);
  const box = await video.boundingBox(); expect(Math.round(box!.width)).toBe(Math.round(box!.height));
  const title = await page.getByTestId('current-track-title').innerText();
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe(title);
  await page.getByRole('button', { name: 'Pause track', exact: true }).click();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  const slider = await page.getByRole('slider', { name: 'Track position' }).boundingBox();
  await page.mouse.move(slider!.x + 10, slider!.y + slider!.height / 2); await page.mouse.down();
  await page.mouse.move(slider!.x + slider!.width * 0.4, slider!.y + slider!.height / 2); await page.mouse.up();
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Next track', exact: true }).last().click();
  await expect(page.getByTestId('current-track-title')).not.toHaveText(title);
  await page.getByRole('button', { name: 'Close player', exact: true }).click();
  await expect(page).toHaveURL(/\/playlist\/_aaibelll__$/);
  expect(errors).toEqual([]);
});

test('profile photo and banner persist beyond the picker and reload', async ({ page }) => {
  await page.goto('/profile');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  for (const button of ['Choose profile photo', 'Choose banner photo']) {
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: button, exact: true }).click();
    await (await choosing).setFiles('assets/icon.png');
    await expect(page.getByRole('button', { name: button, exact: true }).locator('img')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.getByTestId('own-profile').locator('img')).toHaveCount(2);
  await page.reload();
  await expect(page.getByTestId('own-profile').locator('img')).toHaveCount(2);
});
