import { test, expect } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";
import { mockPreviews, finishGuestPreview } from "./preview-fixture";

const artist = { username: "playlist_design", name: "Acoustic artist", avatar: "/assets/coverlane-mark-v2.png", followers: "55.5K", monthlyListeners: 8,
  creatorPlaylists: [{ id: "curated", name: "Evening covers", trackIds: ["2", "1"] }],
  tracks: [1, 2, 3].map(n => ({ id: String(n), title: `Guitar song ${n}`, duration: 65, likeCount: 200000 - n, artwork: "/assets/coverlane-mark-v2.png", color: "#786b54" })),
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

test("mix artwork sits above its title on mobile and the mix button pauses the selected song", async ({ page, isMobile }) => {
  const previews = await mockPreviews(page);
  await page.goto("/mix/artist%3Aplaylist_design");
  await expect(page.locator(".mix-heading h1")).toHaveText("Acoustic artist Mix");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  if (isMobile) {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const art = await page.locator(".playlist-hero .home-mix-art").boundingBox();
      const title = await page.locator(".mix-heading h1").boundingBox();
      const play = await page.locator(".mix-play").boundingBox();
      expect(art!.width).toBe(210);
      expect(art!.x + art!.width / 2).toBe(width / 2);
      expect(title!.y).toBeGreaterThan(art!.y + art!.height);
      expect(play!.x).toBe(16);
      expect(play!.width).toBe(width - 32);
      await expect(page.locator(".home-mix-art > strong")).toBeHidden();
      await expect(page.locator(".track-number").first()).toBeHidden();
      await expect(page.locator(".track-time").first()).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  } else {
    const art = await page.locator(".playlist-hero .home-mix-art").boundingBox();
    const title = await page.locator(".mix-heading h1").boundingBox();
    expect(title!.x).toBeGreaterThan(art!.x + art!.width);
    await expect(page.locator(".home-mix-art > strong")).toBeVisible();
  }
  await page.getByRole("button", { name: "Play Guitar song 2", exact: true }).click();
  const toggle = page.locator(".mix-play");
  await expect(toggle).toHaveAttribute("aria-label", "Pause Acoustic artist Mix");
  await toggle.click();
  expect(await page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
  await expect(toggle).toHaveAttribute("aria-label", "Play Acoustic artist Mix");
  await toggle.click();
  await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(false);
  expect(previews).toEqual(["2"]);
});

test("creator playlist Find, sort, selection, shuffle and previews work together", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Desktop retains its original playlist controls");
  const previews = await mockPreviews(page);
  await page.goto(`/artist/${artist.username}/?view=songs`);
  await expect(page.locator(".creator-playlist-meta")).toHaveText("3 tracks · 3 min");
  await expect(page.locator(".track-likes").first()).toHaveText("199,999");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const search = page.getByLabel("Find a song in this playlist");
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("font-size", "16px");
  await search.fill("song 2");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Close playlist search" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Find", exact: true })).toBeFocused();
  await page.getByLabel("Sort songs").selectOption("title");
  await expect(page.locator(".track-copy strong")).toHaveText(["Guitar song 1", "Guitar song 2", "Guitar song 3"]);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play 0 selected tracks" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Select Guitar song 2" }).click();
  await page.getByRole("checkbox", { name: "Select Guitar song 3" }).click();
  await expect(page.getByRole("checkbox", { name: "Select Guitar song 2" })).toBeChecked();
  await page.getByRole("button", { name: "Play 2 selected tracks" }).click();
  await expect(page.locator(".current-title")).toContainText("Guitar song 2");
  await page.getByRole("button", { name: "Pause 2 selected tracks" }).click();
  expect(await page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
  await page.getByRole("button", { name: "Play 2 selected tracks" }).click();
  await finishGuestPreview(page);
  await page.getByRole("dialog").getByRole("button", { name: "Log in", exact: true }).click();
  const intent = await page.evaluate(() => JSON.parse(sessionStorage.getItem("coverlane-intent") || "null"));
  expect(intent.queue).toEqual(["playlist_design/2", "playlist_design/3"]);
  await page.goBack();
  const shuffle = page.getByRole("button", { name: "Shuffle playlist", exact: true });
  await shuffle.click();
  await expect(shuffle).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Play Acoustic artist's playlist", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause Acoustic artist's playlist", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause Acoustic artist's playlist", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play Acoustic artist's playlist", exact: true })).toBeVisible();
  await shuffle.click();
  await expect(shuffle).toHaveAttribute("aria-pressed", "false");
  expect(previews.length).toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: "Playlist options", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Share playlist");
  await page.getByRole("dialog").getByRole("button", { name: "View artist", exact: true }).click();
  await expect(page).toHaveURL(`/artist/${artist.username}/`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);
});

test("creator playlists reveal songs above the mobile player and keep pause centered", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The compact creator playlist is mobile only");
  await mockPreviews(page);
  for (const viewport of [{ width: 390, height: 700 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(viewport);
    for (const path of ["/artist/playlist_design/?view=songs", "/artist/playlist_design/?playlist=curated", "/playlist/artist/playlist_design"]) {
      await page.goto(path);
      await expect(page.locator(".seo-shell")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      const hero = (await page.locator(".creator-playlist-hero").boundingBox())!;
      const art = (await page.locator(".creator-playlist-cover").boundingBox())!;
      const back = (await page.getByRole("button", { name: "Go back", exact: true }).boundingBox())!;
      expect(art.y - hero.y).toBeLessThanOrEqual(16);
      expect(art.x).toBeGreaterThan(back.x + back.width);
      const toggle = page.locator(".creator-playlist-actions > .play-circle");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-label", /^Pause /);
      await page.evaluate(() => scrollTo(0, 0));
      const row = (await page.locator(".track-row").first().boundingBox())!;
      const dock = (await page.locator(".bottom-dock").boundingBox())!;
      expect(row.y + row.height, `${path}: first song must clear the player`).toBeLessThanOrEqual(dock.y);
      const bounds = await toggle.evaluate(button => {
        const circle = button.getBoundingClientRect();
        const glyph = button.querySelector("path")!.getBoundingClientRect();
        return { width: circle.width, height: circle.height,
          xOffset: glyph.x + glyph.width / 2 - (circle.x + circle.width / 2),
          yOffset: glyph.y + glyph.height / 2 - (circle.y + circle.height / 2) };
      });
      expect(Math.abs(bounds.width - bounds.height)).toBeLessThan(0.5);
      expect(Math.abs(bounds.xOffset), "Pause bars should be centered horizontally").toBeLessThan(0.5);
      expect(Math.abs(bounds.yOffset), "Pause bars should be centered vertically").toBeLessThan(0.5);
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-label", /^Play /);
      expect(await page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
    }
  }
});
