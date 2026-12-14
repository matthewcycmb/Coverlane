// Actual live-page pixels in an isolated, muted browser. Fixed dimensions keep
// email previews consistent and exclude the interactive browser's blue overlay.
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { parseProfile } from '../server/domain.mjs';
import { digest, profileLink } from '../server/creator-outreach.mjs';

const username = parseProfile(process.argv[2]);
const dir = path.resolve(process.env.COVERLANE_OUTREACH_DIR || '.data/outreach', username);
const viewport = { width: 1280, height: 1000 };
await mkdir(dir, { recursive: true, mode: 0o700 });
// Use installed Chrome; no browser download, personal profile, or sign-in needed.
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await page.goto(profileLink(username), { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.artist-page h1').waitFor({ timeout: 45000 });
  const name = (await page.locator('.artist-page h1').textContent()).trim();
  if (!name || new URL(page.url()).pathname !== new URL(profileLink(username)).pathname) {
    throw new Error('Wrong artist page opened.');
  }
  // Frame the profile/song area only. Keep the site's real content and controls.
  await page.addStyleTag({ content: `
    .artist-page { position: fixed !important; inset: 0 !important; margin: 0 !important;
      width: 100vw !important; max-width: none !important; height: 100vh !important;
      overflow: auto !important; scrollbar-width: none !important;
      background: #111 !important; z-index: 2147483647 !important; }
    .artist-page::-webkit-scrollbar { display: none; }
    .artist-page .artist-hero { min-height: 260px !important; padding: 70px 32px 32px !important; }
    .artist-page .artist-avatar { width: 112px !important; height: 112px !important; }
    .artist-page .artist-hero h1 { font-size: 44px !important; }
    .artist-page .artist-body { padding: 32px !important; min-height: 100vh !important; }
  ` });
  await page.evaluate(async () => {
    document.querySelectorAll('audio,video').forEach(media => { media.muted = true; media.pause(); });
    await document.fonts.ready;
    // The banner is a CSS background, so checking only <img> misses it.
    const background = getComputedStyle(document.querySelector('.artist-hero')).backgroundImage;
    await Promise.all([...background.matchAll(/url\(["']?(.*?)["']?\)/g)].map(async ([, url]) => {
      const image = new Image(); image.src = url; await image.decode();
    }));
  });
  const captures = [];
  for (const section of ['profile', 'playlist']) {
    await page.locator('.artist-page').evaluate((artist, section) => {
      // The second view starts at the play/follow controls, like Matthew's sample.
      artist.scrollTop = section === 'profile' ? 0 : artist.querySelector('.artist-hero').offsetHeight;
    }, section);
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.artist-page img')].filter(image => {
        const rect = image.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
      });
      images.forEach(image => { image.loading = 'eager'; });
      return images.length > 0 && !!document.querySelector('.artist-page .track-row')
        && images.every(image => image.complete && image.naturalWidth > 0);
    }, undefined, { timeout: 45000 });
    await page.evaluate(async () => {
      await Promise.all([...document.querySelectorAll('.artist-page img')]
        .filter(image => image.complete && image.naturalWidth > 0).map(image => image.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const file = path.join(dir, `live-${section}-preview.png`);
    const pixels = await page.screenshot({ path: file, type: 'png', scale: 'css', animations: 'disabled' });
    await chmod(file, 0o600);
    const visibleSongs = await page.locator('.artist-page .track-row').evaluateAll(rows => rows
      .filter(row => { const r = row.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length);
    if (!visibleSongs) throw new Error('No complete song rows are visible in the preview.');
    captures.push({ section, file, bytes: pixels.length, sha256: digest(pixels), visibleSongs });
  }
  const receipt = { username, name, url: page.url(), capturedAt: new Date().toISOString(), viewport,
    renderer: 'isolated-chrome', captures };
  await writeFile(path.join(dir, 'preview-capture.json'), JSON.stringify(receipt, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ username, name, screenshots: captures.map(capture => capture.file) }));
} finally {
  await browser.close();
}
