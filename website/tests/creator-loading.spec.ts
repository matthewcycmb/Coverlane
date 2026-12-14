import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { artistHandler } from "../api/artist.js";
import { playlistHandler } from "../api/playlist.js";
import { catalogHandler } from "../api/catalog.js";
import { webCatalog } from "../lib/player.mjs";
import { mockPreviews } from "./preview-fixture";

const alice = { username: "alice", name: "Alice", avatar: "/assets/coverlane-mark-v2.png", creatorPlaylists: [], tracks: [{ id: "one", title: "Alice cover", artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 2000 }] };
const bob = { ...alice, username: "bob", name: "Bob", tracks: [{ ...alice.tracks[0], id: "two", title: "Bob cover" }] };
let server: Server, origin: string;
let release: () => void, ready: Promise<void>, fullReads: number, profileReads: number, fail: boolean, removed: boolean;

test.beforeAll(async () => {
  const load = async (route: string) => {
    const name = new URL(route, "https://example.test").searchParams.get("username");
    if (name) {
      profileReads++;
      if (name !== "alice" || removed) throw Object.assign(new Error("Removed"), { status: 404 });
      return { scope: name, playlists: [alice] };
    }
    fullReads++;
    await ready;
    if (fail) throw new Error("Global catalog unavailable");
    return { playlists: [alice, bob] };
  };
  const artist = artistHandler(load), playlist = playlistHandler(load), catalog = catalogHandler(load);
  server = createServer(async (req, res) => {
    const path = new URL(req.url || "/", "http://local").pathname;
    if (path.startsWith("/artist/")) return artist(req, res);
    if (path.startsWith("/playlist/artist/")) return playlist(req, res);
    if (path === "/api/catalog") return catalog(req, res);
    if (!/^\/(player\.(js|css)|assets\/[\w./-]+)$/.test(path) || path.includes("..")) { res.writeHead(404); return res.end(); }
    try {
      res.setHeader("Content-Type", path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : "application/octet-stream");
      res.end(await readFile(new URL(`../dist${path}`, import.meta.url)));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.beforeEach(async ({ page }) => {
  fullReads = 0; profileReads = 0; fail = false; removed = false;
  ready = new Promise(resolve => { release = resolve; });
  await page.route("**/analytics.js", route => route.abort());
  await page.route("**/functions/v1/web-player/listeners", route => route.fulfill({ json: { monthlyListeners: 1, observedAt: new Date().toISOString() } }));
});
test.afterEach(() => release());
test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

test("Instagram landing and playlist playback work before the global catalog is available", async ({ page }) => {
  const previews = await mockPreviews(page);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${origin}/artist/alice/`);
  await expect(page.locator("#main h1")).toHaveText("Alice");
  await expect(page.getByRole("button", { name: "Play Alice cover", exact: true })).toBeVisible();
  expect(fullReads).toBe(0);
  expect(profileReads).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem("coverlane-public-catalog-v1"))).toBeNull();
  await page.getByRole("button", { name: "Play Alice cover", exact: true }).click();
  await expect.poll(() => previews.length).toBe(1);
  await expect(page.locator(".player-bar")).toContainText("Alice cover");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Refresh remains a single-creator read; it does not load discovery in the background.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => profileReads).toBe(2);
  expect(fullReads).toBe(0);
  await page.goto(`${origin}/playlist/artist/alice`);
  await expect(page.getByRole("button", { name: "Play Alice cover", exact: true })).toBeVisible();
  expect(fullReads).toBe(0);
  expect(errors).toEqual([]);
});

test("discovery loads on navigation and retains playback and full search results", async ({ page, isMobile }) => {
  await mockPreviews(page);
  await page.goto(`${origin}/artist/alice/`);
  await page.getByRole("button", { name: "Play Alice cover", exact: true }).click();
  await page.getByRole("button", { name: "Home", exact: true }).first().click();
  await expect(page.getByRole("status", { name: "Loading music" })).toBeVisible();
  await expect.poll(() => fullReads).toBe(1);
  // Deduplicate focus and navigation while the full read is still pending.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(fullReads).toBe(1);
  release();
  await expect(page.getByRole("status", { name: "Loading music" })).toHaveCount(0);
  await expect(page.locator(".home-artist-grid")).toContainText("Bob");
  await expect(page.locator(".player-bar")).toContainText("Alice cover");
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("coverlane-public-catalog-v1") || "{}").catalog?.playlists.length)).toBe(2);
  await page.locator(".home-artist-grid").getByRole("link", { name: "Discover artist bob", exact: true }).click();
  await expect(page.locator("#main h1")).toHaveText("Bob");
  expect(fullReads).toBe(1);
  await page.goBack();
  await page.goBack();
  await expect(page.locator("#main h1")).toHaveText("Alice");
  if (isMobile) await page.locator(".mobile-nav").getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("textbox", { name: "Search songs and creators" }).fill("Bob");
  await expect(page.getByRole("button", { name: "Play Bob cover", exact: true })).toBeVisible();
  expect(fullReads).toBe(1);
});

test("a failed discovery read can retry without losing the original creator", async ({ page }) => {
  fail = true;
  await page.goto(`${origin}/artist/alice/`);
  await page.getByRole("button", { name: "Home", exact: true }).first().click();
  release();
  await expect(page.getByRole("alert")).toContainText("temporarily unavailable");
  await page.goBack();
  await expect(page.locator("#main h1")).toHaveText("Alice");
  fail = false;
  await page.getByRole("button", { name: "Home", exact: true }).first().click();
  await expect(page.locator(".home-artist-grid")).toContainText("Bob");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a removal refresh clears a scoped creator without fetching every other artist", async ({ page }) => {
  await page.goto(`${origin}/artist/alice/`);
  await expect(page.locator("#main h1")).toHaveText("Alice");
  removed = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("This creator is no longer available.", { exact: true })).toBeVisible();
  expect(fullReads).toBe(0);
});

test("a scoped page stays small even when discovery contains many creators", async ({ request }) => {
  const response = await request.get(`${origin}/artist/alice/?track=one`);
  const html = await response.text();
  expect(response.status()).toBe(200);
  const boot = JSON.parse(html.match(/id="web-player-data">(.*?)<\/script>/s)![1]);
  expect(boot.catalog).toEqual(webCatalog({ scope: "alice", playlists: [alice] }));
  expect(Buffer.byteLength(html)).toBeLessThan(20000);
  expect(fullReads).toBe(0);
});
