import { fetchCatalog, webCatalog } from "../lib/player.mjs";
import { catalogFailure } from "../lib/analytics.mjs";
export function catalogHandler(load = fetchCatalog) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("X-Robots-Tag", "noindex");
    try {
      const params = new URL(req.url, 'https://coverlane.app').searchParams;
      const name = params.get('username');
      if (name !== null && !/^[a-zA-Z0-9._]{1,30}$/.test(name)) throw Object.assign(new Error(), { status: 404 });
      const catalog = await load(`/api/web-library${name ? `?username=${encodeURIComponent(name)}` : params.get('view') === 'home' ? '?view=home' : ''}`);
      res.statusCode = 200;
      res.end(JSON.stringify(webCatalog(catalog)));
    } catch (error) {
      res.statusCode = error.status === 404 ? 404 : 503;
      res.end(JSON.stringify({ error: "Catalog unavailable." }));
      if (res.statusCode === 503) await catalogFailure("catalog");
    }
  };
}
export default catalogHandler();
