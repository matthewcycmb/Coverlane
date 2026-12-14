import { fetchCatalog, renderPlayer, renderCatalogChunk, headers } from "../lib/player.mjs";
import { catalogFailure } from "../lib/analytics.mjs";
export function homeHandler(load = fetchCatalog) {
  return async function handler(req, res) {
    headers(res);
    const search = new URL(req.url, "https://coverlane.app").search;
    // Send the shell, styles and player before waiting on the database.
    res.statusCode = 200;
    res.write(await renderPlayer({ search, streaming: true }));
    res.flushHeaders?.();
    try {
      res.end(
        await renderCatalogChunk({ catalog: await load("/api/web-library?view=home"), search }),
      );
    } catch {
      res.end(
        await renderCatalogChunk({
          search,
          error: "The catalog is temporarily unavailable. Please retry.",
        }),
      );
      await catalogFailure("home");
    }
  };
}
export default homeHandler();
