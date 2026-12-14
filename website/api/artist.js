import { fetchCatalog, renderPlayer, headers } from "../lib/player.mjs";
import { catalogFailure } from "../lib/analytics.mjs";
export function artistHandler(load = fetchCatalog) {
  return async (req, res) => {
    headers(res);
    try {
      const url = new URL(req.url, "https://coverlane.app");
      const username =
        req.query?.username ||
        url.searchParams.get("username") ||
        url.pathname.match(/^\/artist\/([^/]+)\/?$/)?.[1];
      if (
        typeof username !== "string" ||
        !/^[a-zA-Z0-9._]{1,30}$/.test(username)
      )
        throw Object.assign(new Error(), { status: 404 });
      const catalog = await load(`/api/web-library?username=${encodeURIComponent(username)}`),
        artist = catalog.playlists.find((p) => p.username === username);
      if (!artist) throw Object.assign(new Error(), { status: 404 });
      if (
        url.searchParams.get("track") &&
        !artist.tracks.some((t) => t.id === url.searchParams.get("track"))
      )
        throw Object.assign(new Error(), { status: 404 });
      if (
        url.searchParams.get("playlist") &&
        !artist.creatorPlaylists?.some(
          (p) => p.id === url.searchParams.get("playlist"),
        )
      )
        throw Object.assign(new Error(), { status: 404 });
      res.statusCode = 200;
      res.end(await renderPlayer({ catalog, artist, search: url.search }));
    } catch (e) {
      res.statusCode = e.status === 404 ? 404 : 503;
      res.setHeader("X-Robots-Tag", "noindex, follow");
      if (res.statusCode === 503) res.setHeader("Retry-After", "60");
      res.end(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page unavailable | Coverlane</title><meta name="robots" content="noindex, follow"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/assets/coverlane-mark-v2.png"><link rel="stylesheet" href="/player.css"></head><body><main class="fatal"><h1>' +
          (res.statusCode === 404
            ? "This creator or song is no longer available."
            : "The catalog is temporarily unavailable.") +
          '</h1><p><a href="/">Explore Coverlane</a></p></main></body></html>',
      );
      if (res.statusCode === 503) await catalogFailure("artist");
    }
  };
}
export default artistHandler();
