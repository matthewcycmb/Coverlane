import { fetchCatalog, webCatalog } from "../lib/player.mjs";
import { catalogFailure } from "../lib/analytics.mjs";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    res.statusCode = 200;
    res.end(JSON.stringify(webCatalog(await fetchCatalog("/api/web-library"))));
  } catch {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: "Catalog unavailable." }));
    await catalogFailure("catalog");
  }
}
