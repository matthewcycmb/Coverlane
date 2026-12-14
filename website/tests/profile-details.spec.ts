import { test, expect, type Page } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";

const biography = "niche Michigan drummer\nContact: txzeyou@gmail.com / DM\n\nNew covers every week.\nThanks for listening.";
const artist = { username: "bio_fixture", name: "Profile details", avatar: "/assets/coverlane-mark-v2.png", biography,
  followers: "46.7K", monthlyListeners: 1, creatorPlaylists: [{ id: "curated", name: "Acoustic covers", trackIds: ["2", "1"] }],
  tracks: [1, 2].map(n => ({ id: String(n), title: `Cover ${n}`, duration: 30, likeCount: 2000 - n, artwork: "/assets/coverlane-mark-v2.png" })),
};
const catalog = { playlists: [artist, { ...artist, username: "four_stats", tiktokFollowers: 116600 }] };
async function fixture(page: Page, baseURL: string) {
  await page.route(`${baseURL}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }) });
    return route.continue();
  });
}
test.beforeEach(async ({ page, baseURL }) => fixture(page, baseURL!));

test("round controls stay circular in every creator playlist and mix", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Native playlist controls are mobile only");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/artist/bio_fixture/?view=songs", "/artist/bio_fixture/?playlist=curated", "/playlist/artist/bio_fixture", "/mix/artist%3Abio_fixture"]) {
      await page.goto(path);
      await expect(page.locator(".seo-shell")).toHaveCount(0);
      const buttons = page.locator("main .profile-round, .creator-playlist-actions .play-circle");
      expect(await buttons.count()).toBeGreaterThan(0);
      for (const button of await buttons.all()) {
        const box = (await button.boundingBox())!;
        expect(Math.abs(box.width - box.height), `${path}: ${await button.getAttribute("aria-label")}`).toBeLessThan(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test("three and four profile statistics have equal gaps between their content", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile artist statistics");
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    for (const username of ["bio_fixture", "four_stats"]) {
      await page.goto(`/artist/${username}/`);
      await expect(page.locator(".seo-shell")).toHaveCount(0);
      const boxes = await page.locator(".profile-stats > div").evaluateAll(groups => groups.map(group => {
        const bounds = [...group.children].map(el => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect(); });
        return { left: Math.min(...bounds.map(b => b.left)), right: Math.max(...bounds.map(b => b.right)), top: group.getBoundingClientRect().top };
      }));
      const gaps = boxes.slice(1).map((box, i) => box.left - boxes[i].right);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1.5);
      expect(new Set(boxes.map(b => Math.round(b.top))).size).toBe(1);
      expect(Math.max(...boxes.map(b => b.right))).toBeLessThanOrEqual(width - 15);
    }
  }
});

async function expectBioLines(page: Page, selector: string) {
  const element = page.locator(selector);
  await expect(element).toHaveText(biography);
  const lines = await element.evaluate(el => {
    const text = el.firstChild!, value = text.textContent!;
    return { bottom: el.getBoundingClientRect().bottom, lineHeight: parseFloat(getComputedStyle(el).lineHeight),
      positions: ["niche", "Contact:", "New covers", "Thanks"].map(part => {
        const offset = value.indexOf(part), range = document.createRange();
        range.setStart(text, offset); range.setEnd(text, offset + 1);
        const bounds = range.getBoundingClientRect();
        return { x: bounds.left, y: bounds.top, bottom: bounds.bottom };
      }) };
  });
  expect(new Set(lines.positions.map(p => Math.round(p.x))).size).toBe(1);
  expect(lines.positions[1].y - lines.positions[0].y).toBeCloseTo(lines.lineHeight, 0);
  expect(lines.positions[2].y - lines.positions[1].y).toBeGreaterThanOrEqual(lines.lineHeight * 2 - 1);
  expect(lines.positions[3].bottom).toBeLessThanOrEqual(lines.bottom + 1);
}

test("complete Instagram line breaks appear in the profile and About biography", async ({ page, isMobile }) => {
  await page.goto("/artist/bio_fixture/");
  await expect(page.locator(".seo-shell")).toHaveCount(0);
  if (isMobile) await expectBioLines(page, ".profile-bio");
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expectBioLines(page, ".bio");
});

test("the initial public profile preserves biography line breaks without JavaScript", async ({ browser, baseURL, isMobile }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: isMobile ? 390 : 1440, height: 844 } });
  const page = await context.newPage();
  try {
    await fixture(page, baseURL!);
    await page.goto(`${baseURL}/artist/bio_fixture/`);
    if (isMobile) await expectBioLines(page, ".profile-bio");
    await expectBioLines(page, isMobile ? ".mobile-artist-preview #about-artist .bio" : ".desktop-artist-preview .bio");
  } finally { await context.close(); }
});
