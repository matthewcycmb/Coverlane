import { test, expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const start = (page: Page, screen = 'welcome') => page.goto(`/coverlane-onboarding.html?screen=${screen}`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      this.volume = 0;
      return play.call(this);
    };
  });
});

test('complete sign-up, validate fields, preserve back navigation, create the first playlist', async ({ page }) => {
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4178')) externalRequests.push(request.url());
  });
  await start(page);
  await page.getByRole('button', { name: 'Sign up free' }).click();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await page.getByLabel('What’s your email?').fill('not-an-email');
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await page.getByLabel('What’s your email?').fill('listener@example.com');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Create a password', { exact: true }).fill('short');
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await page.getByLabel('Create a password', { exact: true }).fill('prototype-12345');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.locator('#password')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('What’s your email?')).toHaveValue('listener@example.com');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('#password')).toHaveValue('prototype-12345');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: /Select your date of birth/ }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: /December 1, 2000/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: /Select your gender/ }).click();
  await page.getByRole('listbox', { name: 'Gender' }).press('End');
  await expect(page.getByRole('option', { name: 'Prefer not to say' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => page.getByRole('listbox', { name: 'Gender' }).evaluate(el => Math.round(el.scrollTop))).toBe(114);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('What’s your name?').fill('Alex');
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Choose covers' })).toBeDisabled();
  await page.getByRole('searchbox').fill('Christian');
  await expect(page.locator('.artist')).toHaveCount(1);
  await page.getByRole('button', { name: 'Christian Little', exact: true }).click();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await page.getByRole('button', { name: 'Harrison Saltzman', exact: true }).click();
  await page.getByRole('button', { name: 'Zach Loizou', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Choose covers' })).toBeEnabled();
  await page.getByRole('button', { name: 'Choose covers' }).click();
  await expect(page.getByRole('heading', { name: 'Now choose your favorite covers.' })).toBeVisible();
  await page.getByRole('button', { name: 'Acoustic', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByLabel('Playlist name')).toHaveValue('Playlist 1');
  await expect(page.getByLabel('Playlist name')).toBeFocused();
  expect(await page.getByLabel('Playlist name').evaluate(el => {
    const input = el as HTMLInputElement;
    return input.selectionStart === 0 && input.selectionEnd === input.value.length;
  })).toBe(true);
  await page.getByLabel('Playlist name').fill('Late night covers');
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.locator('.playlist-song').first()).toContainText('Christian Little');
  for (let i = 0; i < 3; i++) await page.locator('[data-playlist-song]').nth(i).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Congratulations! Your playlist is Ready' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Late night covers', exact: true })).toContainText('3 songs');
  await expect(page.getByRole('heading', { name: 'To get you started' })).toBeVisible();
  await expect(page.locator('.home-artists button')).toHaveCount(3);
  await expect(page.locator('.home-artists')).toContainText('Christian Little');
  await expect(page.locator('.home-artists')).toContainText('Harrison Saltzman');
  await expect(page.locator('.home')).toContainText('Acoustic');
  await expect(page.locator('#preview-audio')).toHaveJSProperty('paused', true);
  await expect(page.locator('#preview-audio')).toHaveJSProperty('muted', true);
  await page.screenshot({ path: '.data/previews/onboarding/home-mobile.png' });
  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
});

test('birth date rejects an under-13 date and allows correction', async ({ page }) => {
  await start(page, 'birthday');
  await page.getByRole('button', { name: /Select your date of birth/ }).click();
  await page.getByRole('listbox', { name: 'Year' }).press('End');
  const year = new Date().getFullYear();
  await expect.poll(() => page.getByRole('listbox', { name: 'Year' }).evaluate(el => Math.round(el.scrollTop))).toBe((year - 1900) * 38);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('at least 13');
  await page.locator('[data-picker]').click();
  await page.getByRole('listbox', { name: 'Year' }).press('Home');
  await expect.poll(() => page.getByRole('listbox', { name: 'Year' }).evaluate(el => Math.round(el.scrollTop))).toBe(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What’s your gender?' })).toBeVisible();
});

test('social and notification prompts are explicit demos, dismissible and keyboard accessible', async ({ page }) => {
  await start(page);
  for (const provider of ['Google', 'Apple']) {
    await page.getByRole('button', { name: `Continue with ${provider}`, exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('No account is connected or created');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).click();
  await page.getByRole('button', { name: 'Continue as a demo listener' }).click();
  await page.getByRole('button', { name: 'Turn on notifications' }).click();
  await expect(page.getByRole('dialog')).toContainText('prototype preview');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Don’t Allow', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Allow', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Don’t Allow', exact: true }).click();
  await expect(page.locator('.artist')).toHaveCount(15);
});

test('selection stays consistent through search, deselection and empty results', async ({ page }) => {
  await start(page, 'artists');
  await page.getByRole('button', { name: 'Christian Little', exact: true }).click();
  await page.getByRole('searchbox').fill('something-that-does-not-exist');
  await expect(page.locator('.empty-search')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('button', { name: 'Christian Little', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Harrison Saltzman', exact: true }).click();
  await page.getByRole('button', { name: 'Zach Loizou', exact: true }).click();
  await page.getByRole('button', { name: 'Christian Little', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Choose covers' })).toBeDisabled();
  await page.getByRole('button', { name: 'Christian Little', exact: true }).click();
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search artists' })).toBeVisible();
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByLabel('Playlist name')).toHaveValue('Playlist 1');
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.locator('[data-playlist-song]').nth(i).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Playlist 1', exact: true })).toContainText('3 songs');
  await expect(page.getByRole('heading', { name: 'To get you started' })).toBeVisible();
});

test('playlist has separate create, name and song pages, requires three songs, and preserves edits on back', async ({ page }) => {
  await start(page, 'playlist');
  await expect(page.locator('.playlist-welcome')).toBeVisible();
  await expect(page.getByLabel('Playlist name')).toHaveCount(0);
  await expect(page.locator('.playlist-song')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByLabel('Playlist name')).toHaveValue('Playlist 1');
  await expect(page.locator('.playlist-song')).toHaveCount(0);
  await page.getByLabel('Playlist name').fill('   ');
  await expect(page.getByRole('button', { name: 'Create playlist', exact: true })).toBeDisabled();
  await page.getByLabel('Playlist name').fill('Night & day');
  await page.getByLabel('Playlist name').press('Enter');
  await expect(page.getByLabel('Playlist name')).toHaveCount(0);
  await expect(page.locator('.topbar-title')).toHaveText('Night & day');
  const create = page.getByRole('button', { name: 'Continue', exact: true });
  const songs = page.locator('[data-playlist-song]');
  await expect(create).toBeDisabled();
  await expect(page.locator('#playlist-progress-label')).toHaveText('0 of 3 songs added');
  await songs.nth(0).focus();
  await page.keyboard.press('Space');
  await expect(songs.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(songs.nth(0)).toBeFocused();
  await songs.nth(1).click();
  await expect(create).toBeDisabled();
  await songs.nth(2).click();
  await expect(create).toBeEnabled();
  await songs.nth(2).click();
  await expect(create).toBeDisabled();
  await songs.nth(3).click();
  const selectedTitles = await page.locator('.playlist-song:has([data-playlist-song][aria-pressed=true]) b').allTextContents();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('Playlist name')).toHaveValue('Night & day');
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.locator('[data-playlist-song][aria-pressed=true]')).toHaveCount(3);
  await create.click();
  await page.getByRole('button', { name: 'View playlist', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Night & day', exact: true })).toBeVisible();
  await expect(page.locator('.playlist-detail .song-row b')).toHaveText(selectedTitles);
  await page.locator('.playlist-detail .song-row').nth(1).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#mini-title')).toHaveText(selectedTitles[1]);
  await page.getByRole('button', { name: 'Open Night & day', exact: true }).click();
  await expect(page.locator('.playlist-detail .song-row')).toHaveCount(3);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.locator('.playlist-detail .song-row b')).toHaveText(selectedTitles);
  await expect(page.locator('#preview-audio')).toHaveJSProperty('paused', true);
  await expect(page.locator('#preview-audio')).toHaveJSProperty('muted', true);
  await page.reload();
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.getByLabel('Playlist name')).toHaveValue('Playlist 1');
  await page.getByRole('button', { name: 'Create playlist', exact: true }).click();
  await expect(page.locator('[data-playlist-song][aria-pressed=true]')).toHaveCount(0);
  await expect(create).toBeDisabled();
});

test('portable file loads offline with embedded images and muted audio previews', async ({ page, context }) => {
  await context.setOffline(true);
  await page.goto(pathToFileURL(path.resolve('prototypes/coverlane-onboarding.html')).href + '?screen=artists');
  await expect(page.locator('.artist')).toHaveCount(15);
  await expect.poll(() => page.locator('.artist img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.goto(pathToFileURL(path.resolve('prototypes/coverlane-onboarding.html')).href + '?screen=playlist-songs');
  await expect(page.locator('.playlist-song')).toHaveCount(15);
  await expect.poll(() => page.locator('.playlist-song img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect(page.locator('#preview-audio')).toHaveJSProperty('paused', true);
  await expect(page.locator('#preview-audio')).toHaveJSProperty('muted', true);
  await page.locator('[data-preview-song]').first().click();
  await expect.poll(() => page.locator('#preview-audio').evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0.1);
  await expect(page.locator('[data-playlist-song][aria-pressed=true]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#preview-audio')).toHaveJSProperty('paused', true);
});

test('song rows preview real audio; only plus buttons add songs and leaving stops playback', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await start(page, 'playlist-songs');
  const audio = page.locator('#preview-audio');
  const previews = page.locator('[data-preview-song]');
  const additions = page.locator('[data-playlist-song]');
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('muted', true);
  await previews.nth(0).click();
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0.2);
  await expect(previews.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-playlist-song][aria-pressed=true]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  const firstId = await previews.nth(0).getAttribute('data-preview-song');
  await additions.nth(1).click();
  await expect(additions.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(audio).toHaveAttribute('data-preview-id', firstId!);
  await expect(audio).toHaveJSProperty('paused', false);
  await previews.nth(1).click();
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0.1);
  await expect(previews.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await expect(previews.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-playlist-song][aria-pressed=true]')).toHaveCount(1);
  await previews.nth(1).click();
  await expect(audio).toHaveJSProperty('paused', true);
  await previews.nth(2).click();
  await previews.nth(3).click();
  await expect(audio).toHaveAttribute('data-preview-id', (await previews.nth(3).getAttribute('data-preview-song'))!);
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0.1);
  await expect(audio).toHaveJSProperty('error', null);
  await expect(audio).toHaveJSProperty('muted', true);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(audio).toHaveJSProperty('paused', true);
  expect(await audio.evaluate(el => el.hasAttribute('src'))).toBe(false);
  expect(errors).toEqual([]);
});

test('Great picks animation separates songs from the Congratulations page with Done', async ({ page }) => {
  await start(page, 'playlist-songs');
  for (let i = 0; i < 3; i++) await page.locator('[data-playlist-song]').nth(i).click();
  await page.locator('#screen').evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 50));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.locator('#screen').evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
  await expect(page.getByRole('heading', { name: 'Great picks!', exact: true })).toBeVisible();
  await expect(page.locator('.picked-stack img')).toHaveCount(3);
  await expect(page.locator('.loading-dots i')).toHaveCount(3);
  expect(await page.locator('.loading-dots i').first().evaluate(el => getComputedStyle(el).animationName)).toBe('pulse');
  await page.screenshot({ path: '.data/previews/onboarding/loading-mobile.png' });
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
  await page.clock.runFor(2200);
  await expect(page.getByRole('heading', { name: 'Congratulations! Your playlist is Ready', exact: true })).toBeVisible();
  await expect(page.getByText(/Pick a few favorites/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create playlist', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'To get you started' })).toBeVisible();
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 1440, height: 603 }]) {
  test(`screens fit ${viewport.width} × ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const screen of ['welcome', 'email', 'name', 'notifications', 'artists', 'styles', 'playlist', 'playlist-name', 'playlist-songs', 'ready', 'home']) {
      await start(page, screen);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const device = await page.locator('.device').boundingBox();
      expect(device!.y + device!.height).toBeLessThanOrEqual(viewport.height + 1);
      if (screen === 'welcome') await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeInViewport();
      if (screen === 'artists') await expect(page.getByRole('button', { name: 'Choose covers' })).toBeInViewport();
      if (screen === 'playlist') await expect(page.getByRole('button', { name: 'Create playlist', exact: true })).toBeInViewport();
      if (screen === 'playlist-name') await expect(page.getByRole('button', { name: 'Create playlist', exact: true })).toBeInViewport();
      if (screen === 'playlist-songs') {
        await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeInViewport();
        await page.locator('[data-playlist-song]').last().click();
        await expect(page.locator('[data-playlist-song]').last()).toHaveAttribute('aria-pressed', 'true');
        await page.locator('.playlist-scroll').evaluate(el => el.scrollTo(0, 0));
      }
      await expect.poll(() => page.locator('#screen img').evaluateAll(images => images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
      if (viewport.width === 390 && ['welcome', 'email', 'name', 'artists', 'styles', 'playlist', 'playlist-name', 'playlist-songs', 'ready'].includes(screen)) {
        await page.locator('#screen').evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
        await page.screenshot({ path: `.data/previews/onboarding/${screen}-mobile.png` });
      }
    }
  });
}
