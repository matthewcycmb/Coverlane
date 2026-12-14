import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { captureAudio, finishGuestPreview, serveWave } from "./preview-fixture";
import { renderPlayer, webCatalog } from "../lib/player.mjs";
import legal from '../legal.config.json' with { type: 'json' };

const artist = {
  username: "auth_return_artist", name: "Return artist", avatar: "/assets/coverlane-mark-v2.png",
  followers: "10K", monthlyListeners: 5, creatorPlaylists: [],
  tracks: Array.from({ length: 24 }, (_, i) => ({
    id: String(i + 1), title: `Return song ${String(i + 1).padStart(2, "0")}`,
    artwork: "/assets/coverlane-mark-v2.png", duration: 30, likeCount: 24000 - i,
  })),
};
const catalog = { playlists: [artist] };
const profilePath = `/artist/${artist.username}/?view=songs&source=creator`;
const user = {
  id: "11111111-2222-4333-8444-555555555555", aud: "authenticated", role: "authenticated",
  email: "auth-navigation@example.invalid", app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Navigation check", terms_version: legal.termsVersion }, created_at: "2026-12-02T00:00:00Z",
};

async function fixture(context: BrowserContext, origin: string, options: { confirmEmail?: boolean; streamError?: boolean; rejectFirstPassword?: boolean; needsTerms?: boolean } = {}) {
  await context.addInitScript(() => localStorage.setItem('coverlane-analytics-opt-out', '1'));
  let account = {...user, user_metadata: {...user.user_metadata, terms_version: options.needsTerms ? '' : legal.termsVersion}};
  const acknowledgments: any[] = [];
  await captureAudio(context);
  const streams: string[] = [], confirmations: string[] = [];
  let rejectedPassword = false;
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const jwt = [
    { alg: "HS256", typ: "JWT" }, { sub: user.id, aud: "authenticated", role: "authenticated", exp: expires },
  ].map(value => Buffer.from(JSON.stringify(value)).toString("base64url")).join(".") + ".test-signature";
  const session = { access_token: jwt, refresh_token: "fixture-refresh", token_type: "bearer", expires_in: 3600, expires_at: expires, user: account };
  await context.route(`${origin}/**`, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/catalog") return route.fulfill({ json: webCatalog(catalog) });
    if (url.pathname === "/auth-test.wav") return serveWave(route);
    if (route.request().isNavigationRequest()) return route.fulfill({
      contentType: "text/html", body: await renderPlayer({ catalog, pathname: url.pathname, search: url.search }),
    });
    return route.continue();
  });
  // Exercise the real Supabase client and app; replace the service responses so
  // navigation checks never create accounts, send email or write listener data.
  await context.route("https://*.supabase.co/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/auth/v1/signup") {
      confirmations.push(url.searchParams.get("redirect_to") || "");
      return route.fulfill({ json: options.confirmEmail ? user : session });
    }
    if (url.pathname === "/auth/v1/token") {
      if (options.rejectFirstPassword && !rejectedPassword && url.searchParams.get("grant_type") === "password") {
        rejectedPassword = true;
        return route.fulfill({ status: 400, json: { code: "invalid_credentials", msg: "Invalid login credentials" } });
      }
      return route.fulfill({ json: session });
    }
    if (url.pathname === "/auth/v1/recover") {
      confirmations.push(url.searchParams.get("redirect_to") || "");
      return route.fulfill({ json: {} });
    }
    if (url.pathname === "/auth/v1/user") {
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON(); acknowledgments.push(body);
        account = {...account, user_metadata: {...account.user_metadata, ...body.data}};
      }
      return route.fulfill({ json: account });
    }
    if (url.pathname === "/rest/v1/rpc/cl_listener_library") return route.fulfill({ json: {
      profile: null, playlists: [], likes: [], follows: [], history: [], searches: [],
    } });
    if (url.pathname.endsWith("/web-player/preview")) return route.fulfill({ json: { audio: `${origin}/auth-test.wav`, video: null, preview: true, expiresAt: Date.now() + 600000 } });
    if (url.pathname.endsWith("/web-player/stream")) {
      streams.push(route.request().postDataJSON().id);
      if (options.streamError) return route.fulfill({ status: 503, json: { error: "Try this song again." } });
      return route.fulfill({ json: { audio: `${origin}/auth-test.wav`, video: null, expiresAt: Date.now() + 1800000 } });
    }
    return route.fulfill({ json: {} });
  });
  return { streams, confirmations, acknowledgments };
}

test('an account without current terms requires an explicit acknowledgment before returning to music', async ({page, context, baseURL}, testInfo) => {
  const {acknowledgments, streams} = await fixture(context, baseURL!, {needsTerms:true});
  await page.goto('/login');
  await page.locator('input[type=email]').fill('auth-navigation@example.invalid');
  await page.locator('input[type=password]').fill('Fixture-password-123');
  await page.locator('form').getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Before you continue'})).toBeVisible();
  await expect(page.locator('.legal-acceptance .checkbox-label span')).toHaveCSS('font-size','14px');
  await page.screenshot({path:testInfo.outputPath('legal-acceptance.png')});
  await page.getByRole('button',{name:'Agree and continue'}).click();
  expect(acknowledgments).toEqual([]); expect(streams).toEqual([]);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Agree and continue'}).click();
  await expect(page.getByRole('heading',{name:'Before you continue'})).toHaveCount(0);
  expect(acknowledgments).toHaveLength(1);
  expect(acknowledgments[0].data).toEqual({terms_version:legal.termsVersion});
});

async function enterFromSong(page: Page, mode: "login" | "signup", route = profilePath) {
  await page.goto(route);
  await page.locator(".track-row button").first().waitFor();
  await page.evaluate(() => (innerWidth <= 650 ? document.scrollingElement : document.querySelector("main"))!.scrollTo({ top: 450, behavior: "instant" }));
  await page.locator(".track-row").nth(3).getByRole("button", { name: "Play Return song 04", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const top = await pageScrollTop(page);
  await finishGuestPreview(page);
  await page.getByRole("dialog").getByRole("button", { name: mode === "signup" ? "Sign up for free" : "Log in", exact: true }).click();
  return top;
}

function pageScrollTop(page: Page) {
  return page.evaluate(() => innerWidth <= 650 ? scrollY : document.querySelector("main")!.scrollTop);
}

test("login from the leaderboard returns to the leaderboard", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  await page.goto("/leaderboard");
  await page.locator(".seo-shell").waitFor({ state: "detached" });
  await page.locator(".account-nav").getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?.*returnTo=%2Fleaderboard/);
  await submitAuth(page, "login");
  await expect(page).toHaveURL(baseURL! + "/leaderboard");
  await expect(page.getByRole("heading", { name: "Creator leaderboard", exact: true })).toBeVisible();
});

async function submitAuth(page: Page, mode: "login" | "signup") {
  if (mode === "signup") {
    await page.getByLabel("What should we call you?").fill("Navigation check");
    await page.getByRole("checkbox").check();
  }
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("Navigation-test-123!");
  await page.locator("form").getByRole("button", { name: mode === "signup" ? "Sign up" : "Log in", exact: true }).click();
}

for (const mode of ["login", "signup"] as const) {
  test(`${mode} returns to the selected artist and song instead of Home`, async ({ page, context, baseURL, isMobile }) => {
    const service = await fixture(context, baseURL!);
    const scrollTop = await enterFromSong(page, mode);
    await submitAuth(page, mode);
    await expect(page).toHaveURL(baseURL! + profilePath);
    await expect(page.locator(".artist-hero h1")).toHaveText(artist.name + (new URL(page.url()).searchParams.get("view") === "songs" ? "'s playlist" : ""));
    await expect(page.locator(".player-bar .current-title strong")).toHaveText("Return song 04");
    await expect.poll(() => service.streams.includes("4")).toBe(true);
    expect(scrollTop).toBeGreaterThan(0);
    await expect.poll(() => pageScrollTop(page)).toBeCloseTo(scrollTop, 0);
    if (isMobile) {
      // Collapsing/expanding browser chrome must leave the selected player
      // immediately above navigation, with no extra black band or overlap.
      for (const height of [664, 844, 750]) {
        await page.setViewportSize({ width: 390, height });
        const player = await page.locator(".player-bar").boundingBox();
        const nav = await page.locator(".mobile-nav").boundingBox();
        expect(player!.y + player!.height).toBeCloseTo(nav!.y, 0);
        expect(nav!.y + nav!.height).toBeCloseTo(height, 0);
        expect(player!.height).toBe(64);
      }
    }
    expect(await page.evaluate(() => sessionStorage.getItem("coverlane-intent"))).toBeNull();
  });
}

test("switching auth forms, reload and a failed attempt retain the originating profile", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!, { rejectFirstPassword: true });
  await enterFromSong(page, "signup");
  await page.locator(".auth-switch").getByRole("button", { name: "Log in", exact: true }).click();
  await page.reload();
  await submitAuth(page, "login");
  await expect(page.getByRole("alert")).toContainText("Invalid login credentials");
  expect(new URL(page.url()).pathname).toBe("/login");
  await submitAuth(page, "login");
  await expect(page).toHaveURL(baseURL! + profilePath);
  await expect(page.locator(".current-title strong")).toHaveText("Return song 04");
  await page.goBack();
  await expect(page).toHaveURL(baseURL! + profilePath);
});

test("header login returns to the profile without starting an unselected song", async ({ page, context, baseURL }) => {
  const service = await fixture(context, baseURL!);
  await page.goto(profilePath);
  await page.locator(".topbar").getByRole("button", { name: "Log in", exact: true }).click();
  await submitAuth(page, "login");
  await expect(page).toHaveURL(baseURL! + profilePath);
  await expect(page.locator(".artist-hero h1")).toHaveText(artist.name + (new URL(page.url()).searchParams.get("view") === "songs" ? "'s playlist" : ""));
  expect(service.streams).toEqual([]);
});

test("Google PKCE completion returns to the original mobile or desktop profile", async ({ page, context, baseURL }) => {
  const service = await fixture(context, baseURL!);
  const original = `/artist/${artist.username}/`;
  await enterFromSong(page, "login", original);
  let callback = "";
  await context.route("**/auth/v1/authorize?**", route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("code_challenge_method")).toBe("s256");
    callback = url.searchParams.get("redirect_to")!;
    return route.fulfill({ contentType: "text/html", body: "<h1>Provider handoff</h1>" });
  });
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("heading", { name: "Provider handoff" })).toBeVisible();
  const returned = new URL(callback);
  expect(returned.searchParams.get("returnTo")).toBe(original);
  returned.searchParams.set("code", "fixture-google-code");
  await page.goto(returned.href);
  await expect(page).toHaveURL(baseURL! + original);
  await expect(page.locator(".artist-hero h1")).toHaveText(artist.name + (new URL(page.url()).searchParams.get("view") === "songs" ? "'s playlist" : ""));
  await expect(page.locator(".current-title strong")).toHaveText("Return song 04");
  expect(service.streams.filter(id => id === "4")).toHaveLength(1);
});

test("email confirmation in a new tab restores the profile and its selected song", async ({ page, context, baseURL }) => {
  const service = await fixture(context, baseURL!, { confirmEmail: true });
  const sharedProfile = `/artist/${artist.username}/?track=4`;
  await page.goto(sharedProfile);
  await finishGuestPreview(page);
  await page.getByRole("dialog").getByRole("button", { name: "Sign up for free", exact: true }).click();
  await submitAuth(page, "signup");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const callback = new URL(service.confirmations[0]);
  expect(callback.searchParams.get("returnTo")).toBe(sharedProfile);
  callback.searchParams.set("code", "fixture-confirmation-code");
  const confirmed = await context.newPage();
  await confirmed.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    (window as any).__playAttempts = 0;
    HTMLMediaElement.prototype.play = function () { (window as any).__playAttempts++; return play.call(this); };
  });
  await confirmed.goto(callback.href);
  await expect(confirmed).toHaveURL(baseURL! + sharedProfile);
  await expect(confirmed.locator(".artist-hero h1")).toHaveText(artist.name + (new URL(confirmed.url()).searchParams.get("view") === "songs" ? "'s playlist" : ""));
  await expect(confirmed.locator(".current-title strong")).toHaveText("Return song 04");
  await expect.poll(() => service.streams.filter(id => id === "4")).toHaveLength(1);
  // A new OAuth/email-return document has no media gesture. Restore the song
  // ready to play; the first explicit tap must start the real audio.
  await expect(confirmed.locator('.player-bar').getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  expect(await confirmed.evaluate(() => (window as any).__playAttempts)).toBe(0);
  expect(await confirmed.evaluate(() => (window as any).__previewAudio[0].paused)).toBe(true);
  await confirmed.locator('.player-bar').getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => confirmed.evaluate(() => (window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  await confirmed.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(confirmed.locator(".now-panel")).toHaveCount(0);
  await expect.poll(() => confirmed.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("coverlane-auth-intent:")).length)).toBe(0);
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page).toHaveURL(baseURL! + sharedProfile);
  expect(await page.evaluate(() => sessionStorage.getItem("coverlane-intent"))).toBeNull();
  expect(service.streams.filter(id => id === "4")).toHaveLength(1);
});

test("password recovery keeps its own screen before returning to the artist", async ({ page, context, baseURL }) => {
  const service = await fixture(context, baseURL!);
  await enterFromSong(page, "login");
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const callback = new URL(service.confirmations[0]);
  expect(callback.searchParams.get("next")).toBe("recover");
  callback.searchParams.set("code", "fixture-recovery-code");
  await page.goto(callback.href);
  await expect(page.getByRole("heading", { name: "Choose a new password." })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("Recovered-password-123!");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(baseURL! + profilePath);
});

test("a stream failure after sign-in leaves the user on the artist page", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!, { streamError: true });
  await enterFromSong(page, "login");
  await submitAuth(page, "login");
  await expect(page).toHaveURL(baseURL! + profilePath);
  await page.locator('.player-bar').getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Try this song again.");
  await expect(page).toHaveURL(baseURL! + profilePath);
  await expect(page.locator(".artist-hero h1")).toHaveText(artist.name + (new URL(page.url()).searchParams.get("view") === "songs" ? "'s playlist" : ""));
});

test("an external return URL falls back to Home", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  await page.goto("/login?returnTo=" + encodeURIComponent("//example.invalid/"));
  await submitAuth(page, "login");
  await expect(page).toHaveURL(baseURL! + "/");
});

const instagramAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 360.0.0.0";

test("Android Instagram offers Chrome with the same safe fallback link", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  await context.addInitScript(() => Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.0" }));
  await enterFromSong(page, "login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const href = await page.getByRole("link", { name: "Open Chrome", exact: true }).getAttribute("href");
  expect(href).toContain("package=com.android.chrome;");
  expect(href).toContain("S.browser_fallback_url=" + encodeURIComponent(page.url()));
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(profilePath);
});

test("an invalid handoff cannot start Google or lock the email form", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  let authorizations = 0;
  await context.route("**/auth/v1/authorize?**", route => { authorizations++; return route.fulfill({ body: "Unexpected handoff" }); });
  const path = "/login?handoff=google&returnTo=" + encodeURIComponent("//example.invalid/");
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
  await expect(page).toHaveURL(baseURL! + path);
  expect(authorizations).toBe(0);
});

test("Instagram offers a browser handoff before Google and keeps email available", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  await context.addInitScript(agent => Object.defineProperty(navigator, "userAgent", { value: agent }), instagramAgent);
  let authorizations = 0;
  await context.route("**/auth/v1/authorize?**", route => { authorizations++; return route.fulfill({ body: "Unexpected embedded Google login" }); });
  await enterFromSong(page, "signup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("heading", { name: "Choose your Google account in Safari" })).toBeVisible();
  const safari = page.getByRole("link", { name: "Open Safari", exact: true });
  await expect(safari).toHaveAttribute("href", /^instagram:\/\/extbrowser\/\?url=/);
  const destination = new URL((await safari.getAttribute("href"))!).searchParams.get("url");
  expect(destination).toBe(page.url());
  await expect(page.getByText(/Instagram uses its own browser/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy link", exact: true })).toBeVisible();
  await expect(page.getByLabel("Email address", { exact: true })).toBeVisible();
  expect(authorizations).toBe(0);
  expect(new URL(page.url()).searchParams.get("handoff")).toBe("google");
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(profilePath);
  // A desktop test runner cannot launch an iOS app. Exercise the actual tap
  // without invoking the OS, and confirm an ignored launch has a useful fallback.
  await safari.evaluate(el => el.addEventListener("click", event => event.preventDefault()));
  await safari.click();
  await expect(page.getByText(/Tap the ••• menu/)).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("Clipboard unavailable")) } }));
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Select and copy");
  await expect(page.getByRole("textbox", { name: "Sign-in link" })).toHaveValue(page.url());
});

test("a fresh external browser creates its own Google flow and restores the song", async ({ page, context, browser, baseURL }) => {
  await fixture(context, baseURL!);
  await context.addInitScript(agent => Object.defineProperty(navigator, "userAgent", { value: agent }), instagramAgent);
  await enterFromSong(page, "signup");
  const originalIntent = new URL(page.url()).searchParams.get("intent");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("link", { name: "Open Safari", exact: true })).toBeVisible();
  const destination = page.url(); // The app's Open in browser menu opens this URL too.
  const external = await browser.newContext({ viewport: page.viewportSize()! });
  try {
    const service = await fixture(external, baseURL!);
    let callback = "";
    await external.route("**/auth/v1/authorize?**", route => {
      const auth = new URL(route.request().url());
      expect(auth.searchParams.get("prompt")).toBe("select_account");
      expect(auth.searchParams.get("code_challenge_method")).toBe("s256");
      callback = auth.searchParams.get("redirect_to")!;
      return route.fulfill({ contentType: "text/html", body: "<h1>Choose an account</h1>" });
    });
    const outside = await external.newPage();
    await outside.goto(destination);
    await expect(outside.getByRole("heading", { name: "Choose an account" })).toBeVisible();
    const returned = new URL(callback);
    expect(returned.searchParams.get("returnTo")).toBe(profilePath);
    expect(returned.searchParams.get("intent")).not.toBe(originalIntent);
    returned.searchParams.set("code", "fresh-browser-google-code");
    await outside.goto(returned.href);
    await expect(outside).toHaveURL(baseURL! + profilePath);
    await expect(outside.locator(".current-title strong")).toHaveText("Return song 04");
    expect(service.streams.filter(id => id === "4")).toHaveLength(1);
    await outside.locator(".player-bar").getByRole("button", { name: "Next song", exact: true }).click();
    await expect(outside.locator(".current-title strong")).toHaveText("Return song 05");
  } finally { await external.close(); }
});
