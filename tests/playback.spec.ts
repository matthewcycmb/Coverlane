import { expect, test } from '@playwright/test';

// Integration test against a running app and an already imported local playlist.
// It exercises real audio files; it never makes Instagram requests.
test('real playlist audio plays, pauses, seeks, skips, and advances automatically', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/playlist/_aaibelll__');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Open now playing' }).click();
  await expect(page.getByRole('button', { name: 'Pause track', exact: true })).toBeVisible();
  await expect(page.getByTestId('elapsed-time')).not.toHaveText('0:00', { timeout: 15000 });
  const firstTitle = await page.getByTestId('current-track-title').innerText();
  await page.getByRole('button', { name: 'Pause track', exact: true }).click();
  const paused = await page.getByTestId('elapsed-time').innerText();
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('elapsed-time')).toHaveText(paused);
  await page.getByRole('button', { name: 'Play track', exact: true }).click();
  await page.getByTestId('now-playing-screen').getByRole('button', { name: 'Next track', exact: true }).click();
  await expect(page.getByTestId('current-track-title')).not.toHaveText(firstTitle!);
  const secondTitle = await page.getByTestId('current-track-title').innerText();
  const slider = page.getByRole('slider', { name: 'Track position' });
  // The cross-platform native slider uses drag gestures rather than HTML range keys.
  const bounds = await slider.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width - 14, bounds!.y + bounds!.height / 2);
  await page.mouse.up();
  await expect(page.getByTestId('current-track-title')).not.toHaveText(secondTitle, { timeout: 12000 });
  await page.getByRole('button', { name: 'Show queue' }).click();
  await expect(page.getByText('Up next', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/queue.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('listener app cannot open an import form', async ({ page }) => {
  await page.goto('/import');
  await expect(page.getByRole('textbox', { name: 'Instagram profile URL' })).toHaveCount(0);
  await expect(page.getByText('Creator catalog', { exact: true })).toBeVisible();
});
