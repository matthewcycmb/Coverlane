import { test, expect, type Page } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";
import { leaderboardHandler } from "../api/leaderboard.js";

const entries = [
  ["lgrxl_ar", "이건기타치는률", 6],
  ["tkwngroove", "권태우 tony", 15],
  ["drumvibes.1", "Benjamin Goß", 4],
  ["meandmyguittarrr", "Surya Gayathri", 0],
  ["_aaibelll__", "ᴀ ɪ ʙ ᴇ ʟ ♱", 15],
  ["unlisted_creator", "Not in this chart", 9999],
] as const;
const catalog = { playlists: entries.map(([username, name, monthlyListeners]) => ({
  username, name, monthlyListeners, avatar: "/assets/coverlane-mark-v2.png", followers: "10K", creatorPlaylists: [],
  tracks: [{ id: "1", title: `${name} cover`, artwork: "/assets/coverlane-mark-v2.png", duration: 50, likeCount: 100 }],
})) };

async function setup(page: Page, origin: string) {
  const counts = new Map<string, number>(entries.map(([username, , count]) => [username, count]));
  const polls: string[] = [];
  const failed = new Set<string>();
  await page.addInitScript(() => localStorage.setItem("coverlane-analytics-opt-out", "1"));
  await page.route(`${origin}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (route.request().isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }) });
    return route.continue();
  });
  await page.route("https://*.supabase.co/**", async route => {
    if (new URL(route.request().url()).pathname.endsWith("/listeners")) {
      const { username } = route.request().postDataJSON();
      polls.push(username);
      if (failed.has(username)) return route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
      return route.fulfill({ json: { monthlyListeners: counts.get(username), observedAt: new Date().toISOString() } });
    }
    return route.fulfill({ json: {} });
  });
  return { counts, polls, failed };
}
const rows = (page: Page) => page.locator(".leaderboard-row");
const row = (page: Page, username: string) => page.locator(`.leaderboard-row[href="/artist/${username}/"]`);

test("public chart includes only the five selected creators, shares tied ranks, and links to profiles without reloading", async ({ page, baseURL }) => {
  const fixture = await setup(page, baseURL!);
  await page.goto("/leaderboard");
  await expect(page.getByRole("heading", { name: "Creator leaderboard", exact: true })).toBeVisible();
  await expect(page.locator(".leaderboard-status")).toContainText("Live");
  await expect(rows(page)).toHaveCount(5);
  await expect(page.locator(".leaderboard-rank")).toHaveText(["1", "1", "3", "4", "5"]);
  await expect(rows(page).first()).toHaveAttribute("href", "/artist/_aaibelll__/");
  await expect(row(page, "meandmyguittarrr").locator(".leaderboard-count")).toHaveText("0");
  expect(new Set(fixture.polls)).toEqual(new Set(entries.slice(0, 5).map(([username]) => username)));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveTitle("Live Creator Leaderboard | Coverlane");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { (window as any).__chartNavigation = "retained"; });
  await row(page, "tkwngroove").click();
  await expect(page.getByRole("heading", { name: "권태우 tony", exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__chartNavigation)).toBe("retained");
  await page.goBack();
  await expect(rows(page)).toHaveCount(5);
  await expect(page).toHaveTitle("Live Creator Leaderboard | Coverlane");
});

test("rankings reorder automatically every 30 seconds and refresh again when the tab becomes visible", async ({ page, baseURL }) => {
  const fixture = await setup(page, baseURL!);
  await page.clock.install();
  await page.goto("/leaderboard/");
  await expect(page.locator(".leaderboard-status")).toContainText("Live");
  expect(fixture.polls).toHaveLength(5);
  fixture.counts.set("drumvibes.1", 1234);
  await page.clock.fastForward(30001);
  await expect(rows(page).first()).toHaveAttribute("href", "/artist/drumvibes.1/");
  await expect(rows(page).first().locator(".leaderboard-count")).toHaveText("1,234");
  await expect.poll(() => fixture.polls.length).toBe(10);
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }); });
  await page.clock.fastForward(30001);
  expect(fixture.polls).toHaveLength(10);
  fixture.counts.set("meandmyguittarrr", 2000);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(rows(page).first()).toHaveAttribute("href", "/artist/meandmyguittarrr/");
  await expect.poll(() => fixture.polls.length).toBe(15);
});

test("a failed refresh retains the previous count and recovers without a reload", async ({ page, baseURL }) => {
  const fixture = await setup(page, baseURL!);
  await page.clock.install();
  await page.goto("/leaderboard");
  await expect(page.locator(".leaderboard-status")).toContainText("Live");
  fixture.failed.add("tkwngroove");
  fixture.counts.set("tkwngroove", 22);
  await page.clock.fastForward(30001);
  await expect(page.locator(".leaderboard-status")).toContainText("Reconnecting");
  await expect(row(page, "tkwngroove").locator(".leaderboard-count")).toHaveText("15");
  fixture.failed.clear();
  await page.clock.fastForward(30001);
  await expect(page.locator(".leaderboard-status")).toContainText("Live");
  await expect(rows(page).first()).toHaveAttribute("href", "/artist/tkwngroove/");
  await expect(row(page, "tkwngroove").locator(".leaderboard-count")).toHaveText("22");
});

test("home links to the chart and leaving it stops polling the other creators", async ({ page, baseURL }) => {
  const fixture = await setup(page, baseURL!);
  await page.clock.install();
  await page.goto("/");
  await page.locator(".seo-shell").waitFor({ state: "detached" });
  await page.getByRole("link", { name: "Leaderboard →", exact: true }).click();
  await expect(page.locator(".leaderboard-status")).toContainText("Live");
  const earlier = fixture.polls.filter(username => username !== "tkwngroove").length;
  await row(page, "tkwngroove").click();
  await expect(page.getByRole("heading", { name: "권태우 tony", exact: true })).toBeVisible();
  await page.clock.fastForward(60001);
  expect(fixture.polls.filter(username => username !== "tkwngroove")).toHaveLength(earlier);
});

test("server-rendered leaderboard has the same rankings, canonical metadata and readable links without JavaScript", async ({ browser, baseURL }) => {
  const headers: Record<string, string> = {};
  const response = { statusCode: 0, setHeader: (key: string, value: string) => { headers[key] = value; }, end: (body: string) => { html = body; } };
  let html = "";
  await leaderboardHandler(async () => catalog)({ url: "/leaderboard" }, response);
  expect(response.statusCode).toBe(200);
  expect(headers["Cache-Control"]).toBe("no-store");
  expect(headers["X-Robots-Tag"]).toBeUndefined();
  expect(html).toContain('rel="canonical" href="https://coverlane.app/leaderboard"');
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)![1]);
  expect(schema["@graph"].find((node: any) => node["@type"] === "CollectionPage").mainEntity.itemListElement).toHaveLength(5);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route(`${baseURL}/leaderboard`, route => route.fulfill({ contentType: "text/html", body: html }));
  await page.goto(`${baseURL}/leaderboard`);
  await expect(rows(page)).toHaveCount(5);
  await expect(page.locator(".leaderboard-rank")).toHaveText(["1", "1", "3", "4", "5"]);
  await expect(row(page, "tkwngroove")).toBeVisible();
  await context.close();
});
