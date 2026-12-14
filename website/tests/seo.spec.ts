import { test, expect } from "@playwright/test";

test("public catalog is readable and linked without JavaScript", async ({ browser, request }) => {
  const catalogResponse = await request.get("/api/catalog");
  expect(catalogResponse.status()).toBe(200);
  const catalog = await catalogResponse.json();
  const artist = catalog.playlists.find((p: any) => p.tracks.length >= 15);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/");
  await expect(page.getByRole("heading", { level: 2, name: "To get you started" })).toBeVisible();
  await expect(page.locator('.home-artist-grid a[href^="/artist/"]').first()).toBeVisible();
  await expect(page.locator('.home-mix-card[href^="/playlist/artist/"]').first()).toBeVisible();
  await page.goto(`http://127.0.0.1:4173/artist/${artist.username}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(artist.name);
  await expect(page.locator('.track-main[href*="?track="]:visible')).toHaveCount(10);
  await page.getByRole("link", { name: "Open playlist", exact: true }).click();
  await expect(page.getByRole("listitem")).toHaveCount(artist.tracks.length);
  await page.goto(`http://127.0.0.1:4173/playlist/artist/${artist.username}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Best of ${artist.name}`);
  await expect(page.getByRole("listitem")).toHaveCount(15);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test("public pages have distinct canonical metadata and truthful structured data", async ({ request }) => {
  const catalogResponse = await request.get("/api/catalog");
  expect(catalogResponse.status()).toBe(200);
  const catalog = await catalogResponse.json();
  const artist = catalog.playlists.find((p: any) => p.tracks.length >= 15);
  const routes = ["/", "/?view=music", "/?view=artists", "/?view=playlists", `/artist/${artist.username}/`, `/artist/${artist.username}/?view=songs`, `/playlist/artist/${artist.username}`];
  const titles = new Set<string>();
  for (const route of routes) {
    const response = await request.get(route);
    expect(response.status()).toBe(200);
    expect(response.headers()["x-robots-tag"] || "").not.toContain("noindex");
    const html = await response.text();
    titles.add(html.match(/<title>(.*?)<\/title>/)![1]);
    expect(html.includes(`rel="canonical" href="https://coverlane.app${route}"`)).toBe(true);
    expect(html.includes('name="robots" content="index, follow, max-image-preview:large"')).toBe(true);
    expect(html.includes('property="og:site_name" content="Coverlane"')).toBe(true);
    expect(html.includes('name="twitter:card" content="summary"')).toBe(true);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)![1]);
    expect(schema["@graph"].find((node: any) => node["@type"] === "WebSite").name).toBe("Coverlane");
    if (route.startsWith("/playlist/") || route.endsWith("?view=songs")) {
      const playlist = schema["@graph"].find((node: any) => node["@type"] === "MusicPlaylist");
      const count = route.endsWith("?view=songs") ? artist.tracks.length : 15;
      expect(playlist.numTracks).toBe(count);
      expect(playlist.track).toHaveLength(count);
    }
    // Public SEO must never include stream URLs, listener data or invented ratings.
    expect(/"(?:audio|video|aggregateRating)"\s*:/.test(html)).toBe(false);
  }
  expect(titles.size).toBe(routes.length);
  const shared = await (await request.get(`/artist/${artist.username}/?track=${artist.tracks[0].id}&utm_source=qa`)).text();
  expect(shared.includes(`rel="canonical" href="https://coverlane.app/artist/${artist.username}/"`)).toBe(true);
});

test("private routes are noindex and sitemap contains only public canonical pages", async ({ request }) => {
  for (const route of ["/login", "/signup", "/search?q=music", "/library", "/profile", "/settings", "/reset", "/recover", "/auth/callback", "/playlist/liked", "/playlist/private-test", "/mix/artist%3Aalice"]) {
    const response = await request.get(route);
    expect(response.headers()["x-robots-tag"]).toBe("noindex, follow");
    const html = await response.text();
    expect(html.includes('name="robots" content="noindex, follow"')).toBe(true);
    expect(html.includes('id="page-schema"')).toBe(false);
  }
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const xml = await response.text();
  expect(xml).toContain("https://coverlane.app/?view=artists");
  expect(xml).toContain("https://coverlane.app/playlist/artist/");
  expect(xml).not.toMatch(/\/(?:login|signup|search|auth|library|profile|settings|recover|reset)(?:[/?<])/);
  expect(xml).not.toContain("?track=");
  expect(xml).not.toContain("<lastmod>"); // Don't pretend every request is a content update.
  expect(xml).not.toMatch(/\/(?:privacy|terms|copyright)\//);
  expect(xml).toContain("https://coverlane.app/support/");
  expect((await request.get("/playlist/artist/not-a-creator")).status()).toBe(404);
  expect((await request.get("/artist/not-a-creator/")).status()).toBe(404);
});

test("brand search points to the player and policies remain accessible without being indexed", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play random song", exact: true })).toBeVisible();
  await expect(page).toHaveURL("http://127.0.0.1:4173/");
  await expect(page).toHaveTitle("Coverlane - Web Player: Listen to Music Covers");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://coverlane.app/");
  const iconPath = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(iconPath).toBe("/assets/coverlane-mark-v2.png");
  const icon = await request.get(iconPath!);
  expect(icon.status()).toBe(200);
  expect(icon.headers()["content-type"]).toContain("image/png");
  const png = await icon.body();
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.readUInt32BE(16)).toBeGreaterThan(48);
  expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20));
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).not.toMatch(/Disallow:.*(?:privacy|terms|copyright|assets)/);
  for (const route of ["privacy", "terms", "copyright", "support"]) {
    const response = await page.goto(`/${route}/`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://coverlane.app/${route}/`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", route === "support" ? "index, follow, max-image-preview:large" : "noindex, follow");
    await expect(page.getByRole("link", { name: /Back to Coverlane/ })).toHaveAttribute("href", "/");
  }
});

test("crawlable navigation stays in the app and updates metadata through back navigation", async ({ page }) => {
  await page.goto("/");
  // Wait for the actual React player, which keeps playback in a persistent singleton.
  await expect(page.getByRole("button", { name: "Play random song", exact: true })).toBeVisible();
  await page.evaluate(() => ((window as any).__seoNavigationSentinel = "retained"));
  const artistLink = page.locator(".home-artist-grid a").first();
  const artistPath = await artistLink.getAttribute("href");
  await artistLink.click();
  await expect(page.locator(".artist-hero h1")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://coverlane.app${artistPath}`);
  expect(await page.evaluate(() => (window as any).__seoNavigationSentinel)).toBe("retained");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "To get you started", level: 2 })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://coverlane.app/");
  await page.goto("/?view=playlists");
  await page.evaluate(() => { (window as any).__seoNavigationSentinel = "retained"; });
  await expect(page).toHaveURL(/\?view=playlists$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://coverlane.app/?view=playlists");
  await page.locator(".public-playlists .cover-button").first().click();
  await expect(page.locator("main h1")).toBeVisible();
  await expect(page).toHaveTitle(/Best of .*Playlist \| Coverlane/);
  expect(await page.evaluate(() => (window as any).__seoNavigationSentinel)).toBe("retained");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow, max-image-preview:large");
});
