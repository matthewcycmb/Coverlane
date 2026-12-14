import { mockPreviews, finishGuestPreview } from "./preview-fixture";
import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { homeHandler } from "../api/home.js";
import { webCatalog } from "../lib/player.mjs";

const catalog = { playlists: [{ username: "alice", name: "Alice", avatar: "/assets/coverlane-mark-v2.png", creatorPlaylists: [], tracks: [{ id: "one", title: "Fresh cover", artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 2000 }] }] };
let server: Server, origin: string;
let release: () => void, fail: boolean, catalogReads: number;
let ready: Promise<void>;
test.beforeAll(async () => {
  const home = homeHandler(async () => { await ready; if (fail) throw new Error("Database unavailable"); return catalog; });
  server = createServer(async (req, res) => {
    if (req.url === "/") return home(req, res);
    if (req.url?.split('?')[0] === "/api/catalog") {
      catalogReads++;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(webCatalog(catalog)));
    }
    const asset = req.url?.split("?")[0] || "";
    if (!/^\/(player\.(js|css)|assets\/[\w./-]+)$/.test(asset) || asset.includes("..")) { res.writeHead(404); return res.end(); }
    try {
      const type = asset.endsWith(".js") ? "text/javascript" : asset.endsWith(".css") ? "text/css" : "application/octet-stream";
      res.setHeader("Content-Type", type);
      res.end(await readFile(new URL(`../dist${asset}`, import.meta.url)));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.beforeEach(() => {
  fail = false;
  catalogReads = 0;
  ready = new Promise(resolve => { release = resolve; });
});
test.afterEach(() => release());
test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

test("home becomes interactive before its catalog arrives without a duplicate request", async ({ page }) => {
  await mockPreviews(page);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin, { waitUntil: "commit" });
  await expect(page.getByRole("button", { name: "Home", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading music" })).toBeVisible();
  expect(await page.evaluate(() => document.readyState)).toBe("loading");
  expect(catalogReads).toBe(0);
  release();
  await expect(page.getByRole("button", { name: "Play random song", exact: true })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading music" })).toHaveCount(0);
  expect(catalogReads).toBe(0);
  expect(errors).toEqual([]);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await finishGuestPreview(page);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a streamed catalog error offers a working retry", async ({ page }) => {
  fail = true;
  await page.goto(origin, { waitUntil: "commit" });
  await expect(page.getByRole("button", { name: "Home", exact: true }).first()).toBeVisible();
  release();
  await expect(page.getByRole("alert")).toContainText("temporarily unavailable");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play random song", exact: true })).toBeVisible();
  expect(catalogReads).toBe(1);
});

test("the completed stream still contains visible crawlable songs without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    release();
    await page.goto(origin);
    await expect(page.getByRole("heading", { name: "Fresh cover", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Play Fresh cover", exact: true })).toHaveAttribute("href", "/artist/alice/?track=one");
  } finally { await context.close(); }
});
