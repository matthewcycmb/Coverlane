import { mockPreviews, finishGuestPreview } from "./preview-fixture";
import { test, expect } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";

test("responsive Coverlane discovery, artwork and blue preview sign-up offer", async ({
  page,
}, info) => {
  await mockPreviews(page);
  await page.goto("/");
  await expect(page).toHaveTitle(/Coverlane/);
  await expect(
    page.getByRole("heading", { name: "To get you started" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".random-cover img")
        .first()
        .evaluate((i) => (i as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await finishGuestPreview(page);
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Sign up for free" }),
  ).toHaveCSS("background-color", "rgb(144, 184, 240)");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("coverlane-gate.png") });
});

test("small-screen discovery and Google sign-in remain usable at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/signup");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("most loved playlists open public top-15 collections and preview playback", async ({
  page,
}) => {
  // Fix the ranking input so this UI check does not depend on catalog outages
  // or new imports. live-catalog.spec.ts separately checks the hosted catalog.
  const rankedTracks = Array.from({ length: 16 }, (_, index) => ({
    id: `views-${index}`, title: `Viewed cover ${index + 1}`,
    artwork: "/assets/coverlane-mark-v2.png", duration: 30,
    likeCount: null, viewCount: 100000 - index * 1000,
  }));
  const catalog = { playlists: [
    { username: "ordinary_artist", name: "Likes artist", avatar: "/assets/coverlane-mark-v2.png", monthlyListeners: 0, creatorPlaylists: [],
      tracks: [{ ...rankedTracks[0], id: "liked", title: "Liked cover", likeCount: 90000, viewCount: 99999999 }] },
    { username: "_bloodydrums_", name: "Views artist", avatar: "/assets/coverlane-mark-v2.png", monthlyListeners: 0, creatorPlaylists: [],
      tracks: [...rankedTracks].reverse() },
  ] };
  await page.route("http://127.0.0.1:4173/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }) });
    return route.continue();
  });
  await page.route("**/functions/v1/songify/media/**", route => route.fulfill({ path: "website/assets/coverlane-mark-v2.png" }));
  const streams: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/web-player/stream")) streams.push(request.url());
  });
  await mockPreviews(page);
  await page.goto("/?view=playlists");
  const expected = rankedTracks.slice(0, 15);
  await expect(page.getByRole("heading", { name: "Most loved playlists" })).toBeVisible();
  await expect(page.locator(".public-playlists .song-card")).toHaveCount(2);
  await page.locator(".public-playlists .cover-button").first().click();
  await expect(page).toHaveURL(/\/playlist\/artist\/_bloodydrums_$/);
  await expect(page.locator("main h1")).toContainText("Best of");
  await expect(page.getByRole("listitem")).toHaveCount(15);
  await expect(page.locator(".track-copy strong")).toHaveText(
    expected.map(t => t.title),
  );
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(15);
  await expect(page.getByRole("button", { name: "Edit playlist", exact: true })).toHaveCount(0);
  await page.locator(".play-circle").click();
  await finishGuestPreview(page);
  const gate = page.getByRole("dialog");
  await expect(gate).toBeVisible();
  // Compare in the page so signed artwork URLs never enter test output.
  expect(await page.evaluate(() => {
    const selected = document.querySelector<HTMLImageElement>('.track-row img');
    const artwork = document.querySelector<HTMLImageElement>('dialog .gate-art img');
    return !!selected?.src && artwork?.src === selected.src;
  })).toBe(true);
  await expect(gate.getByText(/download/i)).toHaveCount(0);
  expect(streams).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: /^View artist/ }).click();
  await expect(page).toHaveURL(/\/artist\/_bloodydrums_\/$/);
});

test("one self-hosted font covers player, forms, dialogs, policies and errors", async ({ page }) => {
  await mockPreviews(page);
  for (const path of ["/", "/signup", "/login", "/reset", "/privacy/", "/support/", "/artist/not-a-creator/"]) {
    await page.goto(path);
    if (path === "/") { await page.getByRole("button", { name: "Play random song", exact: true }).click(); await finishGuestPreview(page); }
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('400 16px "Figtree"'))).toBe(true);
    const fonts = await page.evaluate(() => {
      const text = [...document.querySelectorAll<HTMLElement>("body *")].filter((element) =>
        element.getClientRects().length && (
          [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) ||
          element.matches("input,textarea,select")
        ),
      );
      return [...new Set(text.map((element) => getComputedStyle(element).fontFamily))];
    });
    expect(fonts.length).toBeGreaterThan(0);
    expect(fonts.every((font) => font.startsWith('Figtree') || font.startsWith('"Figtree"'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
