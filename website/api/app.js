import { renderPlayer, headers } from "../lib/player.mjs";
export default async function handler(req, res) {
  headers(res, { noindex: true });
  res.statusCode = 200;
  const url = new URL(req.url, "https://coverlane.app");
  const pathname = req.query?.path || url.searchParams.get("path") || url.pathname;
  res.end(await renderPlayer({ pathname, search: url.search }));
}
