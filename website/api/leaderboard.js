import { fetchCatalog, renderPlayer, headers } from "../lib/player.mjs";
import { catalogFailure } from "../lib/analytics.mjs";

export function leaderboardHandler(load = fetchCatalog) {
  return async function handler(req, res) {
    headers(res);
    try {
      const catalog = await load("/api/web-library");
      res.statusCode = 200;
      res.end(await renderPlayer({ catalog, pathname: "/leaderboard" }));
    } catch {
      res.statusCode = 503;
      res.setHeader("Retry-After", "30");
      res.setHeader("X-Robots-Tag", "noindex, follow");
      res.end(await renderPlayer({ pathname: "/leaderboard", error: "Rankings are temporarily unavailable. Please retry." }));
      await catalogFailure("leaderboard");
    }
  };
}
export default leaderboardHandler();
