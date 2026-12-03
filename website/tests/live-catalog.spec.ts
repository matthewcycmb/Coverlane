import { test, expect } from "@playwright/test";
test.setTimeout(180000);
test("all current creator links render live metadata without exposing media streams", async ({
  request,
  page,
}, info) => {
  const catalog = await (await request.get("/api/catalog")).json();
  expect(catalog.playlists.length).toBeGreaterThan(10);
  for (const artist of catalog.playlists) {
    const res = await request.get(`/artist/${artist.username}/`);
    expect(res.status()).toBe(200);
    const html = await res.text();
    const boot = JSON.parse(
      html.match(
        /<script type="application\/json" id="web-player-data">(.*?)<\/script>/s,
      )![1],
    );
    const current = boot.catalog.playlists.find(
      (p: any) => p.username === artist.username,
    );
    expect(current.tracks.length).toBe(artist.tracks.length);
    expect(
      current.tracks.every(
        (t: any) => t.duration >= 20 && (artist.username === '_bloodydrums_' ? t.rankingMetric === 'views' && Number.isSafeInteger(t.viewCount) : t.likeCount >= 1000) && !t.audio && !t.video,
      ),
    ).toBe(true);
    expect(html).toContain(`https://coverlane.app/artist/${artist.username}/`);
  }
  await page.goto("/?view=artists");
  await expect(page.locator(".creator-card")).toHaveCount(
    catalog.playlists.length,
  );
  await page.locator(".creator-card").first().click();
  await expect
    .poll(
      () =>
        page
          .locator(".artist-avatar")
          .evaluate((i: HTMLImageElement) => i.naturalWidth),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("creator.png") });
});
