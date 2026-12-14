import { test, expect, type Locator, type Page } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";
import { mockPreviews } from "./preview-fixture";

const artist = {
  username: "tap_artist", name: "Tap artist", avatar: "/assets/coverlane-mark-v2.png",
  tracks: Array.from({ length: 15 }, (_, n) => ({ id: String(n), title: `Touch song ${n}`,
    artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 20000 - n })),
};
const catalog = { playlists: [artist] };
test.beforeEach(async ({ page, baseURL }) => {
  await page.route(`${baseURL}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html",
      body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }) });
    return route.continue();
  });
});

async function activate(page: Page, target: Locator, mobile: boolean, position?: { x: number; y: number }) {
  // Keep the target above the fixed player/navigation dock on mobile.
  await target.evaluate(el => el.scrollIntoView({ block: "center", inline: "nearest" }));
  const box = (await target.boundingBox())!;
  if (mobile) await page.touchscreen.tap(box.x + (position?.x ?? box.width / 2), box.y + (position?.y ?? box.height / 2));
  else await target.click({ position });
}

test("touch devices never show the desktop hover-only song state", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Touch emulation");
  const requests = await mockPreviews(page);
  await page.goto("/artist/tap_artist/");
  const row = page.locator(".track-row").nth(1);
  await row.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
  // iOS synthesizes mouse hover before deciding whether to deliver a click.
  await row.locator(".track-main").hover();
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(row.locator(".track-number > span")).toBeVisible();
  await expect(row.locator(".track-number > svg")).toBeHidden();
  expect(requests).toEqual([]);
});

test("one tap or click on the song content or row padding plays once; options remain separate", async ({ page, isMobile }) => {
  const requests = await mockPreviews(page);
  for (const path of ["/artist/tap_artist/", "/artist/tap_artist/?view=songs", "/mix/artist%3Atap_artist"]) {
    await page.goto(path);
    await expect(page.locator(".seo-shell")).toHaveCount(0);
    const rows = page.locator(".track-row");
    for (const [index, part] of ["img", ".track-copy strong", "padding"].entries()) {
      const row = rows.nth(index);
      const title = (await row.locator(".track-copy strong").textContent())!;
      const before = requests.length;
      await activate(page, part === "padding" ? row : row.locator(part), isMobile,
        part === "padding" ? { x: 110, y: 2 } : undefined);
      await expect(page.locator(".current-title strong")).toHaveText(title);
      await expect.poll(() => requests.length).toBe(before + 1);
      await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0]?.paused)).toBe(false);
    }
    if (isMobile) await expect(rows.nth(2)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const selected = await page.locator(".current-title").textContent();
    const before = requests.length;
    const active = rows.nth(2);
    await activate(page, active.locator(".track-main"), isMobile);
    await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
    expect(requests.length).toBe(before);
    await activate(page, rows.nth(3).getByRole("button", { name: /^Options for / }), isMobile);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator(".current-title")).toHaveText(selected!);
    expect(requests.length).toBe(before);
  }
});

test("dragging over songs scrolls without selecting a different song", async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== "chromium", "Native touch injection uses Chrome DevTools");
  const requests = await mockPreviews(page);
  await page.goto("/artist/tap_artist/?view=songs");
  await activate(page, page.locator(".track-row").first().locator(".track-main"), true);
  await expect(page.locator(".current-title strong")).toHaveText("Touch song 0");
  const row = page.locator(".track-row").nth(2);
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!, beforeScroll = await page.evaluate(() => scrollY);
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.synthesizeScrollGesture", { x: box.x + 100, y: box.y + box.height / 2,
    yDistance: -180, speed: 500, gestureSourceType: "touch" });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(beforeScroll + 50);
  await expect(page.locator(".current-title strong")).toHaveText("Touch song 0");
  expect(requests).toEqual(["0"]);
  await expect.poll(() => page.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(false);
});

test("desktop hover and keyboard activation remain available", async ({ page, isMobile }) => {
  test.skip(isMobile, "Mouse and keyboard controls");
  const requests = await mockPreviews(page);
  await page.goto("/artist/tap_artist/");
  const row = page.locator(".track-row").first();
  await row.hover();
  await expect(row.locator(".track-number > svg")).toBeVisible();
  const play = row.locator(".track-main");
  await play.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".current-title strong")).toHaveText("Touch song 0");
  await expect.poll(() => requests).toEqual(["0"]);
  await page.getByRole("button", { name: "Save Touch song 1 to Liked Songs", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".current-title strong")).toHaveText("Touch song 0");
  expect(requests).toEqual(["0"]);
});
