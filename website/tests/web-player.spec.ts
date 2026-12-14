import { mockPreviews, finishGuestPreview } from "./preview-fixture";
import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
const credentials = new URL(
  "../../.data/private/web-player-qa.json",
  import.meta.url,
);
test.setTimeout(90000);
async function mute(page: Page) {
  await page.addInitScript(() => {
    const Original = window.Audio;
    (window as any).__media = [];
    window.Audio = new Proxy(Original, {
      construct(t, args) {
        const audio = Reflect.construct(t, args);
        audio.muted = true;
        audio.volume = 0;
        (window as any).__media.push(audio);
        return audio;
      },
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.muted = true;
      this.volume = 0;
      return play.call(this);
    };
  });
}
async function login(page: Page, index = 0) {
  test.skip(
    !existsSync(credentials),
    "Create disposable QA accounts as documented in website/README.md",
  );
  const users = JSON.parse(await readFile(credentials, "utf8"));
  await page.goto("/login");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(users[index].email);
  await page
    .getByLabel("Password", { exact: true })
    .fill(users[index].password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator(".player-bar")).toBeAttached({ timeout: 20000 });
  return users[index];
}
async function playing(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const a = (window as any).__media?.[0];
          return !!a && !a.paused && a.currentTime > 0;
        }),
      { timeout: 25000 },
    )
    .toBe(true);
}
test.beforeEach(async ({ page }) => {
  await mute(page);
  // Playback checks must not add disposable accounts to public listener statistics.
  await page.route("**/functions/v1/songify/api/listens", route => route.fulfill({ json: { monthlyListeners: 0 } }));
});
test("public catalog, preview, signup offer, keyboard dismissal and signup form", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const media: string[] = [];
  page.on("request", (r) => {
    if (/\.m4a|\.mp4/.test(r.url())) media.push(r.url());
  });
  await mockPreviews(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "To get you started" }),
  ).toBeVisible();
  await expect
    .poll(
      () =>
        page
          .locator(".random-cover img")
          .first()
          .evaluate((i) => (i as HTMLImageElement).naturalWidth),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await finishGuestPreview(page);
  const gate = page.getByRole("dialog");
  await expect(gate).toBeVisible();
  await expect(gate.getByRole("heading")).toHaveText(
    "Keep listening with a free account",
  );
  await expect(gate.getByText("Download app")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("signup-gate.png") });
  await page.keyboard.press("Escape");
  await expect(gate).toHaveCount(0);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await finishGuestPreview(page);
  await gate.getByRole("button", { name: "Sign up for free" }).click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("What should we call you?")).toBeVisible();
  expect(media).toEqual([]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("search, artist links, most-liked sorting and removed creators", async ({
  page,
  request,
}, info) => {
  await page.goto("/artist/_aaibelll__/");
  await expect(page.locator(".artist-hero h1")).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText(
    "LET THE WORLD BURN",
  );
  if (!info.project.name.includes("desktop")) await page.getByRole("button", { name: "Search", exact: true }).last().click();
  await page.getByLabel("Search songs and creators").fill("slipping");
  await expect(
    page.getByRole("heading", { name: "Search results" }),
  ).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText(/slipping/i);
  await page.getByLabel("Clear search", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Play what you love" }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("search.png") });
  expect((await request.get("/artist/djnatron/")).status()).toBe(404);
  expect(
    (await request.get("/artist/_aaibelll__/?track=missing")).status(),
  ).toBe(404);
});
test("real login, immediate playback, navigation persistence, next and ended advance", async ({
  page,
}, info) => {
  await login(page, info.project.name.includes("desktop") ? 0 : 1);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await playing(page);
  const before = await page.locator(".current-title strong").innerText();
  const src = await page.evaluate(() => (window as any).__media[0].src);
  if (!info.project.name.includes("desktop")) await page.getByRole("button", { name: "Search", exact: true }).last().click();
  await page.getByLabel("Search songs and creators").fill("guitar");
  expect(await page.evaluate(() => (window as any).__media[0].src)).toBe(src);
  const shuffle = page
    .locator(".player-middle")
    .getByRole("button", { name: "Enable shuffle" });
  if (info.project.name.includes("desktop")) {
    await shuffle.click();
    expect(await page.locator(".current-title strong").innerText()).toBe(
      before,
    );
    await page
      .locator(".player-middle")
      .getByRole("button", { name: "Disable shuffle" })
      .click();
  }
  await page
    .locator(
      info.project.name.includes("desktop") ? ".player-middle" : ".mobile-transport",
    )
    .getByRole("button", { name: "Next song" })
    .click();
  await expect(page.locator(".current-title strong")).not.toHaveText(before);
  await playing(page);
  const second = await page.locator(".current-title strong").innerText();
  await page.evaluate(() => {
    const a = (window as any).__media[0];
    a.currentTime = a.duration - 0.4;
  });
  await expect(page.locator(".current-title strong")).not.toHaveText(second, {
    timeout: 15000,
  });
  await playing(page);
  await page.locator(".current-art").click();
  await expect(
    page.locator(
      info.project.name.includes("desktop") ? ".now-panel" : ".mobile-playing",
    ),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("now-playing.png") });
  expect(
    await page.evaluate(() =>
      (window as any).__media.every((a: HTMLAudioElement) => a.muted),
    ),
  ).toBe(true);
});
test("cloud likes, playlist creation/add/remove/rename and session survive reload", async ({
  page,
}, info) => {
  await login(page, info.project.name.includes("desktop") ? 0 : 1);
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await playing(page);
  await page.locator(".current-art").click();
  const panel = page.locator(
    info.project.name.includes("desktop") ? ".now-panel" : ".mobile-playing",
  );
  await panel.getByLabel("Save current song to playlist").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "New playlist" })
    .click();
  const name = "QA " + info.project.name + " " + Date.now();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill(name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page.locator(".playlist-hero h1")).toHaveText(name);
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".playlist-hero h1")).toHaveText(name, {
    timeout: 20000,
  });
  await page
    .getByRole("button", { name: "Edit playlist", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Name", { exact: true })
    .fill(name + " edited");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.locator(".playlist-hero h1")).toHaveText(name + " edited");
  await page
    .getByRole("listitem")
    .getByRole("button", { name: /Options for/ })
    .click();
  await page.getByRole("button", { name: "Remove from this playlist" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Let’s find something for your playlist",
    }),
  ).toBeVisible();
  await page.getByLabel("Delete playlist", { exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(
    page.locator("main").getByRole("heading", { name: "Your Library" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("likes, listener profile photos, theme and logout persist correctly", async ({
  page,
}, info) => {
  await login(page, info.project.name.includes("desktop") ? 0 : 1);
  await page.goto("/artist/_aaibelll__/");
  await expect(page.locator(".player-bar")).toBeAttached();
  const row = page.getByRole("listitem").first();
  await row.getByRole("button", { name: /Options for/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save to playlist", exact: true })
    .click();
  const liked = page
    .getByRole("dialog")
    .getByRole("button", { name: "Liked Songs", exact: true });
  await expect(liked).toBeEnabled();
  if ((await liked.getAttribute("aria-pressed")) === "false")
    await liked.click();
  await expect(liked).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("dialog").getByLabel("Close", { exact: true }).click();
  await page.goto("/playlist/liked");
  await expect(page.getByRole("listitem").first()).toContainText(
    "LET THE WORLD BURN",
  );
  await page.goto("/profile");
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Display name").fill("QA " + info.project.name);
  await editor.getByLabel("Bio", { exact: true }).fill("A test listener.");
  await editor
    .getByLabel("Profile photo")
    .setInputFiles("website/assets/coverlane-v2.png");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "QA " + info.project.name, exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('img[alt="Your profile"]')
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.reload();
  await expect(
    page.getByText("A test listener.", { exact: true }),
  ).toBeVisible();
  await page.goto("/settings");
  await page.getByLabel("Color theme").selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByLabel("Color theme").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.locator(".player-bar")).toHaveCount(0);
  await page.goto("/playlist/liked");
  await expect(
    page.getByRole("heading", { name: "Your favorites live here" }),
  ).toBeVisible();
});

test("Google login uses PKCE and keeps the selected song through the redirect", async ({
  page,
}) => {
  await mockPreviews(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Play random song", exact: true }).click();
  await finishGuestPreview(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign up for free" })
    .click();
  let destination = "";
  await page.route("**/auth/v1/authorize?**", (r) => {
    destination = r.request().url();
    return r.fulfill({
      contentType: "text/html",
      body: "<h1>Google sign-in handoff</h1>",
    });
  });
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => destination).not.toBe("");
  const url = new URL(destination);
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("code_challenge_method")).toBe("s256");
  expect(url.searchParams.get("code_challenge")).toBeTruthy();
  const callback = new URL(url.searchParams.get("redirect_to")!);
  expect(callback.origin + callback.pathname).toBe("http://127.0.0.1:4173/auth/callback");
  expect(callback.searchParams.get("returnTo")).toBe("/");
  expect(callback.searchParams.get("intent")).toBeTruthy();
});

test("native Home browses random songs, filters mixes and opens a mix after reload", async ({ page }, info) => {
  const media: string[] = [];
  page.on("request", request => { if (/\.m4a|\.mp4/.test(request.url())) media.push(request.url()); });
  await page.goto("/");
  const card = page.getByRole("region", { name: "Random song", exact: true });
  await expect(card).toBeVisible();
  const title = await card.getByRole("heading").innerText();
  await card.getByRole("button", { name: "Next random song", exact: true }).click();
  await expect(card.getByRole("heading")).not.toHaveText(title);
  await card.getByRole("button", { name: "Previous random song", exact: true }).click();
  await expect(card.getByRole("heading")).toHaveText(title);
  expect(media).toEqual([]);
  await page.getByRole("navigation", { name: "Browse Home" }).getByRole("link", { name: "Your mixes" }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "To get you started" })).toBeVisible();
  await page.locator(".home-mix-card").first().click();
  const mix = await page.locator(".playlist-hero h1").innerText();
  await page.reload();
  await expect(page.locator(".playlist-hero h1")).toHaveText(mix);
  await expect(page.getByRole("listitem")).toHaveCount(15);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("home-mix.png") });
});

test("native Home keeps its random card in sync with playback and native preferences", async ({ page, isMobile }, info) => {
  await page.route("**/rest/v1/cl_onboarding?**", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ artists: ["_aaibelll__"], sounds: ["guitar"] }) }));
  await login(page, isMobile ? 1 : 0);
  const card = page.getByRole("region", { name: "Random song", exact: true });
  await expect(page.getByRole("link", { name: "Open personal playlist Liked Songs" })).toBeVisible();
  if (isMobile) await expect(page.locator(".player-bar")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Your favorite covers" })).toBeVisible({ timeout: 15000 });
  await card.getByRole("button", { name: "Play random song", exact: true }).click();
  await playing(page);
  await expect(page.locator(".player-bar")).toBeVisible();
  const first = await card.getByRole("heading").innerText();
  await expect(page.locator(".current-title strong")).toHaveText(first);
  await card.getByRole("button", { name: "Next random song", exact: true }).click();
  await expect(card.getByRole("heading")).not.toHaveText(first);
  await playing(page);
  const second = await card.getByRole("heading").innerText();
  await expect(page.locator(".current-title strong")).toHaveText(second);
  await card.getByRole("button", { name: "Pause random song", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__media[0].paused)).toBe(true);
  await card.getByRole("button", { name: "Play random song", exact: true }).click();
  await playing(page);
  await page.getByRole("navigation", { name: "Browse Home" }).getByRole("link", { name: "Covers", exact: true }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "To get you started" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your favorite covers" })).toBeVisible();
  await playing(page);
  await page.getByRole("navigation", { name: "Browse Home" }).getByRole("link", { name: "All", exact: true }).click();
  await expect(card.getByRole("heading")).toHaveText(second);
  await card.getByRole("button", { name: "Pause random song", exact: true }).click();
  await page.screenshot({ path: info.outputPath("native-home-authenticated.png") });
  await card.getByRole("button", { name: "Expand random song", exact: true }).click();
  await expect(page.locator(isMobile ? ".mobile-playing" : ".now-panel")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("reported songs decode, seek, pause and resume without playback errors", async ({ page, request, isMobile }) => {
  const catalog = await (await request.get("/api/catalog")).json();
  const all = catalog.playlists.flatMap((p: any) => p.tracks.map((t: any) => ({ ...t, username: p.username, artist: p.name })));
  const wanted = [
    all.find((t: any) => /Treat You Better/i.test(t.title) && /Benjamin/i.test(t.artist)),
    all.find((t: any) => /Rewrite The Stars/i.test(t.title) && /기타/i.test(t.artist)),
    all.find((t: any) => /^in another life$/i.test(t.title)),
    all.find((t: any) => /LET THE WORLD BURN/i.test(t.title) && t.username === "_aaibelll__"),
  ];
  expect(wanted.every(Boolean)).toBe(true);
  await login(page, isMobile ? 1 : 0);
  for (const track of wanted) {
    await page.goto(`/artist/${track.username}/`);
    await expect(page.locator(".player-bar")).toBeAttached();
    if (isMobile) await page.getByRole("button", { name: "Search this creator", exact: true }).click();
    await page.getByLabel("Find a song in this playlist").fill(track.title);
    await page.getByRole("button", { name: `Play ${track.title}`, exact: true }).first().click();
    await playing(page);
    await expect(page.locator(".current-title strong")).toHaveText(track.title);
    await page.evaluate(() => { const a = (window as any).__media[0]; a.currentTime = Math.min(5, a.duration / 2); });
    await expect.poll(() => page.evaluate(() => (window as any).__media[0].currentTime)).toBeGreaterThan(5);
    const transport = page.locator(isMobile ? ".mobile-transport" : ".player-middle");
    await transport.getByRole("button", { name: "Pause", exact: true }).click();
    await transport.getByRole("button", { name: "Play", exact: true }).click();
    await playing(page);
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("mobile Home has a circular named logo and search focuses without shrinking its text", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "Phone header and keyboard layout");
  await page.goto("/");
  const brand = page.getByRole("link", { name: "Coverlane home", exact: true });
  await expect(brand.locator(":scope > span")).toBeVisible();
  expect(await brand.locator("img").evaluate(image => getComputedStyle(image).borderRadius)).toBe("50%");
  await expect(page.locator(".topbar input")).toHaveCount(0);
  await expect(page.locator(".signup-banner")).toBeHidden();
  await expect(page.getByText("Find something you love.")).toBeHidden();
  await page.getByRole("button", { name: "Search", exact: true }).last().click();
  const search = page.getByLabel("Search songs and creators");
  await expect(search).toBeVisible();
  await expect(page.locator(".search-page input")).toHaveCount(1);
  // iPhone Safari focus-zooms controls smaller than 16px. Keep pinch zoom enabled.
  expect(await search.evaluate(input => parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
  const scale = await page.evaluate(() => window.visualViewport?.scale);
  await search.click();
  await expect(search).toBeFocused();
  await search.fill("rewrite the stars");
  await expect(page.getByRole("heading", { name: "Search results" })).toBeVisible();
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(scale);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('meta[name="viewport"]').getAttribute("content")).not.toMatch(/user-scalable=no|maximum-scale=1/);
  await page.screenshot({ path: info.outputPath("mobile-search-focused.png") });
});

test("artist profile plays and shuffles its full catalog while tabs and playlist navigation preserve audio", async ({ page, isMobile }, info) => {
  await login(page, isMobile ? 1 : 0);
  await page.goto("/artist/christianlittleguitar/");
  await expect(page.getByRole("heading", { name: "Popular", exact: true })).toBeVisible();
  if (isMobile) await expect(page.locator(".player-bar")).toBeHidden();
  await page.locator(".track-main").first().click();
  await playing(page);
  await expect(page.locator(".current-title strong")).toHaveText("Slipping through my fingers");
  await expect(page.locator(".player-bar")).toBeVisible();
  await page.screenshot({ path: info.outputPath("artist-playing.png") });
  await page.getByRole("button", { name: "About", exact: true }).click();
  await expect(page.locator(".about-artist")).toBeVisible();
  await playing(page);
  await page.getByRole("button", { name: "Music", exact: true }).click();
  if (isMobile) {
    await page.getByRole("link", { name: "Open playlist", exact: true }).click();
    await expect(page).toHaveURL(/\?view=songs$/);
    await expect(page.locator(".current-title strong")).toHaveText("Slipping through my fingers");
    await playing(page);
    await page.goBack();
    await page.getByRole("button", { name: "Shuffle and play Christian Little", exact: true }).click();
    await expect(page.locator(".current-title strong")).not.toHaveText("Slipping through my fingers");
    await playing(page);
    await expect(page.getByRole("button", { name: "Turn off shuffle for Christian Little", exact: true })).toHaveAttribute("aria-pressed", "true");
    const shuffledTitle = await page.locator(".current-title strong").textContent();
    await page.getByRole("button", { name: "Turn off shuffle for Christian Little", exact: true }).click();
    await expect(page.getByRole("button", { name: "Shuffle and play Christian Little", exact: true })).toBeVisible();
    await expect(page.locator(".current-title strong")).toHaveText(shuffledTitle!);
    await playing(page);
  } else {
    await page.getByRole("button", { name: "Playlists", exact: true }).click();
    await page.locator(".playlist-card").first().click();
    await expect(page.locator(".current-title strong")).toHaveText("Slipping through my fingers");
    await expect(page.getByLabel("Find a song in this playlist")).toBeVisible();
    await playing(page);
  }
  if (isMobile) {
    const positions = await page.evaluate(() => {
      const player = document.querySelector(".player-bar")!.getBoundingClientRect();
      const nav = document.querySelector(".mobile-nav")!.getBoundingClientRect();
      return { playerBottom: player.bottom, navTop: nav.top, navBottom: nav.bottom, viewport: innerHeight };
    });
    expect(positions.playerBottom).toBeLessThanOrEqual(positions.navTop);
    expect(positions.navBottom).toBeLessThanOrEqual(positions.viewport);
  }
  await expect(page.getByRole("alert")).toHaveCount(0);
});
