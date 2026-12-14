import { fetchCatalog, renderPlayer, headers } from '../lib/player.mjs';
import { catalogFailure } from '../lib/analytics.mjs';
export function playlistHandler(load = fetchCatalog) {
  return async (req, res) => {
    headers(res);
    const url = new URL(req.url, 'https://coverlane.app');
    const username = req.query?.username || url.searchParams.get('username') || url.pathname.match(/^\/playlist\/artist\/([^/]+)\/?$/)?.[1];
    try {
      if (typeof username !== 'string' || !/^[a-zA-Z0-9._]{1,30}$/.test(username)) throw Object.assign(new Error(), { status: 404 });
      const catalog = await load(`/api/web-library?username=${encodeURIComponent(username)}`);
      if (!catalog.playlists.some((p) => p.username === username && p.tracks.length)) throw Object.assign(new Error(), { status: 404 });
      res.statusCode = 200;
      res.end(await renderPlayer({ catalog, pathname: `/playlist/artist/${username}` }));
    } catch (error) {
      res.statusCode = error.status === 404 ? 404 : 503;
      res.setHeader('X-Robots-Tag', 'noindex, follow');
      if (res.statusCode === 503) res.setHeader('Retry-After', '60');
      res.end(await renderPlayer({ pathname: `/playlist/artist/${username || 'missing'}`, ...(res.statusCode === 503 ? { error: 'The catalog is temporarily unavailable.' } : {}) }));
      if (res.statusCode === 503) await catalogFailure('playlist');
    }
  };
}
export default playlistHandler();
