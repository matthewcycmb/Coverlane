import { test, expect, type Page } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";

const artist = {
  username: "mobile_layout_artist", name: "Mobile layout artist", avatar: "/assets/coverlane-mark-v2.png",
  followers: "30.9K", monthlyListeners: 8,
  creatorPlaylists: [{ id: "favorites", name: "Favorite acoustic covers", trackIds: ["2", "1"] }],
  tracks: Array.from({ length: 24 }, (_, i) => ({ id: String(i + 1), title: `Layout song ${i + 1}`, artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 2400 - i })),
};
const catalog = { playlists: [artist] };

test.beforeEach(async ({ page, baseURL }) => {
  await page.route(`${baseURL}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }) });
    return route.continue();
  });
});

async function checkBottomNavigation(page: Page) {
  const box = await page.locator(".mobile-nav").boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBe(0);
  expect(box!.width).toBe(page.viewportSize()!.width);
  expect(box!.y + box!.height).toBeCloseTo(page.viewportSize()!.height, 0);
  expect(box!.height).toBeLessThanOrEqual(104);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
}

test("mobile artist playlists are horizontal rows and open the right songs", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The native artist profile is mobile only");
  await page.goto(`/artist/${artist.username}/`);
  await page.getByRole("button", { name: "Playlists", exact: true }).click();
  const rows = page.locator(".profile-playlist-row");
  await expect(rows).toHaveCount(2);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const row of await rows.all()) {
      await row.scrollIntoViewIfNeeded();
      const [art, copy, arrow] = await Promise.all([row.locator("img").boundingBox(), row.locator("span").boundingBox(), row.locator("svg").boundingBox()]);
      expect(copy!.x).toBeGreaterThanOrEqual(art!.x + art!.width + 12);
      expect(arrow!.x).toBeGreaterThanOrEqual(copy!.x + copy!.width);
      expect(arrow!.y + arrow!.height / 2).toBeCloseTo(art!.y + art!.height / 2, 0);
      expect(art!.width).toBe(80);
    }
  }
  await expect(rows.first()).toContainText("24 tracks");
  await rows.first().click();
  await expect(page).toHaveURL(/\?view=songs$/);
  await expect(page.getByRole("listitem")).toHaveCount(24);
  await page.goBack();
  await page.getByRole("button", { name: "Playlists", exact: true }).click();
  await rows.nth(1).click();
  await expect(page).toHaveURL(/\?playlist=favorites$/);
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("listitem").first()).toContainText("Layout song 2");
});

test("mobile scrolling belongs to the document and the bar follows viewport changes", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Desktop keeps its independently scrolling panels");
  await page.goto(`/artist/${artist.username}/`);
  await expect(page.getByRole("heading", { name: "Popular", exact: true })).toBeVisible();
  // Only the document owns vertical scrolling. Let the browser provide
  // natural vertical edge bounce and pass body swipes through to the document.
  await expect(page.locator("html")).toHaveCSS("overflow-y", "auto");
  await expect(page.locator("html")).toHaveCSS("overscroll-behavior-y", "auto");
  await expect(page.locator("body")).toHaveCSS("overflow-y", "visible");
  await expect(page.locator("body")).toHaveCSS("overscroll-behavior-y", "auto");
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400);
  expect(await page.locator("main").evaluate(el => el.scrollTop)).toBe(0);
  await expect(page.locator(".player-bar")).toBeHidden();
  for (const height of [664, 750, 844, 750, 664]) {
    await page.setViewportSize({ width: 390, height });
    await checkBottomNavigation(page);
    expect(await page.evaluate(() => scrollY)).toBe(400);
  }
  // Desktop engines report a zero safe-area inset. Exercise a notched
  // iPhone's extra 34px too, so it is reserved once and never covers content.
  await page.locator(".web-app").evaluate(el => (el as HTMLElement).style.setProperty("--mobile-safe-bottom", "34px"));
  await checkBottomNavigation(page);
  expect((await page.locator(".mobile-nav").boundingBox())!.height).toBe(104);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  const legal = await page.locator("main .site-links").boundingBox();
  const nav = await page.locator(".mobile-nav").boundingBox();
  expect(legal!.y + legal!.height).toBeLessThanOrEqual(nav!.y);
  await page.locator(".mobile-nav").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Search", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  const input = page.getByRole("textbox", { name: "Search songs and creators", exact: true });
  await input.focus();
  await page.setViewportSize({ width: 390, height: 420 });
  await checkBottomNavigation(page);
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS("font-size", "16px");
});

test('four artist stats fit one row and creator playlists center their artwork above the controls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Desktop artist profile keeps its original layout');
  const fourStats = { playlists: [{ ...artist, tiktokFollowers: 116600 }] };
  await page.route('**/artist/mobile_layout_artist/**', async route => {
    const url=new URL(route.request().url());
    await route.fulfill({contentType:'text/html',body:await renderPlayer({catalog:fourStats,pathname:url.pathname,search:url.search})});
  });
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:844});
    await page.goto(`/artist/${artist.username}/`);
    await expect(page.locator('.profile-stats dd')).toHaveCount(4);
    const stats=await page.locator('.profile-stats dd').evaluateAll(nodes=>nodes.map(n=>({y:n.getBoundingClientRect().y,right:n.getBoundingClientRect().right})));
    expect(new Set(stats.map(s=>Math.round(s.y))).size).toBe(1);
    expect(Math.max(...stats.map(s=>s.right))).toBeLessThanOrEqual(width);
    await page.getByRole('link',{name:'Open playlist',exact:true}).click();
    const cover=await page.locator('.creator-playlist-cover').boundingBox();
    const title=await page.locator('.artist-hero h1').boundingBox();
    expect(cover!.width).toBeLessThanOrEqual(184);
    expect(cover!.width).toBeGreaterThanOrEqual(160);
    expect(cover!.x+cover!.width/2).toBeCloseTo(width/2, 1);
    expect(title!.y).toBeGreaterThan(cover!.y+cover!.height);
    const play=await page.locator('.creator-playlist-actions > .play-circle').boundingBox();
    const follow=await page.getByRole('button',{name:'Follow',exact:true}).boundingBox();
    const shuffle=await page.getByRole('button',{name:'Shuffle playlist'}).boundingBox();
    const more=await page.getByRole('button',{name:'Playlist options'}).boundingBox();
    expect(play!.x+play!.width).toBeGreaterThan(width-20);
    for(const box of [follow,shuffle,more]) {
      expect(box!.x+box!.width).toBeLessThanOrEqual(play!.x);
      expect(Math.abs(box!.y+box!.height/2-(play!.y+play!.height/2))).toBeLessThan(1);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
});
