import { mockPreviews, finishGuestPreview } from "./preview-fixture";
import { test, expect } from "@playwright/test";

test("TikTok and Instagram followers are distinct and fit the profile", async ({ page, baseURL, isMobile }) => {
  const { renderPlayer, webCatalog } = await import("../lib/player.mjs");
  const artist = { username: "followers_fixture", name: "Follower fixture", avatar: "/assets/coverlane-mark-v2.png", followers: "30.4K", tiktokFollowers: 116600,
    monthlyListeners: 7, creatorPlaylists: [], tracks: [{ id: "one", title: "A song", artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 2000 }] };
  const catalog = { playlists: [artist] };
  await page.route("**/api/catalog", route => route.fulfill({ json: webCatalog(catalog) }));
  await page.route(`${baseURL}/artist/followers_fixture/`, async route => route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, artist }) }));
  if (isMobile) await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/artist/followers_fixture/");
  await expect(page.locator(".artist-hero h1")).toHaveText(artist.name);
  if (isMobile) {
    const stats = page.getByRole("definition");
    await expect(stats).toHaveText(["1", "30.4K", "116.6K", "7"]);
    await expect(page.locator(".profile-stats")).toContainText("TikTok followers");
  } else {
    await expect(page.locator(".artist-hero")).toContainText("30.4K Instagram followers · 116.6K TikTok followers");
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("artist browsing, sort, filter and playlist tabs do not start media", async ({
  page, isMobile,
}) => {
  const streams: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/web-player/stream")) streams.push(r.url());
  });
  await page.goto("/artist/_aaibelll__/");
  await expect(page.locator(".artist-hero h1")).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Search this creator", exact: true }).click();
  await page.getByLabel("Sort songs").selectOption("title");
  await page.getByLabel("Find a song in this playlist").fill("burn");
  await expect(page.getByRole("listitem").first()).toContainText(/burn/i);
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(page.locator(".about-artist")).toBeVisible();
  await page.getByRole("button", { name: "Playlists", exact: true }).click();
  await expect(page.locator(".playlist-card").first()).toBeVisible();
  await page.locator(".playlist-card").first().click();
  await expect(page.getByRole("listitem").first()).toBeVisible();
  expect(streams).toEqual([]);
});

test("shared songs preview before offering an account", async ({
  page,
  request,
}) => {
  const catalog = await (await request.get("/api/catalog")).json();
  const artist = catalog.playlists[0],
    track = artist.tracks[0];
  await mockPreviews(page);
  await page.goto(`/artist/${artist.username}/?track=${track.id}`);
  await finishGuestPreview(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").locator(".gate-art")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  const intent = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("coverlane-intent") || "null"),
  );
  expect(intent.key).toBe(`${artist.username}/${track.id}`);
});

test("Popular opens the full artist queue and the complete catalog stays available through search and reload", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Full-catalog shortcut is part of the mobile profile");
  const { renderPlayer, webCatalog } = await import("../lib/player.mjs");
  const artist = {
    username: "profile_layout_fixture", name: "Profile layout fixture", avatar: "/assets/coverlane-mark-v2.png",
    followers: "83.8K", monthlyListeners: 5, creatorPlaylists: [],
    tracks: Array.from({ length: 61 }, (_, i) => ({ id: String(i), title: `Song ${String(i + 1).padStart(2, "0")}`, likeCount: 20001 - i, duration: 30, artwork: "/assets/coverlane-mark-v2.png" })),
  };
  const catalog = { playlists: [artist] };
  const streams: string[] = [];
  page.on("request", request => { if (request.url().includes("/web-player/stream")) streams.push(request.url()); });
  await page.route("**/api/catalog", route => route.fulfill({ json: webCatalog(catalog) }));
  await page.route("**/artist/profile_layout_fixture/**", async route => route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, artist, search: new URL(route.request().url()).search }) }));
  await mockPreviews(page);
  await page.goto("/artist/profile_layout_fixture/");
  await expect(page.locator(".artist-hero h1")).toHaveText(artist.name);
  await expect(page.getByRole("listitem")).toHaveCount(10);
  await expect(page.getByRole("listitem").first()).toContainText("20,001 likes");
  await expect(page.getByLabel("Find a song in this playlist")).toHaveCount(0);
  await page.getByRole("button", { name: "Search this creator", exact: true }).click();
  await page.getByLabel("Find a song in this playlist").fill("Song 61");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("listitem")).toContainText("Song 61");
  await page.getByRole("button", { name: "Close artist search", exact: true }).click();
  await expect(page.getByRole("listitem")).toHaveCount(10);
  await page.getByRole("link", { name: "Open playlist", exact: true }).click();
  await expect(page).toHaveURL(/\?view=songs$/);
  await expect(page).toHaveTitle("Profile layout fixture's playlist — Playlist | Coverlane");
  await expect(page.getByRole("listitem")).toHaveCount(60);
  await page.getByRole("button", { name: "Show more songs", exact: true }).click();
  await expect(page.getByRole("listitem")).toHaveCount(61);
  await page.reload();
  await expect(page.getByLabel("Sort songs")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(60);
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await page.getByLabel("Find a song in this playlist").fill("Song 61");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Popular", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Play Song 01", exact: true }).click();
  await finishGuestPreview(page);
  await page.getByRole("dialog").getByRole("button", { name: "Log in", exact: true }).click();
  const intent = await page.evaluate(() => JSON.parse(sessionStorage.getItem("coverlane-intent") || "null"));
  expect(intent.key).toBe("profile_layout_fixture/0");
  expect(intent.context).toBe("artist:profile_layout_fixture");
  expect(intent.queue).toHaveLength(61);
  expect(streams).toEqual([]);
});
