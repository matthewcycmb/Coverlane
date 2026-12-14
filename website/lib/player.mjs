import { readFile } from "node:fs/promises";
import { fetchCatalog, apiOrigin } from "./render.mjs";
import { describePage, PRIVATE_ROBOTS } from "./page-meta.mjs";
import { metadataTags, structuredData, siteIdentity, publicSnapshot, jsonData } from "./seo.mjs";
import { appLinkMetadata } from './app-links.mjs';
const root = new URL("../", import.meta.url);
const escape = (s) =>
  String(s || "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function webCatalog(data) {
  return {
    ...(data.scope ? { scope: data.scope } : {}),
    ...(data.view === 'home' ? { view: 'home' } : {}),
    playlists: (data.playlists || []).map((p) => ({
      username: p.username,
      name: p.name,
      avatar: p.avatar,
      banner: p.banner,
      playlistName: p.playlistName,
      playlistCover: p.playlistCover,
      biography: p.biography,
      followers: p.followers,
      tiktokFollowers: Number.isSafeInteger(p.tiktokFollowers) && p.tiktokFollowers >= 0 ? p.tiktokFollowers : undefined,
      monthlyListeners: p.monthlyListeners || 0,
      discoveryEngagement: p.discoveryEngagement,
      creatorPlaylists: p.creatorPlaylists || [],
      tracks: (p.tracks || []).map((t) => ({
        id: t.id,
        title: t.title,
        artwork: t.artwork,
        duration: t.duration,
        likeCount: t.likeCount,
        viewCount: t.viewCount,
        creatorUsername: p.username,
        rankingMetric: p.username === '_bloodydrums_' ? 'views' : undefined,
        color: t.color,
        sourceUrl: t.sourceUrl,
        hasVideo: t.hasVideo ?? !!t.video,
        publishedAt: t.publishedAt,
      })),
    })),
    artwork: data.artwork,
  };
}
export async function renderPlayer({
  catalog = null,
  artist = null,
  error,
  pathname = artist ? `/artist/${artist.username}/` : "/",
  search = "",
  streaming = false,
} = {}) {
  const config = JSON.parse(
    await readFile(new URL("config.json", root), "utf8"),
  );
  const auth = JSON.parse(
    await readFile(new URL("auth.config.json", root), "utf8"),
  );
  const publicCatalog = catalog ? webCatalog(catalog) : null;
  const page = describePage(publicCatalog, pathname, search, config.siteUrl);
  if (error) {
    page.robots = PRIVATE_ROBOTS;
    page.kind = "missing";
    page.name = "The catalog is temporarily unavailable.";
    page.title = "Catalog temporarily unavailable | Coverlane";
  }
  const data = JSON.stringify({
    catalog: publicCatalog,
    config: { ...auth, apiOrigin, siteUrl: config.siteUrl, appStoreUrl: config.appStoreUrl, installUrl: config.appStoreReleased ? config.appStoreUrl : config.installUrl },
    error,
    streaming,
  }).replace(/</g, "\\u003c");
  // Brand identity belongs in the first response, even while songs are loading.
  const schema = streaming ? siteIdentity(config.siteUrl) : structuredData(page, publicCatalog, config.siteUrl, apiOrigin);
  // Use Safari's standard safe viewport, matching the mobile Spotify reference.
  // Edge-to-edge cover mode makes the bottom inset change with browser chrome.
  return `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#121212"><meta name="referrer" content="strict-origin-when-cross-origin">${metadataTags(page, config.siteUrl, apiOrigin)}${appLinkMetadata(pathname, search, config)}<link rel="icon" type="image/png" sizes="120x120" href="/assets/coverlane-mark-v2.png"><link rel="apple-touch-icon" href="/assets/coverlane-mark-v2.png"><link rel="preconnect" href="${escape(auth.supabaseUrl)}" crossorigin><link rel="preload" href="/assets/fonts/figtree-latin-variable.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/player.css"><link rel="preload" href="/player.js" as="script">${schema ? `<script type="application/ld+json" id="${streaming ? 'site-schema' : 'page-schema'}" data-canonical="${escape(page.canonical)}">${jsonData(schema)}</script>` : ''}${streaming ? '<style>#server-catalog{display:none}</style><noscript><style>#web-player{display:none}#server-catalog{display:block}</style></noscript>' : ''}</head><body><div id="web-player">${publicSnapshot(page, publicCatalog, config.siteUrl, apiOrigin)}</div><script type="application/json" id="web-player-data">${data}</script><script src="/player.js"></script>${streaming ? '' : '</body></html>'}`;
}
export async function renderCatalogChunk({ catalog = null, error, search = "" } = {}) {
  const config = JSON.parse(await readFile(new URL("config.json", root), "utf8"));
  const publicCatalog = catalog ? webCatalog(catalog) : null;
  const page = describePage(publicCatalog, "/", search, config.siteUrl);
  const schema = error ? null : structuredData(page, publicCatalog, config.siteUrl, apiOrigin, { includeSiteIdentity: false });
  const snapshot = error
    ? '<main class="fatal"><h1>The catalog is temporarily unavailable.</h1><a href="/">Retry</a></main>'
    : publicSnapshot(page, publicCatalog, config.siteUrl, apiOrigin);
  // The marker follows the JSON's closing tag: never parse a partial script.
  return `<div id="server-catalog">${snapshot}</div>${schema ? `<script type="application/ld+json" id="page-schema" data-canonical="${escape(page.canonical)}">${jsonData(schema)}</script>` : ''}<script type="application/json" id="web-catalog-data">${jsonData({ catalog: publicCatalog, error })}</script><span hidden id="web-catalog-ready"></span></body></html>`;
}
export function headers(res, { noindex = false } = {}) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (noindex) res.setHeader("X-Robots-Tag", "noindex, follow");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' https://us-assets.i.posthog.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; media-src 'self' blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://us.i.posthog.com https://us-assets.i.posthog.com; font-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  );
}
export { fetchCatalog };
