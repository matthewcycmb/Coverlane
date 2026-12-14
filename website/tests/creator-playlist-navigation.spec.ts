import { test, expect } from "@playwright/test";
import { renderPlayer, webCatalog } from "../lib/player.mjs";

test("opening a creator playlist from its artist preserves the curated order", async ({ page, isMobile }) => {
  const artist = {
    username: "playlist_navigation_fixture",
    name: "Playlist navigation fixture",
    avatar: "/assets/coverlane-mark-v2.png",
    monthlyListeners: 0,
    tracks: [
      { id: "popular", title: "Popular song", likeCount: 9000, duration: 30, artwork: "/assets/coverlane-mark-v2.png" },
      { id: "opener", title: "Curated opener", likeCount: 2000, duration: 30, artwork: "/assets/coverlane-mark-v2.png" },
    ],
    creatorPlaylists: [{ id: "curated", name: "My curated order", trackIds: ["opener", "popular"] }],
  };
  const catalog = { playlists: [artist] };
  const html = await renderPlayer({ catalog, artist });
  await page.route("**/api/catalog", route => route.fulfill({ json: webCatalog(catalog) }));
  await page.route("**/functions/v1/songify/media/**", route => route.fulfill({ path: "website/assets/coverlane-mark-v2.png" }));
  await page.route("**/artist/playlist_navigation_fixture/**", route => route.fulfill({ contentType: "text/html", body: html }));
  await page.goto("/artist/playlist_navigation_fixture/");
  await page.getByRole("button", { name: "Playlists", exact: true }).click();
  await page.getByRole(isMobile ? "link" : "button", { name: /My curated order/ }).click();
  await expect(page.locator(".artist-hero h1")).toHaveText("My curated order");
  await expect(page.locator(".track-copy strong")).toHaveText(["Curated opener", "Popular song"]);
  await expect(page.getByLabel("Sort songs")).toHaveValue("custom");
  await page.goBack();
  await expect(page.locator(".artist-hero h1")).toHaveText("Playlist navigation fixture");
  if (isMobile) await page.getByRole("button", { name: "Search this creator", exact: true }).click();
  await expect(page.getByLabel("Sort songs")).toHaveValue("likes");
  await expect(page.locator(".track-copy strong")).toHaveText(["Popular song", "Curated opener"]);
});
