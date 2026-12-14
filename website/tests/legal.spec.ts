import { test, expect } from "@playwright/test";
import legal from "../legal.config.json" with { type: "json" };

const profilePath = "/artist/_aaibelll__/";
const pages = [
  ["privacy", "Privacy Policy"],
  ["cookies", "Cookies & Storage"],
  ["terms", "Terms of Service"],
  ["copyright", "Copyright Policy"],
];
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('coverlane-analytics-opt-out', '1'));
});

test("legal pages render confirmed details, complete content, and working section links", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [slug, title] of pages) {
    const response = await page.goto(`/${slug}/`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(`${title} · Coverlane`);
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
    await expect(page.locator(".legal-article")).toContainText(
      legal.operatorName,
    );
    await expect(page.locator(".legal-article")).toContainText(
      legal.contactEmail,
    );
    await expect(page.locator("time")).toHaveAttribute(
      "datetime",
      ['privacy', 'cookies'].includes(slug) ? legal.privacyEffectiveDate : legal.effectiveDate,
    );
    expect(await page.locator("body").innerText()).not.toContain("{{");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(17, 17, 17)",
    );
    await expect(page.locator('[aria-current="page"]')).toHaveAttribute(
      "href",
      `/${slug}/`,
    );
    for (const anchor of await page.locator(".contents nav a").all()) {
      const href = await anchor.getAttribute("href");
      expect(href).toMatch(/^#[a-z-]+$/);
      await expect(page.locator(href!)).toHaveCount(1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${slug}.png`) });
  }
  expect(errors).toEqual([]);
});

test("homepage and profile footers link to all published policies", async ({
  page,
}) => {
  for (const source of ["/", profilePath]) {
    await page.goto(source);
    const nav = page
      .getByRole("navigation", { name: "Legal", exact: true })
      .last();
    for (const [slug] of pages)
      await expect(nav.locator(`a[href="/${slug}/"]`)).toHaveCount(1);
    await nav.getByRole("link", { name: "Privacy", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Privacy Policy", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Legal documents" })
      .getByRole("link", { name: "Terms", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Terms of Service", exact: true }),
    ).toBeVisible();
  }
});

test("track copyright reports carry the correct work and source without sending a message", async ({
  page,
}) => {
  await page.goto(profilePath);
  const profile = JSON.parse(
    (await page.locator("#web-player-data").textContent()) || "{}",
  ).catalog.playlists.find(
    (p: { username: string }) => p.username === "_aaibelll__",
  );
  const track = profile.tracks[0];
  await page
    .getByRole("button", { name: `Options for ${track.title}`, exact: true })
    .click();
  await page
    .getByRole("link", { name: "Report copyright issue", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(
      `/copyright/\\?artist=${profile.username}&track=${track.id}#report$`,
    ),
  );
  await expect(page.locator("#report-context")).toBeVisible();
  await expect(page.locator("#report-title")).toContainText(track.title);
  const songifyUrl = `http://127.0.0.1:4173${profilePath}?track=${track.id}`;
  await expect(page.locator("#report-content-link")).toHaveAttribute(
    "href",
    songifyUrl,
  );
  const mailto = new URL(
    (await page.locator("#report-email-button").getAttribute("href"))!,
  );
  expect(mailto.protocol).toBe("mailto:");
  expect(mailto.pathname).toBe(legal.contactEmail);
  expect(mailto.searchParams.get("body")).toContain(songifyUrl);
  expect(mailto.searchParams.get("body")).toContain(track.sourceUrl);
  expect(mailto.searchParams.get("subject")).toBe("Coverlane copyright report");
  expect(mailto.search).toContain("subject=Coverlane%20copyright%20report");
  await expect(
    page.getByText("This opens your email app.", { exact: false }),
  ).toBeVisible();
});

test("artist-level reports select the artist and unrecognized track parameters stay inert", async ({
  page,
}) => {
  await page.goto(profilePath);
  await page
    .getByRole("button", { name: "Profile options", exact: true })
    .click();
  await page.getByRole("link", { name: "Report a rights concern" }).click();
  await expect(page.locator("#report-title")).toContainText("artist profile");
  await expect(page.locator("#report-content-link")).toHaveAttribute(
    "href",
    `http://127.0.0.1:4173${profilePath}`,
  );
  const payload = '<img src=x onerror="window.reportInjection=true">';
  await page.goto(`/copyright/?track=${encodeURIComponent(payload)}`);
  await expect(page.locator("#report-context")).toBeHidden();
  expect(await page.evaluate(() => "reportInjection" in window)).toBe(false);
  expect(await page.locator("body").innerText()).not.toContain(payload);
  await expect(page.locator("#report-email-button")).toHaveAttribute(
    "href",
    new RegExp(`^mailto:${legal.contactEmail.replace(".", "\\.")}`),
  );
});

test("legal content and email reports remain usable at 320px without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 740 },
  });
  const page = await context.newPage();
  for (const [slug, title] of pages) {
    await page.goto(`http://127.0.0.1:4173/${slug}/`);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  }
  await expect(page.locator("#report-email-button")).toHaveAttribute(
    "href",
    /^mailto:/,
  );
  await expect(page.locator("#report-email-button")).toHaveAttribute(
    "href",
    /subject=Coverlane%20copyright%20report&body=/,
  );
  await expect(page.locator(".legal-article")).toContainText(
    legal.contactEmail,
  );
  await context.close();
});
